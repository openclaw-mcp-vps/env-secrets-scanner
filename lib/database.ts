import crypto from "node:crypto";
import { Pool, type QueryResultRow } from "pg";

export type DbUser = {
  id: number;
  github_id: string;
  login: string;
  email: string;
  name: string | null;
  avatar_url: string | null;
  token_encrypted: string;
  created_at: string;
  updated_at: string;
};

export type DbRepository = {
  id: number;
  user_id: number;
  github_repo_id: string;
  owner: string;
  name: string;
  full_name: string;
  is_private: boolean;
  default_branch: string;
  webhook_id: string | null;
  created_at: string;
  updated_at: string;
};

export type DbScan = {
  id: number;
  repo_id: number;
  status: "queued" | "running" | "completed" | "failed";
  mode: "full-history" | "push";
  total_commits: number;
  findings_count: number;
  triggered_by: string;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
};

export type DbFinding = {
  id: number;
  scan_id: number;
  repo_id: number;
  secret_type: string;
  severity: "critical" | "high" | "medium";
  value_preview: string;
  fingerprint: string;
  file_path: string | null;
  commit_sha: string | null;
  commit_url: string | null;
  line_number: number | null;
  remediation: string;
  verification_state: "unverified" | "likely_live" | "likely_invalid";
  status: "open" | "resolved";
  created_at: string;
};

export type DbSubscription = {
  id: number;
  user_id: number | null;
  email: string;
  lemon_event_name: string;
  lemon_order_id: string | null;
  lemon_subscription_id: string | null;
  plan: string;
  status: string;
  repo_limit: number;
  payload: unknown;
  created_at: string;
  updated_at: string;
};

type ScanFindingInsert = {
  secretType: string;
  severity: "critical" | "high" | "medium";
  valuePreview: string;
  fingerprint: string;
  filePath: string | null;
  commitSha: string | null;
  commitUrl: string | null;
  lineNumber: number | null;
  remediation: string;
  verificationState: "unverified" | "likely_live" | "likely_invalid";
};

let pool: Pool | null = null;
let schemaReadyPromise: Promise<void> | null = null;

function getPool() {
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000
    });
  }

  return pool;
}

function getEncryptionKey() {
  const secret =
    process.env.TOKEN_ENCRYPTION_KEY ||
    process.env.AUTH_SECRET ||
    process.env.GITHUB_CLIENT_SECRET ||
    "dev-only-token-key-change-me";

  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptToken(value: string) {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptToken(payload: string) {
  const [ivHex, tagHex, dataHex] = payload.split(":");
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error("Invalid encrypted token payload.");
  }

  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final()
  ]);

  return decrypted.toString("utf8");
}

export async function query<T extends QueryResultRow>(
  text: string,
  params: unknown[] = []
) {
  await ensureSchema();
  return getPool().query<T>(text, params);
}

export async function ensureSchema() {
  if (schemaReadyPromise) {
    await schemaReadyPromise;
    return;
  }

  schemaReadyPromise = (async () => {
    const client = await getPool().connect();

    try {
      await client.query("BEGIN");
      await client.query(`
        CREATE TABLE IF NOT EXISTS users (
          id BIGSERIAL PRIMARY KEY,
          github_id BIGINT NOT NULL UNIQUE,
          login TEXT NOT NULL,
          email TEXT NOT NULL,
          name TEXT,
          avatar_url TEXT,
          token_encrypted TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      await client.query(`
        CREATE TABLE IF NOT EXISTS repositories (
          id BIGSERIAL PRIMARY KEY,
          user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          github_repo_id BIGINT NOT NULL UNIQUE,
          owner TEXT NOT NULL,
          name TEXT NOT NULL,
          full_name TEXT NOT NULL UNIQUE,
          is_private BOOLEAN NOT NULL DEFAULT FALSE,
          default_branch TEXT NOT NULL,
          webhook_id BIGINT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      await client.query(
        "CREATE INDEX IF NOT EXISTS repositories_user_id_idx ON repositories(user_id);"
      );

      await client.query(`
        CREATE TABLE IF NOT EXISTS scans (
          id BIGSERIAL PRIMARY KEY,
          repo_id BIGINT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
          status TEXT NOT NULL,
          mode TEXT NOT NULL,
          total_commits INTEGER NOT NULL DEFAULT 0,
          findings_count INTEGER NOT NULL DEFAULT 0,
          triggered_by TEXT NOT NULL,
          error_message TEXT,
          started_at TIMESTAMPTZ,
          completed_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      await client.query(
        "CREATE INDEX IF NOT EXISTS scans_repo_id_idx ON scans(repo_id);"
      );

      await client.query(`
        CREATE TABLE IF NOT EXISTS findings (
          id BIGSERIAL PRIMARY KEY,
          scan_id BIGINT NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
          repo_id BIGINT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
          secret_type TEXT NOT NULL,
          severity TEXT NOT NULL,
          value_preview TEXT NOT NULL,
          fingerprint TEXT NOT NULL,
          file_path TEXT,
          commit_sha TEXT,
          commit_url TEXT,
          line_number INTEGER,
          remediation TEXT NOT NULL,
          verification_state TEXT NOT NULL DEFAULT 'unverified',
          status TEXT NOT NULL DEFAULT 'open',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE (repo_id, fingerprint, commit_sha, file_path, line_number)
        );
      `);

      await client.query(
        "CREATE INDEX IF NOT EXISTS findings_repo_id_idx ON findings(repo_id);"
      );

      await client.query(`
        CREATE TABLE IF NOT EXISTS subscriptions (
          id BIGSERIAL PRIMARY KEY,
          user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
          email TEXT NOT NULL,
          lemon_event_name TEXT NOT NULL,
          lemon_order_id TEXT,
          lemon_subscription_id TEXT,
          plan TEXT NOT NULL,
          status TEXT NOT NULL,
          repo_limit INTEGER NOT NULL,
          payload JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      await client.query(
        "CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_lemon_order_idx ON subscriptions(lemon_order_id) WHERE lemon_order_id IS NOT NULL;"
      );
      await client.query(
        "CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_lemon_sub_idx ON subscriptions(lemon_subscription_id) WHERE lemon_subscription_id IS NOT NULL;"
      );

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  })();

  try {
    await schemaReadyPromise;
  } catch (error) {
    schemaReadyPromise = null;
    throw error;
  }
}

export async function upsertUserFromGitHub(input: {
  githubId: number;
  login: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  accessToken: string;
}) {
  const encryptedToken = encryptToken(input.accessToken);
  const result = await query<DbUser>(
    `
      INSERT INTO users (github_id, login, email, name, avatar_url, token_encrypted)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (github_id)
      DO UPDATE SET
        login = EXCLUDED.login,
        email = EXCLUDED.email,
        name = EXCLUDED.name,
        avatar_url = EXCLUDED.avatar_url,
        token_encrypted = EXCLUDED.token_encrypted,
        updated_at = NOW()
      RETURNING *;
    `,
    [
      input.githubId,
      input.login,
      input.email,
      input.name,
      input.avatarUrl,
      encryptedToken
    ]
  );

  return result.rows[0];
}

export async function getUserById(userId: number) {
  const result = await query<DbUser>("SELECT * FROM users WHERE id = $1 LIMIT 1", [
    userId
  ]);
  return result.rows[0] ?? null;
}

export async function getUserByEmail(email: string) {
  const result = await query<DbUser>(
    "SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1",
    [email]
  );
  return result.rows[0] ?? null;
}

export async function getGithubTokenForUser(userId: number) {
  const user = await getUserById(userId);
  if (!user) {
    return null;
  }

  return decryptToken(user.token_encrypted);
}

export async function upsertRepositoryForUser(input: {
  userId: number;
  githubRepoId: number;
  owner: string;
  name: string;
  fullName: string;
  isPrivate: boolean;
  defaultBranch: string;
  webhookId?: number | null;
}) {
  const result = await query<DbRepository>(
    `
      INSERT INTO repositories (
        user_id,
        github_repo_id,
        owner,
        name,
        full_name,
        is_private,
        default_branch,
        webhook_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (github_repo_id)
      DO UPDATE SET
        user_id = EXCLUDED.user_id,
        owner = EXCLUDED.owner,
        name = EXCLUDED.name,
        full_name = EXCLUDED.full_name,
        is_private = EXCLUDED.is_private,
        default_branch = EXCLUDED.default_branch,
        webhook_id = COALESCE(EXCLUDED.webhook_id, repositories.webhook_id),
        updated_at = NOW()
      RETURNING *;
    `,
    [
      input.userId,
      input.githubRepoId,
      input.owner,
      input.name,
      input.fullName,
      input.isPrivate,
      input.defaultBranch,
      input.webhookId ?? null
    ]
  );

  return result.rows[0];
}

export async function listRepositoriesForUser(userId: number) {
  const result = await query<DbRepository>(
    "SELECT * FROM repositories WHERE user_id = $1 ORDER BY updated_at DESC",
    [userId]
  );

  return result.rows;
}

export async function getRepositoryByIdForUser(repoId: number, userId: number) {
  const result = await query<DbRepository>(
    "SELECT * FROM repositories WHERE id = $1 AND user_id = $2 LIMIT 1",
    [repoId, userId]
  );

  return result.rows[0] ?? null;
}

export async function getRepositoryById(repoId: number) {
  const result = await query<DbRepository>(
    "SELECT * FROM repositories WHERE id = $1 LIMIT 1",
    [repoId]
  );

  return result.rows[0] ?? null;
}

export async function getRepositoryByFullName(fullName: string) {
  const result = await query<DbRepository>(
    "SELECT * FROM repositories WHERE full_name = $1 LIMIT 1",
    [fullName]
  );

  return result.rows[0] ?? null;
}

export async function createScan(input: {
  repoId: number;
  mode: "full-history" | "push";
  triggeredBy: string;
}) {
  const result = await query<DbScan>(
    `
      INSERT INTO scans (repo_id, status, mode, triggered_by)
      VALUES ($1, 'queued', $2, $3)
      RETURNING *;
    `,
    [input.repoId, input.mode, input.triggeredBy]
  );

  return result.rows[0];
}

export async function markScanRunning(scanId: number) {
  await query(
    `
      UPDATE scans
      SET status = 'running', started_at = NOW(), error_message = NULL
      WHERE id = $1;
    `,
    [scanId]
  );
}

export async function markScanCompleted(input: {
  scanId: number;
  totalCommits: number;
  findingsCount: number;
}) {
  await query(
    `
      UPDATE scans
      SET
        status = 'completed',
        total_commits = $2,
        findings_count = $3,
        completed_at = NOW()
      WHERE id = $1;
    `,
    [input.scanId, input.totalCommits, input.findingsCount]
  );
}

export async function markScanFailed(scanId: number, message: string) {
  await query(
    `
      UPDATE scans
      SET
        status = 'failed',
        error_message = $2,
        completed_at = NOW()
      WHERE id = $1;
    `,
    [scanId, message]
  );
}

export async function insertFindings(
  scanId: number,
  repoId: number,
  findings: ScanFindingInsert[]
) {
  if (findings.length === 0) {
    return 0;
  }

  const client = await getPool().connect();
  let inserted = 0;

  try {
    await client.query("BEGIN");

    for (const finding of findings) {
      const result = await client.query(
        `
          INSERT INTO findings (
            scan_id,
            repo_id,
            secret_type,
            severity,
            value_preview,
            fingerprint,
            file_path,
            commit_sha,
            commit_url,
            line_number,
            remediation,
            verification_state
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
          ON CONFLICT (repo_id, fingerprint, commit_sha, file_path, line_number)
          DO NOTHING
          RETURNING id;
        `,
        [
          scanId,
          repoId,
          finding.secretType,
          finding.severity,
          finding.valuePreview,
          finding.fingerprint,
          finding.filePath,
          finding.commitSha,
          finding.commitUrl,
          finding.lineNumber,
          finding.remediation,
          finding.verificationState
        ]
      );

      if (result.rowCount && result.rowCount > 0) {
        inserted += 1;
      }
    }

    await client.query("COMMIT");
    return inserted;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function listScansForRepo(repoId: number, limit = 10) {
  const result = await query<DbScan>(
    `
      SELECT *
      FROM scans
      WHERE repo_id = $1
      ORDER BY created_at DESC
      LIMIT $2;
    `,
    [repoId, limit]
  );

  return result.rows;
}

export async function listFindingsForRepo(repoId: number, limit = 200) {
  const result = await query<DbFinding>(
    `
      SELECT *
      FROM findings
      WHERE repo_id = $1
      ORDER BY created_at DESC
      LIMIT $2;
    `,
    [repoId, limit]
  );

  return result.rows;
}

export async function listRepoSummariesForUser(userId: number) {
  const result = await query<
    DbRepository & {
      open_findings: string;
      latest_scan_at: string | null;
      latest_scan_status: string | null;
    }
  >(
    `
      SELECT
        r.*,
        COALESCE(
          (
            SELECT COUNT(*)::text
            FROM findings f
            WHERE f.repo_id = r.id AND f.status = 'open'
          ),
          '0'
        ) AS open_findings,
        (
          SELECT s.created_at
          FROM scans s
          WHERE s.repo_id = r.id
          ORDER BY s.created_at DESC
          LIMIT 1
        ) AS latest_scan_at,
        (
          SELECT s.status
          FROM scans s
          WHERE s.repo_id = r.id
          ORDER BY s.created_at DESC
          LIMIT 1
        ) AS latest_scan_status
      FROM repositories r
      WHERE r.user_id = $1
      ORDER BY r.updated_at DESC;
    `,
    [userId]
  );

  return result.rows.map((row) => ({
    ...row,
    open_findings: Number(row.open_findings)
  }));
}

export async function upsertSubscriptionFromWebhook(input: {
  email: string;
  lemonEventName: string;
  lemonOrderId?: string | null;
  lemonSubscriptionId?: string | null;
  plan: string;
  status: string;
  repoLimit: number;
  payload: unknown;
}) {
  const user = await getUserByEmail(input.email);

  const conflictField = input.lemonSubscriptionId
    ? "lemon_subscription_id"
    : "lemon_order_id";
  const conflictValue = input.lemonSubscriptionId ?? input.lemonOrderId ?? null;

  if (!conflictValue) {
    await query(
      `
        INSERT INTO subscriptions (
          user_id,
          email,
          lemon_event_name,
          lemon_order_id,
          lemon_subscription_id,
          plan,
          status,
          repo_limit,
          payload
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb);
      `,
      [
        user?.id ?? null,
        input.email,
        input.lemonEventName,
        input.lemonOrderId ?? null,
        input.lemonSubscriptionId ?? null,
        input.plan,
        input.status,
        input.repoLimit,
        JSON.stringify(input.payload)
      ]
    );

    return;
  }

  await query(
    `
      INSERT INTO subscriptions (
        user_id,
        email,
        lemon_event_name,
        lemon_order_id,
        lemon_subscription_id,
        plan,
        status,
        repo_limit,
        payload
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
      ON CONFLICT (${conflictField})
      DO UPDATE SET
        user_id = EXCLUDED.user_id,
        email = EXCLUDED.email,
        lemon_event_name = EXCLUDED.lemon_event_name,
        plan = EXCLUDED.plan,
        status = EXCLUDED.status,
        repo_limit = EXCLUDED.repo_limit,
        payload = EXCLUDED.payload,
        updated_at = NOW();
    `,
    [
      user?.id ?? null,
      input.email,
      input.lemonEventName,
      input.lemonOrderId ?? null,
      input.lemonSubscriptionId ?? null,
      input.plan,
      input.status,
      input.repoLimit,
      JSON.stringify(input.payload)
    ]
  );
}

export async function getActiveSubscriptionForUser(userId: number) {
  const user = await getUserById(userId);
  if (!user) {
    return null;
  }

  const result = await query<DbSubscription>(
    `
      SELECT *
      FROM subscriptions
      WHERE (user_id = $1 OR LOWER(email) = LOWER($2))
        AND status IN ('active', 'paid', 'on_trial', 'trialing')
      ORDER BY updated_at DESC
      LIMIT 1;
    `,
    [userId, user.email]
  );

  return result.rows[0] ?? null;
}

import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { z } from "zod";

const isSslRequired = process.env.DATABASE_URL?.includes("localhost")
  ? false
  : process.env.NODE_ENV === "production";

const globalForDb = globalThis as unknown as {
  pool: Pool | undefined;
  schemaReady: Promise<void> | undefined;
};

function createPool() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required to persist scan results.");
  }

  return new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
    ssl: isSslRequired ? { rejectUnauthorized: false } : undefined
  });
}

export function getPool() {
  if (!globalForDb.pool) {
    globalForDb.pool = createPool();
  }

  return globalForDb.pool;
}

async function migrate(client: PoolClient) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS user_sessions (
      session_token TEXT PRIMARY KEY,
      github_access_token TEXT,
      github_username TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS purchases (
      session_token TEXT PRIMARY KEY REFERENCES user_sessions(session_token) ON DELETE CASCADE,
      plan_code TEXT NOT NULL,
      status TEXT NOT NULL,
      repo_limit INTEGER NOT NULL,
      lemon_order_id TEXT,
      customer_email TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS repos (
      id BIGSERIAL PRIMARY KEY,
      session_token TEXT NOT NULL REFERENCES user_sessions(session_token) ON DELETE CASCADE,
      owner TEXT NOT NULL,
      name TEXT NOT NULL,
      full_name TEXT NOT NULL,
      default_branch TEXT,
      installation_state TEXT NOT NULL DEFAULT 'connected',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(session_token, full_name)
    );
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS scans (
      id BIGSERIAL PRIMARY KEY,
      session_token TEXT NOT NULL REFERENCES user_sessions(session_token) ON DELETE CASCADE,
      repo_full_name TEXT NOT NULL,
      trigger_source TEXT NOT NULL,
      commit_sha TEXT,
      status TEXT NOT NULL,
      commit_count INTEGER NOT NULL DEFAULT 0,
      findings_count INTEGER NOT NULL DEFAULT 0,
      error_message TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS findings (
      id BIGSERIAL PRIMARY KEY,
      scan_id BIGINT NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
      secret_type TEXT NOT NULL,
      confidence TEXT NOT NULL,
      file_path TEXT NOT NULL,
      commit_sha TEXT,
      snippet TEXT NOT NULL,
      remediation TEXT NOT NULL,
      entropy NUMERIC,
      fingerprint TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(scan_id, fingerprint)
    );
  `);

  await client.query(`
    CREATE INDEX IF NOT EXISTS findings_scan_id_idx ON findings(scan_id);
    CREATE INDEX IF NOT EXISTS scans_repo_full_name_idx ON scans(repo_full_name);
    CREATE INDEX IF NOT EXISTS scans_session_created_idx ON scans(session_token, created_at DESC);
  `);
}

export async function ensureSchema() {
  if (!globalForDb.schemaReady) {
    const pool = getPool();
    globalForDb.schemaReady = (async () => {
      const client = await pool.connect();
      try {
        await migrate(client);
      } finally {
        client.release();
      }
    })();
  }

  return globalForDb.schemaReady;
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>) {
  await ensureSchema();
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

const sessionSchema = z.object({
  sessionToken: z.string().min(12),
  githubAccessToken: z.string().min(20).nullable(),
  githubUsername: z.string().nullable()
});

export async function upsertSession(input: z.infer<typeof sessionSchema>) {
  const parsed = sessionSchema.parse(input);
  await ensureSchema();

  await getPool().query(
    `
      INSERT INTO user_sessions (session_token, github_access_token, github_username, updated_at)
      VALUES ($1, $2, $3, NOW())
      ON CONFLICT (session_token)
      DO UPDATE SET
        github_access_token = COALESCE(EXCLUDED.github_access_token, user_sessions.github_access_token),
        github_username = COALESCE(EXCLUDED.github_username, user_sessions.github_username),
        updated_at = NOW();
    `,
    [parsed.sessionToken, parsed.githubAccessToken, parsed.githubUsername]
  );
}

type SessionRow = {
  session_token: string;
  github_access_token: string | null;
  github_username: string | null;
};

export async function getSession(sessionToken: string) {
  await ensureSchema();
  const result = await getPool().query<SessionRow>(
    `SELECT session_token, github_access_token, github_username FROM user_sessions WHERE session_token = $1`,
    [sessionToken]
  );

  return result.rows[0] ?? null;
}

export async function setPurchaseAccess(params: {
  sessionToken: string;
  status: "active" | "inactive";
  planCode: string;
  repoLimit: number;
  lemonOrderId?: string;
  customerEmail?: string;
}) {
  await ensureSchema();
  await getPool().query(
    `
      INSERT INTO purchases (session_token, plan_code, status, repo_limit, lemon_order_id, customer_email, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, NOW())
      ON CONFLICT (session_token)
      DO UPDATE SET
        plan_code = EXCLUDED.plan_code,
        status = EXCLUDED.status,
        repo_limit = EXCLUDED.repo_limit,
        lemon_order_id = EXCLUDED.lemon_order_id,
        customer_email = EXCLUDED.customer_email,
        updated_at = NOW();
    `,
    [
      params.sessionToken,
      params.planCode,
      params.status,
      params.repoLimit,
      params.lemonOrderId ?? null,
      params.customerEmail ?? null
    ]
  );
}

type AccessRow = {
  status: string;
  repo_limit: number;
  plan_code: string;
};

export async function getAccess(sessionToken: string) {
  await ensureSchema();
  const result = await getPool().query<AccessRow>(
    `SELECT status, repo_limit, plan_code FROM purchases WHERE session_token = $1`,
    [sessionToken]
  );
  const access = result.rows[0];

  return {
    hasAccess: access?.status === "active",
    repoLimit: access?.repo_limit ?? 0,
    planCode: access?.plan_code ?? "none"
  };
}

export type RepoRecord = {
  id: string;
  owner: string;
  name: string;
  full_name: string;
  default_branch: string | null;
  installation_state: string;
  created_at: Date;
  updated_at: Date;
};

export async function upsertRepo(params: {
  sessionToken: string;
  owner: string;
  name: string;
  fullName: string;
  defaultBranch?: string;
}) {
  await ensureSchema();
  const result = await getPool().query<RepoRecord>(
    `
      INSERT INTO repos (session_token, owner, name, full_name, default_branch, installation_state, updated_at)
      VALUES ($1, $2, $3, $4, $5, 'connected', NOW())
      ON CONFLICT (session_token, full_name)
      DO UPDATE SET
        default_branch = EXCLUDED.default_branch,
        installation_state = 'connected',
        updated_at = NOW()
      RETURNING id, owner, name, full_name, default_branch, installation_state, created_at, updated_at;
    `,
    [params.sessionToken, params.owner, params.name, params.fullName, params.defaultBranch ?? null]
  );

  return result.rows[0];
}

export async function listReposForSession(sessionToken: string) {
  await ensureSchema();
  const result = await getPool().query<RepoRecord>(
    `
      SELECT id, owner, name, full_name, default_branch, installation_state, created_at, updated_at
      FROM repos
      WHERE session_token = $1
      ORDER BY updated_at DESC;
    `,
    [sessionToken]
  );

  return result.rows;
}

export async function findRepoByFullName(fullName: string) {
  await ensureSchema();
  const result = await getPool().query<RepoRecord & { session_token: string }>(
    `
      SELECT id, session_token, owner, name, full_name, default_branch, installation_state, created_at, updated_at
      FROM repos
      WHERE full_name = $1
      LIMIT 1;
    `,
    [fullName]
  );

  return result.rows[0] ?? null;
}

export type ScanStatus = "queued" | "running" | "completed" | "failed";

export async function createScanRun(params: {
  sessionToken: string;
  repoFullName: string;
  triggerSource: string;
  commitSha?: string;
}) {
  await ensureSchema();
  const result = await getPool().query<{ id: string }>(
    `
      INSERT INTO scans (session_token, repo_full_name, trigger_source, commit_sha, status)
      VALUES ($1, $2, $3, $4, 'queued')
      RETURNING id;
    `,
    [params.sessionToken, params.repoFullName, params.triggerSource, params.commitSha ?? null]
  );

  return result.rows[0]?.id;
}

export async function updateScanRun(
  scanId: string,
  updates: {
    status: ScanStatus;
    findingsCount?: number;
    commitCount?: number;
    errorMessage?: string | null;
  }
) {
  await ensureSchema();
  await getPool().query(
    `
      UPDATE scans
      SET
        status = $2,
        findings_count = COALESCE($3, findings_count),
        commit_count = COALESCE($4, commit_count),
        error_message = $5,
        updated_at = NOW()
      WHERE id = $1;
    `,
    [scanId, updates.status, updates.findingsCount ?? null, updates.commitCount ?? null, updates.errorMessage ?? null]
  );
}

export type FindingInsert = {
  secretType: string;
  confidence: string;
  filePath: string;
  commitSha?: string;
  snippet: string;
  remediation: string;
  entropy?: number;
  fingerprint: string;
};

export async function insertFindings(scanId: string, findings: FindingInsert[]) {
  if (findings.length === 0) {
    return;
  }

  await ensureSchema();

  await withTransaction(async (client) => {
    for (const finding of findings) {
      await client.query(
        `
          INSERT INTO findings
            (scan_id, secret_type, confidence, file_path, commit_sha, snippet, remediation, entropy, fingerprint)
          VALUES
            ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          ON CONFLICT (scan_id, fingerprint)
          DO NOTHING;
        `,
        [
          scanId,
          finding.secretType,
          finding.confidence,
          finding.filePath,
          finding.commitSha ?? null,
          finding.snippet,
          finding.remediation,
          finding.entropy ?? null,
          finding.fingerprint
        ]
      );
    }
  });
}

type ScanRow = {
  id: string;
  repo_full_name: string;
  trigger_source: string;
  commit_sha: string | null;
  status: ScanStatus;
  commit_count: number;
  findings_count: number;
  error_message: string | null;
  created_at: Date;
  updated_at: Date;
};

export async function listScansForSession(sessionToken: string) {
  await ensureSchema();
  const result = await getPool().query<ScanRow>(
    `
      SELECT id, repo_full_name, trigger_source, commit_sha, status, commit_count, findings_count, error_message, created_at, updated_at
      FROM scans
      WHERE session_token = $1
      ORDER BY created_at DESC
      LIMIT 20;
    `,
    [sessionToken]
  );

  return result.rows;
}

type FindingRow = {
  id: string;
  scan_id: string;
  secret_type: string;
  confidence: string;
  file_path: string;
  commit_sha: string | null;
  snippet: string;
  remediation: string;
  entropy: string | null;
  fingerprint: string;
  created_at: Date;
};

export async function listFindingsForScan(scanId: string) {
  await ensureSchema();
  const result = await getPool().query<FindingRow>(
    `
      SELECT id, scan_id, secret_type, confidence, file_path, commit_sha, snippet, remediation, entropy, fingerprint, created_at
      FROM findings
      WHERE scan_id = $1
      ORDER BY created_at DESC
      LIMIT 200;
    `,
    [scanId]
  );

  return result.rows;
}

export async function listRecentFindings(sessionToken: string) {
  await ensureSchema();
  const result = await getPool().query<FindingRow & { repo_full_name: string }>(
    `
      SELECT f.id, f.scan_id, f.secret_type, f.confidence, f.file_path, f.commit_sha, f.snippet, f.remediation, f.entropy, f.fingerprint, f.created_at, s.repo_full_name
      FROM findings f
      JOIN scans s ON s.id = f.scan_id
      WHERE s.session_token = $1
      ORDER BY f.created_at DESC
      LIMIT 250;
    `,
    [sessionToken]
  );

  return result.rows;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  values: unknown[] = []
) {
  await ensureSchema();
  return getPool().query<T>(sql, values);
}

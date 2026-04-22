import { randomUUID } from "node:crypto";

import { Pool } from "pg";

import type { GitHubRepository } from "@/lib/github";
import type { Severity } from "@/lib/scanner";

let pool: Pool | null = null;
let initPromise: Promise<void> | null = null;

export type StoredFindingInput = {
  id?: string;
  scanId: string;
  repoId: number;
  commitSha: string;
  commitUrl: string;
  filePath: string;
  lineNumber: number;
  secretType: string;
  severity: Severity;
  entropy: number;
  valuePreview: string;
  remediation: string;
  sourceSnippet: string;
  fingerprint: string;
};

export type DashboardFinding = {
  id: string;
  secretType: string;
  severity: Severity;
  filePath: string;
  lineNumber: number;
  commitSha: string;
  valuePreview: string;
  entropy: number;
  remediation: string;
  sourceSnippet: string;
  createdAt: string;
};

export type LatestScanSummary = {
  status: string;
  findingCount: number;
  startedAt: string;
  finishedAt: string | null;
};

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

function getPool(): Pool {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not configured");
  }

  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl:
        process.env.NODE_ENV === "production"
          ? {
              rejectUnauthorized: false,
            }
          : undefined,
      max: 10,
    });
  }

  return pool;
}

function getPoolIfConfigured(): Pool | null {
  if (!process.env.DATABASE_URL) {
    return null;
  }

  return getPool();
}

async function ensureSchema(): Promise<void> {
  const activePool = getPoolIfConfigured();
  if (!activePool) {
    return;
  }

  if (!initPromise) {
    initPromise = (async () => {
      await activePool.query(`
        CREATE TABLE IF NOT EXISTS repositories (
          id BIGINT PRIMARY KEY,
          owner TEXT NOT NULL,
          name TEXT NOT NULL,
          full_name TEXT NOT NULL UNIQUE,
          default_branch TEXT,
          private BOOLEAN NOT NULL DEFAULT TRUE,
          last_scanned_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      await activePool.query(`
        CREATE TABLE IF NOT EXISTS scans (
          id TEXT PRIMARY KEY,
          repo_id BIGINT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
          status TEXT NOT NULL,
          triggered_by TEXT NOT NULL,
          commit_count INTEGER NOT NULL DEFAULT 0,
          finding_count INTEGER NOT NULL DEFAULT 0,
          started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          finished_at TIMESTAMPTZ
        );
      `);

      await activePool.query(`
        CREATE TABLE IF NOT EXISTS findings (
          id TEXT PRIMARY KEY,
          scan_id TEXT NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
          repo_id BIGINT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
          commit_sha TEXT NOT NULL,
          commit_url TEXT NOT NULL,
          file_path TEXT NOT NULL,
          line_number INTEGER NOT NULL,
          secret_type TEXT NOT NULL,
          severity TEXT NOT NULL,
          entropy NUMERIC(5, 2) NOT NULL,
          value_preview TEXT NOT NULL,
          remediation TEXT NOT NULL,
          source_snippet TEXT NOT NULL,
          fingerprint TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      await activePool.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS findings_repo_fingerprint_idx
        ON findings (repo_id, fingerprint);
      `);

      await activePool.query(`
        CREATE TABLE IF NOT EXISTS subscriptions (
          id TEXT PRIMARY KEY,
          email TEXT NOT NULL UNIQUE,
          status TEXT NOT NULL,
          stripe_customer_id TEXT,
          stripe_subscription_id TEXT,
          source_event_id TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      await activePool.query(`
        CREATE TABLE IF NOT EXISTS webhook_deliveries (
          id TEXT PRIMARY KEY,
          provider TEXT NOT NULL,
          event_type TEXT NOT NULL,
          payload JSONB NOT NULL,
          received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
    })();
  }

  await initPromise;
}

export async function upsertRepository(repo: GitHubRepository): Promise<void> {
  const activePool = getPool();
  await ensureSchema();

  await activePool.query(
    `
      INSERT INTO repositories (id, owner, name, full_name, default_branch, private, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, NOW())
      ON CONFLICT (id)
      DO UPDATE SET
        owner = EXCLUDED.owner,
        name = EXCLUDED.name,
        full_name = EXCLUDED.full_name,
        default_branch = EXCLUDED.default_branch,
        private = EXCLUDED.private,
        updated_at = NOW();
    `,
    [repo.id, repo.owner, repo.name, repo.fullName, repo.defaultBranch, repo.private],
  );
}

export async function createScanRecord(args: {
  repoId: number;
  triggeredBy: "manual" | "webhook";
}): Promise<string> {
  const activePool = getPool();
  await ensureSchema();

  const scanId = randomUUID();

  await activePool.query(
    `
      INSERT INTO scans (id, repo_id, status, triggered_by)
      VALUES ($1, $2, 'running', $3);
    `,
    [scanId, args.repoId, args.triggeredBy],
  );

  return scanId;
}

export async function completeScanRecord(args: {
  scanId: string;
  repoId: number;
  status: "completed" | "failed";
  commitCount: number;
  findingCount: number;
}): Promise<void> {
  const activePool = getPool();
  await ensureSchema();

  await activePool.query(
    `
      UPDATE scans
      SET
        status = $2,
        commit_count = $3,
        finding_count = $4,
        finished_at = NOW()
      WHERE id = $1;
    `,
    [args.scanId, args.status, args.commitCount, args.findingCount],
  );

  await activePool.query(
    `
      UPDATE repositories
      SET
        last_scanned_at = NOW(),
        updated_at = NOW()
      WHERE id = $1;
    `,
    [args.repoId],
  );
}

export async function insertFindings(findings: StoredFindingInput[]): Promise<void> {
  if (findings.length === 0) {
    return;
  }

  const activePool = getPool();
  await ensureSchema();

  const client = await activePool.connect();
  try {
    await client.query("BEGIN");

    for (const finding of findings) {
      await client.query(
        `
          INSERT INTO findings (
            id,
            scan_id,
            repo_id,
            commit_sha,
            commit_url,
            file_path,
            line_number,
            secret_type,
            severity,
            entropy,
            value_preview,
            remediation,
            source_snippet,
            fingerprint
          )
          VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
            $11, $12, $13, $14
          )
          ON CONFLICT (repo_id, fingerprint)
          DO UPDATE SET
            scan_id = EXCLUDED.scan_id,
            commit_sha = EXCLUDED.commit_sha,
            commit_url = EXCLUDED.commit_url,
            file_path = EXCLUDED.file_path,
            line_number = EXCLUDED.line_number,
            secret_type = EXCLUDED.secret_type,
            severity = EXCLUDED.severity,
            entropy = EXCLUDED.entropy,
            value_preview = EXCLUDED.value_preview,
            remediation = EXCLUDED.remediation,
            source_snippet = EXCLUDED.source_snippet,
            created_at = NOW();
        `,
        [
          finding.id ?? randomUUID(),
          finding.scanId,
          finding.repoId,
          finding.commitSha,
          finding.commitUrl,
          finding.filePath,
          finding.lineNumber,
          finding.secretType,
          finding.severity,
          finding.entropy,
          finding.valuePreview,
          finding.remediation,
          finding.sourceSnippet,
          finding.fingerprint,
        ],
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function listLatestScans(repoIds: number[]): Promise<Record<string, LatestScanSummary>> {
  const activePool = getPoolIfConfigured();
  if (!activePool || repoIds.length === 0) {
    return {};
  }

  await ensureSchema();

  const result = await activePool.query<{
    repo_id: string;
    status: string;
    finding_count: number;
    started_at: string;
    finished_at: string | null;
  }>(
    `
      SELECT DISTINCT ON (repo_id)
        repo_id,
        status,
        finding_count,
        started_at,
        finished_at
      FROM scans
      WHERE repo_id = ANY($1::BIGINT[])
      ORDER BY repo_id, started_at DESC;
    `,
    [repoIds],
  );

  return result.rows.reduce<Record<string, LatestScanSummary>>((accumulator, row) => {
    accumulator[row.repo_id] = {
      status: row.status,
      findingCount: Number(row.finding_count),
      startedAt: row.started_at,
      finishedAt: row.finished_at,
    };
    return accumulator;
  }, {});
}

export async function listFindingsForRepos(
  repoIds: number[],
  limit = 80,
): Promise<DashboardFinding[]> {
  const activePool = getPoolIfConfigured();
  if (!activePool || repoIds.length === 0) {
    return [];
  }

  await ensureSchema();

  const result = await activePool.query<{
    id: string;
    secret_type: string;
    severity: Severity;
    file_path: string;
    line_number: number;
    commit_sha: string;
    value_preview: string;
    entropy: string;
    remediation: string;
    source_snippet: string;
    created_at: string;
  }>(
    `
      SELECT
        id,
        secret_type,
        severity,
        file_path,
        line_number,
        commit_sha,
        value_preview,
        entropy,
        remediation,
        source_snippet,
        created_at
      FROM findings
      WHERE repo_id = ANY($1::BIGINT[])
      ORDER BY created_at DESC
      LIMIT $2;
    `,
    [repoIds, limit],
  );

  return result.rows.map((row) => ({
    id: row.id,
    secretType: row.secret_type,
    severity: row.severity,
    filePath: row.file_path,
    lineNumber: Number(row.line_number),
    commitSha: row.commit_sha,
    valuePreview: row.value_preview,
    entropy: Number(row.entropy),
    remediation: row.remediation,
    sourceSnippet: row.source_snippet,
    createdAt: row.created_at,
  }));
}

export async function recordWebhookDelivery(args: {
  provider: string;
  eventType: string;
  payload: unknown;
  deliveryId?: string;
}): Promise<void> {
  const activePool = getPoolIfConfigured();
  if (!activePool) {
    return;
  }

  await ensureSchema();

  await activePool.query(
    `
      INSERT INTO webhook_deliveries (id, provider, event_type, payload)
      VALUES ($1, $2, $3, $4::jsonb)
      ON CONFLICT (id) DO NOTHING;
    `,
    [args.deliveryId ?? randomUUID(), args.provider, args.eventType, JSON.stringify(args.payload)],
  );
}

export async function upsertSubscription(args: {
  email: string;
  status: string;
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  sourceEventId?: string | null;
}): Promise<void> {
  const activePool = getPool();
  await ensureSchema();

  await activePool.query(
    `
      INSERT INTO subscriptions (
        id,
        email,
        status,
        stripe_customer_id,
        stripe_subscription_id,
        source_event_id,
        updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, NOW())
      ON CONFLICT (email)
      DO UPDATE SET
        status = EXCLUDED.status,
        stripe_customer_id = COALESCE(EXCLUDED.stripe_customer_id, subscriptions.stripe_customer_id),
        stripe_subscription_id = COALESCE(EXCLUDED.stripe_subscription_id, subscriptions.stripe_subscription_id),
        source_event_id = COALESCE(EXCLUDED.source_event_id, subscriptions.source_event_id),
        updated_at = NOW();
    `,
    [
      randomUUID(),
      args.email.toLowerCase(),
      args.status,
      args.stripeCustomerId ?? null,
      args.stripeSubscriptionId ?? null,
      args.sourceEventId ?? null,
    ],
  );
}

export async function hasActiveSubscription(email: string): Promise<boolean> {
  const activePool = getPoolIfConfigured();
  if (!activePool) {
    return false;
  }

  await ensureSchema();

  const result = await activePool.query<{ status: string }>(
    `
      SELECT status
      FROM subscriptions
      WHERE email = $1
      LIMIT 1;
    `,
    [email.toLowerCase()],
  );

  if (result.rows.length === 0) {
    return false;
  }

  return ["active", "trialing", "paid"].includes(result.rows[0].status);
}

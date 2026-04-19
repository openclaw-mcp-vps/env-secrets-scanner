import Link from "next/link";
import Script from "next/script";
import { AlertTriangle, CheckCircle2, Github, Lock, Shield } from "lucide-react";
import { PricingTable } from "@/components/pricing-table";
import { RepoList } from "@/components/repo-list";
import { ScanResults } from "@/components/scan-results";
import {
  getAccess,
  getSession,
  listReposForSession,
  listScansForSession,
  listRecentFindings,
  upsertSession
} from "@/lib/database";
import { listGitHubRepos } from "@/lib/github";
import { getSessionToken } from "@/lib/session";

export const dynamic = "force-dynamic";

type DashboardPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const query = await searchParams;
  const sessionToken = await getSessionToken();

  let dbError: string | null = null;
  let githubConnected = false;
  let githubUsername: string | null = null;
  let hasAccess = false;
  let repoLimit = 0;

  let connectedRepos: Array<{ fullName: string; defaultBranch: string | null; updatedAt: string }> = [];
  let suggestedRepos: Array<{ fullName: string; private: boolean; pushedAt: string | null }> = [];
  let scans: Array<{
    id: string;
    repoFullName: string;
    status: "queued" | "running" | "completed" | "failed";
    findingsCount: number;
    commitCount: number;
    triggerSource: string;
    createdAt: string;
    errorMessage: string | null;
  }> = [];
  let findings: Array<{
    id: string;
    scanId: string;
    repoFullName: string;
    secretType: string;
    confidence: string;
    filePath: string;
    commitSha: string | null;
    snippet: string;
    remediation: string;
    entropy: number | null;
    createdAt: string;
  }> = [];

  if (!sessionToken) {
    dbError = "Session cookie missing. Reload the page and try again.";
  } else {
    try {
      await upsertSession({
        sessionToken,
        githubAccessToken: null,
        githubUsername: null
      });

      const [session, access, repos, scanRows, findingRows] = await Promise.all([
        getSession(sessionToken),
        getAccess(sessionToken),
        listReposForSession(sessionToken),
        listScansForSession(sessionToken),
        listRecentFindings(sessionToken)
      ]);

      hasAccess = access.hasAccess;
      repoLimit = access.repoLimit;

      githubConnected = Boolean(session?.github_access_token);
      githubUsername = session?.github_username ?? null;

      connectedRepos = repos.map((repo) => ({
        fullName: repo.full_name,
        defaultBranch: repo.default_branch,
        updatedAt: repo.updated_at.toISOString()
      }));

      scans = scanRows.map((scan) => ({
        id: scan.id,
        repoFullName: scan.repo_full_name,
        status: scan.status,
        findingsCount: scan.findings_count,
        commitCount: scan.commit_count,
        triggerSource: scan.trigger_source,
        createdAt: scan.created_at.toISOString(),
        errorMessage: scan.error_message
      }));

      findings = findingRows.map((finding) => ({
        id: finding.id,
        scanId: finding.scan_id,
        repoFullName: finding.repo_full_name,
        secretType: finding.secret_type,
        confidence: finding.confidence,
        filePath: finding.file_path,
        commitSha: finding.commit_sha,
        snippet: finding.snippet,
        remediation: finding.remediation,
        entropy: finding.entropy ? Number.parseFloat(finding.entropy) : null,
        createdAt: finding.created_at.toISOString()
      }));

      if (session?.github_access_token) {
        const reposFromGitHub = await listGitHubRepos(session.github_access_token);
        suggestedRepos = reposFromGitHub.map((repo) => ({
          fullName: repo.fullName,
          private: repo.private,
          pushedAt: repo.pushedAt
        }));
      }
    } catch (error) {
      dbError =
        error instanceof Error
          ? error.message
          : "Dashboard failed to load. Check database and OAuth environment variables.";
    }
  }

  const connectedStatus = query.github === "connected";
  const oauthError = typeof query.github_error === "string" ? query.github_error : null;

  return (
    <main className="min-h-screen bg-[#0d1117] px-4 py-8 sm:px-6 lg:px-8">
      <Script src="https://app.lemonsqueezy.com/js/lemon.js" strategy="afterInteractive" />

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <header className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-cyan-300">Env Secrets Scanner</p>
              <h1 className="mt-1 text-3xl font-bold text-slate-100">Security Dashboard</h1>
              <p className="mt-2 text-sm text-slate-300">
                Scan historical commits, monitor push events, and prioritize real key exposure risks.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {githubConnected ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  GitHub connected {githubUsername ? `as @${githubUsername}` : ""}
                </span>
              ) : (
                <Link
                  href="/api/auth/github"
                  className="inline-flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-cyan-200 transition hover:border-cyan-400"
                >
                  <Github className="h-3.5 w-3.5" />
                  Connect GitHub
                </Link>
              )}

              {hasAccess ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-emerald-200">
                  <Shield className="h-3.5 w-3.5" />
                  Billing active · {repoLimit} repos
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-rose-200">
                  <Lock className="h-3.5 w-3.5" />
                  Billing inactive
                </span>
              )}
            </div>
          </div>

          {connectedStatus && (
            <p className="mt-4 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
              GitHub account connected successfully. Select a repository to begin scanning.
            </p>
          )}

          {oauthError && (
            <p className="mt-4 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
              GitHub OAuth error: {oauthError}
            </p>
          )}

          {dbError && (
            <p className="mt-4 flex items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
              <AlertTriangle className="h-4 w-4" />
              {dbError}
            </p>
          )}
        </header>

        {!hasAccess && (
          <section className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6">
            <h2 className="text-xl font-semibold text-amber-100">Unlock Secret Scanning</h2>
            <p className="mt-2 text-sm text-amber-200">
              The dashboard is visible, but repository scans stay paywalled until a Lemon Squeezy purchase activates this session.
            </p>
            <div className="mt-4">
              <PricingTable compact />
            </div>
          </section>
        )}

        <RepoList
          hasAccess={hasAccess}
          githubConnected={githubConnected}
          connectedRepos={connectedRepos}
          suggestedRepos={suggestedRepos}
        />

        <ScanResults scans={scans} findings={findings} />
      </div>
    </main>
  );
}

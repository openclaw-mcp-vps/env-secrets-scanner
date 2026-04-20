import Link from "next/link";
import { redirect } from "next/navigation";
import { ConnectRepoForm } from "@/components/connect-repo-form";
import { PaywallGate } from "@/components/paywall-gate";
import { RepoCard } from "@/components/repo-card";
import { Badge } from "@/components/ui/badge";
import { readPaidFromCookies, readSessionFromCookies } from "@/lib/auth";
import { getCheckoutUrl } from "@/lib/billing";
import { getActiveSubscriptionForUser, listRepoSummariesForUser } from "@/lib/database";
import type { RepoSummary } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await readSessionFromCookies();
  if (!session) {
    redirect("/");
  }

  const paidCookie = await readPaidFromCookies();
  const subscription = await getActiveSubscriptionForUser(session.userId);
  const repoRows = await listRepoSummariesForUser(session.userId);

  const repos: RepoSummary[] = repoRows.map((repo: {
    id: number | string;
    owner: string;
    name: string;
    full_name: string;
    is_private: boolean;
    default_branch: string;
    open_findings: number;
    latest_scan_at: string | null;
    latest_scan_status: string | null;
  }) => ({
    id: Number(repo.id),
    owner: repo.owner,
    name: repo.name,
    fullName: repo.full_name,
    isPrivate: repo.is_private,
    defaultBranch: repo.default_branch,
    openFindings: repo.open_findings,
    latestScanAt: repo.latest_scan_at,
    latestScanStatus: repo.latest_scan_status as RepoSummary["latestScanStatus"]
  }));

  const hasPaidAccess = Boolean(paidCookie && paidCookie.userId === session.userId);
  const checkoutUrl = getCheckoutUrl();

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-6 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm uppercase tracking-wide text-cyan-300">Env Secrets Scanner</p>
          <h1 className="mt-1 text-3xl font-semibold text-slate-100">Dashboard</h1>
          <p className="mt-2 text-sm text-slate-400">
            Connected as <span className="font-medium text-slate-200">{session.githubLogin}</span>
          </p>
        </div>

        <div className="flex items-center gap-3">
          {hasPaidAccess ? (
            <Badge variant="success">Paid access active</Badge>
          ) : subscription ? (
            <Badge variant="high">Subscription found, click unlock</Badge>
          ) : (
            <Badge variant="neutral">No active subscription cookie</Badge>
          )}
          <a
            href="/api/auth/logout"
            className="rounded-md border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800"
          >
            Sign out
          </a>
        </div>
      </header>

      <section className="mt-8 space-y-6">
        {!hasPaidAccess ? <PaywallGate checkoutUrl={checkoutUrl} /> : null}

        {hasPaidAccess ? <ConnectRepoForm /> : null}

        <div>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-slate-100">Connected repositories</h2>
            <Link href="/" className="text-sm text-cyan-300 hover:text-cyan-200">
              View pricing details
            </Link>
          </div>

          {repos.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-8 text-sm text-slate-400">
              No repositories connected yet. {hasPaidAccess ? "Connect one above to start scanning." : "Unlock paid access to connect repositories."}
            </div>
          ) : (
            <div className="grid gap-4">
              {repos.map((repo) => (
                <RepoCard key={repo.id} repo={repo} />
              ))}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

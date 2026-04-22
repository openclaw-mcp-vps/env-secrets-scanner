import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { AlertCircle, Database, GitBranch, ShieldCheck } from "lucide-react";

import PaywallGate from "@/components/PaywallGate";
import PricingTable from "@/components/PricingTable";
import RepoCard from "@/components/RepoCard";
import SecretAlert from "@/components/SecretAlert";
import { authOptions } from "@/lib/auth";
import {
  hasActiveSubscription,
  isDatabaseConfigured,
  listFindingsForRepos,
  listLatestScans,
  upsertRepository,
} from "@/lib/database";
import { listUserRepositories } from "@/lib/github";
import { PAID_ACCESS_COOKIE } from "@/lib/paywall";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/api/auth/signin/github?callbackUrl=/dashboard");
  }

  if (!session.githubAccessToken) {
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
        <div className="rounded-xl border border-[var(--border)] bg-[#0f1623] p-6">
          <h1 className="text-xl font-semibold text-[var(--foreground)]">GitHub token missing</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Reconnect GitHub to grant repository read scope, then reload the dashboard.
          </p>
          <Link
            href="/api/auth/github?callbackUrl=/dashboard"
            className="mt-4 inline-flex rounded-lg bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-[#0d1117]"
          >
            Reconnect GitHub
          </Link>
        </div>
      </main>
    );
  }

  const databaseReady = isDatabaseConfigured();
  const repositories = await listUserRepositories(session.githubAccessToken, 24);

  if (databaseReady) {
    await Promise.all(
      repositories.map(async (repository) => {
        await upsertRepository(repository);
      }),
    );
  }

  const repoIds = repositories.map((repository) => repository.id);

  const [scanLookup, findings, subscriptionActive] = databaseReady
    ? await Promise.all([
        listLatestScans(repoIds),
        listFindingsForRepos(repoIds, 80),
        session.user?.email ? hasActiveSubscription(session.user.email) : Promise.resolve(false),
      ])
    : [
        {} as Record<string, { status: string; findingCount: number; startedAt: string; finishedAt: string | null }>,
        [],
        false,
      ];

  const cookieStore = await cookies();
  const hasPaidCookie = cookieStore.get(PAID_ACCESS_COOKIE)?.value === "1";
  const hasAccess = hasPaidCookie;

  return (
    <main className="mx-auto w-full max-w-7xl px-4 pb-12 pt-8 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-[var(--muted)]">Dashboard</p>
          <h1 className="mt-1 text-2xl font-semibold text-[var(--foreground)]">Repository Secret Risk</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Signed in as {session.user?.email ?? session.user?.name ?? "GitHub user"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--foreground)]"
          >
            Landing
          </Link>
          <Link
            href="/api/auth/signout"
            className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--foreground)]"
          >
            Sign out
          </Link>
        </div>
      </header>

      {!databaseReady ? (
        <section className="mt-6 rounded-xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-100">
          <div className="flex items-center gap-2 font-semibold">
            <Database className="size-4" />
            DATABASE_URL is not configured
          </div>
          <p className="mt-1 text-red-100/80">
            Add a PostgreSQL connection string to persist scan history, findings, and Stripe purchase state.
          </p>
        </section>
      ) : null}

      <section className="mt-6 flex flex-wrap gap-3">
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] px-3 py-1 text-xs text-[var(--muted)]">
          <GitBranch className="size-4" />
          {repositories.length} repos connected
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] px-3 py-1 text-xs text-[var(--muted)]">
          <ShieldCheck className="size-4" />
          Cookie access {hasAccess ? "enabled" : "locked"}
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] px-3 py-1 text-xs text-[var(--muted)]">
          <AlertCircle className="size-4" />
          Stripe purchase {subscriptionActive ? "verified" : "not verified"}
        </div>
      </section>

      {!hasAccess ? (
        <section className="mt-6 space-y-4">
          <PaywallGate />
          <PricingTable compact />
        </section>
      ) : (
        <>
          <section className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {repositories.map((repository) => (
              <RepoCard
                key={repository.id}
                repo={repository}
                lastScan={scanLookup[String(repository.id)]}
              />
            ))}
          </section>

          <section className="mt-8">
            <h2 className="text-lg font-semibold text-[var(--foreground)]">Recent findings</h2>
            {findings.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--muted)]">
                No active findings yet. Trigger a scan on one of your repositories.
              </p>
            ) : (
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {findings.map((finding) => (
                  <SecretAlert key={finding.id} finding={finding} />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}

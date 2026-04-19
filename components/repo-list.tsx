"use client";

import { useMemo, useState } from "react";
import { Loader2, LockKeyhole, RefreshCw, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type RepoItem = {
  fullName: string;
  defaultBranch: string | null;
  updatedAt: string;
};

type SuggestedRepo = {
  fullName: string;
  private: boolean;
  pushedAt: string | null;
};

type RepoListProps = {
  hasAccess: boolean;
  githubConnected: boolean;
  connectedRepos: RepoItem[];
  suggestedRepos: SuggestedRepo[];
};

export function RepoList({
  hasAccess,
  githubConnected,
  connectedRepos,
  suggestedRepos
}: RepoListProps) {
  const [inputValue, setInputValue] = useState("");
  const [activeRepo, setActiveRepo] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const quickPickRepos = useMemo(() => suggestedRepos.slice(0, 12), [suggestedRepos]);

  async function startScan(repoFullName: string) {
    setError(null);
    setMessage(null);
    setActiveRepo(repoFullName);

    try {
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          repoFullName,
          triggerSource: "manual"
        })
      });

      const body = (await response.json()) as { ok?: boolean; error?: string; mode?: string };

      if (!response.ok || !body.ok) {
        throw new Error(body.error ?? "Failed to start scan.");
      }

      setMessage(
        body.mode === "queued"
          ? `Scan queued for ${repoFullName}. Refresh in a minute to see findings.`
          : `Scan finished for ${repoFullName}. Results are now available.`
      );
      setInputValue("");
      router.refresh();
    } catch (scanError) {
      setError(scanError instanceof Error ? scanError.message : "Scan failed.");
    } finally {
      setActiveRepo(null);
    }
  }

  return (
    <Card>
      <CardContent className="p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">Repository Scanner</h2>
          <p className="mt-1 text-sm text-slate-300">
            Run full-history secret scans now, then keep the repo monitored via push webhooks.
          </p>
        </div>
        <Button
          type="button"
          onClick={() => router.refresh()}
          variant="outline"
          size="sm"
          className="gap-2"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>
      </div>

      {!githubConnected && (
        <div className="mt-5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
          Connect GitHub first so Env Secrets Scanner can read commit history and file snapshots.
          <a
            href="/api/auth/github"
            className="ml-2 inline-flex items-center rounded-md bg-amber-300 px-2 py-1 text-xs font-semibold text-slate-950 transition hover:bg-amber-200"
          >
            Connect GitHub
          </a>
        </div>
      )}

      {!hasAccess && (
        <div className="mt-5 flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
          <LockKeyhole className="h-4 w-4" />
          Scans are locked until payment is active.
        </div>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-[2fr_1fr]">
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Connected Repositories</p>
          {connectedRepos.length === 0 ? (
            <p className="mt-3 text-sm text-slate-400">No repositories connected yet.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {connectedRepos.map((repo) => {
                const scanning = activeRepo === repo.fullName;
                return (
                  <li
                    key={repo.fullName}
                    className="flex flex-col gap-3 rounded-lg border border-slate-800 bg-slate-900/80 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-medium text-slate-100">{repo.fullName}</p>
                      <p className="text-xs text-slate-400">
                        {repo.defaultBranch ?? "main"} · last synced {new Date(repo.updatedAt).toLocaleString()}
                      </p>
                    </div>
                    <Button
                      type="button"
                      disabled={!hasAccess || !githubConnected || scanning}
                      onClick={() => startScan(repo.fullName)}
                      size="sm"
                      className="gap-2"
                    >
                      {scanning ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Scanning
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Run scan
                        </>
                      )}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Quick Add Repo</p>
          <p className="mt-2 text-xs text-slate-400">Paste `owner/repo` or pick one below.</p>
          <input
            value={inputValue}
            onChange={(event) => setInputValue(event.target.value)}
            placeholder="owner/repo"
            className="mt-3 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none ring-cyan-400 transition focus:ring-2"
          />
          <Button
            type="button"
            disabled={!hasAccess || !githubConnected || !inputValue || activeRepo === inputValue}
            onClick={() => startScan(inputValue.trim())}
            variant="emerald"
            className="mt-3 w-full"
          >
            Start full scan
          </Button>

          {quickPickRepos.length > 0 && (
            <div className="mt-4 space-y-1.5">
              {quickPickRepos.map((repo) => (
                <button
                  key={repo.fullName}
                  type="button"
                  onClick={() => setInputValue(repo.fullName)}
                  className="flex w-full items-center justify-between rounded-md border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 text-left text-xs text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
                >
                  <span>{repo.fullName}</span>
                  <span className="text-[10px] uppercase tracking-[0.12em] text-slate-500">
                    {repo.private ? "private" : "public"}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {message && (
        <p className="mt-4 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
          {message}
        </p>
      )}

      {error && (
        <p className="mt-4 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
          {error}
        </p>
      )}
      </CardContent>
    </Card>
  );
}

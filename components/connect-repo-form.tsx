"use client";

import { useEffect, useMemo, useState } from "react";
import { Github, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type GitHubRepoOption = {
  id: number;
  fullName: string;
  private: boolean;
  defaultBranch: string;
};

export function ConnectRepoForm() {
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [repos, setRepos] = useState<GitHubRepoOption[]>([]);
  const [selected, setSelected] = useState("");

  async function loadRepos() {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/repos?source=github", {
        method: "GET",
        credentials: "include"
      });

      const data = (await response.json()) as {
        repos?: GitHubRepoOption[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || "Could not load repositories from GitHub");
      }

      setRepos(data.repos || []);
      if (data.repos?.length && !selected) {
        setSelected(data.repos[0].fullName);
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not load repositories from GitHub"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadRepos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedRepo = useMemo(
    () => repos.find((repo) => repo.fullName === selected) || null,
    [repos, selected]
  );

  async function connectRepo() {
    if (!selectedRepo) {
      setError("Select a repository before connecting.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/repos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: selectedRepo.fullName })
      });

      const data = (await response.json()) as {
        repoId?: number;
        error?: string;
      };

      if (!response.ok || !data.repoId) {
        throw new Error(data.error || "Unable to connect repository");
      }

      window.location.href = `/dashboard/repos/${data.repoId}`;
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Unable to connect repository"
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Github className="h-5 w-5 text-cyan-300" />
          Connect a repository
        </CardTitle>
        <CardDescription>
          Select a repo to enable full-history secret scanning and push webhooks.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <label htmlFor="repo-select" className="text-sm text-slate-300">
            GitHub repository
          </label>
          <select
            id="repo-select"
            value={selected}
            onChange={(event) => setSelected(event.target.value)}
            className="h-10 w-full rounded-md border border-slate-700 bg-slate-900 px-3 text-sm text-slate-100"
          >
            {repos.length === 0 ? (
              <option value="">No repositories found</option>
            ) : null}
            {repos.map((repo) => (
              <option key={repo.id} value={repo.fullName}>
                {repo.fullName} ({repo.private ? "private" : "public"})
              </option>
            ))}
          </select>
        </div>

        {selectedRepo ? (
          <p className="text-xs text-slate-400">Default branch: {selectedRepo.defaultBranch}</p>
        ) : null}

        <div className="flex flex-wrap gap-3">
          <Button type="button" onClick={connectRepo} disabled={submitting || loading}>
            {submitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Connecting…
              </>
            ) : (
              <>
                <Plus className="mr-2 h-4 w-4" />
                Connect repository
              </>
            )}
          </Button>
          <Button type="button" variant="secondary" onClick={loadRepos} disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Syncing…
              </>
            ) : (
              "Refresh list"
            )}
          </Button>
        </div>

        {error ? <p className="text-sm text-rose-300">{error}</p> : null}
      </CardContent>
    </Card>
  );
}

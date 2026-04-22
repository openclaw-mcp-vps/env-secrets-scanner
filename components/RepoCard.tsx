"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, Loader2, ScanSearch } from "lucide-react";

import { Button } from "@/components/ui/button";

type RepoSummary = {
  id: number;
  owner: string;
  name: string;
  fullName: string;
  defaultBranch: string | null;
  private: boolean;
};

type LastScan = {
  status: string;
  findingCount: number;
  startedAt: string;
  finishedAt: string | null;
};

type ScanApiResponse = {
  queued: boolean;
  jobId?: string;
  message?: string;
  result?: {
    findingCount: number;
    commitsScanned: number;
  };
};

type RepoCardProps = {
  repo: RepoSummary;
  locked?: boolean;
  lastScan?: LastScan;
};

const SCAN_DEPTH_OPTIONS = [
  { label: "25 commits", value: "25" },
  { label: "60 commits", value: "60" },
  { label: "120 commits", value: "120" },
];

export default function RepoCard({ repo, locked = false, lastScan }: RepoCardProps) {
  const router = useRouter();
  const [depth, setDepth] = useState("60");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const lastScanLabel = useMemo(() => {
    if (!lastScan) {
      return "No scans yet";
    }

    const timestamp = new Date(lastScan.startedAt).toLocaleString();
    return `${lastScan.status} • ${lastScan.findingCount} findings • ${timestamp}`;
  }, [lastScan]);

  const runScan = async () => {
    if (locked) {
      setFeedback("Unlock access to start scans.");
      return;
    }

    setIsSubmitting(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          repo,
          maxCommits: Number(depth),
        }),
      });

      const payload = (await response.json()) as ScanApiResponse;

      if (!response.ok) {
        setFeedback(payload.message ?? "Scan failed. Check configuration and retry.");
        return;
      }

      if (payload.queued) {
        setFeedback(`Scan queued (${payload.jobId ?? "job created"}).`);
      } else if (payload.result) {
        setFeedback(
          `Scan completed: ${payload.result.findingCount} findings across ${payload.result.commitsScanned} commits.`,
        );
      } else {
        setFeedback("Scan request accepted.");
      }

      router.refresh();
    } catch {
      setFeedback("Could not trigger scan. Check network and try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <article className="rounded-xl border border-[var(--border)] bg-[#0f1623] p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[var(--foreground)]">{repo.fullName}</h3>
          <p className="mt-1 text-xs text-[var(--muted)]">
            {repo.private ? "Private" : "Public"} • Default branch: {repo.defaultBranch ?? "main"}
          </p>
          <p className="mt-2 text-xs text-[var(--muted)]">{lastScanLabel}</p>
        </div>
        <span className="rounded-full border border-[var(--border)] px-2 py-1 text-[10px] uppercase tracking-wider text-[var(--muted)]">
          Repo ID {repo.id}
        </span>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Select.Root value={depth} onValueChange={setDepth}>
          <Select.Trigger
            className="inline-flex h-9 min-w-36 items-center justify-between rounded-lg border border-[var(--border)] bg-[#111827] px-3 text-sm text-[var(--foreground)]"
            aria-label="Scan depth"
          >
            <Select.Value />
            <Select.Icon>
              <ChevronDown className="size-4 text-[var(--muted)]" />
            </Select.Icon>
          </Select.Trigger>
          <Select.Portal>
            <Select.Content className="z-50 overflow-hidden rounded-lg border border-[var(--border)] bg-[#10161f] shadow-2xl">
              <Select.Viewport className="p-1">
                {SCAN_DEPTH_OPTIONS.map((option) => (
                  <Select.Item
                    key={option.value}
                    value={option.value}
                    className="relative flex cursor-default select-none items-center rounded-md py-2 pl-8 pr-8 text-sm text-[var(--foreground)] outline-none data-[highlighted]:bg-[#1f2937]"
                  >
                    <Select.ItemIndicator className="absolute left-2 inline-flex items-center">
                      <Check className="size-4 text-emerald-300" />
                    </Select.ItemIndicator>
                    <Select.ItemText>{option.label}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.Viewport>
            </Select.Content>
          </Select.Portal>
        </Select.Root>

        <Button
          type="button"
          onClick={runScan}
          disabled={isSubmitting || locked}
          className="h-9 gap-2 bg-[var(--accent)] text-[#0d1117] hover:bg-[var(--accent)]/90"
        >
          {isSubmitting ? <Loader2 className="size-4 animate-spin" /> : <ScanSearch className="size-4" />}
          {locked ? "Locked" : "Run Scan"}
        </Button>
      </div>

      {feedback ? <p className="mt-3 text-sm text-[var(--muted)]">{feedback}</p> : null}
    </article>
  );
}

import Link from "next/link";
import { AlertTriangle, Clock, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRelativeTime } from "@/lib/utils";
import type { RepoSummary } from "@/lib/types";

type RepoCardProps = {
  repo: RepoSummary;
};

function statusBadge(status: RepoSummary["latestScanStatus"]) {
  if (status === "completed") {
    return <Badge variant="success">Scan complete</Badge>;
  }

  if (status === "running" || status === "queued") {
    return <Badge variant="neutral">Scanning…</Badge>;
  }

  if (status === "failed") {
    return <Badge variant="critical">Scan failed</Badge>;
  }

  return <Badge variant="neutral">Not scanned yet</Badge>;
}

export function RepoCard({ repo }: RepoCardProps) {
  return (
    <Card className="border-slate-800 bg-slate-950/60 hover:border-slate-700 transition-colors">
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div>
            <CardTitle>{repo.fullName}</CardTitle>
            <CardDescription className="mt-1">
              Branch: {repo.defaultBranch} {repo.isPrivate ? "• Private" : "• Public"}
            </CardDescription>
          </div>
          {statusBadge(repo.latestScanStatus)}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-3 text-sm text-slate-300">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-400" />
            {repo.openFindings} open findings
          </span>
          <span className="inline-flex items-center gap-2 text-slate-400">
            <Clock className="h-4 w-4" />
            {repo.latestScanAt ? formatRelativeTime(repo.latestScanAt) : "No scan yet"}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href={`/dashboard/repos/${repo.id}`}
            className="inline-flex items-center gap-2 rounded-md bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
          >
            <ShieldCheck className="h-4 w-4" />
            View Findings
          </Link>
          <span className="text-xs text-slate-500">
            Actionable remediation steps are generated per finding.
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

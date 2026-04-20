import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Clock3, SearchCheck, ShieldAlert } from "lucide-react";
import { ScanResults } from "@/components/scan-results";
import { StartScanButton } from "@/components/start-scan-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { readPaidFromCookies, readSessionFromCookies } from "@/lib/auth";
import {
  getRepositoryByIdForUser,
  listFindingsForRepo,
  listScansForRepo
} from "@/lib/database";
import type { FindingRecord, ScanRecord } from "@/lib/types";
import { formatRelativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

type RepoDetailPageProps = {
  params: Promise<{ id: string }>;
};

export default async function RepoDetailPage({ params }: RepoDetailPageProps) {
  const session = await readSessionFromCookies();
  if (!session) {
    redirect("/");
  }

  const paidCookie = await readPaidFromCookies();
  if (!paidCookie || paidCookie.userId !== session.userId) {
    redirect("/dashboard");
  }

  const { id } = await params;
  const repoId = Number(id);
  if (!Number.isFinite(repoId)) {
    notFound();
  }

  const repo = await getRepositoryByIdForUser(repoId, session.userId);
  if (!repo) {
    notFound();
  }

  const [scanRows, findingRows] = await Promise.all([
    listScansForRepo(repoId, 12),
    listFindingsForRepo(repoId, 500)
  ]);

  const scans: ScanRecord[] = scanRows.map((scan: {
    id: number | string;
    status: "queued" | "running" | "completed" | "failed";
    mode: "full-history" | "push";
    total_commits: number;
    findings_count: number;
    triggered_by: string;
    error_message: string | null;
    started_at: string | null;
    completed_at: string | null;
    created_at: string;
  }) => ({
    id: Number(scan.id),
    status: scan.status,
    mode: scan.mode,
    totalCommits: scan.total_commits,
    findingsCount: scan.findings_count,
    triggeredBy: scan.triggered_by,
    errorMessage: scan.error_message,
    startedAt: scan.started_at,
    completedAt: scan.completed_at,
    createdAt: scan.created_at
  }));

  const findings: FindingRecord[] = findingRows.map((finding: {
    id: number | string;
    secret_type: string;
    severity: "critical" | "high" | "medium";
    value_preview: string;
    file_path: string | null;
    commit_sha: string | null;
    commit_url: string | null;
    line_number: number | null;
    remediation: string;
    verification_state: "unverified" | "likely_live" | "likely_invalid";
    status: "open" | "resolved";
    created_at: string;
  }) => ({
    id: Number(finding.id),
    secretType: finding.secret_type,
    severity: finding.severity,
    valuePreview: finding.value_preview,
    filePath: finding.file_path,
    commitSha: finding.commit_sha,
    commitUrl: finding.commit_url,
    lineNumber: finding.line_number,
    remediation: finding.remediation,
    verificationState: finding.verification_state,
    status: finding.status,
    createdAt: finding.created_at
  }));

  const latestScan = scans[0] ?? null;

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-6 py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm text-cyan-300">
            <ArrowLeft className="h-4 w-4" />
            Back to dashboard
          </Link>
          <h1 className="mt-3 text-3xl font-semibold text-slate-100">{repo.full_name}</h1>
          <p className="mt-1 text-sm text-slate-400">
            Default branch: {repo.default_branch} {repo.is_private ? "• Private" : "• Public"}
          </p>
        </div>
        <StartScanButton repoId={repoId} />
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-4 w-4 text-rose-300" />
              Open findings
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold text-slate-100">{findings.length}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <SearchCheck className="h-4 w-4 text-cyan-300" />
              Latest scan
            </CardTitle>
          </CardHeader>
          <CardContent>
            {latestScan ? (
              <div className="space-y-1 text-sm text-slate-300">
                <p>
                  <Badge variant={latestScan.status === "completed" ? "success" : "neutral"}>
                    {latestScan.status}
                  </Badge>
                </p>
                <p>{latestScan.totalCommits} commits scanned</p>
                <p>{latestScan.findingsCount} findings stored</p>
              </div>
            ) : (
              <p className="text-sm text-slate-400">No scans yet.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Clock3 className="h-4 w-4 text-cyan-300" />
              Last activity
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-slate-300">
              {latestScan ? formatRelativeTime(latestScan.createdAt) : "No activity yet"}
            </p>
          </CardContent>
        </Card>
      </section>

      <section className="mt-8">
        <ScanResults findings={findings} />
      </section>
    </main>
  );
}

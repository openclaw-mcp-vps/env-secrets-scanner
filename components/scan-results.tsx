"use client";

import { useMemo } from "react";
import {
  ResponsiveContainer,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Bar
} from "recharts";
import { AlertTriangle, CheckCircle2, Clock3, XCircle } from "lucide-react";

type ScanRecord = {
  id: string;
  repoFullName: string;
  status: "queued" | "running" | "completed" | "failed";
  findingsCount: number;
  commitCount: number;
  triggerSource: string;
  createdAt: string;
  errorMessage: string | null;
};

type FindingRecord = {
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
};

type ScanResultsProps = {
  scans: ScanRecord[];
  findings: FindingRecord[];
};

function statusIcon(status: ScanRecord["status"]) {
  if (status === "completed") {
    return <CheckCircle2 className="h-4 w-4 text-emerald-400" />;
  }

  if (status === "failed") {
    return <XCircle className="h-4 w-4 text-rose-400" />;
  }

  if (status === "running") {
    return <Clock3 className="h-4 w-4 text-cyan-400" />;
  }

  return <Clock3 className="h-4 w-4 text-slate-400" />;
}

export function ScanResults({ scans, findings }: ScanResultsProps) {
  const findingsByType = useMemo(() => {
    const map = new Map<string, number>();
    for (const finding of findings) {
      map.set(finding.secretType, (map.get(finding.secretType) ?? 0) + 1);
    }

    return [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([type, count]) => ({ type, count }));
  }, [findings]);

  return (
    <section className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <h2 className="text-xl font-semibold text-slate-100">Recent Scan Runs</h2>
        <p className="mt-1 text-sm text-slate-300">Status across manual and webhook-triggered scans.</p>

        {scans.length === 0 ? (
          <p className="mt-4 text-sm text-slate-400">No scans yet. Start one above to see findings and remediation guidance.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {scans.map((scan) => (
              <li key={scan.id} className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {statusIcon(scan.status)}
                    <p className="font-medium text-slate-100">{scan.repoFullName}</p>
                    <span className="rounded-full border border-slate-700 px-2 py-0.5 text-[10px] uppercase tracking-[0.14em] text-slate-400">
                      {scan.triggerSource}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">{new Date(scan.createdAt).toLocaleString()}</p>
                </div>
                <p className="mt-2 text-xs text-slate-300">
                  {scan.commitCount} commits analyzed · {scan.findingsCount} findings
                </p>
                {scan.errorMessage && (
                  <p className="mt-2 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-1.5 text-xs text-rose-200">
                    {scan.errorMessage}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-5">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <h3 className="text-lg font-semibold text-slate-100">Finding Distribution</h3>
          <p className="mt-1 text-xs text-slate-400">Top secret types detected across monitored repos.</p>
          {findingsByType.length === 0 ? (
            <p className="mt-4 text-sm text-slate-400">No findings found so far.</p>
          ) : (
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={findingsByType} margin={{ top: 4, right: 12, left: -16, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                  <XAxis dataKey="type" tick={{ fill: "#9ca3af", fontSize: 11 }} interval={0} angle={-24} height={64} />
                  <YAxis tick={{ fill: "#9ca3af", fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#020617",
                      border: "1px solid #1f2937",
                      color: "#e2e8f0"
                    }}
                  />
                  <Bar dataKey="count" fill="#22d3ee" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <h3 className="text-lg font-semibold text-slate-100">Latest Critical Findings</h3>
          {findings.length === 0 ? (
            <p className="mt-3 text-sm text-slate-400">No secrets detected in recent scans.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {findings.slice(0, 5).map((finding) => (
                <li key={finding.id} className="rounded-lg border border-slate-800 bg-slate-950/80 p-3">
                  <p className="flex items-center gap-2 text-sm font-medium text-slate-100">
                    <AlertTriangle className="h-4 w-4 text-amber-400" />
                    {finding.secretType}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {finding.repoFullName} · {finding.filePath}
                  </p>
                  <p className="mt-1 text-xs text-slate-300">{finding.snippet}</p>
                  <p className="mt-2 text-xs text-emerald-300">Fix: {finding.remediation}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

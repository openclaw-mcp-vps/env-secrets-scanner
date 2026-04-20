"use client";

import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import * as Select from "@radix-ui/react-select";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  CircleAlert,
  ExternalLink,
  ShieldAlert,
  X
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { FindingRecord } from "@/lib/types";
import { formatRelativeTime } from "@/lib/utils";

const severityOrder = {
  critical: 0,
  high: 1,
  medium: 2
} as const;

type ScanResultsProps = {
  findings: FindingRecord[];
};

function severityVariant(severity: FindingRecord["severity"]) {
  if (severity === "critical") {
    return "critical" as const;
  }
  if (severity === "high") {
    return "high" as const;
  }
  return "medium" as const;
}

export function ScanResults({ findings }: ScanResultsProps) {
  const [selectedSeverity, setSelectedSeverity] = React.useState("all");
  const [selectedFinding, setSelectedFinding] = React.useState<FindingRecord | null>(null);

  const filtered = React.useMemo(() => {
    const list =
      selectedSeverity === "all"
        ? findings
        : findings.filter((finding) => finding.severity === selectedSeverity);

    return list.slice().sort((a, b) => {
      if (severityOrder[a.severity] !== severityOrder[b.severity]) {
        return severityOrder[a.severity] - severityOrder[b.severity];
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [findings, selectedSeverity]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-slate-100">Detected Secrets</h2>

        <Select.Root value={selectedSeverity} onValueChange={setSelectedSeverity}>
          <Select.Trigger className="inline-flex h-10 min-w-40 items-center justify-between rounded-md border border-slate-700 bg-slate-900 px-3 text-sm text-slate-200">
            <Select.Value />
            <Select.Icon>
              <ChevronDown className="h-4 w-4 text-slate-400" />
            </Select.Icon>
          </Select.Trigger>
          <Select.Portal>
            <Select.Content className="z-50 overflow-hidden rounded-md border border-slate-700 bg-slate-900 p-1 shadow-lg">
              <Select.Viewport>
                <Select.Item
                  value="all"
                  className="relative flex cursor-pointer items-center rounded px-8 py-2 text-sm text-slate-200 outline-none hover:bg-slate-800"
                >
                  <Select.ItemText>All severities</Select.ItemText>
                  <Select.ItemIndicator className="absolute left-2">
                    <Check className="h-4 w-4 text-cyan-400" />
                  </Select.ItemIndicator>
                </Select.Item>
                <Select.Item
                  value="critical"
                  className="relative flex cursor-pointer items-center rounded px-8 py-2 text-sm text-slate-200 outline-none hover:bg-slate-800"
                >
                  <Select.ItemText>Critical</Select.ItemText>
                  <Select.ItemIndicator className="absolute left-2">
                    <Check className="h-4 w-4 text-cyan-400" />
                  </Select.ItemIndicator>
                </Select.Item>
                <Select.Item
                  value="high"
                  className="relative flex cursor-pointer items-center rounded px-8 py-2 text-sm text-slate-200 outline-none hover:bg-slate-800"
                >
                  <Select.ItemText>High</Select.ItemText>
                  <Select.ItemIndicator className="absolute left-2">
                    <Check className="h-4 w-4 text-cyan-400" />
                  </Select.ItemIndicator>
                </Select.Item>
                <Select.Item
                  value="medium"
                  className="relative flex cursor-pointer items-center rounded px-8 py-2 text-sm text-slate-200 outline-none hover:bg-slate-800"
                >
                  <Select.ItemText>Medium</Select.ItemText>
                  <Select.ItemIndicator className="absolute left-2">
                    <Check className="h-4 w-4 text-cyan-400" />
                  </Select.ItemIndicator>
                </Select.Item>
              </Select.Viewport>
            </Select.Content>
          </Select.Portal>
        </Select.Root>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-6 text-sm text-slate-400">
          No findings for this filter.
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-900/80 text-slate-300">
              <tr>
                <th className="px-4 py-3 font-medium">Severity</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Location</th>
                <th className="px-4 py-3 font-medium">Detected</th>
                <th className="px-4 py-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((finding) => (
                <tr key={finding.id} className="border-t border-slate-800 bg-slate-950/60">
                  <td className="px-4 py-3 align-top">
                    <Badge variant={severityVariant(finding.severity)}>{finding.severity}</Badge>
                  </td>
                  <td className="px-4 py-3 align-top text-slate-100">{finding.secretType}</td>
                  <td className="px-4 py-3 align-top text-slate-300">
                    <p>{finding.filePath || "Unknown file"}</p>
                    <p className="text-xs text-slate-500">
                      {finding.lineNumber ? `Line ${finding.lineNumber}` : "Line unavailable"}
                    </p>
                  </td>
                  <td className="px-4 py-3 align-top text-slate-400">
                    {formatRelativeTime(finding.createdAt)}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <button
                      type="button"
                      onClick={() => setSelectedFinding(finding)}
                      className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700"
                    >
                      <CircleAlert className="h-3.5 w-3.5" />
                      Review fix
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog.Root
        open={Boolean(selectedFinding)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedFinding(null);
          }
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 rounded-xl border border-slate-700 bg-[#0f172a] p-6 text-slate-100 shadow-2xl">
            {selectedFinding ? (
              <>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <Dialog.Title className="text-lg font-semibold">
                      {selectedFinding.secretType}
                    </Dialog.Title>
                    <Dialog.Description className="mt-1 text-sm text-slate-400">
                      {selectedFinding.filePath || "Unknown file"}
                      {selectedFinding.lineNumber ? ` • line ${selectedFinding.lineNumber}` : ""}
                    </Dialog.Description>
                  </div>
                  <Dialog.Close className="rounded-md border border-slate-700 p-2 text-slate-400 hover:bg-slate-800">
                    <X className="h-4 w-4" />
                  </Dialog.Close>
                </div>

                <div className="mt-5 space-y-4">
                  <div className="rounded-md border border-slate-800 bg-slate-900/70 p-4">
                    <p className="text-xs uppercase tracking-wide text-slate-400">Leaked value preview</p>
                    <p className="mt-2 font-mono text-sm text-slate-100">
                      {selectedFinding.valuePreview}
                    </p>
                  </div>

                  <div className="rounded-md border border-slate-800 bg-slate-900/70 p-4">
                    <p className="flex items-center gap-2 text-sm font-medium text-slate-200">
                      <ShieldAlert className="h-4 w-4 text-cyan-400" />
                      Remediation
                    </p>
                    <p className="mt-2 text-sm text-slate-300">{selectedFinding.remediation}</p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-800 bg-slate-900/70 p-4 text-sm text-slate-300">
                    <span className="inline-flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-amber-400" />
                      Verification: {selectedFinding.verificationState.replace("_", " ")}
                    </span>
                    {selectedFinding.commitUrl ? (
                      <a
                        href={selectedFinding.commitUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200"
                      >
                        Open commit
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    ) : null}
                  </div>
                </div>
              </>
            ) : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

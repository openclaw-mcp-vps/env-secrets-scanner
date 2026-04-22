"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { AlertTriangle, ShieldAlert, X } from "lucide-react";

type SecretAlertProps = {
  finding: {
    id: string;
    secretType: string;
    severity: "critical" | "high" | "medium";
    filePath: string;
    lineNumber: number;
    commitSha: string;
    valuePreview: string;
    entropy: number;
    remediation: string;
    sourceSnippet: string;
    createdAt: string;
  };
};

const severityTone: Record<SecretAlertProps["finding"]["severity"], string> = {
  critical: "border-red-400/40 bg-red-500/10 text-red-200",
  high: "border-amber-400/40 bg-amber-500/10 text-amber-100",
  medium: "border-blue-400/40 bg-blue-500/10 text-blue-100",
};

export default function SecretAlert({ finding }: SecretAlertProps) {
  return (
    <article className="rounded-xl border border-[var(--border)] bg-[#0f1623] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="size-4 text-[var(--danger)]" />
          <p className="text-sm font-semibold text-[var(--foreground)]">{finding.secretType}</p>
        </div>

        <span
          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${severityTone[finding.severity]}`}
        >
          {finding.severity}
        </span>
      </div>

      <div className="mt-2 text-xs text-[var(--muted)]">
        <p>
          {finding.filePath}:{finding.lineNumber} • {finding.commitSha.slice(0, 12)}
        </p>
        <p className="mt-1 font-mono text-[11px] text-[var(--foreground)]">{finding.valuePreview}</p>
      </div>

      <div className="mt-3 flex items-center justify-between">
        <span className="inline-flex items-center gap-1 text-xs text-[var(--warning)]">
          <AlertTriangle className="size-3.5" />
          Entropy {finding.entropy.toFixed(2)}
        </span>

        <Dialog.Root>
          <Dialog.Trigger className="rounded-md border border-[var(--border)] px-2 py-1 text-xs text-[var(--foreground)] transition hover:border-[var(--accent)]">
            Remediation
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm" />
            <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[95vw] max-w-xl -translate-x-1/2 -translate-y-1/2 rounded-xl border border-[var(--border)] bg-[#0d1117] p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-4">
                <Dialog.Title className="text-lg font-semibold text-[var(--foreground)]">
                  {finding.secretType} exposed
                </Dialog.Title>
                <Dialog.Close className="rounded-md p-1 text-[var(--muted)] transition hover:bg-[#1f2937] hover:text-[var(--foreground)]">
                  <X className="size-4" />
                </Dialog.Close>
              </div>

              <p className="mt-1 text-sm text-[var(--muted)]">
                {finding.filePath}:{finding.lineNumber} • detected {new Date(finding.createdAt).toLocaleString()}
              </p>

              <div className="mt-4 space-y-3 text-sm text-[var(--foreground)]">
                <div>
                  <p className="mb-1 text-xs uppercase tracking-wider text-[var(--muted)]">Matched Value</p>
                  <code className="block overflow-x-auto rounded-lg border border-[var(--border)] bg-[#111827] p-2 text-xs">
                    {finding.valuePreview}
                  </code>
                </div>

                <div>
                  <p className="mb-1 text-xs uppercase tracking-wider text-[var(--muted)]">Source Line</p>
                  <pre className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[#111827] p-2 text-xs">
                    {finding.sourceSnippet}
                  </pre>
                </div>

                <div>
                  <p className="mb-1 text-xs uppercase tracking-wider text-[var(--muted)]">Fix Guidance</p>
                  <p className="rounded-lg border border-[var(--border)] bg-[#111827] p-2 text-sm">
                    {finding.remediation}
                  </p>
                </div>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
    </article>
  );
}

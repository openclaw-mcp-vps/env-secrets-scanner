export type RepoSummary = {
  id: number;
  owner: string;
  name: string;
  fullName: string;
  isPrivate: boolean;
  defaultBranch: string;
  openFindings: number;
  latestScanAt: string | null;
  latestScanStatus: string | null;
};

export type ScanRecord = {
  id: number;
  status: "queued" | "running" | "completed" | "failed";
  mode: "full-history" | "push";
  totalCommits: number;
  findingsCount: number;
  triggeredBy: string;
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
};

export type FindingRecord = {
  id: number;
  secretType: string;
  severity: "critical" | "high" | "medium";
  valuePreview: string;
  filePath: string | null;
  commitSha: string | null;
  commitUrl: string | null;
  lineNumber: number | null;
  remediation: string;
  verificationState: "unverified" | "likely_live" | "likely_invalid";
  status: "open" | "resolved";
  createdAt: string;
};

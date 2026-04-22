import {
  completeScanRecord,
  createScanRecord,
  insertFindings,
  upsertRepository,
} from "@/lib/database";
import {
  fetchCommitFileSnapshots,
  listRecentCommits,
  type GitHubRepository,
} from "@/lib/github";
import { scanSnapshots } from "@/lib/scanner";

export type ScanJobPayload = {
  repo: GitHubRepository;
  accessToken: string;
  triggeredBy: "manual" | "webhook";
  maxCommits?: number;
  commitShas?: string[];
};

export type ScanExecutionResult = {
  scanId: string;
  repoId: number;
  commitsScanned: number;
  findingsFound: number;
};

export async function runScanJob(payload: ScanJobPayload): Promise<ScanExecutionResult> {
  const commitLimit = Math.min(payload.maxCommits ?? 60, 180);

  await upsertRepository(payload.repo);

  const scanId = await createScanRecord({
    repoId: payload.repo.id,
    triggeredBy: payload.triggeredBy,
  });

  let commitsScanned = 0;
  let findingsFound = 0;

  try {
    const targetShas = payload.commitShas?.length
      ? payload.commitShas.slice(0, commitLimit)
      : (
          await listRecentCommits({
            accessToken: payload.accessToken,
            owner: payload.repo.owner,
            repo: payload.repo.name,
            limit: commitLimit,
          })
        ).map((commit) => commit.sha);

    for (const sha of targetShas) {
      const snapshots = await fetchCommitFileSnapshots({
        accessToken: payload.accessToken,
        owner: payload.repo.owner,
        repo: payload.repo.name,
        commitSha: sha,
        commitUrl: `https://github.com/${payload.repo.fullName}/commit/${sha}`,
      });

      if (snapshots.length === 0) {
        continue;
      }

      commitsScanned += 1;

      const findings = scanSnapshots(snapshots);
      findingsFound += findings.length;

      if (findings.length > 0) {
        await insertFindings(
          findings.map((finding) => ({
            scanId,
            repoId: payload.repo.id,
            commitSha: finding.commitSha,
            commitUrl: finding.commitUrl,
            filePath: finding.filePath,
            lineNumber: finding.lineNumber,
            secretType: finding.secretType,
            severity: finding.severity,
            entropy: finding.entropy,
            valuePreview: finding.valuePreview,
            remediation: finding.remediation,
            sourceSnippet: finding.sourceSnippet,
            fingerprint: finding.fingerprint,
          })),
        );
      }
    }

    await completeScanRecord({
      scanId,
      repoId: payload.repo.id,
      status: "completed",
      commitCount: commitsScanned,
      findingCount: findingsFound,
    });

    return {
      scanId,
      repoId: payload.repo.id,
      commitsScanned,
      findingsFound,
    };
  } catch (error) {
    await completeScanRecord({
      scanId,
      repoId: payload.repo.id,
      status: "failed",
      commitCount: commitsScanned,
      findingCount: findingsFound,
    });

    throw error;
  }
}

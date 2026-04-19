import {
  getSession,
  insertFindings,
  updateScanRun,
  upsertRepo,
  type FindingInsert
} from "@/lib/database";
import {
  getCommitPatch,
  getFileContentAtRef,
  getRepoByFullName,
  listHeadTextFiles,
  listRecentCommitShas
} from "@/lib/github";
import { scanPatch, scanText } from "@/lib/scanner";
import type { ScanJobPayload } from "@/lib/queue";

const DEFAULT_MAX_COMMITS = 120;
const DEFAULT_MAX_HEAD_FILES = 120;
const DEFAULT_MAX_FINDINGS = 300;

function splitFullName(fullName: string) {
  const [owner, repo] = fullName.split("/");
  if (!owner || !repo) {
    throw new Error("Repository must be owner/name.");
  }

  return { owner, repo };
}

export async function processScanJob(payload: ScanJobPayload) {
  await updateScanRun(payload.scanRunId, { status: "running", errorMessage: null });

  try {
    const session = await getSession(payload.sessionToken);
    if (!session?.github_access_token) {
      throw new Error("GitHub account is not connected for this workspace session.");
    }

    const { owner, repo } = splitFullName(payload.repoFullName);
    const repoInfo = await getRepoByFullName(session.github_access_token, payload.repoFullName);

    await upsertRepo({
      sessionToken: payload.sessionToken,
      owner: repoInfo.owner,
      name: repoInfo.name,
      fullName: repoInfo.fullName,
      defaultBranch: repoInfo.defaultBranch
    });

    const maxCommits = Number.parseInt(process.env.SCAN_MAX_COMMITS ?? "", 10) || DEFAULT_MAX_COMMITS;
    const maxHeadFiles = Number.parseInt(process.env.SCAN_MAX_HEAD_FILES ?? "", 10) || DEFAULT_MAX_HEAD_FILES;
    const maxFindings = Number.parseInt(process.env.SCAN_MAX_FINDINGS ?? "", 10) || DEFAULT_MAX_FINDINGS;

    const commitShas = payload.commitSha
      ? [payload.commitSha]
      : await listRecentCommitShas({
          accessToken: session.github_access_token,
          owner,
          repo,
          maxCommits
        });

    const deduped = new Map<string, FindingInsert>();

    for (const sha of commitShas) {
      const commit = await getCommitPatch({
        accessToken: session.github_access_token,
        owner,
        repo,
        ref: sha
      });

      for (const file of commit.files) {
        if (!file.patch) {
          continue;
        }

        const findings = scanPatch({
          patch: file.patch,
          filePath: file.filename,
          commitSha: commit.sha,
          maxFindings: 20
        });

        for (const finding of findings) {
          deduped.set(finding.fingerprint, {
            secretType: finding.secretType,
            confidence: finding.confidence,
            filePath: finding.filePath,
            commitSha: finding.commitSha,
            snippet: finding.snippet,
            remediation: finding.remediation,
            entropy: finding.entropy,
            fingerprint: finding.fingerprint
          });

          if (deduped.size >= maxFindings) {
            break;
          }
        }

        if (deduped.size >= maxFindings) {
          break;
        }
      }

      if (deduped.size >= maxFindings) {
        break;
      }
    }

    const headFiles = await listHeadTextFiles({
      accessToken: session.github_access_token,
      owner,
      repo,
      branch: repoInfo.defaultBranch,
      maxFiles: maxHeadFiles
    });

    for (const filePath of headFiles) {
      const content = await getFileContentAtRef({
        accessToken: session.github_access_token,
        owner,
        repo,
        path: filePath,
        ref: repoInfo.defaultBranch
      }).catch(() => null);

      if (!content) {
        continue;
      }

      const findings = scanText({
        content,
        filePath,
        maxFindings: 15
      });

      for (const finding of findings) {
        deduped.set(finding.fingerprint, {
          secretType: finding.secretType,
          confidence: finding.confidence,
          filePath: finding.filePath,
          commitSha: finding.commitSha,
          snippet: finding.snippet,
          remediation: finding.remediation,
          entropy: finding.entropy,
          fingerprint: finding.fingerprint
        });

        if (deduped.size >= maxFindings) {
          break;
        }
      }

      if (deduped.size >= maxFindings) {
        break;
      }
    }

    const findings = [...deduped.values()].slice(0, maxFindings);
    await insertFindings(payload.scanRunId, findings);

    await updateScanRun(payload.scanRunId, {
      status: "completed",
      findingsCount: findings.length,
      commitCount: commitShas.length,
      errorMessage: null
    });

    return {
      scanRunId: payload.scanRunId,
      commitCount: commitShas.length,
      findingsCount: findings.length
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown scan error.";
    await updateScanRun(payload.scanRunId, {
      status: "failed",
      errorMessage: message
    });
    throw error;
  }
}

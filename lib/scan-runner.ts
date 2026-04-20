import {
  createScan,
  getGithubTokenForUser,
  getRepositoryById,
  insertFindings,
  markScanCompleted,
  markScanFailed,
  markScanRunning
} from "@/lib/database";
import { getCommitScanData, listCommitShas } from "@/lib/github";
import { scanCommitDiff } from "@/lib/scanner";

export type FullHistoryScanJob = {
  type: "full-history";
  repoId: number;
  triggeredBy: string;
  scanId?: number;
};

export type PushScanJob = {
  type: "push";
  repoId: number;
  commitShas: string[];
  triggeredBy: string;
  scanId?: number;
};

export type ScanJob = FullHistoryScanJob | PushScanJob;

async function getRepoAndToken(repoId: number) {
  const repo = await getRepositoryById(repoId);
  if (!repo) {
    throw new Error(`Repository ${repoId} not found.`);
  }

  const token = await getGithubTokenForUser(Number(repo.user_id));
  if (!token) {
    throw new Error("GitHub token not available for repository owner.");
  }

  return { repo, token };
}

async function processCommitSet(input: {
  repoId: number;
  scanId: number;
  owner: string;
  repo: string;
  accessToken: string;
  commitShas: string[];
}) {
  let totalFindings = 0;

  for (const sha of input.commitShas) {
    const commit = await getCommitScanData({
      accessToken: input.accessToken,
      owner: input.owner,
      repo: input.repo,
      sha
    });

    const findings = await scanCommitDiff({
      commitSha: commit.sha,
      commitUrl: commit.htmlUrl,
      files: commit.files
    });

    const inserted = await insertFindings(input.scanId, input.repoId, findings);
    totalFindings += inserted;
  }

  return totalFindings;
}

export async function executeScanJob(job: ScanJob) {
  const { repo, token } = await getRepoAndToken(job.repoId);
  const scanRecord =
    job.scanId ??
    (
      await createScan({
        repoId: job.repoId,
        mode: job.type,
        triggeredBy: job.triggeredBy
      })
    ).id;

  const scanId = Number(scanRecord);

  try {
    await markScanRunning(scanId);

    let commitShas: string[] = [];

    if (job.type === "full-history") {
      const maxCommits = Number(process.env.SCAN_MAX_COMMITS || "400");
      commitShas = await listCommitShas({
        accessToken: token,
        owner: repo.owner,
        repo: repo.name,
        branch: repo.default_branch,
        maxCommits
      });
    } else {
      commitShas = job.commitShas;
    }

    const findingsCount = await processCommitSet({
      repoId: job.repoId,
      scanId,
      owner: repo.owner,
      repo: repo.name,
      accessToken: token,
      commitShas
    });

    await markScanCompleted({
      scanId,
      totalCommits: commitShas.length,
      findingsCount
    });

    return {
      scanId,
      totalCommits: commitShas.length,
      findingsCount
    };
  } catch (error) {
    await markScanFailed(
      scanId,
      error instanceof Error ? error.message : "Unknown scan failure"
    );
    throw error;
  }
}

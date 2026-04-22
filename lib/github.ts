import { createHmac, timingSafeEqual } from "node:crypto";

import { Octokit } from "@octokit/rest";

export type GitHubRepository = {
  id: number;
  owner: string;
  name: string;
  fullName: string;
  defaultBranch: string | null;
  private: boolean;
};

export type GitHubCommitSummary = {
  sha: string;
  htmlUrl: string;
};

export type CommitFileSnapshot = {
  filePath: string;
  content: string;
  commitSha: string;
  commitUrl: string;
};

function getClient(accessToken: string): Octokit {
  return new Octokit({
    auth: accessToken,
  });
}

async function fetchRawFile(rawUrl: string, accessToken: string): Promise<string | null> {
  const response = await fetch(rawUrl, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/vnd.github.v3.raw",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    return null;
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/octet-stream")) {
    return null;
  }

  return response.text();
}

export async function listUserRepositories(
  accessToken: string,
  limit = 24,
): Promise<GitHubRepository[]> {
  const octokit = getClient(accessToken);

  const response = await octokit.repos.listForAuthenticatedUser({
    sort: "pushed",
    per_page: Math.min(limit, 100),
    affiliation: "owner,collaborator",
  });

  return response.data.slice(0, limit).map((repository) => ({
    id: repository.id,
    owner: repository.owner?.login ?? "unknown",
    name: repository.name,
    fullName: repository.full_name,
    defaultBranch: repository.default_branch,
    private: repository.private,
  }));
}

export async function listRecentCommits(args: {
  accessToken: string;
  owner: string;
  repo: string;
  limit: number;
}): Promise<GitHubCommitSummary[]> {
  const octokit = getClient(args.accessToken);

  const response = await octokit.repos.listCommits({
    owner: args.owner,
    repo: args.repo,
    per_page: Math.min(args.limit, 100),
  });

  return response.data.map((commit) => ({
    sha: commit.sha,
    htmlUrl: commit.html_url,
  }));
}

export async function fetchCommitFileSnapshots(args: {
  accessToken: string;
  owner: string;
  repo: string;
  commitSha: string;
  commitUrl?: string;
  maxFiles?: number;
}): Promise<CommitFileSnapshot[]> {
  const octokit = getClient(args.accessToken);

  const response = await octokit.repos.getCommit({
    owner: args.owner,
    repo: args.repo,
    ref: args.commitSha,
  });

  const commitUrl = args.commitUrl ?? response.data.html_url;
  const files = (response.data.files ?? []).slice(0, args.maxFiles ?? 40);
  const snapshots: CommitFileSnapshot[] = [];

  for (const file of files) {
    if (file.status === "removed") {
      continue;
    }

    if (!file.filename) {
      continue;
    }

    if ((file.changes ?? 0) > 1000) {
      continue;
    }

    let content: string | null = null;

    if (file.raw_url) {
      content = await fetchRawFile(file.raw_url, args.accessToken);
    }

    if (!content && file.patch) {
      content = file.patch;
    }

    if (!content) {
      continue;
    }

    snapshots.push({
      filePath: file.filename,
      content,
      commitSha: args.commitSha,
      commitUrl,
    });
  }

  return snapshots;
}

export function verifyGitHubWebhookSignature(args: {
  payload: string;
  signatureHeader: string | null;
  secret: string;
}): boolean {
  if (!args.signatureHeader?.startsWith("sha256=")) {
    return false;
  }

  const incomingSignatureHex = args.signatureHeader.replace("sha256=", "");
  const expectedDigest = createHmac("sha256", args.secret).update(args.payload).digest("hex");

  try {
    const incoming = Buffer.from(incomingSignatureHex, "hex");
    const expected = Buffer.from(expectedDigest, "hex");

    if (incoming.length !== expected.length) {
      return false;
    }

    return timingSafeEqual(incoming, expected);
  } catch {
    return false;
  }
}

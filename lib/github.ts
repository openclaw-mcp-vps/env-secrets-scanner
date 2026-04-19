import crypto from "crypto";
import { Octokit } from "@octokit/rest";
import { z } from "zod";

const githubTokenResponse = z.object({
  access_token: z.string(),
  scope: z.string().optional(),
  token_type: z.string().optional()
});

const githubUserResponse = z.object({
  login: z.string(),
  id: z.number(),
  avatar_url: z.string().url().optional().nullable(),
  html_url: z.string().url().optional().nullable()
});

export type GitHubRepoSummary = {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  private: boolean;
  defaultBranch: string;
  pushedAt: string | null;
  htmlUrl: string;
};

export type CommitPatch = {
  sha: string;
  message: string;
  committedAt: string;
  files: Array<{
    filename: string;
    status: string;
    patch: string | null;
    additions: number;
    deletions: number;
  }>;
};

function stateSecret() {
  return process.env.GITHUB_OAUTH_STATE_SECRET ?? "dev-oauth-state-secret";
}

function base64UrlEncode(value: string) {
  return Buffer.from(value).toString("base64url");
}

function base64UrlDecode(value: string) {
  return Buffer.from(value, "base64url").toString("utf8");
}

export function createSignedState(sessionToken: string) {
  const payload = JSON.stringify({
    sessionToken,
    nonce: crypto.randomUUID(),
    iat: Date.now()
  });

  const payloadB64 = base64UrlEncode(payload);
  const sig = crypto
    .createHmac("sha256", stateSecret())
    .update(payloadB64)
    .digest("base64url");

  return `${payloadB64}.${sig}`;
}

export function readSignedState(state: string) {
  const [payloadB64, sig] = state.split(".");
  if (!payloadB64 || !sig) {
    throw new Error("Invalid OAuth state format.");
  }

  const expectedSig = crypto
    .createHmac("sha256", stateSecret())
    .update(payloadB64)
    .digest("base64url");

  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
    throw new Error("OAuth state signature mismatch.");
  }

  const parsed = z
    .object({
      sessionToken: z.string().min(12),
      nonce: z.string().min(1),
      iat: z.number()
    })
    .parse(JSON.parse(base64UrlDecode(payloadB64)));

  const maxAgeMs = 10 * 60 * 1000;
  if (Date.now() - parsed.iat > maxAgeMs) {
    throw new Error("OAuth state expired.");
  }

  return parsed;
}

export function getGitHubOAuthUrl(state: string) {
  const clientId = process.env.GITHUB_CLIENT_ID;
  if (!clientId) {
    throw new Error("GITHUB_CLIENT_ID is required.");
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const callbackUrl = `${appUrl}/api/auth/github`;

  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", callbackUrl);
  url.searchParams.set("scope", "repo read:org admin:repo_hook");
  url.searchParams.set("state", state);

  return url.toString();
}

export async function exchangeGitHubCode(code: string) {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error("Missing GitHub OAuth credentials.");
  }

  const response = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code
    })
  });

  if (!response.ok) {
    throw new Error(`GitHub token exchange failed with status ${response.status}.`);
  }

  const json = await response.json();
  return githubTokenResponse.parse(json).access_token;
}

function octokitForToken(accessToken: string) {
  return new Octokit({ auth: accessToken });
}

export async function fetchGitHubUser(accessToken: string) {
  const octokit = octokitForToken(accessToken);
  const { data } = await octokit.users.getAuthenticated();

  return githubUserResponse.parse(data);
}

export async function listGitHubRepos(accessToken: string) {
  const octokit = octokitForToken(accessToken);

  const repos = await octokit.paginate(octokit.repos.listForAuthenticatedUser, {
    affiliation: "owner,collaborator,organization_member",
    sort: "pushed",
    per_page: 100
  });

  return repos.slice(0, 100).map<GitHubRepoSummary>((repo) => ({
    id: repo.id,
    name: repo.name,
    fullName: repo.full_name,
    owner: repo.owner?.login ?? repo.full_name.split("/")[0],
    private: repo.private,
    defaultBranch: repo.default_branch,
    pushedAt: repo.pushed_at,
    htmlUrl: repo.html_url
  }));
}

export async function getRepoByFullName(accessToken: string, fullName: string) {
  const [owner, repo] = fullName.split("/");
  if (!owner || !repo) {
    throw new Error("Repository must be in owner/name format.");
  }

  const octokit = octokitForToken(accessToken);
  const { data } = await octokit.repos.get({ owner, repo });

  return {
    id: data.id,
    name: data.name,
    fullName: data.full_name,
    owner: data.owner.login,
    private: data.private,
    defaultBranch: data.default_branch,
    pushedAt: data.pushed_at,
    htmlUrl: data.html_url
  } satisfies GitHubRepoSummary;
}

export async function listRecentCommitShas(params: {
  accessToken: string;
  owner: string;
  repo: string;
  maxCommits: number;
}) {
  const octokit = octokitForToken(params.accessToken);
  const commits: string[] = [];
  const perPage = 100;
  let page = 1;

  while (commits.length < params.maxCommits) {
    const { data } = await octokit.repos.listCommits({
      owner: params.owner,
      repo: params.repo,
      per_page: perPage,
      page
    });

    if (data.length === 0) {
      break;
    }

    for (const commit of data) {
      commits.push(commit.sha);
      if (commits.length >= params.maxCommits) {
        break;
      }
    }

    if (data.length < perPage) {
      break;
    }

    page += 1;
  }

  return commits;
}

export async function getCommitPatch(params: {
  accessToken: string;
  owner: string;
  repo: string;
  ref: string;
}) {
  const octokit = octokitForToken(params.accessToken);
  const { data } = await octokit.repos.getCommit({
    owner: params.owner,
    repo: params.repo,
    ref: params.ref
  });

  return {
    sha: data.sha,
    message: data.commit.message,
    committedAt: data.commit.committer?.date ?? new Date().toISOString(),
    files: (data.files ?? []).map((file) => ({
      filename: file.filename,
      status: file.status,
      patch: file.patch ?? null,
      additions: file.additions,
      deletions: file.deletions
    }))
  } satisfies CommitPatch;
}

export async function listHeadTextFiles(params: {
  accessToken: string;
  owner: string;
  repo: string;
  branch: string;
  maxFiles: number;
}) {
  const octokit = octokitForToken(params.accessToken);

  const { data: branchData } = await octokit.repos.getBranch({
    owner: params.owner,
    repo: params.repo,
    branch: params.branch
  });

  const treeSha = branchData.commit.sha;

  const { data: tree } = await octokit.git.getTree({
    owner: params.owner,
    repo: params.repo,
    tree_sha: treeSha,
    recursive: "true"
  });

  return tree.tree
    .filter((item) => item.type === "blob" && item.path)
    .map((item) => item.path as string)
    .filter((path) => {
      const lower = path.toLowerCase();
      return ![
        ".png",
        ".jpg",
        ".jpeg",
        ".gif",
        ".webp",
        ".pdf",
        ".zip",
        ".mp4",
        ".mov",
        ".avi",
        ".ico",
        ".woff",
        ".woff2",
        ".ttf",
        ".eot"
      ].some((ext) => lower.endsWith(ext));
    })
    .slice(0, params.maxFiles);
}

export async function getFileContentAtRef(params: {
  accessToken: string;
  owner: string;
  repo: string;
  path: string;
  ref: string;
}) {
  const octokit = octokitForToken(params.accessToken);
  const { data } = await octokit.repos.getContent({
    owner: params.owner,
    repo: params.repo,
    path: params.path,
    ref: params.ref
  });

  if (Array.isArray(data) || data.type !== "file" || !data.content) {
    return null;
  }

  const normalized = data.content.replace(/\n/g, "");
  const decoded = Buffer.from(normalized, "base64").toString("utf8");

  if (decoded.includes("\u0000")) {
    return null;
  }

  return decoded;
}

function normalizeHexSignature(signatureHeader: string) {
  const [algo, value] = signatureHeader.split("=");
  if (algo !== "sha256" || !value) {
    return null;
  }

  return value;
}

export function verifyGitHubWebhookSignature(params: {
  payload: string;
  signatureHeader: string | null;
}) {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret) {
    return true;
  }

  if (!params.signatureHeader) {
    return false;
  }

  const signature = normalizeHexSignature(params.signatureHeader);
  if (!signature) {
    return false;
  }

  const digest = crypto.createHmac("sha256", secret).update(params.payload).digest("hex");

  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(digest));
}

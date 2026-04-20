import crypto from "node:crypto";
import { Octokit } from "@octokit/rest";

const GITHUB_API_VERSION = "2022-11-28";

export type GitHubAuthUser = {
  id: number;
  login: string;
  name: string | null;
  avatarUrl: string | null;
  email: string;
};

export type GitHubRepoSummary = {
  id: number;
  owner: string;
  name: string;
  fullName: string;
  private: boolean;
  defaultBranch: string;
  htmlUrl: string;
};

export type CommitPatchFile = {
  filename: string;
  status?: string;
  patch?: string;
};

export type CommitScanData = {
  sha: string;
  htmlUrl: string;
  files: CommitPatchFile[];
};

function getClientId() {
  const value = process.env.GITHUB_CLIENT_ID;
  if (!value) {
    throw new Error("Missing GITHUB_CLIENT_ID environment variable.");
  }
  return value;
}

function getClientSecret() {
  const value = process.env.GITHUB_CLIENT_SECRET;
  if (!value) {
    throw new Error("Missing GITHUB_CLIENT_SECRET environment variable.");
  }
  return value;
}

export function createGitHubClient(accessToken: string) {
  return new Octokit({
    auth: accessToken,
    userAgent: "env-secrets-scanner/1.0.0"
  });
}

export function buildGitHubAuthorizeUrl(state: string) {
  const params = new URLSearchParams({
    client_id: getClientId(),
    redirect_uri: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/api/auth/github`,
    scope: "repo,read:user,user:email,admin:repo_hook",
    state,
    allow_signup: "true"
  });

  return `https://github.com/login/oauth/authorize?${params.toString()}`;
}

export async function exchangeCodeForAccessToken(code: string) {
  const response = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      client_id: getClientId(),
      client_secret: getClientSecret(),
      code
    })
  });

  if (!response.ok) {
    throw new Error(`GitHub token exchange failed with ${response.status}.`);
  }

  const data = (await response.json()) as {
    access_token?: string;
    error?: string;
    error_description?: string;
  };

  if (!data.access_token) {
    throw new Error(data.error_description || data.error || "Missing access token.");
  }

  return data.access_token;
}

export async function fetchGitHubUser(accessToken: string): Promise<GitHubAuthUser> {
  const octokit = createGitHubClient(accessToken);
  const userResponse = await octokit.request("GET /user", {
    headers: {
      "X-GitHub-Api-Version": GITHUB_API_VERSION
    }
  });

  const profile = userResponse.data;
  let email = profile.email ?? "";

  if (!email) {
    const emailResponse = await octokit.request("GET /user/emails", {
      headers: {
        "X-GitHub-Api-Version": GITHUB_API_VERSION
      }
    });

    const primary = emailResponse.data.find((entry) => entry.primary && entry.verified);
    email = primary?.email || emailResponse.data[0]?.email || `${profile.login}@users.noreply.github.com`;
  }

  return {
    id: profile.id,
    login: profile.login,
    name: profile.name,
    avatarUrl: profile.avatar_url,
    email
  };
}

export async function listAccessibleRepos(accessToken: string) {
  const octokit = createGitHubClient(accessToken);
  const repos = await octokit.paginate(octokit.repos.listForAuthenticatedUser, {
    per_page: 100,
    sort: "updated",
    affiliation: "owner,collaborator,organization_member",
    headers: {
      "X-GitHub-Api-Version": GITHUB_API_VERSION
    }
  });

  return repos.map((repo) =>
    ({
      id: repo.id,
      owner: repo.owner?.login || "",
      name: repo.name,
      fullName: repo.full_name,
      private: repo.private,
      defaultBranch: repo.default_branch,
      htmlUrl: repo.html_url
    }) satisfies GitHubRepoSummary
  );
}

export async function getRepoByFullName(accessToken: string, fullName: string) {
  const [owner, repo] = fullName.split("/");

  if (!owner || !repo) {
    throw new Error("Repository must use owner/name format.");
  }

  const octokit = createGitHubClient(accessToken);
  const response = await octokit.repos.get({
    owner,
    repo,
    headers: {
      "X-GitHub-Api-Version": GITHUB_API_VERSION
    }
  });

  return response.data;
}

export async function ensureRepositoryWebhook(input: {
  accessToken: string;
  owner: string;
  repo: string;
  callbackUrl: string;
  secret: string;
}) {
  const octokit = createGitHubClient(input.accessToken);
  const hooks = await octokit.paginate(octokit.repos.listWebhooks, {
    owner: input.owner,
    repo: input.repo,
    per_page: 100,
    headers: {
      "X-GitHub-Api-Version": GITHUB_API_VERSION
    }
  });

  const existing = hooks.find(
    (hook) =>
      hook.config?.url === input.callbackUrl &&
      Array.isArray(hook.events) &&
      hook.events.includes("push")
  );

  if (existing) {
    return existing.id;
  }

  const created = await octokit.repos.createWebhook({
    owner: input.owner,
    repo: input.repo,
    name: "web",
    active: true,
    events: ["push"],
    config: {
      url: input.callbackUrl,
      content_type: "json",
      insecure_ssl: "0",
      secret: input.secret
    },
    headers: {
      "X-GitHub-Api-Version": GITHUB_API_VERSION
    }
  });

  return created.data.id;
}

export function verifyGitHubWebhookSignature(input: {
  signatureHeader: string | null;
  rawBody: string;
  secret: string;
}) {
  if (!input.signatureHeader || !input.signatureHeader.startsWith("sha256=")) {
    return false;
  }

  const digest = crypto
    .createHmac("sha256", input.secret)
    .update(input.rawBody)
    .digest("hex");
  const expected = `sha256=${digest}`;

  if (expected.length !== input.signatureHeader.length) {
    return false;
  }

  return crypto.timingSafeEqual(
    Buffer.from(expected, "utf8"),
    Buffer.from(input.signatureHeader, "utf8")
  );
}

export async function listCommitShas(input: {
  accessToken: string;
  owner: string;
  repo: string;
  branch: string;
  maxCommits?: number;
}) {
  const octokit = createGitHubClient(input.accessToken);
  const maxCommits = input.maxCommits ?? 500;

  const commits = await octokit.paginate(
    octokit.repos.listCommits,
    {
      owner: input.owner,
      repo: input.repo,
      sha: input.branch,
      per_page: 100,
      headers: {
        "X-GitHub-Api-Version": GITHUB_API_VERSION
      }
    },
    (response, done) => {
      if (response.data.length === 0) {
        done();
      }

      return response.data;
    }
  );

  return commits.slice(0, maxCommits).map((commit) => commit.sha);
}

export async function getCommitScanData(input: {
  accessToken: string;
  owner: string;
  repo: string;
  sha: string;
}): Promise<CommitScanData> {
  const octokit = createGitHubClient(input.accessToken);
  const response = await octokit.repos.getCommit({
    owner: input.owner,
    repo: input.repo,
    ref: input.sha,
    headers: {
      "X-GitHub-Api-Version": GITHUB_API_VERSION
    }
  });

  return {
    sha: response.data.sha,
    htmlUrl: response.data.html_url,
    files:
      response.data.files?.map((file) => ({
        filename: file.filename,
        status: file.status,
        patch: file.patch
      })) || []
  };
}

export type GitHubPushEventPayload = {
  ref: string;
  repository: {
    full_name: string;
    default_branch: string;
    name: string;
    owner: {
      name?: string;
      login?: string;
    };
  };
  commits: Array<{
    id: string;
  }>;
};

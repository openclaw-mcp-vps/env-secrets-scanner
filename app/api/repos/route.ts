import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readPaidFromRequest, readSessionFromRequest } from "@/lib/auth";
import {
  getGithubTokenForUser,
  listRepositoriesForUser,
  upsertRepositoryForUser
} from "@/lib/database";
import {
  ensureRepositoryWebhook,
  getRepoByFullName,
  listAccessibleRepos
} from "@/lib/github";

const createRepoSchema = z.object({
  fullName: z.string().regex(/^[\w.-]+\/[\w.-]+$/)
});

function unauthorized(message: string) {
  return NextResponse.json({ error: message }, { status: 401 });
}

export async function GET(request: NextRequest) {
  const session = readSessionFromRequest(request);
  if (!session) {
    return unauthorized("Sign in required");
  }

  const source = request.nextUrl.searchParams.get("source");

  if (source === "github") {
    const token = await getGithubTokenForUser(session.userId);
    if (!token) {
      return NextResponse.json(
        { error: "GitHub token is unavailable. Re-authenticate and try again." },
        { status: 400 }
      );
    }

    const repos = await listAccessibleRepos(token);

    return NextResponse.json({
      repos: repos
        .slice(0, 200)
        .map((repo) => ({
          id: repo.id,
          fullName: repo.fullName,
          private: repo.private,
          defaultBranch: repo.defaultBranch
        }))
    });
  }

  const connectedRepos = await listRepositoriesForUser(session.userId);

  return NextResponse.json({
    repos: connectedRepos.map((repo: {
      id: number | string;
      full_name: string;
      is_private: boolean;
      default_branch: string;
    }) => ({
      id: Number(repo.id),
      fullName: repo.full_name,
      private: repo.is_private,
      defaultBranch: repo.default_branch
    }))
  });
}

export async function POST(request: NextRequest) {
  const session = readSessionFromRequest(request);
  if (!session) {
    return unauthorized("Sign in required");
  }

  const paid = readPaidFromRequest(request);
  if (!paid || paid.userId !== session.userId) {
    return NextResponse.json(
      { error: "Paid access is required before connecting repositories." },
      { status: 402 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = createRepoSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid repository payload." }, { status: 400 });
  }

  const connectedRepos = await listRepositoriesForUser(session.userId);
  const alreadyConnected = connectedRepos.some(
    (repo) => repo.full_name.toLowerCase() === parsed.data.fullName.toLowerCase()
  );

  if (!alreadyConnected && connectedRepos.length >= paid.repoLimit) {
    return NextResponse.json(
      {
        error: `Your plan allows ${paid.repoLimit} active repo${
          paid.repoLimit === 1 ? "" : "s"
        }.`
      },
      { status: 403 }
    );
  }

  const token = await getGithubTokenForUser(session.userId);
  if (!token) {
    return NextResponse.json(
      { error: "GitHub token is unavailable. Re-authenticate and try again." },
      { status: 400 }
    );
  }

  try {
    const repo = await getRepoByFullName(token, parsed.data.fullName);
    const webhookSecret =
      process.env.GITHUB_WEBHOOK_SECRET ||
      process.env.AUTH_SECRET ||
      "dev-webhook-secret-change-me";

    const callbackUrl = `${
      process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin
    }/api/webhooks/github`;

    const webhookId = await ensureRepositoryWebhook({
      accessToken: token,
      owner: repo.owner.login,
      repo: repo.name,
      callbackUrl,
      secret: webhookSecret
    });

    const stored = await upsertRepositoryForUser({
      userId: session.userId,
      githubRepoId: repo.id,
      owner: repo.owner.login,
      name: repo.name,
      fullName: repo.full_name,
      isPrivate: repo.private,
      defaultBranch: repo.default_branch,
      webhookId
    });

    return NextResponse.json({
      repoId: Number(stored.id),
      fullName: stored.full_name
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not connect repository. Confirm you have webhook permissions."
      },
      { status: 400 }
    );
  }
}

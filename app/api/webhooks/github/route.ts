import { NextResponse } from "next/server";
import { z } from "zod";

import { recordWebhookDelivery, upsertRepository } from "@/lib/database";
import { verifyGitHubWebhookSignature } from "@/lib/github";
import { enqueueScanJob } from "@/lib/queue";
import { runScanJob } from "@/lib/scan-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const pushPayloadSchema = z.object({
  repository: z.object({
    id: z.number().int(),
    name: z.string().min(1),
    full_name: z.string().min(1),
    private: z.boolean(),
    default_branch: z.string().optional().nullable(),
    owner: z.object({
      name: z.string().optional(),
      login: z.string().optional(),
    }),
  }),
  commits: z.array(
    z.object({
      id: z.string().min(1),
    }),
  ),
});

export async function POST(request: Request) {
  const signatureHeader = request.headers.get("x-hub-signature-256");
  const eventType = request.headers.get("x-github-event") ?? "unknown";
  const deliveryId = request.headers.get("x-github-delivery") ?? undefined;
  const secret = process.env.GITHUB_WEBHOOK_SECRET;

  const rawBody = await request.text();

  if (!secret) {
    return NextResponse.json(
      {
        status: "error",
        message: "GITHUB_WEBHOOK_SECRET is missing.",
      },
      { status: 500 },
    );
  }

  const validSignature = verifyGitHubWebhookSignature({
    payload: rawBody,
    signatureHeader,
    secret,
  });

  if (!validSignature) {
    return NextResponse.json(
      {
        status: "error",
        message: "Webhook signature verification failed.",
      },
      { status: 401 },
    );
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      {
        status: "error",
        message: "Invalid JSON payload.",
      },
      { status: 400 },
    );
  }

  await recordWebhookDelivery({
    provider: "github",
    eventType,
    payload,
    deliveryId,
  });

  if (eventType === "ping") {
    return NextResponse.json({
      status: "ok",
      message: "GitHub webhook ping acknowledged.",
    });
  }

  if (eventType !== "push") {
    return NextResponse.json({
      status: "ignored",
      message: `Event ${eventType} is not processed by scanner.`,
    });
  }

  const parsed = pushPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      {
        status: "error",
        message: "Unsupported push payload format.",
      },
      { status: 400 },
    );
  }

  const repo = {
    id: parsed.data.repository.id,
    owner:
      parsed.data.repository.owner.login ??
      parsed.data.repository.owner.name ??
      parsed.data.repository.full_name.split("/")[0],
    name: parsed.data.repository.name,
    fullName: parsed.data.repository.full_name,
    defaultBranch: parsed.data.repository.default_branch ?? null,
    private: parsed.data.repository.private,
  };

  await upsertRepository(repo);

  const watchdogToken = process.env.GITHUB_WATCHDOG_TOKEN;
  if (!watchdogToken) {
    return NextResponse.json({
      status: "accepted",
      message: "Webhook stored. Set GITHUB_WATCHDOG_TOKEN to enable push scanning.",
    });
  }

  const commitShas = parsed.data.commits.map((commit) => commit.id);
  const jobPayload = {
    repo,
    accessToken: watchdogToken,
    triggeredBy: "webhook" as const,
    commitShas,
    maxCommits: Math.max(commitShas.length, 1),
  };

  const queuedJob = await enqueueScanJob(jobPayload);
  if (queuedJob) {
    return NextResponse.json({
      status: "queued",
      jobId: String(queuedJob.id),
      message: `Queued webhook scan for ${repo.fullName}.`,
    });
  }

  const result = await runScanJob(jobPayload);

  return NextResponse.json({
    status: "completed",
    result: {
      scanId: result.scanId,
      commitsScanned: result.commitsScanned,
      findingsFound: result.findingsFound,
    },
  });
}

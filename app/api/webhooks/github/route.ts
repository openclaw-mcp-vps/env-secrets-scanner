import { NextRequest, NextResponse } from "next/server";
import { createScan, getRepositoryByFullName } from "@/lib/database";
import { verifyGitHubWebhookSignature, type GitHubPushEventPayload } from "@/lib/github";
import { enqueueScanJob } from "@/lib/queue";
import { executeScanJob } from "@/lib/scan-runner";

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signatureHeader = request.headers.get("x-hub-signature-256");
  const eventName = request.headers.get("x-github-event");

  const webhookSecret =
    process.env.GITHUB_WEBHOOK_SECRET ||
    process.env.AUTH_SECRET ||
    "dev-webhook-secret-change-me";

  const verified = verifyGitHubWebhookSignature({
    signatureHeader,
    rawBody,
    secret: webhookSecret
  });

  if (!verified) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  if (eventName === "ping") {
    return NextResponse.json({ ok: true, event: "ping" });
  }

  if (eventName !== "push") {
    return NextResponse.json({ ok: true, ignored: eventName || "unknown" });
  }

  const payload = JSON.parse(rawBody) as GitHubPushEventPayload;

  const connectedRepo = await getRepositoryByFullName(payload.repository.full_name);
  if (!connectedRepo) {
    return NextResponse.json({ ok: true, ignored: "repo_not_connected" });
  }

  const commitShas = payload.commits.map((commit) => commit.id).filter(Boolean);
  if (commitShas.length === 0) {
    return NextResponse.json({ ok: true, ignored: "no_commits" });
  }

  const scan = await createScan({
    repoId: Number(connectedRepo.id),
    mode: "push",
    triggeredBy: "webhook:github"
  });

  const job = {
    type: "push" as const,
    repoId: Number(connectedRepo.id),
    commitShas,
    triggeredBy: "webhook:github",
    scanId: Number(scan.id)
  };

  const queuedJob = await enqueueScanJob(job);

  if (!queuedJob) {
    await executeScanJob(job);
  }

  return NextResponse.json({
    ok: true,
    repo: payload.repository.full_name,
    commits: commitShas.length,
    mode: queuedJob ? "queued" : "inline"
  });
}

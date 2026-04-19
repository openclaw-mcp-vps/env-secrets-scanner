import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createScanRun, findRepoByFullName, getAccess } from "@/lib/database";
import { enqueueScanJob } from "@/lib/queue";
import { processScanJob } from "@/lib/scan-runner";
import { verifyGitHubWebhookSignature } from "@/lib/github";

const pushPayloadSchema = z.object({
  ref: z.string(),
  after: z.string(),
  repository: z.object({
    full_name: z.string()
  })
});

export async function POST(request: NextRequest) {
  const signature = request.headers.get("x-hub-signature-256");
  const event = request.headers.get("x-github-event");
  const raw = await request.text();

  const isValid = verifyGitHubWebhookSignature({
    payload: raw,
    signatureHeader: signature
  });

  if (!isValid) {
    return NextResponse.json({ error: "Invalid GitHub signature." }, { status: 401 });
  }

  if (event !== "push") {
    return NextResponse.json({ ok: true, ignored: true });
  }

  try {
    const payload = pushPayloadSchema.parse(JSON.parse(raw));
    const repo = await findRepoByFullName(payload.repository.full_name);

    if (!repo) {
      return NextResponse.json({ ok: true, ignored: "repo_not_tracked" });
    }

    const access = await getAccess(repo.session_token);
    if (!access.hasAccess) {
      return NextResponse.json({ ok: true, ignored: "access_inactive" });
    }

    const scanRunId = await createScanRun({
      sessionToken: repo.session_token,
      repoFullName: payload.repository.full_name,
      triggerSource: "webhook",
      commitSha: payload.after
    });

    if (!scanRunId) {
      return NextResponse.json({ error: "Failed to create scan record." }, { status: 500 });
    }

    const jobPayload = {
      scanRunId,
      sessionToken: repo.session_token,
      repoFullName: payload.repository.full_name,
      triggerSource: "webhook" as const,
      commitSha: payload.after
    };

    const queued = await enqueueScanJob(jobPayload);
    if (!queued) {
      await processScanJob(jobPayload);
      return NextResponse.json({ ok: true, mode: "inline", scanRunId });
    }

    return NextResponse.json({ ok: true, mode: "queued", scanRunId });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to process webhook";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

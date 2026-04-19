import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createScanRun,
  getAccess,
  getSession,
  upsertRepo,
  listReposForSession
} from "@/lib/database";
import { getRepoByFullName } from "@/lib/github";
import { processScanJob } from "@/lib/scan-runner";
import { enqueueScanJob } from "@/lib/queue";
import { getSessionToken } from "@/lib/session";

const bodySchema = z.object({
  repoFullName: z.string().regex(/^[^/]+\/[^/]+$/),
  triggerSource: z.enum(["manual", "webhook"]).default("manual"),
  commitSha: z.string().min(7).max(64).optional()
});

export async function POST(request: NextRequest) {
  try {
    const sessionToken = await getSessionToken();
    if (!sessionToken) {
      return NextResponse.json({ error: "No active session. Refresh and try again." }, { status: 401 });
    }

    const access = await getAccess(sessionToken);
    if (!access.hasAccess) {
      return NextResponse.json(
        { error: "A paid plan is required before scanning repositories." },
        { status: 402 }
      );
    }

    const session = await getSession(sessionToken);
    if (!session?.github_access_token) {
      return NextResponse.json(
        { error: "Connect GitHub first to access repository scanning." },
        { status: 401 }
      );
    }

    const json = await request.json();
    const payload = bodySchema.parse(json);

    const [owner, repo] = payload.repoFullName.split("/");
    const repoMeta = await getRepoByFullName(session.github_access_token, payload.repoFullName);

    const existingRepos = await listReposForSession(sessionToken);
    const isKnownRepo = existingRepos.some((item) => item.full_name === payload.repoFullName);

    if (!isKnownRepo && existingRepos.length >= access.repoLimit) {
      return NextResponse.json(
        {
          error: `Plan limit reached: ${access.repoLimit} repositories. Upgrade to increase monitored repos.`
        },
        { status: 403 }
      );
    }

    await upsertRepo({
      sessionToken,
      owner,
      name: repo,
      fullName: payload.repoFullName,
      defaultBranch: repoMeta.defaultBranch
    });

    const scanRunId = await createScanRun({
      sessionToken,
      repoFullName: payload.repoFullName,
      triggerSource: payload.triggerSource,
      commitSha: payload.commitSha
    });

    if (!scanRunId) {
      return NextResponse.json({ error: "Failed to create scan run." }, { status: 500 });
    }

    const jobPayload = {
      scanRunId,
      sessionToken,
      repoFullName: payload.repoFullName,
      triggerSource: payload.triggerSource,
      commitSha: payload.commitSha
    } as const;

    const queued = await enqueueScanJob(jobPayload);

    if (!queued) {
      await processScanJob(jobPayload);
      return NextResponse.json({
        ok: true,
        mode: "inline",
        scanRunId
      });
    }

    return NextResponse.json({
      ok: true,
      mode: "queued",
      scanRunId
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Scan request failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

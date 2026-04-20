import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readPaidFromRequest, readSessionFromRequest } from "@/lib/auth";
import {
  createScan,
  getRepositoryByIdForUser,
  listFindingsForRepo,
  listScansForRepo
} from "@/lib/database";
import { executeScanJob } from "@/lib/scan-runner";
import { enqueueScanJob } from "@/lib/queue";

const createScanSchema = z.object({
  repoId: z.number().int().positive(),
  type: z.enum(["full-history", "push"]).default("full-history"),
  commitShas: z.array(z.string().min(7)).optional()
});

function unauthorized(message: string) {
  return NextResponse.json({ error: message }, { status: 401 });
}

export async function GET(request: NextRequest) {
  const session = readSessionFromRequest(request);
  if (!session) {
    return unauthorized("Sign in required");
  }

  const repoId = Number(request.nextUrl.searchParams.get("repoId"));
  if (!Number.isFinite(repoId)) {
    return NextResponse.json({ error: "repoId query parameter is required." }, { status: 400 });
  }

  const repo = await getRepositoryByIdForUser(repoId, session.userId);
  if (!repo) {
    return NextResponse.json({ error: "Repository not found" }, { status: 404 });
  }

  const [scans, findings] = await Promise.all([
    listScansForRepo(repoId, 20),
    listFindingsForRepo(repoId, 500)
  ]);

  return NextResponse.json({ scans, findings });
}

export async function POST(request: NextRequest) {
  const session = readSessionFromRequest(request);
  if (!session) {
    return unauthorized("Sign in required");
  }

  const paid = readPaidFromRequest(request);
  if (!paid || paid.userId !== session.userId) {
    return NextResponse.json(
      { error: "Paid access is required before starting scans." },
      { status: 402 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = createScanSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid scan request payload." }, { status: 400 });
  }

  const repo = await getRepositoryByIdForUser(parsed.data.repoId, session.userId);
  if (!repo) {
    return NextResponse.json({ error: "Repository not found" }, { status: 404 });
  }

  const scan = await createScan({
    repoId: parsed.data.repoId,
    mode: parsed.data.type,
    triggeredBy: `user:${session.githubLogin}`
  });

  const scanJob =
    parsed.data.type === "full-history"
      ? {
          type: "full-history" as const,
          repoId: parsed.data.repoId,
          triggeredBy: `user:${session.githubLogin}`,
          scanId: Number(scan.id)
        }
      : {
          type: "push" as const,
          repoId: parsed.data.repoId,
          commitShas: parsed.data.commitShas || [],
          triggeredBy: `user:${session.githubLogin}`,
          scanId: Number(scan.id)
        };

  const queuedJob = await enqueueScanJob(scanJob);

  if (queuedJob) {
    return NextResponse.json({
      ok: true,
      mode: "queued",
      scanId: Number(scan.id),
      queueId: queuedJob.id
    });
  }

  const result = await executeScanJob(scanJob);

  return NextResponse.json({
    ok: true,
    mode: "inline",
    scanId: Number(scan.id),
    result
  });
}

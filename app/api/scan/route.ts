import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";

import { authOptions } from "@/lib/auth";
import { hasActiveSubscription } from "@/lib/database";
import { enqueueScanJob } from "@/lib/queue";
import { PAID_ACCESS_COOKIE, PAID_ACCESS_MAX_AGE_SECONDS } from "@/lib/paywall";
import { runScanJob } from "@/lib/scan-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const scanRequestSchema = z.object({
  repo: z.object({
    id: z.number().int(),
    owner: z.string().min(1),
    name: z.string().min(1),
    fullName: z.string().min(1),
    defaultBranch: z.string().nullable(),
    private: z.boolean(),
  }),
  maxCommits: z.number().int().min(1).max(180).optional(),
});

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json(
      {
        message: "Unauthorized. Sign in with GitHub first.",
      },
      { status: 401 },
    );
  }

  if (!session.githubAccessToken) {
    return NextResponse.json(
      {
        message: "GitHub access token missing. Reconnect OAuth and retry.",
      },
      { status: 400 },
    );
  }

  const cookieStore = await cookies();
  const hasCookieAccess = cookieStore.get(PAID_ACCESS_COOKIE)?.value === "1";

  if (!hasCookieAccess) {
    const paid = session.user?.email ? await hasActiveSubscription(session.user.email) : false;

    if (!paid) {
      return NextResponse.json(
        {
          message: "Scanner is behind a paywall. Complete checkout and verify purchase.",
        },
        { status: 402 },
      );
    }

    cookieStore.set(PAID_ACCESS_COOKIE, "1", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: PAID_ACCESS_MAX_AGE_SECONDS,
    });
  }

  let payload: z.infer<typeof scanRequestSchema>;
  try {
    payload = scanRequestSchema.parse(await request.json());
  } catch {
    return NextResponse.json(
      {
        message: "Invalid scan payload.",
      },
      { status: 400 },
    );
  }

  const jobPayload = {
    repo: payload.repo,
    accessToken: session.githubAccessToken,
    triggeredBy: "manual" as const,
    maxCommits: payload.maxCommits,
  };

  try {
    const queuedJob = await enqueueScanJob(jobPayload);

    if (queuedJob) {
      return NextResponse.json({
        queued: true,
        jobId: String(queuedJob.id),
        message: "Scan queued successfully.",
      });
    }

    const result = await runScanJob(jobPayload);

    return NextResponse.json({
      queued: false,
      message: "Scan completed.",
      result: {
        scanId: result.scanId,
        findingCount: result.findingsFound,
        commitsScanned: result.commitsScanned,
      },
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unexpected scanner error";

    return NextResponse.json(
      {
        queued: false,
        message: detail,
      },
      { status: 500 },
    );
  }
}

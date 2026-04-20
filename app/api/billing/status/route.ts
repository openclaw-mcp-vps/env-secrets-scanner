import { NextRequest, NextResponse } from "next/server";
import {
  createPaidPayload,
  readSessionFromRequest,
  setPaidCookie
} from "@/lib/auth";
import { getActiveSubscriptionForUser } from "@/lib/database";

async function handle(request: NextRequest) {
  const session = readSessionFromRequest(request);

  if (!session) {
    return NextResponse.json({ active: false, message: "Sign in required." }, { status: 401 });
  }

  const subscription = await getActiveSubscriptionForUser(session.userId);
  if (!subscription) {
    return NextResponse.json(
      {
        active: false,
        message:
          "No active Lemon Squeezy subscription found yet. If you just paid, wait 10-30 seconds and try again."
      },
      { status: 404 }
    );
  }

  const response = NextResponse.json({
    active: true,
    plan: subscription.plan,
    repoLimit: subscription.repo_limit
  });

  setPaidCookie(
    response,
    createPaidPayload({
      userId: session.userId,
      plan: subscription.plan,
      repoLimit: subscription.repo_limit
    })
  );

  return response;
}

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}

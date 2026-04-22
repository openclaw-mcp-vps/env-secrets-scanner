import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";
import { hasActiveSubscription } from "@/lib/database";
import { PAID_ACCESS_COOKIE, PAID_ACCESS_MAX_AGE_SECONDS } from "@/lib/paywall";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.email) {
    return NextResponse.json(
      {
        granted: false,
        message: "Sign in with GitHub before verifying purchase.",
      },
      { status: 401 },
    );
  }

  const paid = await hasActiveSubscription(session.user.email);
  const cookieStore = await cookies();

  if (!paid) {
    cookieStore.delete(PAID_ACCESS_COOKIE);
    return NextResponse.json(
      {
        granted: false,
        message: "No active purchase found for this email yet.",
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

  return NextResponse.json({
    granted: true,
    message: "Access unlocked.",
  });
}

import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const callbackUrl = request.nextUrl.searchParams.get("callbackUrl") ?? "/dashboard";

  const destination = new URL("/api/auth/signin/github", request.url);
  destination.searchParams.set("callbackUrl", callbackUrl);

  return NextResponse.redirect(destination);
}

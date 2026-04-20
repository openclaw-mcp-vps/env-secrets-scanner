import { NextResponse } from "next/server";
import { clearAuthCookies } from "@/lib/auth";

export async function GET() {
  const response = NextResponse.redirect(
    `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/`
  );
  clearAuthCookies(response);
  return response;
}

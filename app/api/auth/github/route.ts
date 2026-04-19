import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { upsertSession } from "@/lib/database";
import {
  createSignedState,
  exchangeGitHubCode,
  fetchGitHubUser,
  getGitHubOAuthUrl,
  readSignedState
} from "@/lib/github";
import { SESSION_COOKIE_NAME } from "@/lib/session";

function ensureSessionToken(request: NextRequest) {
  return (
    request.cookies.get(SESSION_COOKIE_NAME)?.value ??
    crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "")
  );
}

function attachSessionCookie(response: NextResponse, sessionToken: string) {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: sessionToken,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 90
  });

  return response;
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  if (!code) {
    const sessionToken = ensureSessionToken(request);
    await upsertSession({
      sessionToken,
      githubAccessToken: null,
      githubUsername: null
    });

    const oauthState = createSignedState(sessionToken);
    const response = NextResponse.redirect(getGitHubOAuthUrl(oauthState));
    return attachSessionCookie(response, sessionToken);
  }

  if (!state) {
    return NextResponse.json({ error: "Missing OAuth state." }, { status: 400 });
  }

  try {
    const parsed = readSignedState(state);
    const accessToken = await exchangeGitHubCode(code);
    const user = await fetchGitHubUser(accessToken);

    await upsertSession({
      sessionToken: parsed.sessionToken,
      githubAccessToken: accessToken,
      githubUsername: user.login
    });

    const dashboardUrl = new URL("/dashboard?github=connected", request.url);
    const response = NextResponse.redirect(dashboardUrl);
    return attachSessionCookie(response, parsed.sessionToken);
  } catch (error) {
    const message = error instanceof Error ? error.message : "GitHub authentication failed.";
    const fallback = new URL(`/dashboard?github_error=${encodeURIComponent(message)}`, request.url);
    return NextResponse.redirect(fallback);
  }
}

import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  createPaidPayload,
  createSessionPayload,
  setPaidCookie,
  setSessionCookie
} from "@/lib/auth";
import {
  buildGitHubAuthorizeUrl,
  exchangeCodeForAccessToken,
  fetchGitHubUser
} from "@/lib/github";
import { getActiveSubscriptionForUser, upsertUserFromGitHub } from "@/lib/database";

const STATE_COOKIE = "ess_github_oauth_state";

function redirectWithError(error: string) {
  const url = new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000");
  url.pathname = "/";
  url.searchParams.set("error", error);
  return NextResponse.redirect(url);
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");

  if (!code) {
    const generatedState = crypto.randomBytes(24).toString("hex");
    const response = NextResponse.redirect(buildGitHubAuthorizeUrl(generatedState));

    response.cookies.set(STATE_COOKIE, generatedState, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 10,
      path: "/"
    });

    return response;
  }

  const expectedState = request.cookies.get(STATE_COOKIE)?.value;

  if (!state || !expectedState || state !== expectedState) {
    return redirectWithError("github_state_mismatch");
  }

  try {
    const accessToken = await exchangeCodeForAccessToken(code);
    const profile = await fetchGitHubUser(accessToken);

    const user = await upsertUserFromGitHub({
      githubId: profile.id,
      login: profile.login,
      email: profile.email,
      name: profile.name,
      avatarUrl: profile.avatarUrl,
      accessToken
    });

    const response = NextResponse.redirect(
      `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/dashboard`
    );

    setSessionCookie(
      response,
      createSessionPayload({
        userId: Number(user.id),
        githubLogin: profile.login,
        email: profile.email
      })
    );

    const subscription = await getActiveSubscriptionForUser(Number(user.id));
    if (subscription) {
      setPaidCookie(
        response,
        createPaidPayload({
          userId: Number(user.id),
          plan: subscription.plan,
          repoLimit: subscription.repo_limit
        })
      );
    }

    response.cookies.set(STATE_COOKIE, "", {
      maxAge: 0,
      path: "/"
    });

    return response;
  } catch (error) {
    return redirectWithError(
      error instanceof Error ? `github_oauth_failed:${error.message}` : "github_oauth_failed"
    );
  }
}

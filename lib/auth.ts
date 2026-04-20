import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

export const SESSION_COOKIE_NAME = "ess_session";
export const PAID_COOKIE_NAME = "ess_paid";

export type SessionPayload = {
  userId: number;
  githubLogin: string;
  email: string;
  exp: number;
};

export type PaidPayload = {
  userId: number;
  plan: string;
  repoLimit: number;
  exp: number;
};

function getAuthSecret() {
  return (
    process.env.AUTH_SECRET ||
    process.env.GITHUB_CLIENT_SECRET ||
    "dev-secret-change-me-before-production"
  );
}

function base64UrlEncode(value: string) {
  return Buffer.from(value, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlDecode(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padLength = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + "=".repeat(padLength);
  return Buffer.from(padded, "base64").toString("utf8");
}

function sign(data: string) {
  return crypto
    .createHmac("sha256", getAuthSecret())
    .update(data)
    .digest("base64url");
}

function createToken(payload: object) {
  const body = base64UrlEncode(JSON.stringify(payload));
  const signature = sign(body);
  return `${body}.${signature}`;
}

function readToken<T>(token: string | undefined): T | null {
  if (!token) {
    return null;
  }

  const [body, signature] = token.split(".");
  if (!body || !signature) {
    return null;
  }

  const expected = sign(body);
  if (
    signature.length !== expected.length ||
    !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
  ) {
    return null;
  }

  try {
    return JSON.parse(base64UrlDecode(body)) as T;
  } catch {
    return null;
  }
}

export function createSessionPayload(input: {
  userId: number;
  githubLogin: string;
  email: string;
}) {
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 14;
  return { ...input, exp } satisfies SessionPayload;
}

export function createPaidPayload(input: {
  userId: number;
  plan: string;
  repoLimit: number;
}) {
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 12;
  return { ...input, exp } satisfies PaidPayload;
}

export function encodeSessionToken(payload: SessionPayload) {
  return createToken(payload);
}

export function encodePaidToken(payload: PaidPayload) {
  return createToken(payload);
}

export function readSessionFromRequest(request: NextRequest) {
  const parsed = readToken<SessionPayload>(
    request.cookies.get(SESSION_COOKIE_NAME)?.value
  );

  if (!parsed || parsed.exp < Math.floor(Date.now() / 1000)) {
    return null;
  }

  return parsed;
}

export function readPaidFromRequest(request: NextRequest) {
  const parsed = readToken<PaidPayload>(
    request.cookies.get(PAID_COOKIE_NAME)?.value
  );

  if (!parsed || parsed.exp < Math.floor(Date.now() / 1000)) {
    return null;
  }

  return parsed;
}

export async function readSessionFromCookies() {
  const cookieStore = await cookies();
  const parsed = readToken<SessionPayload>(
    cookieStore.get(SESSION_COOKIE_NAME)?.value
  );

  if (!parsed || parsed.exp < Math.floor(Date.now() / 1000)) {
    return null;
  }

  return parsed;
}

export async function readPaidFromCookies() {
  const cookieStore = await cookies();
  const parsed = readToken<PaidPayload>(cookieStore.get(PAID_COOKIE_NAME)?.value);

  if (!parsed || parsed.exp < Math.floor(Date.now() / 1000)) {
    return null;
  }

  return parsed;
}

export function setSessionCookie(response: NextResponse, payload: SessionPayload) {
  response.cookies.set(SESSION_COOKIE_NAME, encodeSessionToken(payload), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 14
  });
}

export function setPaidCookie(response: NextResponse, payload: PaidPayload) {
  response.cookies.set(PAID_COOKIE_NAME, encodePaidToken(payload), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12
  });
}

export function clearAuthCookies(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0
  });

  response.cookies.set(PAID_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0
  });
}

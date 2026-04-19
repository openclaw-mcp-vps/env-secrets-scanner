import { cookies } from "next/headers";

export const SESSION_COOKIE_NAME = "ess_session";

export async function getSessionToken() {
  const cookieStore = await cookies();
  return cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
}

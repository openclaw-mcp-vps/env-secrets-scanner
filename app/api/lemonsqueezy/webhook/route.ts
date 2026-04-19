import { NextRequest, NextResponse } from "next/server";
import { setPurchaseAccess, upsertSession } from "@/lib/database";
import {
  parseLemonWebhook,
  planToRepoLimit,
  verifyLemonWebhookSignature
} from "@/lib/lemonsqueezy";

const ACTIVE_EVENTS = new Set([
  "order_created",
  "order_refunded_reversed",
  "subscription_created",
  "subscription_resumed"
]);

const INACTIVE_EVENTS = new Set([
  "subscription_expired",
  "subscription_cancelled",
  "subscription_payment_failed",
  "order_refunded"
]);

export async function POST(request: NextRequest) {
  const signature = request.headers.get("x-signature");
  const raw = await request.text();

  let verified = false;
  try {
    verified = verifyLemonWebhookSignature({
      payload: raw,
      signatureHeader: signature
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Webhook secret misconfigured.";
    return NextResponse.json({ error: message }, { status: 500 });
  }

  if (!verified) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  try {
    const event = parseLemonWebhook(JSON.parse(raw));

    if (!event.sessionToken) {
      return NextResponse.json({ ok: true, ignored: "missing_session_token" });
    }

    await upsertSession({
      sessionToken: event.sessionToken,
      githubAccessToken: null,
      githubUsername: null
    });

    if (ACTIVE_EVENTS.has(event.eventName)) {
      await setPurchaseAccess({
        sessionToken: event.sessionToken,
        status: "active",
        planCode: event.planCode === "org" ? "org" : "solo",
        repoLimit: planToRepoLimit(event.planCode),
        lemonOrderId: event.orderId,
        customerEmail: event.email
      });

      return NextResponse.json({ ok: true, status: "active" });
    }

    if (INACTIVE_EVENTS.has(event.eventName)) {
      await setPurchaseAccess({
        sessionToken: event.sessionToken,
        status: "inactive",
        planCode: event.planCode === "org" ? "org" : "solo",
        repoLimit: planToRepoLimit(event.planCode),
        lemonOrderId: event.orderId,
        customerEmail: event.email
      });

      return NextResponse.json({ ok: true, status: "inactive" });
    }

    return NextResponse.json({ ok: true, ignored: event.eventName });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to parse webhook payload.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

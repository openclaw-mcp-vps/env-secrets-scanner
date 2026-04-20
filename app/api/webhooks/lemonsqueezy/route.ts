import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { planFromVariantName } from "@/lib/billing";
import { upsertSubscriptionFromWebhook } from "@/lib/database";

type LemonWebhookPayload = {
  meta?: {
    event_name?: string;
    custom_data?: {
      email?: string;
    };
  };
  data?: {
    id?: string;
    attributes?: {
      status?: string;
      user_email?: string;
      customer_email?: string;
      order_id?: number;
      variant_name?: string;
      product_name?: string;
      subscription_id?: string;
    };
  };
};

function isValidSignature(rawBody: string, signature: string | null, secret: string) {
  if (!signature) {
    return false;
  }

  const digest = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");

  if (digest.length !== signature.length) {
    return false;
  }

  return crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(signature));
}

function normalizeSubscriptionStatus(eventName: string, rawStatus: string | undefined) {
  const event = eventName.toLowerCase();

  if (event.includes("cancel") || event.includes("expired")) {
    return "cancelled";
  }

  if (event.includes("paused")) {
    return "paused";
  }

  if (event.includes("order_created")) {
    return "paid";
  }

  return rawStatus || "active";
}

export async function POST(request: NextRequest) {
  const secret = process.env.LEMON_SQUEEZY_WEBHOOK_SECRET;

  if (!secret) {
    return NextResponse.json(
      { error: "LEMON_SQUEEZY_WEBHOOK_SECRET is not configured." },
      { status: 500 }
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-signature");

  if (!isValidSignature(rawBody, signature, secret)) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  const payload = JSON.parse(rawBody) as LemonWebhookPayload;

  const eventName = payload.meta?.event_name || "unknown";
  const attributes = payload.data?.attributes;
  const email =
    payload.meta?.custom_data?.email ||
    attributes?.user_email ||
    attributes?.customer_email ||
    "";

  if (!email) {
    return NextResponse.json({ error: "Webhook missing email identity." }, { status: 400 });
  }

  const status = normalizeSubscriptionStatus(eventName, attributes?.status);
  const { plan, repoLimit } = planFromVariantName(attributes?.variant_name);

  await upsertSubscriptionFromWebhook({
    email,
    lemonEventName: eventName,
    lemonOrderId: attributes?.order_id ? String(attributes.order_id) : null,
    lemonSubscriptionId: payload.data?.id ? String(payload.data.id) : null,
    plan,
    status,
    repoLimit,
    payload
  });

  return NextResponse.json({ ok: true });
}

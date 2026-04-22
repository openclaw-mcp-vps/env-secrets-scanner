import { NextResponse } from "next/server";
import Stripe from "stripe";

import { recordWebhookDelivery, upsertSubscription } from "@/lib/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? "sk_test_placeholder_key");

export async function POST(request: Request) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");

  if (!webhookSecret || !signature) {
    return NextResponse.json(
      {
        message: "Missing Stripe webhook configuration.",
      },
      { status: 400 },
    );
  }

  const rawPayload = await request.text();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawPayload, signature, webhookSecret);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid Stripe signature";
    return NextResponse.json(
      {
        message,
      },
      { status: 400 },
    );
  }

  await recordWebhookDelivery({
    provider: "stripe",
    eventType: event.type,
    payload: event,
    deliveryId: event.id,
  });

  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const session = event.data.object as Stripe.Checkout.Session;
    const email = session.customer_details?.email ?? session.customer_email ?? null;

    if (email) {
      await upsertSubscription({
        email,
        status: "active",
        stripeCustomerId: typeof session.customer === "string" ? session.customer : null,
        sourceEventId: event.id,
      });
    }
  }

  return NextResponse.json({ received: true });
}

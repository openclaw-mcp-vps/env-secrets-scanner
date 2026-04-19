import crypto from "crypto";
import { z } from "zod";

const checkoutResponseSchema = z.object({
  data: z.object({
    attributes: z.object({
      url: z.string().url()
    })
  })
});

export async function createCheckoutUrl(params: {
  sessionToken: string;
  planCode: "solo" | "org";
}) {
  const storeId = process.env.NEXT_PUBLIC_LEMON_SQUEEZY_STORE_ID;
  const productId = process.env.NEXT_PUBLIC_LEMON_SQUEEZY_PRODUCT_ID;

  if (!storeId || !productId) {
    throw new Error(
      "NEXT_PUBLIC_LEMON_SQUEEZY_STORE_ID and NEXT_PUBLIC_LEMON_SQUEEZY_PRODUCT_ID are required."
    );
  }

  const apiKey = process.env.LEMON_SQUEEZY_API_KEY;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  if (!apiKey) {
    const fallback = new URL(`https://app.lemonsqueezy.com/checkout/buy/${productId}`);
    fallback.searchParams.set("checkout[custom][session_token]", params.sessionToken);
    fallback.searchParams.set("checkout[custom][plan_code]", params.planCode);
    fallback.searchParams.set("checkout[embed]", "1");
    fallback.searchParams.set("checkout[media]", "0");
    fallback.searchParams.set("checkout[logo]", "0");
    fallback.searchParams.set("checkout[desc]", "0");
    fallback.searchParams.set("checkout[dark]", "1");
    fallback.searchParams.set("checkout[success_url]", `${appUrl}/dashboard?checkout=success`);
    return fallback.toString();
  }

  const response = await fetch("https://api.lemonsqueezy.com/v1/checkouts", {
    method: "POST",
    headers: {
      "Content-Type": "application/vnd.api+json",
      Accept: "application/vnd.api+json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      data: {
        type: "checkouts",
        attributes: {
          checkout_data: {
            custom: {
              session_token: params.sessionToken,
              plan_code: params.planCode
            }
          },
          checkout_options: {
            embed: true,
            media: false,
            logo: false,
            desc: false,
            dark: true
          },
          product_options: {
            redirect_url: `${appUrl}/dashboard?checkout=success`,
            receipt_button_text: "Open Env Secrets Scanner",
            receipt_link_url: `${appUrl}/dashboard`
          }
        },
        relationships: {
          store: {
            data: {
              type: "stores",
              id: String(storeId)
            }
          },
          variant: {
            data: {
              type: "variants",
              id: String(productId)
            }
          }
        }
      }
    })
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Lemon Squeezy checkout creation failed (${response.status}): ${text}`);
  }

  const json = await response.json();
  return checkoutResponseSchema.parse(json).data.attributes.url;
}

export function verifyLemonWebhookSignature(params: {
  payload: string;
  signatureHeader: string | null;
}) {
  const secret = process.env.LEMON_SQUEEZY_WEBHOOK_SECRET;
  if (!secret) {
    throw new Error("LEMON_SQUEEZY_WEBHOOK_SECRET is required for webhook verification.");
  }

  if (!params.signatureHeader) {
    return false;
  }

  const digest = crypto.createHmac("sha256", secret).update(params.payload).digest("hex");

  return crypto.timingSafeEqual(Buffer.from(params.signatureHeader), Buffer.from(digest));
}

const webhookSchema = z.object({
  meta: z.object({
    event_name: z.string(),
    custom_data: z
      .object({
        session_token: z.string().optional(),
        plan_code: z.string().optional()
      })
      .optional()
  }),
  data: z.object({
    id: z.string(),
    attributes: z.record(z.string(), z.unknown())
  })
});

export function parseLemonWebhook(payload: unknown) {
  const parsed = webhookSchema.parse(payload);
  const attrs = parsed.data.attributes;

  const email = typeof attrs.user_email === "string" ? attrs.user_email : undefined;
  const status = typeof attrs.status === "string" ? attrs.status : "paid";

  return {
    eventName: parsed.meta.event_name,
    orderId: parsed.data.id,
    sessionToken: parsed.meta.custom_data?.session_token,
    planCode: parsed.meta.custom_data?.plan_code ?? "solo",
    status,
    email
  };
}

export function planToRepoLimit(planCode: string) {
  if (planCode === "org") {
    return 50;
  }

  return 10;
}

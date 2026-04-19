import { NextResponse } from "next/server";
import { z } from "zod";
import { createCheckoutUrl } from "@/lib/lemonsqueezy";
import { getSessionToken } from "@/lib/session";
import { upsertSession } from "@/lib/database";

const bodySchema = z.object({
  planCode: z.enum(["solo", "org"]).default("solo")
});

export async function POST(request: Request) {
  try {
    const sessionToken = await getSessionToken();
    if (!sessionToken) {
      return NextResponse.json({ error: "No active browser session found." }, { status: 401 });
    }

    const body = bodySchema.parse(await request.json());

    await upsertSession({
      sessionToken,
      githubAccessToken: null,
      githubUsername: null
    });

    const checkoutUrl = await createCheckoutUrl({
      sessionToken,
      planCode: body.planCode
    });

    return NextResponse.json({ checkoutUrl });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to create checkout.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

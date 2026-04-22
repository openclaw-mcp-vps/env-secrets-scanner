import { lemonSqueezySetup } from "@lemonsqueezy/lemonsqueezy.js";

export function initializeLemonSqueezy() {
  const apiKey = process.env.LEMONSQUEEZY_API_KEY;
  if (!apiKey) {
    return false;
  }

  lemonSqueezySetup({
    apiKey,
    onError: (error) => {
      console.error("Lemon Squeezy setup failed", error);
    },
  });

  return true;
}

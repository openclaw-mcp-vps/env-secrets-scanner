export function getCheckoutUrl() {
  const productOrUrl = process.env.NEXT_PUBLIC_LEMON_SQUEEZY_PRODUCT_ID;

  if (!productOrUrl) {
    return "#pricing";
  }

  if (productOrUrl.startsWith("http://") || productOrUrl.startsWith("https://")) {
    return productOrUrl;
  }

  return `https://checkout.lemonsqueezy.com/buy/${productOrUrl}`;
}

export function planFromVariantName(variantName: string | null | undefined) {
  const normalized = (variantName || "").toLowerCase();

  if (normalized.includes("org") || normalized.includes("team")) {
    return { plan: "org", repoLimit: 10 };
  }

  return { plan: "solo", repoLimit: 1 };
}

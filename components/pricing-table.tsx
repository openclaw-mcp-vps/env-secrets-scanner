"use client";

import { useState } from "react";
import { Check, Loader2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type PricingTableProps = {
  compact?: boolean;
};

declare global {
  interface Window {
    LemonSqueezy?: {
      Url?: {
        Open: (url: string) => void;
      };
    };
  }
}

const plans = [
  {
    code: "solo" as const,
    name: "Solo Founder",
    price: "$19",
    cadence: "per repo / month",
    target: "Best for indie hackers with 3-10 repos",
    features: [
      "Full commit-history scan",
      "Live push-event watchdog",
      "Remediation playbook per finding",
      "Email-ready leak report export"
    ]
  },
  {
    code: "org" as const,
    name: "Org",
    price: "$99",
    cadence: "per org / month",
    target: "For teams that need broad repo coverage",
    features: [
      "Up to 50 repos included",
      "Cross-repo finding trends",
      "Priority queue processing",
      "Support for shared ownership workflows"
    ]
  }
];

async function requestCheckout(planCode: "solo" | "org") {
  const response = await fetch("/api/checkout", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ planCode })
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "Failed to create Lemon Squeezy checkout.");
  }

  const body = (await response.json()) as { checkoutUrl: string };
  return body.checkoutUrl;
}

export function PricingTable({ compact = false }: PricingTableProps) {
  const [loadingPlan, setLoadingPlan] = useState<"solo" | "org" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleCheckout(planCode: "solo" | "org") {
    setError(null);
    setLoadingPlan(planCode);

    try {
      const checkoutUrl = await requestCheckout(planCode);
      if (window.LemonSqueezy?.Url?.Open) {
        window.LemonSqueezy.Url.Open(checkoutUrl);
      } else {
        window.open(checkoutUrl, "_blank", "noopener,noreferrer");
      }
    } catch (checkoutError) {
      setError(checkoutError instanceof Error ? checkoutError.message : "Checkout failed.");
    } finally {
      setLoadingPlan(null);
    }
  }

  return (
    <section id="pricing" className={compact ? "" : "mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:px-8"}>
      {!compact && (
        <div className="mx-auto mb-10 max-w-2xl text-center">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-emerald-300">
            Straightforward pricing
          </p>
          <h2 className="text-3xl font-bold tracking-tight text-slate-100 sm:text-4xl">
            Pay only for monitored repos
          </h2>
          <p className="mt-3 text-sm text-slate-300 sm:text-base">
            No seat math, no enterprise lock-in. Activate repo monitoring in minutes and only keep the ones that matter.
          </p>
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {plans.map((plan) => {
          const isLoading = loadingPlan === plan.code;
          return (
            <Card
              key={plan.code}
              className="bg-slate-900/80 backdrop-blur"
            >
              <CardContent className="p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">{plan.name}</p>
              <p className="mt-3 text-4xl font-semibold text-slate-100">{plan.price}</p>
              <p className="text-sm text-slate-400">{plan.cadence}</p>
              <p className="mt-3 text-sm text-slate-300">{plan.target}</p>
              <ul className="mt-5 space-y-2 text-sm text-slate-200">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
              <Button
                type="button"
                variant="emerald"
                className="mt-6 flex w-full items-center gap-2 py-2.5"
                onClick={() => handleCheckout(plan.code)}
                disabled={isLoading}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Preparing checkout
                  </>
                ) : (
                  "Start Protected Scanning"
                )}
              </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {error && (
        <p className="mt-4 flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <ShieldAlert className="h-4 w-4" />
          {error}
        </p>
      )}
    </section>
  );
}

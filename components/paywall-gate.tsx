"use client";

import { useState } from "react";
import { Lock, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type PaywallGateProps = {
  checkoutUrl: string;
};

export function PaywallGate({ checkoutUrl }: PaywallGateProps) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function refreshAccess() {
    setLoading(true);
    setMessage(null);

    try {
      const response = await fetch("/api/billing/status", { method: "POST" });
      const data = (await response.json()) as { active?: boolean; message?: string };

      if (response.ok && data.active) {
        setMessage("Payment detected. Reloading dashboard…");
        window.location.reload();
        return;
      }

      setMessage(
        data.message ||
          "Payment is not active yet. Lemon Squeezy webhooks can take a few seconds to sync."
      );
    } catch {
      setMessage("Could not verify billing status. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="border-cyan-500/40 bg-slate-950/70">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-cyan-200">
          <Lock className="h-5 w-5" />
          Repository scanning is behind the paywall
        </CardTitle>
        <CardDescription>
          Start a subscription to unlock full-history scans, live commit monitoring, and remediation tracking.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <a
          href={checkoutUrl}
          data-ls-modal="true"
          className="inline-flex h-10 items-center justify-center rounded-md bg-cyan-500 px-4 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
        >
          Open checkout
        </a>
        <Button
          type="button"
          variant="secondary"
          onClick={refreshAccess}
          disabled={loading}
          className="gap-2"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          I completed checkout
        </Button>
      </CardContent>
      {message ? <p className="px-6 pb-6 text-sm text-slate-300">{message}</p> : null}
    </Card>
  );
}

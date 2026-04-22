"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LockKeyhole } from "lucide-react";

import { Button } from "@/components/ui/button";

type SyncResponse = {
  granted: boolean;
  message?: string;
};

export default function PaywallGate() {
  const router = useRouter();
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const syncPurchase = async () => {
    setSyncing(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/paywall/refresh", {
        method: "POST",
      });
      const payload = (await response.json()) as SyncResponse;

      if (!response.ok) {
        setFeedback(payload.message ?? "No completed purchase was found for your account yet.");
        return;
      }

      if (payload.granted) {
        setFeedback("Purchase verified. Unlocking dashboard...");
        router.refresh();
        return;
      }

      setFeedback("Purchase was not verified yet. Retry after Stripe confirmation.");
    } catch {
      setFeedback("Unable to verify payment right now. Please retry in a minute.");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[#0f1623] p-5">
      <div className="flex items-start gap-3">
        <div className="rounded-lg bg-amber-400/10 p-2 text-amber-200">
          <LockKeyhole className="size-5" />
        </div>
        <div>
          <h3 className="text-lg font-semibold text-[var(--foreground)]">
            Scanner access is locked
          </h3>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Complete checkout, then verify purchase to set your secure access cookie.
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <a
          href={process.env.NEXT_PUBLIC_STRIPE_PAYMENT_LINK as string}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-9 items-center justify-center rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-[#0d1117] transition hover:brightness-110"
        >
          Buy Access in Stripe
        </a>

        <Button
          type="button"
          variant="outline"
          onClick={syncPurchase}
          disabled={syncing}
          className="h-9 border-[var(--border)] bg-transparent text-[var(--foreground)]"
        >
          {syncing ? <Loader2 className="size-4 animate-spin" /> : "I Already Paid"}
        </Button>
      </div>

      {feedback ? <p className="mt-3 text-sm text-[var(--muted)]">{feedback}</p> : null}
    </div>
  );
}

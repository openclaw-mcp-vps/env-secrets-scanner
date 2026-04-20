"use client";

import { useState } from "react";
import { Loader2, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

type StartScanButtonProps = {
  repoId: number;
};

export function StartScanButton({ repoId }: StartScanButtonProps) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function startScan() {
    setLoading(true);
    setMessage(null);

    try {
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          repoId,
          type: "full-history"
        })
      });

      const data = (await response.json()) as {
        mode?: "queued" | "inline";
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || "Failed to start scan");
      }

      if (data.mode === "queued") {
        setMessage("Scan queued. Worker will process commits shortly.");
      } else {
        setMessage("Scan completed inline. Refreshing results…");
      }

      setTimeout(() => {
        window.location.reload();
      }, 1200);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to start scan");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button type="button" onClick={startScan} disabled={loading}>
        {loading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Starting scan…
          </>
        ) : (
          <>
            <PlayCircle className="mr-2 h-4 w-4" />
            Start full history scan
          </>
        )}
      </Button>
      {message ? <p className="text-sm text-slate-300">{message}</p> : null}
    </div>
  );
}

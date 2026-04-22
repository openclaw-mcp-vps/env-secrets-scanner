import { Check, ShieldCheck } from "lucide-react";

type PricingTableProps = {
  compact?: boolean;
};

const INDIE_FEATURES = [
  "Full git history scan + branch-level diffing",
  "Live watchdog on every push webhook",
  "Inline remediation guidance with risk level",
  "90-day finding timeline and scan history",
  "Email support for false-positive tuning",
];

const ORG_FEATURES = [
  "Unlimited collaborators + team-level visibility",
  "Centralized billing and per-repo controls",
  "Priority issue response and onboarding help",
  "Monthly security review summary export",
];

export default function PricingTable({ compact = false }: PricingTableProps) {
  const paymentLink = process.env.NEXT_PUBLIC_STRIPE_PAYMENT_LINK as string;

  return (
    <section
      id="pricing"
      className="rounded-2xl border border-[var(--border)] bg-[var(--background-elevated)]/70 p-6 md:p-8"
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-[var(--muted)]">Pricing</p>
          <h2 className="mt-2 text-2xl font-semibold text-[var(--foreground)] md:text-3xl">
            Pay per repo. Cancel any time.
          </h2>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs text-emerald-300">
          <ShieldCheck className="size-4" />
          No seat tax
        </div>
      </div>

      <div className={`grid gap-4 ${compact ? "md:grid-cols-1" : "md:grid-cols-2"}`}>
        <article className="rounded-xl border border-[var(--border)] bg-[#0f1623] p-5">
          <p className="text-sm text-[var(--muted)]">Indie plan</p>
          <p className="mt-2 text-3xl font-semibold text-[var(--foreground)]">$19</p>
          <p className="text-sm text-[var(--muted)]">per repo / month</p>
          <ul className="mt-4 space-y-2 text-sm text-[var(--foreground)]">
            {INDIE_FEATURES.map((feature) => (
              <li key={feature} className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 text-emerald-300" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
          <a
            href={paymentLink}
            target="_blank"
            rel="noreferrer"
            className="mt-6 inline-flex w-full items-center justify-center rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[#0d1117] transition hover:brightness-110"
          >
            Buy Indie Plan
          </a>
        </article>

        <article className="rounded-xl border border-[var(--border)] bg-[#0f1623] p-5">
          <p className="text-sm text-[var(--muted)]">Org plan</p>
          <p className="mt-2 text-3xl font-semibold text-[var(--foreground)]">$99</p>
          <p className="text-sm text-[var(--muted)]">per org / month</p>
          <ul className="mt-4 space-y-2 text-sm text-[var(--foreground)]">
            {ORG_FEATURES.map((feature) => (
              <li key={feature} className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 text-emerald-300" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
          <a
            href={paymentLink}
            target="_blank"
            rel="noreferrer"
            className="mt-6 inline-flex w-full items-center justify-center rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] transition hover:border-[var(--accent)]"
          >
            Buy Org Plan
          </a>
        </article>
      </div>
    </section>
  );
}

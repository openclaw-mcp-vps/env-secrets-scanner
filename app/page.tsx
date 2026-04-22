import Link from "next/link";
import { getServerSession } from "next-auth";
import {
  AlertOctagon,
  ArrowRight,
  BellRing,
  FileSearch,
  GitBranch,
  ShieldCheck,
} from "lucide-react";

import PricingTable from "@/components/PricingTable";
import { authOptions } from "@/lib/auth";

const FAQ_ITEMS = [
  {
    question: "How does the scanner reduce false positives?",
    answer:
      "Every candidate token is scored by provider-specific regex confidence and Shannon entropy. Findings include source context and confidence level so you can quickly dismiss noise.",
  },
  {
    question: "Does it scan old commits too?",
    answer:
      "Yes. Initial scans cover configurable commit depth, then webhook-triggered scans monitor new pushes so you catch fresh leaks before they spread.",
  },
  {
    question: "What should I do after a key leak is detected?",
    answer:
      "The dashboard gives direct remediation steps: revoke key, rotate credential, scrub historical commits, and tighten secret management in CI and local env files.",
  },
  {
    question: "Can I use hosted Stripe checkout directly?",
    answer:
      "Yes. Checkout uses your Stripe Payment Link URL directly, and successful purchases unlock scanner access through a secure dashboard cookie.",
  },
];

export default async function HomePage() {
  const session = await getServerSession(authOptions);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/" className="text-sm font-semibold uppercase tracking-[0.22em] text-[var(--accent-strong)]">
          Env Secrets Scanner
        </Link>

        <div className="flex items-center gap-2">
          <Link
            href="#pricing"
            className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--foreground)] transition hover:border-[var(--accent)]"
          >
            Pricing
          </Link>
          <Link
            href={session ? "/dashboard" : "/api/auth/github?callbackUrl=/dashboard"}
            className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm font-semibold text-[#0d1117] transition hover:brightness-110"
          >
            {session ? "Open Dashboard" : "Connect GitHub"}
          </Link>
        </div>
      </header>

      <section className="mt-12 grid gap-6 rounded-2xl border border-[var(--border)] bg-[var(--background-elevated)]/70 p-6 md:grid-cols-[1.15fr_1fr] md:p-10">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-400/10 px-3 py-1 text-xs text-emerald-300">
            <ShieldCheck className="size-3.5" />
            Security-audit SaaS for solo builders
          </p>

          <h1 className="mt-5 text-3xl font-semibold tracking-tight text-[var(--foreground)] md:text-5xl">
            One click to scan your GitHub repos for exposed API keys and service creds.
          </h1>

          <p className="mt-4 max-w-2xl text-base text-[var(--muted)] md:text-lg">
            Env Secrets Scanner finds leaked AWS, Stripe, OpenAI, GitHub, and generic high-entropy tokens across
            commit history, then keeps a live watchdog on new pushes. You get focused remediation instead of noisy CLI
            dumps.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href={session ? "/dashboard" : "/api/auth/github?callbackUrl=/dashboard"}
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[#0d1117] transition hover:brightness-110"
            >
              {session ? "Go to Dashboard" : "Start with GitHub OAuth"}
              <ArrowRight className="size-4" />
            </Link>
            <a
              href={process.env.NEXT_PUBLIC_STRIPE_PAYMENT_LINK as string}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] transition hover:border-[var(--accent)]"
            >
              Buy in Stripe
            </a>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[#0f1623] p-5">
          <h2 className="text-sm font-semibold uppercase tracking-[0.15em] text-[var(--muted)]">What you get</h2>
          <ul className="mt-4 space-y-3 text-sm text-[var(--foreground)]">
            <li className="flex items-start gap-2">
              <GitBranch className="mt-0.5 size-4 text-[var(--accent)]" />
              Deep history scan across recent commits and touched files
            </li>
            <li className="flex items-start gap-2">
              <BellRing className="mt-0.5 size-4 text-[var(--accent)]" />
              Webhook watchdog that inspects newly pushed commits
            </li>
            <li className="flex items-start gap-2">
              <FileSearch className="mt-0.5 size-4 text-[var(--accent)]" />
              Inline finding cards with severity, entropy, and fix guidance
            </li>
            <li className="flex items-start gap-2">
              <AlertOctagon className="mt-0.5 size-4 text-[var(--accent)]" />
              Lower noise than CLI-only scanners for solo repo fleets
            </li>
          </ul>
        </div>
      </section>

      <section className="mt-10 grid gap-4 md:grid-cols-3">
        <article className="rounded-xl border border-[var(--border)] bg-[#0f1623] p-4">
          <p className="text-2xl font-semibold text-[var(--foreground)]">3-10 repos</p>
          <p className="mt-1 text-sm text-[var(--muted)]">Ideal footprint for indie hackers and solo founders.</p>
        </article>
        <article className="rounded-xl border border-[var(--border)] bg-[#0f1623] p-4">
          <p className="text-2xl font-semibold text-[var(--foreground)]">Regex + entropy</p>
          <p className="mt-1 text-sm text-[var(--muted)]">Signals combine provider patterns with entropy ranking.</p>
        </article>
        <article className="rounded-xl border border-[var(--border)] bg-[#0f1623] p-4">
          <p className="text-2xl font-semibold text-[var(--foreground)]">Hosted dashboard</p>
          <p className="mt-1 text-sm text-[var(--muted)]">Actionable UI instead of raw terminal output.</p>
        </article>
      </section>

      <section className="mt-10">
        <PricingTable />
      </section>

      <section className="mt-10 rounded-2xl border border-[var(--border)] bg-[var(--background-elevated)]/70 p-6 md:p-8">
        <h2 className="text-2xl font-semibold text-[var(--foreground)]">FAQ</h2>
        <div className="mt-5 space-y-4">
          {FAQ_ITEMS.map((item) => (
            <article key={item.question} className="rounded-lg border border-[var(--border)] bg-[#0f1623] p-4">
              <h3 className="text-base font-semibold text-[var(--foreground)]">{item.question}</h3>
              <p className="mt-1 text-sm text-[var(--muted)]">{item.answer}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}

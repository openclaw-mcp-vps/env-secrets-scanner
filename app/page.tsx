import Link from "next/link";
import { ArrowRight, CheckCircle2, GitBranch, ShieldAlert, Zap } from "lucide-react";
import { PricingTable } from "@/components/pricing-table";
import { readSessionFromCookies } from "@/lib/auth";
import { getCheckoutUrl } from "@/lib/billing";

const faqItems = [
  {
    question: "How is this different from running TruffleHog locally?",
    answer:
      "TruffleHog is powerful but noisy and manual. Env Secrets Scanner adds persistent scans, cleaner triage, webhook-triggered checks on every push, and remediation status tracking in one dashboard."
  },
  {
    question: "Do you scan the entire commit history?",
    answer:
      "Yes. Initial scans walk commit history on your default branch, inspect added lines in each diff, and store fingerprinted findings to prevent duplicate noise."
  },
  {
    question: "Will this block my repository or commit flow?",
    answer:
      "No. Scanning is read-only. We subscribe to push webhooks and process scans asynchronously so your normal Git workflow stays unchanged."
  },
  {
    question: "Can I verify whether a leaked credential is still live?",
    answer:
      "Yes. The scanner supports optional external verifier APIs so you can enrich findings with likely-live versus likely-invalid status when your security process needs it."
  }
];

const problemPoints = [
  "Secrets leak into commits during quick fixes, local testing, and rushed deploys.",
  "CLI scanners produce long reports with duplicates and no prioritization.",
  "Most teams never watch new commits after an initial audit."
];

const solutionPoints = [
  "One-click repository onboarding with GitHub OAuth.",
  "Full-history scanning for AWS keys, Stripe secrets, OpenAI keys, PATs, and more.",
  "Push webhook watchdog catches leaks in new commits within minutes.",
  "Every finding includes severity, file path, commit URL, and remediation guidance."
];

export default async function HomePage() {
  const session = await readSessionFromCookies();
  const checkoutUrl = getCheckoutUrl();

  return (
    <main className="min-h-screen">
      <section className="mx-auto w-full max-w-6xl px-6 pb-24 pt-16 md:pt-24">
        <nav className="mb-12 flex items-center justify-between">
          <div className="text-sm font-semibold uppercase tracking-[0.2em] text-cyan-300">
            Env Secrets Scanner
          </div>
          <div className="flex items-center gap-3">
            <a
              href="#pricing"
              className="rounded-md border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800"
            >
              Pricing
            </a>
            {session ? (
              <Link
                href="/dashboard"
                className="rounded-md bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
              >
                Open dashboard
              </Link>
            ) : (
              <a
                href="/api/auth/github"
                className="rounded-md bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
              >
                Continue with GitHub
              </a>
            )}
          </div>
        </nav>

        <div className="grid gap-12 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-cyan-500/40 bg-cyan-500/10 px-3 py-1 text-xs font-medium uppercase tracking-wide text-cyan-200">
              <ShieldAlert className="h-4 w-4" />
              Security-audit SaaS for indie teams
            </p>
            <h1 className="text-4xl font-semibold leading-tight text-slate-100 md:text-6xl md:leading-[1.1]">
              Env Secrets Scanner
              <br />
              <span className="text-cyan-300">one-click leak detection for your Git history</span>
            </h1>
            <p className="mt-6 max-w-2xl text-lg text-slate-300">
              Connect a GitHub repository, scan every commit for exposed API keys and service credentials, and keep a live watchdog on every new push.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <a
                href={session ? "/dashboard" : "/api/auth/github"}
                className="inline-flex items-center gap-2 rounded-md bg-cyan-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
              >
                {session ? "Go to dashboard" : "Connect GitHub and scan"}
                <ArrowRight className="h-4 w-4" />
              </a>
              <a
                href={checkoutUrl}
                data-ls-modal="true"
                className="inline-flex items-center rounded-md border border-slate-600 px-5 py-3 text-sm font-semibold text-slate-200 hover:bg-slate-800"
              >
                Start with paid plan
              </a>
            </div>
            <p className="mt-4 text-sm text-slate-400">$19/repo/month or $99/org/month.</p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-6 shadow-[0_0_0_1px_rgba(30,41,59,0.35)]">
            <h2 className="text-lg font-semibold">Why founders use it</h2>
            <ul className="mt-4 space-y-3 text-sm text-slate-300">
              <li className="flex items-start gap-2">
                <Zap className="mt-0.5 h-4 w-4 text-cyan-300" />
                Get actionable findings instead of raw, noisy CLI output.
              </li>
              <li className="flex items-start gap-2">
                <GitBranch className="mt-0.5 h-4 w-4 text-cyan-300" />
                Monitor fresh commits continuously through GitHub webhooks.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-cyan-300" />
                Track remediation progress so leaks are closed, not forgotten.
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section className="mx-auto grid w-full max-w-6xl gap-6 px-6 pb-20 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-6">
          <h2 className="text-2xl font-semibold text-slate-100">The problem</h2>
          <ul className="mt-4 space-y-3 text-sm text-slate-300">
            {problemPoints.map((point) => (
              <li key={point} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-rose-400" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/5 p-6">
          <h2 className="text-2xl font-semibold text-slate-100">The solution</h2>
          <ul className="mt-4 space-y-3 text-sm text-slate-200">
            {solutionPoints.map((point) => (
              <li key={point} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-cyan-300" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="px-6 pb-20">
        <div className="mx-auto mb-8 w-full max-w-6xl">
          <h2 className="text-3xl font-semibold text-slate-100">Straightforward pricing</h2>
          <p className="mt-2 text-slate-400">
            Pay per repository or move to an org plan when you manage multiple codebases.
          </p>
        </div>
        <PricingTable checkoutUrl={checkoutUrl} />
      </section>

      <section className="mx-auto w-full max-w-5xl px-6 pb-24">
        <h2 className="text-3xl font-semibold text-slate-100">FAQ</h2>
        <div className="mt-6 space-y-4">
          {faqItems.map((item) => (
            <div key={item.question} className="rounded-xl border border-slate-800 bg-slate-950/70 p-5">
              <h3 className="text-lg font-medium text-slate-100">{item.question}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-300">{item.answer}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

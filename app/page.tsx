import Link from "next/link";
import Script from "next/script";
import { ArrowRight, CheckCircle2, Radar, Shield, Zap } from "lucide-react";
import { PricingTable } from "@/components/pricing-table";

const faqs = [
  {
    question: "How is this different from running TruffleHog locally?",
    answer:
      "TruffleHog is powerful, but command output can be noisy and hard to prioritize. Env Secrets Scanner keeps a clean issue feed, highlights confidence, and gives concrete rotation/remediation steps tied to each finding."
  },
  {
    question: "Do you scan only the latest commit?",
    answer:
      "No. The first scan analyzes recent commit history plus current repository contents. After that, each new push can trigger incremental scans via GitHub webhook for near real-time detection."
  },
  {
    question: "Can I use this with private repos?",
    answer:
      "Yes. OAuth requests private repo read access so scans can include private codebases. Access tokens are stored server-side and tied to your workspace session."
  },
  {
    question: "What happens when a leak is found?",
    answer:
      "Every finding includes secret type, file path, commit context when available, confidence, and a remediation playbook. You can act quickly: revoke, rotate, and move secrets into managed config."
  }
];

const valuePoints = [
  {
    icon: Shield,
    title: "Historical Coverage",
    body: "Scan commit history and the current tree to catch secrets that were added, deleted, or moved between files."
  },
  {
    icon: Radar,
    title: "Live Watchdog",
    body: "Connect a repo once. New pushes get scanned automatically through webhook events so leaks are surfaced within minutes."
  },
  {
    icon: Zap,
    title: "Actionable Fixes",
    body: "Each finding includes practical remediation guidance tailored to the secret type, not generic warnings."
  }
];

export default function HomePage() {
  return (
    <main className="relative overflow-hidden">
      <Script src="https://app.lemonsqueezy.com/js/lemon.js" strategy="afterInteractive" />

      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(34,211,238,0.2),transparent_35%),radial-gradient(circle_at_80%_20%,rgba(16,185,129,0.15),transparent_30%),linear-gradient(to_bottom,rgba(2,6,23,0.35),transparent_50%)]"
      />

      <section className="relative mx-auto max-w-6xl px-4 pb-16 pt-24 sm:px-6 lg:px-8 lg:pt-28">
        <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-cyan-200">
          Security Audit SaaS for indie teams
        </div>
        <h1 className="mt-5 max-w-4xl text-4xl font-bold tracking-tight text-slate-100 sm:text-5xl lg:text-6xl">
          Env Secrets Scanner catches exposed API keys across your GitHub history before attackers do.
        </h1>
        <p className="mt-6 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
          Connect a repository in one click, run a full secret scan, and keep every new commit watched. See real findings with confidence scores and exact remediation steps for AWS, Stripe, OpenAI, Slack, and more.
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/api/auth/github"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            Connect GitHub
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900/70 px-5 py-3 text-sm font-semibold text-slate-100 transition hover:border-slate-500 hover:bg-slate-900"
          >
            Open Dashboard
          </Link>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <p className="text-xs uppercase tracking-[0.16em] text-slate-400">Noise Reduction</p>
            <p className="mt-2 text-sm text-slate-200">Regex + entropy scoring tuned for practical triage, not endless false positives.</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <p className="text-xs uppercase tracking-[0.16em] text-slate-400">Solo-Friendly Pricing</p>
            <p className="mt-2 text-sm text-slate-200">$19 per repo/month so indie teams can secure only what they ship.</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <p className="text-xs uppercase tracking-[0.16em] text-slate-400">Continuous Monitoring</p>
            <p className="mt-2 text-sm text-slate-200">Webhook scans flag leaks from fresh pushes before they spread.</p>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-6 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:px-8">
        <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-rose-300">The problem</p>
          <h2 className="mt-2 text-2xl font-semibold text-slate-100">Secrets leak quietly in commit history.</h2>
          <ul className="mt-4 space-y-2 text-sm text-slate-300">
            <li className="flex gap-2">
              <span className="mt-1 h-1.5 w-1.5 rounded-full bg-rose-300" />
              API keys pushed once can remain in historical commits forever.
            </li>
            <li className="flex gap-2">
              <span className="mt-1 h-1.5 w-1.5 rounded-full bg-rose-300" />
              CLI scanners are hard to operationalize for non-security teams.
            </li>
            <li className="flex gap-2">
              <span className="mt-1 h-1.5 w-1.5 rounded-full bg-rose-300" />
              Most founders discover leaks only after quota spikes or abuse.
            </li>
          </ul>
        </article>

        <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-300">The solution</p>
          <h2 className="mt-2 text-2xl font-semibold text-slate-100">Hosted scanning with clean remediation workflow.</h2>
          <ul className="mt-4 space-y-2 text-sm text-slate-300">
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              Run one-click full-history scans without local setup.
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              Keep a live watchdog on each new commit via webhook.
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              Fix faster with per-finding steps for rotation and revocation.
            </li>
          </ul>
        </article>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-5 md:grid-cols-3">
          {valuePoints.map((point) => (
            <article key={point.title} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <point.icon className="h-5 w-5 text-cyan-300" />
              <h3 className="mt-3 text-lg font-semibold text-slate-100">{point.title}</h3>
              <p className="mt-2 text-sm text-slate-300">{point.body}</p>
            </article>
          ))}
        </div>
      </section>

      <PricingTable />

      <section id="faq" className="mx-auto max-w-5xl px-4 pb-24 pt-10 sm:px-6 lg:px-8">
        <h2 className="text-center text-3xl font-bold tracking-tight text-slate-100">FAQ</h2>
        <div className="mt-8 space-y-4">
          {faqs.map((faq) => (
            <article key={faq.question} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <h3 className="text-base font-semibold text-slate-100">{faq.question}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">{faq.answer}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}

import { CheckCircle2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type PricingTableProps = {
  checkoutUrl: string;
};

const tiers = [
  {
    name: "Solo Repo",
    price: "$19",
    period: "/repo/mo",
    description:
      "Perfect for indie projects that need continuous secret leak monitoring.",
    cta: "Protect a repository",
    highlighted: false,
    features: [
      "Unlimited full-history scans",
      "Push webhook watchdog",
      "Inline remediation guidance",
      "Exportable findings timeline"
    ]
  },
  {
    name: "Org Shield",
    price: "$99",
    period: "/org/mo",
    description:
      "For founders managing multiple repos and collaborators under one dashboard.",
    cta: "Protect the organization",
    highlighted: true,
    features: [
      "Up to 10 active repositories",
      "Team-wide webhook monitoring",
      "Priority scan queue",
      "Subscription webhook sync"
    ]
  }
];

export function PricingTable({ checkoutUrl }: PricingTableProps) {
  return (
    <section id="pricing" className="mx-auto grid w-full max-w-6xl gap-6 lg:grid-cols-2">
      {tiers.map((tier) => (
        <Card
          key={tier.name}
          className={
            tier.highlighted
              ? "border-cyan-500/60 shadow-[0_0_0_1px_rgba(34,211,238,.35)]"
              : "border-slate-800"
          }
        >
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>{tier.name}</span>
              {tier.highlighted ? (
                <span className="rounded-full bg-cyan-500/20 px-3 py-1 text-xs font-medium text-cyan-300">
                  Best for teams
                </span>
              ) : null}
            </CardTitle>
            <CardDescription>{tier.description}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div>
              <p className="text-4xl font-bold text-slate-100">
                {tier.price}
                <span className="ml-1 text-lg font-medium text-slate-400">{tier.period}</span>
              </p>
            </div>
            <ul className="space-y-2">
              {tier.features.map((feature) => (
                <li key={feature} className="flex items-start gap-2 text-sm text-slate-300">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 text-cyan-400" />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
            <a
              href={checkoutUrl}
              data-ls-modal="true"
              className="inline-flex w-full items-center justify-center rounded-md bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
            >
              {tier.cta}
            </a>
          </CardContent>
        </Card>
      ))}
    </section>
  );
}

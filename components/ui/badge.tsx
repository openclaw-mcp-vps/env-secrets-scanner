import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
  {
    variants: {
      variant: {
        neutral: "bg-slate-800 text-slate-200",
        critical: "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40",
        high: "bg-orange-500/20 text-orange-300 ring-1 ring-orange-500/40",
        medium: "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40",
        success: "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
      }
    },
    defaultVariants: {
      variant: "neutral"
    }
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

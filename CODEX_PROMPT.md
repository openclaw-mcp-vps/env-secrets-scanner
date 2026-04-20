# Build Task: env-secrets-scanner

Build a complete, production-ready Next.js 15 App Router application.

PROJECT: env-secrets-scanner
HEADLINE: Env Secrets Scanner — one-click scan of your repo for exposed API keys + service creds
WHAT: Connect a GitHub repo. Full history scanned for exposed keys (AWS, Stripe, OpenAI, etc.) + live watchdog on new commits. Remediation suggestions inline.
WHY: TruffleHog is CLI-only, noisy. Hosted SaaS with clean dashboard + per-repo pricing fills a real gap for solo devs.
WHO PAYS: Solo founders, indie hackers with 3-10 repos
NICHE: security-audit
PRICE: $$19/mo per repo, $99/mo org/mo

ARCHITECTURE SPEC:
Next.js SaaS with GitHub OAuth integration that scans repositories for exposed secrets using configurable regex patterns and third-party APIs. Background jobs process full repo history and monitor new commits via webhooks, storing results in PostgreSQL with a clean dashboard for remediation tracking.

PLANNED FILES:
- app/page.tsx
- app/dashboard/page.tsx
- app/dashboard/repos/[id]/page.tsx
- app/api/auth/github/route.ts
- app/api/webhooks/github/route.ts
- app/api/repos/route.ts
- app/api/scan/route.ts
- lib/github.ts
- lib/scanner.ts
- lib/database.ts
- lib/auth.ts
- components/repo-card.tsx
- components/scan-results.tsx
- components/pricing-table.tsx
- workers/scan-worker.ts
- prisma/schema.prisma

DEPENDENCIES: next, tailwindcss, prisma, @prisma/client, next-auth, @auth/prisma-adapter, @octokit/rest, bullmq, ioredis, lemonsqueezy.js, zod, lucide-react, @radix-ui/react-dialog, @radix-ui/react-select

REQUIREMENTS:
- Next.js 15 with App Router (app/ directory)
- TypeScript
- Tailwind CSS v4
- shadcn/ui components (npx shadcn@latest init, then add needed components)
- Dark theme ONLY — background #0d1117, no light mode
- Lemon Squeezy checkout overlay for payments
- Landing page that converts: hero, problem, solution, pricing, FAQ
- The actual tool/feature behind a paywall (cookie-based access after purchase)
- Mobile responsive
- SEO meta tags, Open Graph tags
- /api/health endpoint that returns {"status":"ok"}
- NO HEAVY ORMs: Do NOT use Prisma, Drizzle, TypeORM, Sequelize, or Mongoose. If the tool needs persistence, use direct SQL via `pg` (Postgres) or `better-sqlite3` (local), or just filesystem JSON. Reason: these ORMs require schema files and codegen steps that fail on Vercel when misconfigured.
- INTERNAL FILE DISCIPLINE: Every internal import (paths starting with `@/`, `./`, or `../`) MUST refer to a file you actually create in this build. If you write `import { Card } from "@/components/ui/card"`, then `components/ui/card.tsx` MUST exist with a real `export const Card` (or `export default Card`). Before finishing, scan all internal imports and verify every target file exists. Do NOT use shadcn/ui patterns unless you create every component from scratch — easier path: write all UI inline in the page that uses it.
- DEPENDENCY DISCIPLINE: Every package imported in any .ts, .tsx, .js, or .jsx file MUST be
  listed in package.json dependencies (or devDependencies for build-only). Before finishing,
  scan all source files for `import` statements and verify every external package (anything
  not starting with `.` or `@/`) appears in package.json. Common shadcn/ui peers that MUST
  be added if used:
  - lucide-react, clsx, tailwind-merge, class-variance-authority
  - react-hook-form, zod, @hookform/resolvers
  - @radix-ui/* (for any shadcn component)
- After running `npm run build`, if you see "Module not found: Can't resolve 'X'", add 'X'
  to package.json dependencies and re-run npm install + npm run build until it passes.

ENVIRONMENT VARIABLES (create .env.example):
- NEXT_PUBLIC_LEMON_SQUEEZY_STORE_ID
- NEXT_PUBLIC_LEMON_SQUEEZY_PRODUCT_ID
- LEMON_SQUEEZY_WEBHOOK_SECRET

After creating all files:
1. Run: npm install
2. Run: npm run build
3. Fix any build errors
4. Verify the build succeeds with exit code 0

Do NOT use placeholder text. Write real, helpful content for the landing page
and the tool itself. The tool should actually work and provide value.

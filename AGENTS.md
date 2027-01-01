<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Prisma workflows

Prisma agent skills are vendored in `.agents/skills/prisma-*` (pinned by `skills-lock.json`; `.claude/skills` and `.windsurf/skills` symlink to the same files). Before touching `prisma/schema.prisma`, `prisma/migrations/**`, or any database workflow, load the matching skill — `prisma-cli` for migrate/generate/db commands, `prisma-client-api` for queries, `prisma-orm-setup` for connections and troubleshooting.

Hard rules:

- **Create migrations only with `pnpm db:migrate` (`prisma migrate dev`)** — it creates *and applies* in one step. Never hand-write `prisma/migrations/*/migration.sql`: a migration file must never exist without its changes applied to the dev database.
- **Apply incoming migrations** (after pulling a branch that adds `prisma/migrations/**`) with `pnpm db:migrate:deploy`. Merges to `main` touching `prisma/**` apply to production automatically via `.github/workflows/deploy-migrations.yml`.
- **Verify schema changes against the real dev DB** (apply, then query) — `prisma generate` and the mocked test suite are blind to the actual database.
- Prisma blocks destructive commands (`migrate reset`, `db push --force-reset`, `db push --accept-data-loss`) for AI agents until explicit user consent — ask before running those.

## Money & currencies

The money contract lives in `src/shared-types/money.ts` — read it before touching prices, conversions, or money fields:

- **Storage is `Decimal(12,6)`** — 6 decimal places is the single source of truth. The precision is **intentional**: cards can be saved in one currency (e.g. KRW) and viewed/converted in others (USD⇄KRW) and back, and that round-trip must stay lossless at display precision. Never "fix" this to integer cents or float-only storage without owner sign-off.
- **Convert at full precision; never round mid-pipeline.** Round only at display (`useFormatPrice`/`formatPrice`) and at the API boundary (`round6dp` zod transforms mirror the DB's rounding deterministically).
- The KRW/JPY input seed *displays* rounded to whole units by design; a format-equality guard stops that display value from being re-saved. Do not remove that guard.

## Public Roadmap (Issue #188)

The landing page roadmap (`src/components/layout/RoadmapSection.tsx`) pulls directly from pinned GitHub issue **`#188` (*CardLedger Public Roadmap*)** and is kept in sync automatically by `.github/workflows/roadmap-sync.yml`.

- Whenever creating a new **collector-facing** feature issue (or a major user-facing parent/epic issue), confirm with the user whether it should be listed on `#188`.
- If included, add a single plain-English, collector-friendly bullet under `## Up next` in `#188` formatted as:
  `- Short collector-facing title — Concise one-line benefit (#<issueNumber>)`
- Do **not** add internal chores, refactors, bugfixes, CI/CD, or sub-issues already represented by a parent roadmap entry to `#188`.
- Once listed in `#188`, leave status transitions (`In review` when a PR opens, `Latest updates` with release date when closed) to `roadmap-sync.yml`.


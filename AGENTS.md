<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Public Roadmap (Issue #188)

The landing page roadmap (`src/components/layout/RoadmapSection.tsx`) pulls directly from pinned GitHub issue **`#188` (*CardLedger Public Roadmap*)** and is kept in sync automatically by `.github/workflows/roadmap-sync.yml`.

- Whenever creating a new **collector-facing** feature issue (or a major user-facing parent/epic issue), confirm with the user whether it should be listed on `#188`.
- If included, add a single plain-English, collector-friendly bullet under `## Up next` in `#188` formatted as:
  `- Short collector-facing title — Concise one-line benefit (#<issueNumber>)`
- Do **not** add internal chores, refactors, bugfixes, CI/CD, or sub-issues already represented by a parent roadmap entry to `#188`.
- Once listed in `#188`, leave status transitions (`In review` when a PR opens, `Latest updates` with release date when closed) to `roadmap-sync.yml`.


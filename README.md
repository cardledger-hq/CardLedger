# CardLedger

[![CI](https://img.shields.io/github/actions/workflow/status/cardledger-hq/CardLedger/CI.yml?style=for-the-badge)](https://github.com/cardledger-hq/CardLedger/actions/workflows/CI.yml)
[![Live Demo](https://img.shields.io/badge/Live-Demo-blue?style=for-the-badge)](https://cardledger.io/)
[![Architecture Part 1](https://img.shields.io/badge/Blog-Architecture_Pt.1-black?style=for-the-badge)](https://www.vietle.me/blog/cardledger-architecture)
[![Architecture Part 2](https://img.shields.io/badge/Blog-Offline_Sync_Pt.2-black?style=for-the-badge)](https://www.vietle.me/blog/cardledger-architecture-pt2)

CardLedger is a production **local-first** Pokémon TCG catalog and portfolio tracker built to feel as fast as a native desktop app over 21,000+ cards and 6.3M+ historical price records. Instead of paginating database queries on every interaction, it pairs compressed static CDN artifacts, client-side indexing, and an IndexedDB mutation outbox with real-time PostgreSQL `LISTEN/NOTIFY` Server-Sent Events (SSE).

<!-- TODO: Add product screenshots once captured, e.g.:
![CardLedger Portfolio Dashboard](docs/images/dashboard.png)
-->

| Scale & Performance | Production Metric |
| :--- | :--- |
| **Indexed Catalog** | 21,000+ cards & sets searchable offline in `< 2 ms` |
| **Historical Pricing** | 6.3M+ daily price records encoded as delta `Int32Array` binaries |
| **Catalog Compression** | `~10 MB` raw → `~3.5 MB` dictionary JSON → `~400 KB` Brotli wire payload |
| **Client Memory Savings** | `~183 MB` freed from JS heap via per-card IndexedDB history slicing |
| **Image CDN** | 80,000+ pre-generated responsive AVIF variants hosted on Cloudflare R2 |
| **Infrastructure Cost** | Fixed `~$2/mo` self-hosted Docker VPS + daily R2 backups (`~15 min` DR) |

---

## System Architecture

```mermaid
flowchart LR
    subgraph Client["Browser (Installable PWA)"]
        UI["Next.js UI + Virtualized Grid"]
        SW["Serwist SW (NetworkFirst -> /~offline)"]
        Stores["Zustand + IndexedDB (uFuzzy, Outbox, Int32 History)"]
        UI <--> Stores
        UI -.-> SW
    end

    subgraph Edge["Vercel (Next.js 16 App Router)"]
        App["Static / ISR Pages + Better Auth"]
        TRPC["tRPC API (LWW + Tombstones)"]
    end

    subgraph VPS["Linux VPS (Docker Compose)"]
        PG[("PostgreSQL 16")]
        Sync["Node.js SSE Server (LISTEN sync_channel)"]
        Nginx["Nginx Reverse Proxy (TLS / Keep-Alive)"]
        Backup["Daily Backup Container (pg_dump -> R2)"]
        PG -->|pg_notify| Sync --> Nginx
        PG --> Backup
    end

    subgraph CDN["Cloudflare R2 + GitHub Actions ETL"]
        ETL["Scheduled GH Actions (TCGdex & Index Builders)"]
        R2[("Cloudflare R2 (Brotli Indexes, History Bin, 80k+ AVIFs)")]
        ETL --> R2
    end

    Client <-->|tRPC Mutations & Delta Sync| TRPC
    TRPC <--> PG
    Nginx -->|SSE Sync Pings| Client
    R2 -->|Versioned Artifacts & AVIFs| Client
    ETL <--> PG
    Backup --> R2
```

---

## Core Features

- **Offline-First & Real-Time Sync:** Add, edit, or delete portfolio entries offline. Changes queue in IndexedDB and reconcile automatically across active devices via Server-Sent Events (SSE) when connectivity returns.
- **Zero-Latency Search & Infinite Grid:** Sub-millisecond multi-facet filtering (`Set` intersections) and sub-2ms fuzzy search (`uFuzzy`) across 21,000+ cards inside a virtualized grid (`react-virtuoso`).
- **Portfolio Analytics & Multi-Currency:** Tracks cost basis vs. live market value over time with aggregate performance charts, storing USD as a `Decimal(12, 6)` source of truth with instant multi-currency conversion and offline fallback rates.
- **Historical Price Charts:** Per-variant historical price charts decoded directly from delta-encoded binary blobs stored in IndexedDB with zero runtime API latency.
- **Installable PWA:** Service Worker navigation fallback routes offline requests to a local-first shell hydrated directly from IndexedDB.

---

## Engineering Highlights

### 1. Event-Driven Sync & Conflict Resolution
*Code: [`collectionStore.ts`](src/lib/store/collectionStore.ts) · [`OfflineProvider.tsx`](src/providers/OfflineProvider.tsx) · [`collectionRouter.ts`](src/server/routers/collectionRouter.ts) · [`sync-server/server.ts`](sync-server/server.ts)*

- **IndexedDB Outbox & Connectivity Guard:** Optimistic client mutations queue sequentially in IndexedDB when offline. On reconnect, `OfflineProvider` verifies real internet access via `HEAD /api/ping-network` (with retry backoff) before flushing, avoiding false-positive drops on waking Wi-Fi or captive portals.
- **Server LWW Referee & Tombstoned Deletes:** Mutations carry client timestamps; the server rejects stale edits/deletes when `entry.updatedAt > clientTimestamp` and soft-deletes via `deletedAt` tombstones so offline devices learn about removals on their next delta pull.
- **Read-Omission & Clock-Drift Safety:** Delta syncs advance the cursor strictly using PostgreSQL's `updatedAt` high-water mark (never Node's `Date.now()`) and subtract a **5-second overlap window** so slow, out-of-order DB commits are never skipped.
- **Zero-Polling SSE Tower:** Database writes emit `pg_notify('sync_channel', userId)` to a containerized Node.js listener holding a direct TCP connection to PostgreSQL behind Nginx, pushing lightweight `SYNC_REQUIRED` pings with 30s heartbeats.

### 2. Binary Price History & Per-Card IndexedDB Slicing
*Code: [`generateHistoryIndex.ts`](scripts/generateHistoryIndex.ts) · [`updateMarketStats.ts`](scripts/updateMarketStats.ts) · [`historyStore.ts`](src/lib/store/historyStore.ts)*

- **Eliminating JSON Parse & GC Stalls:** Storing 6.3M+ price rows as JSON would allocate millions of heap objects on load and block the main thread. Instead, prices are stored in integer cents as day-over-day deltas inside a flat `Int32Array` paired with a lightweight `(cardId, variant) → byteOffset` JSON index.
- **Incremental Daily Appends + Weekly Compaction:** Daily GitHub Actions runs (`updateMarketStats.ts`) incrementally append new days to the R2 binary artifact (`incrementHistoryIndex`), while a weekly maintenance workflow (`generateHistoryIndex.ts`) performs a full clean rebuild. Both artifacts are Brotli-compressed with SHA-256 version pointers.
- **~183 MB Heap Reduction on Client:** On first load (or version bump), `useHistoryStore` downloads and checksums the artifact, slices the ~183 MB monolithic `ArrayBuffer` into per-card IndexedDB entries (`hist-card-{id}`), and discards the buffer from JS memory. Card pages decode deltas on demand behind a 10-card LRU cache.

### 3. Dictionary-Compressed Catalog & Sub-Millisecond Search
*Code: [`generateCardIndex.ts`](scripts/generateCardIndex.ts) · [`cardStore.ts`](src/lib/store/cardStore.ts) · [`useLocalSearch.ts`](hooks/useLocalSearch.ts)*

- **3-Stage Payload Reduction:** A build script normalizes repeated card attributes (sets, rarities, artists, types, abilities, attacks) into shared lookup tables, shrinking the catalog from **~10 MB raw → ~3.5 MB dictionary JSON → ~400 KB Brotli** over the wire (`immutable` R2 cache), halving `JSON.parse()` blocking time and saving ~20 MB of JS heap.
- **Versioned Pointer Checksums:** Clients fetch a tiny 5-minute cached pointer file and compare version + SHA-256 checksums before downloading updated catalog or market price streams.
- **Precomputed Client Indexes:** On hydration, `cardStore` builds inverted `Map<facet, Set<cardId>>` indexes and a `uFuzzy` haystack for instant filtering and full-text matching without network round-trips.

### 4. PWA & Dynamic Offline Routing
*Code: [`sw.ts`](src/app/sw.ts) · [`~offline/page.tsx`](src/app/~offline/page.tsx)*

- **Timeout-Backed Fallback:** `@serwist/turbopack` serves navigations with a `NetworkFirst` strategy (3-second timeout), gracefully falling back to a precached `/~offline` Next.js boundary on dropped or stalled connections.
- **Client-Side Route Hydration:** The offline boundary parses the requested URL and mounts the matching local-first view (Card Detail, Sets Index, or Set Detail) directly from IndexedDB while caching card images JIT on first view.

### 5. Cost-Optimized Infrastructure & Deliberate Caching Trade-offs
*Code: [`docker-compose.yml`](docker-compose.yml) · [`backup.sh`](backup/backup.sh) · [`optimizeImages.ts`](scripts/optimizeImages.ts) · [`loader.ts`](src/lib/loader.ts) · [`revalidate-cards/route.ts`](src/app/api/revalidate-cards/route.ts) · [`next.config.ts`](next.config.ts)*

- **Fixed ~$2/mo Self-Hosted Backend:** A single Linux VPS running Docker Compose orchestrates PostgreSQL 16, the SSE sync server, Nginx TLS termination, and an automated daily `pg_dump` backup container shipping rotated dumps to Cloudflare R2 (~15-minute full VPS disaster recovery documented in [DEPLOY.md](DEPLOY.md)).
- **Zero-Cost Responsive Image Pipeline:** Replaced metered image optimization services with a Sharp pipeline pre-generating 4 AVIF breakpoints (`64, 384, 512, 640px`) across 80,000+ assets on R2, matched at runtime by a custom Next.js image loader.
- **Eliminating Crawler-Driven ISR Compute Churn:** Daily global invalidation of ~22k card pages via `revalidateTag('price-history')` caused ~4,000 Fluid Compute invocations per 5-minute crawler burst, and weekly background ISR re-renders still burned ~55% of Active CPU. Public routes were moved to compiler-enforced static/ISR with a custom 30-day `catalog` `cacheLife` profile, while global card-page invalidation was disabled (user-visible prices load client-side from R2/IndexedDB; set pages and sitemaps stay fresh via `set-data`).

### 6. Multi-Currency Precision & Automated ETL
*Code: [`currencyStore.ts`](src/lib/store/currencyStore.ts) · [`update-market-stats.yml`](.github/workflows/update-market-stats.yml)*

- **Round-Trip-Safe Multi-Currency:** Portfolio entries persist `purchasePrice` in USD at `Decimal(12, 6)` precision so editing in zero-decimal or foreign currencies (e.g., KRW, JPY, EUR) round-trips cleanly without drift, backed by 24h exchange-rate refreshes and offline fallback rates.
- **Resilient Market ETL:** Daily GitHub Actions workflows ingest TCGdex pricing with paced batching and EUR→USD conversion across 6.3M+ relational history rows.

### 7. First-Party Privacy-Preserving Retention Analytics
*Code: [`activityService.ts`](src/services/activityService.ts) · [`adminAnalyticsService.ts`](src/services/adminAnalyticsService.ts) · [`adminAuth.ts`](src/lib/adminAuth.ts) · [`admin/analytics/page.tsx`](src/app/admin/analytics/page.tsx)*

- **Adblocker-Proof Local-First Telemetry:** Instead of running RAM-heavy BI containers or cookie-based trackers, authenticated activity is recorded in an idempotent PostgreSQL daily rollup (`UserActivityDay`, composite PK `(userId, day)` with `didMutate` flag and `ON DELETE CASCADE`) driven by a visibility-aware in-memory-throttled heartbeat and tRPC mutation middleware.
- **Zero-Overhead Operator Dashboard (`/admin/analytics`):** Server-gated by verified `ADMIN_EMAILS` (fail-closed `404` for everyone else) and rendered with Chart.js—tracking DAU/WAU/MAU, stickiness, activation funnel, L30 power-user distribution, weekly retention cohorts, and per-user engaging vs. browsing 30-day activity strips directly from Postgres.

---

## Repository Layout

```text
├── src/
│   ├── app/              # Next.js 16 App Router pages, API routes, Serwist SW, /~offline router
│   ├── lib/store/        # Local-first Zustand + IndexedDB stores (catalog, collection, history, market, currency)
│   ├── providers/        # OfflineProvider connectivity guard & session wrappers
│   └── server/routers/   # tRPC routers (LWW conflict referee, tombstones, pg_notify)
├── hooks/                # Local fuzzy search, filter intersections, card history & set progress hooks
├── sync-server/          # Dockerized Node.js PostgreSQL LISTEN/NOTIFY SSE server & Nginx configs
├── scripts/              # ETL ingestion, R2 binary/dictionary index builders, Sharp AVIF optimizer
├── backup/               # Dockerized daily PostgreSQL backup container → Cloudflare R2
├── prisma/               # PostgreSQL schema & migrations (Prisma 7 + pg driver adapter)
├── .github/workflows/    # CI (lint + typecheck), automated prod migrations & VPS GitOps CD, ETL workflows
└── DEPLOY.md             # VPS Docker deployment, GitHub Actions CI/CD, SSL renewal, backup & DR runbook
```

---

## Tech Stack

- **Frontend:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS, Shadcn UI, Zustand, `idb-keyval`, `uFuzzy`, `react-virtuoso`, Chart.js
- **Offline & PWA:** Serwist (`@serwist/turbopack`), IndexedDB, Service Workers
- **Backend & Data:** tRPC v11, PostgreSQL 16, Prisma 7 (`@prisma/adapter-pg`), Better Auth (Google, Discord, Email/Password), Zod
- **Infrastructure & Ops:** Docker Compose (PostgreSQL, SSE Sync Server, Nginx, Backup Cron), Linux VPS, Cloudflare R2, Vercel, Sharp, GitHub Actions, Vitest

---

## Running Locally & Deployment

### Local Development

1. Clone the repository and install dependencies:
   ```bash
   git clone https://github.com/cardledger-hq/CardLedger.git
   cd CardLedger
   pnpm install
   ```
2. Configure environment variables (local defaults match `docker-compose.dev.yml`—keep `DATABASE_URL` pointed at `localhost:5432`):
   ```bash
   cp .env.example .env
   ```
3. Start local PostgreSQL 16 via Docker Compose (excludes production Nginx and R2 backup containers):
   ```bash
   pnpm run db:up          # Postgres only (or `pnpm run db:up:sync` to include local SSE sync-server)
   ```
4. Replay existing Prisma migrations and generate the client:
   ```bash
   pnpm run db:migrate:deploy && pnpm run db:generate
   ```
   *(Optional: instead of seeding from scratch with `pnpm run db:populate`, you can `pg_restore` a recent R2 backup dump into the local container to test against real production-shaped data.)*
5. Start the development server:
   ```bash
   pnpm run dev
   ```

Open [http://localhost:3000](http://localhost:3000) to view the app.

> **Database migration workflow:** Use `pnpm run db:migrate` (`prisma migrate dev`) **only** against local Docker Postgres to create and test new migrations. Merging migrations to `main` automatically applies them to production via [`.github/workflows/deploy-migrations.yml`](.github/workflows/deploy-migrations.yml) (and VPS container changes auto-deploy via [`.github/workflows/deploy-vps.yml`](.github/workflows/deploy-vps.yml); see **[DEPLOY.md](DEPLOY.md)** for one-time setup and secrets). After pulling a branch that adds `prisma/migrations/**`, bring your local DB up to date with `pnpm run db:migrate:deploy` — or simply start `pnpm run dev`, which applies pending migrations before booting. Use `pnpm run db:down` to stop containers or `pnpm run db:reset` to wipe and recreate the local dev volume.

### Production Operations & Runbook

See **[DEPLOY.md](DEPLOY.md)** for full VPS Docker Compose setup, Automated CI/CD (GitHub Actions migrations & GitOps VPS deploys), Let's Encrypt SSL auto-renewal, database seeding/maintenance scripts, offsite R2 backups, and 15-minute disaster recovery procedures.

# CardLedger VPS Deployment & Backup

## Architecture

```
┌─────────────────────────────────────────┐
│  VPS (Docker Compose)                   │
│                                         │
│  ┌──────────┐   ┌──────────────────┐   │
│  │ Postgres  │◄──│  Sync Server     │   │
│  │ :5432     │   │  (SSE, :8080)    │   │
│  └──────────┘   └──────────────────┘   │
│       ▲              ▲                  │
│       │              │                  │
│  ┌──────────┐   ┌──────────────────┐   │
│  │  Backup   │   │  Nginx           │   │
│  │  (cron)   │   │  :80 / :443      │   │
│  └──────────┘   └──────────────────┘   │
│       │                                 │
│       ▼                                 │
│   Cloudflare R2 (offsite backups)       │
└─────────────────────────────────────────┘
```

## Prerequisites

- A VPS (Ubuntu 22.04+ / Debian 12+ recommended)
- Docker & Docker Compose installed
- A Cloudflare R2 bucket for backups
- DNS A record pointing `sync.cardledger.io` to your VPS IP

---

## First-Time Setup

### 1. Install Docker on the VPS

```bash
# SSH into your VPS
ssh root@your-vps-ip

# Install Docker
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER

# Log out and back in for group to take effect
exit
ssh root@your-vps-ip

# Verify
docker --version
docker compose version
```

### 2. Clone the repo

```bash
cd ~
git clone https://github.com/cardledger-hq/CardLedger.git
cd CardLedger
```

### 3. Create `.env`

```bash
cp .env.example .env
nano .env
```

Fill in all values. Key ones for Docker/backup:

| Variable | Example |
|----------|---------|
| `POSTGRES_USER` | `cardledger` |
| `POSTGRES_PASSWORD` | Generate with `openssl rand -base64 32` |
| `POSTGRES_DB` | `cardledger` |
| `SSE_TOKEN_SECRET` | Generate with `openssl rand -hex 32` (must match Vercel env var) |
| `SYNC_ALLOWED_ORIGINS` | Optional override (defaults to `https://cardledger.io,https://www.cardledger.io`) |
| `SYNC_VERCEL_PREVIEW_PREFIX` | Optional override (defaults to `cardledger` for `https://cardledger-*.vercel.app`; set empty to disable) |
| `R2_ENDPOINT` | `https://<account_id>.r2.cloudflarestorage.com` |
| `R2_BACKUP_BUCKET` | `cardledger-backups` |
| `R2_ACCESS_KEY_ID` | Your R2 API token key (also needed on Vercel for R2-cached OG previews) |
| `R2_SECRET_ACCESS_KEY` | Your R2 API token secret (also needed on Vercel for R2-cached OG previews) |
| `R2_BUCKET_NAME` | Public assets R2 bucket (needed on Vercel alongside `CLOUDFLARE_ACCOUNT_ID` for R2-cached OG previews) |
| `ADMIN_EMAILS` | Optional (Next.js app env, e.g. Vercel / local `.env`; comma-separated verified emails allowed to access `/admin/analytics`, fail-closed if unset) |

### 4. Migrate existing Postgres data into Docker

If you already have data in a native Postgres on the VPS:

```bash
# Dump from the native Postgres (runs on host port 5432)
pg_dump -U cardledger -h 127.0.0.1 -p 5432 --format=custom cardledger > /tmp/cardledger-migration.dump

# Start just the Postgres container
docker compose up -d postgres
sleep 10

# Restore into the Docker volume
docker compose exec -T postgres pg_restore \
  -U cardledger -d cardledger --clean --if-exists \
  < /tmp/cardledger-migration.dump

# Verify data
docker compose exec postgres psql -U cardledger -d cardledger -c "\dt"
```

### 5. Stop native services

```bash
# Stop native Postgres
sudo systemctl stop postgresql
sudo systemctl disable postgresql

# Stop PM2-managed sync server
pm2 delete sync-tower
pm2 save
```

### 6. Start everything

```bash
docker compose up -d
docker compose logs -f  # watch all services start up
```

### 7. Set up SSL (Certbot on host)

The nginx container is already configured for SSL (see `docker.conf`), and `docker-compose.yml` mounts `/etc/letsencrypt` into the container. You just need to get the certificate on the host first.

```bash
# Install certbot (standalone mode — no native nginx needed)
sudo apt install certbot -y

# Temporarily stop Docker nginx to free port 80
docker stop cardledger-nginx

# Get the certificate (standalone mode spins up its own HTTP server for the challenge)
sudo certbot certonly --standalone -d sync.cardledger.io --agree-tos --email your@email.com

# Restart Docker nginx
docker start cardledger-nginx
```

Verify it works:

```bash
curl -s https://sync.cardledger.io/health
# Expected: {"status":"ok"}

# Unauthenticated stream requests should be rejected with 401
curl -s -o /dev/null -w "%{http_code}\n" https://sync.cardledger.io/stream
# Expected: 401
```

### 8. Set up cert auto-renewal

Let's Encrypt certs expire every 90 days. Set up a cron job that stops Docker nginx, renews, then restarts it:

```bash
# Update certbot renewal config to use standalone (not nginx plugin)
sudo sed -i 's/authenticator = nginx/authenticator = standalone/' \
  /etc/letsencrypt/renewal/sync.cardledger.io.conf 2>/dev/null

# Create cron job (runs daily at 3am, only renews if cert is due)
sudo tee /etc/cron.d/certbot-renew <<'EOF'
0 3 * * * root certbot renew --standalone --pre-hook "docker stop cardledger-nginx" --post-hook "docker start cardledger-nginx" --quiet
EOF

# Test the renewal process
sudo certbot renew --standalone \
  --pre-hook "docker stop cardledger-nginx" \
  --post-hook "docker start cardledger-nginx" \
  --dry-run
```

The dry-run should complete without errors.

---

## Daily Operations

### View logs

```bash
docker compose logs -f                  # all services
docker compose logs -f sync-server      # just SSE server
docker compose logs -f backup           # just backups
docker compose logs -f postgres         # just database
```

### Restart a single service

```bash
docker compose restart sync-server
```

### Update after code changes

Merging changes under `docker-compose.yml`, `sync-server/**`, or `backup/**` to `main` automatically deploys to the VPS via `.github/workflows/deploy-vps.yml` (see [Automated CI/CD](#automated-cicd-github-actions) below).

To update manually over SSH:

```bash
cd ~/CardLedger
git pull --ff-only
docker compose config -q
docker compose up -d --build --remove-orphans
```

### Manual backup trigger

```bash
docker compose exec backup /backup.sh
```

### List backups on R2

```bash
aws s3 ls s3://your-backup-bucket/db-backups/ \
  --endpoint-url https://<account_id>.r2.cloudflarestorage.com
```

---

## Automated CI/CD (GitHub Actions)

Production Prisma migrations and VPS Docker stack updates are automated via two host-agnostic GitHub Actions workflows so merges to `main` stay reproducible without manual SSH or out-of-order schema commands.

| Workflow | Triggers on `main` push | Concurrency Lock | Purpose |
|----------|-------------------------|------------------|---------|
| [`.github/workflows/deploy-migrations.yml`](.github/workflows/deploy-migrations.yml) | `prisma/migrations/**`, `prisma/schema.prisma`, `prisma.config.ts` (+ manual `workflow_dispatch` with `dry_run`) | `prod-prisma-migrations` (`cancel-in-progress: false`) | Runs `prisma migrate status`, applies `prisma migrate deploy` against `secrets.DATABASE_URL`, verifies clean status, and optionally triggers a Vercel Deploy Hook |
| [`.github/workflows/deploy-vps.yml`](.github/workflows/deploy-vps.yml) | `docker-compose.yml`, `sync-server/**`, `backup/**`, workflow file (+ manual `workflow_dispatch` with `force_rebuild`) | `prod-vps-deploy` (`cancel-in-progress: false`) | Fast-forward pulls `main` on the VPS, validates `.env` + `docker compose config -q`, rebuilds containers, waits for `postgres` & `sync-server` (`/health`) to become healthy, tests & reloads Nginx |

### One-Time Production Setup

#### 1. Verify (and reconcile if needed) `_prisma_migrations` on production

Before relying on automated `prisma migrate deploy`, verify production's `_prisma_migrations` history. **Important:** local `.env` points at `localhost:5432`, so override `DATABASE_URL` inline (or trigger **Deploy Production Prisma Migrations** via **Actions → Run workflow** with `dry_run: true`, which uses GitHub's production `DATABASE_URL` secret):

```bash
# Check production explicitly (does not edit local .env)
DATABASE_URL="postgresql://<prod-connection-string>" pnpm prisma migrate status
```

- If it prints **`Database schema is up to date!`** (e.g., all 5 migrations already recorded), you're done—**skip `resolve`** (running `prisma migrate resolve --applied` on an already-applied migration fails with `P3008` by design).
- Only if any legacy migrations that already exist in production show as pending, mark them applied once:

```bash
DATABASE_URL="postgresql://<prod-connection-string>" pnpm prisma migrate resolve --applied 20260625_add_tcg_player_id
DATABASE_URL="postgresql://<prod-connection-string>" pnpm prisma migrate resolve --applied 20260831_increase_purchase_price_precision
DATABASE_URL="postgresql://<prod-connection-string>" pnpm prisma migrate status
```

#### 2. Create a dedicated SSH deploy key on the VPS

Use a dedicated, passphrase-less Ed25519 key strictly for GitHub Actions deploys (never reuse your personal SSH key):

```bash
# On your local machine (or VPS), generate a dedicated deploy keypair
ssh-keygen -t ed25519 -C "github-actions-cardledger-vps" -f ~/.ssh/cardledger_vps_deploy -N ""

# Add the PUBLIC key to the VPS deploy user's authorized_keys (ensure the user is in the `docker` group and owns ~/CardLedger)
cat ~/.ssh/cardledger_vps_deploy.pub
# Paste into ~/.ssh/authorized_keys on the VPS (chmod 700 ~/.ssh && chmod 600 ~/.ssh/authorized_keys)

# Capture the VPS SSH host key fingerprint for strict host-key verification
ssh-keyscan -p 22 <your-vps-ip-or-host>
```

Store the private key (`~/.ssh/cardledger_vps_deploy`) in the `VPS_SSH_KEY` GitHub Secret and delete the temporary local copy once confirmed working.

#### 3. Configure GitHub Repository Secrets

Add these under **Settings → Secrets and variables → Actions → Repository secrets**:

| Secret | Required | Workflow(s) | Notes |
|--------|----------|-------------|-------|
| `DATABASE_URL` | Yes | `deploy-migrations.yml` | Production PostgreSQL connection string (already used by market ETL workflows) |
| `VERCEL_DEPLOY_HOOK_URL` | Optional | `deploy-migrations.yml` | If set, triggers a Vercel production rebuild right after migrations succeed (guarantees migrate-before-build ordering while on Vercel; remove once migrated to VPS in #147) |
| `VPS_HOST` | Yes | `deploy-vps.yml` | VPS IP address or DNS hostname |
| `VPS_USER` | Yes | `deploy-vps.yml` | Linux user on VPS with `docker` group access and write access to the repo directory |
| `VPS_SSH_KEY` | Yes | `deploy-vps.yml` | Dedicated Ed25519 private key matching `authorized_keys` on the VPS |
| `VPS_SSH_KNOWN_HOSTS` | Recommended | `deploy-vps.yml` | Output of `ssh-keyscan` for strict MITM host-key verification (falls back to `accept-new` with a warning if omitted) |
| `VPS_PORT` | Optional | `deploy-vps.yml` | SSH port (defaults to `22`) |
| `VPS_REPO_DIR` | Optional | `deploy-vps.yml` | Path to repo checkout on VPS (defaults to `$HOME/CardLedger`) |

### Production Migration & Secret Conventions

- **Expand-and-contract migrations:** Always ship schema changes additively first (add nullable columns/tables, deploy code reading/writing them, then drop deprecated columns in a follow-up PR) so live traffic never breaks during the deploy window.
- **Fail-fast `.env` validation on VPS:** `docker-compose.yml` uses `${VAR:?...}` syntax for every required variable (including `SSE_TOKEN_SECRET`) and `deploy-vps.yml` runs `docker compose config -q` *before* rebuilding containers. Whenever a PR introduces a new required VPS environment variable, **add it to `~/CardLedger/.env` on the VPS (and Vercel if shared) before merging** so the automated deploy passes validation cleanly without disrupting running containers.
- **SSE Auth & Log Hygiene:** `sync-server` authenticates `GET /stream?token=...` via stateless 5-minute HMAC-SHA256 tokens signed by Next.js (`collection.getSyncToken`) using the shared `SSE_TOKEN_SECRET`, enforces strict Origin allowlisting (`SYNC_ALLOWED_ORIGINS` + `SYNC_VERCEL_PREVIEW_PREFIX`), caps concurrent sockets per user (`MAX_CONNECTIONS_PER_USER=10`), and disables Nginx access logs on `location = /stream` so short-lived tokens never appear in logs.
### Health verification & Operator Analytics

- **Health verification:** `sync-server` exposes `GET /health` (`200` when PostgreSQL `LISTEN sync_channel` is active, `503` otherwise), enforced via Docker `healthcheck` and probed on `127.0.0.1:8080/health` during every deploy. Because `sync-server/nginx/docker.conf` is bind-mounted, `deploy-vps.yml` explicitly runs `nginx -t` and `nginx -s reload` so proxy config changes take effect immediately.
- **First-Party Operator Analytics (`/admin/analytics`):** Authenticated retention (DAU/WAU/MAU, stickiness, activation funnel, L30 frequency curve, weekly cohorts, and per-user engaging vs. browsing 30-day activity strips) is computed directly from PostgreSQL's `UserActivityDay` rollup table (at most 1 row per user per UTC day, zero IP/UA/clickstream PII, `ON DELETE CASCADE` on account deletion, zero extra VPS containers). Set `ADMIN_EMAILS=you@example.com` (server-only, never `NEXT_PUBLIC_`) in Vercel / Next.js runtime env (not required in GitHub Actions); non-admins and unverified accounts fail closed with `404` on `/admin/*` and `403 FORBIDDEN` on `admin.*` tRPC routes, while verified admins automatically see an **Analytics** link in the header, account menu, and mobile nav.

---

## Data Seeding & Maintenance Scripts

Run these locally (with `.env` pointing at your target database/R2 bucket) or via GitHub Actions:

### Populate / Sync Card Catalog

```bash
# Default smart-skip sync (skips cards already in DB)
pnpm run db:populate

# Force update of all cards without skipping existing ones
pnpm run db:populate:force
```

### Rebuild Static R2 Artifacts

```bash
pnpm run index:cards      # Rebuild dictionary-compressed card catalog (.json.br)
pnpm run index:market     # Rebuild latest market price snapshot (.json.br)
pnpm run index:history    # Full rebuild of delta-encoded Int32 price history binary (.bin.br)
pnpm run db:update-market # Fetch daily market prices & incrementally append to history index
pnpm run optimize:images  # Generate AVIF breakpoints (64/384/512/640px) to R2
```

---

## Disaster Recovery

### Scenario: VPS is completely gone

1. **Spin up a new VPS** (any provider, any size)

2. **Install Docker**
   ```bash
   curl -fsSL https://get.docker.com | sh
   sudo usermod -aG docker $USER
   # re-login
   ```

3. **Clone and configure**
   ```bash
   cd ~
   git clone https://github.com/cardledger-hq/CardLedger.git
   cd CardLedger
   cp .env.example .env
   nano .env   # fill in secrets (use password manager!)
   ```

4. **Start Postgres only**
   ```bash
   docker compose up -d postgres
   sleep 10
   ```

5. **Download latest backup from R2**
   ```bash
   aws s3 cp s3://your-backup-bucket/db-backups/latest.dump /tmp/latest.dump \
     --endpoint-url https://<account_id>.r2.cloudflarestorage.com
   ```

6. **Restore database**
   ```bash
   docker compose exec -T postgres pg_restore \
     -U cardledger -d cardledger --clean --if-exists \
     < /tmp/latest.dump
   ```

7. **Start everything**
   ```bash
   docker compose up -d
   ```

8. **Point DNS** to the new VPS IP

9. **Set up SSL** (see SSL section above)

**Total recovery time: ~15 minutes.**

### Scenario: Database corruption (not server death)

Restore from a specific timestamped backup:

```bash
# List available backups
aws s3 ls s3://your-backup-bucket/db-backups/ \
  --endpoint-url https://<account_id>.r2.cloudflarestorage.com

# Download a specific backup
aws s3 cp s3://your-backup-bucket/db-backups/cardledger_20260719_030000.dump /tmp/ \
  --endpoint-url https://<account_id>.r2.cloudflarestorage.com

# Stop the sync server (prevent writes during restore)
docker compose stop sync-server

# Restore
docker compose exec -T postgres pg_restore \
  -U cardledger -d cardledger --clean --if-exists \
  < /tmp/cardledger_20260719_030000.dump

# Restart
docker compose up -d
```

---

## Backup Details

| Property | Value |
|----------|-------|
| **Method** | `pg_dump --format=custom --compress=6` |
| **Schedule** | Daily at 03:00 UTC |
| **First backup** | Runs immediately on container start |
| **Storage** | Local (`./backups/`) + Cloudflare R2 |
| **Retention** | 30 days (configurable via `BACKUP_RETENTION_DAYS`) |
| **Compression** | ~60-70% size reduction (500MB DB → ~150-200MB) |
| **R2 key pattern** | `db-backups/cardledger_YYYYMMDD_HHMMSS.dump` |
| **Easy restore** | `db-backups/latest.dump` always points to newest |

---

## File Reference

| File | Purpose |
|------|---------|
| `docker-compose.yml` | Orchestrates production VPS services with fail-fast `.env` checks & healthchecks |
| `docker-compose.dev.yml` | Local development Postgres + optional SSE sync server |
| `.github/workflows/deploy-migrations.yml` | Automated production Prisma migrations on `main` push |
| `.github/workflows/deploy-vps.yml` | Automated GitOps VPS Docker deploy & health verification on `main` push |
| `sync-server/Dockerfile` | Node.js 24 SSE server image (`node:24-alpine`) |
| `sync-server/server.ts` | SSE server (`LISTEN/NOTIFY`, `/health` probe, per-user cap, graceful shutdown) |
| `sync-server/auth.ts` | Stateless HMAC-SHA256 stream token verification & CORS origin allowlist |
| `sync-server/nginx/docker.conf` | Nginx config (Docker networking) |
| `sync-server/nginx/sync.cardledger.io.conf` | Nginx config (native/host — legacy) |
| `backup/Dockerfile` | Backup service image (Alpine + pg_dump + aws-cli) |
| `backup/backup.sh` | Backup script (dump → compress → R2 → rotate) |
| `.env.example` | Template for environment variables |
| `backups/` | Local backup storage (gitignored) |
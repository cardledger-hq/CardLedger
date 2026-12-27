# CardLedger Sync Server

Lightweight Node.js Server-Sent Events (SSE) service that maintains a direct TCP connection to PostgreSQL (`LISTEN sync_channel`) and pushes `SYNC_REQUIRED` notifications to connected browsers behind Nginx.

## Deployment & Operations

This service runs inside Docker Compose alongside PostgreSQL, Nginx, and the automated backup container.

- **Deployment, SSL, logs, and disaster recovery:** See [DEPLOY.md](../DEPLOY.md).
- **Files:**
  - `server.ts` — PostgreSQL `LISTEN/NOTIFY` listener + authenticated HTTP SSE server (`:8080`, `/health` probe, 30s heartbeats, per-user connection cap, graceful shutdown; runs natively on Node 24)
  - `auth.ts` — Stateless HMAC-SHA256 stream token verifier & CORS allowlist (prod domains + CardLedger Vercel previews)
  - `Dockerfile` — Container image definition (`node:24-alpine`)
  - `nginx/docker.conf` — Production Nginx reverse proxy config (Docker networking, TLS, SSE `proxy_buffering off`, `/stream` access log disabled to protect tokens)
  - `nginx/sync.cardledger.io.conf` — Legacy host Nginx config (superseded by Docker Compose)

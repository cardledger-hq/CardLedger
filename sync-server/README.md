# CardLedger Sync Server

Lightweight Node.js Server-Sent Events (SSE) service that maintains a direct TCP connection to PostgreSQL (`LISTEN sync_channel`) and pushes `SYNC_REQUIRED` notifications to connected browsers behind Nginx.

## Deployment & Operations

This service runs inside Docker Compose alongside PostgreSQL, Nginx, and the automated backup container.

- **Deployment, SSL, logs, and disaster recovery:** See [DEPLOY.md](../DEPLOY.md).
- **Files:**
  - `server.js` — PostgreSQL `LISTEN/NOTIFY` listener + HTTP SSE server (`:8080`, 30s heartbeats)
  - `Dockerfile` — Container image definition
  - `nginx/docker.conf` — Production Nginx reverse proxy config (Docker networking, TLS, SSE `proxy_buffering off`)
  - `nginx/sync.cardledger.io.conf` — Legacy host Nginx config (superseded by Docker Compose)

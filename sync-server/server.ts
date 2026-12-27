import http from 'node:http';
import pg from 'pg';
import { buildCorsConfig, isAllowedOrigin, verifySseToken } from './auth.ts';

const { Client } = pg;

interface ClientConnection {
    res: http.ServerResponse;
    cleanup: () => void;
}

const SSE_TOKEN_SECRET = process.env.SSE_TOKEN_SECRET;
if (!SSE_TOKEN_SECRET) {
    console.error('FATAL: SSE_TOKEN_SECRET environment variable is required.');
    process.exit(1);
}

const MAX_CONNECTIONS_PER_USER = Math.max(
    1,
    Number.parseInt(process.env.MAX_CONNECTIONS_PER_USER || '10', 10) || 10
);

const corsConfig = buildCorsConfig(process.env);
const clients = new Map<string, Set<ClientConnection>>();

// MUST bypass PgBouncer. Connect directly to raw Postgres (eg port 5432)
const pgClient = new Client({
    connectionString: process.env.DATABASE_URL
});

let pgReady = false;

async function startServer(): Promise<void> {
    await pgClient.connect();
    console.log('🔗 Connected to Postgres directly');

    await pgClient.query('LISTEN sync_channel');
    pgReady = true;

    pgClient.on('notification', (msg) => {
        const updatedUserId = msg.payload;
        if (!updatedUserId) return;
        console.log(`📡 Database changed for user: ${updatedUserId}`);

        const userConnections = clients.get(updatedUserId);
        if (userConnections) {
            userConnections.forEach((conn) => {
                conn.res.write(`data: {"type": "SYNC_REQUIRED"}\n\n`);
            });
        }
    });

    pgClient.on('end', () => {
        pgReady = false;
    });

    pgClient.on('error', (err) => {
        pgReady = false;
        console.error('Postgres connection error:', err);
        process.exit(1); // let Docker restart it
    });

    const server = http.createServer((req, res) => {
        const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

        // Readiness probe (no auth or Origin header required)
        if (url.pathname === '/health') {
            const statusCode = pgReady ? 200 : 503;
            res.writeHead(statusCode, {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store'
            });
            res.end(JSON.stringify({ status: pgReady ? 'ok' : 'unhealthy' }));
            return;
        }

        // Strict Origin allowlist for browser requests
        const origin = req.headers.origin;
        if (origin) {
            res.setHeader('Vary', 'Origin');
            if (!isAllowedOrigin(origin, corsConfig)) {
                res.writeHead(403, {
                    'Content-Type': 'application/json',
                    'Cache-Control': 'no-store'
                });
                res.end(JSON.stringify({ error: 'Origin not allowed' }));
                return;
            }
            res.setHeader('Access-Control-Allow-Origin', origin);
            res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
            res.setHeader(
                'Access-Control-Allow-Headers',
                'Content-Type, Cache-Control, Connection'
            );
        }

        // Intercept CORS preflight requests
        if (req.method === 'OPTIONS') {
            res.writeHead(204);
            res.end();
            return;
        }

        if (url.pathname === '/stream') {
            if (req.method !== 'GET') {
                res.writeHead(405, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Method not allowed' }));
                return;
            }

            const token = url.searchParams.get('token');
            const verified = verifySseToken(token, SSE_TOKEN_SECRET);
            if (!verified.ok) {
                res.writeHead(401, {
                    'Content-Type': 'application/json',
                    'Cache-Control': 'no-store'
                });
                res.end(JSON.stringify({ error: 'Unauthorized' }));
                return;
            }

            const userId = verified.userId;

            res.writeHead(200, {
                'Content-Type': 'text/event-stream',
                'Cache-Control': 'no-cache, no-store',
                Connection: 'keep-alive'
            });
            // Flush headers promptly so EventSource enters OPEN state
            res.write(': connected\n\n');

            if (!clients.has(userId)) clients.set(userId, new Set());
            const userConnections = clients.get(userId)!;

            // Cap concurrent sockets per user (evict oldest to keep tabs responsive)
            while (userConnections.size >= MAX_CONNECTIONS_PER_USER) {
                const oldest = userConnections.values().next().value;
                if (!oldest) break;
                oldest.cleanup();
                oldest.res.end();
            }

            const heartbeat = setInterval(() => {
                if (!res.writableEnded) {
                    res.write(': heartbeat\n\n');
                }
            }, 30000);

            let cleanedUp = false;
            const conn: ClientConnection = {
                res,
                cleanup: () => {
                    if (cleanedUp) return;
                    cleanedUp = true;
                    clearInterval(heartbeat);
                    const set = clients.get(userId);
                    if (set) {
                        set.delete(conn);
                        if (set.size === 0) clients.delete(userId);
                    }
                }
            };

            userConnections.add(conn);
            console.log(
                `💻 Browser connected! User ID: ${userId}. Total connections: ${userConnections.size}`
            );

            req.on('close', () => {
                conn.cleanup();
                console.log(`❌ Browser disconnected. User ID: ${userId}`);
            });

            // Catch violent disconnects (Sleep mode, Wi-Fi drops)
            req.on('error', () => {
                conn.cleanup();
                console.log(`⚠️ Browser connection dropped violently. User ID: ${userId}`);
            });

            res.on('close', () => {
                conn.cleanup();
            });
        } else {
            res.writeHead(404);
            res.end();
        }
    });

    server.listen(8080, '0.0.0.0', () => {
        console.log('📻 SSE Radio Tower listening on port 8080');
    });

    const shutdown = (signal: NodeJS.Signals) => {
        console.log(`Received ${signal}, shutting down SSE server gracefully...`);
        pgReady = false;
        for (const userConnections of clients.values()) {
            for (const conn of Array.from(userConnections)) {
                conn.cleanup();
                conn.res.end();
            }
        }
        server.close(async () => {
            try {
                await pgClient.end();
            } catch {
                // ignore close errors on exit
            }
            process.exit(0);
        });
        setTimeout(() => process.exit(0), 5000).unref();
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
    console.error('Failed to start SSE server:', err);
    process.exit(1);
});

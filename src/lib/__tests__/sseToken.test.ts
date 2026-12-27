import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createRequire } from 'module';
import {
    DEV_DEFAULT_SSE_SECRET,
    getSseTokenSecret,
    signSseToken,
    timingSafeTokenEqual,
    verifySseToken
} from '../sseToken';

const require = createRequire(import.meta.url);
const syncServerAuth = require('../../../sync-server/auth.js') as {
    buildCorsConfig: (env?: Record<string, string | undefined>) => {
        exactOrigins: Set<string>;
        vercelPreviewRegex: RegExp | null;
    };
    isAllowedOrigin: (
        origin: string,
        corsConfig: { exactOrigins: Set<string>; vercelPreviewRegex: RegExp | null }
    ) => boolean;
    verifySseToken: (
        token: string | null | undefined,
        secret: string | undefined,
        nowMs?: number
    ) => { ok: true; userId: string; exp: number } | { ok: false; reason: string };
};

vi.mock('@/src/lib/prisma', () => ({
    prisma: {
        collectionEntry: {
            findFirst: vi.fn(),
            findMany: vi.fn()
        }
    }
}));

vi.mock('@/src/lib/auth', () => ({
    auth: {
        api: {
            getSession: vi.fn()
        }
    }
}));

describe('SSE token signing & sync-server verification', () => {
    const secret = 'test-secret-0123456789abcdef0123456789abcdef';
    const baseNowMs = Date.UTC(2026, 11, 26, 12, 0, 0);

    it('signs a token in Next.js and verifies identically in both Next.js and sync-server/auth.js', () => {
        const { token, expiresAt } = signSseToken('user_123', secret, {
            ttlSeconds: 300,
            nowMs: baseNowMs
        });

        expect(expiresAt).toBe(baseNowMs + 300_000);

        const nextVerified = verifySseToken(token, secret, baseNowMs + 10_000);
        const serverVerified = syncServerAuth.verifySseToken(token, secret, baseNowMs + 10_000);

        expect(nextVerified).toEqual({
            ok: true,
            userId: 'user_123',
            exp: Math.floor(baseNowMs / 1000) + 300
        });
        expect(serverVerified).toEqual(nextVerified);
    });

    it('rejects expired tokens', () => {
        const { token } = signSseToken('user_123', secret, {
            ttlSeconds: 60,
            nowMs: baseNowMs
        });

        expect(verifySseToken(token, secret, baseNowMs + 60_000)).toEqual({
            ok: false,
            reason: 'token_expired'
        });
        expect(syncServerAuth.verifySseToken(token, secret, baseNowMs + 60_000)).toEqual({
            ok: false,
            reason: 'token_expired'
        });
    });

    it('rejects tampered payloads, wrong secrets, wrong scopes, and malformed tokens', () => {
        const { token } = signSseToken('user_123', secret, { nowMs: baseNowMs });
        const [, sig] = token.split('.');

        // Tampered payload with original signature
        const spoofedPayload = Buffer.from(
            JSON.stringify({
                sub: 'victim_999',
                scope: 'sse',
                iat: Math.floor(baseNowMs / 1000),
                exp: Math.floor(baseNowMs / 1000) + 300
            })
        ).toString('base64url');

        expect(syncServerAuth.verifySseToken(`${spoofedPayload}.${sig}`, secret, baseNowMs)).toEqual(
            { ok: false, reason: 'invalid_signature' }
        );
        expect(syncServerAuth.verifySseToken(token, 'wrong-secret', baseNowMs)).toEqual({
            ok: false,
            reason: 'invalid_signature'
        });
        expect(syncServerAuth.verifySseToken('', secret, baseNowMs)).toEqual({
            ok: false,
            reason: 'missing_token'
        });
        expect(syncServerAuth.verifySseToken('not-a-valid-token', secret, baseNowMs)).toEqual({
            ok: false,
            reason: 'malformed_token'
        });
    });

    it('enforces SSE_TOKEN_SECRET in production and falls back cleanly in dev', () => {
        expect(getSseTokenSecret({ NODE_ENV: 'development' })).toBe(DEV_DEFAULT_SSE_SECRET);
        expect(
            getSseTokenSecret({ NODE_ENV: 'production', SSE_TOKEN_SECRET: 'prod-secret' })
        ).toBe('prod-secret');
        expect(() => getSseTokenSecret({ NODE_ENV: 'production' })).toThrow(
            /SSE_TOKEN_SECRET environment variable is required/
        );
    });

    it('performs timing-safe token comparison', () => {
        expect(timingSafeTokenEqual('abc123', 'abc123')).toBe(true);
        expect(timingSafeTokenEqual('abc123', 'abc124')).toBe(false);
        expect(timingSafeTokenEqual('short', 'much-longer-token')).toBe(false);
    });
});

describe('sync-server CORS allowlist', () => {
    it('allows production domains and CardLedger Vercel previews while rejecting unrelated origins', () => {
        const cors = syncServerAuth.buildCorsConfig({});

        expect(syncServerAuth.isAllowedOrigin('https://cardledger.io', cors)).toBe(true);
        expect(syncServerAuth.isAllowedOrigin('https://www.cardledger.io', cors)).toBe(true);
        expect(
            syncServerAuth.isAllowedOrigin('https://cardledger-git-feat-145-viet456.vercel.app', cors)
        ).toBe(true);
        expect(syncServerAuth.isAllowedOrigin('https://cardledger.vercel.app', cors)).toBe(true);

        // Must reject unrelated Vercel projects, HTTP previews, and lookalike domains
        expect(syncServerAuth.isAllowedOrigin('https://evil.vercel.app', cors)).toBe(false);
        expect(syncServerAuth.isAllowedOrigin('https://evil-cardledger.vercel.app', cors)).toBe(
            false
        );
        expect(syncServerAuth.isAllowedOrigin('http://cardledger-preview.vercel.app', cors)).toBe(
            false
        );
        expect(
            syncServerAuth.isAllowedOrigin('https://cardledger.vercel.app.evil.com', cors)
        ).toBe(false);
        expect(syncServerAuth.isAllowedOrigin('http://localhost:3000', cors)).toBe(false);
    });

    it('supports disabling Vercel previews and configuring local dev origins', () => {
        const devCors = syncServerAuth.buildCorsConfig({
            SYNC_ALLOWED_ORIGINS: 'http://localhost:3000,http://127.0.0.1:3000',
            SYNC_VERCEL_PREVIEW_PREFIX: ''
        });

        expect(syncServerAuth.isAllowedOrigin('http://localhost:3000', devCors)).toBe(true);
        expect(syncServerAuth.isAllowedOrigin('https://cardledger-abc.vercel.app', devCors)).toBe(
            false
        );
    });
});

describe('collectionRouter privacy & auth enforcement', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('rejects unauthenticated calls to getCollection and getSyncToken', async () => {
        const { appRouter } = await import('@/src/server');
        const { prisma } = await import('@/src/lib/prisma');

        const anonCaller = appRouter.createCaller({
            prisma,
            user: null,
            headers: new Headers()
        });

        await expect(anonCaller.collection.getCollection()).rejects.toMatchObject({
            code: 'UNAUTHORIZED'
        });
        await expect(anonCaller.collection.getSyncToken()).rejects.toMatchObject({
            code: 'UNAUTHORIZED'
        });
    });

    it('mints a verifiable SSE token scoped to ctx.user.id for authenticated callers', async () => {
        const { appRouter } = await import('@/src/server');
        const { prisma } = await import('@/src/lib/prisma');

        const authedCaller = appRouter.createCaller({
            prisma,
            user: {
                id: 'user_abc',
                email: 'collector@example.com',
                emailVerified: true,
                name: 'Collector',
                createdAt: new Date(),
                updatedAt: new Date()
            },
            headers: new Headers()
        });

        const { token } = await authedCaller.collection.getSyncToken();
        const verified = syncServerAuth.verifySseToken(token, getSseTokenSecret());

        expect(verified.ok).toBe(true);
        if (verified.ok) {
            expect(verified.userId).toBe('user_abc');
        }
    });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
    DEV_DEFAULT_SSE_SECRET,
    getSseTokenSecret,
    signSseToken,
    timingSafeTokenEqual,
    verifySseToken
} from '../sseToken';

vi.mock('server-only', () => ({}));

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

describe('SSE token signing & verification', () => {
    const secret = 'test-secret-0123456789abcdef0123456789abcdef';
    const baseNowMs = Date.UTC(2026, 11, 26, 12, 0, 0);

    it('signs and verifies a valid SSE token', () => {
        const { token, expiresAt } = signSseToken('user_123', secret, {
            ttlSeconds: 300,
            nowMs: baseNowMs
        });

        expect(expiresAt).toBe(baseNowMs + 300_000);
        expect(verifySseToken(token, secret, baseNowMs + 10_000)).toEqual({
            ok: true,
            userId: 'user_123',
            exp: Math.floor(baseNowMs / 1000) + 300
        });
    });

    it('rejects expired, tampered, wrong-secret, and malformed tokens', () => {
        const { token } = signSseToken('user_123', secret, {
            ttlSeconds: 60,
            nowMs: baseNowMs
        });
        const [, sig] = token.split('.');

        expect(verifySseToken(token, secret, baseNowMs + 60_000)).toEqual({
            ok: false,
            reason: 'token_expired'
        });

        const spoofedPayload = Buffer.from(
            JSON.stringify({
                sub: 'victim_999',
                scope: 'sse',
                iat: Math.floor(baseNowMs / 1000),
                exp: Math.floor(baseNowMs / 1000) + 60
            })
        ).toString('base64url');

        expect(verifySseToken(`${spoofedPayload}.${sig}`, secret, baseNowMs)).toEqual({
            ok: false,
            reason: 'invalid_signature'
        });
        expect(verifySseToken(token, 'wrong-secret', baseNowMs)).toEqual({
            ok: false,
            reason: 'invalid_signature'
        });
        expect(verifySseToken('', secret, baseNowMs)).toEqual({
            ok: false,
            reason: 'missing_token'
        });
        expect(verifySseToken('not-a-valid-token', secret, baseNowMs)).toEqual({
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
        const verified = verifySseToken(token, getSseTokenSecret());

        expect(verified.ok).toBe(true);
        if (verified.ok) {
            expect(verified.userId).toBe('user_abc');
        }
    });
});

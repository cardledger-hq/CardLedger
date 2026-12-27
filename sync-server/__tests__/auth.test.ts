import { describe, it, expect } from 'vitest';
import { signSseToken } from '../../src/lib/sseToken';
import * as syncServerAuth from '../auth.ts';

describe('sync-server/auth.ts token verification & Next.js interop', () => {
    const secret = 'test-secret-0123456789abcdef0123456789abcdef';
    const baseNowMs = Date.UTC(2026, 11, 26, 12, 0, 0);

    it('verifies tokens signed by Next.js signSseToken', () => {
        const { token } = signSseToken('user_123', secret, {
            ttlSeconds: 300,
            nowMs: baseNowMs
        });

        expect(syncServerAuth.verifySseToken(token, secret, baseNowMs + 10_000)).toEqual({
            ok: true,
            userId: 'user_123',
            exp: Math.floor(baseNowMs / 1000) + 300
        });
    });

    it('rejects expired tokens', () => {
        const { token } = signSseToken('user_123', secret, {
            ttlSeconds: 60,
            nowMs: baseNowMs
        });

        expect(syncServerAuth.verifySseToken(token, secret, baseNowMs + 60_000)).toEqual({
            ok: false,
            reason: 'token_expired'
        });
    });

    it('rejects tampered payloads, wrong secrets, and malformed tokens', () => {
        const { token } = signSseToken('user_123', secret, { nowMs: baseNowMs });
        const [, sig] = token.split('.');

        const spoofedPayload = Buffer.from(
            JSON.stringify({
                sub: 'victim_999',
                scope: 'sse',
                iat: Math.floor(baseNowMs / 1000),
                exp: Math.floor(baseNowMs / 1000) + 300
            })
        ).toString('base64url');

        expect(
            syncServerAuth.verifySseToken(`${spoofedPayload}.${sig}`, secret, baseNowMs)
        ).toEqual({ ok: false, reason: 'invalid_signature' });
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
});

describe('sync-server CORS allowlist', () => {
    it('allows production domains and CardLedger Vercel previews while rejecting unrelated origins', () => {
        const cors = syncServerAuth.buildCorsConfig({});

        expect(syncServerAuth.isAllowedOrigin('https://cardledger.io', cors)).toBe(true);
        expect(syncServerAuth.isAllowedOrigin('https://www.cardledger.io', cors)).toBe(true);
        expect(
            syncServerAuth.isAllowedOrigin(
                'https://cardledger-git-feat-145-viet456.vercel.app',
                cors
            )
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

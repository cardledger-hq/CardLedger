import crypto from 'node:crypto';

export const DEFAULT_ALLOWED_ORIGINS = [
    'https://cardledger.io',
    'https://www.cardledger.io'
] as const;
export const DEFAULT_VERCEL_PREVIEW_PREFIX = 'cardledger';
export const SSE_SCOPE = 'sse' as const;

export interface CorsConfig {
    exactOrigins: Set<string>;
    vercelPreviewRegex: RegExp | null;
}

export type VerifySseTokenResult =
    | { ok: true; userId: string; exp: number }
    | { ok: false; reason: string };

interface SseTokenPayload {
    sub?: unknown;
    scope?: unknown;
    iat?: unknown;
    exp?: unknown;
}

export function buildCorsConfig(
    env: Record<string, string | undefined> = process.env
): CorsConfig {
    const rawOrigins = env.SYNC_ALLOWED_ORIGINS;
    const exactOrigins = new Set(
        (rawOrigins === undefined ? [...DEFAULT_ALLOWED_ORIGINS] : rawOrigins.split(','))
            .map((origin) => origin.trim().replace(/\/$/, ''))
            .filter(Boolean)
    );

    const rawPreviewPrefix =
        env.SYNC_VERCEL_PREVIEW_PREFIX === undefined
            ? DEFAULT_VERCEL_PREVIEW_PREFIX
            : env.SYNC_VERCEL_PREVIEW_PREFIX.trim();

    let vercelPreviewRegex: RegExp | null = null;
    if (rawPreviewPrefix && rawPreviewPrefix.toLowerCase() !== 'none') {
        if (!/^[a-z0-9-]+$/i.test(rawPreviewPrefix)) {
            throw new Error(
                `Invalid SYNC_VERCEL_PREVIEW_PREFIX "${rawPreviewPrefix}". Only alphanumeric characters and hyphens are allowed.`
            );
        }
        vercelPreviewRegex = new RegExp(
            `^https://${rawPreviewPrefix}(?:-[a-z0-9-]+)?\\.vercel\\.app$`,
            'i'
        );
    }

    return { exactOrigins, vercelPreviewRegex };
}

export function isAllowedOrigin(
    origin: string | undefined | null,
    corsConfig: CorsConfig
): boolean {
    if (typeof origin !== 'string' || origin.length === 0) return false;
    const normalized = origin.trim().replace(/\/$/, '');
    if (corsConfig.exactOrigins.has(normalized)) return true;
    if (corsConfig.vercelPreviewRegex && corsConfig.vercelPreviewRegex.test(normalized)) {
        return true;
    }
    return false;
}

export function verifySseToken(
    token: string | null | undefined,
    secret: string | undefined,
    nowMs: number = Date.now()
): VerifySseTokenResult {
    if (typeof secret !== 'string' || secret.length === 0) {
        return { ok: false, reason: 'missing_secret' };
    }
    if (typeof token !== 'string' || token.length === 0) {
        return { ok: false, reason: 'missing_token' };
    }

    const parts = token.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
        return { ok: false, reason: 'malformed_token' };
    }

    const [payloadB64, sigB64] = parts;

    let actualSig: Buffer;
    try {
        actualSig = Buffer.from(sigB64, 'base64url');
    } catch {
        return { ok: false, reason: 'invalid_signature_encoding' };
    }

    // Reject non-canonical base64url encodings
    if (actualSig.toString('base64url') !== sigB64) {
        return { ok: false, reason: 'invalid_signature_encoding' };
    }

    const expectedSig = crypto.createHmac('sha256', secret).update(payloadB64).digest();
    if (
        actualSig.length !== expectedSig.length ||
        !crypto.timingSafeEqual(actualSig, expectedSig)
    ) {
        return { ok: false, reason: 'invalid_signature' };
    }

    let payload: SseTokenPayload;
    try {
        payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as SseTokenPayload;
    } catch {
        return { ok: false, reason: 'invalid_payload' };
    }

    if (
        !payload ||
        typeof payload !== 'object' ||
        typeof payload.sub !== 'string' ||
        payload.sub.length === 0 ||
        payload.scope !== SSE_SCOPE ||
        typeof payload.exp !== 'number' ||
        !Number.isInteger(payload.exp) ||
        typeof payload.iat !== 'number' ||
        !Number.isInteger(payload.iat)
    ) {
        return { ok: false, reason: 'invalid_claims' };
    }

    const nowSec = Math.floor(nowMs / 1000);
    if (payload.exp <= nowSec) {
        return { ok: false, reason: 'token_expired' };
    }

    return {
        ok: true,
        userId: payload.sub,
        exp: payload.exp
    };
}

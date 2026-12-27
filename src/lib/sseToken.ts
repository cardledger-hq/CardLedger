import crypto from 'crypto';

export const SSE_SCOPE = 'sse' as const;
export const SSE_TOKEN_TTL_SECONDS = 300; // 5 minutes
export const DEV_DEFAULT_SSE_SECRET = 'dev-local-sse-secret';

export interface SseTokenPayload {
    sub: string;
    scope: typeof SSE_SCOPE;
    iat: number;
    exp: number;
}

export interface SignedSseToken {
    token: string;
    expiresAt: number; // Unix timestamp in milliseconds
}

export type VerifySseTokenResult =
    | { ok: true; userId: string; exp: number }
    | { ok: false; reason: string };

export function getSseTokenSecret(env: NodeJS.ProcessEnv = process.env): string {
    const secret = env.SSE_TOKEN_SECRET?.trim();
    if (secret) return secret;

    if (env.NODE_ENV !== 'production') {
        return DEV_DEFAULT_SSE_SECRET;
    }

    throw new Error('SSE_TOKEN_SECRET environment variable is required in production.');
}

export function signSseToken(
    userId: string,
    secret: string,
    options?: { ttlSeconds?: number; nowMs?: number }
): SignedSseToken {
    if (!userId) {
        throw new Error('Cannot sign SSE token without a userId.');
    }
    if (!secret) {
        throw new Error('Cannot sign SSE token without a secret.');
    }

    const ttlSeconds = options?.ttlSeconds ?? SSE_TOKEN_TTL_SECONDS;
    const nowSec = Math.floor((options?.nowMs ?? Date.now()) / 1000);
    const exp = nowSec + ttlSeconds;

    const payload: SseTokenPayload = {
        sub: userId,
        scope: SSE_SCOPE,
        iat: nowSec,
        exp
    };

    const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sigB64 = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');

    return {
        token: `${payloadB64}.${sigB64}`,
        expiresAt: exp * 1000
    };
}

export function verifySseToken(
    token: string,
    secret: string,
    nowMs: number = Date.now()
): VerifySseTokenResult {
    if (!secret) return { ok: false, reason: 'missing_secret' };
    if (!token) return { ok: false, reason: 'missing_token' };

    const parts = token.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
        return { ok: false, reason: 'malformed_token' };
    }

    const [payloadB64, sigB64] = parts;
    const actualSig = Buffer.from(sigB64, 'base64url');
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

    let payload: Partial<SseTokenPayload>;
    try {
        payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    } catch {
        return { ok: false, reason: 'invalid_payload' };
    }

    if (
        !payload ||
        typeof payload !== 'object' ||
        typeof payload.sub !== 'string' ||
        payload.sub.length === 0 ||
        payload.scope !== SSE_SCOPE ||
        !Number.isInteger(payload.exp) ||
        !Number.isInteger(payload.iat)
    ) {
        return { ok: false, reason: 'invalid_claims' };
    }

    const nowSec = Math.floor(nowMs / 1000);
    if ((payload.exp as number) <= nowSec) {
        return { ok: false, reason: 'token_expired' };
    }

    return {
        ok: true,
        userId: payload.sub,
        exp: payload.exp as number
    };
}

export function timingSafeTokenEqual(provided: string, expected: string): boolean {
    const a = Buffer.from(provided, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

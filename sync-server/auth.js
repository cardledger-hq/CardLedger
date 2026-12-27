const crypto = require('crypto');

const DEFAULT_ALLOWED_ORIGINS = ['https://cardledger.io', 'https://www.cardledger.io'];
const DEFAULT_VERCEL_PREVIEW_PREFIX = 'cardledger';
const SSE_SCOPE = 'sse';

function buildCorsConfig(env = process.env) {
    const rawOrigins = env.SYNC_ALLOWED_ORIGINS;
    const exactOrigins = new Set(
        (rawOrigins === undefined ? DEFAULT_ALLOWED_ORIGINS : rawOrigins.split(','))
            .map((origin) => origin.trim().replace(/\/$/, ''))
            .filter(Boolean)
    );

    const rawPreviewPrefix =
        env.SYNC_VERCEL_PREVIEW_PREFIX === undefined
            ? DEFAULT_VERCEL_PREVIEW_PREFIX
            : env.SYNC_VERCEL_PREVIEW_PREFIX.trim();

    let vercelPreviewRegex = null;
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

function isAllowedOrigin(origin, corsConfig) {
    if (typeof origin !== 'string' || origin.length === 0) return false;
    const normalized = origin.trim().replace(/\/$/, '');
    if (corsConfig.exactOrigins.has(normalized)) return true;
    if (corsConfig.vercelPreviewRegex && corsConfig.vercelPreviewRegex.test(normalized)) {
        return true;
    }
    return false;
}

function verifySseToken(token, secret, nowMs = Date.now()) {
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

    let actualSig;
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

    let payload;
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
    if (payload.exp <= nowSec) {
        return { ok: false, reason: 'token_expired' };
    }

    return {
        ok: true,
        userId: payload.sub,
        exp: payload.exp
    };
}

module.exports = {
    SSE_SCOPE,
    buildCorsConfig,
    isAllowedOrigin,
    verifySseToken
};

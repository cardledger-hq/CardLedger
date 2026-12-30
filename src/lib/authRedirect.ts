export const DEFAULT_AUTH_REDIRECT = '/collection';

const BLOCKED_REDIRECT_PREFIXES = [
    '/sign-in',
    '/sign-up',
    '/forgot-password',
    '/reset-password',
    '/verify-email',
    '/api'
];

/**
 * Validates an auth redirect target so it is strictly a safe same-origin
 * relative path (never protocol-relative `//`, absolute URL, backslash trick,
 * control chars, or an auth/API route). Falls back to `/collection`.
 */
export function sanitizeAuthRedirectPath(
    rawNext: string | null | undefined,
    fallback: string = DEFAULT_AUTH_REDIRECT
): string {
    if (!rawNext) return fallback;
    const trimmed = rawNext.trim();
    if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
        return fallback;
    }
    if (/[\u0000-\u001F\u007F]/.test(trimmed)) {
        return fallback;
    }

    const pathOnly = trimmed.split(/[?#]/)[0]?.toLowerCase() ?? '';
    if (pathOnly === '' || pathOnly === '/') {
        return fallback;
    }
    if (
        BLOCKED_REDIRECT_PREFIXES.some(
            (prefix) => pathOnly === prefix || pathOnly.startsWith(`${prefix}/`)
        )
    ) {
        return fallback;
    }

    return trimmed;
}

/**
 * Builds a `/sign-in` href carrying `?next=...` when `returnPath` is a valid
 * non-root, non-auth page (e.g. `/u/misty/trade-binder`, `/cards/sv3-223`).
 */
export function buildSignInHref(returnPath: string | null | undefined): string {
    const safe = sanitizeAuthRedirectPath(returnPath, '');
    if (!safe) return '/sign-in';
    return `/sign-in?next=${encodeURIComponent(safe)}`;
}

/**
 * Reads the current browser path+search (for client click handlers) and
 * returns `/sign-in?next=...` or `/sign-in`.
 */
export function getCurrentSignInHref(): string {
    if (typeof window === 'undefined') return '/sign-in';
    return buildSignInHref(`${window.location.pathname}${window.location.search}`);
}

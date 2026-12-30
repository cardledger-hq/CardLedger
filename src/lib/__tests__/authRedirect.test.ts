import { describe, it, expect } from 'vitest';
import {
    buildSignInHref,
    DEFAULT_AUTH_REDIRECT,
    sanitizeAuthRedirectPath
} from '../authRedirect';

describe('authRedirect', () => {
    it('allows valid same-origin relative paths with query strings', () => {
        expect(sanitizeAuthRedirectPath('/u/misty/trade-binder')).toBe('/u/misty/trade-binder');
        expect(sanitizeAuthRedirectPath('/cards/sv3-223?tab=market')).toBe(
            '/cards/sv3-223?tab=market'
        );
        expect(sanitizeAuthRedirectPath('/settings')).toBe('/settings');
    });

    it('falls back to /collection for root, empty, auth routes, and unsafe URLs', () => {
        expect(sanitizeAuthRedirectPath(null)).toBe(DEFAULT_AUTH_REDIRECT);
        expect(sanitizeAuthRedirectPath('')).toBe(DEFAULT_AUTH_REDIRECT);
        expect(sanitizeAuthRedirectPath('/')).toBe(DEFAULT_AUTH_REDIRECT);
        expect(sanitizeAuthRedirectPath('/sign-in')).toBe(DEFAULT_AUTH_REDIRECT);
        expect(sanitizeAuthRedirectPath('/sign-in?next=/u/misty')).toBe(DEFAULT_AUTH_REDIRECT);
        expect(sanitizeAuthRedirectPath('/forgot-password')).toBe(DEFAULT_AUTH_REDIRECT);
        expect(sanitizeAuthRedirectPath('/api/auth/callback')).toBe(DEFAULT_AUTH_REDIRECT);
        expect(sanitizeAuthRedirectPath('https://evil.com/phish')).toBe(DEFAULT_AUTH_REDIRECT);
        expect(sanitizeAuthRedirectPath('//evil.com/phish')).toBe(DEFAULT_AUTH_REDIRECT);
        expect(sanitizeAuthRedirectPath('/\\evil.com')).toBe(DEFAULT_AUTH_REDIRECT);
        expect(sanitizeAuthRedirectPath('/u/misty\r\nSet-Cookie: bad=1')).toBe(
            DEFAULT_AUTH_REDIRECT
        );
    });

    it('builds /sign-in?next=... for public/app pages and plain /sign-in for root/auth pages', () => {
        expect(buildSignInHref('/u/viet456/test2')).toBe('/sign-in?next=%2Fu%2Fviet456%2Ftest2');
        expect(buildSignInHref('/')).toBe('/sign-in');
        expect(buildSignInHref('/sign-in')).toBe('/sign-in');
        expect(buildSignInHref('https://evil.com')).toBe('/sign-in');
    });
});

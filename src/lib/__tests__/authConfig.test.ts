import { describe, it, expect } from 'vitest';
import { resolveAuthRuntimeConfig } from '../authConfig';

describe('resolveAuthRuntimeConfig', () => {
    it('keeps direct local OAuth without proxy in local development', () => {
        const cfg = resolveAuthRuntimeConfig({
            BETTER_AUTH_URL: 'http://localhost:3000'
        });

        expect(cfg.baseURL).toBe('http://localhost:3000');
        expect(cfg.productionURL).toBe('http://localhost:3000');
        expect(cfg.enableOAuthProxy).toBe(false);
        expect(cfg.trustedOrigins).toEqual([
            'https://cardledger.io',
            'https://www.cardledger.io',
            'http://localhost:3000'
        ]);
    });

    it('enables oAuthProxy on Vercel production while keeping strict static trustedOrigins', () => {
        const cfg = resolveAuthRuntimeConfig({
            BETTER_AUTH_URL: 'https://www.cardledger.io',
            VERCEL: '1',
            VERCEL_ENV: 'production',
            VERCEL_URL: 'cardledger-prod-deploy.vercel.app',
            VERCEL_BRANCH_URL: 'cardledger-git-main.vercel.app'
        });

        expect(cfg.baseURL).toBe('https://www.cardledger.io');
        expect(cfg.productionURL).toBe('https://www.cardledger.io');
        expect(cfg.enableOAuthProxy).toBe(true);
        expect(cfg.trustedOrigins).not.toContain('https://cardledger-prod-deploy.vercel.app');
        expect(cfg.trustedOrigins).not.toContain('https://cardledger-git-main.vercel.app');
    });

    it('trusts only the exact Vercel preview branch & deployment origins and sets preview baseURL', () => {
        const cfg = resolveAuthRuntimeConfig({
            BETTER_AUTH_URL: 'https://www.cardledger.io',
            VERCEL: '1',
            VERCEL_ENV: 'preview',
            VERCEL_URL: 'cardledger-abc123.vercel.app',
            VERCEL_BRANCH_URL: 'cardledger-git-feat-151.vercel.app'
        });

        expect(cfg.baseURL).toBe('https://cardledger-git-feat-151.vercel.app');
        expect(cfg.productionURL).toBe('https://www.cardledger.io');
        expect(cfg.enableOAuthProxy).toBe(true);
        expect(cfg.trustedOrigins).toContain('https://cardledger-git-feat-151.vercel.app');
        expect(cfg.trustedOrigins).toContain('https://cardledger-abc123.vercel.app');
    });

    it('falls back to VERCEL_URL on preview when VERCEL_BRANCH_URL is absent', () => {
        const cfg = resolveAuthRuntimeConfig({
            BETTER_AUTH_URL: 'https://www.cardledger.io',
            VERCEL: '1',
            VERCEL_ENV: 'preview',
            VERCEL_URL: 'cardledger-only-deploy.vercel.app'
        });

        expect(cfg.baseURL).toBe('https://cardledger-only-deploy.vercel.app');
        expect(cfg.trustedOrigins).toContain('https://cardledger-only-deploy.vercel.app');
    });
});

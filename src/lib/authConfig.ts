export interface AuthRuntimeEnv {
    BETTER_AUTH_URL?: string;
    VERCEL?: string;
    VERCEL_ENV?: string;
    VERCEL_URL?: string;
    VERCEL_BRANCH_URL?: string;
    [key: string]: string | undefined;
}

export interface ResolvedAuthRuntimeConfig {
    baseURL: string | undefined;
    productionURL: string;
    trustedOrigins: string[];
    enableOAuthProxy: boolean;
}

const DEFAULT_PRODUCTION_URL = 'https://www.cardledger.io';
const STATIC_TRUSTED_ORIGINS = [
    'https://cardledger.io',
    'https://www.cardledger.io',
    'http://localhost:3000'
] as const;

function normalizeOrigin(raw: string | undefined): string | null {
    if (!raw) return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
        return new URL(withProtocol).origin;
    } catch {
        return null;
    }
}

/**
 * Resolves Better Auth `baseURL`, `trustedOrigins`, and `oAuthProxy` enablement
 * across local dev, Vercel Production, and Vercel Preview deployments without
 * ever trusting arbitrary wildcard `*.vercel.app` origins.
 */
export function resolveAuthRuntimeConfig(env: AuthRuntimeEnv): ResolvedAuthRuntimeConfig {
    const productionURL = normalizeOrigin(env.BETTER_AUTH_URL) ?? DEFAULT_PRODUCTION_URL;
    const isVercel = env.VERCEL === '1';
    const isPreview = env.VERCEL_ENV === 'preview';

    const trustedOrigins = new Set<string>(STATIC_TRUSTED_ORIGINS);
    trustedOrigins.add(productionURL);

    let baseURL: string | undefined = env.BETTER_AUTH_URL;

    if (isPreview) {
        const branchOrigin = normalizeOrigin(env.VERCEL_BRANCH_URL);
        const deployOrigin = normalizeOrigin(env.VERCEL_URL);
        if (branchOrigin) trustedOrigins.add(branchOrigin);
        if (deployOrigin) trustedOrigins.add(deployOrigin);
        baseURL = branchOrigin ?? deployOrigin ?? baseURL;
    }

    return {
        baseURL,
        productionURL,
        trustedOrigins: Array.from(trustedOrigins),
        enableOAuthProxy: isVercel
    };
}

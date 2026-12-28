import { ProfileSectionVisibility } from '@/prisma/generated/enums';
import type { BinderCoverCrop } from './binder';

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;
export const USERNAME_REGEX = /^[a-zA-Z0-9_-]{3,20}$/;

export const USERNAME_CHANGE_COOLDOWN_DAYS = 30;
export const USERNAME_CHANGE_COOLDOWN_MS = USERNAME_CHANGE_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

export const MAX_BIO_LENGTH = 200;
export const MAX_SHOWCASE_SLOTS = 4;

export const RESERVED_USERNAMES = new Set<string>([
    'admin',
    'api',
    'dashboard',
    'cards',
    'sets',
    'settings',
    'sign-in',
    'sign-up',
    'signin',
    'signup',
    'login',
    'logout',
    'forgot-password',
    'reset-password',
    'about',
    'u',
    'b',
    'user',
    'users',
    'profile',
    'profiles',
    'collection',
    'binders',
    'binder',
    'wishlist',
    'portfolio',
    'pokedex',
    'trade',
    'trades',
    'decks',
    'deck',
    'packs',
    'pack',
    'search',
    'explore',
    'discover',
    'feed',
    'following',
    'followers',
    'notifications',
    'pricing',
    'billing',
    'support',
    'help',
    'docs',
    'blog',
    'terms',
    'privacy',
    'legal',
    'status',
    'health',
    'serwist',
    'sitemap',
    'robots',
    'cardledger',
    'official',
    'staff',
    'team',
    'mod',
    'moderator',
    'system',
    'root',
    'guest',
    'anonymous',
    'null',
    'undefined',
    'me',
    'new',
    'edit',
    'delete',
    'create'
]);

export type UsernameValidationResult =
    | { ok: true; normalized: string; display: string }
    | { ok: false; error: string };

export function validateUsername(raw: string): UsernameValidationResult {
    const trimmed = raw.trim();
    if (trimmed.length < USERNAME_MIN_LENGTH || trimmed.length > USERNAME_MAX_LENGTH) {
        return {
            ok: false,
            error: `Username must be ${USERNAME_MIN_LENGTH}–${USERNAME_MAX_LENGTH} characters.`
        };
    }
    if (!USERNAME_REGEX.test(trimmed)) {
        return {
            ok: false,
            error: 'Use only letters, numbers, underscores (_), and hyphens (-).'
        };
    }
    const normalized = trimmed.toLowerCase();
    if (RESERVED_USERNAMES.has(normalized)) {
        return {
            ok: false,
            error: 'That username is reserved.'
        };
    }
    return {
        ok: true,
        normalized,
        display: trimmed
    };
}

export function isAllowedUsername(raw: string): boolean {
    return validateUsername(raw).ok;
}

export interface UsernameCooldownStatus {
    canChange: boolean;
    nextAvailableAt: Date | null;
    daysRemaining: number;
}

export function getUsernameCooldownStatus(
    currentUsername: string | null | undefined,
    usernameUpdatedAt: Date | string | null | undefined,
    now: Date = new Date()
): UsernameCooldownStatus {
    if (!currentUsername || !usernameUpdatedAt) {
        return { canChange: true, nextAvailableAt: null, daysRemaining: 0 };
    }
    const lastChanged =
        usernameUpdatedAt instanceof Date ? usernameUpdatedAt : new Date(usernameUpdatedAt);
    if (Number.isNaN(lastChanged.getTime())) {
        return { canChange: true, nextAvailableAt: null, daysRemaining: 0 };
    }

    const elapsedMs = now.getTime() - lastChanged.getTime();
    if (elapsedMs >= USERNAME_CHANGE_COOLDOWN_MS) {
        return { canChange: true, nextAvailableAt: null, daysRemaining: 0 };
    }

    const remainingMs = USERNAME_CHANGE_COOLDOWN_MS - elapsedMs;
    const nextAvailableAt = new Date(lastChanged.getTime() + USERNAME_CHANGE_COOLDOWN_MS);
    const daysRemaining = Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
    return {
        canChange: false,
        nextAvailableAt,
        daysRemaining
    };
}

export type CardArtCrop = BinderCoverCrop;

export const DEFAULT_CARD_ART_CROP: CardArtCrop = {
    x: 50,
    y: 50,
    zoom: 1,
    rotate: 0
};

export function normalizeCardArtCrop(raw: unknown): CardArtCrop | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const obj = raw as Record<string, unknown>;
    if (
        typeof obj.x !== 'number' ||
        typeof obj.y !== 'number' ||
        typeof obj.zoom !== 'number' ||
        !Number.isFinite(obj.x) ||
        !Number.isFinite(obj.y) ||
        !Number.isFinite(obj.zoom)
    ) {
        return null;
    }

    const x = Math.min(100, Math.max(0, obj.x));
    const y = Math.min(100, Math.max(0, obj.y));
    const zoom = Math.min(4, Math.max(1, obj.zoom));
    const rotate =
        typeof obj.rotate === 'number' && Number.isFinite(obj.rotate)
            ? Math.min(180, Math.max(-180, obj.rotate))
            : 0;

    return rotate !== 0 ? { x, y, zoom, rotate } : { x, y, zoom };
}

export const SOCIAL_PLATFORM_KEYS = ['reddit', 'discord', 'instagram', 'x'] as const;
export type SocialPlatformKey = (typeof SOCIAL_PLATFORM_KEYS)[number];

export interface SocialHandles {
    reddit?: string | null;
    discord?: string | null;
    instagram?: string | null;
    x?: string | null;
}

export interface SocialPlatformMeta {
    key: SocialPlatformKey;
    label: string;
    prefix: string;
    placeholder: string;
    regex: RegExp;
    errorMessage: string;
    buildUrl: ((handle: string) => string) | null;
}

export const SOCIAL_PLATFORMS: readonly SocialPlatformMeta[] = [
    {
        key: 'reddit',
        label: 'Reddit',
        prefix: 'u/',
        placeholder: 'username',
        regex: /^[a-zA-Z0-9_-]{3,20}$/,
        errorMessage: 'Reddit username must be 3–20 letters, numbers, underscores, or hyphens.',
        buildUrl: (handle) => `https://www.reddit.com/user/${encodeURIComponent(handle)}`
    },
    {
        key: 'discord',
        label: 'Discord',
        prefix: '@',
        placeholder: 'handle',
        regex: /^[a-zA-Z0-9._]{2,32}(?:#\d{4})?$/,
        errorMessage: 'Discord handle must be 2–32 letters, numbers, dots, or underscores.',
        buildUrl: null
    },
    {
        key: 'instagram',
        label: 'Instagram',
        prefix: '@',
        placeholder: 'handle',
        regex: /^[a-zA-Z0-9._]{1,30}$/,
        errorMessage: 'Instagram handle must be 1–30 letters, numbers, dots, or underscores.',
        buildUrl: (handle) => `https://www.instagram.com/${encodeURIComponent(handle)}`
    },
    {
        key: 'x',
        label: 'X',
        prefix: '@',
        placeholder: 'handle',
        regex: /^[a-zA-Z0-9_]{1,15}$/,
        errorMessage: 'X handle must be 1–15 letters, numbers, or underscores.',
        buildUrl: (handle) => `https://x.com/${encodeURIComponent(handle)}`
    }
] as const;

export const SOCIAL_PLATFORM_MAP: Record<SocialPlatformKey, SocialPlatformMeta> = {
    reddit: SOCIAL_PLATFORMS[0],
    discord: SOCIAL_PLATFORMS[1],
    instagram: SOCIAL_PLATFORMS[2],
    x: SOCIAL_PLATFORMS[3]
};

function stripSocialHandleInput(platform: SocialPlatformKey, raw: string): string {
    let value = raw.trim();
    if (!value) return '';

    // Reject script/data URIs outright instead of stripping prefixes
    if (/^(javascript|data|vbscript):/i.test(value)) {
        return value;
    }

    if (/^https?:\/\//i.test(value)) {
        try {
            const url = new URL(value);
            const host = url.hostname.replace(/^www\./i, '').toLowerCase();
            const segments = url.pathname.split('/').filter(Boolean);

            if (platform === 'reddit' && host === 'reddit.com') {
                if ((segments[0] === 'u' || segments[0] === 'user') && segments[1]) {
                    value = segments[1];
                }
            } else if (platform === 'instagram' && host === 'instagram.com' && segments[0]) {
                value = segments[0];
            } else if (platform === 'x' && (host === 'x.com' || host === 'twitter.com') && segments[0]) {
                value = segments[0];
            }
        } catch {
            // Leave invalid URL string so regex rejects it
        }
    }

    if (platform === 'reddit') {
        value = value.replace(/^\/?(?:u|user)\//i, '').replace(/^@+/, '');
    } else {
        value = value.replace(/^@+/, '');
    }

    return value.trim();
}

export type SocialHandlesValidationResult =
    | { ok: true; value: SocialHandles | null }
    | { ok: false; error: string };

export function normalizeAndValidateSocialHandles(raw: unknown): SocialHandlesValidationResult {
    if (raw === null || raw === undefined) {
        return { ok: true, value: null };
    }
    if (typeof raw !== 'object' || Array.isArray(raw)) {
        return { ok: false, error: 'Invalid social handles payload.' };
    }

    const input = raw as Record<string, unknown>;
    const normalized: SocialHandles = {};
    let hasAny = false;

    for (const meta of SOCIAL_PLATFORMS) {
        const rawVal = input[meta.key];
        if (rawVal === null || rawVal === undefined) continue;
        if (typeof rawVal !== 'string') {
            return { ok: false, error: meta.errorMessage };
        }
        const cleaned = stripSocialHandleInput(meta.key, rawVal);
        if (!cleaned) continue;

        if (!meta.regex.test(cleaned)) {
            return { ok: false, error: meta.errorMessage };
        }
        normalized[meta.key] = cleaned;
        hasAny = true;
    }

    return { ok: true, value: hasAny ? normalized : null };
}

export function parseStoredSocialHandles(raw: unknown): SocialHandles {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return {};
    }
    const obj = raw as Record<string, unknown>;
    const result: SocialHandles = {};

    for (const meta of SOCIAL_PLATFORMS) {
        const val = obj[meta.key];
        if (typeof val === 'string') {
            const trimmed = val.trim();
            if (trimmed && meta.regex.test(trimmed)) {
                result[meta.key] = trimmed;
            }
        }
    }
    return result;
}

export const PROFILE_SECTION_VISIBILITIES: readonly ProfileSectionVisibility[] = [
    ProfileSectionVisibility.INHERIT_PROFILE,
    ProfileSectionVisibility.PUBLIC,
    ProfileSectionVisibility.PRIVATE
] as const;

export const PROFILE_SECTION_VISIBILITY_OPTIONS: readonly {
    value: ProfileSectionVisibility;
    label: string;
    description: string;
}[] = [
    {
        value: ProfileSectionVisibility.INHERIT_PROFILE,
        label: 'Match profile',
        description: 'Follows your default profile privacy.'
    },
    {
        value: ProfileSectionVisibility.PUBLIC,
        label: 'Public',
        description: 'Visible while your profile is public.'
    },
    {
        value: ProfileSectionVisibility.PRIVATE,
        label: 'Private',
        description: 'Only visible to you.'
    }
] as const;

export function canViewProfile(input: { isProfilePublic: boolean; isOwner: boolean }): boolean {
    return input.isOwner || input.isProfilePublic;
}

export function canViewProfileSection(input: {
    isProfilePublic: boolean;
    sectionVisibility: ProfileSectionVisibility;
    isOwner: boolean;
}): boolean {
    if (input.isOwner) return true;
    if (!input.isProfilePublic) return false;
    return input.sectionVisibility !== ProfileSectionVisibility.PRIVATE;
}

export function isSectionPubliclyVisible(input: {
    isProfilePublic: boolean;
    sectionVisibility: ProfileSectionVisibility;
}): boolean {
    if (!input.isProfilePublic) return false;
    return input.sectionVisibility !== ProfileSectionVisibility.PRIVATE;
}

export function normalizeBio(raw: string | null | undefined): {
    ok: true;
    value: string | null;
} | {
    ok: false;
    error: string;
} {
    if (raw === null || raw === undefined) return { ok: true, value: null };
    const trimmed = raw.trim();
    if (!trimmed) return { ok: true, value: null };
    if (trimmed.length > MAX_BIO_LENGTH) {
        return {
            ok: false,
            error: `Bio must be ${MAX_BIO_LENGTH} characters or fewer.`
        };
    }
    return { ok: true, value: trimmed };
}

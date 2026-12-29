import { createHash } from 'node:crypto';
import type { CardArtCrop } from '@/src/shared-types/profile';

/**
 * Bump this version string whenever the 1200x630 OG layout changes so all
 * existing R2-cached OG images automatically roll to fresh versioned keys.
 */
export const OG_TEMPLATE_VERSION = 'v6';

export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;
export const OG_IMAGE_CONTENT_TYPE = 'image/jpeg';

export type OgKind = 'binder' | 'profile' | 'wishlist';

export function getR2PublicBaseUrl(): string {
    return (process.env.NEXT_PUBLIC_R2_PUBLIC_URL || 'https://assets.cardledger.io').replace(
        /\/$/,
        ''
    );
}

export function buildR2AssetUrl(key: string): string {
    return `${getR2PublicBaseUrl()}/${key.replace(/^\/+/, '')}`;
}

function stableHash(payload: unknown): string {
    return createHash('sha256')
        .update(`${OG_TEMPLATE_VERSION}:${JSON.stringify(payload)}`)
        .digest('hex')
        .slice(0, 12);
}

function normalizeCropForHash(crop: CardArtCrop | null | undefined) {
    if (!crop) return null;
    return {
        x: Math.round(crop.x * 10) / 10,
        y: Math.round(crop.y * 10) / 10,
        zoom: Math.round(crop.zoom * 100) / 100,
        rotate: Math.round((crop.rotate ?? 0) * 10) / 10
    };
}

export interface BinderOgHashInput {
    binderId: string;
    name: string;
    displayUsername: string;
    avatarImageKey: string | null;
    oauthImage: string | null;
    avatarCrop: CardArtCrop | null;
    color: string | null;
    cols: number;
    rows: number;
    ownedCount: number;
    chaseCount: number;
    completionPercent: number | null;
    coverCardId?: string | null;
    coverImageKey: string | null;
    coverCrop: CardArtCrop | null;
    previewCards: ReadonlyArray<{ imageKey: string | null; isChase: boolean }>;
}

export interface ProfileOgHashInput {
    userId: string;
    displayUsername: string;
    name: string | null;
    bio: string | null;
    avatarImageKey: string | null;
    oauthImage: string | null;
    avatarCrop: CardArtCrop | null;
    publicBinderCount: number;
    tradeItemCount: number | null;
    wishlistItemCount: number | null;
    previewCards: ReadonlyArray<{ imageKey: string | null; isChase?: boolean }>;
}

export interface WishlistOgHashInput {
    userId: string;
    displayUsername: string;
    name: string | null;
    avatarImageKey: string | null;
    oauthImage: string | null;
    avatarCrop: CardArtCrop | null;
    totalCount: number;
    wtbCount: number;
    wttCount: number;
    previewCardImageKeys: ReadonlyArray<string | null>;
}

export function computeBinderOgKey(input: BinderOgHashInput): { hash: string; key: string } {
    const hasCustomCover = Boolean(input.coverImageKey || input.coverCardId);
    const hash = stableHash({
        k: 'binder',
        id: input.binderId,
        n: input.name,
        u: input.displayUsername,
        a: input.avatarImageKey ?? input.oauthImage ?? null,
        ac: input.avatarImageKey ? normalizeCropForHash(input.avatarCrop) : null,
        c: input.color ?? 'slate',
        g: `${input.cols}x${input.rows}`,
        oc: input.ownedCount,
        cc: input.chaseCount,
        cp: input.completionPercent,
        cv: input.coverImageKey ?? (input.coverCardId ? `missing:${input.coverCardId}` : null),
        cvc: hasCustomCover ? normalizeCropForHash(input.coverCrop) : null,
        p: input.previewCards.slice(0, 4).map((p) => [p.imageKey, p.isChase ? 1 : 0])
    });
    return { hash, key: `og/binders/${input.binderId}-${hash}.jpg` };
}

export function computeProfileOgKey(input: ProfileOgHashInput): { hash: string; key: string } {
    const hash = stableHash({
        k: 'profile',
        id: input.userId,
        u: input.displayUsername,
        n: input.name,
        b: input.bio,
        a: input.avatarImageKey ?? input.oauthImage ?? null,
        ac: input.avatarImageKey ? normalizeCropForHash(input.avatarCrop) : null,
        bc: input.publicBinderCount,
        tc: input.tradeItemCount,
        wc: input.wishlistItemCount,
        p: input.previewCards.slice(0, 4).map((p) => [p.imageKey, p.isChase ? 1 : 0])
    });
    return { hash, key: `og/profiles/${input.userId}-${hash}.jpg` };
}

export function computeWishlistOgKey(input: WishlistOgHashInput): { hash: string; key: string } {
    const hash = stableHash({
        k: 'wishlist',
        id: input.userId,
        u: input.displayUsername,
        n: input.name,
        a: input.avatarImageKey ?? input.oauthImage ?? null,
        ac: input.avatarImageKey ? normalizeCropForHash(input.avatarCrop) : null,
        t: input.totalCount,
        b: input.wtbCount,
        w: input.wttCount,
        p: input.previewCardImageKeys.slice(0, 4)
    });
    return { hash, key: `og/wishlists/${input.userId}-${hash}.jpg` };
}

/**
 * Resolves the OG image URL for `generateMetadata`:
 * - Returns the direct static Cloudflare R2 URL (0ms Vercel compute) when the
 *   stored DB key matches the current visual hash.
 * - Otherwise points to the versioned lazy write-through route
 *   `/api/og/<kind>/<id>?v=<hash>` so the very first social unfurl generates,
 *   caches to R2, and saves the key for all subsequent hits.
 */
export function resolveOgImageUrl(params: {
    kind: OgKind;
    id: string;
    storedKey: string | null | undefined;
    expectedKey: string;
    expectedHash: string;
}): { url: string; isCachedInR2: boolean } {
    if (params.storedKey && params.storedKey === params.expectedKey) {
        return {
            url: buildR2AssetUrl(params.storedKey),
            isCachedInR2: true
        };
    }
    const relativePath = `/api/og/${params.kind}/${encodeURIComponent(params.id)}?v=${params.expectedHash}`;

    // On Vercel Preview deployments, resolve against the preview deployment host
    // instead of production `metadataBase` so preview unfurls hit the preview route.
    if (process.env.VERCEL_ENV === 'preview') {
        const previewHost = (process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL || '').trim();
        if (previewHost) {
            const origin = /^https?:\/\//i.test(previewHost)
                ? previewHost.replace(/\/$/, '')
                : `https://${previewHost.replace(/\/$/, '')}`;
            return {
                url: `${origin}${relativePath}`,
                isCachedInR2: false
            };
        }
    }

    return {
        url: relativePath,
        isCachedInR2: false
    };
}

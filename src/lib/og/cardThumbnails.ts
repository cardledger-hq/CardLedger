import 'server-only';

import { readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import type { CardArtCrop } from '@/src/shared-types/profile';
import type { PublicProfileAvatar } from '@/src/services/profileService';
import { getR2PublicBaseUrl } from './ogHash';

const THUMBNAIL_TIMEOUT_MS = 3500;

let cachedPlaceholderBuffer: Buffer | null | undefined;

function getCardPlaceholderBuffer(): Buffer | null {
    if (cachedPlaceholderBuffer !== undefined) return cachedPlaceholderBuffer;
    try {
        cachedPlaceholderBuffer = readFileSync(
            path.join(process.cwd(), 'public/images', 'card-placeholder.avif')
        );
    } catch {
        cachedPlaceholderBuffer = null;
    }
    return cachedPlaceholderBuffer;
}

const ALLOWED_OAUTH_IMAGE_HOSTS = new Set([
    'lh3.googleusercontent.com',
    'cdn.discordapp.com',
    'avatars.githubusercontent.com'
]);

/**
 * Mirrors `src/lib/loader.ts` on the server to construct the optimized AVIF
 * URL stored on Cloudflare R2 (`optimized/<path>/<size>.avif`).
 */
export function buildOptimizedR2CardUrl(imageKey: string, size: 64 | 384 | 512 | 640 = 384): string {
    let cleanPath = imageKey;
    if (imageKey.startsWith('http')) {
        try {
            cleanPath = new URL(imageKey).pathname;
        } catch {
            cleanPath = imageKey;
        }
    }
    cleanPath = cleanPath.replace(/^\/+/, '');
    const pathWithoutExt = cleanPath.replace(/\.(png|jpg|jpeg|webp|avif|gif)$/i, '');
    return `${getR2PublicBaseUrl()}/optimized/${pathWithoutExt}/${size}.avif`;
}

function isSafeAvatarFetchUrl(rawUrl: string): boolean {
    try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol !== 'https:') return false;
        const r2Host = new URL(getR2PublicBaseUrl()).hostname;
        return parsed.hostname === r2Host || ALLOWED_OAUTH_IMAGE_HOSTS.has(parsed.hostname);
    } catch {
        return false;
    }
}

async function fetchImageBuffer(url: string): Promise<Buffer | null> {
    try {
        const res = await fetch(url, {
            signal: AbortSignal.timeout(THUMBNAIL_TIMEOUT_MS),
            cache: 'force-cache'
        });
        if (!res.ok) return null;
        const arrayBuffer = await res.arrayBuffer();
        return arrayBuffer.byteLength > 0 ? Buffer.from(arrayBuffer) : null;
    } catch {
        return null;
    }
}

/**
 * Decodes an AVIF/WebP/PNG/JPEG buffer using `sharp`, applies optional
 * pan/zoom/rotate crop matching `CroppedCardArt`, and outputs a PNG data URI
 * safe for `next/og` (`ImageResponse`) rendering.
 */
async function decodeAndFormatImage(
    buffer: Buffer,
    options: {
        width: number;
        height: number;
        crop?: CardArtCrop | null;
        grayscale?: boolean;
    }
): Promise<string | null> {
    try {
        const { width: targetW, height: targetH, crop, grayscale = false } = options;
        let workingBuffer = buffer;

        if (crop && crop.rotate && crop.rotate !== 0) {
            workingBuffer = await sharp(workingBuffer)
                .rotate(crop.rotate, { background: '#18181b' })
                .toBuffer();
        }

        const meta = await sharp(workingBuffer).metadata();
        const origW = meta.width ?? 0;
        const origH = meta.height ?? 0;

        let pipeline = sharp(workingBuffer);

        if (crop && origW > 0 && origH > 0) {
            const zoom = Math.min(4, Math.max(1, crop.zoom || 1));
            const xPct = Math.min(100, Math.max(0, crop.x ?? 50));
            const yPct = Math.min(100, Math.max(0, crop.y ?? 50));

            const targetRatio = targetW / targetH;
            const origRatio = origW / origH;

            let baseW: number;
            let baseH: number;
            if (origRatio > targetRatio) {
                baseH = origH;
                baseW = Math.round(origH * targetRatio);
            } else {
                baseW = origW;
                baseH = Math.round(origW / targetRatio);
            }

            const cropW = Math.max(1, Math.min(origW, Math.round(baseW / zoom)));
            const cropH = Math.max(1, Math.min(origH, Math.round(baseH / zoom)));
            const left = Math.max(0, Math.min(origW - cropW, Math.round(((origW - cropW) * xPct) / 100)));
            const top = Math.max(0, Math.min(origH - cropH, Math.round(((origH - cropH) * yPct) / 100)));

            pipeline = pipeline.extract({ left, top, width: cropW, height: cropH });
        }

        pipeline = pipeline.resize(targetW, targetH, {
            fit: 'cover',
            position: 'center'
        });

        if (grayscale) {
            pipeline = pipeline.grayscale().modulate({ brightness: 0.78 });
        }

        const png = await pipeline.png({ compressionLevel: 6 }).toBuffer();
        return `data:image/png;base64,${png.toString('base64')}`;
    } catch {
        return null;
    }
}

export async function fetchCardThumbnailDataUri(
    imageKey: string | null | undefined,
    options: {
        width: number;
        height: number;
        size?: 64 | 384 | 512 | 640;
        crop?: CardArtCrop | null;
        grayscale?: boolean;
        /** Falls back to local Pokémon card back when imageKey is null or R2 returns 404. Defaults to true. */
        fallbackToPlaceholder?: boolean;
    }
): Promise<string | null> {
    const cleanKey = typeof imageKey === 'string' && imageKey.trim().length > 0 ? imageKey : null;
    let buffer: Buffer | null = null;
    if (cleanKey) {
        const url = buildOptimizedR2CardUrl(cleanKey, options.size ?? 384);
        buffer = await fetchImageBuffer(url);
    }
    if (!buffer && options.fallbackToPlaceholder !== false) {
        buffer = getCardPlaceholderBuffer();
    }
    if (!buffer) return null;
    return decodeAndFormatImage(buffer, options);
}

export async function fetchAvatarDataUri(
    avatar: PublicProfileAvatar,
    size = 96
): Promise<string | null> {
    if (avatar.avatarImageKey) {
        const cardAvatar = await fetchCardThumbnailDataUri(avatar.avatarImageKey, {
            width: size,
            height: size,
            size: 384,
            crop: avatar.avatarCrop,
            fallbackToPlaceholder: false
        });
        if (cardAvatar) return cardAvatar;
    }

    if (avatar.oauthImage && isSafeAvatarFetchUrl(avatar.oauthImage)) {
        const buffer = await fetchImageBuffer(avatar.oauthImage);
        if (!buffer) return null;
        return decodeAndFormatImage(buffer, { width: size, height: size });
    }

    return null;
}

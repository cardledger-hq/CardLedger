import 'server-only';

import { DeleteObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import {
    BinderVisibility,
    ProfileSectionVisibility,
    TradeStatus,
    WishlistIntent
} from '@/prisma/generated/enums';
import { prisma } from '@/src/lib/prisma';
import { r2 } from '@/src/lib/r2';
import { normalizeCardArtCrop } from '@/src/shared-types/profile';
import { revalidateUserProfileCache } from '@/src/services/profileService';
import { revalidatePublicBinderCache } from '@/src/services/publicBinderService';
import {
    buildR2AssetUrl,
    computeBinderOgKey,
    computeProfileOgKey,
    computeWishlistOgKey,
    OG_IMAGE_CONTENT_TYPE
} from '@/src/lib/og/ogHash';
import {
    fetchAvatarDataUri,
    fetchCardThumbnailDataUri
} from '@/src/lib/og/cardThumbnails';
import {
    renderBinderOgJpeg,
    renderProfileOgJpeg,
    renderWishlistOgJpeg
} from '@/src/lib/og/templates';

export type OgResolveResult =
    | { status: 'not_found' }
    | { status: 'redirect'; url: string }
    | { status: 'image'; buffer: Buffer; contentType: string; cacheControl: string };

export function isR2WriteConfigured(): boolean {
    return Boolean(
        process.env.CLOUDFLARE_ACCOUNT_ID &&
            process.env.R2_ACCESS_KEY_ID &&
            process.env.R2_SECRET_ACCESS_KEY &&
            process.env.R2_BUCKET_NAME
    );
}

async function uploadOgJpegToR2(key: string, buffer: Buffer): Promise<boolean> {
    if (!isR2WriteConfigured()) return false;
    try {
        await r2.send(
            new PutObjectCommand({
                Bucket: process.env.R2_BUCKET_NAME!,
                Key: key,
                Body: buffer,
                ContentType: OG_IMAGE_CONTENT_TYPE,
                CacheControl: 'public, max-age=31536000, immutable'
            })
        );
        return true;
    } catch (error) {
        console.error(`[OG] Failed to upload ${key} to R2:`, error);
        return false;
    }
}

export async function deleteOgObjectsFromR2(
    keys: ReadonlyArray<string | null | undefined>
): Promise<void> {
    if (!isR2WriteConfigured()) return;
    const uniqueKeys = Array.from(
        new Set(keys.filter((k): k is string => typeof k === 'string' && k.startsWith('og/')))
    );
    if (uniqueKeys.length === 0) return;

    await Promise.allSettled(
        uniqueKeys.map((Key) =>
            r2.send(
                new DeleteObjectCommand({
                    Bucket: process.env.R2_BUCKET_NAME!,
                    Key
                })
            )
        )
    );
}

async function readStoredBinderOgKeySafe(binderId: string): Promise<string | null> {
    try {
        const row = await prisma.binder.findUnique({
            where: { id: binderId },
            select: { ogImageKey: true }
        });
        return row?.ogImageKey ?? null;
    } catch {
        return null;
    }
}

async function readStoredUserOgKeysSafe(userId: string): Promise<{
    ogProfileImageKey: string | null;
    ogWishlistImageKey: string | null;
}> {
    try {
        const row = await prisma.user.findUnique({
            where: { id: userId },
            select: { ogProfileImageKey: true, ogWishlistImageKey: true }
        });
        return {
            ogProfileImageKey: row?.ogProfileImageKey ?? null,
            ogWishlistImageKey: row?.ogWishlistImageKey ?? null
        };
    } catch {
        return { ogProfileImageKey: null, ogWishlistImageKey: null };
    }
}

/**
 * Purges a binder's R2-cached OG image and clears its DB key.
 * Called immediately when a binder transitions to PRIVATE or is deleted.
 */
export async function purgeBinderOgImage(
    binderId: string,
    knownKey?: string | null
): Promise<void> {
    let keyToDelete = knownKey;
    if (keyToDelete === undefined) {
        keyToDelete = await readStoredBinderOgKeySafe(binderId);
    }

    if (keyToDelete) {
        await prisma.binder
            .updateMany({
                where: { id: binderId },
                data: { ogImageKey: null, ogImageUpdatedAt: null }
            })
            .catch(() => {});
        await deleteOgObjectsFromR2([keyToDelete]);
    }
}

/**
 * Purges R2-cached OG images for a user's profile, wishlist, and/or binders
 * when privacy tightens or an account is deleted.
 */
export async function purgeUserOgImages(
    userId: string,
    options: { profile?: boolean; wishlist?: boolean; binders?: boolean }
): Promise<void> {
    const keysToDelete: string[] = [];

    if (options.profile || options.wishlist) {
        const user = await readStoredUserOgKeysSafe(userId);

        const userUpdate: {
            ogProfileImageKey?: null;
            ogProfileImageUpdatedAt?: null;
            ogWishlistImageKey?: null;
            ogWishlistImageUpdatedAt?: null;
        } = {};

        if (options.profile && user.ogProfileImageKey) {
            keysToDelete.push(user.ogProfileImageKey);
            userUpdate.ogProfileImageKey = null;
            userUpdate.ogProfileImageUpdatedAt = null;
        }
        if (options.wishlist && user.ogWishlistImageKey) {
            keysToDelete.push(user.ogWishlistImageKey);
            userUpdate.ogWishlistImageKey = null;
            userUpdate.ogWishlistImageUpdatedAt = null;
        }

        if (Object.keys(userUpdate).length > 0) {
            await prisma.user
                .updateMany({
                    where: { id: userId },
                    data: userUpdate
                })
                .catch(() => {});
        }
    }

    if (options.binders) {
        let binders: Array<{ id: string; ogImageKey: string | null }> = [];
        try {
            binders = await prisma.binder.findMany({
                where: { userId, ogImageKey: { not: null } },
                select: { id: true, ogImageKey: true }
            });
        } catch {
            binders = [];
        }
        for (const b of binders) {
            if (b.ogImageKey) keysToDelete.push(b.ogImageKey);
        }
        if (binders.length > 0) {
            await prisma.binder
                .updateMany({
                    where: { userId, ogImageKey: { not: null } },
                    data: { ogImageKey: null, ogImageUpdatedAt: null }
                })
                .catch(() => {});
        }
    }

    if (keysToDelete.length > 0) {
        await deleteOgObjectsFromR2(keysToDelete);
    }
}

/**
 * Lazy write-through OG resolver for public binders.
 * - Verifies live public visibility (`isProfilePublic && binder.visibility === PUBLIC`).
 * - Ignores forged query parameters: if DB `ogImageKey` already matches the
 *   deterministic content hash, redirects directly to Cloudflare R2 (0ms render).
 * - Otherwise renders once, uploads JPEG to R2, updates DB, deletes old R2 key,
 *   invalidates metadata cache, and returns HTTP 200 image bytes directly.
 */
export async function resolveOrGenerateBinderOg(binderId: string): Promise<OgResolveResult> {
    const binder = await prisma.binder.findFirst({
        where: {
            id: binderId,
            deletedAt: null,
            visibility: BinderVisibility.PUBLIC
        },
        select: {
            id: true,
            name: true,
            slug: true,
            description: true,
            cols: true,
            rows: true,
            color: true,
            coverCardId: true,
            coverCrop: true,
            coverCard: { select: { imageKey: true } },
            user: {
                select: {
                    id: true,
                    username: true,
                    displayUsername: true,
                    name: true,
                    image: true,
                    isProfilePublic: true,
                    avatarCardId: true,
                    avatarCrop: true,
                    avatarCard: { select: { imageKey: true } }
                }
            },
            entries: {
                where: { deletedAt: null },
                orderBy: { slotIndex: 'asc' },
                select: {
                    collectionEntry: {
                        select: {
                            deletedAt: true,
                            card: { select: { id: true, imageKey: true } }
                        }
                    },
                    card: { select: { id: true, imageKey: true } }
                }
            }
        }
    });

    if (!binder || !binder.user.isProfilePublic || !binder.user.username) {
        return { status: 'not_found' };
    }

    let ownedCount = 0;
    let chaseCount = 0;
    const previewCards: Array<{ imageKey: string; isChase: boolean }> = [];

    for (const entry of binder.entries) {
        if (entry.collectionEntry && entry.collectionEntry.deletedAt === null) {
            ownedCount += 1;
            if (previewCards.length < 4) {
                previewCards.push({
                    imageKey:
                        entry.collectionEntry.card.imageKey ??
                        `cards/${entry.collectionEntry.card.id}`,
                    isChase: false
                });
            }
        } else if (entry.card) {
            chaseCount += 1;
            if (previewCards.length < 4) {
                previewCards.push({
                    imageKey: entry.card.imageKey ?? `cards/${entry.card.id}`,
                    isChase: true
                });
            }
        }
    }

    const totalSlots = ownedCount + chaseCount;
    const completionPercent =
        chaseCount > 0 && totalSlots > 0 ? Math.round((ownedCount / totalSlots) * 100) : null;

    const displayUsername = binder.user.displayUsername ?? binder.user.username;
    const avatarCrop = normalizeCardArtCrop(binder.user.avatarCrop);
    const coverCrop = normalizeCardArtCrop(binder.coverCrop);
    const avatarImageKey = binder.user.avatarCardId
        ? (binder.user.avatarCard?.imageKey ?? `cards/${binder.user.avatarCardId}`)
        : null;
    const coverImageKey = binder.coverCardId
        ? (binder.coverCard?.imageKey ?? `cards/${binder.coverCardId}`)
        : null;

    const { key: expectedKey } = computeBinderOgKey({
        binderId: binder.id,
        name: binder.name,
        displayUsername,
        avatarImageKey,
        oauthImage: binder.user.image ?? null,
        avatarCrop,
        color: binder.color ?? null,
        cols: binder.cols,
        rows: binder.rows,
        ownedCount,
        chaseCount,
        completionPercent,
        coverImageKey,
        coverCrop,
        previewCards
    });

    const storedOgKey = await readStoredBinderOgKeySafe(binder.id);
    if (storedOgKey === expectedKey) {
        return { status: 'redirect', url: buildR2AssetUrl(expectedKey) };
    }

    const [avatarDataUri, coverDataUri, previewDataUris] = await Promise.all([
        fetchAvatarDataUri(
            {
                oauthImage: binder.user.image ?? null,
                avatarCardId: binder.user.avatarCardId ?? null,
                avatarImageKey,
                avatarCrop
            },
            96
        ),
        coverImageKey
            ? fetchCardThumbnailDataUri(coverImageKey, {
                  width: 344,
                  height: 496,
                  size: 512,
                  crop: coverCrop
              })
            : Promise.resolve(null),
        coverImageKey
            ? Promise.resolve([] as Array<{ dataUri: string | null; isChase: boolean }>)
            : Promise.all(
                  previewCards.map(async (c) => ({
                      dataUri: await fetchCardThumbnailDataUri(c.imageKey, {
                          width: 192,
                          height: 268,
                          size: 384,
                          grayscale: c.isChase
                      }),
                      isChase: c.isChase
                  }))
              )
    ]);

    const jpegBuffer = await renderBinderOgJpeg({
        name: binder.name,
        description: binder.description ?? null,
        displayUsername,
        ownerName: binder.user.name ?? null,
        avatarDataUri,
        color: binder.color ?? null,
        cols: binder.cols,
        rows: binder.rows,
        ownedCount,
        chaseCount,
        completionPercent,
        coverDataUri,
        previewCards: previewDataUris
    });

    const uploaded = await uploadOgJpegToR2(expectedKey, jpegBuffer);
    let persisted = false;
    if (uploaded) {
        try {
            await prisma.binder.update({
                where: { id: binder.id },
                data: { ogImageKey: expectedKey, ogImageUpdatedAt: new Date() },
                select: { id: true }
            });
            persisted = true;
            if (storedOgKey && storedOgKey !== expectedKey) {
                await deleteOgObjectsFromR2([storedOgKey]);
            }
            revalidatePublicBinderCache({
                userId: binder.user.id,
                binderId: binder.id,
                usernames: [binder.user.username],
                slugs: [binder.slug]
            });
        } catch {
            // Pre-migration preview DB: still serve the rendered JPEG cleanly
        }
    }

    return {
        status: 'image',
        buffer: jpegBuffer,
        contentType: OG_IMAGE_CONTENT_TYPE,
        cacheControl: persisted
            ? 'public, max-age=31536000, immutable'
            : 'public, max-age=300'
    };
}

/**
 * Lazy write-through OG resolver for public collector profiles.
 */
export async function resolveOrGenerateProfileOg(userId: string): Promise<OgResolveResult> {
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
            id: true,
            username: true,
            displayUsername: true,
            name: true,
            bio: true,
            image: true,
            isProfilePublic: true,
            wishlistVisibility: true,
            tradeListVisibility: true,
            avatarCardId: true,
            avatarCrop: true,
            avatarCard: { select: { imageKey: true } },
            showcaseBinderId: true
        }
    });

    if (!user || !user.isProfilePublic || !user.username) {
        return { status: 'not_found' };
    }

    const showTrade = user.tradeListVisibility !== ProfileSectionVisibility.PRIVATE;
    const showWishlist = user.wishlistVisibility !== ProfileSectionVisibility.PRIVATE;

    const [publicBinders, showcaseCards, tradeItemCount, wishlistItemCount] = await Promise.all([
        prisma.binder.findMany({
            where: { userId: user.id, deletedAt: null, visibility: BinderVisibility.PUBLIC },
            orderBy: { createdAt: 'asc' },
            select: {
                id: true,
                entries: {
                    where: { deletedAt: null },
                    orderBy: { slotIndex: 'asc' },
                    take: 6,
                    select: {
                        collectionEntry: {
                            select: {
                                deletedAt: true,
                                card: { select: { id: true, imageKey: true } }
                            }
                        },
                        card: { select: { id: true, imageKey: true } }
                    }
                }
            }
        }),
        prisma.showcaseCard.findMany({
            where: { userId: user.id, collectionEntry: { deletedAt: null } },
            orderBy: { slotIndex: 'asc' },
            take: 4,
            select: {
                collectionEntry: {
                    select: {
                        card: { select: { id: true, imageKey: true } }
                    }
                }
            }
        }),
        showTrade
            ? prisma.collectionEntry.count({
                  where: { userId: user.id, deletedAt: null, tradeStatus: { not: TradeStatus.NONE } }
              })
            : Promise.resolve(null),
        showWishlist
            ? prisma.wishlistItem.count({
                  where: { userId: user.id, deletedAt: null }
              })
            : Promise.resolve(null)
    ]);

    const previewCards: Array<{ imageKey: string; isChase: boolean }> = [];
    if (showcaseCards.length > 0) {
        for (const row of showcaseCards) {
            const card = row.collectionEntry.card;
            previewCards.push({
                imageKey: card.imageKey ?? `cards/${card.id}`,
                isChase: false
            });
        }
    } else {
        const fallbackBinder =
            (user.showcaseBinderId
                ? publicBinders.find((b) => b.id === user.showcaseBinderId)
                : null) ?? publicBinders[0];
        if (fallbackBinder) {
            for (const entry of fallbackBinder.entries) {
                if (previewCards.length >= 4) break;
                if (entry.collectionEntry && entry.collectionEntry.deletedAt === null) {
                    previewCards.push({
                        imageKey:
                            entry.collectionEntry.card.imageKey ??
                            `cards/${entry.collectionEntry.card.id}`,
                        isChase: false
                    });
                } else if (entry.card) {
                    previewCards.push({
                        imageKey: entry.card.imageKey ?? `cards/${entry.card.id}`,
                        isChase: true
                    });
                }
            }
        }
    }

    const displayUsername = user.displayUsername ?? user.username;
    const avatarCrop = normalizeCardArtCrop(user.avatarCrop);
    const avatarImageKey = user.avatarCardId
        ? (user.avatarCard?.imageKey ?? `cards/${user.avatarCardId}`)
        : null;

    const { key: expectedKey } = computeProfileOgKey({
        userId: user.id,
        displayUsername,
        name: user.name ?? null,
        bio: user.bio ?? null,
        avatarImageKey,
        oauthImage: user.image ?? null,
        avatarCrop,
        publicBinderCount: publicBinders.length,
        tradeItemCount,
        wishlistItemCount,
        previewCards
    });

    const { ogProfileImageKey: storedProfileKey } = await readStoredUserOgKeysSafe(user.id);
    if (storedProfileKey === expectedKey) {
        return { status: 'redirect', url: buildR2AssetUrl(expectedKey) };
    }

    const [avatarDataUri, previewDataUris] = await Promise.all([
        fetchAvatarDataUri(
            {
                oauthImage: user.image ?? null,
                avatarCardId: user.avatarCardId ?? null,
                avatarImageKey,
                avatarCrop
            },
            184
        ),
        Promise.all(
            previewCards.slice(0, 4).map(async (c) => ({
                dataUri: await fetchCardThumbnailDataUri(c.imageKey, {
                    width: 192,
                    height: 268,
                    size: 384,
                    grayscale: c.isChase
                }),
                isChase: c.isChase
            }))
        )
    ]);

    const jpegBuffer = await renderProfileOgJpeg({
        displayUsername,
        name: user.name ?? null,
        bio: user.bio ?? null,
        avatarDataUri,
        publicBinderCount: publicBinders.length,
        tradeItemCount,
        wishlistItemCount,
        previewCards: previewDataUris
    });

    const uploaded = await uploadOgJpegToR2(expectedKey, jpegBuffer);
    let persisted = false;
    if (uploaded) {
        try {
            await prisma.user.update({
                where: { id: user.id },
                data: { ogProfileImageKey: expectedKey, ogProfileImageUpdatedAt: new Date() },
                select: { id: true }
            });
            persisted = true;
            if (storedProfileKey && storedProfileKey !== expectedKey) {
                await deleteOgObjectsFromR2([storedProfileKey]);
            }
            revalidateUserProfileCache(user.id, [user.username]);
        } catch {
            // Pre-migration preview DB: still serve the rendered JPEG cleanly
        }
    }

    return {
        status: 'image',
        buffer: jpegBuffer,
        contentType: OG_IMAGE_CONTENT_TYPE,
        cacheControl: persisted
            ? 'public, max-age=31536000, immutable'
            : 'public, max-age=300'
    };
}

/**
 * Lazy write-through OG resolver for public collector wishlists.
 */
export async function resolveOrGenerateWishlistOg(userId: string): Promise<OgResolveResult> {
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
            id: true,
            username: true,
            displayUsername: true,
            name: true,
            image: true,
            isProfilePublic: true,
            wishlistVisibility: true,
            avatarCardId: true,
            avatarCrop: true,
            avatarCard: { select: { imageKey: true } }
        }
    });

    if (
        !user ||
        !user.isProfilePublic ||
        !user.username ||
        user.wishlistVisibility === ProfileSectionVisibility.PRIVATE
    ) {
        return { status: 'not_found' };
    }

    const wishlistItems = await prisma.wishlistItem.findMany({
        where: { userId: user.id, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        select: {
            intent: true,
            card: { select: { id: true, imageKey: true } }
        }
    });

    let wtbCount = 0;
    let wttCount = 0;
    for (const item of wishlistItems) {
        if (
            item.intent === WishlistIntent.WANT_TO_BUY ||
            item.intent === WishlistIntent.WTB_OR_WTT
        ) {
            wtbCount += 1;
        }
        if (
            item.intent === WishlistIntent.WANT_TO_TRADE ||
            item.intent === WishlistIntent.WTB_OR_WTT
        ) {
            wttCount += 1;
        }
    }

    const previewCardImageKeys = wishlistItems
        .slice(0, 4)
        .map((i) => i.card.imageKey ?? `cards/${i.card.id}`);

    const displayUsername = user.displayUsername ?? user.username;
    const avatarCrop = normalizeCardArtCrop(user.avatarCrop);
    const avatarImageKey = user.avatarCardId
        ? (user.avatarCard?.imageKey ?? `cards/${user.avatarCardId}`)
        : null;

    const { key: expectedKey } = computeWishlistOgKey({
        userId: user.id,
        displayUsername,
        name: user.name ?? null,
        avatarImageKey,
        oauthImage: user.image ?? null,
        avatarCrop,
        totalCount: wishlistItems.length,
        wtbCount,
        wttCount,
        previewCardImageKeys
    });

    const { ogWishlistImageKey: storedWishlistKey } = await readStoredUserOgKeysSafe(user.id);
    if (storedWishlistKey === expectedKey) {
        return { status: 'redirect', url: buildR2AssetUrl(expectedKey) };
    }

    const [avatarDataUri, previewDataUris] = await Promise.all([
        fetchAvatarDataUri(
            {
                oauthImage: user.image ?? null,
                avatarCardId: user.avatarCardId ?? null,
                avatarImageKey,
                avatarCrop
            },
            96
        ),
        Promise.all(
            previewCardImageKeys.map(async (imageKey) => ({
                dataUri: await fetchCardThumbnailDataUri(imageKey, {
                    width: 192,
                    height: 268,
                    size: 384
                })
            }))
        )
    ]);

    const jpegBuffer = await renderWishlistOgJpeg({
        displayUsername,
        name: user.name ?? null,
        avatarDataUri,
        totalCount: wishlistItems.length,
        wtbCount,
        wttCount,
        previewCards: previewDataUris
    });

    const uploaded = await uploadOgJpegToR2(expectedKey, jpegBuffer);
    let persisted = false;
    if (uploaded) {
        try {
            await prisma.user.update({
                where: { id: user.id },
                data: { ogWishlistImageKey: expectedKey, ogWishlistImageUpdatedAt: new Date() },
                select: { id: true }
            });
            persisted = true;
            if (storedWishlistKey && storedWishlistKey !== expectedKey) {
                await deleteOgObjectsFromR2([storedWishlistKey]);
            }
            revalidateUserProfileCache(user.id, [user.username]);
        } catch {
            // Pre-migration preview DB: still serve the rendered JPEG cleanly
        }
    }

    return {
        status: 'image',
        buffer: jpegBuffer,
        contentType: OG_IMAGE_CONTENT_TYPE,
        cacheControl: persisted
            ? 'public, max-age=31536000, immutable'
            : 'public, max-age=300'
    };
}

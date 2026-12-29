import 'server-only';

import type { Metadata } from 'next';
import { WishlistIntent } from '@/prisma/generated/enums';
import { getCachedPublicProfileByUsername } from '@/src/services/profileService';
import {
    computeProfileOgKey,
    computeWishlistOgKey,
    OG_IMAGE_CONTENT_TYPE,
    OG_IMAGE_HEIGHT,
    OG_IMAGE_WIDTH,
    resolveOgImageUrl
} from '@/src/lib/og/ogHash';
import { buildProfileOgAlt, buildWishlistOgAlt } from '@/src/lib/og/ogAlt';

export type ProfileMetadataSectionKey =
    | 'collection'
    | 'binders'
    | 'trade'
    | 'wishlist'
    | 'portfolio';

export interface ProfileMetadataSection {
    key: ProfileMetadataSectionKey;
    label: string;
    path: string;
}

/**
 * Builds public metadata using ONLY cached profile data (never reads request
 * headers/cookies, satisfying Next.js 16 `cacheComponents: true`).
 */
export async function buildPublicProfileMetadata(
    rawUsername: string,
    section?: ProfileMetadataSection
): Promise<Metadata> {
    const profile = await getCachedPublicProfileByUsername(rawUsername);

    if (!profile) {
        return {
            title: 'Profile Not Found',
            description: 'The requested collector profile could not be found.'
        };
    }

    if (profile.status === 'private') {
        return {
            title: `@${profile.displayUsername}`,
            description: 'This collector profile is private.',
            robots: {
                index: false,
                follow: false
            }
        };
    }

    const isSectionPrivate =
        section !== undefined &&
        (((section.key === 'collection' || section.key === 'portfolio') &&
            !profile.visibility.portfolio) ||
            (section.key === 'trade' && !profile.visibility.tradeList) ||
            (section.key === 'wishlist' && !profile.visibility.wishlist));

    if (isSectionPrivate) {
        return {
            title: `@${profile.displayUsername}`,
            description: 'This collector section is private.',
            robots: {
                index: false,
                follow: false
            }
        };
    }

    const title = section
        ? `${section.label} — @${profile.displayUsername}`
        : `@${profile.displayUsername}`;
    const description = section
        ? section.key === 'wishlist'
            ? `Browse @${profile.displayUsername}'s wishlist on CardLedger.`
            : `Browse @${profile.displayUsername}'s ${section.label.toLowerCase()} on CardLedger.`
        : profile.bio ||
          `Explore @${profile.displayUsername}'s showcase, binders, and wishlist on CardLedger.`;
    const canonical = section
        ? `/u/${encodeURIComponent(profile.username)}/${section.path}`
        : `/u/${encodeURIComponent(profile.username)}`;

    const isWishlist = section?.key === 'wishlist';

    let ogUrl: string;
    let ogAlt: string;

    if (isWishlist) {
        let wtbCount = 0;
        let wttCount = 0;
        for (const item of profile.wishlistItems) {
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
        const { hash, key } = computeWishlistOgKey({
            userId: profile.userId,
            displayUsername: profile.displayUsername,
            name: profile.name,
            avatarImageKey: profile.avatar.avatarImageKey,
            oauthImage: profile.avatar.oauthImage,
            avatarCrop: profile.avatar.avatarCrop,
            totalCount: profile.wishlistItems.length,
            wtbCount,
            wttCount,
            previewCardImageKeys: profile.wishlistItems.slice(0, 4).map((i) => i.imageKey)
        });
        ogUrl = resolveOgImageUrl({
            kind: 'wishlist',
            id: profile.userId,
            storedKey: profile.ogImages?.wishlistImageKey,
            expectedKey: key,
            expectedHash: hash
        }).url;
        ogAlt = buildWishlistOgAlt({
            displayUsername: profile.displayUsername,
            totalCount: profile.wishlistItems.length,
            wtbCount,
            wttCount,
            previewCardNames: profile.wishlistItems.slice(0, 4).map((i) => i.cardName)
        });
    } else {
        const previewSource =
            profile.showcase.spotlightCards.length > 0
                ? profile.showcase.spotlightCards.slice(0, 4).map((c) => ({
                      cardName: c.cardName,
                      imageKey: c.imageKey,
                      isChase: false
                  }))
                : (profile.showcase.featuredBinder?.previewCards ??
                      profile.binders[0]?.previewCards ??
                      []
                  )
                      .slice(0, 4)
                      .map((c) => ({
                          cardName: c.cardName,
                          imageKey: c.imageKey,
                          isChase: c.isChase
                      }));

        const previewCards = previewSource.map(({ imageKey, isChase }) => ({
            imageKey,
            isChase
        }));

        const { hash, key } = computeProfileOgKey({
            userId: profile.userId,
            displayUsername: profile.displayUsername,
            name: profile.name,
            bio: profile.bio,
            avatarImageKey: profile.avatar.avatarImageKey,
            oauthImage: profile.avatar.oauthImage,
            avatarCrop: profile.avatar.avatarCrop,
            publicBinderCount: profile.stats.publicBinderCount,
            tradeItemCount: profile.stats.tradeItemCount,
            wishlistItemCount: profile.stats.wishlistItemCount,
            previewCards
        });
        ogUrl = resolveOgImageUrl({
            kind: 'profile',
            id: profile.userId,
            storedKey: profile.ogImages?.profileImageKey,
            expectedKey: key,
            expectedHash: hash
        }).url;
        ogAlt = buildProfileOgAlt({
            displayUsername: profile.displayUsername,
            publicBinderCount: profile.stats.publicBinderCount,
            tradeItemCount: profile.stats.tradeItemCount,
            wishlistItemCount: profile.stats.wishlistItemCount,
            previewCardNames: previewSource.map((c) => c.cardName)
        });
    }

    return {
        title,
        description,
        alternates: {
            canonical
        },
        openGraph: {
            title,
            description,
            url: canonical,
            type: isWishlist ? 'website' : 'profile',
            images: [
                {
                    url: ogUrl,
                    width: OG_IMAGE_WIDTH,
                    height: OG_IMAGE_HEIGHT,
                    type: OG_IMAGE_CONTENT_TYPE,
                    alt: ogAlt
                }
            ]
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: [{ url: ogUrl, alt: ogAlt }]
        }
    };
}

import 'server-only';

import type { Metadata } from 'next';
import { getCachedPublicProfileByUsername } from '@/src/services/profileService';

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
        ? `Browse @${profile.displayUsername}'s ${section.label.toLowerCase()} on CardLedger.`
        : profile.bio ||
          `Explore @${profile.displayUsername}'s Pokémon TCG showcase, binders, and wishlist on CardLedger.`;
    const canonical = section
        ? `/u/${encodeURIComponent(profile.username)}/${section.path}`
        : `/u/${encodeURIComponent(profile.username)}`;

    return {
        title,
        description,
        alternates: {
            canonical
        },
        openGraph: {
            title: `${title} | CardLedger`,
            description,
            type: 'profile'
        },
        twitter: {
            card: 'summary',
            title: `${title} | CardLedger`,
            description
        }
    };
}

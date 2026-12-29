'use client';

import { createContext, useContext, useMemo } from 'react';
import type { PublicProfileFull } from '@/src/services/profileService';
import { useProfileStore } from '@/src/lib/store/profileStore';
import { useCardStore } from '@/src/lib/store/cardStore';

const ProfileDataContext = createContext<PublicProfileFull | null>(null);

/**
 * Overlays live client-side owner edits from `useProfileStore` onto the
 * server-fetched profile payload so edits saved in `/settings` (bio, socials,
 * avatar, privacy) reflect immediately on Back/swipe-back without a full reload.
 *
 * Only overlays once `useProfileStore` has confirmed a fresh network sync or
 * has unsynced local offline mutations, preventing stale IndexedDB flashes on
 * fresh page loads after cross-device edits.
 */
export function useLiveOwnerProfile(data: PublicProfileFull): PublicProfileFull {
    const storeProfile = useProfileStore((s) => s.profile);
    const storeStatus = useProfileStore((s) => s.status);
    const hasOfflineMutations = useProfileStore((s) => s.offline_mutations.length > 0);
    const cardMap = useCardStore((s) => s.cardMap);

    return useMemo(() => {
        if (!data.isOwner || !storeProfile || storeProfile.id !== data.userId) {
            return data;
        }
        if (storeStatus !== 'ready_from_network' && !hasOfflineMutations) {
            return data;
        }

        const avatarCardId = storeProfile.avatarCardId;
        const avatarCard = avatarCardId ? cardMap.get(avatarCardId) : undefined;
        const avatarImageKey = avatarCardId
            ? avatarCard
                ? (avatarCard.img ?? null)
                : avatarCardId === data.avatar.avatarCardId
                  ? data.avatar.avatarImageKey
                  : null
            : null;

        return {
            ...data,
            username: storeProfile.username ?? data.username,
            displayUsername: storeProfile.displayUsername ?? data.displayUsername,
            bio: storeProfile.bio,
            socialHandles: storeProfile.socialHandles,
            isProfilePublic: storeProfile.isProfilePublic,
            avatar: {
                oauthImage: data.avatar.oauthImage,
                avatarCardId,
                avatarImageKey,
                avatarCrop: avatarCardId ? storeProfile.avatarCrop : null
            },
            visibility: {
                ...data.visibility,
                showPortfolioCostBasis: storeProfile.showPortfolioCostBasis
            },
            ownerPrivacy: data.ownerPrivacy
                ? {
                      wishlistVisibility: storeProfile.wishlistVisibility,
                      tradeListVisibility: storeProfile.tradeListVisibility,
                      portfolioVisibility: storeProfile.portfolioVisibility,
                      showPortfolioCostBasis: storeProfile.showPortfolioCostBasis
                  }
                : undefined
        };
    }, [data, storeProfile, storeStatus, hasOfflineMutations, cardMap]);
}

export function ProfileDataProvider({
    data,
    children
}: {
    data: PublicProfileFull;
    children: React.ReactNode;
}) {
    const liveData = useLiveOwnerProfile(data);
    return <ProfileDataContext.Provider value={liveData}>{children}</ProfileDataContext.Provider>;
}

export function useOptionalPublicProfileData(): PublicProfileFull | null {
    return useContext(ProfileDataContext);
}

export function usePublicProfileData(): PublicProfileFull {
    const data = useContext(ProfileDataContext);
    if (!data) {
        throw new Error('usePublicProfileData must be used inside ProfileDataProvider');
    }
    return data;
}

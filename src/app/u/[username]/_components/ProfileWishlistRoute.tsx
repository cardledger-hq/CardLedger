'use client';

import { usePublicProfileData } from './ProfileDataContext';
import { PublicWishlistTab } from './PublicWishlistTab';
import { ProfileSectionRoute } from './ProfileSectionRoute';

export function ProfileWishlistRoute() {
    const profile = usePublicProfileData();

    return (
        <ProfileSectionRoute
            visibilityKey='wishlist'
            privacyKey='wishlistVisibility'
            visitorLabel='wishlist'
            bannerLabel='Wishlist'
        >
            {(isOwnerPrivate) => (
                <PublicWishlistTab
                    items={profile.wishlistItems}
                    ownerUserId={profile.userId}
                    ownerUsername={profile.username}
                    ownerDisplayUsername={profile.displayUsername}
                    isOwner={profile.isOwner}
                    isPubliclyShareable={profile.isProfilePublic && !isOwnerPrivate}
                />
            )}
        </ProfileSectionRoute>
    );
}

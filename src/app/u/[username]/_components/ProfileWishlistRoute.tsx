'use client';

import { ProfileSectionVisibility } from '@/prisma/generated/enums';
import { usePublicProfileData } from './ProfileDataContext';
import { PublicWishlistTab } from './PublicWishlistTab';
import { OwnerPrivateSectionBanner, VisitorPrivateSectionCard } from './ProfileSectionNotice';

export function ProfileWishlistRoute() {
    const profile = usePublicProfileData();

    if (!profile.visibility.wishlist) {
        return <VisitorPrivateSectionCard username={profile.username} sectionLabel='wishlist' />;
    }

    const isOwnerPrivate =
        profile.isOwner &&
        profile.isProfilePublic &&
        profile.ownerPrivacy?.wishlistVisibility === ProfileSectionVisibility.PRIVATE;

    return (
        <div className='space-y-4'>
            {isOwnerPrivate && <OwnerPrivateSectionBanner sectionLabel='Wishlist' />}
            <PublicWishlistTab
                items={profile.wishlistItems}
                ownerUserId={profile.userId}
                ownerUsername={profile.username}
                ownerDisplayUsername={profile.displayUsername}
                isOwner={profile.isOwner}
                isPubliclyShareable={profile.isProfilePublic && !isOwnerPrivate}
            />
        </div>
    );
}

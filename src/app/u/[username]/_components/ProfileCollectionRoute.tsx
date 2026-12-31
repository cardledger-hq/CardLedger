'use client';

import { ProfileSectionVisibility } from '@/prisma/generated/enums';
import { usePublicProfileData } from './ProfileDataContext';
import { PublicCollectionTab } from './PublicCollectionTab';
import { OwnerPrivateSectionBanner, VisitorPrivateSectionCard } from './ProfileSectionNotice';

export function ProfileCollectionRoute() {
    const profile = usePublicProfileData();

    if (!profile.visibility.portfolio || !profile.portfolio) {
        return (
            <VisitorPrivateSectionCard username={profile.username} sectionLabel='collection' />
        );
    }

    const isOwnerPrivate =
        profile.isOwner &&
        profile.isProfilePublic &&
        profile.ownerPrivacy?.portfolioVisibility === ProfileSectionVisibility.PRIVATE;

    return (
        <div className='space-y-4'>
            {isOwnerPrivate && (
                <OwnerPrivateSectionBanner sectionLabel='Collection & Portfolio' />
            )}
            <PublicCollectionTab
                holdings={profile.portfolio.holdings}
                isOwner={profile.isOwner}
                ownerDisplayUsername={profile.displayUsername}
                ownerSocialHandles={profile.socialHandles}
            />
        </div>
    );
}

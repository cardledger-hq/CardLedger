'use client';

import { ProfileSectionVisibility } from '@/prisma/generated/enums';
import { usePublicProfileData } from './ProfileDataContext';
import { PublicTradeListTab } from './PublicTradeListTab';
import { OwnerPrivateSectionBanner, VisitorPrivateSectionCard } from './ProfileSectionNotice';

export function ProfileTradeRoute() {
    const profile = usePublicProfileData();

    if (!profile.visibility.tradeList) {
        return (
            <VisitorPrivateSectionCard
                username={profile.username}
                sectionLabel='For Trade / Sale list'
            />
        );
    }

    const isOwnerPrivate =
        profile.isOwner &&
        profile.isProfilePublic &&
        profile.ownerPrivacy?.tradeListVisibility === ProfileSectionVisibility.PRIVATE;

    return (
        <div className='space-y-4'>
            {isOwnerPrivate && <OwnerPrivateSectionBanner sectionLabel='For Trade / Sale list' />}
            <PublicTradeListTab
                items={profile.tradeItems}
                ownerDisplayUsername={profile.displayUsername}
                ownerSocialHandles={profile.socialHandles}
                isOwner={profile.isOwner}
            />
        </div>
    );
}

'use client';

import { ProfileSectionVisibility } from '@/prisma/generated/enums';
import { usePublicProfileData } from './ProfileDataContext';
import { PublicPortfolioTab } from './PublicPortfolioTab';
import { OwnerPrivateSectionBanner, VisitorPrivateSectionCard } from './ProfileSectionNotice';

export function ProfilePortfolioRoute() {
    const profile = usePublicProfileData();

    if (!profile.visibility.portfolio || !profile.portfolio) {
        return <VisitorPrivateSectionCard username={profile.username} sectionLabel='portfolio' />;
    }

    const isOwnerPrivate =
        profile.isOwner &&
        profile.isProfilePublic &&
        profile.ownerPrivacy?.portfolioVisibility === ProfileSectionVisibility.PRIVATE;

    return (
        <div className='space-y-4'>
            {isOwnerPrivate && <OwnerPrivateSectionBanner sectionLabel='Portfolio' />}
            <PublicPortfolioTab portfolio={profile.portfolio} isOwner={profile.isOwner} />
        </div>
    );
}

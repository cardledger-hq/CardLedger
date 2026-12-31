'use client';

import { usePublicProfileData } from './ProfileDataContext';
import { PublicPortfolioTab } from './PublicPortfolioTab';
import { ProfileSectionRoute } from './ProfileSectionRoute';

export function ProfilePortfolioRoute() {
    const profile = usePublicProfileData();

    return (
        <ProfileSectionRoute
            visibilityKey='portfolio'
            privacyKey='portfolioVisibility'
            visitorLabel='portfolio'
            bannerLabel='Portfolio'
            requirePortfolio
        >
            {() => <PublicPortfolioTab portfolio={profile.portfolio!} isOwner={profile.isOwner} />}
        </ProfileSectionRoute>
    );
}

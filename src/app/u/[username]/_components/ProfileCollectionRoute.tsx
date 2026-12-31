'use client';

import { usePublicProfileData } from './ProfileDataContext';
import { PublicCollectionTab } from './PublicCollectionTab';
import { ProfileSectionRoute } from './ProfileSectionRoute';

export function ProfileCollectionRoute() {
    const profile = usePublicProfileData();

    return (
        <ProfileSectionRoute
            visibilityKey='portfolio'
            privacyKey='portfolioVisibility'
            visitorLabel='collection'
            bannerLabel='Collection & Portfolio'
            requirePortfolio
        >
            {() => (
                <PublicCollectionTab
                    holdings={profile.portfolio!.holdings}
                    isOwner={profile.isOwner}
                    ownerDisplayUsername={profile.displayUsername}
                    ownerSocialHandles={profile.socialHandles}
                />
            )}
        </ProfileSectionRoute>
    );
}

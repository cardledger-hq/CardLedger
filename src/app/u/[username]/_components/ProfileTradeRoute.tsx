'use client';

import { usePublicProfileData } from './ProfileDataContext';
import { PublicTradeListTab } from './PublicTradeListTab';
import { ProfileSectionRoute } from './ProfileSectionRoute';

export function ProfileTradeRoute() {
    const profile = usePublicProfileData();

    return (
        <ProfileSectionRoute
            visibilityKey='tradeList'
            privacyKey='tradeListVisibility'
            visitorLabel='For Trade / Sale list'
            bannerLabel='For Trade / Sale list'
        >
            {() => (
                <PublicTradeListTab
                    items={profile.tradeItems}
                    ownerDisplayUsername={profile.displayUsername}
                    ownerSocialHandles={profile.socialHandles}
                    isOwner={profile.isOwner}
                />
            )}
        </ProfileSectionRoute>
    );
}

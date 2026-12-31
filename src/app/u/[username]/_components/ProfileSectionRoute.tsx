'use client';

import { ProfileSectionVisibility } from '@/prisma/generated/enums';
import { usePublicProfileData } from './ProfileDataContext';
import { OwnerPrivateSectionBanner, VisitorPrivateSectionCard } from './ProfileSectionNotice';

type VisibilityKey = 'tradeList' | 'wishlist' | 'portfolio';
type PrivacyKey = 'tradeListVisibility' | 'wishlistVisibility' | 'portfolioVisibility';

/**
 * Shared visibility guard for public profile sub-routes: visitor-private card,
 * owner-private banner, then the section content.
 */
export function ProfileSectionRoute({
    visibilityKey,
    privacyKey,
    visitorLabel,
    bannerLabel,
    requirePortfolio = false,
    children
}: {
    visibilityKey: VisibilityKey;
    privacyKey: PrivacyKey;
    /** Label used on the visitor "this section is private" card. */
    visitorLabel: string;
    /** Label used on the owner "set to Private" banner. */
    bannerLabel: string;
    /** Also hide when the portfolio payload is absent (collection / portfolio). */
    requirePortfolio?: boolean;
    children: (isOwnerPrivate: boolean) => React.ReactNode;
}) {
    const profile = usePublicProfileData();

    const visible =
        profile.visibility[visibilityKey] && (!requirePortfolio || profile.portfolio !== null);
    if (!visible) {
        return (
            <VisitorPrivateSectionCard username={profile.username} sectionLabel={visitorLabel} />
        );
    }

    const isOwnerPrivate =
        profile.isOwner &&
        profile.isProfilePublic &&
        profile.ownerPrivacy?.[privacyKey] === ProfileSectionVisibility.PRIVATE;

    return (
        <div className='space-y-4'>
            {isOwnerPrivate && <OwnerPrivateSectionBanner sectionLabel={bannerLabel} />}
            {children(isOwnerPrivate)}
        </div>
    );
}

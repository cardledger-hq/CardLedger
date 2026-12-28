import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { ProfileSectionVisibility } from '@/prisma/generated/enums';
import { getRequestPublicProfile } from '../_lib/loadProfile';
import { buildPublicProfileMetadata } from '../_lib/profileMetadata';
import { PublicWishlistTab } from '../_components/PublicWishlistTab';
import {
    OwnerPrivateSectionBanner,
    VisitorPrivateSectionCard
} from '../_components/ProfileSectionNotice';
import { ProfileSectionSkeleton } from '../_components/ProfileSkeletons';

const SECTION = { key: 'wishlist', label: 'Wishlist', path: 'wishlist' } as const;

export async function generateMetadata({
    params
}: {
    params: Promise<{ username: string }>;
}): Promise<Metadata> {
    const { username } = await params;
    return buildPublicProfileMetadata(username, SECTION);
}

async function ProfileWishlistContent({ params }: { params: Promise<{ username: string }> }) {
    const { username } = await params;
    const profile = await getRequestPublicProfile(username);

    if (!profile) {
        notFound();
    }

    if (profile.status === 'private') {
        return null;
    }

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
            <PublicWishlistTab items={profile.wishlistItems} />
        </div>
    );
}

export default function PublicProfileWishlistPage({
    params
}: {
    params: Promise<{ username: string }>;
}) {
    return (
        <Suspense fallback={<ProfileSectionSkeleton />}>
            <ProfileWishlistContent params={params} />
        </Suspense>
    );
}

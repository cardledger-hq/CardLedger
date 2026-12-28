import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { ProfileSectionVisibility } from '@/prisma/generated/enums';
import { getRequestPublicProfile } from '../_lib/loadProfile';
import { buildPublicProfileMetadata } from '../_lib/profileMetadata';
import { PublicCollectionTab } from '../_components/PublicCollectionTab';
import {
    OwnerPrivateSectionBanner,
    VisitorPrivateSectionCard
} from '../_components/ProfileSectionNotice';
import { ProfileSectionSkeleton } from '../_components/ProfileSkeletons';

const SECTION = { key: 'collection', label: 'Collection', path: 'collection' } as const;

export async function generateMetadata({
    params
}: {
    params: Promise<{ username: string }>;
}): Promise<Metadata> {
    const { username } = await params;
    return buildPublicProfileMetadata(username, SECTION);
}

async function ProfileCollectionContent({ params }: { params: Promise<{ username: string }> }) {
    const { username } = await params;
    const profile = await getRequestPublicProfile(username);

    if (!profile) {
        notFound();
    }

    if (profile.status === 'private') {
        return null;
    }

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
            <PublicCollectionTab holdings={profile.portfolio.holdings} />
        </div>
    );
}

export default function PublicProfileCollectionPage({
    params
}: {
    params: Promise<{ username: string }>;
}) {
    return (
        <Suspense fallback={<ProfileSectionSkeleton />}>
            <ProfileCollectionContent params={params} />
        </Suspense>
    );
}

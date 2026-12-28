import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { ProfileSectionVisibility } from '@/prisma/generated/enums';
import { getRequestPublicProfile } from '../_lib/loadProfile';
import { buildPublicProfileMetadata } from '../_lib/profileMetadata';
import { PublicTradeListTab } from '../_components/PublicTradeListTab';
import {
    OwnerPrivateSectionBanner,
    VisitorPrivateSectionCard
} from '../_components/ProfileSectionNotice';
import { ProfileSectionSkeleton } from '../_components/ProfileSkeletons';

const SECTION = { key: 'trade', label: 'For Trade / Sale', path: 'trade' } as const;

export async function generateMetadata({
    params
}: {
    params: Promise<{ username: string }>;
}): Promise<Metadata> {
    const { username } = await params;
    return buildPublicProfileMetadata(username, SECTION);
}

async function ProfileTradeContent({ params }: { params: Promise<{ username: string }> }) {
    const { username } = await params;
    const profile = await getRequestPublicProfile(username);

    if (!profile) {
        notFound();
    }

    if (profile.status === 'private') {
        return null;
    }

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
            <PublicTradeListTab items={profile.tradeItems} />
        </div>
    );
}

export default function PublicProfileTradePage({
    params
}: {
    params: Promise<{ username: string }>;
}) {
    return (
        <Suspense fallback={<ProfileSectionSkeleton />}>
            <ProfileTradeContent params={params} />
        </Suspense>
    );
}

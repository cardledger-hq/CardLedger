import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getRequestPublicProfile } from './_lib/loadProfile';
import { buildPublicProfileMetadata } from './_lib/profileMetadata';
import { ProfileOverviewView } from './_components/ProfileOverviewView';
import { ProfileSectionSkeleton } from './_components/ProfileSkeletons';

export async function generateMetadata({
    params
}: {
    params: Promise<{ username: string }>;
}): Promise<Metadata> {
    const { username } = await params;
    return buildPublicProfileMetadata(username);
}

async function ProfileOverviewContent({ params }: { params: Promise<{ username: string }> }) {
    const { username } = await params;
    const profile = await getRequestPublicProfile(username);

    if (!profile) {
        notFound();
    }

    if (profile.status === 'private') {
        return null;
    }

    return <ProfileOverviewView data={profile} />;
}

export default function PublicProfileOverviewPage({
    params
}: {
    params: Promise<{ username: string }>;
}) {
    return (
        <Suspense fallback={<ProfileSectionSkeleton />}>
            <ProfileOverviewContent params={params} />
        </Suspense>
    );
}

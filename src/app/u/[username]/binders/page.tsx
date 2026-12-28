import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { Button } from '@/src/components/ui/button';
import { getRequestPublicProfile } from '../_lib/loadProfile';
import { buildPublicProfileMetadata } from '../_lib/profileMetadata';
import { PublicBinderPreviewCard } from '../_components/PublicBinderPreviewCard';
import { ProfileSectionSkeleton } from '../_components/ProfileSkeletons';

const SECTION = { key: 'binders', label: 'Public Binders', path: 'binders' } as const;

export async function generateMetadata({
    params
}: {
    params: Promise<{ username: string }>;
}): Promise<Metadata> {
    const { username } = await params;
    return buildPublicProfileMetadata(username, SECTION);
}

async function ProfileBindersContent({ params }: { params: Promise<{ username: string }> }) {
    const { username } = await params;
    const profile = await getRequestPublicProfile(username);

    if (!profile) {
        notFound();
    }

    if (profile.status === 'private') {
        return null;
    }

    return (
        <div className='space-y-4'>
            {profile.isOwner && (
                <div className='flex flex-wrap items-center justify-between gap-2'>
                    <p className='text-xs text-muted-foreground'>
                        Set a binder to Public to display it on your profile.
                    </p>
                    <Button asChild variant='outline' size='sm'>
                        <Link href='/dashboard/binders'>Manage binders</Link>
                    </Button>
                </div>
            )}
            {profile.binders.length === 0 ? (
                <div className='flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card/40 px-6 py-12 text-center'>
                    <p className='text-sm text-muted-foreground'>No public binders yet.</p>
                    {profile.isOwner && (
                        <Button asChild size='sm'>
                            <Link href='/dashboard/binders'>Go to Binders</Link>
                        </Button>
                    )}
                </div>
            ) : (
                <div className='grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4'>
                    {profile.binders.map((binder) => (
                        <PublicBinderPreviewCard
                            key={binder.id}
                            binder={binder}
                            isOwner={profile.isOwner}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

export default function PublicProfileBindersPage({
    params
}: {
    params: Promise<{ username: string }>;
}) {
    return (
        <Suspense fallback={<ProfileSectionSkeleton />}>
            <ProfileBindersContent params={params} />
        </Suspense>
    );
}

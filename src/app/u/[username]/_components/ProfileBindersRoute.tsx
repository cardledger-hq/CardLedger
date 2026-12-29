'use client';

import Link from 'next/link';
import { Button } from '@/src/components/ui/button';
import { usePublicProfileData } from './ProfileDataContext';
import { PublicBinderPreviewCard } from './PublicBinderPreviewCard';

export function ProfileBindersRoute() {
    const profile = usePublicProfileData();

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
                            username={profile.username}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

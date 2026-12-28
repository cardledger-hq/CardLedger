import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import type { Metadata } from 'next';
import { Lock } from 'lucide-react';
import { auth } from '@/src/lib/auth';
import {
    getCachedPublicProfileByUsername,
    getPublicProfileForViewer
} from '@/src/services/profileService';
import { UserAvatar } from '@/src/components/profile/UserAvatar';
import { Skeleton } from '@/src/components/ui/skeleton';
import { PublicProfileView } from './_components/PublicProfileView';

export async function generateMetadata({
    params
}: {
    params: Promise<{ username: string }>;
}): Promise<Metadata> {
    const { username } = await params;
    const profile = await getCachedPublicProfileByUsername(username);

    if (!profile) {
        return {
            title: 'Profile Not Found',
            description: 'The requested collector profile could not be found.'
        };
    }

    if (profile.status === 'private') {
        return {
            title: `@${profile.displayUsername}`,
            description: 'This collector profile is private.',
            robots: {
                index: false,
                follow: false
            }
        };
    }

    const title = `@${profile.displayUsername}`;
    const description =
        profile.bio ||
        `Explore @${profile.displayUsername}'s Pokémon TCG showcase, binders, and wishlist on CardLedger.`;

    return {
        title,
        description,
        alternates: {
            canonical: `/u/${encodeURIComponent(profile.username)}`
        },
        openGraph: {
            title: `${title} | CardLedger`,
            description,
            type: 'profile'
        },
        twitter: {
            card: 'summary',
            title: `${title} | CardLedger`,
            description
        }
    };
}

function ProfilePageSkeleton() {
    return (
        <div className='mx-auto max-w-6xl animate-pulse space-y-8 px-4 py-8 lg:px-8'>
            <div className='flex flex-col gap-5 sm:flex-row sm:items-center'>
                <Skeleton className='h-24 w-24 shrink-0 rounded-full' />
                <div className='flex-1 space-y-2.5'>
                    <Skeleton className='h-7 w-48' />
                    <Skeleton className='h-4 w-32' />
                    <Skeleton className='h-4 w-80 max-w-full' />
                </div>
            </div>
            <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
                {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className='aspect-[2.5/3.5] rounded-xl' />
                ))}
            </div>
            <Skeleton className='h-10 w-72' />
            <div className='grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4'>
                {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className='h-64 rounded-xl' />
                ))}
            </div>
        </div>
    );
}

async function ProfilePageContent({ params }: { params: Promise<{ username: string }> }) {
    const { username } = await params;
    const session = await auth.api.getSession({
        headers: await headers()
    });

    const profile = await getPublicProfileForViewer(username, session?.user?.id ?? null);

    if (!profile) {
        notFound();
    }

    if (profile.status === 'private') {
        return (
            <main className='mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 py-16 text-center'>
                <div className='flex w-full flex-col items-center gap-4 rounded-2xl border border-border bg-card p-8 shadow-sm'>
                    <UserAvatar
                        name={profile.name}
                        username={profile.displayUsername}
                        image={profile.avatar.oauthImage}
                        avatarCardId={profile.avatar.avatarCardId}
                        avatarImageKey={profile.avatar.avatarImageKey}
                        avatarCrop={profile.avatar.avatarCrop}
                        sizeClass='h-20 w-20'
                        sizes='160px'
                    />
                    <div className='space-y-1'>
                        <h1 className='text-xl font-bold text-foreground'>
                            {profile.name || `@${profile.displayUsername}`}
                        </h1>
                        <p className='text-sm text-muted-foreground'>@{profile.displayUsername}</p>
                    </div>
                    <div className='flex items-center gap-2 rounded-full border border-border bg-muted/50 px-3 py-1.5 text-xs font-medium text-muted-foreground'>
                        <Lock className='h-3.5 w-3.5' aria-hidden='true' />
                        <span>This profile is private</span>
                    </div>
                    <p className='max-w-xs text-xs text-muted-foreground'>
                        This collector has chosen to keep their binders, trade list, wishlist, and
                        portfolio private.
                    </p>
                </div>
            </main>
        );
    }

    return <PublicProfileView data={profile} />;
}

export default function PublicProfilePage({
    params
}: {
    params: Promise<{ username: string }>;
}) {
    return (
        <Suspense fallback={<ProfilePageSkeleton />}>
            <ProfilePageContent params={params} />
        </Suspense>
    );
}

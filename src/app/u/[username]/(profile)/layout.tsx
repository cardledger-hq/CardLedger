import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { Lock } from 'lucide-react';
import { UserAvatar } from '@/src/components/profile/UserAvatar';
import { getRequestPublicProfile } from '../_lib/loadProfile';
import { buildPublicProfileMetadata } from '../_lib/profileMetadata';
import { ProfileHeaderShell } from '../_components/ProfileHeaderShell';
import { ProfileDataProvider } from '../_components/ProfileDataContext';
import { ProfileLayoutSkeleton } from '../_components/ProfileSkeletons';

export async function generateMetadata({
    params
}: {
    params: Promise<{ username: string }>;
}): Promise<Metadata> {
    const { username } = await params;
    return buildPublicProfileMetadata(username);
}

async function ProfileLayoutShell({
    params,
    children
}: {
    params: Promise<{ username: string }>;
    children: React.ReactNode;
}) {
    const { username } = await params;
    const profile = await getRequestPublicProfile(username);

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

    return (
        <ProfileDataProvider data={profile}>
            <main className='mx-auto max-w-6xl space-y-6 px-4 pb-16 pt-6 lg:px-8'>
                <ProfileHeaderShell data={profile} />
                {children}
            </main>
        </ProfileDataProvider>
    );
}

export default function PublicProfileLayout({
    params,
    children
}: {
    params: Promise<{ username: string }>;
    children: React.ReactNode;
}) {
    return (
        <Suspense fallback={<ProfileLayoutSkeleton />}>
            <ProfileLayoutShell params={params}>{children}</ProfileLayoutShell>
        </Suspense>
    );
}

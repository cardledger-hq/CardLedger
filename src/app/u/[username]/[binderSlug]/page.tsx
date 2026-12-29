import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { Lock } from 'lucide-react';
import { getCachedPublicBinderBySlug } from '@/src/services/publicBinderService';
import {
    computeBinderOgKey,
    OG_IMAGE_CONTENT_TYPE,
    OG_IMAGE_HEIGHT,
    OG_IMAGE_WIDTH,
    resolveOgImageUrl
} from '@/src/lib/og/ogHash';
import { buildBinderOgAlt } from '@/src/lib/og/ogAlt';
import { UserAvatar } from '@/src/components/profile/UserAvatar';
import { PublicBinderViewer } from '@/src/components/binders/PublicBinderViewer';
import { Button } from '@/src/components/ui/button';
import { Skeleton } from '@/src/components/ui/skeleton';
import { getRequestPublicBinder } from './_lib/loadPublicBinder';

export async function generateMetadata({
    params
}: {
    params: Promise<{ username: string; binderSlug: string }>;
}): Promise<Metadata> {
    const { username, binderSlug } = await params;
    const data = await getCachedPublicBinderBySlug(username, binderSlug);

    if (!data) {
        return {
            title: 'Binder Not Found',
            description: 'The requested binder could not be found.'
        };
    }

    if (data.status === 'private') {
        return {
            title: `@${data.owner.displayUsername}`,
            description:
                data.reason === 'profile_private'
                    ? 'This collector profile is private.'
                    : 'This binder is private.',
            robots: {
                index: false,
                follow: false
            }
        };
    }

    const { binder, owner, summary, previewCards } = data;
    const title = `${binder.name} — @${owner.displayUsername}`;
    const description =
        binder.description ||
        `Browse @${owner.displayUsername}'s ${binder.name} binder on CardLedger.`;
    const canonical = `/u/${encodeURIComponent(owner.username)}/${encodeURIComponent(binder.slug)}`;

    const { hash, key } = computeBinderOgKey({
        binderId: binder.id,
        name: binder.name,
        displayUsername: owner.displayUsername,
        avatarImageKey: owner.avatar.avatarImageKey,
        oauthImage: owner.avatar.oauthImage,
        avatarCrop: owner.avatar.avatarCrop,
        color: binder.color,
        cols: binder.cols,
        rows: binder.rows,
        ownedCount: summary.ownedCount,
        chaseCount: summary.chaseCount,
        completionPercent: summary.completionPercent,
        coverImageKey: binder.coverImageKey,
        coverCrop: binder.coverCrop,
        previewCards: previewCards.map((c) => ({
            imageKey: c.imageKey,
            isChase: c.isChase
        }))
    });

    const ogUrl = resolveOgImageUrl({
        kind: 'binder',
        id: binder.id,
        storedKey: binder.ogImageKey,
        expectedKey: key,
        expectedHash: hash
    }).url;

    const ogAlt = buildBinderOgAlt({
        binderName: binder.name,
        displayUsername: owner.displayUsername,
        cols: binder.cols,
        rows: binder.rows,
        totalSlots: summary.totalSlots,
        completionPercent: summary.completionPercent,
        hasCustomCover: Boolean(binder.coverImageKey),
        previewCardNames: previewCards.map((c) => c.cardName)
    });

    return {
        title,
        description,
        alternates: {
            canonical
        },
        openGraph: {
            title,
            description,
            url: canonical,
            type: 'website',
            images: [
                {
                    url: ogUrl,
                    width: OG_IMAGE_WIDTH,
                    height: OG_IMAGE_HEIGHT,
                    type: OG_IMAGE_CONTENT_TYPE,
                    alt: ogAlt
                }
            ]
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: [{ url: ogUrl, alt: ogAlt }]
        }
    };
}

function PublicBinderSkeleton() {
    return (
        <main className='mx-auto max-w-7xl space-y-4 px-4 pb-16 pt-4 lg:px-8'>
            <Skeleton className='h-28 w-full rounded-xl' />
            <div className='grid grid-cols-1 gap-4 lg:grid-cols-2'>
                <Skeleton className='aspect-[4/3] w-full rounded-xl' />
                <Skeleton className='hidden aspect-[4/3] w-full rounded-xl lg:block' />
            </div>
        </main>
    );
}

async function PublicBinderContent({
    params
}: {
    params: Promise<{ username: string; binderSlug: string }>;
}) {
    const { username, binderSlug } = await params;
    const data = await getRequestPublicBinder(username, binderSlug);

    if (!data) {
        notFound();
    }

    if (data.status === 'private') {
        const isProfileLocked = data.reason === 'profile_private';
        return (
            <main className='mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 py-16 text-center'>
                <div className='flex w-full flex-col items-center gap-4 rounded-2xl border border-border bg-card p-8 shadow-sm'>
                    <UserAvatar
                        name={data.owner.name}
                        username={data.owner.displayUsername}
                        image={data.owner.avatar.oauthImage}
                        avatarCardId={data.owner.avatar.avatarCardId}
                        avatarImageKey={data.owner.avatar.avatarImageKey}
                        avatarCrop={data.owner.avatar.avatarCrop}
                        sizeClass='h-20 w-20'
                        sizes='160px'
                    />
                    <div className='space-y-1'>
                        <h1 className='text-xl font-bold text-foreground'>
                            {data.owner.name || `@${data.owner.displayUsername}`}
                        </h1>
                        <p className='text-sm text-muted-foreground'>
                            @{data.owner.displayUsername}
                        </p>
                    </div>
                    <div className='flex items-center gap-2 rounded-full border border-border bg-muted/50 px-3 py-1.5 text-xs font-medium text-muted-foreground'>
                        <Lock className='h-3.5 w-3.5' aria-hidden='true' />
                        <span>
                            {isProfileLocked
                                ? 'This profile is private'
                                : 'This binder is private'}
                        </span>
                    </div>
                    <p className='max-w-xs text-xs text-muted-foreground'>
                        {isProfileLocked
                            ? 'This collector has chosen to keep their profile and binders private.'
                            : 'Only the owner can view this binder right now.'}
                    </p>
                    {!isProfileLocked && (
                        <Button asChild variant='outline' size='sm'>
                            <Link href={`/u/${encodeURIComponent(data.owner.username)}`}>
                                View @{data.owner.displayUsername}&apos;s profile
                            </Link>
                        </Button>
                    )}
                </div>
            </main>
        );
    }

    return <PublicBinderViewer data={data} />;
}

export default function PublicBinderPage({
    params
}: {
    params: Promise<{ username: string; binderSlug: string }>;
}) {
    return (
        <Suspense fallback={<PublicBinderSkeleton />}>
            <PublicBinderContent params={params} />
        </Suspense>
    );
}

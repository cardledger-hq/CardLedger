'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { format } from 'date-fns';
import {
    ArrowLeftRight,
    Bookmark,
    BookOpen,
    Calendar,
    Copy,
    ExternalLink,
    LayoutGrid,
    LineChart,
    Lock,
    Plus,
    Settings,
    Share2,
    Sparkles
} from 'lucide-react';
import { ProfileSectionVisibility } from '@/prisma/generated/enums';
import type { PublicProfileFull } from '@/src/services/profileService';
import { SOCIAL_PLATFORMS } from '@/src/shared-types/profile';
import { UserAvatar } from '@/src/components/profile/UserAvatar';
import { SectionSubNav, type SectionSubNavItem } from '@/src/components/layout/SectionSubNav';
import { Button } from '@/src/components/ui/button';
import { toast } from 'sonner';
import { sharePublicLink } from '@/src/lib/shareLink';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { useLiveOwnerProfile, useOptionalPublicProfileData } from './ProfileDataContext';

export function ProfileHeaderShell({ data: propData }: { data: PublicProfileFull }) {
    const contextData = useOptionalPublicProfileData();
    const liveStandalone = useLiveOwnerProfile(propData);
    const data = contextData ?? liveStandalone;

    // Hydrate the owner's own collection store so the highlight star and inline
    // listing editor work directly from profile pages.
    useEffect(() => {
        if (data.isOwner) {
            void useCollectionStore.getState().initialize(data.userId);
        }
    }, [data.isOwner, data.userId]);
    const encodedUsername = encodeURIComponent(data.username);
    const baseHref = `/u/${encodedUsername}`;

    const joinedLabel = (() => {
        const d = new Date(data.createdAt);
        return Number.isNaN(d.getTime()) ? '' : format(d, 'MMM yyyy');
    })();

    const activeSocials = SOCIAL_PLATFORMS.filter((platform) =>
        Boolean(data.socialHandles[platform.key])
    );

    const showTradeTab =
        data.visibility.tradeList && (data.tradeItems.length > 0 || data.isOwner);
    const showWishlistTab = data.visibility.wishlist;
    const showPortfolioTab = data.visibility.portfolio && data.portfolio !== null;

    const showOwnerSectionLocks =
        data.isOwner && data.isProfilePublic && Boolean(data.ownerPrivacy);
    const isTradePrivate =
        showOwnerSectionLocks &&
        data.ownerPrivacy?.tradeListVisibility === ProfileSectionVisibility.PRIVATE;
    const isWishlistPrivate =
        showOwnerSectionLocks &&
        data.ownerPrivacy?.wishlistVisibility === ProfileSectionVisibility.PRIVATE;
    const isPortfolioPrivate =
        showOwnerSectionLocks &&
        data.ownerPrivacy?.portfolioVisibility === ProfileSectionVisibility.PRIVATE;

    const handleShare = async () => {
        await sharePublicLink({
            path: `/u/${encodedUsername}`,
            ogWarmPath: data.isProfilePublic
                ? `/api/og/profile/${encodeURIComponent(data.userId)}`
                : null,
            successMessage: 'Profile link copied'
        });
    };

    const handleCopyDiscord = async (handle: string) => {
        try {
            await navigator.clipboard.writeText(handle);
            toast.success(`Copied Discord handle: ${handle}`);
        } catch {
            toast.error('Could not copy handle');
        }
    };

    const navItems: SectionSubNavItem[] = [
        {
            id: 'overview',
            href: baseHref,
            label: 'Overview',
            icon: Sparkles,
            exact: true
        }
    ];

    if (showPortfolioTab && data.portfolio) {
        navItems.push({
            id: 'collection',
            href: `${baseHref}/collection`,
            label: 'Collection',
            icon: LayoutGrid,
            count: data.portfolio.totalCards,
            locked: isPortfolioPrivate
        });
    }

    navItems.push({
        id: 'binders',
        href: `${baseHref}/binders`,
        label: 'Binders',
        icon: BookOpen,
        count: data.binders.length
    });

    if (showPortfolioTab) {
        navItems.push({
            id: 'portfolio',
            href: `${baseHref}/portfolio`,
            label: 'Portfolio',
            icon: LineChart,
            locked: isPortfolioPrivate
        });
    }

    if (showTradeTab) {
        navItems.push({
            id: 'trade',
            href: `${baseHref}/trade`,
            label: 'Trade / Sale',
            icon: ArrowLeftRight,
            count: data.tradeItems.length,
            locked: isTradePrivate
        });
    }

    if (showWishlistTab) {
        navItems.push({
            id: 'wishlist',
            href: `${baseHref}/wishlist`,
            label: 'Wishlist',
            icon: Bookmark,
            count: data.wishlistItems.length,
            locked: isWishlistPrivate
        });
    }

    return (
        <>
            {data.isOwner && !data.isProfilePublic && (
                <div className='flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-700 dark:text-amber-300'>
                    <div className='flex items-center gap-2'>
                        <Lock className='h-4 w-4 shrink-0' aria-hidden='true' />
                        <span>
                            Your profile is <span className='font-semibold'>Private</span> — only
                            you can see this preview.
                        </span>
                    </div>
                    <Link href='/settings' className='font-semibold hover:underline'>
                        Change privacy
                    </Link>
                </div>
            )}

            {/* Twitter-style unified profile header with integrated compact underline sub-nav */}
            <section className='overflow-hidden rounded-2xl border border-border bg-card shadow-sm'>
                <div className='flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5'>
                    <div className='flex flex-col gap-4 sm:flex-row sm:items-start'>
                        <UserAvatar
                            name={data.name}
                            username={data.displayUsername}
                            image={data.avatar.oauthImage}
                            avatarCardId={data.avatar.avatarCardId}
                            avatarImageKey={data.avatar.avatarImageKey}
                            avatarCrop={data.avatar.avatarCrop}
                            sizeClass='h-20 w-20'
                            sizes='160px'
                        />
                        <div className='space-y-2'>
                            <div className='space-y-0.5'>
                                <h1 className='text-2xl font-bold tracking-tight text-foreground'>
                                    {data.name || `@${data.displayUsername}`}
                                </h1>
                                <div className='flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-muted-foreground'>
                                    <span className='font-medium'>@{data.displayUsername}</span>
                                    {joinedLabel && (
                                        <>
                                            <span aria-hidden='true'>·</span>
                                            <span className='inline-flex items-center gap-1 text-xs'>
                                                <Calendar
                                                    className='h-3.5 w-3.5'
                                                    aria-hidden='true'
                                                />
                                                Joined {joinedLabel}
                                            </span>
                                        </>
                                    )}
                                </div>
                            </div>

                            {data.bio && (
                                <p className='max-w-xl text-sm leading-relaxed text-foreground/90'>
                                    {data.bio}
                                </p>
                            )}

                            {/* Social handles (future #153 clickable Followers · Following links slot directly here) */}
                            {activeSocials.length > 0 ? (
                                <div className='flex flex-wrap items-center gap-2 pt-0.5'>
                                    {activeSocials.map((platform) => {
                                        const handle = data.socialHandles[platform.key]!;
                                        const href = platform.buildUrl?.(handle) ?? null;

                                        if (!href) {
                                            return (
                                                <button
                                                    key={platform.key}
                                                    type='button'
                                                    onClick={() => void handleCopyDiscord(handle)}
                                                    className='inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-muted'
                                                >
                                                    <span className='text-muted-foreground'>
                                                        {platform.label}:
                                                    </span>
                                                    <span>{handle}</span>
                                                    <Copy className='h-3 w-3 text-muted-foreground' />
                                                </button>
                                            );
                                        }

                                        return (
                                            <a
                                                key={platform.key}
                                                href={href}
                                                target='_blank'
                                                rel='noopener noreferrer nofollow'
                                                className='inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-muted'
                                            >
                                                <span className='text-muted-foreground'>
                                                    {platform.label}:
                                                </span>
                                                <span>
                                                    {platform.prefix}
                                                    {handle}
                                                </span>
                                                <ExternalLink className='h-3 w-3 text-muted-foreground' />
                                            </a>
                                        );
                                    })}
                                </div>
                            ) : data.isOwner ? (
                                <div className='pt-0.5'>
                                    <Link
                                        href='/settings'
                                        className='inline-flex items-center gap-1.5 rounded-full border border-dashed border-border bg-muted/20 px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:bg-muted/40 hover:text-foreground'
                                    >
                                        <Plus className='h-3 w-3' aria-hidden='true' />
                                        <span>Add social links</span>
                                    </Link>
                                </div>
                            ) : null}
                        </div>
                    </div>

                    <div className='flex flex-col items-start gap-2.5 sm:items-end'>
                        <div className='flex flex-wrap items-center gap-2'>
                            <Button
                                type='button'
                                variant='outline'
                                size='sm'
                                onClick={() => void handleShare()}
                            >
                                <Share2 className='mr-1.5 h-3.5 w-3.5' />
                                Share profile
                            </Button>
                            {data.isOwner && (
                                <Button asChild size='sm'>
                                    <Link href='/settings'>
                                        <Settings className='mr-1.5 h-3.5 w-3.5' />
                                        Edit profile
                                    </Link>
                                </Button>
                            )}
                        </div>

                        {data.isOwner && (
                            <div className='flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground'>
                                <span>Manage:</span>
                                <Link
                                    href='/binders'
                                    className='font-medium text-primary hover:underline'
                                >
                                    Binders
                                </Link>
                                <Link
                                    href='/wishlist'
                                    className='font-medium text-primary hover:underline'
                                >
                                    Wishlist
                                </Link>
                                <Link
                                    href='/portfolio'
                                    className='font-medium text-primary hover:underline'
                                >
                                    Portfolio
                                </Link>
                            </div>
                        )}
                    </div>
                </div>

                <SectionSubNav
                    ariaLabel='Profile sections'
                    items={navItems}
                    variant='card-footer'
                    caseInsensitive
                />
            </section>
        </>
    );
}

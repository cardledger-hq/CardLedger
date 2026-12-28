'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';
import {
    ArrowRight,
    BookOpen,
    Calendar,
    Copy,
    ExternalLink,
    Lock,
    Pencil,
    Plus,
    Settings,
    Share2,
    Sparkles
} from 'lucide-react';
import {
    CardCondition,
    ProfileSectionVisibility,
    TradeStatus,
    WishlistIntent
} from '@/prisma/generated/enums';
import type { PublicProfileFull } from '@/src/services/profileService';
import { MAX_SHOWCASE_SLOTS, SOCIAL_PLATFORMS } from '@/src/shared-types/profile';
import { formatGradeBadge, getGradePillClassName } from '@/src/shared-types/grading';
import {
    formatWishlistSpecLabel,
    getTradeStatusOverlayClasses,
    TRADE_STATUS_BADGE_LABELS,
    VARIANT_SHORT_LABELS,
    WISHLIST_INTENT_SHORT_LABELS
} from '@/src/shared-types/wishlist';
import { UserAvatar } from '@/src/components/profile/UserAvatar';
import { ShowcaseEditor } from '@/src/components/profile/ShowcaseEditor';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { Button } from '@/src/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle
} from '@/src/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/src/components/ui/tabs';
import { useProfileStore } from '@/src/lib/store/profileStore';
import { useBinderStore } from '@/src/lib/store/binderStore';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { PublicBinderPreviewCard } from './PublicBinderPreviewCard';
import { CollectionBreakdownCard } from './CollectionBreakdownCard';
import { PublicCollectionTab } from './PublicCollectionTab';
import { PublicTradeListTab } from './PublicTradeListTab';
import { PublicWishlistTab } from './PublicWishlistTab';
import { PublicPortfolioTab } from './PublicPortfolioTab';
import { toast } from 'sonner';

type ProfileTab = 'overview' | 'collection' | 'binders' | 'trade' | 'wishlist' | 'portfolio';

function getWishlistIntentOverlayClasses(intent: WishlistIntent): string {
    switch (intent) {
        case WishlistIntent.WANT_TO_BUY:
            return 'border-emerald-400/50 bg-emerald-950/85 text-emerald-200';
        case WishlistIntent.WANT_TO_TRADE:
            return 'border-sky-400/50 bg-sky-950/85 text-sky-200';
        case WishlistIntent.WTB_OR_WTT:
            return 'border-violet-400/50 bg-violet-950/85 text-violet-200';
        case WishlistIntent.NONE:
        default:
            return '';
    }
}

export function PublicProfileView({ data }: { data: PublicProfileFull }) {
    const router = useRouter();
    const formatPrice = useFormatPrice();
    const [activeTab, setActiveTab] = useState<ProfileTab>('overview');
    const [showcaseModalOpen, setShowcaseModalOpen] = useState(false);
    const [showcaseInitialSlot, setShowcaseInitialSlot] = useState<number | null>(null);

    const joinedLabel = (() => {
        const d = new Date(data.createdAt);
        return Number.isNaN(d.getTime()) ? '' : format(d, 'MMM yyyy');
    })();

    const activeSocials = SOCIAL_PLATFORMS.filter(
        (platform) => Boolean(data.socialHandles[platform.key])
    );

    const showTradeTab =
        data.visibility.tradeList && (data.tradeItems.length > 0 || data.isOwner);
    const showWishlistTab = data.visibility.wishlist;
    const showPortfolioTab = data.visibility.portfolio && data.portfolio !== null;

    const showOwnerSectionLocks = data.isOwner && data.isProfilePublic && Boolean(data.ownerPrivacy);
    const isTradePrivate =
        showOwnerSectionLocks &&
        data.ownerPrivacy?.tradeListVisibility === ProfileSectionVisibility.PRIVATE;
    const isWishlistPrivate =
        showOwnerSectionLocks &&
        data.ownerPrivacy?.wishlistVisibility === ProfileSectionVisibility.PRIVATE;
    const isPortfolioPrivate =
        showOwnerSectionLocks &&
        data.ownerPrivacy?.portfolioVisibility === ProfileSectionVisibility.PRIVATE;

    const hasFeaturedSlot =
        Boolean(data.showcase.featuredBinder) ||
        Boolean(data.isOwner && data.showcase.ownerPrivateFeaturedBinder);
    const showShowcaseCards = data.isOwner || data.showcase.spotlightCards.length > 0;

    const spotlightBySlot = new Map(
        data.showcase.spotlightCards.map((card) => [card.slotIndex, card])
    );

    const openShowcaseModal = (slotIndex: number | null = null) => {
        void useProfileStore.getState().initialize(data.userId);
        void useBinderStore.getState().initialize(data.userId);
        void useCollectionStore.getState().initialize(data.userId);
        setShowcaseInitialSlot(slotIndex);
        setShowcaseModalOpen(true);
    };

    const navigateToTab = (tab: ProfileTab) => {
        setActiveTab(tab);
        if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };

    const handleShare = async () => {
        const url =
            typeof window !== 'undefined'
                ? `${window.location.origin}/u/${data.username}`
                : `https://www.cardledger.io/u/${data.username}`;
        try {
            await navigator.clipboard.writeText(url);
            toast.success('Profile link copied');
        } catch {
            toast.error('Could not copy link');
        }
    };

    const handleCopyDiscord = async (handle: string) => {
        try {
            await navigator.clipboard.writeText(handle);
            toast.success(`Copied Discord handle: ${handle}`);
        } catch {
            toast.error('Could not copy handle');
        }
    };

    const previewBinders = data.binders.slice(0, 3);
    const previewTradeItems = data.tradeItems.slice(0, 4);
    const previewWishlistItems = data.wishlistItems.slice(0, 4);
    const hasSidebarContent =
        hasFeaturedSlot || data.isOwner || (showPortfolioTab && data.portfolio !== null);

    return (
        <main className='mx-auto max-w-6xl space-y-6 px-4 pb-16 pt-6 lg:px-8'>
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

            {/* Profile Header */}
            <section className='flex flex-col gap-5 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6'>
                <div className='flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between'>
                    <div className='flex flex-col gap-4 sm:flex-row sm:items-start'>
                        <UserAvatar
                            name={data.name}
                            username={data.displayUsername}
                            image={data.avatar.oauthImage}
                            avatarCardId={data.avatar.avatarCardId}
                            avatarImageKey={data.avatar.avatarImageKey}
                            avatarCrop={data.avatar.avatarCrop}
                            sizeClass='h-24 w-24'
                            sizes='192px'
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
                                                <Calendar className='h-3.5 w-3.5' aria-hidden='true' />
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

                            {activeSocials.length > 0 && (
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
                            )}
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
                                    href='/dashboard/binders'
                                    className='font-medium text-primary hover:underline'
                                >
                                    Binders
                                </Link>
                                <Link
                                    href='/dashboard/wishlist'
                                    className='font-medium text-primary hover:underline'
                                >
                                    Wishlist
                                </Link>
                                <Link
                                    href='/dashboard/portfolio'
                                    className='font-medium text-primary hover:underline'
                                >
                                    Portfolio
                                </Link>
                            </div>
                        )}
                    </div>
                </div>

                {/* Non-redundant high-level stats row */}
                <div className='flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border/70 pt-4 text-xs text-muted-foreground'>
                    {data.portfolio !== null && (
                        <>
                            <span>
                                <strong className='tabular-nums text-foreground'>
                                    {data.portfolio.totalCards}
                                </strong>{' '}
                                {data.portfolio.totalCards === 1 ? 'card' : 'cards'}
                            </span>
                            <span>
                                <strong className='tabular-nums text-foreground'>
                                    {data.portfolio.gradedCount}
                                </strong>{' '}
                                graded {data.portfolio.gradedCount === 1 ? 'slab' : 'slabs'}
                            </span>
                        </>
                    )}
                    <span>
                        <strong className='tabular-nums text-foreground'>
                            {data.stats.publicBinderCount}
                        </strong>{' '}
                        public {data.stats.publicBinderCount === 1 ? 'binder' : 'binders'}
                    </span>
                </div>
            </section>

            {/* Letterboxd Hybrid Sub-Nav */}
            <Tabs
                value={activeTab}
                onValueChange={(value) => setActiveTab(value as ProfileTab)}
                className='space-y-6'
            >
                <TabsList className='flex h-auto w-full flex-wrap justify-start gap-1 bg-muted/50 p-1 sm:w-fit'>
                    <TabsTrigger value='overview'>Overview</TabsTrigger>

                    {showPortfolioTab && data.portfolio && (
                        <TabsTrigger value='collection' className='gap-1.5'>
                            {isPortfolioPrivate && (
                                <Lock
                                    className='h-3 w-3 text-muted-foreground'
                                    aria-hidden='true'
                                />
                            )}
                            <span>Collection</span>
                            <span className='rounded-full bg-background/80 px-1.5 py-0.5 text-[10px] tabular-nums'>
                                {data.portfolio.totalCards}
                            </span>
                        </TabsTrigger>
                    )}

                    <TabsTrigger value='binders' className='gap-1.5'>
                        <BookOpen className='h-3.5 w-3.5' aria-hidden='true' />
                        <span>Public Binders</span>
                        <span className='rounded-full bg-background/80 px-1.5 py-0.5 text-[10px] tabular-nums'>
                            {data.binders.length}
                        </span>
                    </TabsTrigger>

                    {showTradeTab && (
                        <TabsTrigger value='trade' className='gap-1.5'>
                            {isTradePrivate && (
                                <Lock
                                    className='h-3 w-3 text-muted-foreground'
                                    aria-hidden='true'
                                />
                            )}
                            <span>For Trade / Sale</span>
                            <span className='rounded-full bg-background/80 px-1.5 py-0.5 text-[10px] tabular-nums'>
                                {data.tradeItems.length}
                            </span>
                        </TabsTrigger>
                    )}

                    {showWishlistTab && (
                        <TabsTrigger value='wishlist' className='gap-1.5'>
                            {isWishlistPrivate && (
                                <Lock
                                    className='h-3 w-3 text-muted-foreground'
                                    aria-hidden='true'
                                />
                            )}
                            <span>Wishlist</span>
                            <span className='rounded-full bg-background/80 px-1.5 py-0.5 text-[10px] tabular-nums'>
                                {data.wishlistItems.length}
                            </span>
                        </TabsTrigger>
                    )}

                    {showPortfolioTab && (
                        <TabsTrigger value='portfolio' className='gap-1.5'>
                            {isPortfolioPrivate && (
                                <Lock
                                    className='h-3 w-3 text-muted-foreground'
                                    aria-hidden='true'
                                />
                            )}
                            <span>Portfolio</span>
                        </TabsTrigger>
                    )}
                </TabsList>

                {/* ─── OVERVIEW: Letterboxd 2-Column Layout ──────────────────────────── */}
                <TabsContent value='overview'>
                    <div className='grid grid-cols-1 gap-6 lg:grid-cols-12'>
                        {/* Left Rail (8/12): Compact 4-Card Showcase + Horizontal Thumbnail Shelves */}
                        <div
                            className={`min-w-0 space-y-7 ${
                                hasSidebarContent ? 'lg:col-span-8' : 'lg:col-span-12'
                            }`}
                        >
                            {/* 1. Compact Showcase (4 Spotlight Cards) */}
                            {showShowcaseCards && (
                                <section aria-label='Collector showcase' className='space-y-3'>
                                    <div className='flex items-center justify-between gap-2'>
                                        <div className='flex items-center gap-2'>
                                            <Sparkles
                                                className='h-4 w-4 text-primary'
                                                aria-hidden='true'
                                            />
                                            <h2 className='text-sm font-semibold uppercase tracking-wider text-muted-foreground'>
                                                Showcase
                                            </h2>
                                        </div>
                                        {data.isOwner && (
                                            <Button
                                                type='button'
                                                variant='outline'
                                                size='sm'
                                                onClick={() => openShowcaseModal(null)}
                                            >
                                                <Pencil
                                                    className='mr-1.5 h-3.5 w-3.5'
                                                    aria-hidden='true'
                                                />
                                                Edit showcase
                                            </Button>
                                        )}
                                    </div>

                                    <div className='grid grid-cols-2 gap-2.5 sm:grid-cols-4'>
                                        {data.isOwner
                                            ? Array.from({ length: MAX_SHOWCASE_SLOTS }).map(
                                                  (_, slotIndex) => {
                                                      const card = spotlightBySlot.get(slotIndex);
                                                      if (!card) {
                                                          return (
                                                              <button
                                                                  key={slotIndex}
                                                                  type='button'
                                                                  onClick={() =>
                                                                      openShowcaseModal(slotIndex)
                                                                  }
                                                                  className='flex aspect-[2.5/3.5] flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border bg-muted/20 p-2 text-center text-muted-foreground transition-colors hover:border-primary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                                                              >
                                                                  <Plus className='h-4 w-4' />
                                                                  <span className='text-[11px] font-medium'>
                                                                      Pin card
                                                                  </span>
                                                                  <span className='text-[10px]'>
                                                                      Slot {slotIndex + 1}
                                                                  </span>
                                                              </button>
                                                          );
                                                      }

                                                      const isGraded =
                                                          card.condition === CardCondition.graded &&
                                                          card.gradingCompany &&
                                                          card.grade;
                                                      return (
                                                          <Link
                                                              key={card.collectionEntryId}
                                                              href={`/cards/${encodeURIComponent(card.cardId)}`}
                                                              className='group flex flex-col overflow-hidden rounded-lg border border-border bg-card shadow-sm transition-colors hover:border-foreground/30'
                                                          >
                                                              <div className='relative aspect-[2.5/3.5] w-full overflow-hidden bg-muted'>
                                                                  <ResilientImage
                                                                      loader={r2ImageLoader}
                                                                      src={card.imageKey}
                                                                      alt={card.cardName}
                                                                      fill
                                                                      sizes='200px'
                                                                      className='object-cover transition-transform duration-300 group-hover:scale-[1.02]'
                                                                  />
                                                                  {card.tradeStatus !==
                                                                      TradeStatus.NONE && (
                                                                      <span
                                                                          className={`absolute right-1 top-1 rounded border px-1 py-0.5 text-[9px] font-bold backdrop-blur-sm ${getTradeStatusOverlayClasses(card.tradeStatus)}`}
                                                                      >
                                                                          {
                                                                              TRADE_STATUS_BADGE_LABELS[
                                                                                  card.tradeStatus
                                                                              ]
                                                                          }
                                                                      </span>
                                                                  )}
                                                                  {isGraded && (
                                                                      <span
                                                                          className={`absolute bottom-1 left-1 rounded border px-1 py-0.5 text-[9px] font-bold shadow-sm ${getGradePillClassName(card.gradingCompany!, card.grade!)}`}
                                                                      >
                                                                          {formatGradeBadge(
                                                                              card.gradingCompany!,
                                                                              card.grade!
                                                                          )}
                                                                      </span>
                                                                  )}
                                                              </div>
                                                              <div className='space-y-0.5 p-2'>
                                                                  <p className='truncate text-[11px] font-semibold text-foreground'>
                                                                      {card.cardName}
                                                                  </p>
                                                                  <p className='truncate text-[10px] text-muted-foreground'>
                                                                      {card.setName} ·{' '}
                                                                      {
                                                                          VARIANT_SHORT_LABELS[
                                                                              card.variant
                                                                          ]
                                                                      }
                                                                  </p>
                                                              </div>
                                                          </Link>
                                                      );
                                                  }
                                              )
                                            : data.showcase.spotlightCards.map((card) => {
                                                  const isGraded =
                                                      card.condition === CardCondition.graded &&
                                                      card.gradingCompany &&
                                                      card.grade;
                                                  return (
                                                      <Link
                                                          key={card.collectionEntryId}
                                                          href={`/cards/${encodeURIComponent(card.cardId)}`}
                                                          className='group flex flex-col overflow-hidden rounded-lg border border-border bg-card shadow-sm transition-colors hover:border-foreground/30'
                                                      >
                                                          <div className='relative aspect-[2.5/3.5] w-full overflow-hidden bg-muted'>
                                                              <ResilientImage
                                                                  loader={r2ImageLoader}
                                                                  src={card.imageKey}
                                                                  alt={card.cardName}
                                                                  fill
                                                                  sizes='200px'
                                                                  className='object-cover transition-transform duration-300 group-hover:scale-[1.02]'
                                                              />
                                                              {card.tradeStatus !==
                                                                  TradeStatus.NONE && (
                                                                  <span
                                                                      className={`absolute right-1 top-1 rounded border px-1 py-0.5 text-[9px] font-bold backdrop-blur-sm ${getTradeStatusOverlayClasses(card.tradeStatus)}`}
                                                                  >
                                                                      {
                                                                          TRADE_STATUS_BADGE_LABELS[
                                                                              card.tradeStatus
                                                                          ]
                                                                      }
                                                                  </span>
                                                              )}
                                                              {isGraded && (
                                                                  <span
                                                                      className={`absolute bottom-1 left-1 rounded border px-1 py-0.5 text-[9px] font-bold shadow-sm ${getGradePillClassName(card.gradingCompany!, card.grade!)}`}
                                                                  >
                                                                      {formatGradeBadge(
                                                                          card.gradingCompany!,
                                                                          card.grade!
                                                                      )}
                                                                  </span>
                                                              )}
                                                          </div>
                                                          <div className='space-y-0.5 p-2'>
                                                              <p className='truncate text-[11px] font-semibold text-foreground'>
                                                                  {card.cardName}
                                                              </p>
                                                              <p className='truncate text-[10px] text-muted-foreground'>
                                                                  {card.setName} ·{' '}
                                                                  {
                                                                      VARIANT_SHORT_LABELS[
                                                                          card.variant
                                                                      ]
                                                                  }
                                                              </p>
                                                          </div>
                                                      </Link>
                                                  );
                                              })}
                                    </div>
                                </section>
                            )}

                            {/* 2. Public Binders Shelf */}
                            {(data.binders.length > 0 || data.isOwner) && (
                                <section aria-label='Public binders preview' className='space-y-3'>
                                    <div className='flex items-center justify-between gap-2 border-b border-border/70 pb-2'>
                                        <h2 className='text-sm font-semibold uppercase tracking-wider text-muted-foreground'>
                                            Public Binders{' '}
                                            <span className='tabular-nums text-foreground'>
                                                ({data.binders.length})
                                            </span>
                                        </h2>
                                        <div className='flex items-center gap-3'>
                                            {data.isOwner && (
                                                <Link
                                                    href='/dashboard/binders'
                                                    className='text-xs font-medium text-muted-foreground hover:text-primary hover:underline'
                                                >
                                                    Manage binders
                                                </Link>
                                            )}
                                            {data.binders.length > 0 && (
                                                <button
                                                    type='button'
                                                    onClick={() => navigateToTab('binders')}
                                                    className='inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline'
                                                >
                                                    See all
                                                    <ArrowRight
                                                        className='h-3 w-3'
                                                        aria-hidden='true'
                                                    />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                    {previewBinders.length === 0 ? (
                                        <div className='flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card/40 px-4 py-8 text-center text-xs text-muted-foreground'>
                                            <p>No public binders yet.</p>
                                            {data.isOwner && (
                                                <Button asChild variant='outline' size='sm'>
                                                    <Link href='/dashboard/binders'>
                                                        Manage binders
                                                    </Link>
                                                </Button>
                                            )}
                                        </div>
                                    ) : (
                                        <div className='grid grid-cols-2 gap-3 sm:grid-cols-3'>
                                            {previewBinders.map((binder) => (
                                                <PublicBinderPreviewCard
                                                    key={binder.id}
                                                    binder={binder}
                                                    isOwner={data.isOwner}
                                                />
                                            ))}
                                        </div>
                                    )}
                                </section>
                            )}

                            {/* 3. For Trade / Sale Thumbnail Shelf */}
                            {showTradeTab && (data.tradeItems.length > 0 || data.isOwner) && (
                                <section aria-label='For trade or sale preview' className='space-y-3'>
                                    <div className='flex items-center justify-between gap-2 border-b border-border/70 pb-2'>
                                        <h2 className='inline-flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-muted-foreground'>
                                            {isTradePrivate && (
                                                <Lock className='h-3.5 w-3.5' aria-hidden='true' />
                                            )}
                                            <span>For Trade / Sale</span>
                                            <span className='tabular-nums text-foreground'>
                                                ({data.tradeItems.length})
                                            </span>
                                        </h2>
                                        {data.tradeItems.length > 0 && (
                                            <button
                                                type='button'
                                                onClick={() => navigateToTab('trade')}
                                                className='inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline'
                                            >
                                                See all
                                                <ArrowRight
                                                    className='h-3 w-3'
                                                    aria-hidden='true'
                                                />
                                            </button>
                                        )}
                                    </div>
                                    {previewTradeItems.length === 0 ? (
                                        <div className='rounded-xl border border-dashed border-border bg-card/40 px-4 py-8 text-center text-xs text-muted-foreground'>
                                            No cards listed For Trade or For Sale yet.
                                        </div>
                                    ) : (
                                        <div className='grid grid-cols-2 gap-2.5 sm:grid-cols-4'>
                                            {previewTradeItems.map((item) => {
                                                const isGraded =
                                                    item.condition === CardCondition.graded &&
                                                    item.gradingCompany &&
                                                    item.grade;
                                                return (
                                                    <Link
                                                        key={item.id}
                                                        href={`/cards/${encodeURIComponent(item.cardId)}`}
                                                        className='group flex flex-col overflow-hidden rounded-lg border border-border bg-card shadow-sm transition-colors hover:border-foreground/30'
                                                    >
                                                        <div className='relative aspect-[2.5/3.5] w-full overflow-hidden bg-muted'>
                                                            <ResilientImage
                                                                loader={r2ImageLoader}
                                                                src={item.imageKey}
                                                                alt={item.cardName}
                                                                fill
                                                                sizes='180px'
                                                                className='object-cover transition-transform duration-300 group-hover:scale-[1.02]'
                                                            />
                                                            <span
                                                                className={`absolute right-1 top-1 rounded border px-1 py-0.5 text-[9px] font-bold backdrop-blur-sm ${getTradeStatusOverlayClasses(item.tradeStatus)}`}
                                                            >
                                                                {
                                                                    TRADE_STATUS_BADGE_LABELS[
                                                                        item.tradeStatus
                                                                    ]
                                                                }
                                                            </span>
                                                            {isGraded && (
                                                                <span
                                                                    className={`absolute bottom-1 left-1 rounded border px-1 py-0.5 text-[9px] font-bold shadow-sm ${getGradePillClassName(item.gradingCompany!, item.grade!)}`}
                                                                >
                                                                    {formatGradeBadge(
                                                                        item.gradingCompany!,
                                                                        item.grade!
                                                                    )}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className='space-y-0.5 p-2'>
                                                            <p className='truncate text-[11px] font-semibold text-foreground'>
                                                                {item.cardName}
                                                            </p>
                                                            <p className='truncate text-[10px] tabular-nums text-muted-foreground'>
                                                                {item.askingPrice !== null
                                                                    ? `Ask ${formatPrice(item.askingPrice)}`
                                                                    : item.marketValue !== null
                                                                      ? `Mkt ${formatPrice(item.marketValue)}`
                                                                      : item.setName}
                                                            </p>
                                                        </div>
                                                    </Link>
                                                );
                                            })}
                                        </div>
                                    )}
                                </section>
                            )}

                            {/* 4. Wishlist Thumbnail Shelf */}
                            {showWishlistTab && (data.wishlistItems.length > 0 || data.isOwner) && (
                                <section aria-label='Wishlist preview' className='space-y-3'>
                                    <div className='flex items-center justify-between gap-2 border-b border-border/70 pb-2'>
                                        <h2 className='inline-flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-muted-foreground'>
                                            {isWishlistPrivate && (
                                                <Lock className='h-3.5 w-3.5' aria-hidden='true' />
                                            )}
                                            <span>Wishlist</span>
                                            <span className='tabular-nums text-foreground'>
                                                ({data.wishlistItems.length})
                                            </span>
                                        </h2>
                                        {data.wishlistItems.length > 0 && (
                                            <button
                                                type='button'
                                                onClick={() => navigateToTab('wishlist')}
                                                className='inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline'
                                            >
                                                See all
                                                <ArrowRight
                                                    className='h-3 w-3'
                                                    aria-hidden='true'
                                                />
                                            </button>
                                        )}
                                    </div>
                                    {previewWishlistItems.length === 0 ? (
                                        <div className='rounded-xl border border-dashed border-border bg-card/40 px-4 py-8 text-center text-xs text-muted-foreground'>
                                            No wishlist items yet.
                                        </div>
                                    ) : (
                                        <div className='grid grid-cols-2 gap-2.5 sm:grid-cols-4'>
                                            {previewWishlistItems.map((item) => (
                                                <Link
                                                    key={item.id}
                                                    href={`/cards/${encodeURIComponent(item.cardId)}`}
                                                    className='group flex flex-col overflow-hidden rounded-lg border border-border bg-card shadow-sm transition-colors hover:border-foreground/30'
                                                >
                                                    <div className='relative aspect-[2.5/3.5] w-full overflow-hidden bg-muted'>
                                                        <ResilientImage
                                                            loader={r2ImageLoader}
                                                            src={item.imageKey}
                                                            alt={item.cardName}
                                                            fill
                                                            sizes='180px'
                                                            className='object-cover transition-transform duration-300 group-hover:scale-[1.02]'
                                                        />
                                                        {item.intent !== WishlistIntent.NONE && (
                                                            <span
                                                                className={`absolute right-1 top-1 rounded border px-1 py-0.5 text-[9px] font-bold backdrop-blur-sm ${getWishlistIntentOverlayClasses(item.intent)}`}
                                                            >
                                                                {
                                                                    WISHLIST_INTENT_SHORT_LABELS[
                                                                        item.intent
                                                                    ]
                                                                }
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className='space-y-0.5 p-2'>
                                                        <p className='truncate text-[11px] font-semibold text-foreground'>
                                                            {item.cardName}
                                                        </p>
                                                        <p className='truncate text-[10px] text-muted-foreground'>
                                                            {item.marketValue !== null
                                                                ? formatPrice(item.marketValue)
                                                                : formatWishlistSpecLabel(item)}
                                                        </p>
                                                    </div>
                                                </Link>
                                            ))}
                                        </div>
                                    )}
                                </section>
                            )}
                        </div>

                        {/* Right Rail (4/12): Compact Horizontal Featured Binder + Collection Breakdown (+ future #153 Following slot) */}
                        {hasSidebarContent && (
                            <aside className='min-w-0 space-y-5 lg:col-span-4'>
                                {data.showcase.featuredBinder ? (
                                    <div className='space-y-2'>
                                        <h2 className='text-sm font-semibold uppercase tracking-wider text-muted-foreground'>
                                            Featured Binder
                                        </h2>
                                        <PublicBinderPreviewCard
                                            binder={data.showcase.featuredBinder}
                                            isOwner={data.isOwner}
                                            featured
                                            layout='horizontal'
                                        />
                                    </div>
                                ) : data.isOwner && data.showcase.ownerPrivateFeaturedBinder ? (
                                    <div className='space-y-2'>
                                        <h2 className='text-sm font-semibold uppercase tracking-wider text-muted-foreground'>
                                            Featured Binder
                                        </h2>
                                        <div className='flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/20 p-5 text-center'>
                                            <Lock className='h-5 w-5 text-muted-foreground' />
                                            <p className='text-xs font-medium text-foreground'>
                                                {data.showcase.ownerPrivateFeaturedBinder.name} is
                                                Private
                                            </p>
                                            <p className='text-[11px] text-muted-foreground'>
                                                Hidden from visitors until you set it to Public.
                                            </p>
                                            <Link
                                                href={`/dashboard/binders/${encodeURIComponent(data.showcase.ownerPrivateFeaturedBinder.id)}`}
                                                className='text-xs font-medium text-primary hover:underline'
                                            >
                                                Open binder
                                            </Link>
                                        </div>
                                    </div>
                                ) : data.isOwner ? (
                                    <button
                                        type='button'
                                        onClick={() => openShowcaseModal(null)}
                                        className='flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-muted/20 px-4 py-6 text-center text-muted-foreground transition-colors hover:border-primary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                                    >
                                        <BookOpen className='h-5 w-5' aria-hidden='true' />
                                        <span className='text-xs font-medium'>
                                            Feature a binder
                                        </span>
                                        <span className='text-[11px]'>
                                            Highlight your favorite binder here
                                        </span>
                                    </button>
                                ) : null}

                                {showPortfolioTab && data.portfolio !== null && (
                                    <CollectionBreakdownCard
                                        portfolio={data.portfolio}
                                        isPrivate={isPortfolioPrivate}
                                        onViewCollection={() => navigateToTab('collection')}
                                        onViewPortfolio={() => navigateToTab('portfolio')}
                                    />
                                )}
                            </aside>
                        )}
                    </div>
                </TabsContent>

                {/* ─── FULL SECTION TABS ─────────────────────────────────────────────── */}
                {showPortfolioTab && data.portfolio && (
                    <TabsContent value='collection' className='space-y-4'>
                        {isPortfolioPrivate && (
                            <div className='flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground'>
                                <span className='flex items-center gap-2'>
                                    <Lock className='h-3.5 w-3.5 shrink-0' aria-hidden='true' />
                                    <span>
                                        Your Collection &amp; Portfolio are set to Private — only
                                        you can see this tab.
                                    </span>
                                </span>
                                <Link
                                    href='/settings'
                                    className='font-medium text-primary hover:underline'
                                >
                                    Change privacy
                                </Link>
                            </div>
                        )}
                        <PublicCollectionTab holdings={data.portfolio.holdings} />
                    </TabsContent>
                )}

                <TabsContent value='binders' className='space-y-4'>
                    {data.isOwner && (
                        <div className='flex items-center justify-between gap-2'>
                            <p className='text-xs text-muted-foreground'>
                                Set a binder to Public to display it on your profile.
                            </p>
                            <Button asChild variant='outline' size='sm'>
                                <Link href='/dashboard/binders'>Manage binders</Link>
                            </Button>
                        </div>
                    )}
                    {data.binders.length === 0 ? (
                        <div className='flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card/40 px-6 py-12 text-center'>
                            <p className='text-sm text-muted-foreground'>
                                No public binders yet.
                            </p>
                            {data.isOwner && (
                                <Button asChild size='sm'>
                                    <Link href='/dashboard/binders'>Go to Binders</Link>
                                </Button>
                            )}
                        </div>
                    ) : (
                        <div className='grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4'>
                            {data.binders.map((binder) => (
                                <PublicBinderPreviewCard
                                    key={binder.id}
                                    binder={binder}
                                    isOwner={data.isOwner}
                                />
                            ))}
                        </div>
                    )}
                </TabsContent>

                {showTradeTab && (
                    <TabsContent value='trade' className='space-y-4'>
                        {isTradePrivate && (
                            <div className='flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground'>
                                <span className='flex items-center gap-2'>
                                    <Lock className='h-3.5 w-3.5 shrink-0' aria-hidden='true' />
                                    <span>
                                        Your For Trade / Sale list is set to Private — only you can
                                        see this tab.
                                    </span>
                                </span>
                                <Link
                                    href='/settings'
                                    className='font-medium text-primary hover:underline'
                                >
                                    Change privacy
                                </Link>
                            </div>
                        )}
                        <PublicTradeListTab items={data.tradeItems} />
                    </TabsContent>
                )}

                {showWishlistTab && (
                    <TabsContent value='wishlist' className='space-y-4'>
                        {isWishlistPrivate && (
                            <div className='flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground'>
                                <span className='flex items-center gap-2'>
                                    <Lock className='h-3.5 w-3.5 shrink-0' aria-hidden='true' />
                                    <span>
                                        Your Wishlist is set to Private — only you can see this tab.
                                    </span>
                                </span>
                                <Link
                                    href='/settings'
                                    className='font-medium text-primary hover:underline'
                                >
                                    Change privacy
                                </Link>
                            </div>
                        )}
                        <PublicWishlistTab items={data.wishlistItems} />
                    </TabsContent>
                )}

                {showPortfolioTab && data.portfolio && (
                    <TabsContent value='portfolio' className='space-y-4'>
                        {isPortfolioPrivate && (
                            <div className='flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground'>
                                <span className='flex items-center gap-2'>
                                    <Lock className='h-3.5 w-3.5 shrink-0' aria-hidden='true' />
                                    <span>
                                        Your Portfolio is set to Private — only you can see this
                                        tab.
                                    </span>
                                </span>
                                <Link
                                    href='/settings'
                                    className='font-medium text-primary hover:underline'
                                >
                                    Change privacy
                                </Link>
                            </div>
                        )}
                        <PublicPortfolioTab portfolio={data.portfolio} isOwner={data.isOwner} />
                    </TabsContent>
                )}
            </Tabs>

            {/* Inline Showcase Editor Modal (Owner only) */}
            {data.isOwner && (
                <Dialog open={showcaseModalOpen} onOpenChange={setShowcaseModalOpen}>
                    <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-3xl'>
                        <DialogHeader>
                            <DialogTitle>Edit showcase</DialogTitle>
                            <DialogDescription>
                                Pin 1 featured binder and up to 4 owned cards at the top of your
                                profile.
                            </DialogDescription>
                        </DialogHeader>
                        {showcaseModalOpen && (
                            <ShowcaseEditor
                                key={`showcase-${showcaseInitialSlot ?? 'all'}`}
                                initialPickerSlotIndex={showcaseInitialSlot}
                                onChanged={() => router.refresh()}
                            />
                        )}
                    </DialogContent>
                </Dialog>
            )}
        </main>
    );
}

'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, BookOpen, Lock, Pencil, Plus, Sparkles } from 'lucide-react';
import { CardCondition, ProfileSectionVisibility } from '@/prisma/generated/enums';
import type { PublicProfileFull } from '@/src/services/profileService';
import { MAX_SHOWCASE_SLOTS } from '@/src/shared-types/profile';
import { formatWishlistSpecLabel, VARIANT_SHORT_LABELS } from '@/src/shared-types/wishlist';
import { ShowcaseEditor } from '@/src/components/profile/ShowcaseEditor';
import { ProfileCardTile } from '@/src/components/profile/ProfileCardTile';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { Button } from '@/src/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle
} from '@/src/components/ui/dialog';
import { useProfileStore } from '@/src/lib/store/profileStore';
import { useBinderStore } from '@/src/lib/store/binderStore';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { CollectionEntryDetailModal } from '@/src/components/cards/CollectionEntryDetailModal';
import { toDetailItem } from '@/src/components/cards/mapToDetailItem';
import { useCollectionEntryDetail } from '@/src/components/cards/useCollectionEntryDetail';
import { PublicBinderPreviewCard } from './PublicBinderPreviewCard';
import { CollectionBreakdownCard } from './CollectionBreakdownCard';
import { useOptionalPublicProfileData } from './ProfileDataContext';

export function ProfileOverviewView({ data: propData }: { data?: PublicProfileFull } = {}) {
    const contextData = useOptionalPublicProfileData();
    const data = propData ?? contextData;
    const router = useRouter();
    const formatPrice = useFormatPrice();
    const [showcaseModalOpen, setShowcaseModalOpen] = useState(false);
    const [showcaseInitialSlot, setShowcaseInitialSlot] = useState<number | null>(null);

    // Copy-detail modal shared by the Showcase and FT/FS shelves. Scan order:
    // spotlight cards first, then the full trade list (not just the 4 previewed).
    // A copy that is both showcased and listed intentionally appears once per
    // section so each shelf keeps its own context.
    const detailSource = useMemo(
        () => [
            ...(data?.showcase.spotlightCards ?? []).map((card) =>
                toDetailItem({ ...card, id: card.collectionEntryId }, { section: 'Showcase' })
            ),
            ...(data?.tradeItems ?? []).map((item) =>
                toDetailItem(item, { section: 'For Trade / Sale' })
            )
        ],
        [data?.showcase.spotlightCards, data?.tradeItems]
    );
    const detail = useCollectionEntryDetail(detailSource);

    if (!data) {
        return null;
    }

    const baseHref = `/u/${encodeURIComponent(data.username)}`;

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

    const previewBinders = data.binders.slice(0, 3);
    const previewTradeItems = data.tradeItems.slice(0, 4);
    const previewWishlistItems = data.wishlistItems.slice(0, 4);

    const hasSidebarContent =
        hasFeaturedSlot || data.isOwner || (showPortfolioTab && data.portfolio !== null);

    return (
        <>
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
                                    <Sparkles className='h-4 w-4 text-primary' aria-hidden='true' />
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
                                        <Pencil className='mr-1.5 h-3.5 w-3.5' aria-hidden='true' />
                                        Edit showcase
                                    </Button>
                                )}
                            </div>

                            <div className='grid grid-cols-4 gap-2.5'>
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
                                                          className='flex aspect-[2.5/3.5] w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border bg-muted/20 p-2 text-center text-muted-foreground transition-colors hover:border-primary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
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

                                              return (
                                                  <ProfileCardTile
                                                      key={card.collectionEntryId}
                                                      cardId={card.cardId}
                                                      imageKey={card.imageKey}
                                                      cardName={card.cardName}
                                                      subtitle={`${card.setName} · ${VARIANT_SHORT_LABELS[card.variant]}`}
                                                      tradeStatus={card.tradeStatus}
                                                      condition={card.condition}
                                                      gradingCompany={card.gradingCompany}
                                                      grade={card.grade}
                                                      density='compact'
                                                      variant='artwork-only'
                                                      sizes='192px'
                                                      onOpen={() =>
                                                          detail.open(card.collectionEntryId, 'Showcase')
                                                      }
                                                  />
                                              );
                                          }
                                      )
                                    : data.showcase.spotlightCards.map((card) => (
                                          <ProfileCardTile
                                              key={card.collectionEntryId}
                                              cardId={card.cardId}
                                              imageKey={card.imageKey}
                                              cardName={card.cardName}
                                              subtitle={`${card.setName} · ${VARIANT_SHORT_LABELS[card.variant]}`}
                                              tradeStatus={card.tradeStatus}
                                              condition={card.condition}
                                              gradingCompany={card.gradingCompany}
                                              grade={card.grade}
                                              density='compact'
                                              variant='artwork-only'
                                              sizes='192px'
                                              onOpen={() =>
                                                  detail.open(card.collectionEntryId, 'Showcase')
                                              }
                                          />
                                      ))}
                            </div>
                        </section>
                    )}

                    {/* 2. For Trade / Sale Thumbnail Shelf */}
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
                                    <Link
                                        href={`${baseHref}/trade`}
                                        className='inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline'
                                    >
                                        See all
                                        <ArrowRight className='h-3 w-3' aria-hidden='true' />
                                    </Link>
                                )}
                            </div>
                            {previewTradeItems.length === 0 ? (
                                <div className='rounded-xl border border-dashed border-border bg-card/40 px-4 py-8 text-center text-xs text-muted-foreground'>
                                    No cards listed For Trade or For Sale yet.
                                </div>
                            ) : (
                                <div className='grid grid-cols-4 gap-2.5'>
                                    {previewTradeItems.map((item) => (
                                        <ProfileCardTile
                                            key={item.id}
                                            cardId={item.cardId}
                                            imageKey={item.imageKey}
                                            cardName={item.cardName}
                                            subtitle={`${item.setName} #${item.cardNumber}`}
                                            footerLeft={
                                                item.askingPrice !== null ? (
                                                    <span className='font-semibold tabular-nums text-foreground'>
                                                        Ask {formatPrice(item.askingPrice)}
                                                    </span>
                                                ) : (
                                                    <span className='text-[10px] text-muted-foreground'>
                                                        Open to offers
                                                    </span>
                                                )
                                            }
                                            footerRight={
                                                item.marketValue !== null ? (
                                                    <span className='tabular-nums text-[10px] text-muted-foreground'>
                                                        Mkt {formatPrice(item.marketValue)}
                                                    </span>
                                                ) : (
                                                    <span className='text-[10px] text-muted-foreground'>
                                                        {item.condition === CardCondition.graded
                                                            ? 'Unpriced slab'
                                                            : 'No market data'}
                                                    </span>
                                                )
                                            }
                                            tradeStatus={item.tradeStatus}
                                            condition={item.condition}
                                            gradingCompany={item.gradingCompany}
                                            grade={item.grade}
                                            density='compact'
                                            sizes='192px'
                                            onOpen={() =>
                                                detail.open(item.id, 'For Trade / Sale')
                                            }
                                        />
                                    ))}
                                </div>
                            )}
                        </section>
                    )}

                    {/* 3. Public Binders Shelf */}
                    {(data.binders.length > 0 || data.isOwner) && (
                        <section aria-label='Public binders preview' className='space-y-3'>
                            <div className='flex items-center justify-between gap-2 border-b border-border/70 pb-2'>
                                <h2 className='text-sm font-semibold uppercase tracking-wider text-muted-foreground'>
                                    Public Binders{' '}
                                    <span className='tabular-nums text-foreground'>
                                        ({data.binders.length})
                                    </span>
                                </h2>
                                {data.binders.length > 0 && (
                                    <Link
                                        href={`${baseHref}/binders`}
                                        className='inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline'
                                    >
                                        See all
                                        <ArrowRight className='h-3 w-3' aria-hidden='true' />
                                    </Link>
                                )}
                            </div>
                            {previewBinders.length === 0 ? (
                                <div className='flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card/40 px-4 py-8 text-center text-xs text-muted-foreground'>
                                    <p>No public binders yet.</p>
                                    {data.isOwner && (
                                        <Button asChild variant='outline' size='sm'>
                                            <Link href='/binders'>Manage binders</Link>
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
                                            username={data.username}
                                        />
                                    ))}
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
                                    <Link
                                        href={`${baseHref}/wishlist`}
                                        className='inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline'
                                    >
                                        See all
                                        <ArrowRight className='h-3 w-3' aria-hidden='true' />
                                    </Link>
                                )}
                            </div>
                            {previewWishlistItems.length === 0 ? (
                                <div className='rounded-xl border border-dashed border-border bg-card/40 px-4 py-8 text-center text-xs text-muted-foreground'>
                                    No wishlist items yet.{' '}
                                    <Link
                                        href='/cards'
                                        className='font-medium text-primary hover:underline'
                                    >
                                        Browse the cards catalog
                                    </Link>
                                </div>
                            ) : (
                                <div className='grid grid-cols-4 gap-2.5'>
                                    {previewWishlistItems.map((item) => (
                                        <ProfileCardTile
                                            key={item.id}
                                            cardId={item.cardId}
                                            imageKey={item.imageKey}
                                            cardName={item.cardName}
                                            subtitle={
                                                item.marketValue !== null
                                                    ? formatPrice(item.marketValue)
                                                    : formatWishlistSpecLabel(item)
                                            }
                                            wishlistIntent={item.intent}
                                            density='compact'
                                            sizes='192px'
                                        />
                                    ))}
                                </div>
                            )}
                        </section>
                    )}
                </div>

                {/* Right Rail (4/12): Horizontal Featured Binder + Collection Breakdown (+ future #153 Following rail) */}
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
                                    username={data.username}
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
                                        {data.showcase.ownerPrivateFeaturedBinder.name} is Private
                                    </p>
                                    <p className='text-[11px] text-muted-foreground'>
                                        Hidden from visitors until you set it to Public.
                                    </p>
                                    <Link
                                        href={`/binders/${encodeURIComponent(data.showcase.ownerPrivateFeaturedBinder.id)}`}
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
                                <span className='text-xs font-medium'>Feature a binder</span>
                                <span className='text-[11px]'>
                                    Highlight your favorite binder here
                                </span>
                            </button>
                        ) : null}

                        {showPortfolioTab && data.portfolio !== null && (
                            <CollectionBreakdownCard
                                portfolio={data.portfolio}
                                isPrivate={isPortfolioPrivate}
                                collectionHref={`${baseHref}/collection`}
                                portfolioHref={`${baseHref}/portfolio`}
                            />
                        )}
                    </aside>
                )}
            </div>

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

            {/* Shared Copy-Detail Modal (Showcase + FT/FS shelves) */}
            <CollectionEntryDetailModal
                isOpen={detail.isOpen}
                onClose={detail.close}
                item={detail.activeItem}
                isOwner={data.isOwner}
                onItemPatched={detail.patchItem}
                onEdited={() => router.refresh()}
                onPrev={detail.goPrev}
                onNext={detail.goNext}
                canPrev={detail.canPrev}
                canNext={detail.canNext}
                position={detail.position}
                count={detail.count}
                owner={{
                    username: data.username,
                    displayUsername: data.displayUsername,
                    socialHandles: data.socialHandles
                }}
            />
        </>
    );
}

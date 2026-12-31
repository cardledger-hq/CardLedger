'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Pencil, Star } from 'lucide-react';
import { CardCondition, CardVariant, TradeStatus } from '@/prisma/generated/enums';
import type { PublicTradeEntry } from '@/src/services/profileService';
import type { SocialHandles } from '@/src/shared-types/profile';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { useWishlistStore } from '@/src/lib/store/wishlistStore';
import { useAuthSession } from '@/src/providers/SessionProvider';
import { formatGradeBadge, getGradePillClassName } from '@/src/shared-types/grading';
import { computeTradeListMatches } from '@/src/shared-types/tradeMatch';
import {
    TradeMatchBadge,
    TradeMatchBanner
} from '@/src/components/profile/TradeMatchBanner';
import {
    getTradeStatusPillClasses,
    matchesAvailabilityFilter,
    TRADE_STATUS_BADGE_LABELS,
    VARIANT_SHORT_LABELS
} from '@/src/shared-types/wishlist';
import { CollectionEntryDetailModal } from '@/src/components/cards/CollectionEntryDetailModal';
import type { CollectionEntryDetailItem } from '@/src/components/cards/CollectionEntryDetailModal';
import { toDetailItem } from '@/src/components/cards/mapToDetailItem';
import { useCollectionEntryDetail } from '@/src/components/cards/useCollectionEntryDetail';
import {
    TradeHighlightReorder,
    HighlightReorderRow
} from '@/src/components/profile/TradeHighlightReorder';
import { CollectionEntryEditPanel } from '@/src/components/cards/CollectionEntryEditPanel';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue
} from '@/src/components/ui/select';

const TRADE_FILTERS: readonly { label: string; value: 'ALL' | TradeStatus }[] = [
    { label: 'All', value: 'ALL' },
    { label: 'For Trade', value: TradeStatus.FOR_TRADE },
    { label: 'For Sale', value: TradeStatus.FOR_SALE }
];

type TradeSort = 'newest' | 'value-desc' | 'value-asc' | 'name-asc';

const TRADE_SORTS: readonly { label: string; value: TradeSort }[] = [
    { label: 'Newest', value: 'newest' },
    { label: 'Value: High–Low', value: 'value-desc' },
    { label: 'Value: Low–High', value: 'value-asc' },
    { label: 'Name: A–Z', value: 'name-asc' }
];

export interface PublicTradeListTabProps {
    items: PublicTradeEntry[];
    ownerDisplayUsername?: string;
    ownerSocialHandles?: SocialHandles;
    isOwner?: boolean;
}

export function PublicTradeListTab({
    items,
    ownerDisplayUsername,
    ownerSocialHandles,
    isOwner = false
}: PublicTradeListTabProps) {
    const [filter, setFilter] = useState<'ALL' | TradeStatus>('ALL');
    const [sort, setSort] = useState<TradeSort>('newest');
    const [matchesOnly, setMatchesOnly] = useState(false);
    const [expandedEditId, setExpandedEditId] = useState<string | null>(null);
    const formatPrice = useFormatPrice();
    const router = useRouter();
    const { data: session } = useAuthSession();
    const viewerWishlistItems = useWishlistStore((s) => s.items);
    const wishlistStatus = useWishlistStore((s) => s.status);

    const isSignedInVisitor = Boolean(session?.user?.id) && !isOwner;

    const tradeMatches = useMemo(() => {
        if (!isSignedInVisitor || wishlistStatus === 'idle') {
            return computeTradeListMatches([], []);
        }
        return computeTradeListMatches(items, viewerWishlistItems);
    }, [isSignedInVisitor, wishlistStatus, items, viewerWishlistItems]);

    const effectiveMatchesOnly = matchesOnly && tradeMatches.matchedItemCount > 0;

    const filtered = useMemo(
        () =>
            items.filter((item) => {
                if (effectiveMatchesOnly && !tradeMatches.byItemId.has(item.id)) {
                    return false;
                }
                if (filter !== 'ALL' && !matchesAvailabilityFilter(item.tradeStatus, filter)) {
                    return false;
                }
                return true;
            }),
        [items, filter, effectiveMatchesOnly, tradeMatches]
    );

    // Copy-detail modal: scan flow follows the currently filtered list.
    const detailSource = useMemo(
        () => filtered.map((row) => toDetailItem(row, { section: 'For Trade / Sale' })),
        [filtered]
    );

    // Display order: owner-curated Highlights first (pin order preserved),
    // then everything else under the explicitly chosen sort. This same order
    // drives arrow-key navigation in the modal.
    const orderItems = useCallback(
        (rows: CollectionEntryDetailItem[]): CollectionEntryDetailItem[] => {
            const highlighted = rows
                .filter((i) => i.highlightRank != null)
                .sort((a, b) => (a.highlightRank ?? 0) - (b.highlightRank ?? 0));
            const remaining = rows.filter((i) => i.highlightRank == null).sort((a, b) => {
                switch (sort) {
                    case 'value-desc':
                        return (
                            (b.marketPrice ?? b.askingPrice ?? -1) -
                            (a.marketPrice ?? a.askingPrice ?? -1)
                        );
                    case 'value-asc':
                        return (
                            (a.marketPrice ?? a.askingPrice ?? Number.MAX_SAFE_INTEGER) -
                            (b.marketPrice ?? b.askingPrice ?? Number.MAX_SAFE_INTEGER)
                        );
                    case 'name-asc':
                        return a.cardName.localeCompare(b.cardName);
                    case 'newest':
                    default: {
                        const aTime = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
                        const bTime = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
                        return bTime - aTime;
                    }
                }
            });
            return [...highlighted, ...remaining];
        },
        [sort]
    );
    const detail = useCollectionEntryDetail(detailSource, orderItems);

    const { highlightedItems, remainingItems } = useMemo(() => {
        // `detail.items` is already in display order (highlights first).
        return {
            highlightedItems: detail.items.filter((i) => i.highlightRank != null),
            remainingItems: detail.items.filter((i) => i.highlightRank == null)
        };
    }, [detail.items]);

    const handleToggleStar = async (entryId: string, highlighted: boolean) => {
        try {
            await useCollectionStore.getState().setTradeHighlight(entryId, highlighted);
            const updated = useCollectionStore.getState().entries.find((e) => e.id === entryId);
            detail.patchItem(entryId, {
                highlightRank: updated?.tradeHighlightRank ?? null
            });
            router.refresh();
        } catch {
            // Store displays its own error toast and rolls back.
        }
    };

    const handleSwapHighlights = async (entryId: string, otherEntryId: string) => {
        try {
            await useCollectionStore.getState().swapTradeHighlights(entryId, otherEntryId);
            const entries = useCollectionStore.getState().entries;
            const a = entries.find((e) => e.id === entryId);
            const b = entries.find((e) => e.id === otherEntryId);
            if (a && b) {
                detail.patchItem(entryId, { highlightRank: a.tradeHighlightRank });
                detail.patchItem(otherEntryId, { highlightRank: b.tradeHighlightRank });
            }
            router.refresh();
        } catch {
            // Store displays its own error toast and rolls back.
        }
    };

    const renderRow = (item: (typeof detail.items)[number]) => {
        const isGraded =
            item.condition === CardCondition.graded && item.gradingCompany && item.grade;
        const match = tradeMatches.byItemId.get(item.id);
        const isHighlighted = item.highlightRank != null;
        const canStar = isOwner && item.tradeStatus !== TradeStatus.NONE;
        const canEdit = isOwner && item.isChase !== true;
        const isEditingThis = expandedEditId === item.id;

        const openDetail = (event: React.MouseEvent<HTMLAnchorElement>) => {
            event.preventDefault();
            detail.open(item.id, item.section);
        };

        return (
            <article
                key={item.id}
                className={`rounded-xl border bg-card p-3 shadow-sm ${
                    match
                        ? 'border-emerald-500/45 ring-1 ring-emerald-500/20'
                        : isHighlighted
                          ? 'border-amber-500/45'
                          : 'border-border'
                } ${isEditingThis ? 'sm:col-span-2 lg:col-span-4' : ''}`}
            >
                <div className='flex gap-3'>
                <Link
                    href={`/cards/${encodeURIComponent(item.cardId)}`}
                    onClick={openDetail}
                    className='relative aspect-[2.5/3.5] h-24 w-auto shrink-0 overflow-hidden rounded border border-border bg-muted'
                >
                    <ResilientImage
                        loader={r2ImageLoader}
                        src={item.imageKey}
                        alt={item.cardName}
                        fill
                        sizes='96px'
                        className='object-cover'
                    />
                </Link>

                <div className='flex min-w-0 flex-1 flex-col gap-1'>
                    <div className='flex items-start justify-between gap-1'>
                        <Link
                            href={`/cards/${encodeURIComponent(item.cardId)}`}
                            onClick={openDetail}
                            className='truncate text-sm font-semibold text-foreground hover:underline'
                        >
                            {item.cardName}
                        </Link>
                        <div className='flex shrink-0 items-center gap-0.5'>
                            {canEdit && (
                                <button
                                    type='button'
                                    onClick={() =>
                                        setExpandedEditId(isEditingThis ? null : item.id)
                                    }
                                    aria-expanded={isEditingThis}
                                    aria-label={`Edit ${item.cardName} listing`}
                                    title='Edit listing inline'
                                    className='rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground'
                                >
                                    <Pencil className='h-3.5 w-3.5' aria-hidden='true' />
                                </button>
                            )}
                            {canStar && (
                            <button
                                type='button'
                                onClick={() => void handleToggleStar(item.id, !isHighlighted)}
                                aria-pressed={isHighlighted}
                                aria-label={
                                    isHighlighted
                                        ? 'Remove from highlighted Trade cards'
                                        : 'Highlight to top of Trade list'
                                }
                                title={
                                    isHighlighted
                                        ? 'Highlighted — shows first on your Trade list'
                                        : 'Highlight to show first on your Trade list'
                                }
                                className='shrink-0 rounded p-0.5 transition-colors hover:bg-muted'
                            >
                                <Star
                                    className={`h-3.5 w-3.5 ${
                                        isHighlighted
                                            ? 'fill-amber-400 text-amber-500'
                                            : 'text-muted-foreground'
                                    }`}
                                    aria-hidden='true'
                                />
                            </button>
                        )}
                        {!canStar && isHighlighted && (
                            <Star
                                role='img'
                                aria-label='Highlighted by owner'
                                className='h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-500'
                            />
                        )}
                        </div>
                    </div>
                    <p className='truncate text-xs text-muted-foreground'>
                        {item.setName} #{item.cardNumber}
                    </p>

                    <div className='flex flex-wrap items-center gap-1 pt-0.5'>
                        <span className='rounded border border-border bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium text-foreground'>
                            {VARIANT_SHORT_LABELS[item.variant ?? CardVariant.Normal]}
                        </span>
                        {isGraded ? (
                            <span
                                className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${getGradePillClassName(item.gradingCompany!, item.grade!)}`}
                            >
                                {formatGradeBadge(item.gradingCompany!, item.grade!)}
                            </span>
                        ) : (
                            <span className='rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted-foreground'>
                                Raw NM
                            </span>
                        )}
                        <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getTradeStatusPillClasses(item.tradeStatus)}`}
                        >
                            {TRADE_STATUS_BADGE_LABELS[item.tradeStatus]}
                        </span>
                    </div>

                    {match && (
                        <div className='pt-0.5'>
                            <TradeMatchBadge kind='want' quality={match.quality} compact />
                        </div>
                    )}

                    {item.tradeNote && (
                        <p className='line-clamp-2 text-[11px] text-muted-foreground'>
                            {item.tradeNote}
                        </p>
                    )}

                    <div className='mt-auto flex flex-wrap items-baseline justify-between gap-x-2 pt-1 text-xs'>
                        {item.askingPrice !== null ? (
                            <span className='font-semibold tabular-nums text-foreground'>
                                Ask {formatPrice(item.askingPrice)}
                            </span>
                        ) : (
                            <span className='text-[11px] text-muted-foreground'>Open to offers</span>
                        )}
                        {item.marketPrice !== null ? (
                            <span className='tabular-nums text-[11px] text-muted-foreground'>
                                Mkt {formatPrice(item.marketPrice)}
                            </span>
                        ) : (
                            <span className='text-[11px] text-muted-foreground'>
                                {item.condition === CardCondition.graded
                                    ? 'Unpriced slab'
                                    : 'No market data'}
                            </span>
                        )}
                    </div>
                </div>
                </div>

                {canEdit && isEditingThis && (
                    <div className='mt-3 border-t border-border/60 pt-2'>
                        <CollectionEntryEditPanel key={item.id} item={item} />
                        <div className='mt-2 flex justify-end'>
                            <button
                                type='button'
                                onClick={() => {
                                    setExpandedEditId(null);
                                    router.refresh();
                                }}
                                className='rounded-md border border-border bg-card px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted'
                            >
                                Done
                            </button>
                        </div>
                    </div>
                )}
            </article>
        );
    };

    if (items.length === 0) {
        return (
            <div className='rounded-xl border border-dashed border-border bg-card/40 px-6 py-12 text-center'>
                <p className='text-sm text-muted-foreground'>
                    No cards are currently listed For Trade or For Sale.
                </p>
            </div>
        );
    }

    const ownerHandle = ownerDisplayUsername ? `@${ownerDisplayUsername}` : 'This collector';
    const showHighlightsSection = highlightedItems.length > 0;
    const showRemainingSection = remainingItems.length > 0;

    return (
        <div className='space-y-4'>
            {isSignedInVisitor && tradeMatches.matchedItemCount > 0 && (
                <TradeMatchBanner
                    messages={[
                        `${ownerHandle} has ${tradeMatches.matchedItemCount} ${
                            tradeMatches.matchedItemCount === 1 ? 'card' : 'cards'
                        } from your Wishlist marked For Trade / Sale.`
                    ]}
                    matchCount={tradeMatches.matchedItemCount}
                    matchesOnly={effectiveMatchesOnly}
                    onToggleMatchesOnly={() => setMatchesOnly((prev) => !prev)}
                />
            )}

            <div className='flex flex-wrap items-center gap-2' role='group' aria-label='Filter trade list'>
                {TRADE_FILTERS.map((opt) => {
                    const active = filter === opt.value;
                    return (
                        <button
                            key={opt.value}
                            type='button'
                            aria-pressed={active}
                            onClick={() => setFilter(opt.value)}
                            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                                active
                                    ? 'border-primary bg-primary text-primary-foreground'
                                    : 'border-border bg-card text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            {opt.label}
                        </button>
                    );
                })}
                <div className='ml-auto flex items-center gap-2'>
                    <Select value={sort} onValueChange={(v) => setSort(v as TradeSort)}>
                        <SelectTrigger
                            aria-label='Sort trade list'
                            className='h-7 w-[160px] border-border bg-card text-xs'
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {TRADE_SORTS.map((opt) => (
                                <SelectItem key={opt.value} value={opt.value} className='text-xs'>
                                    {opt.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <span className='text-xs tabular-nums text-muted-foreground'>
                        {filtered.length} {filtered.length === 1 ? 'card' : 'cards'}
                    </span>
                </div>
            </div>

            {filtered.length === 0 ? (
                <p className='py-8 text-center text-sm text-muted-foreground'>
                    No cards match this filter.
                </p>
            ) : (
                <>
                    {showHighlightsSection && (
                        <section aria-labelledby='trade-highlights-heading' className='space-y-3'>
                            <h3
                                id='trade-highlights-heading'
                                className='inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground'
                            >
                                <Star
                                    className='h-3.5 w-3.5 fill-amber-400 text-amber-500'
                                    aria-hidden='true'
                                />
                                Highlights
                                <span className='tabular-nums text-foreground'>
                                    ({highlightedItems.length})
                                </span>
                            </h3>
                            <TradeHighlightReorder
                                enabled={isOwner}
                                onSwap={(a, b) => void handleSwapHighlights(a, b)}
                            >
                                <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4'>
                                    {highlightedItems.map((item) => (
                                        <HighlightReorderRow
                                            key={item.id}
                                            entryId={item.id}
                                            label={item.cardName}
                                            disabled={!isOwner}
                                            className={
                                                expandedEditId === item.id
                                                    ? 'sm:col-span-2 lg:col-span-4'
                                                    : undefined
                                            }
                                        >
                                            {renderRow(item)}
                                        </HighlightReorderRow>
                                    ))}
                                </div>
                            </TradeHighlightReorder>
                        </section>
                    )}

                    {showHighlightsSection && showRemainingSection && (
                        <hr className='border-border/70' />
                    )}

                    {showRemainingSection && (
                        <section aria-labelledby='trade-listings-heading' className='space-y-3'>
                            {showHighlightsSection && (
                                <h3
                                    id='trade-listings-heading'
                                    className='inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground'
                                >
                                    More listings
                                    <span className='tabular-nums text-foreground'>
                                        ({remainingItems.length})
                                    </span>
                                </h3>
                            )}
                            <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4'>
                                {remainingItems.map(renderRow)}
                            </div>
                        </section>
                    )}
                </>
            )}

            <CollectionEntryDetailModal
                isOpen={detail.isOpen}
                onClose={detail.close}
                item={detail.activeItem}
                isOwner={isOwner}
                onItemPatched={detail.patchItem}
                onEdited={() => router.refresh()}
                onPrev={detail.goPrev}
                onNext={detail.goNext}
                canPrev={detail.canPrev}
                canNext={detail.canNext}
                position={detail.position}
                count={detail.count}
                owner={
                    ownerDisplayUsername
                        ? {
                              username: ownerDisplayUsername,
                              displayUsername: ownerDisplayUsername,
                              socialHandles: ownerSocialHandles
                          }
                        : undefined
                }
                tradeMatch={
                    detail.activeItem
                        ? (() => {
                              const m = tradeMatches.byItemId.get(detail.activeItem!.id);
                              return m
                                  ? {
                                        kind: 'want' as const,
                                        quality: m.quality,
                                        label:
                                            m.quality === 'exact'
                                                ? 'On your Wishlist · Exact match'
                                                : 'On your Wishlist'
                                    }
                                  : null;
                          })()
                        : null
                }
            />
        </div>
    );
}

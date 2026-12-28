'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    Bookmark,
    CheckCircle2,
    Pencil,
    Search,
    Tag,
    Trash2,
    X
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue
} from '@/src/components/ui/select';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import { useAuthSession } from '@/src/providers/SessionProvider';
import { FrontendWishlistItem, useWishlistStore } from '@/src/lib/store/wishlistStore';
import { useCardStore } from '@/src/lib/store/cardStore';
import { useMarketStore } from '@/src/lib/store/marketStore';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { CardCondition, WishlistIntent } from '@/prisma/generated/enums';
import {
    buildAcquireDefaultsFromWishlistItem,
    computeWishlistSummary,
    filterAndSortWishlistRows,
    formatWishlistSpecLabel,
    isAtOrBelowTargetPrice,
    resolveWishlistItemMarketValue,
    WISHLIST_INTENT_SHORT_LABELS,
    WishlistDisplayRow,
    WishlistSortBy
} from '@/src/shared-types/wishlist';
import { AddToCollectionModal } from '@/src/components/portfolio/AddToCollectionModal';
import { WishlistItemModal } from '@/src/components/wishlist/WishlistItemModal';
import { Skeleton } from '@/src/components/ui/skeleton';
import { toast } from 'sonner';

type SortPreset = 'added-desc' | 'price-desc' | 'price-asc' | 'targetDelta-asc' | 'name-asc';

const INTENT_FILTER_CHIPS: readonly { label: string; value: WishlistIntent | 'ALL' }[] = [
    { label: 'All', value: 'ALL' },
    { label: 'WTB', value: WishlistIntent.WANT_TO_BUY },
    { label: 'WTT', value: WishlistIntent.WANT_TO_TRADE }
];

function getIntentBadgeClasses(intent: WishlistIntent): string {
    switch (intent) {
        case WishlistIntent.WANT_TO_BUY:
            return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400';
        case WishlistIntent.WANT_TO_TRADE:
            return 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400';
        case WishlistIntent.WTB_OR_WTT:
            return 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-400';
        case WishlistIntent.NONE:
        default:
            return 'border-border bg-muted/60 text-muted-foreground';
    }
}

function WishlistSkeleton() {
    return (
        <div className='animate-pulse space-y-6'>
            <div className='grid grid-cols-1 divide-y divide-border rounded-xl border border-border bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0'>
                <div className='p-5'>
                    <Skeleton className='mb-2 h-4 w-24' />
                    <Skeleton className='h-7 w-36' />
                </div>
                <div className='p-5'>
                    <Skeleton className='mb-2 h-4 w-28' />
                    <Skeleton className='h-7 w-32' />
                </div>
                <div className='p-5'>
                    <Skeleton className='mb-2 h-4 w-28' />
                    <Skeleton className='h-7 w-24' />
                </div>
            </div>
            <div className='grid grid-cols-1 gap-3 xl:grid-cols-2'>
                {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className='h-32 rounded-xl' />
                ))}
            </div>
        </div>
    );
}

export function WishlistPageView() {
    const router = useRouter();
    const { data: session, isPending: isAuthPending } = useAuthSession();

    const items = useWishlistStore((s) => s.items);
    const status = useWishlistStore((s) => s.status);
    const initialize = useWishlistStore((s) => s.initialize);
    const removeItem = useWishlistStore((s) => s.removeItem);

    const cardMap = useCardStore((s) => s.cardMap);
    const names = useCardStore((s) => s.names);
    const sets = useCardStore((s) => s.sets);
    const prices = useMarketStore((s) => s.prices);
    const formatPrice = useFormatPrice();

    const [search, setSearch] = useState('');
    const [setId, setSetId] = useState('ALL');
    const [intentFilter, setIntentFilter] = useState<WishlistIntent | 'ALL'>('ALL');
    const [dealsOnly, setDealsOnly] = useState(false);
    const [sortPreset, setSortPreset] = useState<SortPreset>('added-desc');

    const [editingRow, setEditingRow] = useState<{
        item: FrontendWishlistItem;
        cardName: string;
    } | null>(null);
    const [acquiringRow, setAcquiringRow] = useState<{
        item: FrontendWishlistItem;
        cardName: string;
    } | null>(null);

    useEffect(() => {
        if (!isAuthPending && !session) {
            router.push('/sign-in');
        }
    }, [session, isAuthPending, router]);

    useEffect(() => {
        if (session?.user?.id) {
            void initialize(session.user.id);
        }
    }, [session?.user?.id, initialize]);

    const itemById = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);

    // Join wishlist items against local 21k card index + live market prices
    const { displayRows, availableSets } = useMemo(() => {
        const rows: WishlistDisplayRow[] = [];
        const setsMap = new Map<string, { id: string; name: string; releaseDate: string }>();

        for (const item of items) {
            const localCard = cardMap.get(item.cardId);
            if (!localCard) continue;

            const cardName = names[localCard.n] ?? item.cardId;
            const setInfo = sets[localCard.s];
            const rowSetId = setInfo?.id ?? '';
            const rowSetName = setInfo?.name ?? 'Unknown Set';
            const printedTotal = setInfo?.printedTotal ?? 0;

            if (setInfo) {
                setsMap.set(setInfo.id, {
                    id: setInfo.id,
                    name: setInfo.name,
                    releaseDate: setInfo.releaseDate
                });
            }

            const cardPrices = prices[item.cardId];
            const marketPrice = resolveWishlistItemMarketValue(item, cardPrices);
            const isAtTarget = isAtOrBelowTargetPrice(item, marketPrice);
            const targetDelta =
                marketPrice !== null && item.targetPrice !== null
                    ? marketPrice - item.targetPrice
                    : null;

            rows.push({
                id: item.id,
                cardId: item.cardId,
                cardName,
                setId: rowSetId,
                setName: rowSetName,
                cardNumber: localCard.num,
                printedTotal,
                imageKey: localCard.img ?? `cards/${item.cardId}`,
                desiredVariant: item.desiredVariant,
                desiredCondition: item.desiredCondition,
                desiredGradingCompany: item.desiredGradingCompany,
                desiredGrade: item.desiredGrade,
                intent: item.intent,
                targetPrice: item.targetPrice,
                note: item.note,
                createdAt: new Date(item.createdAt),
                marketPrice,
                isAtTarget,
                targetDelta
            });
        }

        const sortedSets = Array.from(setsMap.values()).sort(
            (a, b) => new Date(b.releaseDate).getTime() - new Date(a.releaseDate).getTime()
        );

        return { displayRows: rows, availableSets: sortedSets };
    }, [items, cardMap, names, sets, prices]);

    const summary = useMemo(() => computeWishlistSummary(displayRows), [displayRows]);

    const filteredRows = useMemo(() => {
        const [sortBy, sortOrder] = sortPreset.split('-') as [WishlistSortBy, 'asc' | 'desc'];
        return filterAndSortWishlistRows(displayRows, {
            search,
            setId,
            intent: intentFilter,
            dealsOnly,
            sortBy,
            sortOrder
        });
    }, [displayRows, search, setId, intentFilter, dealsOnly, sortPreset]);

    const acquireDefaults = useMemo(() => {
        if (!acquiringRow) return null;
        const localCard = cardMap.get(acquiringRow.item.cardId);
        const cardPrices = prices[acquiringRow.item.cardId];
        return buildAcquireDefaultsFromWishlistItem(acquiringRow.item, localCard, cardPrices);
    }, [acquiringRow, cardMap, prices]);

    const hasActiveFilters =
        search.trim().length > 0 || setId !== 'ALL' || intentFilter !== 'ALL' || dealsOnly;

    const clearFilters = () => {
        setSearch('');
        setSetId('ALL');
        setIntentFilter('ALL');
        setDealsOnly(false);
    };

    const handleRemove = async (id: string) => {
        await removeItem(id);
        toast.success('Removed from wishlist');
    };

    const isLoading =
        ((status === 'loading' || status === 'idle') && items.length === 0) ||
        (items.length > 0 && cardMap.size === 0);
    if (isLoading) {
        return <WishlistSkeleton />;
    }

    if (!isAuthPending && !session) return null;

    if (items.length === 0) {
        return (
            <div className='flex min-h-[320px] flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-border bg-card/40 px-6 text-center'>
                <div className='flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card text-muted-foreground'>
                    <Bookmark className='h-5 w-5' />
                </div>
                <div className='max-w-sm space-y-1'>
                    <h2 className='text-lg font-semibold text-foreground'>
                        Your wishlist is empty
                    </h2>
                    <p className='text-sm text-muted-foreground'>
                        Save cards you are hunting, tag Want to Buy or Want to Trade, and track
                        target prices from any card page or browse grid.
                    </p>
                </div>
                <Button asChild size='sm'>
                    <Link href='/cards'>Browse cards</Link>
                </Button>
            </div>
        );
    }

    return (
        <div className='space-y-6'>
            {/* Unified 3-column summary strip */}
            <section
                aria-label='Wishlist summary'
                className='grid grid-cols-1 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-sm sm:grid-cols-3 sm:divide-x sm:divide-y-0'
            >
                <div className='flex flex-col justify-center gap-1 p-4 sm:p-5'>
                    <span className='text-xs font-medium text-muted-foreground'>Saved items</span>
                    <div className='flex flex-wrap items-baseline gap-x-2 gap-y-0.5'>
                        <span className='text-2xl font-bold tabular-nums text-foreground'>
                            {summary.totalEntries}{' '}
                            {summary.totalEntries === 1 ? 'entry' : 'entries'}
                        </span>
                        <span className='text-xs tabular-nums text-muted-foreground'>
                            across {summary.uniqueCards}{' '}
                            {summary.uniqueCards === 1 ? 'card' : 'cards'}
                        </span>
                    </div>
                </div>

                <div className='flex flex-col justify-center gap-1 p-4 sm:p-5'>
                    <span className='text-xs font-medium text-muted-foreground'>
                        Est. raw market
                    </span>
                    <div className='flex flex-wrap items-baseline gap-x-2 gap-y-0.5'>
                        <span className='text-2xl font-bold tabular-nums text-foreground'>
                            {formatPrice(summary.estimatedRawTotal)}
                        </span>
                        {summary.gradedCount > 0 && (
                            <span className='rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium tabular-nums text-muted-foreground'>
                                + {summary.gradedCount} graded
                            </span>
                        )}
                    </div>
                </div>

                <button
                    type='button'
                    aria-pressed={dealsOnly}
                    aria-label='At / below target'
                    onClick={() => setDealsOnly((prev) => !prev)}
                    className={`group flex flex-col justify-center gap-1 p-4 text-left transition-colors sm:p-5 ${
                        dealsOnly
                            ? 'bg-emerald-500/10 ring-1 ring-inset ring-emerald-500/40'
                            : 'hover:bg-accent/50'
                    }`}
                >
                    <div className='flex items-center justify-between gap-2'>
                        <span className='flex items-center gap-1.5 text-xs font-medium text-muted-foreground'>
                            <Tag className='h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400' />
                            <span>At / below target</span>
                        </span>
                        <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                dealsOnly
                                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-black'
                                    : 'bg-muted text-muted-foreground group-hover:text-foreground'
                            }`}
                        >
                            {dealsOnly ? 'Filtering deals' : 'Filter deals'}
                        </span>
                    </div>
                    <div className='flex items-baseline gap-2'>
                        <span
                            className={`text-2xl font-bold tabular-nums ${
                                summary.atTargetCount > 0
                                    ? 'text-trend-up'
                                    : 'text-muted-foreground'
                            }`}
                        >
                            {summary.atTargetCount}
                        </span>
                        <span className='text-xs text-muted-foreground'>
                            {summary.atTargetCount === 1 ? 'deal ready' : 'deals ready'}
                        </span>
                    </div>
                </button>
            </section>

            {/* Filter & Sort Toolbar */}
            <div className='flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between'>
                <div className='flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center'>
                    <div className='relative flex-1 sm:max-w-xs'>
                        <Search className='pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground' />
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder='Search card, set, or note…'
                            aria-label='Search wishlist'
                            className='h-9 pl-8 pr-8 text-sm'
                        />
                        {search && (
                            <button
                                type='button'
                                aria-label='Clear search'
                                onClick={() => setSearch('')}
                                className='absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground'
                            >
                                <X className='h-3.5 w-3.5' />
                            </button>
                        )}
                    </div>

                    {availableSets.length > 1 && (
                        <Select value={setId} onValueChange={setSetId}>
                            <SelectTrigger
                                aria-label='Filter by set'
                                className='h-9 w-full text-sm sm:w-48'
                            >
                                <SelectValue placeholder='All sets' />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value='ALL'>All sets</SelectItem>
                                {availableSets.map((s) => (
                                    <SelectItem key={s.id} value={s.id}>
                                        {s.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )}

                    <div
                        role='group'
                        aria-label='Filter by intent'
                        className='inline-flex items-center gap-1 rounded-lg border border-border bg-background p-0.5'
                    >
                        {INTENT_FILTER_CHIPS.map((chip) => {
                            const active = intentFilter === chip.value;
                            return (
                                <button
                                    key={chip.value}
                                    type='button'
                                    aria-pressed={active}
                                    onClick={() => setIntentFilter(chip.value)}
                                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                                        active
                                            ? 'bg-primary text-primary-foreground'
                                            : 'text-muted-foreground hover:text-foreground'
                                    }`}
                                >
                                    {chip.label}
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className='flex items-center justify-between gap-2 sm:justify-end'>
                    {hasActiveFilters && (
                        <Button
                            type='button'
                            variant='ghost'
                            size='sm'
                            onClick={clearFilters}
                            className='h-9 px-2.5 text-xs text-muted-foreground'
                        >
                            Clear filters
                        </Button>
                    )}

                    <Select
                        value={sortPreset}
                        onValueChange={(v) => setSortPreset(v as SortPreset)}
                    >
                        <SelectTrigger aria-label='Sort wishlist' className='h-9 w-48 text-sm'>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value='added-desc'>Recently added</SelectItem>
                            <SelectItem value='targetDelta-asc'>Closest to target</SelectItem>
                            <SelectItem value='price-desc'>Market: high to low</SelectItem>
                            <SelectItem value='price-asc'>Market: low to high</SelectItem>
                            <SelectItem value='name-asc'>Name A–Z</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
            </div>

            {/* Filtered Results */}
            {filteredRows.length === 0 ? (
                <div className='flex h-52 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card/40 px-4 text-center'>
                    <p className='text-sm font-medium text-foreground'>
                        No wishlist entries match these filters
                    </p>
                    <Button type='button' variant='outline' size='sm' onClick={clearFilters}>
                        Clear filters
                    </Button>
                </div>
            ) : (
                <div className='space-y-3'>
                    <p className='text-xs font-medium tabular-nums text-muted-foreground'>
                        Showing {filteredRows.length} of {displayRows.length}{' '}
                        {displayRows.length === 1 ? 'entry' : 'entries'}
                    </p>

                    <div className='grid grid-cols-1 gap-3 xl:grid-cols-2'>
                        {filteredRows.map((row) => {
                            const rawItem = itemById.get(row.id);
                            const cardHref = `/cards/${encodeURIComponent(row.cardId)}`;
                            const isGraded = row.desiredCondition === CardCondition.graded;

                            return (
                                <article
                                    key={row.id}
                                    className={`flex gap-3.5 rounded-xl border bg-card p-3.5 shadow-sm transition-colors ${
                                        row.isAtTarget
                                            ? 'border-emerald-500/40'
                                            : 'border-border'
                                    }`}
                                >
                                    {/* Card Thumbnail */}
                                    <Link
                                        href={cardHref}
                                        prefetch={false}
                                        className='relative aspect-[2.5/3.5] w-16 shrink-0 overflow-hidden rounded-md border border-border/60 bg-muted sm:w-[76px]'
                                    >
                                        <ResilientImage
                                            loader={r2ImageLoader}
                                            src={row.imageKey}
                                            alt={row.cardName}
                                            fill
                                            sizes='80px'
                                            className='object-cover'
                                        />
                                    </Link>

                                    {/* Card Details & Actions */}
                                    <div className='flex min-w-0 flex-1 flex-col justify-between gap-2'>
                                        <div className='space-y-1'>
                                            <div className='flex flex-wrap items-start justify-between gap-2'>
                                                <div className='min-w-0'>
                                                    <Link
                                                        href={cardHref}
                                                        prefetch={false}
                                                        className='block truncate text-sm font-semibold text-foreground hover:underline sm:text-base'
                                                    >
                                                        {row.cardName}
                                                    </Link>
                                                    <p className='truncate text-xs text-muted-foreground'>
                                                        {row.setName} #{row.cardNumber}
                                                        {row.printedTotal > 0
                                                            ? `/${row.printedTotal}`
                                                            : ''}{' '}
                                                        · {formatWishlistSpecLabel(row)}
                                                    </p>
                                                </div>

                                                <div className='flex shrink-0 flex-wrap items-center gap-1.5'>
                                                    {row.intent !== WishlistIntent.NONE && (
                                                        <span
                                                            className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${getIntentBadgeClasses(row.intent)}`}
                                                        >
                                                            {
                                                                WISHLIST_INTENT_SHORT_LABELS[
                                                                    row.intent
                                                                ]
                                                            }
                                                        </span>
                                                    )}
                                                    {row.isAtTarget && (
                                                        <span className='badge-trend-up inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums'>
                                                            At target
                                                            {row.targetDelta !== null &&
                                                            row.targetDelta < 0
                                                                ? ` (${formatPrice(Math.abs(row.targetDelta))} under)`
                                                                : ''}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Pricing comparison line */}
                                            <div className='flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-xs'>
                                                <div className='flex items-baseline gap-1'>
                                                    <span className='text-muted-foreground'>
                                                        Market:
                                                    </span>
                                                    <span className='font-semibold tabular-nums text-foreground'>
                                                        {isGraded
                                                            ? 'Manual (graded)'
                                                            : row.marketPrice !== null
                                                              ? formatPrice(row.marketPrice)
                                                              : 'N/A'}
                                                    </span>
                                                </div>

                                                {row.targetPrice !== null && (
                                                    <div className='flex items-baseline gap-1'>
                                                        <span className='text-muted-foreground'>
                                                            Target:
                                                        </span>
                                                        <span className='font-semibold tabular-nums text-foreground'>
                                                            {formatPrice(row.targetPrice)}
                                                        </span>
                                                    </div>
                                                )}
                                            </div>

                                            {row.note && (
                                                <p className='line-clamp-2 text-xs text-muted-foreground'>
                                                    {row.note}
                                                </p>
                                            )}
                                        </div>

                                        {/* Action strip */}
                                        <div className='flex items-center justify-between gap-2 border-t border-border/60 pt-2'>
                                            <Button
                                                type='button'
                                                size='sm'
                                                variant='default'
                                                className='h-7 gap-1.5 px-2.5 text-xs'
                                                onClick={() => {
                                                    if (!rawItem) return;
                                                    setAcquiringRow({
                                                        item: rawItem,
                                                        cardName: row.cardName
                                                    });
                                                }}
                                            >
                                                <CheckCircle2 className='h-3.5 w-3.5' />
                                                <span>Got it!</span>
                                            </Button>

                                            <div className='flex items-center gap-1'>
                                                <Button
                                                    type='button'
                                                    variant='ghost'
                                                    size='icon'
                                                    className='h-7 w-7 text-muted-foreground hover:text-foreground'
                                                    aria-label='Edit wishlist entry'
                                                    onClick={() => {
                                                        if (!rawItem) return;
                                                        setEditingRow({
                                                            item: rawItem,
                                                            cardName: row.cardName
                                                        });
                                                    }}
                                                >
                                                    <Pencil className='h-3.5 w-3.5' />
                                                </Button>

                                                <Button
                                                    type='button'
                                                    variant='ghost'
                                                    size='icon'
                                                    className='h-7 w-7 text-muted-foreground hover:text-destructive'
                                                    aria-label='Remove wishlist entry'
                                                    onClick={() => void handleRemove(row.id)}
                                                >
                                                    <Trash2 className='h-3.5 w-3.5' />
                                                </Button>
                                            </div>
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Edit Wishlist Entry Modal */}
            {editingRow && (
                <WishlistItemModal
                    isOpen
                    onClose={() => setEditingRow(null)}
                    cardId={editingRow.item.cardId}
                    cardName={editingRow.cardName}
                    mode='edit'
                    editingItem={editingRow.item}
                />
            )}

            {/* 1-Tap "Got it!" Move-to-Collection Modal */}
            {acquiringRow && acquireDefaults && (
                <AddToCollectionModal
                    isOpen
                    onClose={() => setAcquiringRow(null)}
                    cardId={acquiringRow.item.cardId}
                    cardName={acquiringRow.cardName}
                    initialVariant={acquireDefaults.variant}
                    initialCondition={acquireDefaults.condition}
                    initialGradingCompany={acquireDefaults.gradingCompany}
                    initialGrade={acquireDefaults.grade}
                    initialPurchasePrice={acquireDefaults.purchasePrice}
                    sourceWishlistItemId={acquiringRow.item.id}
                />
            )}
        </div>
    );
}

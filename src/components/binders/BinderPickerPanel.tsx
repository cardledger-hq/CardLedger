'use client';

import { forwardRef, HTMLAttributes, useEffect, useMemo, useRef, useState } from 'react';
import { VirtuosoGrid, VirtuosoGridHandle, VirtuosoGridProps } from 'react-virtuoso';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { Bookmark, Check, Plus, Search, Sparkles, Trash2, X } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/src/components/ui/tabs';
import {
    CardCondition,
    CardVariant,
    GradingCompany,
    TradeStatus,
    WishlistIntent
} from '@/prisma/generated/enums';
import { FrontendCollectionEntry } from '@/src/lib/store/collectionStore';
import { FrontendBinderEntry } from '@/src/lib/store/binderStore';
import { useWishlistStore } from '@/src/lib/store/wishlistStore';
import { useCardStore } from '@/src/lib/store/cardStore';
import { NormalizedCard } from '@/src/shared-types/card-index';
import { formatGradeBadge, getGradePillClassName } from '@/src/shared-types/grading';
import {
    formatWishlistSpecLabel,
    matchesAvailabilityFilter,
    TRADE_STATUS_BADGE_LABELS,
    VARIANT_SHORT_LABELS,
    WISHLIST_INTENT_SHORT_LABELS
} from '@/src/shared-types/wishlist';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import { BinderSetFilter } from './BinderSetFilter';

const PickerGridList = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
    ({ children, ...props }, ref) => (
        <div ref={ref} {...props} className='grid grid-cols-2 gap-2 p-2.5'>
            {children}
        </div>
    )
);
PickerGridList.displayName = 'PickerGridList';

const PickerGridItem = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>((props, ref) => (
    <div ref={ref} {...props} className='w-full min-w-0' />
));
PickerGridItem.displayName = 'PickerGridItem';

const pickerGridComponents: VirtuosoGridProps<unknown, undefined>['components'] = {
    List: PickerGridList,
    Item: PickerGridItem
};

export interface ChaseSlotDefaults {
    desiredVariant?: CardVariant | null;
    desiredCondition?: CardCondition | null;
    desiredGradingCompany?: GradingCompany | null;
    desiredGrade?: string | null;
    note?: string | null;
}

export type BinderPickerDragData =
    | {
          type: 'collection-copy';
          collectionEntryId: string;
          cardId: string;
          cardName: string;
          imageKey: string;
      }
    | {
          type: 'catalog-chase';
          cardId: string;
          cardName: string;
          imageKey: string;
      }
    | {
          type: 'wishlist-chase';
          wishlistItemId: string;
          cardId: string;
          cardName: string;
          imageKey: string;
          chaseDefaults: ChaseSlotDefaults;
      };

export interface BinderPickerPanelProps {
    binderId: string;
    binderEntries: readonly FrontendBinderEntry[];
    collectionEntries: readonly FrontendCollectionEntry[];
    /** When opened from an empty pocket `+`, 1-tap adds target this exact slot. */
    targetedSlotIndex?: number | null;
    onClearTargetSlot?: () => void;
    onAddCollectionCopy: (collectionEntryId: string, slotIndex?: number) => void | Promise<void>;
    onAddChaseCard: (
        cardId: string,
        slotIndex?: number,
        chaseDefaults?: ChaseSlotDefaults
    ) => void | Promise<void>;
    /** True while dragging an existing binder card from the spread so users can drop here to remove. */
    isDraggingBinderCard?: boolean;
    /** Disable dragging inside mobile bottom drawer so list scrolling stays fluid. */
    enableDrag?: boolean;
    onClose?: () => void;
}

function DraggableTile({
    id,
    data,
    disabled,
    children
}: {
    id: string;
    data: BinderPickerDragData;
    disabled?: boolean;
    children: React.ReactNode;
}) {
    const { listeners, setNodeRef, isDragging } = useDraggable({
        id,
        data,
        disabled
    });

    return (
        <div
            ref={setNodeRef}
            {...listeners}
            className={`${isDragging ? 'opacity-40' : ''} ${
                disabled ? '' : 'cursor-grab touch-none active:cursor-grabbing'
            }`}
        >
            {children}
        </div>
    );
}

export function BinderPickerPanel({
    binderId: _binderId,
    binderEntries,
    collectionEntries,
    targetedSlotIndex = null,
    onClearTargetSlot,
    onAddCollectionCopy,
    onAddChaseCard,
    isDraggingBinderCard = false,
    enableDrag = true,
    onClose
}: BinderPickerPanelProps) {
    const cardMap = useCardStore((s) => s.cardMap);
    const cards = useCardStore((s) => s.cards);
    const names = useCardStore((s) => s.names);
    const sets = useCardStore((s) => s.sets);
    const setIndex = useCardStore((s) => s.setIndex);
    const ufInstance = useCardStore((s) => s.ufInstance);
    const searchHaystack = useCardStore((s) => s.searchHaystack);
    const wishlistItems = useWishlistStore((s) => s.items);

    const { setNodeRef: setRemoveDropRef, isOver: isOverRemove } = useDroppable({
        id: 'binder-remove-picker',
        data: { type: 'remove-zone' },
        disabled: !enableDrag
    });

    const [activeTab, setActiveTab] = useState<'collection' | 'wishlist' | 'catalog'>('collection');
    const [collectionSearch, setCollectionSearch] = useState('');
    const [collectionSetId, setCollectionSetId] = useState('ALL');
    const [availabilityFilter, setAvailabilityFilter] = useState<'ALL' | 'available' | TradeStatus>(
        'ALL'
    );
    const [wishlistSearch, setWishlistSearch] = useState('');
    const [catalogSearch, setCatalogSearch] = useState('');
    const [catalogSetId, setCatalogSetId] = useState('ALL');

    const collectionGridRef = useRef<VirtuosoGridHandle | null>(null);
    const wishlistGridRef = useRef<VirtuosoGridHandle | null>(null);
    const catalogGridRef = useRef<VirtuosoGridHandle | null>(null);

    const collectionSetIds = useMemo(() => {
        const ids = new Set<string>();
        for (const entry of collectionEntries) {
            const card = cardMap.get(entry.cardId);
            const setId = card ? sets[card.s]?.id : undefined;
            if (setId) ids.add(setId);
        }
        return ids;
    }, [collectionEntries, cardMap, sets]);

    const placedCollectionIds = useMemo(
        () =>
            new Set(
                binderEntries
                    .map((e) => e.collectionEntryId)
                    .filter((id): id is string => id !== null)
            ),
        [binderEntries]
    );

    const chaseCardIdsInBinder = useMemo(
        () =>
            new Set(
                binderEntries
                    .filter((e) => e.collectionEntryId === null && e.cardId !== null)
                    .map((e) => e.cardId as string)
            ),
        [binderEntries]
    );

    const enrichedCollection = useMemo(() => {
        const query = collectionSearch.trim().toLowerCase();
        const rows = [];

        for (const entry of collectionEntries) {
            if (
                availabilityFilter !== 'ALL' &&
                !matchesAvailabilityFilter(entry.tradeStatus, availabilityFilter)
            ) {
                continue;
            }
            const card = cardMap.get(entry.cardId);
            if (!card) continue;
            const setInfo = sets[card.s];
            const setId = setInfo?.id ?? '';
            if (collectionSetId !== 'ALL' && setId !== collectionSetId) {
                continue;
            }
            const cardName = names[card.n] ?? entry.cardId;
            const setName = setInfo?.name ?? 'Unknown Set';

            if (
                query &&
                !cardName.toLowerCase().includes(query) &&
                !setName.toLowerCase().includes(query)
            ) {
                continue;
            }

            rows.push({
                entry,
                cardName,
                setName,
                number: card.num,
                imageKey: card.img ?? `cards/${card.id}`,
                inBinder: placedCollectionIds.has(entry.id)
            });
        }

        return rows;
    }, [
        collectionEntries,
        availabilityFilter,
        collectionSetId,
        collectionSearch,
        cardMap,
        names,
        sets,
        placedCollectionIds
    ]);

    const enrichedWishlist = useMemo(() => {
        const query = wishlistSearch.trim().toLowerCase();
        const rows = [];

        for (const item of wishlistItems) {
            const card = cardMap.get(item.cardId);
            if (!card) continue;
            const cardName = names[card.n] ?? item.cardId;
            const setName = sets[card.s]?.name ?? 'Unknown Set';

            if (
                query &&
                !cardName.toLowerCase().includes(query) &&
                !setName.toLowerCase().includes(query) &&
                !card.num.toLowerCase().includes(query)
            ) {
                continue;
            }

            rows.push({
                item,
                cardName,
                setName,
                number: card.num,
                imageKey: card.img ?? `cards/${card.id}`,
                inChase: chaseCardIdsInBinder.has(item.cardId)
            });
        }

        return rows;
    }, [wishlistItems, wishlistSearch, cardMap, names, sets, chaseCardIdsInBinder]);

    const catalogResults = useMemo(() => {
        const rawQuery = catalogSearch.trim();
        const lowerQuery = rawQuery.toLowerCase();
        const results: Array<{
            id: string;
            name: string;
            setName: string;
            number: string;
            imageKey: string;
        }> = [];

        const pushCard = (card: NormalizedCard) => {
            const setInfo = sets[card.s];
            const setId = setInfo?.id ?? '';
            if (catalogSetId !== 'ALL' && setId !== catalogSetId) {
                return;
            }
            results.push({
                id: card.id,
                name: names[card.n] ?? card.id,
                setName: setInfo?.name ?? '',
                number: card.num,
                imageKey: card.img ?? `cards/${card.id}`
            });
        };

        // Fast path: use CardStore's uFuzzy index when searching with text
        if (rawQuery && ufInstance && searchHaystack && searchHaystack.length > 0 && cards?.length) {
            const [idxs, info, order] = ufInstance.search(searchHaystack, rawQuery);
            if (order && info) {
                for (let i = 0; i < order.length; i++) {
                    const card = cards[info.idx[order[i]]];
                    if (card) pushCard(card);
                }
            } else if (idxs) {
                for (let i = 0; i < idxs.length; i++) {
                    const card = cards[idxs[i]];
                    if (card) pushCard(card);
                }
            }
            return results;
        }

        const pushIfMatch = (card: NonNullable<ReturnType<typeof cardMap.get>>) => {
            const setInfo = sets[card.s];
            const setId = setInfo?.id ?? '';
            if (catalogSetId !== 'ALL' && setId !== catalogSetId) {
                return;
            }
            const name = names[card.n] ?? card.id;
            const setName = setInfo?.name ?? '';
            if (
                lowerQuery &&
                !name.toLowerCase().includes(lowerQuery) &&
                !setName.toLowerCase().includes(lowerQuery) &&
                !card.num.toLowerCase().includes(lowerQuery) &&
                !card.id.toLowerCase().includes(lowerQuery)
            ) {
                return;
            }
            results.push({
                id: card.id,
                name,
                setName,
                number: card.num,
                imageKey: card.img ?? `cards/${card.id}`
            });
        };

        const indexedSetCardIds =
            catalogSetId !== 'ALL' ? setIndex?.get(catalogSetId) : undefined;

        if (indexedSetCardIds && indexedSetCardIds.size > 0) {
            for (const cardId of indexedSetCardIds) {
                const card = cardMap.get(cardId);
                if (card) pushIfMatch(card);
            }
        } else {
            for (const card of cardMap.values()) {
                pushIfMatch(card);
            }
        }

        return results;
    }, [
        catalogSearch,
        catalogSetId,
        cardMap,
        cards,
        names,
        sets,
        setIndex,
        ufInstance,
        searchHaystack
    ]);

    useEffect(() => {
        collectionGridRef.current?.scrollTo({ top: 0 });
    }, [collectionSearch, collectionSetId, availabilityFilter]);

    useEffect(() => {
        wishlistGridRef.current?.scrollTo({ top: 0 });
    }, [wishlistSearch]);

    useEffect(() => {
        catalogGridRef.current?.scrollTo({ top: 0 });
    }, [catalogSearch, catalogSetId]);

    return (
        <div
            ref={setRemoveDropRef}
            data-testid='binder-picker-panel'
            className={`relative flex h-full min-h-0 flex-col rounded-xl border bg-card shadow-sm transition-colors ${
                isDraggingBinderCard
                    ? isOverRemove
                        ? 'border-destructive ring-2 ring-destructive/50'
                        : 'border-dashed border-destructive/50'
                    : 'border-border'
            }`}
        >
            {/* Drop-to-remove overlay when dragging an existing binder card onto the sidebar */}
            {isDraggingBinderCard && (
                <div
                    className={`pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-4 text-center transition-colors ${
                        isOverRemove
                            ? 'border-destructive bg-destructive/20 text-destructive backdrop-blur-[2px]'
                            : 'border-destructive/40 bg-background/70 text-destructive/80 backdrop-blur-[1px]'
                    }`}
                >
                    <Trash2 className='h-6 w-6' aria-hidden='true' />
                    <span className='text-sm font-semibold'>
                        {isOverRemove ? 'Release to remove from binder' : 'Drop here to remove'}
                    </span>
                </div>
            )}

            {/* Header */}
            <div className='flex items-center justify-between border-b border-border px-3 py-2'>
                <div className='min-w-0'>
                    <h2 className='text-sm font-semibold text-foreground'>Add cards</h2>
                    {targetedSlotIndex !== null && (
                        <div className='flex items-center gap-1.5 text-[11px] text-primary'>
                            <span className='font-medium'>
                                Targeting pocket #{targetedSlotIndex + 1}
                            </span>
                            {onClearTargetSlot && (
                                <button
                                    type='button'
                                    onClick={onClearTargetSlot}
                                    className='text-muted-foreground hover:text-foreground hover:underline'
                                >
                                    Clear
                                </button>
                            )}
                        </div>
                    )}
                </div>
                {onClose && (
                    <Button
                        type='button'
                        variant='ghost'
                        size='icon'
                        onClick={onClose}
                        aria-label='Close add cards panel'
                        className='h-7 w-7 text-muted-foreground hover:text-foreground'
                    >
                        <X className='h-4 w-4' aria-hidden='true' />
                    </Button>
                )}
            </div>

            <Tabs
                value={activeTab}
                onValueChange={(v) => setActiveTab(v as 'collection' | 'wishlist' | 'catalog')}
                className='flex min-h-0 flex-1 flex-col'
            >
                <div className='border-b border-border px-2.5 py-2'>
                    <TabsList className='grid w-full grid-cols-3'>
                        <TabsTrigger value='collection' className='px-1.5 text-xs'>
                            Collection
                        </TabsTrigger>
                        <TabsTrigger value='wishlist' className='gap-1 px-1.5 text-xs'>
                            <span>Wishlist</span>
                            {wishlistItems.length > 0 && (
                                <span className='rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums text-muted-foreground'>
                                    {wishlistItems.length}
                                </span>
                            )}
                        </TabsTrigger>
                        <TabsTrigger value='catalog' className='px-1.5 text-xs'>
                            Catalog
                        </TabsTrigger>
                    </TabsList>
                </div>

                {/* MY COLLECTION TAB */}
                <TabsContent
                    value='collection'
                    className='mt-0 flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden'
                >
                    <div className='space-y-2 border-b border-border/60 p-2.5'>
                        <div className='relative'>
                            <Search
                                className='pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground'
                                aria-hidden='true'
                            />
                            <Input
                                value={collectionSearch}
                                onChange={(e) => setCollectionSearch(e.target.value)}
                                placeholder='Search your copies…'
                                aria-label='Search collection copies'
                                className='h-8 bg-background pl-8 text-xs'
                            />
                        </div>

                        <div className='flex items-center gap-1.5'>
                            <div className='flex shrink-0 flex-wrap gap-1'>
                                {(
                                    [
                                        ['ALL', 'All'],
                                        [TradeStatus.FOR_TRADE, 'FT'],
                                        [TradeStatus.FOR_SALE, 'FS']
                                    ] as const
                                ).map(([val, label]) => (
                                    <button
                                        key={val}
                                        type='button'
                                        aria-pressed={availabilityFilter === val}
                                        onClick={() => setAvailabilityFilter(val)}
                                        className={`rounded border px-2 py-0.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                            availabilityFilter === val
                                                ? 'border-primary bg-primary text-primary-foreground'
                                                : 'border-border bg-background text-muted-foreground hover:text-foreground'
                                        }`}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                            {collectionSetIds.size > 1 && (
                                <BinderSetFilter
                                    sets={sets}
                                    allowedSetIds={collectionSetIds}
                                    value={collectionSetId}
                                    onChange={setCollectionSetId}
                                    ariaLabel='Filter collection by set'
                                    className='min-w-0 flex-1'
                                />
                            )}
                        </div>
                    </div>

                    {/* Virtualized 2-column grid with invariant per-tile height */}
                    <div className='min-h-0 flex-1'>
                        {enrichedCollection.length === 0 ? (
                            <p className='px-2.5 py-8 text-center text-xs text-muted-foreground'>
                                No matching copies in your collection.
                            </p>
                        ) : (
                            <VirtuosoGrid
                                ref={collectionGridRef}
                                style={{ height: '100%' }}
                                totalCount={enrichedCollection.length}
                                increaseViewportBy={{ top: 240, bottom: 480 }}
                                components={pickerGridComponents}
                                itemContent={(index) => {
                                    const row = enrichedCollection[index];
                                    if (!row) return null;
                                    const { entry, cardName, imageKey, inBinder } = row;
                                    const isGraded =
                                        entry.condition === CardCondition.graded &&
                                        entry.gradingCompany &&
                                        entry.grade;
                                    const dragData: BinderPickerDragData = {
                                        type: 'collection-copy',
                                        collectionEntryId: entry.id,
                                        cardId: entry.cardId,
                                        cardName,
                                        imageKey
                                    };

                                    const tileBody = (
                                        <div
                                            className={`group relative box-border overflow-hidden rounded-lg border bg-background transition-colors ${
                                                inBinder
                                                    ? 'border-border/50 opacity-55'
                                                    : 'border-border hover:border-foreground/40'
                                            }`}
                                        >
                                            <div className='relative aspect-[2.5/3.5] w-full bg-muted'>
                                                <ResilientImage
                                                    loader={r2ImageLoader}
                                                    src={imageKey}
                                                    alt={cardName}
                                                    fill
                                                    sizes='130px'
                                                    draggable={false}
                                                    className='pointer-events-none object-cover'
                                                />

                                                {/* Top-left grade badge (absolute: zero height impact) */}
                                                {isGraded && (
                                                    <span
                                                        className={`absolute left-1 top-1 rounded border px-1 py-0.5 text-[9px] font-bold leading-none ${getGradePillClassName(entry.gradingCompany, entry.grade)}`}
                                                    >
                                                        {formatGradeBadge(
                                                            entry.gradingCompany,
                                                            entry.grade
                                                        )}
                                                    </span>
                                                )}

                                                {inBinder && (
                                                    <span className='absolute inset-x-1 bottom-1 inline-flex items-center justify-center gap-0.5 rounded bg-black/80 px-1 py-0.5 text-[10px] font-semibold text-white'>
                                                        <Check
                                                            className='h-2.5 w-2.5'
                                                            aria-hidden='true'
                                                        />
                                                        In binder
                                                    </span>
                                                )}
                                            </div>

                                            <div className='flex h-10 items-center justify-between gap-1 px-1.5'>
                                                <div className='min-w-0'>
                                                    <p className='truncate text-[11px] font-medium leading-tight text-foreground'>
                                                        {cardName}
                                                    </p>
                                                    <p className='truncate text-[10px] leading-tight text-muted-foreground'>
                                                        {VARIANT_SHORT_LABELS[
                                                            entry.variant ?? 'Normal'
                                                        ]}
                                                        {entry.tradeStatus &&
                                                        entry.tradeStatus !== TradeStatus.NONE
                                                            ? ` · ${TRADE_STATUS_BADGE_LABELS[entry.tradeStatus]}`
                                                            : ''}
                                                    </p>
                                                </div>
                                                {!inBinder && (
                                                    <Button
                                                        type='button'
                                                        variant='ghost'
                                                        size='icon'
                                                        aria-label={`Add ${cardName} copy to binder`}
                                                        onPointerDown={(e) => e.stopPropagation()}
                                                        onClick={() =>
                                                            void onAddCollectionCopy(
                                                                entry.id,
                                                                targetedSlotIndex ?? undefined
                                                            )
                                                        }
                                                        className='h-6 w-6 shrink-0 text-muted-foreground hover:bg-accent hover:text-foreground'
                                                    >
                                                        <Plus
                                                            className='h-3.5 w-3.5'
                                                            aria-hidden='true'
                                                        />
                                                    </Button>
                                                )}
                                            </div>
                                        </div>
                                    );

                                    return enableDrag && !inBinder ? (
                                        <DraggableTile
                                            key={entry.id}
                                            id={`picker-copy-${entry.id}`}
                                            data={dragData}
                                        >
                                            {tileBody}
                                        </DraggableTile>
                                    ) : (
                                        <div key={entry.id}>{tileBody}</div>
                                    );
                                }}
                            />
                        )}
                    </div>
                </TabsContent>

                {/* WISHLIST (CHASE) TAB */}
                <TabsContent
                    value='wishlist'
                    className='mt-0 flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden'
                >
                    <div className='space-y-1.5 border-b border-border/60 p-2.5'>
                        <div className='relative'>
                            <Search
                                className='pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground'
                                aria-hidden='true'
                            />
                            <Input
                                value={wishlistSearch}
                                onChange={(e) => setWishlistSearch(e.target.value)}
                                placeholder='Search your wishlist…'
                                aria-label='Search wishlist cards'
                                className='h-8 bg-background pl-8 text-xs'
                            />
                        </div>
                        <p className='flex items-center gap-1 text-[10px] text-muted-foreground'>
                            <Bookmark className='h-3 w-3 shrink-0' aria-hidden='true' />
                            Drop wishlist cards as grayed-out chase slots.
                        </p>
                    </div>

                    <div className='min-h-0 flex-1'>
                        {enrichedWishlist.length === 0 ? (
                            <p className='px-2.5 py-8 text-center text-xs text-muted-foreground'>
                                {wishlistItems.length === 0
                                    ? 'No wishlist cards yet. Bookmark cards on the Cards page to plan chase slots here.'
                                    : 'No wishlist cards match your search.'}
                            </p>
                        ) : (
                            <VirtuosoGrid
                                ref={wishlistGridRef}
                                style={{ height: '100%' }}
                                totalCount={enrichedWishlist.length}
                                increaseViewportBy={{ top: 240, bottom: 480 }}
                                components={pickerGridComponents}
                                itemContent={(index) => {
                                    const row = enrichedWishlist[index];
                                    if (!row) return null;
                                    const { item, cardName, imageKey, inChase } = row;
                                    const chaseDefaults: ChaseSlotDefaults = {
                                        desiredVariant: item.desiredVariant,
                                        desiredCondition: item.desiredCondition,
                                        desiredGradingCompany: item.desiredGradingCompany,
                                        desiredGrade: item.desiredGrade,
                                        note: item.note
                                    };
                                    const dragData: BinderPickerDragData = {
                                        type: 'wishlist-chase',
                                        wishlistItemId: item.id,
                                        cardId: item.cardId,
                                        cardName,
                                        imageKey,
                                        chaseDefaults
                                    };
                                    const specLabel = formatWishlistSpecLabel(item);

                                    const tileBody = (
                                        <div className='box-border overflow-hidden rounded-lg border border-dashed border-muted-foreground/65 bg-background transition-colors hover:border-foreground/50'>
                                            <div className='relative aspect-[2.5/3.5] w-full bg-muted'>
                                                <ResilientImage
                                                    loader={r2ImageLoader}
                                                    src={imageKey}
                                                    alt={cardName}
                                                    fill
                                                    sizes='130px'
                                                    draggable={false}
                                                    className='pointer-events-none object-cover opacity-65 grayscale-[55%]'
                                                />
                                                {item.intent !== WishlistIntent.NONE && (
                                                    <span className='absolute left-1 top-1 rounded border border-border/80 bg-background/90 px-1 py-0.5 text-[9px] font-semibold leading-none text-foreground backdrop-blur-sm'>
                                                        {WISHLIST_INTENT_SHORT_LABELS[item.intent]}
                                                    </span>
                                                )}
                                                {inChase && (
                                                    <span className='absolute inset-x-1 bottom-1 inline-flex items-center justify-center gap-0.5 rounded bg-black/75 px-1 py-0.5 text-[10px] font-medium text-white'>
                                                        <Check
                                                            className='h-2.5 w-2.5'
                                                            aria-hidden='true'
                                                        />
                                                        In chase
                                                    </span>
                                                )}
                                            </div>
                                            <div className='flex h-10 items-center justify-between gap-1 px-1.5'>
                                                <div className='min-w-0'>
                                                    <p className='truncate text-[11px] font-medium leading-tight text-foreground'>
                                                        {cardName}
                                                    </p>
                                                    <p className='truncate text-[10px] leading-tight text-muted-foreground'>
                                                        {specLabel}
                                                    </p>
                                                </div>
                                                <Button
                                                    type='button'
                                                    variant='ghost'
                                                    size='icon'
                                                    aria-label={`Add ${cardName} from wishlist as chase`}
                                                    onPointerDown={(e) => e.stopPropagation()}
                                                    onClick={() =>
                                                        void onAddChaseCard(
                                                            item.cardId,
                                                            targetedSlotIndex ?? undefined,
                                                            chaseDefaults
                                                        )
                                                    }
                                                    className='h-6 w-6 shrink-0 text-muted-foreground hover:bg-accent hover:text-foreground'
                                                >
                                                    <Plus
                                                        className='h-3.5 w-3.5'
                                                        aria-hidden='true'
                                                    />
                                                </Button>
                                            </div>
                                        </div>
                                    );

                                    return enableDrag ? (
                                        <DraggableTile
                                            key={item.id}
                                            id={`picker-wish-${item.id}`}
                                            data={dragData}
                                        >
                                            {tileBody}
                                        </DraggableTile>
                                    ) : (
                                        <div key={item.id}>{tileBody}</div>
                                    );
                                }}
                            />
                        )}
                    </div>
                </TabsContent>

                {/* CATALOG (CHASE) TAB */}
                <TabsContent
                    value='catalog'
                    className='mt-0 flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden'
                >
                    <div className='space-y-1.5 border-b border-border/60 p-2.5'>
                        <div className='relative'>
                            <Search
                                className='pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground'
                                aria-hidden='true'
                            />
                            <Input
                                value={catalogSearch}
                                onChange={(e) => setCatalogSearch(e.target.value)}
                                placeholder='Search catalog for chase cards…'
                                aria-label='Search catalog for chase cards'
                                className='h-8 bg-background pl-8 text-xs'
                            />
                        </div>
                        <BinderSetFilter
                            sets={sets}
                            value={catalogSetId}
                            onChange={setCatalogSetId}
                            ariaLabel='Filter catalog by set'
                        />
                        <div className='flex items-center justify-between gap-2 text-[10px] text-muted-foreground'>
                            <span className='flex min-w-0 items-center gap-1 truncate'>
                                <Sparkles className='h-3 w-3 shrink-0' aria-hidden='true' />
                                <span className='truncate'>Grayed-out until fulfilled.</span>
                            </span>
                            <span className='shrink-0 tabular-nums'>
                                {catalogResults.length.toLocaleString()}{' '}
                                {catalogResults.length === 1 ? 'card' : 'cards'}
                            </span>
                        </div>
                    </div>

                    <div className='min-h-0 flex-1'>
                        {catalogResults.length === 0 ? (
                            <p className='px-2.5 py-8 text-center text-xs text-muted-foreground'>
                                No cards match your search.
                            </p>
                        ) : (
                            <VirtuosoGrid
                                ref={catalogGridRef}
                                style={{ height: '100%' }}
                                totalCount={catalogResults.length}
                                increaseViewportBy={{ top: 240, bottom: 480 }}
                                components={pickerGridComponents}
                                itemContent={(index) => {
                                    const card = catalogResults[index];
                                    if (!card) return null;
                                    const dragData: BinderPickerDragData = {
                                        type: 'catalog-chase',
                                        cardId: card.id,
                                        cardName: card.name,
                                        imageKey: card.imageKey
                                    };

                                    const tileBody = (
                                        <div className='box-border overflow-hidden rounded-lg border border-dashed border-muted-foreground/65 bg-background transition-colors hover:border-foreground/50'>
                                            <div className='relative aspect-[2.5/3.5] w-full bg-muted'>
                                                <ResilientImage
                                                    loader={r2ImageLoader}
                                                    src={card.imageKey}
                                                    alt={card.name}
                                                    fill
                                                    sizes='130px'
                                                    draggable={false}
                                                    className='pointer-events-none object-cover opacity-65 grayscale-[55%]'
                                                />
                                            </div>
                                            <div className='flex h-10 items-center justify-between gap-1 px-1.5'>
                                                <div className='min-w-0'>
                                                    <p className='truncate text-[11px] font-medium leading-tight text-foreground'>
                                                        {card.name}
                                                    </p>
                                                    <p className='truncate text-[10px] leading-tight text-muted-foreground'>
                                                        {card.setName} #{card.number}
                                                    </p>
                                                </div>
                                                <Button
                                                    type='button'
                                                    variant='ghost'
                                                    size='icon'
                                                    aria-label={`Add ${card.name} as chase`}
                                                    onPointerDown={(e) => e.stopPropagation()}
                                                    onClick={() =>
                                                        void onAddChaseCard(
                                                            card.id,
                                                            targetedSlotIndex ?? undefined
                                                        )
                                                    }
                                                    className='h-6 w-6 shrink-0 text-muted-foreground hover:bg-accent hover:text-foreground'
                                                >
                                                    <Plus
                                                        className='h-3.5 w-3.5'
                                                        aria-hidden='true'
                                                    />
                                                </Button>
                                            </div>
                                        </div>
                                    );

                                    return enableDrag ? (
                                        <DraggableTile
                                            key={card.id}
                                            id={`picker-chase-${card.id}`}
                                            data={dragData}
                                        >
                                            {tileBody}
                                        </DraggableTile>
                                    ) : (
                                        <div key={card.id}>{tileBody}</div>
                                    );
                                }}
                            />
                        )}
                    </div>
                </TabsContent>
            </Tabs>
        </div>
    );
}

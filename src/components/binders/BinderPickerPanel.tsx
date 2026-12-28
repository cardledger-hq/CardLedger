'use client';

import { useMemo, useState } from 'react';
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
    const names = useCardStore((s) => s.names);
    const sets = useCardStore((s) => s.sets);
    const wishlistItems = useWishlistStore((s) => s.items);

    const { setNodeRef: setRemoveDropRef, isOver: isOverRemove } = useDroppable({
        id: 'binder-remove-picker',
        data: { type: 'remove-zone' },
        disabled: !enableDrag
    });

    const [activeTab, setActiveTab] = useState<'collection' | 'wishlist' | 'catalog'>('collection');
    const [collectionSearch, setCollectionSearch] = useState('');
    const [availabilityFilter, setAvailabilityFilter] = useState<'ALL' | 'available' | TradeStatus>(
        'ALL'
    );
    const [wishlistSearch, setWishlistSearch] = useState('');
    const [catalogSearch, setCatalogSearch] = useState('');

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
            const cardName = names[card.n] ?? entry.cardId;
            const setName = sets[card.s]?.name ?? 'Unknown Set';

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
        const query = catalogSearch.trim().toLowerCase();
        const results: Array<{
            id: string;
            name: string;
            setName: string;
            number: string;
            imageKey: string;
        }> = [];

        for (const card of cardMap.values()) {
            const name = names[card.n] ?? card.id;
            const setName = sets[card.s]?.name ?? '';
            if (
                query &&
                !name.toLowerCase().includes(query) &&
                !setName.toLowerCase().includes(query) &&
                !card.num.toLowerCase().includes(query)
            ) {
                continue;
            }
            results.push({
                id: card.id,
                name,
                setName,
                number: card.num,
                imageKey: card.img ?? `cards/${card.id}`
            });
            if (results.length >= 60) break;
        }

        return results;
    }, [catalogSearch, cardMap, names, sets]);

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

                        <div className='flex flex-wrap gap-1'>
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
                    </div>

                    {/* 2-column scrollable grid (~4 cards tall on desktop) */}
                    <div className='grid min-h-0 flex-1 grid-cols-2 content-start gap-2 overflow-y-auto p-2.5 lg:max-h-[calc(100vh-260px)]'>
                        {enrichedCollection.length === 0 ? (
                            <p className='col-span-2 py-8 text-center text-xs text-muted-foreground'>
                                No matching copies in your collection.
                            </p>
                        ) : (
                            enrichedCollection.map(({ entry, cardName, imageKey, inBinder }) => {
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
                                        className={`group relative overflow-hidden rounded-lg border bg-background transition-colors ${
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

                                            {/* Top-left grade badge (helps pick among copies in sidebar) */}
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
                                                    <Check className='h-2.5 w-2.5' aria-hidden='true' />
                                                    In binder
                                                </span>
                                            )}
                                        </div>

                                        <div className='flex items-center justify-between gap-1 px-1.5 py-1'>
                                            <div className='min-w-0'>
                                                <p className='truncate text-[11px] font-medium leading-tight text-foreground'>
                                                    {cardName}
                                                </p>
                                                <p className='truncate text-[10px] text-muted-foreground'>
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
                                                    <Plus className='h-3.5 w-3.5' aria-hidden='true' />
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
                            })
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

                    <div className='grid min-h-0 flex-1 grid-cols-2 content-start gap-2 overflow-y-auto p-2.5 lg:max-h-[calc(100vh-260px)]'>
                        {enrichedWishlist.length === 0 ? (
                            <p className='col-span-2 py-8 text-center text-xs text-muted-foreground'>
                                {wishlistItems.length === 0
                                    ? 'No wishlist cards yet. Bookmark cards on the Cards page to plan chase slots here.'
                                    : 'No wishlist cards match your search.'}
                            </p>
                        ) : (
                            enrichedWishlist.map(({ item, cardName, imageKey, inChase }) => {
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
                                    <div className='overflow-hidden rounded-lg border border-dashed border-muted-foreground/65 bg-background transition-colors hover:border-foreground/50'>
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
                                                    <Check className='h-2.5 w-2.5' aria-hidden='true' />
                                                    In chase
                                                </span>
                                            )}
                                        </div>
                                        <div className='flex items-center justify-between gap-1 px-1.5 py-1'>
                                            <div className='min-w-0'>
                                                <p className='truncate text-[11px] font-medium leading-tight text-foreground'>
                                                    {cardName}
                                                </p>
                                                <p className='truncate text-[10px] text-muted-foreground'>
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
                                                <Plus className='h-3.5 w-3.5' aria-hidden='true' />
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
                            })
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
                        <p className='flex items-center gap-1 text-[10px] text-muted-foreground'>
                            <Sparkles className='h-3 w-3 shrink-0' aria-hidden='true' />
                            Placed grayed-out until fulfilled with an owned copy.
                        </p>
                    </div>

                    <div className='grid min-h-0 flex-1 grid-cols-2 content-start gap-2 overflow-y-auto p-2.5 lg:max-h-[calc(100vh-260px)]'>
                        {catalogResults.length === 0 ? (
                            <p className='col-span-2 py-8 text-center text-xs text-muted-foreground'>
                                No cards match your search.
                            </p>
                        ) : (
                            catalogResults.map((card) => {
                                const dragData: BinderPickerDragData = {
                                    type: 'catalog-chase',
                                    cardId: card.id,
                                    cardName: card.name,
                                    imageKey: card.imageKey
                                };

                                const tileBody = (
                                    <div className='overflow-hidden rounded-lg border border-dashed border-muted-foreground/65 bg-background transition-colors hover:border-foreground/50'>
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
                                        <div className='flex items-center justify-between gap-1 px-1.5 py-1'>
                                            <div className='min-w-0'>
                                                <p className='truncate text-[11px] font-medium leading-tight text-foreground'>
                                                    {card.name}
                                                </p>
                                                <p className='truncate text-[10px] text-muted-foreground'>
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
                                                <Plus className='h-3.5 w-3.5' aria-hidden='true' />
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
                            })
                        )}
                    </div>
                </TabsContent>
            </Tabs>
        </div>
    );
}

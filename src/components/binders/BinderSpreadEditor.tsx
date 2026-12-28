'use client';

import { useMemo, useState, useSyncExternalStore, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    DndContext,
    DragEndEvent,
    DragOverlay,
    DragStartEvent,
    KeyboardSensor,
    PointerSensor,
    TouchSensor,
    closestCenter,
    useDraggable,
    useDroppable,
    useSensor,
    useSensors
} from '@dnd-kit/core';
import {
    ArrowLeft,
    BookOpen,
    ChevronLeft,
    ChevronRight,
    Globe,
    List,
    Lock,
    PanelRightClose,
    PanelRightOpen,
    Plus,
    Settings2
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import {
    Drawer,
    DrawerContent,
    DrawerHeader,
    DrawerTitle
} from '@/src/components/ui/drawer';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/src/components/ui/tooltip';
import { BinderVisibility, CardCondition, TradeStatus } from '@/prisma/generated/enums';
import {
    BINDER_PRESETS,
    BinderResizeMode,
    analyzeBinderResize,
    getSlotCoordinates
} from '@/src/shared-types/binder';
import {
    BinderCatalogCardLookup,
    buildBinderPageSlots,
    computeBinderSummary,
    getBinderPageCount,
    resolveBinderColorStyle,
    resolveBinderSlots,
    ResolvedBinderSlot
} from '@/src/shared-types/binderView';
import { formatGradeBadge } from '@/src/shared-types/grading';
import {
    getTradeStatusPillClasses,
    TRADE_STATUS_BADGE_LABELS,
    VARIANT_SHORT_LABELS
} from '@/src/shared-types/wishlist';
import { useBinderStore } from '@/src/lib/store/binderStore';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { useCardStore } from '@/src/lib/store/cardStore';
import { useMarketStore } from '@/src/lib/store/marketStore';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import { BinderCard } from './BinderCard';
import { BinderFormModal } from './BinderFormModal';
import { BinderPickerDragData, BinderPickerPanel } from './BinderPickerPanel';
import { BinderResizeModal } from './BinderResizeModal';
import { BinderSlotModal } from './BinderSlotModal';
import { toast } from 'sonner';

function useIsDesktopLg() {
    const subscribe = useCallback((cb: () => void) => {
        if (typeof window === 'undefined' || !window.matchMedia) return () => {};
        const mq = window.matchMedia('(min-width: 1024px)');
        mq.addEventListener('change', cb);
        return () => mq.removeEventListener('change', cb);
    }, []);
    const getSnapshot = useCallback(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return true;
        return window.matchMedia('(min-width: 1024px)').matches;
    }, []);
    return useSyncExternalStore(subscribe, getSnapshot, () => true);
}

type PocketDragData = {
    type: 'binder-entry';
    entryId: string;
    slot: ResolvedBinderSlot;
};

type ActiveDragState =
    | { kind: 'slot'; slot: ResolvedBinderSlot }
    | { kind: 'picker'; cardName: string; imageKey: string; isChase: boolean };

function BinderPocketCellView({
    slotIndex,
    entry,
    onSelectFilled,
    onSelectEmpty
}: {
    slotIndex: number;
    entry: ResolvedBinderSlot | null;
    onSelectFilled: (slot: ResolvedBinderSlot) => void;
    onSelectEmpty: (slotIndex: number) => void;
}) {
    const { setNodeRef: setDropRef, isOver } = useDroppable({
        id: `pocket-${slotIndex}`,
        data: { slotIndex }
    });

    const {
        setNodeRef: setDragRef,
        listeners,
        attributes,
        isDragging
    } = useDraggable({
        id: entry ? `entry-${entry.id}` : `empty-${slotIndex}`,
        data: entry
            ? ({ type: 'binder-entry', entryId: entry.id, slot: entry } satisfies PocketDragData)
            : undefined,
        disabled: !entry
    });

    return (
        <div
            ref={setDropRef}
            data-testid={`binder-pocket-${slotIndex}`}
            onClick={() => {
                if (entry) {
                    onSelectFilled(entry);
                } else {
                    onSelectEmpty(slotIndex);
                }
            }}
            className={`group relative aspect-[2.5/3.5] rounded-[7px] transition-all ${
                isOver ? 'ring-2 ring-primary ring-offset-1 ring-offset-card' : ''
            }`}
        >
            {entry ? (
                <div
                    ref={setDragRef}
                    {...listeners}
                    {...attributes}
                    role='button'
                    tabIndex={0}
                    aria-label={`${entry.cardName}${entry.isChase ? ' (Chase)' : ''}, pocket ${slotIndex + 1}`}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectFilled(entry);
                        }
                    }}
                    className={`h-full w-full cursor-pointer transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        isDragging ? 'opacity-35' : ''
                    }`}
                >
                    <BinderCard slot={entry} />
                </div>
            ) : (
                <button
                    type='button'
                    aria-label={`Add card to pocket ${slotIndex + 1}`}
                    className='flex h-full w-full items-center justify-center rounded-[6px] border border-dashed border-border/80 bg-muted/20 text-muted-foreground/40 transition-colors hover:border-foreground/40 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                >
                    <Plus className='h-4 w-4 transition-transform group-hover:scale-110' />
                </button>
            )}
        </div>
    );
}

function BinderPageGrid({
    pageIndex,
    cols,
    rows,
    slots,
    onSelectFilled,
    onSelectEmpty
}: {
    pageIndex: number;
    cols: number;
    rows: number;
    slots: readonly ResolvedBinderSlot[];
    onSelectFilled: (slot: ResolvedBinderSlot) => void;
    onSelectEmpty: (slotIndex: number) => void;
}) {
    const pockets = useMemo(
        () => buildBinderPageSlots(slots, pageIndex, cols, rows),
        [slots, pageIndex, cols, rows]
    );

    return (
        <div className='flex min-w-0 flex-1 flex-col gap-2 rounded-lg border border-border/80 bg-muted/15 p-2 sm:p-3'>
            <div className='flex items-center justify-between px-0.5 text-[11px] font-medium text-muted-foreground'>
                <span>Page {pageIndex + 1}</span>
                <span className='tabular-nums'>
                    {pockets.filter((p) => p.entry !== null).length}/{cols * rows}
                </span>
            </div>

            <div
                data-testid={`binder-page-grid-${pageIndex}`}
                className='grid gap-1.5 sm:gap-2'
                style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
            >
                {pockets.map((pocket) => (
                    <BinderPocketCellView
                        key={pocket.slotIndex}
                        slotIndex={pocket.slotIndex}
                        entry={pocket.entry}
                        onSelectFilled={onSelectFilled}
                        onSelectEmpty={onSelectEmpty}
                    />
                ))}
            </div>
        </div>
    );
}

export interface BinderSpreadEditorProps {
    binderId: string;
}

export function BinderSpreadEditor({ binderId }: BinderSpreadEditorProps) {
    const router = useRouter();
    const isDesktop = useIsDesktopLg();
    const formatPrice = useFormatPrice();

    const binders = useBinderStore((s) => s.binders);
    const allBinderEntries = useBinderStore((s) => s.entries);
    const addEntry = useBinderStore((s) => s.addEntry);
    const bulkAddEntries = useBinderStore((s) => s.bulkAddEntries);
    const moveEntry = useBinderStore((s) => s.moveEntry);
    const resizeBinder = useBinderStore((s) => s.resizeBinder);

    const collectionEntries = useCollectionStore((s) => s.entries);
    const cardMap = useCardStore((s) => s.cardMap);
    const names = useCardStore((s) => s.names);
    const sets = useCardStore((s) => s.sets);
    const prices = useMarketStore((s) => s.prices);

    const binder = useMemo(
        () => binders.find((b) => b.id === binderId) ?? null,
        [binders, binderId]
    );
    const binderEntries = useMemo(
        () => allBinderEntries.filter((e) => e.binderId === binderId),
        [allBinderEntries, binderId]
    );

    const cardLookup: BinderCatalogCardLookup = useMemo(
        () => ({
            getCard: (id: string) => {
                const local = cardMap.get(id);
                if (!local) return undefined;
                const setInfo = sets[local.s];
                return {
                    id: local.id,
                    name: names[local.n] ?? local.id,
                    setId: setInfo?.id ?? '',
                    setName: setInfo?.name ?? 'Unknown Set',
                    number: local.num,
                    printedTotal: setInfo?.printedTotal ?? 0,
                    imageKey: local.img ?? `cards/${local.id}`
                };
            },
            getPrices: (id: string) => prices[id]
        }),
        [cardMap, names, sets, prices]
    );

    const resolvedSlots = useMemo(
        () => resolveBinderSlots(binderEntries, collectionEntries, cardLookup),
        [binderEntries, collectionEntries, cardLookup]
    );
    const summary = useMemo(() => computeBinderSummary(resolvedSlots), [resolvedSlots]);

    const [currentPage, setCurrentPage] = useState(0); // 0-based
    const [extraPages, setExtraPages] = useState(0);
    const [viewMode, setViewMode] = useState<'spread' | 'list'>('spread');
    const [pickerOpen, setPickerOpen] = useState(false);
    const [targetedSlotIndex, setTargetedSlotIndex] = useState<number | null>(null);
    const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [pendingResize, setPendingResize] = useState<{ cols: number; rows: number } | null>(null);
    const [activeDrag, setActiveDrag] = useState<ActiveDragState | null>(null);

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 5 } }),
        useSensor(KeyboardSensor)
    );

    if (!binder) {
        return (
            <div className='flex min-h-[300px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card/40 px-6 text-center'>
                <BookOpen className='h-8 w-8 text-muted-foreground' />
                <div className='space-y-1'>
                    <h1 className='text-lg font-semibold text-foreground'>Binder not found</h1>
                    <p className='text-sm text-muted-foreground'>
                        This binder may have been deleted or not synced to this device yet.
                    </p>
                </div>
                <Button asChild size='sm' variant='outline'>
                    <Link href='/dashboard/binders'>Back to binders</Link>
                </Button>
            </div>
        );
    }

    const colorStyle = resolveBinderColorStyle(binder.color);
    const minPages = isDesktop ? 2 : 1;
    const totalPages = getBinderPageCount(
        binderEntries,
        binder.cols,
        binder.rows,
        extraPages,
        minPages
    );
    const pageStep = isDesktop ? 2 : 1;
    const maxStartPage = isDesktop ? Math.max(0, Math.floor((totalPages - 1) / 2) * 2) : totalPages - 1;
    const safeStartPage = isDesktop
        ? Math.min(Math.floor(currentPage / 2) * 2, maxStartPage)
        : Math.min(currentPage, Math.max(0, totalPages - 1));
    const rightPageIndex = safeStartPage + 1;

    const selectedSlot = selectedSlotId
        ? (resolvedSlots.find((s) => s.id === selectedSlotId) ?? null)
        : null;

    const handleResizePresetClick = async (newCols: number, newRows: number) => {
        if (newCols === binder.cols && newRows === binder.rows) return;
        const analysis = analyzeBinderResize(
            binderEntries,
            binder.cols,
            binder.rows,
            newCols,
            newRows
        );
        // Case 2: Lossless downsize — silently keep pages intact
        if (analysis.kind === 'downsize_lossless') {
            await resizeBinder(binder.id, newCols, newRows, 'keep_pages');
            toast.success(`Resized to ${newCols}×${newRows}`);
            return;
        }
        // Case 1 (upsize) or Case 3 (clipped downsize) — open dialog
        setPendingResize({ cols: newCols, rows: newRows });
    };

    const handleConfirmResize = async (mode: BinderResizeMode) => {
        if (!pendingResize) return;
        await resizeBinder(binder.id, pendingResize.cols, pendingResize.rows, mode);
        toast.success(`Resized to ${pendingResize.cols}×${pendingResize.rows}`);
        setPendingResize(null);
    };

    const handleAddCollectionCopy = async (collectionEntryId: string, slotIndex?: number) => {
        const added = await addEntry({
            binderId: binder.id,
            collectionEntryId,
            slotIndex
        });
        if (added) {
            toast.success('Added to binder');
            setTargetedSlotIndex(null);
        }
    };

    const handleBulkAddCopies = async (collectionEntryIds: string[]) => {
        await bulkAddEntries(
            binder.id,
            collectionEntryIds.map((collectionEntryId) => ({ collectionEntryId }))
        );
        toast.success(
            `Added ${collectionEntryIds.length} ${
                collectionEntryIds.length === 1 ? 'card' : 'cards'
            } to binder`
        );
    };

    const handleAddChaseCard = async (cardId: string, slotIndex?: number) => {
        const added = await addEntry({
            binderId: binder.id,
            cardId,
            slotIndex
        });
        if (added) {
            toast.success('Added chase slot');
            setTargetedSlotIndex(null);
        }
    };

    const handleDragStart = (event: DragStartEvent) => {
        const data = event.active.data.current as PocketDragData | BinderPickerDragData | undefined;
        if (!data) return;
        if (data.type === 'binder-entry') {
            setActiveDrag({ kind: 'slot', slot: data.slot });
        } else if (data.type === 'collection-copy') {
            setActiveDrag({
                kind: 'picker',
                cardName: data.cardName,
                imageKey: data.imageKey,
                isChase: false
            });
        } else if (data.type === 'catalog-chase') {
            setActiveDrag({
                kind: 'picker',
                cardName: data.cardName,
                imageKey: data.imageKey,
                isChase: true
            });
        }
    };

    const handleDragEnd = (event: DragEndEvent) => {
        setActiveDrag(null);
        const { active, over } = event;
        if (!over) return;

        const targetData = over.data.current as { slotIndex?: number } | undefined;
        if (typeof targetData?.slotIndex !== 'number') return;
        const targetSlotIndex = targetData.slotIndex;

        const sourceData = active.data.current as PocketDragData | BinderPickerDragData | undefined;
        if (!sourceData) return;

        if (sourceData.type === 'binder-entry') {
            if (sourceData.slot.slotIndex !== targetSlotIndex) {
                void moveEntry(sourceData.entryId, targetSlotIndex, true);
            }
        } else if (sourceData.type === 'collection-copy') {
            void handleAddCollectionCopy(sourceData.collectionEntryId, targetSlotIndex);
        } else if (sourceData.type === 'catalog-chase') {
            void handleAddChaseCard(sourceData.cardId, targetSlotIndex);
        }
    };

    const handleSelectEmptyPocket = (slotIndex: number) => {
        setTargetedSlotIndex(slotIndex);
        setPickerOpen(true);
    };

    const isPublic = binder.visibility === BinderVisibility.PUBLIC;

    return (
        <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
        >
            <div className='space-y-4'>
                {/* Binder Header & Controls */}
                <div className='flex flex-col gap-3 rounded-xl border border-border bg-card p-3.5 shadow-sm lg:flex-row lg:items-center lg:justify-between'>
                    <div className='flex min-w-0 items-start gap-3'>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button
                                    asChild
                                    variant='ghost'
                                    size='icon'
                                    className='mt-0.5 h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground'
                                >
                                    <Link href='/dashboard/binders' aria-label='Back to binders'>
                                        <ArrowLeft className='h-4 w-4' />
                                    </Link>
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent side='top' className='px-2 py-1 text-xs'>
                                Back to binders
                            </TooltipContent>
                        </Tooltip>

                        <div className='min-w-0 space-y-1'>
                            <div className='flex flex-wrap items-center gap-2'>
                                <span
                                    aria-hidden='true'
                                    className={`h-3 w-3 shrink-0 rounded-full ${colorStyle.dotBg}`}
                                />
                                <h1 className='truncate text-lg font-bold tracking-tight text-foreground sm:text-xl'>
                                    {binder.name}
                                </h1>
                                <span className='inline-flex items-center gap-1 rounded border border-border bg-muted/50 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground'>
                                    {isPublic ? (
                                        <Globe className='h-3 w-3 text-emerald-500' />
                                    ) : (
                                        <Lock className='h-3 w-3' />
                                    )}
                                    {isPublic ? 'Public' : 'Private'}
                                </span>
                            </div>

                            <div className='flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground tabular-nums'>
                                <span>
                                    <strong className='text-foreground'>
                                        {summary.ownedCount}
                                    </strong>{' '}
                                    owned
                                </span>
                                {summary.chaseCount > 0 && (
                                    <span>
                                        <strong className='text-foreground'>
                                            {summary.chaseCount}
                                        </strong>{' '}
                                        chase ({summary.completionPercent}%)
                                    </span>
                                )}
                                <span>
                                    Value:{' '}
                                    <strong className='text-foreground'>
                                        {formatPrice(summary.totalMarketValue)}
                                    </strong>
                                    {summary.unpricedGradedCount > 0
                                        ? ` (+ ${summary.unpricedGradedCount} unpriced)`
                                        : ''}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Right Toolbar Controls */}
                    <div className='flex flex-wrap items-center gap-2'>
                        {/* Preset Resize Switcher */}
                        <div
                            role='group'
                            aria-label='Binder grid size'
                            className='inline-flex items-center rounded-lg border border-border bg-background p-0.5'
                        >
                            {BINDER_PRESETS.map((preset) => {
                                const active =
                                    binder.cols === preset.cols && binder.rows === preset.rows;
                                return (
                                    <button
                                        key={preset.id}
                                        type='button'
                                        aria-pressed={active}
                                        onClick={() =>
                                            void handleResizePresetClick(preset.cols, preset.rows)
                                        }
                                        className={`rounded-md px-2 py-1 text-xs font-medium tabular-nums transition-colors ${
                                            active
                                                ? 'bg-primary text-primary-foreground'
                                                : 'text-muted-foreground hover:text-foreground'
                                        }`}
                                    >
                                        {preset.cols}×{preset.rows}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Spread vs List Toggle */}
                        <div
                            role='group'
                            aria-label='View mode'
                            className='inline-flex items-center rounded-lg border border-border bg-background p-0.5'
                        >
                            <button
                                type='button'
                                aria-pressed={viewMode === 'spread'}
                                onClick={() => setViewMode('spread')}
                                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                                    viewMode === 'spread'
                                        ? 'bg-primary text-primary-foreground'
                                        : 'text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                <BookOpen className='h-3.5 w-3.5' />
                                Spread
                            </button>
                            <button
                                type='button'
                                aria-pressed={viewMode === 'list'}
                                onClick={() => setViewMode('list')}
                                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                                    viewMode === 'list'
                                        ? 'bg-primary text-primary-foreground'
                                        : 'text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                <List className='h-3.5 w-3.5' />
                                List
                            </button>
                        </div>

                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button
                                    type='button'
                                    variant='outline'
                                    size='icon'
                                    aria-label='Binder settings'
                                    onClick={() => setSettingsOpen(true)}
                                    className='h-8 w-8'
                                >
                                    <Settings2 className='h-4 w-4' />
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent side='top' className='px-2 py-1 text-xs'>
                                Binder settings
                            </TooltipContent>
                        </Tooltip>

                        <Button
                            type='button'
                            size='sm'
                            variant={pickerOpen ? 'secondary' : 'default'}
                            onClick={() => setPickerOpen((prev) => !prev)}
                            className='h-8 gap-1.5 text-xs'
                        >
                            {pickerOpen ? (
                                <PanelRightClose className='h-3.5 w-3.5' />
                            ) : (
                                <PanelRightOpen className='h-3.5 w-3.5' />
                            )}
                            Add cards
                        </Button>
                    </div>
                </div>

                {/* Main Workspace: Full-Width Spread/List + Optional Collapsible Side Picker */}
                <div className='flex items-start gap-4'>
                    <div className='min-w-0 flex-1 space-y-3'>
                        {viewMode === 'spread' ? (
                            <>
                                {/* Open Physical Binder Spread (2 pages on desktop, 1 page on mobile) */}
                                <div className='flex overflow-hidden rounded-xl border border-border bg-card shadow-sm'>
                                    {/* Spine accent matching binder cover */}
                                    <div
                                        aria-hidden='true'
                                        className={`w-1 shrink-0 ${colorStyle.spineBg}`}
                                    />

                                    <div className='flex min-w-0 flex-1 items-stretch gap-2 p-2 sm:p-3 lg:gap-4 lg:p-4'>
                                        <BinderPageGrid
                                            pageIndex={safeStartPage}
                                            cols={binder.cols}
                                            rows={binder.rows}
                                            slots={resolvedSlots}
                                            onSelectFilled={(slot) => setSelectedSlotId(slot.id)}
                                            onSelectEmpty={handleSelectEmptyPocket}
                                        />

                                        {/* Center spine crease & Right Page (desktop only) */}
                                        {isDesktop && (
                                            <>
                                                <div
                                                    aria-hidden='true'
                                                    className='hidden w-px shrink-0 bg-gradient-to-b from-transparent via-border to-transparent lg:block'
                                                />
                                                <BinderPageGrid
                                                    pageIndex={rightPageIndex}
                                                    cols={binder.cols}
                                                    rows={binder.rows}
                                                    slots={resolvedSlots}
                                                    onSelectFilled={(slot) =>
                                                        setSelectedSlotId(slot.id)
                                                    }
                                                    onSelectEmpty={handleSelectEmptyPocket}
                                                />
                                            </>
                                        )}
                                    </div>

                                    <div
                                        aria-hidden='true'
                                        className={`w-1 shrink-0 ${colorStyle.spineBg}`}
                                    />
                                </div>

                                {/* Pagination Footer */}
                                <div className='flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-xs shadow-sm'>
                                    <Button
                                        type='button'
                                        variant='outline'
                                        size='sm'
                                        disabled={safeStartPage === 0}
                                        onClick={() =>
                                            setCurrentPage((p) => Math.max(0, p - pageStep))
                                        }
                                        className='h-8 gap-1 px-2.5 text-xs'
                                    >
                                        <ChevronLeft className='h-3.5 w-3.5' />
                                        Prev
                                    </Button>

                                    <div className='flex items-center gap-2'>
                                        <span className='tabular-nums text-muted-foreground'>
                                            {isDesktop
                                                ? `Pages ${safeStartPage + 1}–${rightPageIndex + 1} of ${Math.max(totalPages, rightPageIndex + 1)}`
                                                : `Page ${safeStartPage + 1} of ${totalPages}`}
                                        </span>
                                        <select
                                            aria-label='Jump to page'
                                            value={safeStartPage + 1}
                                            onChange={(e) =>
                                                setCurrentPage(Number(e.target.value) - 1)
                                            }
                                            className='h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground'
                                        >
                                            {Array.from({
                                                length: Math.max(totalPages, isDesktop ? 2 : 1)
                                            }).map((_, idx) => (
                                                <option key={idx + 1} value={idx + 1}>
                                                    Page {idx + 1}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className='flex items-center gap-2'>
                                        <Button
                                            type='button'
                                            variant='ghost'
                                            size='sm'
                                            onClick={() => {
                                                setExtraPages((prev) => prev + (isDesktop ? 2 : 1));
                                                setCurrentPage(totalPages);
                                            }}
                                            className='h-8 gap-1 px-2.5 text-xs'
                                        >
                                            <Plus className='h-3.5 w-3.5' />
                                            Add page
                                        </Button>
                                        <Button
                                            type='button'
                                            variant='outline'
                                            size='sm'
                                            disabled={safeStartPage >= maxStartPage}
                                            onClick={() =>
                                                setCurrentPage((p) =>
                                                    Math.min(maxStartPage, p + pageStep)
                                                )
                                            }
                                            className='h-8 gap-1 px-2.5 text-xs'
                                        >
                                            Next
                                            <ChevronRight className='h-3.5 w-3.5' />
                                        </Button>
                                    </div>
                                </div>
                            </>
                        ) : (
                            /* Compact List View */
                            <div className='overflow-hidden rounded-xl border border-border bg-card shadow-sm'>
                                {resolvedSlots.length === 0 ? (
                                    <div className='flex h-48 flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground'>
                                        <p>This binder is empty.</p>
                                        <Button
                                            type='button'
                                            size='sm'
                                            onClick={() => setPickerOpen(true)}
                                        >
                                            Add cards
                                        </Button>
                                    </div>
                                ) : (
                                    <div className='divide-y divide-border'>
                                        {resolvedSlots.map((slot) => {
                                            const coords = getSlotCoordinates(
                                                slot.slotIndex,
                                                binder.cols,
                                                binder.rows
                                            );
                                            const isGraded =
                                                !slot.isChase &&
                                                slot.condition === CardCondition.graded &&
                                                slot.gradingCompany &&
                                                slot.grade;
                                            return (
                                                <button
                                                    key={slot.id}
                                                    type='button'
                                                    onClick={() => setSelectedSlotId(slot.id)}
                                                    className='flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-accent/50'
                                                >
                                                    <div className='relative aspect-[2.5/3.5] w-9 shrink-0 overflow-hidden rounded border border-border bg-muted'>
                                                        <ResilientImage
                                                            loader={r2ImageLoader}
                                                            src={slot.imageKey}
                                                            alt={slot.cardName}
                                                            fill
                                                            sizes='40px'
                                                            className={`object-cover ${
                                                                slot.isChase
                                                                    ? 'opacity-50 grayscale-[70%]'
                                                                    : ''
                                                            }`}
                                                        />
                                                    </div>

                                                    <div className='min-w-0 flex-1'>
                                                        <p className='truncate text-sm font-medium text-foreground'>
                                                            {slot.cardName}
                                                        </p>
                                                        <p className='truncate text-xs tabular-nums text-muted-foreground'>
                                                            Page {coords.page + 1} · #
                                                            {coords.posInPage + 1} · {slot.setName}
                                                        </p>
                                                    </div>

                                                    <div className='flex shrink-0 items-center gap-2 text-xs'>
                                                        {slot.isChase ? (
                                                            <span className='rounded border border-border bg-muted px-2 py-0.5 font-medium text-muted-foreground'>
                                                                Chase
                                                            </span>
                                                        ) : (
                                                            <>
                                                                <span className='hidden rounded border border-border bg-muted/40 px-2 py-0.5 text-muted-foreground sm:inline-flex'>
                                                                    {isGraded
                                                                        ? formatGradeBadge(
                                                                              slot.gradingCompany,
                                                                              slot.grade
                                                                          )
                                                                        : slot.variant
                                                                          ? VARIANT_SHORT_LABELS[
                                                                                slot.variant
                                                                            ]
                                                                          : 'Raw'}
                                                                </span>
                                                                {slot.tradeStatus !==
                                                                    TradeStatus.NONE && (
                                                                    <span
                                                                        className={`rounded border px-2 py-0.5 font-semibold ${getTradeStatusPillClasses(slot.tradeStatus)}`}
                                                                    >
                                                                        {
                                                                            TRADE_STATUS_BADGE_LABELS[
                                                                                slot.tradeStatus
                                                                            ]
                                                                        }
                                                                    </span>
                                                                )}
                                                                <span className='min-w-[60px] text-right font-semibold tabular-nums text-foreground'>
                                                                    {slot.marketPrice !== null
                                                                        ? formatPrice(
                                                                              slot.marketPrice
                                                                          )
                                                                        : '—'}
                                                                </span>
                                                            </>
                                                        )}
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Desktop Collapsible Side Card Picker */}
                    {isDesktop && pickerOpen && (
                        <aside className='sticky top-20 w-[300px] shrink-0 xl:w-[320px]'>
                            <BinderPickerPanel
                                binderId={binder.id}
                                binderEntries={binderEntries}
                                collectionEntries={collectionEntries}
                                targetedSlotIndex={targetedSlotIndex}
                                onClearTargetSlot={() => setTargetedSlotIndex(null)}
                                onAddCollectionCopy={handleAddCollectionCopy}
                                onBulkAddCollectionCopies={handleBulkAddCopies}
                                onAddChaseCard={handleAddChaseCard}
                                enableDrag
                                onClose={() => setPickerOpen(false)}
                            />
                        </aside>
                    )}
                </div>
            </div>

            {/* Drag Overlay Preview */}
            <DragOverlay dropAnimation={null}>
                {activeDrag?.kind === 'slot' && (
                    <div className='w-28'>
                        <BinderCard slot={activeDrag.slot} isDraggingOverlay sizes='140px' />
                    </div>
                )}
                {activeDrag?.kind === 'picker' && (
                    <div className='relative aspect-[2.5/3.5] w-24 overflow-hidden rounded-md border border-primary bg-muted shadow-2xl'>
                        <ResilientImage
                            loader={r2ImageLoader}
                            src={activeDrag.imageKey}
                            alt={activeDrag.cardName}
                            fill
                            sizes='120px'
                            className={`object-cover ${
                                activeDrag.isChase ? 'opacity-60 grayscale-[70%]' : ''
                            }`}
                        />
                    </div>
                )}
            </DragOverlay>

            {/* Mobile Bottom Sheet Card Picker */}
            {!isDesktop && (
                <Drawer open={pickerOpen} onOpenChange={setPickerOpen}>
                    <DrawerContent className='max-h-[85vh]'>
                        <DrawerHeader className='sr-only'>
                            <DrawerTitle>Add cards to {binder.name}</DrawerTitle>
                        </DrawerHeader>
                        <div className='overflow-hidden p-3'>
                            <BinderPickerPanel
                                binderId={binder.id}
                                binderEntries={binderEntries}
                                collectionEntries={collectionEntries}
                                targetedSlotIndex={targetedSlotIndex}
                                onClearTargetSlot={() => setTargetedSlotIndex(null)}
                                onAddCollectionCopy={handleAddCollectionCopy}
                                onBulkAddCollectionCopies={handleBulkAddCopies}
                                onAddChaseCard={handleAddChaseCard}
                                enableDrag={false}
                                onClose={() => setPickerOpen(false)}
                            />
                        </div>
                    </DrawerContent>
                </Drawer>
            )}

            {/* Slot Inspect / Move / Note / Fulfill Chase Modal */}
            <BinderSlotModal
                isOpen={Boolean(selectedSlot)}
                onClose={() => setSelectedSlotId(null)}
                slot={selectedSlot}
                allSlots={resolvedSlots}
                binderEntries={binderEntries}
                collectionEntries={collectionEntries}
                cols={binder.cols}
                rows={binder.rows}
                totalPages={totalPages}
            />

            {/* Binder Settings Modal */}
            <BinderFormModal
                isOpen={settingsOpen}
                onClose={() => setSettingsOpen(false)}
                editingBinder={binder}
                onDeleted={() => router.push('/dashboard/binders')}
            />

            {/* Safe Resize Modal (Cases 1 & 3) */}
            {pendingResize && (
                <BinderResizeModal
                    isOpen
                    onClose={() => setPendingResize(null)}
                    binderName={binder.name}
                    oldCols={binder.cols}
                    oldRows={binder.rows}
                    newCols={pendingResize.cols}
                    newRows={pendingResize.rows}
                    entries={binderEntries}
                    onConfirm={handleConfirmResize}
                />
            )}
        </DndContext>
    );
}

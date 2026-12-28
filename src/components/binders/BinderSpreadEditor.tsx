'use client';

import { useMemo, useState, useSyncExternalStore, useCallback, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    CollisionDetection,
    DndContext,
    DragEndEvent,
    DragOverEvent,
    DragOverlay,
    DragStartEvent,
    KeyboardSensor,
    MeasuringStrategy,
    PointerSensor,
    TouchSensor,
    closestCenter,
    pointerWithin,
    rectIntersection,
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
    ChevronsLeft,
    ChevronsRight,
    Globe,
    List,
    Lock,
    Minus,
    PanelRightClose,
    PanelRightOpen,
    Plus,
    Settings2,
    Trash2
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import {
    Drawer,
    DrawerContent,
    DrawerHeader,
    DrawerTitle
} from '@/src/components/ui/drawer';
import { Input } from '@/src/components/ui/input';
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
import {
    BinderPickerDragData,
    BinderPickerPanel,
    ChaseSlotDefaults
} from './BinderPickerPanel';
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

function BinderRemoveDropOverlay({
    id,
    label,
    active
}: {
    id: 'binder-remove-top' | 'binder-remove-bottom';
    label: string;
    active: boolean;
}) {
    const { setNodeRef, isOver } = useDroppable({
        id,
        data: { type: 'remove-zone' },
        disabled: !active
    });

    return (
        <div
            ref={setNodeRef}
            data-testid={id}
            aria-hidden={!active}
            className={`absolute inset-0 z-20 flex items-center justify-center gap-2 rounded-xl border-2 border-dashed text-xs font-semibold transition-all ${
                active ? 'opacity-100' : 'pointer-events-none opacity-0'
            } ${
                isOver
                    ? 'border-destructive bg-destructive text-destructive-foreground shadow-md'
                    : 'border-destructive/50 bg-background/90 text-destructive backdrop-blur-sm'
            }`}
        >
            <Trash2 className='h-4 w-4' aria-hidden='true' />
            <span>{isOver ? 'Release to remove from binder' : label}</span>
        </div>
    );
}

function BinderSideNavRail({
    id,
    direction,
    isDragging,
    suppressTooltip,
    disabledWhenIdle,
    isAddPage = false,
    tooltipLabel,
    onClick
}: {
    id: 'page-turn-prev' | 'page-turn-next';
    direction: 'prev' | 'next';
    isDragging: boolean;
    suppressTooltip: boolean;
    disabledWhenIdle: boolean;
    isAddPage?: boolean;
    tooltipLabel: string;
    onClick: () => void;
}) {
    const droppableEnabled = isDragging && (direction === 'next' || !disabledWhenIdle);
    const { setNodeRef, isOver } = useDroppable({
        id,
        data: { type: 'page-turn', direction },
        disabled: !droppableEnabled
    });

    const showAddMode = direction === 'next' && isAddPage && !isDragging;
    const isDisabled = !isDragging && !showAddMode && disabledWhenIdle;

    return (
        <Tooltip open={suppressTooltip ? false : undefined}>
            <TooltipTrigger asChild>
                <button
                    ref={setNodeRef}
                    type='button'
                    data-testid={id}
                    aria-label={tooltipLabel}
                    disabled={isDisabled}
                    onClick={onClick}
                    className={`hidden w-8 shrink-0 self-stretch items-center justify-center rounded-xl border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex lg:w-9 ${
                        isOver && droppableEnabled
                            ? 'border-primary bg-primary/20 text-primary shadow-sm'
                            : droppableEnabled
                              ? 'border-dashed border-primary/45 bg-primary/5 text-primary/80'
                              : showAddMode
                                ? 'border-dashed border-border bg-card text-muted-foreground hover:border-primary/60 hover:bg-primary/5 hover:text-primary'
                                : isDisabled
                                  ? 'cursor-not-allowed border-border/60 bg-card/50 text-muted-foreground/35'
                                  : 'border-border bg-card text-muted-foreground hover:border-foreground/40 hover:bg-accent/50 hover:text-foreground'
                    }`}
                >
                    {direction === 'prev' ? (
                        <ChevronLeft
                            aria-hidden='true'
                            className={`h-5 w-5 ${isOver && droppableEnabled ? 'animate-pulse' : ''}`}
                        />
                    ) : showAddMode ? (
                        <Plus aria-hidden='true' className='h-5 w-5' />
                    ) : (
                        <ChevronRight
                            aria-hidden='true'
                            className={`h-5 w-5 ${isOver && droppableEnabled ? 'animate-pulse' : ''}`}
                        />
                    )}
                </button>
            </TooltipTrigger>
            <TooltipContent
                side={direction === 'prev' ? 'right' : 'left'}
                className='px-2 py-1 text-xs'
            >
                {tooltipLabel}
            </TooltipContent>
        </Tooltip>
    );
}

function BinderPocketCellView({
    slotIndex,
    entry,
    isTargeted,
    isSidebarDragging,
    draggingSlotId,
    swapPreviewSlot,
    onSelectFilled,
    onSelectEmpty
}: {
    slotIndex: number;
    entry: ResolvedBinderSlot | null;
    isTargeted: boolean;
    isSidebarDragging: boolean;
    draggingSlotId: string | null;
    swapPreviewSlot: ResolvedBinderSlot | null;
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

    const willReplaceOccupant = Boolean(isOver && entry && isSidebarDragging);
    const willSwapOccupant = Boolean(
        isOver && entry && draggingSlotId !== null && draggingSlotId !== entry.id
    );
    const showingIncomingSwapPreview = Boolean(isDragging && swapPreviewSlot);
    const dndKeyDown = listeners?.onKeyDown as
        | ((event: React.KeyboardEvent<HTMLDivElement>) => void)
        | undefined;

    return (
        <div
            ref={setDropRef}
            data-testid={`binder-pocket-${slotIndex}`}
            data-targeted={isTargeted && !entry ? 'true' : undefined}
            className={`group relative aspect-[2.5/3.5] rounded-[7px] transition-all ${
                willReplaceOccupant
                    ? 'ring-2 ring-amber-500 ring-offset-1 ring-offset-card'
                    : willSwapOccupant || (isOver && !isDragging)
                      ? 'ring-2 ring-primary ring-offset-1 ring-offset-card'
                      : ''
            }`}
        >
            {entry ? (
                <div
                    ref={setDragRef}
                    {...listeners}
                    {...attributes}
                    role='button'
                    tabIndex={0}
                    aria-label={`${entry.cardName}${entry.isChase ? ' (Chase)' : ''}, pocket ${slotIndex + 1}. Press Enter for details or Space to drag.`}
                    onClick={() => onSelectFilled(entry)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && !isDragging) {
                            e.preventDefault();
                            e.stopPropagation();
                            return;
                        }
                        dndKeyDown?.(e);
                    }}
                    onKeyUp={(e) => {
                        if (e.key === 'Enter' && !isDragging) {
                            e.preventDefault();
                            e.stopPropagation();
                            onSelectFilled(entry);
                        }
                    }}
                    className={`relative h-full w-full cursor-pointer touch-none transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        showingIncomingSwapPreview
                            ? 'opacity-80 ring-1 ring-primary/40 rounded-[6px]'
                            : isDragging
                              ? 'opacity-35'
                              : ''
                    }`}
                >
                    <BinderCard
                        key={
                            showingIncomingSwapPreview && swapPreviewSlot
                                ? `swap-${swapPreviewSlot.id}`
                                : `entry-${entry.id}`
                        }
                        slot={
                            showingIncomingSwapPreview && swapPreviewSlot ? swapPreviewSlot : entry
                        }
                    />
                    {willReplaceOccupant && (
                        <div className='pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-[6px] bg-amber-500/25 backdrop-blur-[1px]'>
                            <span className='rounded bg-amber-600 px-1.5 py-0.5 text-[10px] font-semibold text-white shadow'>
                                Replace
                            </span>
                        </div>
                    )}
                    {willSwapOccupant && (
                        <div className='pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-[6px] bg-primary/20 backdrop-blur-[1px]'>
                            <span className='rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground shadow'>
                                Swap
                            </span>
                        </div>
                    )}
                </div>
            ) : (
                <button
                    type='button'
                    aria-label={`Add card to pocket ${slotIndex + 1}`}
                    aria-pressed={isTargeted}
                    onClick={() => onSelectEmpty(slotIndex)}
                    className={`flex h-full w-full items-center justify-center rounded-[6px] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        isTargeted
                            ? 'border-2 border-solid border-primary bg-primary/15 text-primary ring-2 ring-primary/35 shadow-sm'
                            : 'border border-dashed border-border/70 bg-muted/25 text-muted-foreground/45 hover:border-foreground/40 hover:bg-muted/50 hover:text-foreground'
                    }`}
                >
                    <Plus
                        aria-hidden='true'
                        className={`transition-transform ${
                            isTargeted
                                ? 'h-5 w-5 scale-110 stroke-[2.5]'
                                : 'h-4 w-4 group-hover:scale-110 sm:h-5 sm:w-5'
                        }`}
                    />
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
    targetedSlotIndex,
    isSidebarDragging,
    draggingSlotId,
    draggingOriginSlotIndex,
    swapPreviewSlot,
    onSelectFilled,
    onSelectEmpty
}: {
    pageIndex: number;
    cols: number;
    rows: number;
    slots: readonly ResolvedBinderSlot[];
    targetedSlotIndex: number | null;
    isSidebarDragging: boolean;
    draggingSlotId: string | null;
    draggingOriginSlotIndex: number | null;
    swapPreviewSlot: ResolvedBinderSlot | null;
    onSelectFilled: (slot: ResolvedBinderSlot) => void;
    onSelectEmpty: (slotIndex: number) => void;
}) {
    const pockets = useMemo(
        () => buildBinderPageSlots(slots, pageIndex, cols, rows),
        [slots, pageIndex, cols, rows]
    );
    const filledCount = pockets.filter((p) => p.entry !== null).length;

    return (
        <div className='flex min-w-0 flex-1 flex-col rounded-lg border border-border/70 bg-muted/15 p-2 sm:p-2.5'>
            <div className='mb-1.5 flex items-center justify-between px-0.5 text-[11px] font-medium text-muted-foreground tabular-nums'>
                <span>Page {pageIndex + 1}</span>
                <span>
                    {filledCount}/{cols * rows}
                </span>
            </div>

            {/* Strict non-collapsing fixed-pocket grid on ALL screen sizes */}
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
                        isTargeted={targetedSlotIndex === pocket.slotIndex}
                        isSidebarDragging={isSidebarDragging}
                        draggingSlotId={draggingSlotId}
                        swapPreviewSlot={
                            draggingOriginSlotIndex === pocket.slotIndex ? swapPreviewSlot : null
                        }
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

    const binders = useBinderStore((s) => s.binders);
    const allBinderEntries = useBinderStore((s) => s.entries);
    const addEntry = useBinderStore((s) => s.addEntry);
    const moveEntry = useBinderStore((s) => s.moveEntry);
    const removeEntry = useBinderStore((s) => s.removeEntry);
    const resizeBinder = useBinderStore((s) => s.resizeBinder);
    const setLastOpenedBinderId = useBinderStore((s) => s.setLastOpenedBinderId);

    const collectionEntries = useCollectionStore((s) => s.entries);
    const cardMap = useCardStore((s) => s.cardMap);
    const names = useCardStore((s) => s.names);
    const sets = useCardStore((s) => s.sets);
    const prices = useMarketStore((s) => s.prices);
    const formatPrice = useFormatPrice();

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
    const [pageInputDraft, setPageInputDraft] = useState<string | null>(null);
    const [viewMode, setViewMode] = useState<'spread' | 'list'>('spread');
    const [pickerOpen, setPickerOpen] = useState(false);
    const [targetedSlotIndex, setTargetedSlotIndex] = useState<number | null>(null);
    const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [pendingResize, setPendingResize] = useState<{ cols: number; rows: number } | null>(null);
    const [activeDrag, setActiveDrag] = useState<ActiveDragState | null>(null);
    const [hoveredEdge, setHoveredEdge] = useState<'prev' | 'next' | null>(null);
    const [hoveredSlotIndex, setHoveredSlotIndex] = useState<number | null>(null);

    const spreadContainerRef = useRef<HTMLDivElement | null>(null);
    const activeSourceRef = useRef<PocketDragData | BinderPickerDragData | null>(null);
    const lastDragEndedAtRef = useRef(0);

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 5 } }),
        useSensor(KeyboardSensor)
    );

    const minPages = isDesktop ? 2 : 1;
    const totalPages = binder
        ? getBinderPageCount(binderEntries, binder.cols, binder.rows, extraPages, minPages)
        : minPages;
    const pageStep = isDesktop ? 2 : 1;
    const maxStartPage = isDesktop
        ? Math.max(0, Math.floor((totalPages - 1) / 2) * 2)
        : totalPages - 1;
    const safeStartPage = isDesktop
        ? Math.min(Math.floor(currentPage / 2) * 2, maxStartPage)
        : Math.min(currentPage, Math.max(0, totalPages - 1));
    const rightPageIndex = safeStartPage + 1;
    const displayTotalPages = isDesktop ? Math.ceil(totalPages / 2) * 2 : totalPages;
    const isOnLastPage = safeStartPage >= maxStartPage;

    const handleAddPage = useCallback(() => {
        const nextStart = maxStartPage + pageStep;
        setExtraPages((prev) => prev + pageStep);
        setCurrentPage(nextStart);
    }, [maxStartPage, pageStep]);

    const hasModalOpen =
        selectedSlotId !== null ||
        settingsOpen ||
        pendingResize !== null ||
        (pickerOpen && !isDesktop);

    // Accessible keyboard ArrowLeft / ArrowRight page navigation (spread mode only)
    useEffect(() => {
        if (viewMode !== 'spread' || !binder) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
            if (activeDrag !== null) return;
            if (hasModalOpen) {
                return;
            }
            if (
                document.querySelector(
                    '[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"]'
                )
            ) {
                return;
            }
            const target = e.target;
            if (target instanceof HTMLElement) {
                if (
                    target.isContentEditable ||
                    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
                    Boolean(
                        target.closest(
                            'input, textarea, select, [contenteditable="true"], [role="slider"], [role="spinbutton"], [role="combobox"], [role="tab"], [role="tablist"], [role="radiogroup"], [role="radio"], [role="listbox"], [role="menu"], [role="menuitem"], [role="textbox"]'
                        )
                    )
                ) {
                    return;
                }
            }

            if (e.key === 'ArrowLeft' && safeStartPage > 0) {
                e.preventDefault();
                setCurrentPage((p) => Math.max(0, p - pageStep));
            } else if (e.key === 'ArrowRight' && safeStartPage < maxStartPage) {
                e.preventDefault();
                setCurrentPage((p) => Math.min(maxStartPage, p + pageStep));
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [viewMode, binder, activeDrag, hasModalOpen, safeStartPage, maxStartPage, pageStep]);

    // Auto-turn pages while dragging a card onto the left/right spread edge
    useEffect(() => {
        if (!hoveredEdge || !activeDrag) return;
        const timer = window.setTimeout(() => {
            if (hoveredEdge === 'prev') {
                setCurrentPage((p) => Math.max(0, p - pageStep));
            } else if (safeStartPage >= maxStartPage) {
                const nextStart = maxStartPage + pageStep;
                setExtraPages((prev) => prev + pageStep);
                setCurrentPage(nextStart);
            } else {
                setCurrentPage(Math.min(maxStartPage, safeStartPage + pageStep));
            }
        }, 500);
        return () => window.clearTimeout(timer);
    }, [hoveredEdge, activeDrag, pageStep, safeStartPage, maxStartPage]);

    const collisionDetection: CollisionDetection = useCallback((args) => {
        const pointerHits = pointerWithin(args);
        const source =
            activeSourceRef.current ??
            ((args.active.data.current as { type?: string } | undefined)?.type
                ? (args.active.data.current as PocketDragData | BinderPickerDragData)
                : null);
        const activeType = source?.type;
        const originSlotIndex =
            source?.type === 'binder-entry' ? source.slot.slotIndex : null;
        const originPocketId = originSlotIndex !== null ? `pocket-${originSlotIndex}` : null;

        // 1. Prioritize tall side page-turn rails and remove zones under pointer
        if (pointerHits.length > 0) {
            const edgeHit = pointerHits.find(
                (c) => c.id === 'page-turn-prev' || c.id === 'page-turn-next'
            );
            if (edgeHit) return [edgeHit];

            if (activeType === 'binder-entry') {
                const removeHit = pointerHits.find(
                    (c) =>
                        c.id === 'binder-remove-picker' ||
                        c.id === 'binder-remove-top' ||
                        c.id === 'binder-remove-bottom'
                );
                if (removeHit) return [removeHit];
            }

            // 2. Non-origin pocket directly under pointer
            const otherPocketHit = pointerHits.find(
                (c) => String(c.id).startsWith('pocket-') && c.id !== originPocketId
            );
            if (otherPocketHit) return [otherPocketHit];
        }

        // 3. Forgiving rect intersection with non-origin pockets so dragging a card body
        //    onto another card triggers Swap/Replace even when the pointer is slightly off-center
        const otherPocketContainers = args.droppableContainers.filter(
            (c) => String(c.id).startsWith('pocket-') && c.id !== originPocketId
        );
        if (otherPocketContainers.length > 0) {
            const rectHits = rectIntersection({
                ...args,
                droppableContainers: otherPocketContainers
            });
            if (rectHits.length > 0) {
                return [rectHits[0]];
            }
        }

        // 4. Fallback to origin pocket if pointer is still inside it (no-op drop back home)
        if (originPocketId && pointerHits.some((c) => c.id === originPocketId)) {
            return pointerHits.filter((c) => c.id === originPocketId);
        }

        // Only snap to closest pocket if pointer is inside the spread bounds
        const rect = spreadContainerRef.current?.getBoundingClientRect();
        const pt = args.pointerCoordinates;
        if (
            rect &&
            pt &&
            pt.x >= rect.left &&
            pt.x <= rect.right &&
            pt.y >= rect.top &&
            pt.y <= rect.bottom
        ) {
            const pocketContainers = args.droppableContainers.filter((c) =>
                String(c.id).startsWith('pocket-')
            );
            if (pocketContainers.length > 0) {
                return closestCenter({ ...args, droppableContainers: pocketContainers });
            }
        }

        return [];
    }, []);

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
                    <Link
                        href='/dashboard/binders'
                        onClick={() => setLastOpenedBinderId(null)}
                    >
                        Back to binders
                    </Link>
                </Button>
            </div>
        );
    }

    const colorStyle = resolveBinderColorStyle(binder.color);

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

    const handleAddCollectionCopy = async (
        collectionEntryId: string,
        slotIndex?: number,
        replaceOccupant = false,
        replacedName?: string,
        addedName?: string
    ) => {
        const added = await addEntry({
            binderId: binder.id,
            collectionEntryId,
            slotIndex,
            replaceOccupant
        });
        if (added) {
            toast.success(
                replaceOccupant && replacedName && addedName
                    ? `Replaced ${replacedName} with ${addedName}`
                    : 'Added to binder'
            );
            setTargetedSlotIndex(null);
        }
    };

    const handleAddChaseCard = async (
        cardId: string,
        slotIndex?: number,
        chaseDefaults?: ChaseSlotDefaults,
        replaceOccupant = false,
        replacedName?: string,
        addedName?: string
    ) => {
        const added = await addEntry({
            binderId: binder.id,
            cardId,
            slotIndex,
            desiredVariant: chaseDefaults?.desiredVariant ?? null,
            desiredCondition: chaseDefaults?.desiredCondition ?? null,
            desiredGradingCompany: chaseDefaults?.desiredGradingCompany ?? null,
            desiredGrade: chaseDefaults?.desiredGrade ?? null,
            note: chaseDefaults?.note ?? null,
            replaceOccupant
        });
        if (added) {
            toast.success(
                replaceOccupant && replacedName && addedName
                    ? `Replaced ${replacedName} with ${addedName}`
                    : 'Added chase slot'
            );
            setTargetedSlotIndex(null);
        }
    };

    const handleRemovePage = () => {
        if (extraPages <= 0) return;
        const step = isDesktop ? Math.min(2, extraPages) : 1;
        const nextExtra = Math.max(0, extraPages - step);
        setExtraPages(nextExtra);
        const nextTotal = getBinderPageCount(
            binderEntries,
            binder.cols,
            binder.rows,
            nextExtra,
            minPages
        );
        const nextMaxStart = isDesktop
            ? Math.max(0, Math.floor((nextTotal - 1) / 2) * 2)
            : Math.max(0, nextTotal - 1);
        setCurrentPage((p) => Math.min(p, nextMaxStart));
    };

    const handleDragStart = (event: DragStartEvent) => {
        const data = event.active.data.current as PocketDragData | BinderPickerDragData | undefined;
        if (!data) return;
        activeSourceRef.current = data;
        if (data.type === 'binder-entry') {
            setActiveDrag({ kind: 'slot', slot: data.slot });
        } else if (data.type === 'collection-copy') {
            setActiveDrag({
                kind: 'picker',
                cardName: data.cardName,
                imageKey: data.imageKey,
                isChase: false
            });
        } else if (data.type === 'catalog-chase' || data.type === 'wishlist-chase') {
            setActiveDrag({
                kind: 'picker',
                cardName: data.cardName,
                imageKey: data.imageKey,
                isChase: true
            });
        }
    };

    const handleDragOver = (event: DragOverEvent) => {
        const overId = event.over?.id;
        if (overId === 'page-turn-prev') {
            setHoveredEdge('prev');
            setHoveredSlotIndex(null);
        } else if (overId === 'page-turn-next') {
            setHoveredEdge('next');
            setHoveredSlotIndex(null);
        } else {
            if (hoveredEdge !== null) {
                setHoveredEdge(null);
            }
            const overData = event.over?.data.current as { slotIndex?: number } | undefined;
            const nextSlot =
                typeof overData?.slotIndex === 'number' ? overData.slotIndex : null;
            setHoveredSlotIndex(nextSlot);
        }
    };

    const handleDragCancel = () => {
        activeSourceRef.current = null;
        lastDragEndedAtRef.current = Date.now();
        setActiveDrag(null);
        setHoveredEdge(null);
        setHoveredSlotIndex(null);
    };

    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;
        // Preserve dragged item data even if its origin page unmounted after an edge page-turn.
        // Note: @dnd-kit/core sets `active.data.current` to `{}` (not `undefined`) on unmount.
        const rawSourceData = active.data.current as
            | PocketDragData
            | BinderPickerDragData
            | undefined;
        const sourceData = activeSourceRef.current ?? (rawSourceData?.type ? rawSourceData : null);

        activeSourceRef.current = null;
        lastDragEndedAtRef.current = Date.now();
        setActiveDrag(null);
        setHoveredEdge(null);
        setHoveredSlotIndex(null);
        if (!sourceData) return;

        // 1. Explicit drop onto remove zones (picker sidebar, top header overlay, bottom footer overlay)
        const overData = over?.data.current as
            | { slotIndex?: number; type?: string }
            | undefined;

        if (sourceData.type === 'binder-entry') {
            if (overData?.type === 'remove-zone') {
                void removeEntry(sourceData.entryId).then(() => {
                    toast.success(`Removed ${sourceData.slot.cardName} from binder`);
                });
                return;
            }

            // Dropping a binder card above or below the spread container bounds also removes it
            if (!over) {
                const spreadRect = spreadContainerRef.current?.getBoundingClientRect();
                const translated = active.rect.current.translated;
                if (spreadRect && translated) {
                    const centerY = translated.top + translated.height / 2;
                    if (centerY < spreadRect.top - 12 || centerY > spreadRect.bottom + 12) {
                        void removeEntry(sourceData.entryId).then(() => {
                            toast.success(`Removed ${sourceData.slot.cardName} from binder`);
                        });
                    }
                }
                return;
            }
        }

        if (!over || typeof overData?.slotIndex !== 'number') return;
        const targetSlotIndex = overData.slotIndex;

        if (sourceData.type === 'binder-entry') {
            if (sourceData.slot.slotIndex !== targetSlotIndex) {
                void moveEntry(sourceData.entryId, targetSlotIndex, true);
            }
            return;
        }

        const occupant = resolvedSlots.find((s) => s.slotIndex === targetSlotIndex) ?? null;
        const replaceOccupant = Boolean(occupant);

        if (sourceData.type === 'collection-copy') {
            void handleAddCollectionCopy(
                sourceData.collectionEntryId,
                targetSlotIndex,
                replaceOccupant,
                occupant?.cardName,
                sourceData.cardName
            );
        } else if (sourceData.type === 'catalog-chase') {
            void handleAddChaseCard(
                sourceData.cardId,
                targetSlotIndex,
                undefined,
                replaceOccupant,
                occupant?.cardName,
                sourceData.cardName
            );
        } else if (sourceData.type === 'wishlist-chase') {
            void handleAddChaseCard(
                sourceData.cardId,
                targetSlotIndex,
                sourceData.chaseDefaults,
                replaceOccupant,
                occupant?.cardName,
                sourceData.cardName
            );
        }
    };

    const handleSelectFilledPocket = (slot: ResolvedBinderSlot) => {
        if (Date.now() - lastDragEndedAtRef.current < 150) return;
        setSelectedSlotId(slot.id);
    };

    const handleSelectEmptyPocket = (slotIndex: number) => {
        if (Date.now() - lastDragEndedAtRef.current < 150) return;
        setTargetedSlotIndex((prev) => (prev === slotIndex ? null : slotIndex));
        setPickerOpen(true);
    };

    const isPublic = binder.visibility === BinderVisibility.PUBLIC;
    const isDraggingSlot = activeDrag?.kind === 'slot';
    const draggingSlotId = activeDrag?.kind === 'slot' ? activeDrag.slot.id : null;
    const draggingOriginSlotIndex = activeDrag?.kind === 'slot' ? activeDrag.slot.slotIndex : null;
    const swapPreviewSlot =
        activeDrag?.kind === 'slot' &&
        hoveredSlotIndex !== null &&
        hoveredSlotIndex !== activeDrag.slot.slotIndex
            ? (resolvedSlots.find((s) => s.slotIndex === hoveredSlotIndex) ?? null)
            : null;
    const isSidebarDragging = activeDrag?.kind === 'picker';

    const commitPageInput = () => {
        if (pageInputDraft === null) return;
        const parsed = Number.parseInt(pageInputDraft, 10);
        if (Number.isFinite(parsed)) {
            const clamped = Math.min(displayTotalPages, Math.max(1, parsed));
            const targetStart = isDesktop
                ? Math.min(Math.floor((clamped - 1) / 2) * 2, maxStartPage)
                : Math.min(clamped - 1, maxStartPage);
            setCurrentPage(targetStart);
        }
        setPageInputDraft(null);
    };

    const addPageLabel = isDesktop ? 'Add pages' : 'Add page';
    const addPageTooltip = isDesktop ? 'Add 2-page spread' : 'Add page';

    return (
        <DndContext
            sensors={sensors}
            measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
            collisionDetection={collisionDetection}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragCancel={handleDragCancel}
            onDragEnd={handleDragEnd}
        >
            <div className='-mt-2 space-y-2.5 lg:-mt-4'>
                {/* Binder Header & Controls (acts as Top Remove Drop Zone when dragging a binder card) */}
                <div className='relative flex flex-col gap-2 rounded-xl border border-border bg-card px-3 py-2 shadow-sm lg:flex-row lg:items-center lg:justify-between'>
                    <BinderRemoveDropOverlay
                        id='binder-remove-top'
                        label='Drop above spread to remove from binder'
                        active={isDraggingSlot}
                    />

                    <div className='flex min-w-0 items-center gap-2.5'>
                        <Tooltip open={hasModalOpen ? false : undefined}>
                            <TooltipTrigger asChild>
                                <Button
                                    asChild
                                    variant='outline'
                                    size='icon'
                                    className='h-8 w-8 shrink-0 bg-background text-muted-foreground hover:text-foreground'
                                >
                                    <Link
                                        href='/dashboard/binders'
                                        aria-label='Back to binders'
                                        onClick={() => setLastOpenedBinderId(null)}
                                    >
                                        <ArrowLeft className='h-4 w-4' aria-hidden='true' />
                                    </Link>
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent side='top' className='px-2 py-1 text-xs'>
                                Back to binders
                            </TooltipContent>
                        </Tooltip>

                        <div className='min-w-0'>
                            <div className='flex flex-wrap items-center gap-2'>
                                <span
                                    aria-hidden='true'
                                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${colorStyle.dotBg}`}
                                />
                                <h1 className='truncate text-base font-bold tracking-tight text-foreground sm:text-lg'>
                                    {binder.name}
                                </h1>
                                <span className='inline-flex items-center gap-1 rounded border border-border bg-muted/50 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground'>
                                    {isPublic ? (
                                        <Globe
                                            className='h-3 w-3 text-emerald-500'
                                            aria-hidden='true'
                                        />
                                    ) : (
                                        <Lock className='h-3 w-3' aria-hidden='true' />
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
                                        className={`rounded-md px-2 py-1 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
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
                                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                    viewMode === 'spread'
                                        ? 'bg-primary text-primary-foreground'
                                        : 'text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                <BookOpen className='h-3.5 w-3.5' aria-hidden='true' />
                                Spread
                            </button>
                            <button
                                type='button'
                                aria-pressed={viewMode === 'list'}
                                onClick={() => setViewMode('list')}
                                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                    viewMode === 'list'
                                        ? 'bg-primary text-primary-foreground'
                                        : 'text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                <List className='h-3.5 w-3.5' aria-hidden='true' />
                                List
                            </button>
                        </div>

                        <Tooltip open={hasModalOpen ? false : undefined}>
                            <TooltipTrigger asChild>
                                <Button
                                    type='button'
                                    variant='outline'
                                    size='icon'
                                    aria-label='Binder settings'
                                    onClick={() => setSettingsOpen(true)}
                                    className='h-8 w-8'
                                >
                                    <Settings2 className='h-4 w-4' aria-hidden='true' />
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
                                <PanelRightClose className='h-3.5 w-3.5' aria-hidden='true' />
                            ) : (
                                <PanelRightOpen className='h-3.5 w-3.5' aria-hidden='true' />
                            )}
                            Add cards
                        </Button>
                    </div>
                </div>

                {/* Screen-reader live region for page navigation & targeted pockets */}
                <div role='status' aria-live='polite' aria-atomic='true' className='sr-only'>
                    {viewMode === 'spread'
                        ? isDesktop
                            ? `Showing pages ${safeStartPage + 1} to ${rightPageIndex + 1} of ${displayTotalPages}.`
                            : `Showing page ${safeStartPage + 1} of ${displayTotalPages}.`
                        : `Showing list view of ${resolvedSlots.length} cards.`}
                    {targetedSlotIndex !== null
                        ? ` Targeting pocket ${targetedSlotIndex + 1}.`
                        : ''}
                </div>

                {/* Main Workspace: Full-Width Spread/List + Optional Collapsible Side Picker */}
                <div className='flex items-start gap-3'>
                    <div className='min-w-0 flex-1 space-y-2.5'>
                        {viewMode === 'spread' ? (
                            <>
                                {/* Open Physical Binder Spread flanked by tall, thin Prev/Next side rails on sm+ */}
                                <div className='flex items-stretch gap-1.5 lg:gap-2'>
                                    <BinderSideNavRail
                                        id='page-turn-prev'
                                        direction='prev'
                                        isDragging={Boolean(activeDrag)}
                                        suppressTooltip={Boolean(activeDrag) || hasModalOpen}
                                        disabledWhenIdle={safeStartPage === 0}
                                        tooltipLabel='Previous page'
                                        onClick={() =>
                                            setCurrentPage((p) => Math.max(0, p - pageStep))
                                        }
                                    />

                                    <div
                                        ref={spreadContainerRef}
                                        className='flex min-w-0 flex-1 overflow-hidden rounded-xl border border-border bg-card shadow-sm'
                                    >
                                        {/* Spine accent matching binder cover */}
                                        <div
                                            aria-hidden='true'
                                            className={`w-1 shrink-0 ${colorStyle.spineBg}`}
                                        />

                                        <div className='flex min-w-0 flex-1 items-stretch gap-2 p-2 sm:p-2.5 lg:gap-3 lg:p-3'>
                                            <BinderPageGrid
                                                pageIndex={safeStartPage}
                                                cols={binder.cols}
                                                rows={binder.rows}
                                                slots={resolvedSlots}
                                                targetedSlotIndex={targetedSlotIndex}
                                                isSidebarDragging={isSidebarDragging}
                                                draggingSlotId={draggingSlotId}
                                                draggingOriginSlotIndex={draggingOriginSlotIndex}
                                                swapPreviewSlot={swapPreviewSlot}
                                                onSelectFilled={handleSelectFilledPocket}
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
                                                        targetedSlotIndex={targetedSlotIndex}
                                                        isSidebarDragging={isSidebarDragging}
                                                        draggingSlotId={draggingSlotId}
                                                        draggingOriginSlotIndex={
                                                            draggingOriginSlotIndex
                                                        }
                                                        swapPreviewSlot={swapPreviewSlot}
                                                        onSelectFilled={handleSelectFilledPocket}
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

                                    <BinderSideNavRail
                                        id='page-turn-next'
                                        direction='next'
                                        isDragging={Boolean(activeDrag)}
                                        suppressTooltip={Boolean(activeDrag) || hasModalOpen}
                                        disabledWhenIdle={isOnLastPage}
                                        isAddPage={isOnLastPage}
                                        tooltipLabel={isOnLastPage ? addPageTooltip : 'Next page'}
                                        onClick={
                                            isOnLastPage
                                                ? handleAddPage
                                                : () =>
                                                      setCurrentPage((p) =>
                                                          Math.min(maxStartPage, p + pageStep)
                                                      )
                                        }
                                    />
                                </div>

                                {/* Pagination Footer (also acts as Bottom Remove Drop Zone while dragging) */}
                                <div className='relative rounded-xl border border-border bg-card px-3 py-2 text-xs shadow-sm'>
                                    <BinderRemoveDropOverlay
                                        id='binder-remove-bottom'
                                        label='Drop below spread to remove from binder'
                                        active={isDraggingSlot}
                                    />

                                    <nav
                                        aria-label='Binder pages'
                                        className='flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between'
                                    >
                                        {/* First / Prev / Page [n] of N / Next or Add / Last */}
                                        <div className='flex flex-1 items-center justify-center gap-1.5'>
                                            <Tooltip open={hasModalOpen ? false : undefined}>
                                                <TooltipTrigger asChild>
                                                    <span className='inline-flex'>
                                                        <Button
                                                            type='button'
                                                            variant='outline'
                                                            size='icon'
                                                            aria-label='First page'
                                                            disabled={safeStartPage === 0}
                                                            onClick={() => setCurrentPage(0)}
                                                            className='h-8 w-8 shrink-0'
                                                        >
                                                            <ChevronsLeft
                                                                className='h-3.5 w-3.5'
                                                                aria-hidden='true'
                                                            />
                                                        </Button>
                                                    </span>
                                                </TooltipTrigger>
                                                <TooltipContent
                                                    side='top'
                                                    className='px-2 py-1 text-xs'
                                                >
                                                    First page
                                                </TooltipContent>
                                            </Tooltip>

                                            <Tooltip open={hasModalOpen ? false : undefined}>
                                                <TooltipTrigger asChild>
                                                    <span className='inline-flex'>
                                                        <Button
                                                            type='button'
                                                            variant='outline'
                                                            size='icon'
                                                            aria-label='Previous page'
                                                            disabled={safeStartPage === 0}
                                                            onClick={() =>
                                                                setCurrentPage((p) =>
                                                                    Math.max(0, p - pageStep)
                                                                )
                                                            }
                                                            className='h-8 w-8 shrink-0'
                                                        >
                                                            <ChevronLeft
                                                                className='h-3.5 w-3.5'
                                                                aria-hidden='true'
                                                            />
                                                        </Button>
                                                    </span>
                                                </TooltipTrigger>
                                                <TooltipContent
                                                    side='top'
                                                    className='px-2 py-1 text-xs'
                                                >
                                                    Previous page
                                                </TooltipContent>
                                            </Tooltip>

                                            <div className='flex items-center gap-1.5 px-0.5'>
                                                <span className='text-muted-foreground'>Page</span>
                                                <Input
                                                    type='text'
                                                    inputMode='numeric'
                                                    pattern='[0-9]*'
                                                    aria-label='Go to page'
                                                    value={
                                                        pageInputDraft ?? String(safeStartPage + 1)
                                                    }
                                                    onFocus={(e) => {
                                                        setPageInputDraft(
                                                            String(safeStartPage + 1)
                                                        );
                                                        e.currentTarget.select();
                                                    }}
                                                    onChange={(e) =>
                                                        setPageInputDraft(
                                                            e.target.value.replace(/[^0-9]/g, '')
                                                        )
                                                    }
                                                    onBlur={commitPageInput}
                                                    onKeyDown={(e) => {
                                                        if (e.key === 'Enter') {
                                                            e.preventDefault();
                                                            commitPageInput();
                                                            e.currentTarget.blur();
                                                        } else if (e.key === 'Escape') {
                                                            e.preventDefault();
                                                            setPageInputDraft(null);
                                                            e.currentTarget.blur();
                                                        }
                                                    }}
                                                    className='h-8 w-11 bg-background px-1.5 text-center text-xs font-medium tabular-nums'
                                                />
                                                <span className='whitespace-nowrap tabular-nums text-muted-foreground'>
                                                    of {displayTotalPages}
                                                </span>
                                            </div>

                                            <Tooltip open={hasModalOpen ? false : undefined}>
                                                <TooltipTrigger asChild>
                                                    <span className='inline-flex'>
                                                        {isOnLastPage ? (
                                                            <Button
                                                                type='button'
                                                                variant='outline'
                                                                size='icon'
                                                                aria-label={addPageLabel}
                                                                onClick={handleAddPage}
                                                                className='h-8 w-8 shrink-0 border-dashed border-primary/50 text-primary hover:bg-primary/10'
                                                            >
                                                                <Plus
                                                                    className='h-3.5 w-3.5'
                                                                    aria-hidden='true'
                                                                />
                                                            </Button>
                                                        ) : (
                                                            <Button
                                                                type='button'
                                                                variant='outline'
                                                                size='icon'
                                                                aria-label='Next page'
                                                                onClick={() =>
                                                                    setCurrentPage((p) =>
                                                                        Math.min(
                                                                            maxStartPage,
                                                                            p + pageStep
                                                                        )
                                                                    )
                                                                }
                                                                className='h-8 w-8 shrink-0'
                                                            >
                                                                <ChevronRight
                                                                    className='h-3.5 w-3.5'
                                                                    aria-hidden='true'
                                                                />
                                                            </Button>
                                                        )}
                                                    </span>
                                                </TooltipTrigger>
                                                <TooltipContent
                                                    side='top'
                                                    className='px-2 py-1 text-xs'
                                                >
                                                    {isOnLastPage ? addPageTooltip : 'Next page'}
                                                </TooltipContent>
                                            </Tooltip>

                                            <Tooltip open={hasModalOpen ? false : undefined}>
                                                <TooltipTrigger asChild>
                                                    <span className='inline-flex'>
                                                        <Button
                                                            type='button'
                                                            variant='outline'
                                                            size='icon'
                                                            aria-label='Last page'
                                                            disabled={isOnLastPage}
                                                            onClick={() =>
                                                                setCurrentPage(maxStartPage)
                                                            }
                                                            className='h-8 w-8 shrink-0'
                                                        >
                                                            <ChevronsRight
                                                                className='h-3.5 w-3.5'
                                                                aria-hidden='true'
                                                            />
                                                        </Button>
                                                    </span>
                                                </TooltipTrigger>
                                                <TooltipContent
                                                    side='top'
                                                    className='px-2 py-1 text-xs'
                                                >
                                                    Last page
                                                </TooltipContent>
                                            </Tooltip>
                                        </div>

                                        {/* Row 2 (mobile) / Right cluster (desktop): Remove trailing empty page */}
                                        <div className='flex items-center justify-center border-t border-border/60 pt-2 sm:border-l sm:border-t-0 sm:pl-2 sm:pt-0'>
                                            <Tooltip open={hasModalOpen ? false : undefined}>
                                                <TooltipTrigger asChild>
                                                    <span
                                                        tabIndex={extraPages === 0 ? 0 : undefined}
                                                        className='inline-flex rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                                                    >
                                                        <Button
                                                            type='button'
                                                            variant='outline'
                                                            size='sm'
                                                            disabled={extraPages === 0}
                                                            onClick={handleRemovePage}
                                                            className={`h-8 gap-1 px-2.5 text-xs ${
                                                                extraPages === 0
                                                                    ? 'pointer-events-none'
                                                                    : ''
                                                            }`}
                                                        >
                                                            <Minus
                                                                className='h-3.5 w-3.5'
                                                                aria-hidden='true'
                                                            />
                                                            Remove page
                                                        </Button>
                                                    </span>
                                                </TooltipTrigger>
                                                <TooltipContent
                                                    side='top'
                                                    className='px-2 py-1 text-xs'
                                                >
                                                    {extraPages > 0
                                                        ? 'Remove trailing empty page'
                                                        : 'Only added empty pages can be removed'}
                                                </TooltipContent>
                                            </Tooltip>
                                        </div>
                                    </nav>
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
                                                                    ? 'opacity-65 grayscale-[55%]'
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
                        <aside className='sticky top-16 w-[300px] shrink-0 xl:w-[320px]'>
                            <BinderPickerPanel
                                binderId={binder.id}
                                binderEntries={binderEntries}
                                collectionEntries={collectionEntries}
                                targetedSlotIndex={targetedSlotIndex}
                                onClearTargetSlot={() => setTargetedSlotIndex(null)}
                                onAddCollectionCopy={handleAddCollectionCopy}
                                onAddChaseCard={handleAddChaseCard}
                                isDraggingBinderCard={isDraggingSlot}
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
                                activeDrag.isChase ? 'opacity-65 grayscale-[55%]' : ''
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
                onDeleted={() => {
                    setLastOpenedBinderId(null);
                    router.push('/dashboard/binders');
                }}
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

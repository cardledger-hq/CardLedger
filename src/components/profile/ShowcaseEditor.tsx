'use client';

import { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
    DndContext,
    DragOverlay,
    KeyboardSensor,
    PointerSensor,
    TouchSensor,
    closestCenter,
    useDraggable,
    useDroppable,
    useSensor,
    useSensors,
    type DragEndEvent,
    type DragStartEvent
} from '@dnd-kit/core';
import { ResponsiveModal } from '@/src/components/ui/responsive-modal';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue
} from '@/src/components/ui/select';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/src/components/ui/tooltip';
import { BinderVisibility, CardCondition } from '@/prisma/generated/enums';
import { useBinderStore } from '@/src/lib/store/binderStore';
import { FrontendCollectionEntry, useCollectionStore } from '@/src/lib/store/collectionStore';
import { useCardStore } from '@/src/lib/store/cardStore';
import { ShowcaseSlotInput, useProfileStore } from '@/src/lib/store/profileStore';
import { useIsOffline } from '@/src/providers/OfflineProvider';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import { formatGradeBadge, getGradePillClassName } from '@/src/shared-types/grading';
import { VARIANT_SHORT_LABELS } from '@/src/shared-types/wishlist';
import { MAX_SHOWCASE_SLOTS } from '@/src/shared-types/profile';
import {
    AlertTriangle,
    ArrowLeft,
    ArrowRight,
    Globe,
    GripVertical,
    Lock,
    Plus,
    Search,
    Sparkles,
    X
} from 'lucide-react';
import { toast } from 'sonner';

const NONE_BINDER_VALUE = '__none__';

export interface ShowcaseEditorProps {
    /** Called after a featured binder or spotlight card update succeeds (e.g. to refresh RSC). */
    onChanged?: () => void;
    /** Optional initial slot index to open the collection picker for immediately. */
    initialPickerSlotIndex?: number | null;
}

interface ResolvedShowcaseMeta {
    entry: FrontendCollectionEntry;
    cardName: string;
    setName: string;
    imageKey: string | null;
}

type ShowcaseDragData = {
    type: 'showcase-slot';
    slotIndex: number;
    cardName: string;
};

function ShowcaseTooltip({
    suppressed,
    side = 'top',
    label,
    children
}: {
    suppressed: boolean;
    side?: 'top' | 'right' | 'bottom' | 'left';
    label: string;
    children: React.ReactNode;
}) {
    const [open, setOpen] = useState(false);
    const effectiveOpen = suppressed ? false : open;

    return (
        <Tooltip
            open={effectiveOpen}
            onOpenChange={(next) => setOpen(suppressed ? false : next)}
        >
            <TooltipTrigger asChild>{children}</TooltipTrigger>
            <TooltipContent side={side} className='px-2 py-1 text-xs'>
                {label}
            </TooltipContent>
        </Tooltip>
    );
}

function parseSlotIndex(id: string | number | undefined | null): number | null {
    if (typeof id !== 'string') return null;
    const match = /^showcase-(?:slot|card)-(\d+)$/.exec(id);
    if (!match) return null;
    const idx = Number(match[1]);
    return Number.isInteger(idx) && idx >= 0 && idx < MAX_SHOWCASE_SLOTS ? idx : null;
}

function ShowcaseSlotCell({
    slotIndex,
    meta,
    activeDragSlotIndex,
    onOpenPicker,
    onSwap,
    onRemove
}: {
    slotIndex: number;
    meta: ResolvedShowcaseMeta | null;
    activeDragSlotIndex: number | null;
    onOpenPicker: (slotIndex: number) => void;
    onSwap: (from: number, to: number) => void;
    onRemove: (slotIndex: number) => void;
}) {
    const isDraggingAny = activeDragSlotIndex !== null;
    const isSelfDragging = activeDragSlotIndex === slotIndex;

    const { setNodeRef: setDropRef, isOver } = useDroppable({
        id: `showcase-slot-${slotIndex}`,
        data: { slotIndex }
    });

    const {
        setNodeRef: setDragRef,
        listeners,
        attributes,
        isDragging
    } = useDraggable({
        id: `showcase-card-${slotIndex}`,
        data: meta
            ? ({
                  type: 'showcase-slot',
                  slotIndex,
                  cardName: meta.cardName
              } satisfies ShowcaseDragData)
            : undefined,
        disabled: !meta
    });

    const enterPressedHereRef = useRef(false);
    const dndKeyDown = listeners?.onKeyDown as
        | ((event: React.KeyboardEvent<HTMLButtonElement>) => void)
        | undefined;

    if (!meta) {
        const showDropHighlight = isOver && isDraggingAny;
        return (
            <div ref={setDropRef} data-testid={`showcase-slot-${slotIndex}`} className='flex h-full'>
                <ShowcaseTooltip
                    suppressed={isDraggingAny}
                    label={`Pin a card to slot ${slotIndex + 1}`}
                >
                    <button
                        type='button'
                        onClick={() => onOpenPicker(slotIndex)}
                        className={`relative flex h-full w-full flex-col items-center justify-center rounded-lg border border-dashed p-3 text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            showDropHighlight
                                ? 'border-primary bg-primary/10 text-primary ring-2 ring-primary ring-offset-2 ring-offset-card'
                                : 'border-border bg-muted/20 text-muted-foreground hover:border-primary hover:text-foreground'
                        }`}
                    >
                        <div aria-hidden='true' className='aspect-[2.5/3.5] w-full' />
                        <div className='absolute inset-0 flex flex-col items-center justify-center gap-2 p-3'>
                            <Plus className='h-5 w-5' aria-hidden='true' />
                            <span className='text-xs font-medium'>Slot {slotIndex + 1}</span>
                            <span className='text-[11px]'>
                                {showDropHighlight ? 'Drop to move here' : 'Pin card'}
                            </span>
                        </div>
                    </button>
                </ShowcaseTooltip>
            </div>
        );
    }

    const { entry, cardName, setName, imageKey } = meta;
    const isGraded =
        entry.condition === CardCondition.graded && Boolean(entry.gradingCompany) && Boolean(entry.grade);
    const willSwap = isOver && isDraggingAny && !isSelfDragging;

    return (
        <div
            ref={setDropRef}
            data-testid={`showcase-slot-${slotIndex}`}
            className={`group flex flex-col overflow-hidden rounded-lg border bg-card transition-all ${
                willSwap
                    ? 'border-primary ring-2 ring-primary ring-offset-2 ring-offset-card'
                    : 'border-border'
            } ${isDragging ? 'opacity-40' : ''}`}
        >
            <ShowcaseTooltip
                suppressed={isDraggingAny}
                label='Drag to reorder or click to replace'
            >
                <button
                    ref={setDragRef}
                    {...listeners}
                    {...attributes}
                    type='button'
                    onClick={() => {
                        if (!isDragging) onOpenPicker(slotIndex);
                    }}
                    onBlur={() => {
                        enterPressedHereRef.current = false;
                    }}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && !isDragging) {
                            e.preventDefault();
                            e.stopPropagation();
                            enterPressedHereRef.current = true;
                            return;
                        }
                        dndKeyDown?.(e);
                    }}
                    onKeyUp={(e) => {
                        if (e.key === 'Enter' && !isDragging) {
                            const startedHere = enterPressedHereRef.current;
                            enterPressedHereRef.current = false;
                            if (!startedHere) return;
                            e.preventDefault();
                            e.stopPropagation();
                            onOpenPicker(slotIndex);
                        }
                    }}
                    aria-label={`Slot ${slotIndex + 1}: ${cardName}. Press Enter to replace or Space to drag and reorder.`}
                    className='relative aspect-[2.5/3.5] w-full cursor-grab touch-none overflow-hidden bg-muted text-left active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'
                >
                    <ResilientImage
                        loader={r2ImageLoader}
                        src={imageKey}
                        alt={cardName}
                        fill
                        sizes='192px'
                        className='object-cover'
                    />
                    <span className='absolute left-1.5 top-1.5 rounded bg-background/85 px-1.5 py-0.5 text-[10px] font-semibold text-foreground backdrop-blur-sm'>
                        #{slotIndex + 1}
                    </span>
                    <span
                        aria-hidden='true'
                        className='absolute right-1.5 top-1.5 rounded bg-background/80 p-0.5 text-muted-foreground opacity-80 backdrop-blur-sm transition-opacity group-hover:opacity-100'
                    >
                        <GripVertical className='h-3.5 w-3.5' />
                    </span>
                    {isGraded && (
                        <span
                            className={`absolute bottom-1.5 left-1.5 rounded border px-1.5 py-0.5 text-[10px] font-bold ${getGradePillClassName(entry.gradingCompany!, entry.grade!)}`}
                        >
                            {formatGradeBadge(entry.gradingCompany!, entry.grade!)}
                        </span>
                    )}
                    {willSwap && (
                        <div className='pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-primary/20 backdrop-blur-[1px]'>
                            <span className='rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground shadow'>
                                Swap
                            </span>
                        </div>
                    )}
                </button>
            </ShowcaseTooltip>

            <div className='flex flex-1 flex-col gap-1.5 p-2'>
                <div className='min-w-0'>
                    <p className='truncate text-xs font-semibold text-foreground'>{cardName}</p>
                    <p className='truncate text-[10px] text-muted-foreground'>
                        {setName} · {VARIANT_SHORT_LABELS[entry.variant]}
                    </p>
                </div>

                <div className='mt-auto flex items-center justify-between gap-1 pt-1'>
                    <div className='flex items-center gap-0.5'>
                        <ShowcaseTooltip
                            suppressed={isDraggingAny || slotIndex === 0}
                            label='Move left'
                        >
                            <Button
                                type='button'
                                variant='ghost'
                                size='icon'
                                disabled={slotIndex === 0}
                                onClick={() => onSwap(slotIndex, slotIndex - 1)}
                                aria-label={`Move slot ${slotIndex + 1} left`}
                                className='h-6 w-6 text-muted-foreground'
                            >
                                <ArrowLeft className='h-3 w-3' aria-hidden='true' />
                            </Button>
                        </ShowcaseTooltip>
                        <ShowcaseTooltip
                            suppressed={isDraggingAny || slotIndex === MAX_SHOWCASE_SLOTS - 1}
                            label='Move right'
                        >
                            <Button
                                type='button'
                                variant='ghost'
                                size='icon'
                                disabled={slotIndex === MAX_SHOWCASE_SLOTS - 1}
                                onClick={() => onSwap(slotIndex, slotIndex + 1)}
                                aria-label={`Move slot ${slotIndex + 1} right`}
                                className='h-6 w-6 text-muted-foreground'
                            >
                                <ArrowRight className='h-3 w-3' aria-hidden='true' />
                            </Button>
                        </ShowcaseTooltip>
                    </div>

                    <ShowcaseTooltip suppressed={isDraggingAny} label='Remove from showcase'>
                        <Button
                            type='button'
                            variant='ghost'
                            size='icon'
                            onClick={() => onRemove(slotIndex)}
                            aria-label={`Remove ${cardName} from slot ${slotIndex + 1}`}
                            className='h-6 w-6 text-muted-foreground hover:bg-red-500/15 hover:text-red-600 focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-red-500/20 dark:hover:text-red-400'
                        >
                            <X className='h-3.5 w-3.5' aria-hidden='true' />
                        </Button>
                    </ShowcaseTooltip>
                </div>
            </div>
        </div>
    );
}

export function ShowcaseEditor({
    onChanged,
    initialPickerSlotIndex = null
}: ShowcaseEditorProps = {}) {
    const isOffline = useIsOffline();
    const profile = useProfileStore((s) => s.profile);
    const showcaseCards = useProfileStore((s) => s.showcaseCards);
    const updateDisplay = useProfileStore((s) => s.updateDisplay);
    const setShowcaseSlots = useProfileStore((s) => s.setShowcaseSlots);

    const binders = useBinderStore((s) => s.binders);
    const collectionEntries = useCollectionStore((s) => s.entries);
    const collectionStatus = useCollectionStore((s) => s.status);
    const cardMap = useCardStore((s) => s.cardMap);
    const names = useCardStore((s) => s.names);
    const sets = useCardStore((s) => s.sets);

    const [pickerSlotIndex, setPickerSlotIndex] = useState<number | null>(initialPickerSlotIndex);
    const [pickerSearch, setPickerSearch] = useState('');
    const [gradedOnly, setGradedOnly] = useState(false);
    const [activeDragSlotIndex, setActiveDragSlotIndex] = useState<number | null>(null);
    const [liveAnnouncement, setLiveAnnouncement] = useState('');
    const isClient = useSyncExternalStore(
        () => () => {},
        () => true,
        () => false
    );

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
        useSensor(KeyboardSensor)
    );

    const collectionById = useMemo(
        () => new Map(collectionEntries.map((entry) => [entry.id, entry])),
        [collectionEntries]
    );

    const selectedBinderId = profile?.showcaseBinderId ?? NONE_BINDER_VALUE;
    const selectedBinder = useMemo(
        () =>
            selectedBinderId !== NONE_BINDER_VALUE
                ? (binders.find((b) => b.id === selectedBinderId) ?? null)
                : null,
        [binders, selectedBinderId]
    );

    // Until the collection store is hydrated, entries missing from
    // `collectionById` are NOT stale pins — persisting that view would
    // silently drop the rest of the showcase (full-replace semantics).
    const collectionHydrated = collectionStatus.startsWith('ready');

    const slotAssignments = useMemo(() => {
        const bySlot = new Map<number, string>();
        for (const item of showcaseCards) {
            if (collectionHydrated && !collectionById.has(item.collectionEntryId)) {
                continue;
            }
            bySlot.set(item.slotIndex, item.collectionEntryId);
        }
        return bySlot;
    }, [showcaseCards, collectionById, collectionHydrated]);

    const pinnedEntryIds = useMemo(
        () => new Set(Array.from(slotAssignments.values())),
        [slotAssignments]
    );

    const resolveCollectionMeta = (entryId: string): ResolvedShowcaseMeta | null => {
        const entry = collectionById.get(entryId);
        if (!entry) return null;
        const idx = cardMap.get(entry.cardId);
        const setMeta = idx ? sets[idx.s] : null;
        return {
            entry,
            cardName: (idx ? names[idx.n] : undefined) ?? entry.cardId,
            setName: setMeta?.name ?? 'Unknown Set',
            imageKey: idx?.img ?? null
        };
    };

    const pickerEntries = useMemo(() => {
        const query = pickerSearch.trim().toLowerCase();
        return collectionEntries.filter((entry) => {
            if (gradedOnly && entry.condition !== CardCondition.graded) {
                return false;
            }
            if (!query) return true;
            const idx = cardMap.get(entry.cardId);
            const setMeta = idx ? sets[idx.s] : null;
            const name = ((idx ? names[idx.n] : '') ?? '').toLowerCase();
            const setName = (setMeta?.name ?? '').toLowerCase();
            const number = (idx?.num ?? '').toLowerCase();
            return name.includes(query) || setName.includes(query) || number.includes(query);
        });
    }, [collectionEntries, gradedOnly, pickerSearch, cardMap, names, sets]);

    const persistSlots = async (
        nextMap: Map<number, string>,
        successMessage: string,
        announcement?: string
    ) => {
        if (!collectionHydrated) {
            toast.error('Still loading your collection — try again in a moment.');
            return;
        }
        const payload: ShowcaseSlotInput[] = [];
        for (let i = 0; i < MAX_SHOWCASE_SLOTS; i += 1) {
            const entryId = nextMap.get(i);
            if (entryId) {
                payload.push({ slotIndex: i, collectionEntryId: entryId });
            }
        }
        const ok = await setShowcaseSlots(payload);
        if (ok) {
            setLiveAnnouncement(announcement ?? successMessage);
            toast.success(
                isOffline ? `${successMessage} (saved locally — reconnect to sync)` : successMessage
            );
            onChanged?.();
        }
    };

    const handleBinderChange = async (value: string) => {
        const nextId = value === NONE_BINDER_VALUE ? null : value;
        const outcome = await updateDisplay({ showcaseBinderId: nextId });
        if (outcome === 'saved' || outcome === 'queued') {
            const base = nextId ? 'Featured binder updated' : 'Featured binder cleared';
            setLiveAnnouncement(base);
            toast.success(
                outcome === 'queued' ? `${base} (saved locally — reconnect to sync)` : base
            );
            onChanged?.();
        } else if (outcome === 'ignored') {
            toast.info('Your profile changed elsewhere — showing the latest version.');
            onChanged?.();
        }
    };

    const openPickerForSlot = (slotIndex: number) => {
        setPickerSlotIndex(slotIndex);
        setPickerSearch('');
        setGradedOnly(false);
    };

    const handlePickCard = async (entryId: string) => {
        if (pickerSlotIndex === null) return;
        const slot = pickerSlotIndex;
        const meta = resolveCollectionMeta(entryId);
        const nextMap = new Map(slotAssignments);
        nextMap.set(slot, entryId);
        setPickerSlotIndex(null);
        setPickerSearch('');
        await persistSlots(
            nextMap,
            'Spotlight card updated',
            meta ? `Pinned ${meta.cardName} to slot ${slot + 1}.` : `Updated slot ${slot + 1}.`
        );
    };

    const handleRemoveSlot = async (slotIndex: number) => {
        const entryId = slotAssignments.get(slotIndex);
        const meta = entryId ? resolveCollectionMeta(entryId) : null;
        const nextMap = new Map(slotAssignments);
        nextMap.delete(slotIndex);
        await persistSlots(
            nextMap,
            'Spotlight slot cleared',
            meta
                ? `Removed ${meta.cardName} from slot ${slotIndex + 1}.`
                : `Cleared slot ${slotIndex + 1}.`
        );
    };

    const handleSwapSlots = async (a: number, b: number) => {
        if (a === b || b < 0 || b >= MAX_SHOWCASE_SLOTS) return;
        const valA = slotAssignments.get(a);
        const valB = slotAssignments.get(b);
        const metaA = valA ? resolveCollectionMeta(valA) : null;
        const metaB = valB ? resolveCollectionMeta(valB) : null;
        const nextMap = new Map(slotAssignments);
        if (valB) nextMap.set(a, valB);
        else nextMap.delete(a);
        if (valA) nextMap.set(b, valA);
        else nextMap.delete(b);

        const message =
            metaA && metaB
                ? `Swapped ${metaA.cardName} (slot ${a + 1}) with ${metaB.cardName} (slot ${b + 1}).`
                : metaA
                  ? `Moved ${metaA.cardName} to slot ${b + 1}.`
                  : 'Showcase order updated.';

        await persistSlots(nextMap, 'Showcase order updated', message);
    };

    const handleDragStart = (event: DragStartEvent) => {
        const slotIdx = parseSlotIndex(event.active.id);
        setActiveDragSlotIndex(slotIdx);
    };

    const handleDragEnd = (event: DragEndEvent) => {
        setActiveDragSlotIndex(null);
        const fromIdx = parseSlotIndex(event.active.id);
        const toIdx = parseSlotIndex(event.over?.id);
        if (fromIdx === null || toIdx === null || fromIdx === toIdx) return;
        void handleSwapSlots(fromIdx, toIdx);
    };

    const handleDragCancel = () => {
        setActiveDragSlotIndex(null);
    };

    const activeDragMeta =
        activeDragSlotIndex !== null
            ? (() => {
                  const id = slotAssignments.get(activeDragSlotIndex);
                  return id ? resolveCollectionMeta(id) : null;
              })()
            : null;

    const getCardNameFromActive = (id: string | number | undefined): string => {
        const idx = parseSlotIndex(id);
        if (idx === null) return 'card';
        const entryId = slotAssignments.get(idx);
        return (entryId ? resolveCollectionMeta(entryId)?.cardName : null) ?? `slot ${idx + 1}`;
    };

    return (
        <div className='space-y-6'>
            <div role='status' aria-live='polite' className='sr-only'>
                {liveAnnouncement}
            </div>

            {/* Featured Binder picker */}
            <div className='space-y-2'>
                <Label htmlFor='featured-binder-select'>Featured binder</Label>
                <div className='flex flex-col gap-2 sm:flex-row sm:items-center'>
                    <Select
                        value={selectedBinderId}
                        onValueChange={(v) => void handleBinderChange(v)}
                    >
                        <SelectTrigger id='featured-binder-select' className='sm:max-w-sm'>
                            <SelectValue placeholder='Choose a featured binder' />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value={NONE_BINDER_VALUE}>None</SelectItem>
                            {binders.map((binder) => (
                                <SelectItem key={binder.id} value={binder.id}>
                                    <span className='flex items-center gap-2'>
                                        {binder.visibility === BinderVisibility.PUBLIC ? (
                                            <Globe className='h-3.5 w-3.5 text-emerald-500' />
                                        ) : (
                                            <Lock className='h-3.5 w-3.5 text-muted-foreground' />
                                        )}
                                        <span>{binder.name}</span>
                                        <span className='text-[11px] text-muted-foreground'>
                                            ({binder.cols}×{binder.rows})
                                        </span>
                                    </span>
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    {selectedBinder && (
                        <Link
                            href={`/binders/${encodeURIComponent(selectedBinder.id)}`}
                            className='text-xs font-medium text-primary hover:underline'
                        >
                            Open binder
                        </Link>
                    )}
                </div>

                {selectedBinder?.visibility === BinderVisibility.PRIVATE && (
                    <p className='flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400'>
                        <AlertTriangle className='h-3.5 w-3.5 shrink-0' />
                        <span>
                            This binder is currently Private — visitors won&apos;t see it on your
                            profile until you make it Public.
                        </span>
                    </p>
                )}

                {binders.length === 0 && (
                    <p className='text-xs text-muted-foreground'>
                        Create a binder in{' '}
                        <Link href='/binders' className='text-primary hover:underline'>
                            Binders
                        </Link>{' '}
                        to feature it at the top of your profile.
                    </p>
                )}
            </div>

            {/* 4 Owned Spotlight Cards with Drag-and-Drop + Arrows + Tooltips */}
            <div className='space-y-2'>
                <div className='flex flex-wrap items-center justify-between gap-2'>
                    <div className='space-y-0.5'>
                        <div className='flex items-center gap-1.5'>
                            <Sparkles className='h-4 w-4 text-primary' aria-hidden='true' />
                            <span className='text-sm font-medium'>Spotlight cards (up to 4)</span>
                        </div>
                        <p className='text-[11px] text-muted-foreground'>
                            Drag cards or use arrows to reorder · Click a card to replace
                        </p>
                    </div>
                    <span className='text-xs tabular-nums text-muted-foreground'>
                        {slotAssignments.size} / {MAX_SHOWCASE_SLOTS} pinned
                    </span>
                </div>

                <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                    onDragCancel={handleDragCancel}
                    accessibility={{
                        screenReaderInstructions: {
                            draggable:
                                'Press Space to pick up this spotlight card, use Left and Right arrow keys to pick a target slot, Space again to drop, or Escape to cancel. Press Enter to replace the card.'
                        },
                        announcements: {
                            onDragStart({ active }) {
                                const fromIdx = parseSlotIndex(active.id);
                                const name = getCardNameFromActive(active.id);
                                return `Picked up ${name} from slot ${(fromIdx ?? 0) + 1}.`;
                            },
                            onDragOver({ active, over }) {
                                const name = getCardNameFromActive(active.id);
                                const toIdx = parseSlotIndex(over?.id);
                                if (toIdx === null) return `${name} is not over a showcase slot.`;
                                return `${name} is over slot ${toIdx + 1}.`;
                            },
                            onDragEnd({ active, over }) {
                                const name = getCardNameFromActive(active.id);
                                const toIdx = parseSlotIndex(over?.id);
                                if (toIdx === null) return `Stopped dragging ${name}.`;
                                return `Moved ${name} to slot ${toIdx + 1}.`;
                            },
                            onDragCancel({ active }) {
                                const name = getCardNameFromActive(active.id);
                                return `Cancelled moving ${name}.`;
                            }
                        }
                    }}
                >
                    <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
                        {Array.from({ length: MAX_SHOWCASE_SLOTS }).map((_, slotIndex) => {
                            const entryId = slotAssignments.get(slotIndex);
                            const meta = entryId ? resolveCollectionMeta(entryId) : null;
                            return (
                                <ShowcaseSlotCell
                                    key={slotIndex}
                                    slotIndex={slotIndex}
                                    meta={meta}
                                    activeDragSlotIndex={activeDragSlotIndex}
                                    onOpenPicker={openPickerForSlot}
                                    onSwap={(from, to) => void handleSwapSlots(from, to)}
                                    onRemove={(slot) => void handleRemoveSlot(slot)}
                                />
                            );
                        })}
                    </div>

                    {isClient
                        ? createPortal(
                              <DragOverlay dropAnimation={null} zIndex={100}>
                                  {activeDragMeta && (
                                      <div className='w-32 rotate-[1.5deg] overflow-hidden rounded-lg border-2 border-primary bg-card shadow-xl'>
                                          <div className='relative aspect-[2.5/3.5] w-full bg-muted'>
                                              <ResilientImage
                                                  loader={r2ImageLoader}
                                                  src={activeDragMeta.imageKey}
                                                  alt={activeDragMeta.cardName}
                                                  fill
                                                  sizes='192px'
                                                  className='object-cover'
                                              />
                                          </div>
                                          <p className='truncate px-2 py-1 text-[11px] font-semibold text-foreground'>
                                              {activeDragMeta.cardName}
                                          </p>
                                      </div>
                                  )}
                              </DragOverlay>,
                              document.body
                          )
                        : null}
                </DndContext>
            </div>

            {/* Collection Copy Picker Modal */}
            <ResponsiveModal
                open={pickerSlotIndex !== null}
                onOpenChange={(open) => !open && setPickerSlotIndex(null)}
                title={
                    <>
                        Pick spotlight card
                        {pickerSlotIndex !== null ? ` (Slot ${pickerSlotIndex + 1})` : ''}
                    </>
                }
                description='Choose an owned card copy from your collection to pin to your profile showcase.'
                contentClassName='max-h-[85vh] overflow-hidden sm:max-w-2xl'
                dialogOnly
            >
                    <div className='flex flex-wrap items-center gap-2'>
                        <div className='relative flex-1'>
                            <Search className='pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground' />
                            <Input
                                value={pickerSearch}
                                onChange={(e) => setPickerSearch(e.target.value)}
                                placeholder='Filter your collection by card, set, or #…'
                                className='pl-9'
                                autoFocus
                            />
                        </div>
                        <Button
                            type='button'
                            variant={gradedOnly ? 'default' : 'outline'}
                            size='sm'
                            onClick={() => setGradedOnly((prev) => !prev)}
                        >
                            Graded only
                        </Button>
                    </div>

                    <div className='max-h-[50vh] overflow-y-auto pr-1'>
                        {collectionEntries.length === 0 ? (
                            <p className='py-8 text-center text-sm text-muted-foreground'>
                                Your collection is empty. Add cards first to pin them to your
                                showcase.
                            </p>
                        ) : pickerEntries.length === 0 ? (
                            <p className='py-8 text-center text-sm text-muted-foreground'>
                                No matching owned cards.
                            </p>
                        ) : (
                            <div className='grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4'>
                                {pickerEntries.slice(0, 120).map((entry) => {
                                    // Same meta resolution as the slot cells.
                                    const meta = resolveCollectionMeta(entry.id)!;
                                    const { cardName, setName, imageKey } = meta;
                                    const isCurrentSlot =
                                        pickerSlotIndex !== null &&
                                        slotAssignments.get(pickerSlotIndex) === entry.id;
                                    const isPinnedElsewhere =
                                        pinnedEntryIds.has(entry.id) && !isCurrentSlot;
                                    const isGraded =
                                        entry.condition === CardCondition.graded &&
                                        entry.gradingCompany &&
                                        entry.grade;

                                    return (
                                        <button
                                            key={entry.id}
                                            type='button'
                                            disabled={isPinnedElsewhere}
                                            onClick={() => void handlePickCard(entry.id)}
                                            className={`flex flex-col overflow-hidden rounded-lg border p-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                                isCurrentSlot
                                                    ? 'border-primary bg-primary/5'
                                                    : isPinnedElsewhere
                                                      ? 'cursor-not-allowed border-border opacity-50'
                                                      : 'border-border bg-card hover:border-primary'
                                            }`}
                                        >
                                            <div className='relative aspect-[2.5/3.5] w-full overflow-hidden rounded bg-muted'>
                                                <ResilientImage
                                                    loader={r2ImageLoader}
                                                    src={imageKey}
                                                    alt={cardName}
                                                    fill
                                                    sizes='192px'
                                                    className='object-cover'
                                                />
                                                {isGraded && (
                                                    <span
                                                        className={`absolute bottom-1 left-1 rounded border px-1 py-0.5 text-[9px] font-bold ${getGradePillClassName(entry.gradingCompany!, entry.grade!)}`}
                                                    >
                                                        {formatGradeBadge(
                                                            entry.gradingCompany!,
                                                            entry.grade!
                                                        )}
                                                    </span>
                                                )}
                                            </div>
                                            <p className='mt-1.5 truncate text-xs font-medium text-foreground'>
                                                {cardName}
                                            </p>
                                            <p className='truncate text-[10px] text-muted-foreground'>
                                                {setName} · {VARIANT_SHORT_LABELS[entry.variant]}
                                            </p>
                                            {isPinnedElsewhere && (
                                                <span className='mt-0.5 text-[10px] font-medium text-muted-foreground'>
                                                    Already pinned
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
            </ResponsiveModal>
        </div>
    );
}

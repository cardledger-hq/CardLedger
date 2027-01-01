'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter
} from '@/src/components/ui/dialog';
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
import { CardCondition, CardVariant, TradeStatus } from '@/prisma/generated/enums';
import { getSlotCoordinates, getSlotIndexFromCoordinates } from '@/src/shared-types/binder';
import {
    formatBinderDate,
    getFulfillableCollectionCopies,
    ResolvedBinderSlot
} from '@/src/shared-types/binderView';
import {
    RAW_CONDITION_LABEL,
    formatGradeBadge
} from '@/src/shared-types/grading';
import {
    getTradeStatusPillClasses,
    TRADE_STATUS_BADGE_LABELS,
    VARIANT_DISPLAY_LABELS
} from '@/src/shared-types/wishlist';
import { FrontendCollectionEntry } from '@/src/lib/store/collectionStore';
import { FrontendBinderEntry, useBinderStore } from '@/src/lib/store/binderStore';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { AddToCollectionModal } from '@/src/components/portfolio/AddToCollectionModal';
import { CollectionManagerModal } from '@/src/components/portfolio/CollectionManagerModal';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import {
    ArrowRightLeft,
    Calendar,
    ExternalLink,
    Plus,
    SlidersHorizontal,
    Sparkles,
    Trash2
} from 'lucide-react';
import { toast } from 'sonner';

export interface BinderSlotModalProps {
    isOpen: boolean;
    onClose: () => void;
    slot: ResolvedBinderSlot | null;
    allSlots: readonly ResolvedBinderSlot[];
    binderEntries: readonly FrontendBinderEntry[];
    collectionEntries: readonly FrontendCollectionEntry[];
    cols: number;
    rows: number;
    totalPages: number;
}

export function BinderSlotModal(props: BinderSlotModalProps) {
    if (!props.isOpen || !props.slot) return null;
    return (
        <BinderSlotModalContent
            key={`${props.slot.id}-${props.slot.slotIndex}`}
            {...props}
            slot={props.slot}
        />
    );
}

function BinderSlotModalContent({
    isOpen,
    onClose,
    slot,
    allSlots,
    binderEntries,
    collectionEntries,
    cols,
    rows,
    totalPages
}: Omit<BinderSlotModalProps, 'slot'> & { slot: ResolvedBinderSlot }) {
    const updateEntry = useBinderStore((s) => s.updateEntry);
    const moveEntry = useBinderStore((s) => s.moveEntry);
    const removeEntry = useBinderStore((s) => s.removeEntry);
    const formatPrice = useFormatPrice();

    const coords = getSlotCoordinates(slot.slotIndex, cols, rows);

    const [note, setNote] = useState(slot.note ?? '');
    const [targetPage, setTargetPage] = useState(coords.page + 1); // 1-based UI
    const [targetRow, setTargetRow] = useState(coords.row + 1);
    const [targetCol, setTargetCol] = useState(coords.col + 1);
    const [addAndFulfillOpen, setAddAndFulfillOpen] = useState(false);
    const [manageCopyOpen, setManageCopyOpen] = useState(false);

    const targetSlotIndex = getSlotIndexFromCoordinates(
        targetPage - 1,
        targetRow - 1,
        targetCol - 1,
        cols,
        rows
    );

    const targetOccupant = useMemo(
        () => allSlots.find((s) => s.slotIndex === targetSlotIndex && s.id !== slot.id) ?? null,
        [allSlots, targetSlotIndex, slot.id]
    );

    const fulfillableCopies = useMemo(() => {
        if (!slot.isChase) return [];
        return getFulfillableCollectionCopies(slot.cardId, collectionEntries, binderEntries);
    }, [slot.isChase, slot.cardId, collectionEntries, binderEntries]);

    const handleSaveNote = async () => {
        try {
            await updateEntry(slot.id, { note: note.trim() || null });
            toast.success('Slot note saved');
        } catch {
            // Store rolls back and displays error toast
        }
    };

    const handleMove = async () => {
        if (targetSlotIndex === slot.slotIndex) return;
        try {
            await moveEntry(slot.id, targetSlotIndex, true);
            toast.success(
                targetOccupant
                    ? `Swapped with ${targetOccupant.cardName}`
                    : `Moved to Page ${targetPage} · Row ${targetRow}, Col ${targetCol}`
            );
            onClose();
        } catch {
            // Store rolls back and displays error toast
        }
    };

    const handleRemove = async () => {
        try {
            await removeEntry(slot.id);
            toast.success('Removed from binder');
            onClose();
        } catch {
            // Store rolls back and displays error toast
        }
    };

    const handleFulfillWithCopy = (collectionEntryId: string) => {
        // Optimistic update happens synchronously inside binderStore; close immediately for 0ms local-first UX.
        void updateEntry(slot.id, { fulfillWithCollectionEntryId: collectionEntryId })
            .then(() => {
                // Toast only once the fulfillment actually landed (audit G2).
                toast.success('Chase slot fulfilled');
            })
            .catch(() => {
                // Store rolls back and displays error toast
            });
        onClose();
    };

    const isGraded =
        !slot.isChase &&
        slot.condition === CardCondition.graded &&
        slot.gradingCompany &&
        slot.grade;

    const acquiredLabel = formatBinderDate(slot.acquiredAt);

    return (
        <>
            <Dialog
                open={isOpen && !addAndFulfillOpen && !manageCopyOpen}
                onOpenChange={(open) => !open && onClose()}
            >
                <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-lg'>
                    <DialogHeader>
                        <DialogTitle className='flex items-center gap-2'>
                            <span className='truncate'>{slot.cardName}</span>
                            {slot.isChase && (
                                <span className='rounded border border-border bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground'>
                                    Chase
                                </span>
                            )}
                        </DialogTitle>
                        <DialogDescription>
                            {slot.setName} #{slot.cardNumber}
                            {slot.printedTotal > 0 ? `/${slot.printedTotal}` : ''} · Page{' '}
                            {coords.page + 1} · Row {coords.row + 1}, Col {coords.col + 1}
                        </DialogDescription>
                    </DialogHeader>

                    <div className='space-y-4'>
                        {/* Top Card Preview + Copy Metadata */}
                        <div className='flex gap-4'>
                            <div
                                className={`relative aspect-[2.5/3.5] w-24 shrink-0 overflow-hidden rounded-lg border bg-muted sm:w-28 ${
                                    slot.isChase
                                        ? 'border-dashed border-muted-foreground/65'
                                        : 'border-border'
                                }`}
                            >
                                <ResilientImage
                                    loader={r2ImageLoader}
                                    src={slot.imageKey}
                                    alt={slot.cardName}
                                    fill
                                    sizes='192px'
                                    className={`object-cover ${
                                        slot.isChase ? 'opacity-65 grayscale-[55%]' : ''
                                    }`}
                                />
                            </div>

                            <div className='flex min-w-0 flex-1 flex-col gap-2 text-xs'>
                                {!slot.isChase ? (
                                    <>
                                        <div className='flex flex-wrap items-center gap-1.5'>
                                            {slot.variant && (
                                                <span className='rounded border border-border bg-muted/60 px-2 py-0.5 font-medium text-foreground'>
                                                    {VARIANT_DISPLAY_LABELS[slot.variant]}
                                                </span>
                                            )}
                                            <span className='rounded border border-border bg-muted/40 px-2 py-0.5 text-muted-foreground'>
                                                {isGraded
                                                    ? formatGradeBadge(
                                                          slot.gradingCompany,
                                                          slot.grade
                                                      )
                                                    : RAW_CONDITION_LABEL}
                                            </span>
                                            {slot.tradeStatus !== TradeStatus.NONE && (
                                                <span
                                                    className={`rounded border px-2 py-0.5 font-semibold ${getTradeStatusPillClasses(slot.tradeStatus)}`}
                                                >
                                                    {TRADE_STATUS_BADGE_LABELS[slot.tradeStatus]}
                                                </span>
                                            )}
                                        </div>

                                        <div className='space-y-2 rounded-lg border border-border/70 bg-muted/20 p-2.5'>
                                            <div className='grid grid-cols-2 gap-2'>
                                                <div>
                                                    <span className='block text-[10px] text-muted-foreground'>
                                                        Market
                                                    </span>
                                                    <span className='text-sm font-semibold tabular-nums text-foreground'>
                                                        {slot.marketPrice !== null
                                                            ? formatPrice(slot.marketPrice)
                                                            : 'Unpriced'}
                                                    </span>
                                                </div>
                                                <div>
                                                    <span className='block text-[10px] text-muted-foreground'>
                                                        Cost paid
                                                    </span>
                                                    <span className='text-sm font-medium tabular-nums text-foreground'>
                                                        {slot.purchasePrice !== null
                                                            ? formatPrice(slot.purchasePrice)
                                                            : '—'}
                                                    </span>
                                                </div>
                                            </div>
                                            {acquiredLabel && (
                                                <div className='flex items-center gap-1.5 border-t border-border/60 pt-1.5 text-[11px] text-muted-foreground'>
                                                    <Calendar
                                                        className='h-3 w-3 shrink-0'
                                                        aria-hidden='true'
                                                    />
                                                    <span>
                                                        Acquired{' '}
                                                        <strong className='font-medium text-foreground'>
                                                            {acquiredLabel}
                                                        </strong>
                                                    </span>
                                                </div>
                                            )}
                                        </div>

                                        {slot.askingPrice !== null && (
                                            <p className='text-muted-foreground'>
                                                Asking / Trade value:{' '}
                                                <strong className='tabular-nums text-foreground'>
                                                    {formatPrice(slot.askingPrice)}
                                                </strong>
                                            </p>
                                        )}
                                    </>
                                ) : (
                                    <p className='text-muted-foreground'>
                                        Placeholder chase slot. Fulfill it with an owned copy to
                                        turn this pocket into a live collection entry.
                                    </p>
                                )}

                                <div className='mt-auto flex flex-wrap items-center gap-2 pt-0.5'>
                                    {!slot.isChase && slot.collectionEntryId && (
                                        <Button
                                            type='button'
                                            variant='outline'
                                            size='sm'
                                            onClick={() => setManageCopyOpen(true)}
                                            className='h-7 gap-1.5 bg-background px-2.5 text-xs'
                                        >
                                            <SlidersHorizontal
                                                className='h-3 w-3'
                                                aria-hidden='true'
                                            />
                                            Manage collection entry
                                        </Button>
                                    )}
                                    <Link
                                        href={`/cards/${encodeURIComponent(slot.cardId)}`}
                                        prefetch={false}
                                        className='inline-flex w-fit items-center gap-1 font-medium text-primary hover:underline'
                                    >
                                        View card page
                                        <ExternalLink className='h-3 w-3' aria-hidden='true' />
                                    </Link>
                                </div>
                            </div>
                        </div>

                        {/* Chase Slot Fulfillment */}
                        {slot.isChase && (
                            <div className='space-y-2.5 rounded-lg border border-border bg-muted/20 p-3'>
                                <div className='flex items-start justify-between gap-2'>
                                    <div className='space-y-0.5'>
                                        <span className='flex items-center gap-1.5 text-xs font-semibold text-foreground'>
                                            <Sparkles
                                                className='h-3.5 w-3.5 text-muted-foreground'
                                                aria-hidden='true'
                                            />
                                            Fulfill chase slot
                                        </span>
                                        <p className='text-[11px] text-muted-foreground'>
                                            Swap this placeholder with an owned copy from your
                                            collection, or add a new copy.
                                        </p>
                                    </div>
                                    <Button
                                        type='button'
                                        variant='outline'
                                        size='sm'
                                        onClick={() => setAddAndFulfillOpen(true)}
                                        className='h-8 shrink-0 gap-1 bg-background px-2.5 text-xs'
                                    >
                                        <Plus className='h-3 w-3' aria-hidden='true' />
                                        Add new copy
                                    </Button>
                                </div>

                                {fulfillableCopies.length === 0 ? (
                                    <div className='space-y-1.5'>
                                        {[
                                            {
                                                key: 'raw',
                                                title: 'Raw (Near Mint)',
                                                subtitle: 'Not in collection yet'
                                            },
                                            {
                                                key: 'graded',
                                                title: 'Graded slab (PSA / BGS / CGC)',
                                                subtitle: 'Not in collection yet'
                                            }
                                        ].map((placeholder) => (
                                            <div
                                                key={placeholder.key}
                                                className='flex items-center justify-between gap-2 rounded-md border border-dashed border-muted-foreground/50 bg-card/75 px-2.5 py-2 text-xs'
                                            >
                                                <div className='min-w-0'>
                                                    <span className='block font-medium text-foreground/85'>
                                                        {placeholder.title}
                                                    </span>
                                                    <span className='text-[11px] text-muted-foreground'>
                                                        {placeholder.subtitle}
                                                    </span>
                                                </div>
                                                <Tooltip>
                                                    <TooltipTrigger asChild>
                                                        <span
                                                            tabIndex={0}
                                                            className='inline-flex shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                                                        >
                                                            <Button
                                                                type='button'
                                                                variant='outline'
                                                                size='sm'
                                                                disabled
                                                                className='pointer-events-none h-7 shrink-0 px-2.5 text-xs'
                                                            >
                                                                Use copy
                                                            </Button>
                                                        </span>
                                                    </TooltipTrigger>
                                                    <TooltipContent
                                                        side='top'
                                                        className='max-w-[220px] text-center text-xs'
                                                    >
                                                        Add this card to your collection to complete
                                                        this binder slot.
                                                    </TooltipContent>
                                                </Tooltip>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className='space-y-1.5'>
                                        {fulfillableCopies.map((copy) => {
                                            const copyGraded =
                                                copy.condition === CardCondition.graded &&
                                                copy.gradingCompany &&
                                                copy.grade;
                                            const copyDate = formatBinderDate(copy.createdAt);
                                            const copyTrade =
                                                copy.tradeStatus &&
                                                copy.tradeStatus !== TradeStatus.NONE
                                                    ? copy.tradeStatus
                                                    : null;
                                            return (
                                                <div
                                                    key={copy.id}
                                                    className='flex items-center justify-between gap-2 rounded-md border border-border bg-card px-2.5 py-2 text-xs'
                                                >
                                                    <div className='min-w-0 space-y-0.5'>
                                                        <div className='flex flex-wrap items-center gap-1.5'>
                                                            <span className='font-medium text-foreground'>
                                                                {
                                                                    VARIANT_DISPLAY_LABELS[
                                                                        copy.variant ??
                                                                            CardVariant.Normal
                                                                    ]
                                                                }
                                                            </span>
                                                            <span className='text-muted-foreground'>
                                                                {copyGraded
                                                                    ? formatGradeBadge(
                                                                          copy.gradingCompany,
                                                                          copy.grade
                                                                      )
                                                                    : RAW_CONDITION_LABEL}
                                                            </span>
                                                            {copyTrade && (
                                                                <span
                                                                    className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold leading-none ${getTradeStatusPillClasses(copyTrade)}`}
                                                                >
                                                                    {
                                                                        TRADE_STATUS_BADGE_LABELS[
                                                                            copyTrade
                                                                        ]
                                                                    }
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className='flex flex-wrap items-center gap-x-2 text-[11px] tabular-nums text-muted-foreground'>
                                                            {copyDate && (
                                                                <span>Acquired {copyDate}</span>
                                                            )}
                                                            <span>
                                                                Paid{' '}
                                                                {formatPrice(copy.purchasePrice)}
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <Button
                                                        type='button'
                                                        size='sm'
                                                        onClick={() =>
                                                            void handleFulfillWithCopy(copy.id)
                                                        }
                                                        className='h-8 shrink-0 px-3 text-xs'
                                                    >
                                                        Use this copy
                                                    </Button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Slot Note */}
                        <div className='space-y-1.5'>
                            <Label htmlFor='binder-slot-note' className='text-xs'>
                                Slot note (optional)
                            </Label>
                            <div className='flex gap-2'>
                                <Input
                                    id='binder-slot-note'
                                    value={note}
                                    onChange={(e) => setNote(e.target.value)}
                                    placeholder='e.g. Clean swirl, reserved for Alex'
                                    maxLength={280}
                                    className='h-9 bg-background text-xs'
                                />
                                <Button
                                    type='button'
                                    variant='outline'
                                    size='sm'
                                    onClick={() => void handleSaveNote()}
                                    className='h-9 shrink-0 px-3 text-xs'
                                >
                                    Save note
                                </Button>
                            </div>
                        </div>

                        {/* Cross-Page Move / Swap */}
                        <div className='space-y-2 rounded-lg border border-border bg-muted/20 p-3'>
                            <span className='flex items-center gap-1.5 text-xs font-semibold text-foreground'>
                                <ArrowRightLeft
                                    className='h-3.5 w-3.5 text-muted-foreground'
                                    aria-hidden='true'
                                />
                                Move to page / slot
                            </span>
                            <div className='grid grid-cols-3 gap-2'>
                                <div className='space-y-1'>
                                    <Label
                                        htmlFor='move-target-page'
                                        className='text-[11px] text-muted-foreground'
                                    >
                                        Target page
                                    </Label>
                                    <Select
                                        value={String(targetPage)}
                                        onValueChange={(val) => setTargetPage(Number(val))}
                                    >
                                        <SelectTrigger
                                            id='move-target-page'
                                            aria-label='Target page'
                                            size='sm'
                                            className='w-full bg-background text-xs'
                                        >
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {Array.from({ length: totalPages + 1 }).map(
                                                (_, idx) => {
                                                    const page = idx + 1;
                                                    // The last option targets a
                                                    // not-yet-existing page — an
                                                    // intentional extend-page
                                                    // affordance. (audit G3)
                                                    return (
                                                        <SelectItem key={page} value={String(page)}>
                                                            {page > totalPages ? 'New page' : `Page ${page}`}
                                                        </SelectItem>
                                                    );
                                                }
                                            )}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className='space-y-1'>
                                    <Label
                                        htmlFor='move-target-row'
                                        className='text-[11px] text-muted-foreground'
                                    >
                                        Row
                                    </Label>
                                    <Select
                                        value={String(targetRow)}
                                        onValueChange={(val) => setTargetRow(Number(val))}
                                    >
                                        <SelectTrigger
                                            id='move-target-row'
                                            aria-label='Target row'
                                            size='sm'
                                            className='w-full bg-background text-xs'
                                        >
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {Array.from({ length: rows }).map((_, idx) => (
                                                <SelectItem key={idx + 1} value={String(idx + 1)}>
                                                    Row {idx + 1}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className='space-y-1'>
                                    <Label
                                        htmlFor='move-target-col'
                                        className='text-[11px] text-muted-foreground'
                                    >
                                        Column
                                    </Label>
                                    <Select
                                        value={String(targetCol)}
                                        onValueChange={(val) => setTargetCol(Number(val))}
                                    >
                                        <SelectTrigger
                                            id='move-target-col'
                                            aria-label='Target column'
                                            size='sm'
                                            className='w-full bg-background text-xs'
                                        >
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {Array.from({ length: cols }).map((_, idx) => (
                                                <SelectItem key={idx + 1} value={String(idx + 1)}>
                                                    Col {idx + 1}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            <div className='flex items-center justify-between gap-2 pt-1'>
                                <span className='text-[11px] text-muted-foreground'>
                                    {targetSlotIndex === slot.slotIndex
                                        ? 'Current pocket'
                                        : targetOccupant
                                          ? `Will swap with ${targetOccupant.cardName}`
                                          : 'Empty pocket'}
                                </span>
                                <Button
                                    type='button'
                                    variant='outline'
                                    size='sm'
                                    disabled={targetSlotIndex === slot.slotIndex}
                                    onClick={() => void handleMove()}
                                    className='h-8 bg-background px-3 text-xs'
                                >
                                    Move card
                                </Button>
                            </div>
                        </div>
                    </div>

                    <DialogFooter className='flex-row items-center justify-between sm:justify-between'>
                        <Button
                            type='button'
                            variant='outline'
                            size='sm'
                            onClick={() => void handleRemove()}
                            className='border-destructive/50 text-destructive hover:bg-destructive hover:text-destructive-foreground'
                        >
                            <Trash2 className='mr-1.5 h-3.5 w-3.5' aria-hidden='true' />
                            Remove from binder
                        </Button>
                        <Button type='button' variant='outline' size='sm' onClick={onClose}>
                            Done
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Manage Linked Collection Entry */}
            {!slot.isChase && slot.collectionEntryId && manageCopyOpen && (
                <CollectionManagerModal
                    isOpen={manageCopyOpen}
                    onClose={() => setManageCopyOpen(false)}
                    cardId={slot.cardId}
                    cardName={slot.cardName}
                    entryId={slot.collectionEntryId}
                />
            )}

            {/* Atomic Add New Copy & Fulfill Chase Slot */}
            {slot.isChase && (
                <AddToCollectionModal
                    isOpen={addAndFulfillOpen}
                    onClose={() => setAddAndFulfillOpen(false)}
                    cardId={slot.cardId}
                    cardName={slot.cardName}
                    initialVariant={slot.variant ?? undefined}
                    initialCondition={slot.condition ?? CardCondition.nearMint}
                    initialGradingCompany={slot.gradingCompany}
                    initialGrade={slot.grade}
                    onAdded={(createdEntry) => {
                        if (createdEntry) {
                            void handleFulfillWithCopy(createdEntry.id);
                        }
                    }}
                />
            )}
        </>
    );
}

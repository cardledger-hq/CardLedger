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
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { CardCondition, CardVariant, TradeStatus } from '@/prisma/generated/enums';
import { getSlotCoordinates, getSlotIndexFromCoordinates } from '@/src/shared-types/binder';
import {
    getFulfillableCollectionCopies,
    ResolvedBinderSlot
} from '@/src/shared-types/binderView';
import { formatGradeBadge } from '@/src/shared-types/grading';
import {
    getTradeStatusPillClasses,
    TRADE_STATUS_BADGE_LABELS,
    VARIANT_DISPLAY_LABELS
} from '@/src/shared-types/wishlist';
import { FrontendCollectionEntry } from '@/src/lib/store/collectionStore';
import { FrontendBinderEntry, useBinderStore } from '@/src/lib/store/binderStore';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { AddToCollectionModal } from '@/src/components/portfolio/AddToCollectionModal';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import { ArrowRightLeft, ExternalLink, Plus, Sparkles, Trash2 } from 'lucide-react';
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
    return <BinderSlotModalContent key={`${props.slot.id}-${props.slot.slotIndex}`} {...props} slot={props.slot} />;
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
        await updateEntry(slot.id, { note: note.trim() || null });
        toast.success('Slot note saved');
    };

    const handleMove = async () => {
        if (targetSlotIndex === slot.slotIndex) return;
        await moveEntry(slot.id, targetSlotIndex, true);
        toast.success(
            targetOccupant
                ? `Swapped with ${targetOccupant.cardName}`
                : `Moved to Page ${targetPage} · Row ${targetRow}, Col ${targetCol}`
        );
        onClose();
    };

    const handleRemove = async () => {
        await removeEntry(slot.id);
        toast.success('Removed from binder');
        onClose();
    };

    const handleFulfillWithCopy = async (collectionEntryId: string) => {
        await updateEntry(slot.id, { fulfillWithCollectionEntryId: collectionEntryId });
        toast.success('Chase slot fulfilled');
        onClose();
    };

    const isGraded =
        !slot.isChase &&
        slot.condition === CardCondition.graded &&
        slot.gradingCompany &&
        slot.grade;

    return (
        <>
            <Dialog
                open={isOpen && !addAndFulfillOpen}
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
                                    slot.isChase ? 'border-dashed border-border' : 'border-border'
                                }`}
                            >
                                <ResilientImage
                                    loader={r2ImageLoader}
                                    src={slot.imageKey}
                                    alt={slot.cardName}
                                    fill
                                    sizes='120px'
                                    className={`object-cover ${
                                        slot.isChase ? 'opacity-60 grayscale-[70%]' : ''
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
                                                    : 'Raw (NM)'}
                                            </span>
                                            {slot.tradeStatus !== TradeStatus.NONE && (
                                                <span
                                                    className={`rounded border px-2 py-0.5 font-semibold ${getTradeStatusPillClasses(slot.tradeStatus)}`}
                                                >
                                                    {TRADE_STATUS_BADGE_LABELS[slot.tradeStatus]}
                                                </span>
                                            )}
                                        </div>

                                        <div className='grid grid-cols-2 gap-2 rounded-lg border border-border/70 bg-muted/20 p-2.5'>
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

                                        {slot.askingPrice !== null && (
                                            <p className='text-muted-foreground'>
                                                Asking / TV:{' '}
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

                                <Link
                                    href={`/cards/${encodeURIComponent(slot.cardId)}`}
                                    prefetch={false}
                                    className='mt-auto inline-flex w-fit items-center gap-1 font-medium text-primary hover:underline'
                                >
                                    View card page
                                    <ExternalLink className='h-3 w-3' />
                                </Link>
                            </div>
                        </div>

                        {/* Chase Slot Fulfillment */}
                        {slot.isChase && (
                            <div className='space-y-2 rounded-lg border border-border bg-muted/20 p-3'>
                                <div className='flex items-center justify-between gap-2'>
                                    <span className='flex items-center gap-1.5 text-xs font-semibold text-foreground'>
                                        <Sparkles className='h-3.5 w-3.5 text-muted-foreground' />
                                        Fulfill chase slot
                                    </span>
                                    <Button
                                        type='button'
                                        variant='outline'
                                        size='sm'
                                        onClick={() => setAddAndFulfillOpen(true)}
                                        className='h-7 gap-1 px-2 text-xs'
                                    >
                                        <Plus className='h-3 w-3' />
                                        Add new copy
                                    </Button>
                                </div>

                                {fulfillableCopies.length === 0 ? (
                                    <p className='text-xs text-muted-foreground'>
                                        No unused copies in your collection yet.
                                    </p>
                                ) : (
                                    <div className='space-y-1.5'>
                                        {fulfillableCopies.map((copy) => {
                                            const copyGraded =
                                                copy.condition === CardCondition.graded &&
                                                copy.gradingCompany &&
                                                copy.grade;
                                            return (
                                                <div
                                                    key={copy.id}
                                                    className='flex items-center justify-between gap-2 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs'
                                                >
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
                                                                : 'Raw (NM)'}
                                                        </span>
                                                    </div>
                                                    <Button
                                                        type='button'
                                                        size='sm'
                                                        onClick={() =>
                                                            void handleFulfillWithCopy(copy.id)
                                                        }
                                                        className='h-7 px-2.5 text-xs'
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
                                    className='h-8 text-xs'
                                />
                                <Button
                                    type='button'
                                    variant='secondary'
                                    size='sm'
                                    onClick={() => void handleSaveNote()}
                                    className='h-8 shrink-0 text-xs'
                                >
                                    Save note
                                </Button>
                            </div>
                        </div>

                        {/* Cross-Page Move / Swap */}
                        <div className='space-y-2 rounded-lg border border-border bg-muted/20 p-3'>
                            <span className='flex items-center gap-1.5 text-xs font-semibold text-foreground'>
                                <ArrowRightLeft className='h-3.5 w-3.5 text-muted-foreground' />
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
                                    <select
                                        id='move-target-page'
                                        aria-label='Target page'
                                        value={targetPage}
                                        onChange={(e) => setTargetPage(Number(e.target.value))}
                                        className='h-8 w-full rounded-md border border-border bg-card px-2 text-xs text-foreground'
                                    >
                                        {Array.from({ length: totalPages + 1 }).map((_, idx) => (
                                            <option key={idx + 1} value={idx + 1}>
                                                Page {idx + 1}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className='space-y-1'>
                                    <Label
                                        htmlFor='move-target-row'
                                        className='text-[11px] text-muted-foreground'
                                    >
                                        Row
                                    </Label>
                                    <select
                                        id='move-target-row'
                                        aria-label='Target row'
                                        value={targetRow}
                                        onChange={(e) => setTargetRow(Number(e.target.value))}
                                        className='h-8 w-full rounded-md border border-border bg-card px-2 text-xs text-foreground'
                                    >
                                        {Array.from({ length: rows }).map((_, idx) => (
                                            <option key={idx + 1} value={idx + 1}>
                                                Row {idx + 1}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className='space-y-1'>
                                    <Label
                                        htmlFor='move-target-col'
                                        className='text-[11px] text-muted-foreground'
                                    >
                                        Column
                                    </Label>
                                    <select
                                        id='move-target-col'
                                        aria-label='Target column'
                                        value={targetCol}
                                        onChange={(e) => setTargetCol(Number(e.target.value))}
                                        className='h-8 w-full rounded-md border border-border bg-card px-2 text-xs text-foreground'
                                    >
                                        {Array.from({ length: cols }).map((_, idx) => (
                                            <option key={idx + 1} value={idx + 1}>
                                                Col {idx + 1}
                                            </option>
                                        ))}
                                    </select>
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
                                    className='h-7 text-xs'
                                >
                                    Move card
                                </Button>
                            </div>
                        </div>
                    </div>

                    <DialogFooter className='flex-row items-center justify-between sm:justify-between'>
                        <Button
                            type='button'
                            variant='ghost'
                            size='sm'
                            onClick={() => void handleRemove()}
                            className='text-destructive hover:bg-destructive/10 hover:text-destructive'
                        >
                            <Trash2 className='mr-1.5 h-3.5 w-3.5' />
                            Remove from binder
                        </Button>
                        <Button type='button' variant='ghost' size='sm' onClick={onClose}>
                            Done
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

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

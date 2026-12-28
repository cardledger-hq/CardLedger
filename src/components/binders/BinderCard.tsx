'use client';

import { StickyNote } from 'lucide-react';
import { CardCondition, TradeStatus } from '@/prisma/generated/enums';
import { ResolvedBinderSlot } from '@/src/shared-types/binderView';
import { formatGradeBadge, getGradePillClassName } from '@/src/shared-types/grading';
import {
    getTradeStatusOverlayClasses,
    TRADE_STATUS_BADGE_LABELS
} from '@/src/shared-types/wishlist';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';

export interface BinderCardProps {
    slot: ResolvedBinderSlot;
    /** Optional override for DragOverlay sizing/shadow. */
    isDraggingOverlay?: boolean;
    sizes?: string;
}

/**
 * Pure 5:7 Pokémon card artwork component for fixed-pocket binder spreads.
 * Intentionally omits card text and price strips so 4×3 spreads scale cleanly
 * on both desktop and mobile viewports.
 */
export function BinderCard({
    slot,
    isDraggingOverlay = false,
    sizes = '(max-width: 1024px) 25vw, 180px'
}: BinderCardProps) {
    const isGraded =
        !slot.isChase &&
        slot.condition === CardCondition.graded &&
        slot.gradingCompany !== null &&
        slot.grade !== null;

    const gradeLabel = isGraded ? formatGradeBadge(slot.gradingCompany, slot.grade) : null;
    const gradeClasses = isGraded ? getGradePillClassName(slot.gradingCompany, slot.grade) : '';
    const activeTrade =
        !slot.isChase && slot.tradeStatus !== TradeStatus.NONE ? slot.tradeStatus : null;

    const desiredGradeLabel =
        slot.isChase &&
        slot.condition === CardCondition.graded &&
        slot.gradingCompany &&
        slot.grade
            ? formatGradeBadge(slot.gradingCompany, slot.grade)
            : null;

    return (
        <div
            className={`relative aspect-[2.5/3.5] w-full overflow-hidden rounded-[6px] bg-muted select-none ${
                slot.isChase
                    ? 'border border-dashed border-muted-foreground/50'
                    : 'border border-border/60'
            } ${isDraggingOverlay ? 'shadow-2xl ring-2 ring-primary' : 'shadow-sm'}`}
        >
            <ResilientImage
                loader={r2ImageLoader}
                src={slot.imageKey}
                alt={slot.cardName}
                fill
                sizes={sizes}
                draggable={false}
                className={`pointer-events-none object-cover ${
                    slot.isChase ? 'opacity-55 grayscale-[70%]' : ''
                }`}
            />

            {/* Top-left corner pills (grade, FT/FS availability, or Chase) */}
            {(gradeLabel || activeTrade || slot.isChase) && (
                <div className='pointer-events-none absolute left-1 top-1 z-10 flex max-w-[calc(100%-8px)] flex-col items-start gap-0.5'>
                    {slot.isChase ? (
                        <>
                            <span className='rounded border border-zinc-400/50 bg-zinc-950/85 px-1 py-0.5 text-[9px] font-semibold leading-none tracking-tight text-zinc-100 backdrop-blur-sm sm:px-1.5 sm:text-[10px]'>
                                Chase
                            </span>
                            {desiredGradeLabel && (
                                <span className='rounded border border-zinc-400/40 bg-zinc-950/80 px-1 py-0.5 text-[8px] font-medium leading-none text-zinc-200 sm:text-[9px]'>
                                    {desiredGradeLabel}
                                </span>
                            )}
                        </>
                    ) : (
                        <>
                            {gradeLabel && (
                                <span
                                    className={`rounded border px-1 py-0.5 text-[9px] font-bold leading-none tracking-tight shadow-sm backdrop-blur-sm sm:px-1.5 sm:text-[10px] ${gradeClasses}`}
                                >
                                    {gradeLabel}
                                </span>
                            )}
                            {activeTrade && (
                                <span
                                    className={`rounded border px-1 py-0.5 text-[9px] font-semibold leading-none tracking-tight shadow-sm backdrop-blur-sm sm:px-1.5 sm:text-[10px] ${getTradeStatusOverlayClasses(activeTrade)}`}
                                >
                                    {TRADE_STATUS_BADGE_LABELS[activeTrade]}
                                </span>
                            )}
                        </>
                    )}
                </div>
            )}

            {/* Subtle note indicator */}
            {slot.note && (
                <span
                    aria-label='Has note'
                    className='pointer-events-none absolute bottom-1 right-1 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-black/75 text-zinc-100'
                >
                    <StickyNote className='h-2.5 w-2.5' />
                </span>
            )}
        </div>
    );
}

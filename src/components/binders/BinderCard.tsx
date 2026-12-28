'use client';

import { StickyNote } from 'lucide-react';
import { ResolvedBinderSlot } from '@/src/shared-types/binderView';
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
 * Keeps card art and titles unobstructed (no corner pills or text footers);
 * chase slots are indicated by dimmed/desaturated art and a dashed border.
 */
export function BinderCard({
    slot,
    isDraggingOverlay = false,
    sizes = '(max-width: 1024px) 25vw, 180px'
}: BinderCardProps) {
    return (
        <div
            className={`relative aspect-[2.5/3.5] w-full overflow-hidden rounded-[6px] bg-muted select-none ${
                slot.isChase
                    ? 'border border-dashed border-muted-foreground/65'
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
                    slot.isChase ? 'opacity-65 grayscale-[55%]' : ''
                }`}
            />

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

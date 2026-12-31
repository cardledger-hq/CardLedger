'use client';

import { Star } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import type { CollectionEntryDetailItem } from '@/src/components/cards/CollectionEntryDetailModal';
import { toggleTradeHighlight } from '@/src/components/cards/useCollectionEntryDetail';

/**
 * Owner FT/FS highlight star: toggles the pin through the collection store
 * (`toggleTradeHighlight`) and overlays the new rank via `onPatched`.
 */
export function HighlightStarButton({
    entryId,
    isHighlighted,
    onPatched,
    onEdited,
    size = 'sm',
    className
}: {
    entryId: string;
    isHighlighted: boolean;
    onPatched: (id: string, patch: Partial<CollectionEntryDetailItem>) => void;
    onEdited?: () => void;
    size?: 'sm' | 'md';
    className?: string;
}) {
    return (
        <button
            type='button'
            onClick={() => void toggleTradeHighlight(entryId, !isHighlighted, onPatched, onEdited)}
            aria-pressed={isHighlighted}
            aria-label={
                isHighlighted
                    ? 'Remove from highlighted Trade cards'
                    : 'Highlight to top of Trade list'
            }
            title={
                isHighlighted
                    ? 'Highlighted — shows first on your Trade list'
                    : 'Highlight to show first on your Trade list'
            }
            className={cn(
                'shrink-0 transition-colors hover:bg-muted',
                size === 'md' ? 'rounded-md p-1' : 'rounded p-0.5',
                className
            )}
        >
            <Star
                className={cn(
                    'h-3.5 w-3.5',
                    isHighlighted ? 'fill-amber-400 text-amber-500' : 'text-muted-foreground',
                    size === 'md' && 'h-4 w-4'
                )}
                aria-hidden='true'
            />
        </button>
    );
}

/** Read-only pinned indicator (visitor view — no toggle). */
export function OwnerHighlightedStar({ className }: { className?: string }) {
    return (
        <Star
            role='img'
            aria-label='Highlighted by owner'
            className={cn('h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-500', className)}
        />
    );
}

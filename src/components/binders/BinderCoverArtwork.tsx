'use client';

import { ResilientImage } from '@/src/components/cards/ResilientImage';
import { CroppedCardArt } from '@/src/components/cards/CroppedCardArt';
import r2ImageLoader from '@/src/lib/loader';
import { CardArtCrop } from '@/src/shared-types/profile';
import { cn } from '@/src/lib/utils';

export interface BinderCoverPreviewCard {
    id: string;
    cardName: string;
    imageKey: string | null;
    isChase: boolean;
}

export interface BinderCoverArtworkProps {
    binderName: string;
    /** Set when an explicit custom cover card is selected (even if its imageKey is null). */
    hasCustomCover?: boolean;
    coverImageKey?: string | null;
    coverCrop?: CardArtCrop | null;
    previewCards: readonly BinderCoverPreviewCard[];
    coverSizes?: string;
    mosaicSizes?: string;
    imageClassName?: string;
}

/**
 * Shared binder cover renderer showing either a custom pan/zoom/rotate card
 * cover or the default 2×2 mosaic of the binder's first 4 slots.
 */
export function BinderCoverArtwork({
    binderName,
    hasCustomCover,
    coverImageKey,
    coverCrop,
    previewCards,
    coverSizes = '640px',
    mosaicSizes = '192px',
    imageClassName
}: BinderCoverArtworkProps) {
    const showCustomCover = hasCustomCover ?? Boolean(coverImageKey);

    if (showCustomCover) {
        return (
            <div className='relative aspect-[2.5/3.5] w-full overflow-hidden rounded-md border border-border/60 bg-muted shadow-sm'>
                <CroppedCardArt
                    src={coverImageKey}
                    alt={`${binderName} cover`}
                    crop={coverCrop}
                    sizes={coverSizes}
                    className={imageClassName}
                />
            </div>
        );
    }

    return (
        <div className='grid grid-cols-2 gap-1 sm:gap-1.5'>
            {Array.from({ length: 4 }).map((_, idx) => {
                const slot = previewCards[idx];
                if (!slot) {
                    return (
                        <div
                            key={idx}
                            aria-hidden='true'
                            className='aspect-[2.5/3.5] rounded border border-dashed border-border/80 bg-background/40'
                        />
                    );
                }
                return (
                    <div
                        key={slot.id}
                        className={cn(
                            'relative aspect-[2.5/3.5] overflow-hidden rounded border bg-muted',
                            slot.isChase
                                ? 'border-dashed border-muted-foreground/65'
                                : 'border-border/60'
                        )}
                    >
                        <ResilientImage
                            loader={r2ImageLoader}
                            src={slot.imageKey}
                            alt={slot.cardName}
                            fill
                            sizes={mosaicSizes}
                            className={cn(
                                'object-cover',
                                slot.isChase && 'opacity-65 grayscale-[55%]'
                            )}
                        />
                    </div>
                );
            })}
        </div>
    );
}

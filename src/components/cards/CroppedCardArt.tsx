'use client';

import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import { CardArtCrop, DEFAULT_CARD_ART_CROP } from '@/src/shared-types/profile';
import { cn } from '@/src/lib/utils';

export interface CroppedCardArtProps {
    src: string | null | undefined;
    alt: string;
    crop?: CardArtCrop | null;
    sizes?: string;
    className?: string;
    priority?: boolean;
}

/**
 * Single reusable display primitive for pan/zoom/rotate Pokémon card artwork
 * (used across UserAvatar, BinderCoverArtwork, and CardArtCropEditor).
 */
export function CroppedCardArt({
    src,
    alt,
    crop,
    sizes = '640px',
    className,
    priority
}: CroppedCardArtProps) {
    const resolved = crop ?? DEFAULT_CARD_ART_CROP;
    const rotate = resolved.rotate ?? 0;

    return (
        <ResilientImage
            loader={r2ImageLoader}
            src={src}
            alt={alt}
            fill
            sizes={sizes}
            priority={priority}
            className={cn('object-cover', className)}
            style={{
                objectPosition: `${resolved.x}% ${resolved.y}%`,
                transform: `scale(${resolved.zoom}) rotate(${rotate}deg)`,
                transformOrigin: `${resolved.x}% ${resolved.y}%`
            }}
        />
    );
}

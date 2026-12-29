'use client';

import Image from 'next/image';
import { useState } from 'react';
import r2ImageLoader from '@/src/lib/loader';
import { CARD_PLACEHOLDER_IMAGE } from '@/src/components/cards/ResilientImage';

interface CardImageDisplayProps {
    img: string | null | undefined;
    name: string;
    id: string;
}

export function CardImageDisplay({ img, name }: CardImageDisplayProps) {
    const normalizedImg = typeof img === 'string' && img.trim().length > 0 ? img : null;
    const [loadedHighResImg, setLoadedHighResImg] = useState<string | null>(null);
    const [failedBaseImg, setFailedBaseImg] = useState<string | null>(null);
    const [failedHighResImg, setFailedHighResImg] = useState<string | null>(null);

    const isHighResLoaded = normalizedImg !== null && loadedHighResImg === normalizedImg;
    const baseError = normalizedImg !== null && failedBaseImg === normalizedImg;
    const highResError = normalizedImg !== null && failedHighResImg === normalizedImg;

    // Only show the placeholder card back if we have NO image, or the low-res completely failed
    if (!normalizedImg || baseError) {
        return (
            <div className='relative aspect-[2.5/3.5] w-full overflow-hidden rounded-xl bg-muted shadow-lg'>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                    src={CARD_PLACEHOLDER_IMAGE}
                    alt={name}
                    className='h-full w-full object-cover opacity-80'
                    aria-hidden='true'
                />
            </div>
        );
    }

    return (
        <div className='relative aspect-[2.5/3.5] w-full overflow-hidden rounded-xl bg-muted shadow-lg'>
            {/* LAYER 1: Low Res / Cache Match
                Matches the grid sizes='192px' for instant cache hit.
            */}
            <Image
                loader={r2ImageLoader}
                src={normalizedImg}
                alt={name}
                fill
                sizes='192px'
                className='object-cover'
                onError={() => setFailedBaseImg(normalizedImg)}
            />

            {/* LAYER 2: High Res Overlay  */}
            {!highResError && (
                <Image
                    loader={r2ImageLoader}
                    src={normalizedImg}
                    alt={name}
                    fill
                    priority
                    sizes='(max-width: 768px) 100vw, 33vw'
                    className={`z-10 object-cover transition-opacity duration-500 ${
                        isHighResLoaded ? 'opacity-100' : 'opacity-0'
                    }`}
                    onLoad={() => setLoadedHighResImg(normalizedImg)}
                    onError={() => setFailedHighResImg(normalizedImg)}
                />
            )}
        </div>
    );
}
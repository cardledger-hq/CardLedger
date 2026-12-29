import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import type { ImageProps } from 'next/image';

vi.mock('next/image', () => ({
    default: ({
        src,
        alt,
        onError,
        loader,
        sizes,
        className,
        style
    }: ImageProps & { sizes?: string }) => {
        const resolved =
            typeof src === 'string' && loader
                ? loader({ src, width: 384, quality: 75 })
                : String(src);
        return (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
                data-testid='next-image'
                data-sizes={sizes}
                src={resolved}
                alt={alt}
                className={className}
                style={style}
                onError={onError}
            />
        );
    }
}));

import { CARD_PLACEHOLDER_IMAGE, ResilientImage } from '../ResilientImage';
import { BinderCoverArtwork } from '@/src/components/binders/BinderCoverArtwork';
import { BinderCard } from '@/src/components/binders/BinderCard';
import r2ImageLoader from '@/src/lib/loader';
import { TradeStatus } from '@/prisma/generated/enums';

afterEach(() => {
    cleanup();
});

describe('ResilientImage & Binder fallback artwork', () => {
    it('renders card-placeholder immediately without calling loader when src is null or empty', () => {
        const loaderSpy = vi.fn(r2ImageLoader);
        const { rerender } = render(
            <ResilientImage loader={loaderSpy} src={null} alt='Missing Card' fill sizes='192px' />
        );

        const img = screen.getByAltText('Missing Card') as HTMLImageElement;
        expect(img.getAttribute('src')).toBe(CARD_PLACEHOLDER_IMAGE);
        expect(loaderSpy).not.toHaveBeenCalled();

        rerender(
            <ResilientImage loader={loaderSpy} src='   ' alt='Blank Card' fill sizes='192px' />
        );
        expect(screen.getByAltText('Blank Card').getAttribute('src')).toBe(CARD_PLACEHOLDER_IMAGE);
        expect(loaderSpy).not.toHaveBeenCalled();
    });

    it('falls back to card-placeholder on image error and resets cleanly when src changes', () => {
        const { rerender } = render(
            <ResilientImage
                loader={r2ImageLoader}
                src='cards/missing-1'
                alt='Card A'
                fill
                sizes='192px'
            />
        );

        const initial = screen.getByTestId('next-image') as HTMLImageElement;
        expect(initial.getAttribute('src')).toContain('/optimized/cards/missing-1/384.avif');

        fireEvent.error(initial);
        const fallback = screen.getByAltText('Card A') as HTMLImageElement;
        expect(fallback.getAttribute('src')).toBe(CARD_PLACEHOLDER_IMAGE);
        expect(screen.queryByTestId('next-image')).toBeNull();

        // Changing src to a valid card resets error state immediately
        rerender(
            <ResilientImage
                loader={r2ImageLoader}
                src='cards/sv3pt5-199'
                alt='Card B'
                fill
                sizes='192px'
            />
        );
        const recovered = screen.getByTestId('next-image') as HTMLImageElement;
        expect(recovered.getAttribute('src')).toContain('/optimized/cards/sv3pt5-199/384.avif');
    });

    it('uses 192px cache size and card-back placeholder on BinderCard and BinderCoverArtwork', () => {
        const { rerender } = render(
            <BinderCard
                slot={{
                    id: 'slot-1',
                    binderId: 'b1',
                    slotIndex: 0,
                    isChase: false,
                    collectionEntryId: 'ce-1',
                    cardId: 'sv10-999',
                    cardName: 'Unscanned Promo',
                    setId: 'sv10',
                    setName: 'Promo Set',
                    cardNumber: '999',
                    printedTotal: 100,
                    imageKey: null,
                    variant: null,
                    condition: null,
                    gradingCompany: null,
                    grade: null,
                    tradeStatus: TradeStatus.NONE,
                    askingPrice: null,
                    tradeNote: null,
                    purchasePrice: 0,
                    marketPrice: null,
                    acquiredAt: null,
                    note: null
                }}
            />
        );

        expect(screen.getByAltText('Unscanned Promo').getAttribute('src')).toBe(
            CARD_PLACEHOLDER_IMAGE
        );

        // Mosaic cover with 1 valid card + 1 null-image card + 2 empty dashed slots
        rerender(
            <BinderCoverArtwork
                binderName='Promo Binder'
                previewCards={[
                    { id: 's1', cardName: 'Charizard ex', imageKey: 'cards/sv3pt5-199', isChase: false },
                    { id: 's2', cardName: 'Missing Art', imageKey: null, isChase: true }
                ]}
            />
        );

        const validMosaic = screen.getByAltText('Charizard ex') as HTMLImageElement;
        expect(validMosaic.dataset.sizes).toBe('192px');
        expect(screen.getByAltText('Missing Art').getAttribute('src')).toBe(CARD_PLACEHOLDER_IMAGE);

        // Custom cover card whose imageKey is null still renders custom cover fallback instead of 2x2 mosaic
        rerender(
            <BinderCoverArtwork
                binderName='Custom Fallback Binder'
                hasCustomCover
                coverImageKey={null}
                previewCards={[
                    { id: 's1', cardName: 'Charizard ex', imageKey: 'cards/sv3pt5-199', isChase: false }
                ]}
            />
        );
        expect(screen.getByAltText('Custom Fallback Binder cover').getAttribute('src')).toBe(
            CARD_PLACEHOLDER_IMAGE
        );
        expect(screen.queryByAltText('Charizard ex')).toBeNull();
    });
});

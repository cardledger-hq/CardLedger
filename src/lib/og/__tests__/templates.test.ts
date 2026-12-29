import { describe, it, expect, vi } from 'vitest';
import sharp from 'sharp';

vi.mock('server-only', () => ({}));

const {
    renderBinderOgJpeg,
    renderProfileOgJpeg,
    renderWishlistOgJpeg
} = await import('../templates');

describe('OG 1200x630 JPEG templates', () => {
    it('renders valid 1200x630 MozJPEG buffers well under WhatsApp 300KB limit', async () => {
        const [binderBuf, profileBuf, wishlistBuf] = await Promise.all([
            renderBinderOgJpeg({
                name: '151 Master Set',
                description: 'All English 151 cards in order',
                displayUsername: 'Ash',
                ownerName: 'Ash Ketchum',
                avatarDataUri: null,
                color: 'fire',
                cols: 4,
                rows: 3,
                ownedCount: 84,
                chaseCount: 24,
                completionPercent: 78,
                coverDataUri: null,
                previewCards: []
            }),
            renderProfileOgJpeg({
                displayUsername: 'Ash',
                name: 'Ash Ketchum',
                bio: 'Collecting vintage WOTC holos and Scarlet & Violet SIRs.',
                avatarDataUri: null,
                publicBinderCount: 3,
                tradeItemCount: 12,
                wishlistItemCount: 19,
                previewCards: []
            }),
            renderWishlistOgJpeg({
                displayUsername: 'Ash',
                name: 'Ash Ketchum',
                avatarDataUri: null,
                totalCount: 19,
                wtbCount: 8,
                wttCount: 14,
                previewCards: []
            })
        ]);

        for (const buf of [binderBuf, profileBuf, wishlistBuf]) {
            const meta = await sharp(buf).metadata();
            expect(meta.format).toBe('jpeg');
            expect(meta.width).toBe(1200);
            expect(meta.height).toBe(630);
            expect(buf.byteLength).toBeGreaterThan(5_000);
            expect(buf.byteLength).toBeLessThan(300_000);
        }
    });
});

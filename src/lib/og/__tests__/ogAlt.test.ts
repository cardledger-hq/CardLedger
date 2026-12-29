import { describe, it, expect } from 'vitest';
import {
    buildBinderOgAlt,
    buildProfileOgAlt,
    buildWishlistOgAlt,
    formatCardListSnippet
} from '../ogAlt';

describe('OG accessible alt text helpers', () => {
    it('deduplicates repeated card names cleanly in natural English lists', () => {
        expect(formatCardListSnippet(['Surskit', 'Snivy', 'Snivy', 'Servine'])).toBe(
            'Surskit, Snivy, and Servine'
        );
        expect(formatCardListSnippet(['Charizard ex'])).toBe('Charizard ex');
        expect(formatCardListSnippet(['Charizard ex', 'Umbreon ex'])).toBe(
            'Charizard ex and Umbreon ex'
        );
        expect(formatCardListSnippet([])).toBeNull();
    });

    it('builds descriptive binder OG alt text covering grid, counts, completion, and cover modes', () => {
        expect(
            buildBinderOgAlt({
                binderName: 'test2',
                displayUsername: 'viet456',
                cols: 4,
                rows: 3,
                totalSlots: 4,
                completionPercent: null,
                hasCustomCover: false,
                previewCardNames: ['Surskit', 'Snivy', 'Snivy', 'Servine']
            })
        ).toBe(
            'Preview of "test2" binder by @viet456 — 4 cards in a 4×3 spread, showing Surskit, Snivy, and Servine.'
        );

        expect(
            buildBinderOgAlt({
                binderName: '151 Master Set',
                displayUsername: 'Ash',
                cols: 3,
                rows: 3,
                totalSlots: 108,
                completionPercent: 78,
                hasCustomCover: true,
                previewCardNames: ['Charizard ex']
            })
        ).toBe(
            'Preview of "151 Master Set" binder by @Ash — 108 cards in a 3×3 spread, 78% complete, featuring custom cover artwork.'
        );

        expect(
            buildBinderOgAlt({
                binderName: 'New Binder',
                displayUsername: 'Ash',
                cols: 4,
                rows: 3,
                totalSlots: 0,
                completionPercent: null,
                hasCustomCover: false,
                previewCardNames: []
            })
        ).toBe('Preview of "New Binder" binder by @Ash — 0 cards in a 4×3 spread, currently empty.');
    });

    it('builds descriptive profile and wishlist OG alt text', () => {
        expect(
            buildProfileOgAlt({
                displayUsername: 'Misty',
                publicBinderCount: 3,
                tradeItemCount: 12,
                wishlistItemCount: 19,
                previewCardNames: ['Charizard ex', 'Umbreon ex']
            })
        ).toBe(
            'Collector profile preview for @Misty — 3 public binders, 12 for trade or sale, 19 on wishlist, showing Charizard ex and Umbreon ex.'
        );

        expect(
            buildWishlistOgAlt({
                displayUsername: 'Misty',
                totalCount: 19,
                wtbCount: 8,
                wttCount: 14,
                previewCardNames: ['Charizard ex', 'Umbreon ex']
            })
        ).toBe(
            'Wishlist preview for @Misty — 19 cards (8 want to buy, 14 want to trade), showing Charizard ex and Umbreon ex.'
        );
    });
});

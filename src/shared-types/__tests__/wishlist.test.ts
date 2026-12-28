import { describe, it, expect } from 'vitest';
import {
    CardCondition,
    CardVariant,
    GradingCompany,
    TradeStatus,
    WishlistIntent
} from '@/prisma/generated/enums';
import {
    buildAcquireDefaultsFromWishlistItem,
    computeWishlistSummary,
    filterAndSortWishlistRows,
    getAvailableCardVariants,
    isAtOrBelowTargetPrice,
    matchesAvailabilityFilter,
    resolveWishlistItemMarketValue,
    shouldOpenMinusManager,
    summarizeOwnedTradeAvailability,
    WishlistDisplayRow
} from '../wishlist';

describe('getAvailableCardVariants', () => {
    it('returns enabled variants in canonical order and falls back to Normal when all flags are false', () => {
        expect(
            getAvailableCardVariants({
                hasNormal: true,
                hasHolo: false,
                hasReverse: true,
                hasFirstEdition: false
            })
        ).toEqual([CardVariant.Normal, CardVariant.Reverse]);

        expect(
            getAvailableCardVariants({
                hasNormal: false,
                hasHolo: true,
                hasReverse: false,
                hasFirstEdition: true
            })
        ).toEqual([CardVariant.Holo, CardVariant.FirstEdition]);

        expect(
            getAvailableCardVariants({
                hasNormal: false,
                hasHolo: false,
                hasReverse: false,
                hasFirstEdition: false
            })
        ).toEqual([CardVariant.Normal]);
    });
});

describe('shouldOpenMinusManager', () => {
    it('returns false for empty or identical raw single-variant copies (safe 1-tap remove)', () => {
        expect(shouldOpenMinusManager([])).toBe(false);
        expect(
            shouldOpenMinusManager([
                { variant: CardVariant.Normal, condition: CardCondition.nearMint }
            ])
        ).toBe(false);
        expect(
            shouldOpenMinusManager([
                { variant: CardVariant.Reverse, condition: CardCondition.nearMint },
                { variant: CardVariant.Reverse, condition: CardCondition.nearMint }
            ])
        ).toBe(false);
    });

    it('returns true when user owns multiple distinct variants or any graded slab', () => {
        expect(
            shouldOpenMinusManager([
                { variant: CardVariant.Normal, condition: CardCondition.nearMint },
                { variant: CardVariant.Reverse, condition: CardCondition.nearMint }
            ])
        ).toBe(true);

        expect(
            shouldOpenMinusManager([
                { variant: CardVariant.Holo, condition: CardCondition.graded }
            ])
        ).toBe(true);
    });
});

describe('resolveWishlistItemMarketValue & isAtOrBelowTargetPrice', () => {
    const prices = {
        tcgNearMint: 20,
        tcgNormal: 12,
        tcgHolo: 25,
        tcgReverse: 18,
        tcgFirstEdition: 150
    };

    it('returns null for graded wishlist items so raw market prices are never misapplied', () => {
        expect(
            resolveWishlistItemMarketValue(
                { desiredCondition: CardCondition.graded, desiredVariant: CardVariant.Holo },
                prices,
                20
            )
        ).toBeNull();
    });

    it('resolves exact desired variant price for raw/unspecified items and falls back cleanly', () => {
        expect(
            resolveWishlistItemMarketValue(
                { desiredCondition: null, desiredVariant: CardVariant.Reverse },
                prices,
                20
            )
        ).toBe(18);

        expect(
            resolveWishlistItemMarketValue(
                { desiredCondition: CardCondition.nearMint, desiredVariant: null },
                prices,
                20
            )
        ).toBe(20);
    });

    it('detects at-or-below target price hits only when both target and market price are known', () => {
        expect(isAtOrBelowTargetPrice({ targetPrice: 20 }, 18)).toBe(true);
        expect(isAtOrBelowTargetPrice({ targetPrice: 20 }, 20)).toBe(true);
        expect(isAtOrBelowTargetPrice({ targetPrice: 20 }, 20.01)).toBe(false);
        expect(isAtOrBelowTargetPrice({ targetPrice: null }, 10)).toBe(false);
        expect(isAtOrBelowTargetPrice({ targetPrice: 500 }, null)).toBe(false);
    });
});

describe('computeWishlistSummary & filterAndSortWishlistRows', () => {
    const rows: WishlistDisplayRow[] = [
        {
            id: 'w1',
            cardId: 'sv3-1',
            cardName: 'Charmander',
            setId: 'sv3',
            setName: 'Obsidian Flames',
            cardNumber: '026',
            printedTotal: 197,
            imageKey: 'cards/sv3-1',
            desiredVariant: CardVariant.Reverse,
            desiredCondition: CardCondition.nearMint,
            desiredGradingCompany: null,
            desiredGrade: null,
            intent: WishlistIntent.WANT_TO_BUY,
            targetPrice: 10,
            note: 'Looking for clean copy',
            createdAt: new Date('2026-12-20T00:00:00Z'),
            marketPrice: 8,
            isAtTarget: true,
            targetDelta: -2
        },
        {
            id: 'w2',
            cardId: 'sv3-1',
            cardName: 'Charmander',
            setId: 'sv3',
            setName: 'Obsidian Flames',
            cardNumber: '026',
            printedTotal: 197,
            imageKey: 'cards/sv3-1',
            desiredVariant: CardVariant.Holo,
            desiredCondition: CardCondition.graded,
            desiredGradingCompany: GradingCompany.PSA,
            desiredGrade: '10',
            intent: WishlistIntent.WANT_TO_TRADE,
            targetPrice: 120,
            note: null,
            createdAt: new Date('2026-12-25T00:00:00Z'),
            marketPrice: null,
            isAtTarget: false,
            targetDelta: null
        },
        {
            id: 'w3',
            cardId: 'base1-4',
            cardName: 'Charizard',
            setId: 'base1',
            setName: 'Base Set',
            cardNumber: '4',
            printedTotal: 102,
            imageKey: 'cards/base1-4',
            desiredVariant: CardVariant.Holo,
            desiredCondition: null,
            desiredGradingCompany: null,
            desiredGrade: null,
            intent: WishlistIntent.WTB_OR_WTT,
            targetPrice: 250,
            note: null,
            createdAt: new Date('2026-12-22T00:00:00Z'),
            marketPrice: 300,
            isAtTarget: false,
            targetDelta: 50
        }
    ];

    it('computes honest totals excluding unpriced graded items from raw cost sum', () => {
        expect(computeWishlistSummary(rows)).toEqual({
            totalEntries: 3,
            uniqueCards: 2,
            estimatedRawTotal: 308,
            gradedCount: 1,
            atTargetCount: 1
        });
    });

    it('filters by search, intent (including WTB_OR_WTT overlap), setId, and dealsOnly', () => {
        expect(filterAndSortWishlistRows(rows, { search: 'zard' }).map((r) => r.id)).toEqual([
            'w3'
        ]);
        expect(
            filterAndSortWishlistRows(rows, { intent: WishlistIntent.WANT_TO_BUY }).map((r) => r.id)
        ).toEqual(['w3', 'w1']);
        expect(
            filterAndSortWishlistRows(rows, { intent: WishlistIntent.WANT_TO_TRADE }).map(
                (r) => r.id
            )
        ).toEqual(['w2', 'w3']);
        expect(filterAndSortWishlistRows(rows, { dealsOnly: true }).map((r) => r.id)).toEqual([
            'w1'
        ]);
        expect(filterAndSortWishlistRows(rows, { setId: 'sv3' }).map((r) => r.id)).toEqual([
            'w2',
            'w1'
        ]);
    });

    it('sorts by price and targetDelta placing unpriced/null items last in both directions', () => {
        expect(
            filterAndSortWishlistRows(rows, { sortBy: 'price', sortOrder: 'desc' }).map((r) => r.id)
        ).toEqual(['w3', 'w1', 'w2']);

        expect(
            filterAndSortWishlistRows(rows, { sortBy: 'price', sortOrder: 'asc' }).map((r) => r.id)
        ).toEqual(['w1', 'w3', 'w2']);

        expect(
            filterAndSortWishlistRows(rows, { sortBy: 'targetDelta', sortOrder: 'asc' }).map(
                (r) => r.id
            )
        ).toEqual(['w1', 'w3', 'w2']);
    });
});

describe('buildAcquireDefaultsFromWishlistItem', () => {
    it('pre-fills Add-to-Collection defaults accurately for raw and graded wishlist items', () => {
        const rawDefaults = buildAcquireDefaultsFromWishlistItem(
            {
                cardId: 'sv3-1',
                desiredVariant: CardVariant.Reverse,
                desiredCondition: CardCondition.nearMint,
                desiredGradingCompany: null,
                desiredGrade: null,
                targetPrice: 9
            },
            { hasNormal: true, hasHolo: false, hasReverse: true, hasFirstEdition: false },
            { tcgNearMint: 12, tcgNormal: 10, tcgHolo: null, tcgReverse: 8, tcgFirstEdition: null }
        );

        expect(rawDefaults).toEqual({
            variant: CardVariant.Reverse,
            condition: CardCondition.nearMint,
            gradingCompany: null,
            grade: null,
            purchasePrice: 8
        });

        const gradedDefaults = buildAcquireDefaultsFromWishlistItem(
            {
                cardId: 'sv3-1',
                desiredVariant: null,
                desiredCondition: CardCondition.graded,
                desiredGradingCompany: GradingCompany.PSA,
                desiredGrade: '10',
                targetPrice: 120
            },
            { hasNormal: false, hasHolo: true, hasReverse: false, hasFirstEdition: false },
            null
        );

        expect(gradedDefaults).toEqual({
            variant: CardVariant.Holo,
            condition: CardCondition.graded,
            gradingCompany: GradingCompany.PSA,
            grade: '10',
            purchasePrice: 120
        });
    });
});

describe('matchesAvailabilityFilter', () => {
    it('matches available (any trade/sale), specific statuses with FOR_TRADE_OR_SALE overlap, and personal', () => {
        expect(matchesAvailabilityFilter(TradeStatus.FOR_TRADE, 'available')).toBe(true);
        expect(matchesAvailabilityFilter(TradeStatus.FOR_SALE, 'available')).toBe(true);
        expect(matchesAvailabilityFilter(TradeStatus.FOR_TRADE_OR_SALE, 'available')).toBe(true);
        expect(matchesAvailabilityFilter(TradeStatus.NONE, 'available')).toBe(false);

        expect(matchesAvailabilityFilter(TradeStatus.FOR_TRADE, TradeStatus.FOR_TRADE)).toBe(true);
        expect(
            matchesAvailabilityFilter(TradeStatus.FOR_TRADE_OR_SALE, TradeStatus.FOR_TRADE)
        ).toBe(true);
        expect(matchesAvailabilityFilter(TradeStatus.FOR_SALE, TradeStatus.FOR_TRADE)).toBe(false);

        expect(matchesAvailabilityFilter(TradeStatus.FOR_SALE, TradeStatus.FOR_SALE)).toBe(true);
        expect(
            matchesAvailabilityFilter(TradeStatus.FOR_TRADE_OR_SALE, TradeStatus.FOR_SALE)
        ).toBe(true);
        expect(matchesAvailabilityFilter(TradeStatus.FOR_TRADE, TradeStatus.FOR_SALE)).toBe(false);

        expect(
            matchesAvailabilityFilter(TradeStatus.FOR_TRADE_OR_SALE, TradeStatus.FOR_TRADE_OR_SALE)
        ).toBe(true);
        expect(
            matchesAvailabilityFilter(TradeStatus.FOR_TRADE, TradeStatus.FOR_TRADE_OR_SALE)
        ).toBe(false);

        expect(matchesAvailabilityFilter(TradeStatus.NONE, TradeStatus.NONE)).toBe(true);
        expect(matchesAvailabilityFilter(undefined, TradeStatus.NONE)).toBe(true);
        expect(matchesAvailabilityFilter(TradeStatus.FOR_SALE, TradeStatus.NONE)).toBe(false);
    });
});

describe('summarizeOwnedTradeAvailability', () => {
    it('summarizes mixed personal and trade/sale copies accurately for browse cards', () => {
        expect(
            summarizeOwnedTradeAvailability([
                { tradeStatus: TradeStatus.NONE },
                { tradeStatus: TradeStatus.FOR_SALE }
            ])
        ).toEqual({
            availableCount: 1,
            forTradeCount: 0,
            forSaleCount: 1,
            bothCount: 0,
            summaryLabel: '1 for sale'
        });

        expect(
            summarizeOwnedTradeAvailability([
                { tradeStatus: TradeStatus.FOR_TRADE },
                { tradeStatus: TradeStatus.FOR_SALE },
                { tradeStatus: TradeStatus.FOR_TRADE_OR_SALE }
            ])
        ).toEqual({
            availableCount: 3,
            forTradeCount: 1,
            forSaleCount: 1,
            bothCount: 1,
            summaryLabel: '3 for trade/sale'
        });

        expect(
            summarizeOwnedTradeAvailability([{ tradeStatus: TradeStatus.NONE }])
        ).toEqual({
            availableCount: 0,
            forTradeCount: 0,
            forSaleCount: 0,
            bothCount: 0,
            summaryLabel: null
        });
    });
});

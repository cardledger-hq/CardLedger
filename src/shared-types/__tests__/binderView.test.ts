import { describe, it, expect } from 'vitest';
import {
    CardCondition,
    CardVariant,
    GradingCompany,
    TradeStatus
} from '@/prisma/generated/enums';
import { BINDER_COLORS } from '../binder';
import {
    BINDER_COLOR_STYLES,
    DEFAULT_NEW_BINDER_COLS,
    DEFAULT_NEW_BINDER_ROWS,
    buildBinderPageSlots,
    computeBinderSummary,
    getBinderCoverPreviewCards,
    getBinderPageCount,
    getFulfillableCollectionCopies,
    resolveBinderSlots,
    type BinderCatalogCardLookup
} from '../binderView';

const makeCardLookup = (): BinderCatalogCardLookup => {
    const cards = new Map([
        [
            'sv3-223',
            {
                id: 'sv3-223',
                name: 'Charizard ex',
                setId: 'sv3',
                setName: 'Obsidian Flames',
                number: '223',
                printedTotal: 197,
                imageKey: 'cards/sv3-223'
            }
        ],
        [
            'sv8pt5-161',
            {
                id: 'sv8pt5-161',
                name: 'Umbreon ex',
                setId: 'sv8pt5',
                setName: 'Prismatic Evolutions',
                number: '161',
                printedTotal: 131,
                imageKey: 'cards/sv8pt5-161'
            }
        ],
        [
            'base1-4',
            {
                id: 'base1-4',
                name: 'Charizard',
                setId: 'base1',
                setName: 'Base Set',
                number: '4',
                printedTotal: 102,
                imageKey: 'cards/base1-4'
            }
        ]
    ]);
    return {
        getCard: (id) => cards.get(id),
        getPrices: (id) => {
            if (id === 'sv3-223') {
                return {
                    tcgNearMint: 55,
                    tcgNormal: 50,
                    tcgHolo: 60,
                    tcgReverse: null,
                    tcgFirstEdition: null
                };
            }
            if (id === 'sv8pt5-161') {
                return {
                    tcgNearMint: 140,
                    tcgNormal: null,
                    tcgHolo: 140,
                    tcgReverse: null,
                    tcgFirstEdition: null
                };
            }
            if (id === 'base1-4') {
                return {
                    tcgNearMint: 350,
                    tcgNormal: null,
                    tcgHolo: 350,
                    tcgReverse: null,
                    tcgFirstEdition: null
                };
            }
            return undefined;
        }
    };
};

describe('binderView defaults & color styles', () => {
    it('defaults new binders to 4x3 and maps every BinderColor to spine & swatch classes', () => {
        expect(DEFAULT_NEW_BINDER_COLS).toBe(4);
        expect(DEFAULT_NEW_BINDER_ROWS).toBe(3);

        for (const color of BINDER_COLORS) {
            const style = BINDER_COLOR_STYLES[color];
            expect(style.label.length).toBeGreaterThan(0);
            expect(style.spineBg.length).toBeGreaterThan(0);
            expect(style.swatchBg.length).toBeGreaterThan(0);
        }
    });
});

describe('resolveBinderSlots & computeBinderSummary (BDD)', () => {
    it('Given owned raw, priced slab, unpriced slab, and chase slots, When resolved & summarized, Then values and completion% are honest', () => {
        const lookup = makeCardLookup();
        const collectionEntries = [
            {
                id: 'col_raw',
                cardId: 'sv3-223',
                variant: CardVariant.Holo,
                condition: CardCondition.nearMint,
                gradingCompany: null,
                grade: null,
                customMarketValue: null,
                purchasePrice: 40,
                tradeStatus: TradeStatus.FOR_SALE,
                askingPrice: 65,
                tradeNote: 'Clean back',
                createdAt: new Date('2026-12-27T12:00:00Z')
            },
            {
                id: 'col_slab_priced',
                cardId: 'sv8pt5-161',
                variant: CardVariant.Holo,
                condition: CardCondition.graded,
                gradingCompany: GradingCompany.PSA,
                grade: '10',
                customMarketValue: 500,
                purchasePrice: 400,
                tradeStatus: TradeStatus.NONE,
                askingPrice: null,
                tradeNote: null
            },
            {
                id: 'col_slab_unpriced',
                cardId: 'base1-4',
                variant: CardVariant.Holo,
                condition: CardCondition.graded,
                gradingCompany: GradingCompany.CGC,
                grade: '9',
                customMarketValue: null,
                purchasePrice: 300,
                tradeStatus: TradeStatus.FOR_TRADE,
                askingPrice: null,
                tradeNote: null
            }
        ];

        const binderEntries = [
            {
                id: 'be_0',
                binderId: 'b1',
                slotIndex: 0,
                collectionEntryId: 'col_raw',
                cardId: null,
                desiredVariant: null,
                desiredCondition: null,
                desiredGradingCompany: null,
                desiredGrade: null,
                note: 'Corner slot'
            },
            {
                id: 'be_2',
                binderId: 'b1',
                slotIndex: 2,
                collectionEntryId: 'col_slab_priced',
                cardId: null,
                desiredVariant: null,
                desiredCondition: null,
                desiredGradingCompany: null,
                desiredGrade: null,
                note: null
            },
            {
                id: 'be_3',
                binderId: 'b1',
                slotIndex: 3,
                collectionEntryId: 'col_slab_unpriced',
                cardId: null,
                desiredVariant: null,
                desiredCondition: null,
                desiredGradingCompany: null,
                desiredGrade: null,
                note: null
            },
            {
                id: 'be_5',
                binderId: 'b1',
                slotIndex: 5,
                collectionEntryId: null,
                cardId: 'base1-4',
                desiredVariant: CardVariant.Holo,
                desiredCondition: CardCondition.graded,
                desiredGradingCompany: GradingCompany.PSA,
                desiredGrade: '10',
                note: 'Grail chase'
            }
        ];

        const resolved = resolveBinderSlots(binderEntries, collectionEntries, lookup);
        expect(resolved).toHaveLength(4);
        expect(resolved[0]).toMatchObject({
            id: 'be_0',
            isChase: false,
            cardName: 'Charizard ex',
            marketPrice: 60,
            tradeStatus: TradeStatus.FOR_SALE,
            note: 'Corner slot'
        });
        expect(resolved[0].acquiredAt?.toISOString()).toBe('2026-12-27T12:00:00.000Z');
        expect(resolved[3].acquiredAt).toBeNull();
        expect(resolved[1]).toMatchObject({
            id: 'be_2',
            isChase: false,
            marketPrice: 500,
            gradingCompany: GradingCompany.PSA,
            grade: '10'
        });
        expect(resolved[2]).toMatchObject({
            id: 'be_3',
            isChase: false,
            marketPrice: null,
            tradeStatus: TradeStatus.FOR_TRADE
        });
        expect(resolved[3]).toMatchObject({
            id: 'be_5',
            isChase: true,
            cardId: 'base1-4',
            marketPrice: null
        });

        const summary = computeBinderSummary(resolved);
        expect(summary).toEqual({
            totalSlots: 4,
            ownedCount: 3,
            chaseCount: 1,
            completionPercent: 75,
            totalMarketValue: 560, // 60 raw holo + 500 priced slab; unpriced slab & chase excluded
            unpricedGradedCount: 1
        });
    });

    it('returns completionPercent = null when a binder has no chase slots', () => {
        const lookup = makeCardLookup();
        const resolved = resolveBinderSlots(
            [
                {
                    id: 'be_0',
                    binderId: 'b1',
                    slotIndex: 0,
                    collectionEntryId: 'col_raw',
                    cardId: null,
                    desiredVariant: null,
                    desiredCondition: null,
                    desiredGradingCompany: null,
                    desiredGrade: null,
                    note: null
                }
            ],
            [
                {
                    id: 'col_raw',
                    cardId: 'sv3-223',
                    variant: CardVariant.Normal,
                    condition: CardCondition.nearMint,
                    gradingCompany: null,
                    grade: null,
                    customMarketValue: null,
                    purchasePrice: 40,
                    tradeStatus: TradeStatus.NONE,
                    askingPrice: null,
                    tradeNote: null
                }
            ],
            lookup
        );

        expect(computeBinderSummary(resolved).completionPercent).toBeNull();
    });
});

describe('pagination, page slots, cover preview & chase fulfillment helpers (BDD)', () => {
    it('computes page count as the floor of occupied slots, requestedMinPages, and minimum spread pages without spawning phantom pages', () => {
        // Empty 4x3 binder on desktop spread (minPages = 2) -> 2 pages
        expect(getBinderPageCount([], 4, 3, 0, 2)).toBe(2);
        // Entry at slot 12 on 4x3 sits on page 1 (0-based) -> 2 pages
        expect(getBinderPageCount([{ slotIndex: 12 }], 4, 3, 0, 1)).toBe(2);
        // User added spread to 4 pages (requestedMinPages = 4), then drops a card onto Page 3 (slot 24) -> stays 4, no phantom page 5/6
        expect(getBinderPageCount([{ slotIndex: 24 }], 4, 3, 4, 2)).toBe(4);
        // Card on Page 5 (slot 48) exceeds requestedMinPages = 4 -> expands to 5
        expect(getBinderPageCount([{ slotIndex: 48 }], 4, 3, 4, 1)).toBe(5);
    });

    it('builds exact cols*rows pockets for a requested page with deterministic coordinates', () => {
        const slot0 = {
            id: 'be_0',
            slotIndex: 12,
            isChase: false
        } as unknown as Parameters<typeof buildBinderPageSlots>[0][number];
        const pockets = buildBinderPageSlots([slot0], 1, 4, 3);

        expect(pockets).toHaveLength(12);
        expect(pockets[0]).toEqual({
            slotIndex: 12,
            row: 0,
            col: 0,
            entry: slot0
        });
        expect(pockets[11]).toEqual({
            slotIndex: 23,
            row: 2,
            col: 3,
            entry: null
        });
    });

    it('returns up to 4 cover preview slots sorted by slotIndex ascending', () => {
        const slots = [5, 1, 9, 0, 3].map((slotIndex) => ({
            id: `be_${slotIndex}`,
            slotIndex
        })) as unknown as Parameters<typeof getBinderCoverPreviewCards>[0];

        expect(getBinderCoverPreviewCards(slots).map((s) => s.slotIndex)).toEqual([0, 1, 3, 5]);
    });

    it('lists only owned copies matching a chase cardId that are not already placed in this binder', () => {
        const collectionEntries = [
            { id: 'c_in_binder', cardId: 'sv3-223' },
            { id: 'c_available', cardId: 'sv3-223' },
            { id: 'c_other', cardId: 'base1-4' }
        ];
        const binderEntries = [{ collectionEntryId: 'c_in_binder' }];

        expect(
            getFulfillableCollectionCopies('sv3-223', collectionEntries, binderEntries).map(
                (c) => c.id
            )
        ).toEqual(['c_available']);
    });
});

describe('computeBinderSummary money math (review fix)', () => {
    it('accumulates un-rounded rawMarketPrice so per-slot display rounding cannot drift the total', () => {
        const summary = computeBinderSummary([
            { isChase: false, marketPrice: 0.01, rawMarketPrice: 0.006, condition: null },
            { isChase: false, marketPrice: 0.01, rawMarketPrice: 0.007, condition: null },
            { isChase: false, marketPrice: 0.01, rawMarketPrice: 0.004, condition: null }
        ]);
        // Sum of raws is 0.017; sum of rounded slot prices would be 0.03.
        expect(summary.totalMarketValue).toBeCloseTo(0.017, 6);
    });

    it('falls back to marketPrice when rawMarketPrice is absent', () => {
        const summary = computeBinderSummary([
            { isChase: false, marketPrice: 1.25, condition: null },
            { isChase: false, marketPrice: 2.5, rawMarketPrice: 2.504, condition: null }
        ]);
        expect(summary.totalMarketValue).toBeCloseTo(3.754, 6);
    });
});

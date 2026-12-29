import { describe, it, expect } from 'vitest';
import {
    CardCondition,
    CardVariant,
    GradingCompany,
    TradeStatus
} from '@/prisma/generated/enums';
import {
    computeBinderTradeMatches,
    computeTradeListMatches,
    computeWishlistTradeMatches,
    evaluateSpecMatch
} from '@/src/shared-types/tradeMatch';

describe('tradeMatch', () => {
    describe('evaluateSpecMatch', () => {
        it('treats null desired fields as wildcards', () => {
            expect(
                evaluateSpecMatch(
                    {
                        desiredVariant: null,
                        desiredCondition: null,
                        desiredGradingCompany: null,
                        desiredGrade: null
                    },
                    {
                        variant: CardVariant.Holo,
                        condition: CardCondition.graded,
                        gradingCompany: GradingCompany.PSA,
                        grade: '10'
                    }
                )
            ).toBe('exact');
        });

        it('returns exact when variant, condition, grading company, and grade match', () => {
            expect(
                evaluateSpecMatch(
                    {
                        desiredVariant: CardVariant.Holo,
                        desiredCondition: CardCondition.graded,
                        desiredGradingCompany: GradingCompany.PSA,
                        desiredGrade: '10'
                    },
                    {
                        variant: CardVariant.Holo,
                        condition: CardCondition.graded,
                        gradingCompany: GradingCompany.PSA,
                        grade: '10'
                    }
                )
            ).toBe('exact');
        });

        it('returns different_spec when variant, condition, or grade differs', () => {
            expect(
                evaluateSpecMatch(
                    { desiredVariant: CardVariant.Reverse, desiredCondition: CardCondition.nearMint },
                    { variant: CardVariant.Normal, condition: CardCondition.nearMint }
                )
            ).toBe('different_spec');

            expect(
                evaluateSpecMatch(
                    {
                        desiredVariant: CardVariant.Holo,
                        desiredCondition: CardCondition.graded,
                        desiredGradingCompany: GradingCompany.PSA,
                        desiredGrade: '10'
                    },
                    {
                        variant: CardVariant.Holo,
                        condition: CardCondition.graded,
                        gradingCompany: GradingCompany.PSA,
                        grade: '9'
                    }
                )
            ).toBe('different_spec');
        });
    });

    describe('computeWishlistTradeMatches', () => {
        it('counts all owned cards matching a public wishlist and tracks FT/FS sub-count + spec quality', () => {
            const publicWishlist = [
                {
                    id: 'w1',
                    cardId: 'sv3pt5-199',
                    desiredVariant: CardVariant.Holo,
                    desiredCondition: CardCondition.graded,
                    desiredGradingCompany: GradingCompany.PSA,
                    desiredGrade: '10'
                },
                {
                    id: 'w2',
                    cardId: 'base1-4',
                    desiredVariant: null,
                    desiredCondition: null
                },
                {
                    id: 'w3',
                    cardId: 'swsh7-215',
                    desiredVariant: CardVariant.Holo,
                    desiredCondition: CardCondition.nearMint
                }
            ];

            const viewerCollection = [
                // Different spec copy (raw instead of PSA 10) for w1, marked FOR_TRADE
                {
                    id: 'c1',
                    cardId: 'sv3pt5-199',
                    variant: CardVariant.Holo,
                    condition: CardCondition.nearMint,
                    tradeStatus: TradeStatus.FOR_TRADE
                },
                // Exact match copy for w2, personal collection
                {
                    id: 'c2',
                    cardId: 'base1-4',
                    variant: CardVariant.Holo,
                    condition: CardCondition.nearMint,
                    tradeStatus: TradeStatus.NONE
                },
                // Soft-deleted copy should be ignored
                {
                    id: 'c3',
                    cardId: 'swsh7-215',
                    variant: CardVariant.Holo,
                    condition: CardCondition.nearMint,
                    tradeStatus: TradeStatus.FOR_SALE,
                    deletedAt: new Date()
                }
            ];

            const res = computeWishlistTradeMatches(publicWishlist, viewerCollection);
            expect(res.matchedItemCount).toBe(2);
            expect(res.uniqueMatchedCardCount).toBe(2);
            expect(res.exactMatchCount).toBe(1);
            expect(res.forTradeOrSaleMatchCount).toBe(1);

            expect(res.byItemId.get('w1')).toEqual({
                quality: 'different_spec',
                ownedCount: 1,
                forTradeOrSaleCount: 1
            });
            expect(res.byItemId.get('w2')).toEqual({
                quality: 'exact',
                ownedCount: 1,
                forTradeOrSaleCount: 0
            });
            expect(res.byItemId.has('w3')).toBe(false);
        });
    });

    describe('computeTradeListMatches', () => {
        it('matches FT, FS, and FT/FS cards against viewer wishlist and skips NONE', () => {
            const publicTrades = [
                {
                    id: 't1',
                    cardId: 'sv3pt5-199',
                    variant: CardVariant.Holo,
                    condition: CardCondition.nearMint,
                    tradeStatus: TradeStatus.FOR_TRADE
                },
                {
                    id: 't2',
                    cardId: 'sv3pt5-200',
                    variant: CardVariant.Reverse,
                    condition: CardCondition.nearMint,
                    tradeStatus: TradeStatus.FOR_SALE
                },
                {
                    id: 't3',
                    cardId: 'sv3pt5-199',
                    variant: CardVariant.Holo,
                    condition: CardCondition.nearMint,
                    tradeStatus: TradeStatus.NONE
                }
            ];

            const viewerWishlist = [
                {
                    id: 'vw1',
                    cardId: 'sv3pt5-199',
                    desiredVariant: CardVariant.Holo,
                    desiredCondition: CardCondition.nearMint
                },
                {
                    id: 'vw2',
                    cardId: 'sv3pt5-200',
                    desiredVariant: CardVariant.Normal,
                    desiredCondition: CardCondition.nearMint
                }
            ];

            const res = computeTradeListMatches(publicTrades, viewerWishlist);
            expect(res.matchedItemCount).toBe(2);
            expect(res.exactMatchCount).toBe(1);
            expect(res.byItemId.get('t1')?.quality).toBe('exact');
            expect(res.byItemId.get('t2')?.quality).toBe('different_spec');
            expect(res.byItemId.has('t3')).toBe(false);
        });
    });

    describe('computeBinderTradeMatches', () => {
        it('computes bidirectional matches: their FT/FS cards on your wishlist AND their Chase Slots you own', () => {
            const binderSlots = [
                {
                    id: 'slot_ft',
                    cardId: 'sv3pt5-199',
                    isChase: false,
                    variant: CardVariant.Holo,
                    condition: CardCondition.nearMint,
                    tradeStatus: TradeStatus.FOR_TRADE_OR_SALE
                },
                {
                    id: 'slot_personal',
                    cardId: 'sv3pt5-199',
                    isChase: false,
                    variant: CardVariant.Holo,
                    condition: CardCondition.nearMint,
                    tradeStatus: TradeStatus.NONE
                },
                {
                    id: 'slot_chase',
                    cardId: 'base1-4',
                    isChase: true,
                    variant: CardVariant.FirstEdition,
                    condition: CardCondition.graded,
                    gradingCompany: GradingCompany.PSA,
                    grade: '9',
                    tradeStatus: TradeStatus.NONE
                }
            ];

            const viewerCollection = [
                {
                    id: 'vc1',
                    cardId: 'base1-4',
                    variant: CardVariant.FirstEdition,
                    condition: CardCondition.graded,
                    gradingCompany: GradingCompany.PSA,
                    grade: '9',
                    tradeStatus: TradeStatus.FOR_TRADE
                }
            ];

            const viewerWishlist = [
                {
                    id: 'vw1',
                    cardId: 'sv3pt5-199',
                    desiredVariant: null,
                    desiredCondition: null
                }
            ];

            const res = computeBinderTradeMatches(binderSlots, viewerCollection, viewerWishlist);
            expect(res.wantMatchCount).toBe(1);
            expect(res.wantExactMatchCount).toBe(1);
            expect(res.haveMatchCount).toBe(1);
            expect(res.haveExactMatchCount).toBe(1);
            expect(res.haveForTradeOrSaleCount).toBe(1);
            expect(res.totalMatchedSlotCount).toBe(2);
            expect(res.wantMatchesBySlotId.has('slot_ft')).toBe(true);
            expect(res.wantMatchesBySlotId.has('slot_personal')).toBe(false);
            expect(res.haveMatchesBySlotId.has('slot_chase')).toBe(true);
        });
    });
});

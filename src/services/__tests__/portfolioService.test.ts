import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getPortfolioValue } from '../portfolioService';
import type { PortfolioChartPoint } from '../portfolioService';
import { CardCondition, CardVariant } from '@/prisma/generated/enums';

vi.mock('next/cache', () => ({
    cacheTag: vi.fn(),
    cacheLife: vi.fn()
}));

const { mockFindManyCollection, mockFindManyPrices } = vi.hoisted(() => {
    return {
        mockFindManyCollection: vi.fn(),
        mockFindManyPrices: vi.fn()
    };
});

vi.mock('../../lib/prisma', () => ({
    prisma: {
        collectionEntry: { findMany: mockFindManyCollection },
        priceHistory: { findMany: mockFindManyPrices }
    }
}));

describe('getPortfolioValue', () => {
    const TODAY = new Date().toISOString().split('T')[0];

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('Returns empty array for user with no cards', async () => {
        mockFindManyCollection.mockResolvedValue([]);

        const result = await getPortfolioValue('user-123');
        expect(result).toEqual([]);
        expect(mockFindManyCollection).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { userId: 'user-123', deletedAt: null }
            })
        );
    });

    it('Calculates cost basis and market value correctly for a single raw card', async () => {
        mockFindManyCollection.mockResolvedValue([
            {
                cardId: 'charizard-base',
                createdAt: new Date('2025-01-01'),
                purchasePrice: 50.0,
                variant: CardVariant.Normal,
                condition: CardCondition.nearMint,
                customMarketValue: null
            }
        ]);

        mockFindManyPrices.mockResolvedValue([
            {
                cardId: 'charizard-base',
                timestamp: new Date('2025-01-01'),
                tcgNearMint: { toNumber: () => 100 }
            },
            {
                cardId: 'charizard-base',
                timestamp: new Date('2025-01-02'),
                tcgNearMint: { toNumber: () => 110 }
            }
        ]);

        const result = await getPortfolioValue('user-123');

        expect(result).toHaveLength(3);
        expect(result[0]).toEqual({
            date: '2025-01-01',
            price: 100,
            costBasis: 50
        });
        expect(result[1]).toEqual({
            date: '2025-01-02',
            price: 110,
            costBasis: 50
        });
        // Today is always plotted (last-known price) so newly added copies
        // show up in the chart immediately.
        expect(result[2]).toEqual({
            date: TODAY,
            price: 110,
            costBasis: 50
        });
    });

    it('Handles "Forward Fill" logic (missing price data uses last known price)', async () => {
        mockFindManyCollection.mockResolvedValue([
            {
                cardId: 'card-a',
                createdAt: new Date('2025-01-01T10:00:00Z'),
                purchasePrice: 10,
                variant: CardVariant.Normal,
                condition: CardCondition.nearMint,
                customMarketValue: null
            },
            {
                cardId: 'card-b',
                createdAt: new Date('2025-01-01T10:00:00Z'),
                purchasePrice: 10,
                variant: CardVariant.Normal,
                condition: CardCondition.nearMint,
                customMarketValue: null
            }
        ]);

        mockFindManyPrices.mockResolvedValue([
            {
                cardId: 'card-a',
                timestamp: new Date('2025-01-01T10:00:00Z'),
                tcgNearMint: { toNumber: () => 100 }
            },
            {
                cardId: 'card-b',
                timestamp: new Date('2025-01-01T10:00:00Z'),
                tcgNearMint: { toNumber: () => 100 }
            },
            {
                cardId: 'card-a',
                timestamp: new Date('2025-01-02T10:00:00Z'),
                tcgNearMint: { toNumber: () => 110 }
            }
        ]);

        const result: PortfolioChartPoint[] = await getPortfolioValue('user-123');

        expect(result).toHaveLength(3);
        expect(result[0].price).toBe(200);
        expect(result[1].price).toBe(210);
        expect(result[2]).toEqual({ date: TODAY, price: 210, costBasis: 20 });
    });

    it('Isolates last-known prices per (cardId, variant) when owning multiple variants', async () => {
        mockFindManyCollection.mockResolvedValue([
            {
                cardId: 'charizard-base',
                createdAt: new Date('2025-01-01'),
                purchasePrice: 50,
                variant: CardVariant.Normal,
                condition: CardCondition.nearMint,
                customMarketValue: null
            },
            {
                cardId: 'charizard-base',
                createdAt: new Date('2025-01-01'),
                purchasePrice: 400,
                variant: CardVariant.FirstEdition,
                condition: CardCondition.nearMint,
                customMarketValue: null
            }
        ]);

        mockFindManyPrices.mockResolvedValue([
            {
                cardId: 'charizard-base',
                timestamp: new Date('2025-01-01'),
                tcgNormal: { toNumber: () => 100 },
                tcgFirstEdition: { toNumber: () => 500 }
            },
            {
                cardId: 'other-card',
                timestamp: new Date('2025-01-02'),
                tcgNearMint: { toNumber: () => 10 }
            }
        ]);

        const result = await getPortfolioValue('user-123');
        expect(result).toHaveLength(3);
        // Day 1: 100 (Normal) + 500 (1st Ed) = 600
        expect(result[0]).toEqual({ date: '2025-01-01', price: 600, costBasis: 450 });
        // Day 2: forward-filled independently -> still 100 + 500 = 600 (not 500 + 500)
        expect(result[1]).toEqual({ date: '2025-01-02', price: 600, costBasis: 450 });
        expect(result[2]).toEqual({ date: TODAY, price: 600, costBasis: 450 });
    });

    it('Plots priced graded slabs at customMarketValue and excludes unpriced slabs from totals', async () => {
        mockFindManyCollection.mockResolvedValue([
            {
                cardId: 'pikachu-1',
                createdAt: new Date('2025-01-01'),
                purchasePrice: 20,
                variant: CardVariant.Holo,
                condition: CardCondition.nearMint,
                customMarketValue: null
            },
            {
                cardId: 'charizard-psa10',
                createdAt: new Date('2025-01-02'),
                purchasePrice: 300,
                variant: CardVariant.Holo,
                condition: CardCondition.graded,
                customMarketValue: 500
            },
            {
                cardId: 'mewtwo-unpriced-slab',
                createdAt: new Date('2025-01-01'),
                purchasePrice: 1000,
                variant: CardVariant.Holo,
                condition: CardCondition.graded,
                customMarketValue: null
            }
        ]);

        mockFindManyPrices.mockResolvedValue([
            {
                cardId: 'pikachu-1',
                timestamp: new Date('2025-01-01'),
                tcgHolo: { toNumber: () => 30 }
            },
            {
                cardId: 'pikachu-1',
                timestamp: new Date('2025-01-02'),
                tcgHolo: { toNumber: () => 40 }
            }
        ]);

        const result = await getPortfolioValue('user-123');

        // Raw price query should only include raw card IDs
        expect(mockFindManyPrices).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { cardId: { in: ['pikachu-1'] } }
            })
        );

        expect(result).toEqual([
            // Day 1: only Pikachu raw (unpriced Mewtwo slab excluded from BOTH price and costBasis)
            { date: '2025-01-01', price: 30, costBasis: 20 },
            // Day 2: Pikachu raw (40 / 20) + Charizard PSA 10 (500 / 300)
            { date: '2025-01-02', price: 540, costBasis: 320 },
            // Today: same holdings at last-known prices
            { date: TODAY, price: 540, costBasis: 320 }
        ]);
    });

    it('Returns empty array when collection only contains unpriced graded slabs', async () => {
        mockFindManyCollection.mockResolvedValue([
            {
                cardId: 'slab-1',
                createdAt: new Date('2025-01-01'),
                purchasePrice: 200,
                variant: CardVariant.Holo,
                condition: CardCondition.graded,
                customMarketValue: null
            }
        ]);

        const result = await getPortfolioValue('user-123');
        expect(result).toEqual([]);
        expect(mockFindManyPrices).not.toHaveBeenCalled();
    });

    it('Plots chart points when portfolio only contains priced graded slabs', async () => {
        mockFindManyCollection.mockResolvedValue([
            {
                cardId: 'slab-1',
                createdAt: new Date('2025-01-15'),
                purchasePrice: 200,
                variant: CardVariant.Holo,
                condition: CardCondition.graded,
                customMarketValue: 350
            }
        ]);

        const result = await getPortfolioValue('user-123');
        expect(result.length).toBeGreaterThanOrEqual(2);
        expect(result[0]).toEqual({
            date: '2025-01-15',
            price: 350,
            costBasis: 200
        });
        expect(mockFindManyPrices).not.toHaveBeenCalled();
    });

    it('Omits purchasePrice from Prisma select and strips costBasis when includeCostBasis is false', async () => {
        mockFindManyCollection.mockResolvedValue([
            {
                cardId: 'pikachu-1',
                createdAt: new Date('2025-01-01'),
                variant: CardVariant.Holo,
                condition: CardCondition.nearMint,
                customMarketValue: null
            },
            {
                cardId: 'slab-1',
                createdAt: new Date('2025-01-02'),
                variant: CardVariant.Holo,
                condition: CardCondition.graded,
                customMarketValue: 500
            }
        ]);

        mockFindManyPrices.mockResolvedValue([
            {
                cardId: 'pikachu-1',
                timestamp: new Date('2025-01-01'),
                tcgHolo: { toNumber: () => 30 }
            },
            {
                cardId: 'pikachu-1',
                timestamp: new Date('2025-01-02'),
                tcgHolo: { toNumber: () => 40 }
            }
        ]);

        const result = await getPortfolioValue('user-123', { includeCostBasis: false });

        const selectArg = mockFindManyCollection.mock.calls[0]?.[0]?.select;
        expect(selectArg).toBeDefined();
        expect(selectArg).not.toHaveProperty('purchasePrice');
        expect(selectArg).not.toHaveProperty('certNumber');

        expect(result).toEqual([
            { date: '2025-01-01', price: 30 },
            { date: '2025-01-02', price: 540 },
            { date: TODAY, price: 540 }
        ]);
        expect('costBasis' in result[0]).toBe(false);
        expect('costBasis' in result[1]).toBe(false);
        expect('costBasis' in result[2]).toBe(false);
    });

    it('buckets chart days on the requester local calendar, not UTC (G12 bucketing)', async () => {
        // 2027-01-01T02:00Z is 9pm on Dec 31 in New York — a late-evening
        // purchase that UTC bucketing would push into "tomorrow".
        mockFindManyCollection.mockResolvedValue([
            {
                cardId: 'charizard-base',
                createdAt: new Date('2027-01-01T02:00:00Z'),
                purchasePrice: 50.0,
                variant: CardVariant.Normal,
                condition: CardCondition.nearMint,
                customMarketValue: null
            }
        ]);
        mockFindManyPrices.mockResolvedValue([
            {
                cardId: 'charizard-base',
                timestamp: new Date('2026-12-30T00:00:00Z'),
                tcgNearMint: { toNumber: () => 100 }
            },
            {
                cardId: 'charizard-base',
                timestamp: new Date('2027-01-01T00:00:00Z'),
                tcgNearMint: { toNumber: () => 100 }
            }
        ]);

        const ny = await getPortfolioValue('user-123', { timeZone: 'America/New_York' });
        // 2027-01-01T02:00Z is 9pm Dec 31 in New York — the copy joins the
        // viewer's Dec 31 bucket (priced via the day-start-anchored snapshot).
        expect(ny.map((p) => p.date)).toContain('2026-12-31');

        const utc = await getPortfolioValue('user-123');
        expect(utc.map((p) => p.date)).toContain('2027-01-01');
        expect(utc.map((p) => p.date)).not.toContain('2026-12-31');
    });
});

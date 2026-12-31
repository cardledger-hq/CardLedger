import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
    BinderVisibility,
    CardCondition,
    CardVariant,
    GradingCompany,
    ProfileSectionVisibility,
    TradeStatus,
    WishlistIntent
} from '@/prisma/generated/enums';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({
    cacheLife: vi.fn(),
    cacheTag: vi.fn(),
    revalidateTag: vi.fn()
}));

const mockPrisma = {
    user: {
        findFirst: vi.fn(),
        findUnique: vi.fn()
    },
    binder: {
        findMany: vi.fn(),
        findFirst: vi.fn()
    },
    showcaseCard: {
        findMany: vi.fn()
    },
    collectionEntry: {
        findMany: vi.fn(),
        groupBy: vi.fn()
    },
    wishlistItem: {
        findMany: vi.fn()
    },
    priceHistory: {
        findMany: vi.fn()
    }
};

vi.mock('@/src/lib/prisma', () => ({ prisma: mockPrisma }));

function makeUser(overrides: Record<string, unknown> = {}) {
    return {
        id: 'user_1',
        username: 'misty',
        displayUsername: 'Misty',
        name: 'Misty Waterflower',
        image: 'https://example.com/oauth.png',
        createdAt: new Date('2026-01-01T00:00:00Z'),
        bio: 'Water-type collector',
        socialHandles: { reddit: 'misty_tcg' },
        isProfilePublic: true,
        wishlistVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
        tradeListVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
        portfolioVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
        showPortfolioCostBasis: false,
        avatarCardId: null,
        avatarCrop: null,
        avatarCard: null,
        showcaseBinderId: null,
        ...overrides
    };
}

describe('profileService privacy guarantees', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockPrisma.binder.findMany.mockResolvedValue([]);
        mockPrisma.binder.findFirst.mockResolvedValue(null);
        mockPrisma.showcaseCard.findMany.mockResolvedValue([]);
        mockPrisma.collectionEntry.findMany.mockResolvedValue([]);
        mockPrisma.collectionEntry.groupBy.mockResolvedValue([]);
        mockPrisma.wishlistItem.findMany.mockResolvedValue([]);
        mockPrisma.priceHistory.findMany.mockResolvedValue([]);
    });

    it('returns locked private payload without querying collection, binders, wishlist, or bio', async () => {
        const { getCachedPublicProfileByUsername } = await import('../profileService');
        mockPrisma.user.findUnique.mockResolvedValueOnce(makeUser({ isProfilePublic: false }));

        const result = await getCachedPublicProfileByUsername('misty');
        expect(mockPrisma.user.findUnique).toHaveBeenCalledWith(
            expect.objectContaining({ where: { username: 'misty' } })
        );
        expect(result).toMatchObject({
            status: 'private',
            username: 'misty',
            displayUsername: 'Misty',
            isOwner: false
        });
        expect(result).not.toHaveProperty('bio');
        expect(result).not.toHaveProperty('email');
        expect(mockPrisma.binder.findMany).not.toHaveBeenCalled();
        expect(mockPrisma.collectionEntry.findMany).not.toHaveBeenCalled();
        expect(mockPrisma.wishlistItem.findMany).not.toHaveBeenCalled();
        expect(mockPrisma.showcaseCard.findMany).not.toHaveBeenCalled();
    });

    it('never selects email, password, purchasePrice (when toggle off), or certNumber on public profiles', async () => {
        const { getCachedPublicProfileByUsername } = await import('../profileService');
        mockPrisma.user.findUnique.mockResolvedValueOnce(
            makeUser({
                showcaseBinderId: 'binder_priv',
                showPortfolioCostBasis: false
            })
        );
        mockPrisma.binder.findMany.mockResolvedValueOnce([
            {
                id: 'binder_pub',
                name: 'Trade Binder',
                slug: 'trade-binder',
                description: null,
                visibility: BinderVisibility.PUBLIC,
                cols: 3,
                rows: 3,
                color: 'water',
                hidePrices: true,
                coverCardId: null,
                coverCrop: null,
                coverCard: null,
                createdAt: new Date('2026-02-01T00:00:00Z'),
                entries: []
            }
        ]);
        mockPrisma.showcaseCard.findMany.mockResolvedValueOnce([
            {
                slotIndex: 0,
                collectionEntryId: 'ce_1',
                collectionEntry: {
                    id: 'ce_1',
                    cardId: 'sv3-223',
                    variant: CardVariant.Holo,
                    condition: CardCondition.graded,
                    gradingCompany: GradingCompany.PSA,
                    grade: '10',
                    tradeStatus: TradeStatus.FOR_TRADE,
                    askingPrice: 120,
                    tradeNote: null,
                    customMarketValue: 150,
                    tradeHighlightRank: null,
                    createdAt: new Date('2026-01-05T00:00:00Z'),
                    updatedAt: new Date('2026-01-06T00:00:00Z'),
                    card: {
                        id: 'sv3-223',
                        name: 'Charizard ex',
                        number: '223',
                        imageKey: 'cards/sv3-223',
                        set: { name: 'Obsidian Flames' },
                        marketStats: null
                    }
                }
            }
        ]);
        mockPrisma.wishlistItem.findMany.mockResolvedValueOnce([
            {
                id: 'wl_1',
                cardId: 'base1-4',
                desiredVariant: CardVariant.Holo,
                desiredCondition: CardCondition.nearMint,
                desiredGradingCompany: null,
                desiredGrade: null,
                intent: WishlistIntent.WANT_TO_BUY,
                note: 'Clean copy',
                createdAt: new Date('2026-02-02T00:00:00Z'),
                card: {
                    id: 'base1-4',
                    name: 'Charizard',
                    number: '4',
                    imageKey: 'cards/base1-4',
                    set: { name: 'Base Set' },
                    marketStats: null
                }
            }
        ]);

        const result = await getCachedPublicProfileByUsername('misty');
        expect(result?.status).toBe('ok');
        if (!result || result.status !== 'ok') return;

        // Verify User select omits email/password
        const userSelect = mockPrisma.user.findUnique.mock.calls[0]?.[0]?.select;
        expect(userSelect).not.toHaveProperty('email');
        expect(userSelect).not.toHaveProperty('password');

        // Verify every collectionEntry.findMany call omits certNumber and purchasePrice
        for (const call of mockPrisma.collectionEntry.findMany.mock.calls) {
            const sel = call[0]?.select;
            expect(sel).not.toHaveProperty('certNumber');
            expect(sel).not.toHaveProperty('purchasePrice');
        }

        // Featured private binder is auto-hidden from visitors
        expect(result.showcase.featuredBinder).toBeNull();
        // Public binder with hidePrices omits market value
        expect(result.binders[0].totalMarketValue).toBeNull();
        // Portfolio omits costBasis fields when showPortfolioCostBasis is false
        expect(result.portfolio?.showCostBasis).toBe(false);
        expect(result.portfolio).not.toHaveProperty('totalCostBasis');
        expect(result.portfolio).not.toHaveProperty('totalProfit');
    });

    it('includes purchasePrice (still never certNumber) when showPortfolioCostBasis is true', async () => {
        const { getCachedPublicProfileByUsername } = await import('../profileService');
        mockPrisma.user.findUnique.mockResolvedValueOnce(
            makeUser({ showPortfolioCostBasis: true })
        );
        const holding = {
            id: 'ce_2',
            cardId: 'sv3-223',
            createdAt: new Date('2026-01-10T00:00:00Z'),
            updatedAt: new Date('2026-01-11T00:00:00Z'),
            variant: CardVariant.Holo,
            condition: CardCondition.graded,
            gradingCompany: GradingCompany.PSA,
            grade: '10',
            tradeStatus: TradeStatus.NONE,
            askingPrice: null,
            tradeNote: null,
            tradeHighlightRank: null,
            customMarketValue: 500,
            purchasePrice: 300,
            card: {
                id: 'sv3-223',
                name: 'Charizard ex',
                number: '223',
                imageKey: 'cards/sv3-223',
                set: { name: 'Obsidian Flames' },
                marketStats: null
            }
        };
        // Called for tradeList (empty), portfolioService, and portfolioHoldings
        mockPrisma.collectionEntry.findMany
            .mockResolvedValueOnce([])
            .mockResolvedValueOnce([holding])
            .mockResolvedValueOnce([holding]);

        const result = await getCachedPublicProfileByUsername('misty');
        expect(result?.status).toBe('ok');
        if (!result || result.status !== 'ok') return;

        expect(result.portfolio?.showCostBasis).toBe(true);
        expect(result.portfolio?.totalMarketValue).toBe(500);
        expect(result.portfolio?.totalCostBasis).toBe(300);
        expect(result.portfolio?.totalProfit).toBe(200);
        expect(result.portfolio?.holdings[0]).not.toHaveProperty('certNumber');

        // Confirm certNumber was never selected in any query
        for (const call of mockPrisma.collectionEntry.findMany.mock.calls) {
            expect(call[0]?.select).not.toHaveProperty('certNumber');
        }
    });
});

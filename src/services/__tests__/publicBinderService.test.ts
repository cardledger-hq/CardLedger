import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
    BinderVisibility,
    CardCondition,
    CardVariant,
    GradingCompany,
    TradeStatus
} from '@/prisma/generated/enums';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({
    cacheLife: vi.fn(),
    cacheTag: vi.fn(),
    revalidateTag: vi.fn()
}));

const mockPrisma = {
    user: {
        findUnique: vi.fn()
    },
    binder: {
        findFirst: vi.fn()
    }
};

vi.mock('@/src/lib/prisma', () => ({ prisma: mockPrisma }));

const { getCachedPublicBinderBySlug, getPublicBinderForViewer } = await import(
    '@/src/services/publicBinderService'
);

function makeOwner(overrides: Record<string, unknown> = {}) {
    return {
        id: 'user_ash',
        username: 'ash',
        displayUsername: 'Ash',
        name: 'Ash Ketchum',
        image: null,
        isProfilePublic: true,
        socialHandles: { discord: 'ash#0001' },
        avatarCardId: null,
        avatarCrop: null,
        avatarCard: null,
        ...overrides
    };
}

function makeBinder(overrides: Record<string, unknown> = {}) {
    return {
        id: 'binder_1',
        name: 'Trade Binder',
        slug: 'trade-binder',
        description: 'Looking for SIRs',
        visibility: BinderVisibility.PUBLIC,
        cols: 3,
        rows: 3,
        color: 'fire',
        hidePrices: false,
        coverCardId: null,
        coverCrop: null,
        ogImageKey: 'og/binders/binder_1-abc.jpg',
        createdAt: new Date('2026-05-01T00:00:00Z'),
        updatedAt: new Date('2026-05-02T00:00:00Z'),
        coverCard: null,
        entries: [
            {
                id: 'be_1',
                slotIndex: 0,
                note: 'Clean swirl!',
                desiredVariant: null,
                desiredCondition: null,
                desiredGradingCompany: null,
                desiredGrade: null,
                collectionEntry: {
                    id: 'ce_1',
                    deletedAt: null,
                    createdAt: new Date('2026-04-01T00:00:00Z'),
                    cardId: 'base1-4',
                    variant: CardVariant.Holo,
                    condition: CardCondition.graded,
                    gradingCompany: GradingCompany.PSA,
                    grade: '10',
                    customMarketValue: 500,
                    tradeStatus: TradeStatus.FOR_TRADE_OR_SALE,
                    askingPrice: 550,
                    tradeNote: 'Firm on TV',
                    card: {
                        id: 'base1-4',
                        name: 'Charizard',
                        number: '4',
                        imageKey: 'cards/base1-4',
                        set: { id: 'base1', name: 'Base Set', printedTotal: 102 },
                        marketStats: {
                            tcgNearMintLatest: 300,
                            tcgNormalLatest: 300,
                            tcgHoloLatest: 350,
                            tcgReverseLatest: null,
                            tcgFirstEditionLatest: null
                        }
                    }
                },
                card: null
            },
            {
                id: 'be_2',
                slotIndex: 1,
                note: 'Chasing clean copy',
                desiredVariant: CardVariant.Holo,
                desiredCondition: CardCondition.nearMint,
                desiredGradingCompany: null,
                desiredGrade: null,
                collectionEntry: null,
                card: {
                    id: 'base1-2',
                    name: 'Blastoise',
                    number: '2',
                    imageKey: 'cards/base1-2',
                    set: { id: 'base1', name: 'Base Set', printedTotal: 102 }
                }
            }
        ],
        ...overrides
    };
}

describe('publicBinderService', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('enforces Account Privacy master switch: blocks PUBLIC binder for visitors when isProfilePublic is false', async () => {
        mockPrisma.user.findUnique.mockResolvedValue(makeOwner({ isProfilePublic: false }));
        mockPrisma.binder.findFirst.mockResolvedValue(makeBinder());

        const res = await getCachedPublicBinderBySlug('ash', 'trade-binder');
        expect(res).toMatchObject({
            status: 'private',
            reason: 'profile_private',
            isOwner: false
        });
    });

    it('blocks PRIVATE binder for visitors even when profile is public', async () => {
        mockPrisma.user.findUnique.mockResolvedValue(makeOwner({ isProfilePublic: true }));
        mockPrisma.binder.findFirst.mockResolvedValue(
            makeBinder({ visibility: BinderVisibility.PRIVATE })
        );

        const res = await getCachedPublicBinderBySlug('ash', 'trade-binder');
        expect(res).toMatchObject({
            status: 'private',
            reason: 'binder_private',
            isOwner: false
        });
    });

    it('allows the owner to preview a PRIVATE binder via getPublicBinderForViewer', async () => {
        mockPrisma.user.findUnique.mockResolvedValue(makeOwner({ isProfilePublic: false }));
        mockPrisma.binder.findFirst.mockResolvedValue(
            makeBinder({ visibility: BinderVisibility.PRIVATE })
        );

        const res = await getPublicBinderForViewer('ash', 'trade-binder', 'user_ash');
        expect(res?.status).toBe('ok');
        if (res?.status === 'ok') {
            expect(res.isOwner).toBe(true);
            expect(res.binder.visibility).toBe(BinderVisibility.PRIVATE);
            expect(res.binder.ogImageKey).toBeNull();
        }
    });

    it('respects binder.hidePrices: hides market values while preserving explicit Asking Price and slot notes', async () => {
        mockPrisma.user.findUnique.mockResolvedValue(makeOwner());
        mockPrisma.binder.findFirst.mockResolvedValue(makeBinder({ hidePrices: true }));

        const res = await getCachedPublicBinderBySlug('ash', 'trade-binder');
        expect(res?.status).toBe('ok');
        if (res?.status === 'ok') {
            expect(res.summary.totalMarketValue).toBeNull();
            expect(res.slots[0].marketPrice).toBeNull();
            expect(res.slots[0].askingPrice).toBe(550);
            expect(res.slots[0].tradeNote).toBe('Firm on TV');
            expect(res.slots[0].note).toBe('Clean swirl!');
            expect(res.slots[1].isChase).toBe(true);
            expect(res.slots[1].note).toBe('Chasing clean copy');
        }
    });

    it('never selects purchasePrice or certNumber in Prisma queries', async () => {
        mockPrisma.user.findUnique.mockResolvedValue(makeOwner());
        mockPrisma.binder.findFirst.mockResolvedValue(makeBinder());

        await getCachedPublicBinderBySlug('ash', 'trade-binder');
        const binderQueryArgs = mockPrisma.binder.findFirst.mock.calls[0]?.[0];
        const ceSelect = binderQueryArgs?.select?.entries?.select?.collectionEntry?.select;
        expect(ceSelect).toBeDefined();
        expect('purchasePrice' in ceSelect).toBe(false);
        expect('certNumber' in ceSelect).toBe(false);
    });
});

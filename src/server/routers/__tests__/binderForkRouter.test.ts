import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
    BinderVisibility,
    CardCondition,
    CardVariant,
    GradingCompany,
    WishlistIntent
} from '@/prisma/generated/enums';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({
    cacheLife: vi.fn(),
    cacheTag: vi.fn(),
    revalidateTag: vi.fn()
}));

const mockTx = {
    binder: {
        findMany: vi.fn(),
        create: vi.fn()
    },
    binderEntry: {
        createMany: vi.fn()
    }
};

const mockPrisma = {
    $transaction: vi.fn(async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)),
    $executeRaw: vi.fn(),
    user: {
        findUnique: vi.fn()
    },
    binder: {
        findFirst: vi.fn()
    },
    wishlistItem: {
        findMany: vi.fn(),
        createMany: vi.fn()
    }
};

vi.mock('@/src/lib/prisma', () => ({ prisma: mockPrisma }));
vi.mock('@/src/lib/auth', () => ({ auth: { api: { getSession: vi.fn() } } }));

const { appRouter } = await import('@/src/server');

function createCaller(userId = 'viewer_1') {
    return appRouter.createCaller({
        prisma: mockPrisma as never,
        user: {
            id: userId,
            email: 'viewer@example.com',
            emailVerified: true,
            name: 'Viewer',
            createdAt: new Date(),
            updatedAt: new Date()
        },
        headers: new Headers()
    });
}

describe('Copy / Fork Public Binder mutations', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockPrisma.$executeRaw.mockResolvedValue(1);
    });

    it('binder.forkPublicBinder rejects private profiles and private binders with NOT_FOUND', async () => {
        mockPrisma.user.findUnique.mockResolvedValue({ id: 'owner_1', isProfilePublic: false });
        const caller = createCaller('viewer_1');
        await expect(
            caller.binder.forkPublicBinder({ username: 'ash', binderSlug: 'trade-binder' })
        ).rejects.toMatchObject({ code: 'NOT_FOUND' });

        mockPrisma.user.findUnique.mockResolvedValue({ id: 'owner_1', isProfilePublic: true });
        mockPrisma.binder.findFirst.mockResolvedValue({
            id: 'b1',
            name: 'Private',
            visibility: BinderVisibility.PRIVATE,
            cols: 3,
            rows: 3,
            color: 'slate',
            coverCardId: null,
            coverCrop: null,
            entries: []
        });
        await expect(
            caller.binder.forkPublicBinder({ username: 'ash', binderSlug: 'private' })
        ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });

    it('binder.forkPublicBinder preserves layout, slot positions, cover, and exact variant/grade specs as private Chase Slots (stripping notes)', async () => {
        mockPrisma.user.findUnique.mockResolvedValue({ id: 'owner_1', isProfilePublic: true });
        mockPrisma.binder.findFirst.mockResolvedValue({
            id: 'b_src',
            name: '151 Master Set',
            visibility: BinderVisibility.PUBLIC,
            cols: 4,
            rows: 3,
            color: 'fire',
            coverCardId: 'sv3pt5-199',
            coverCrop: { x: 50, y: 40, zoom: 1.5 },
            entries: [
                {
                    slotIndex: 0,
                    cardId: null,
                    desiredVariant: null,
                    desiredCondition: null,
                    desiredGradingCompany: null,
                    desiredGrade: null,
                    collectionEntry: {
                        deletedAt: null,
                        cardId: 'sv3pt5-199',
                        variant: CardVariant.Holo,
                        condition: CardCondition.graded,
                        gradingCompany: GradingCompany.PSA,
                        grade: '10'
                    }
                },
                {
                    slotIndex: 4,
                    cardId: 'sv3pt5-198',
                    desiredVariant: CardVariant.Reverse,
                    desiredCondition: CardCondition.nearMint,
                    desiredGradingCompany: null,
                    desiredGrade: null,
                    collectionEntry: null
                }
            ]
        });

        mockTx.binder.findMany.mockResolvedValue([{ slug: '151-master-set' }]);
        mockTx.binder.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
            ...data,
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
            ogImageKey: null,
            ogImageUpdatedAt: null
        }));
        mockTx.binderEntry.createMany.mockResolvedValue({ count: 2 });

        const caller = createCaller('viewer_1');
        const res = await caller.binder.forkPublicBinder({
            username: 'ash',
            binderSlug: '151-master-set'
        });

        expect(res.entryCount).toBe(2);
        expect(res.binder.visibility).toBe(BinderVisibility.PRIVATE);
        expect(res.binder.slug).toBe('151-master-set-2');
        expect(res.binder.cols).toBe(4);
        expect(res.binder.rows).toBe(3);
        expect(res.binder.color).toBe('fire');
        expect(res.binder.coverCardId).toBe('sv3pt5-199');

        const createManyArgs = mockTx.binderEntry.createMany.mock.calls[0]?.[0];
        expect(createManyArgs.data).toHaveLength(2);
        expect(createManyArgs.data[0]).toMatchObject({
            slotIndex: 0,
            collectionEntryId: null,
            cardId: 'sv3pt5-199',
            desiredVariant: CardVariant.Holo,
            desiredCondition: CardCondition.graded,
            desiredGradingCompany: GradingCompany.PSA,
            desiredGrade: '10',
            note: null
        });
        expect(createManyArgs.data[1]).toMatchObject({
            slotIndex: 4,
            collectionEntryId: null,
            cardId: 'sv3pt5-198',
            desiredVariant: CardVariant.Reverse,
            desiredCondition: CardCondition.nearMint,
            desiredGradingCompany: null,
            desiredGrade: null,
            note: null
        });
    });

    it('wishlist.importFromPublicBinder copies exact specs and deduplicates identical specs already wishlisted or repeated in binder', async () => {
        mockPrisma.user.findUnique.mockResolvedValue({ id: 'owner_1', isProfilePublic: true });
        mockPrisma.binder.findFirst.mockResolvedValue({
            id: 'b_src',
            visibility: BinderVisibility.PUBLIC,
            entries: [
                // Already in viewer wishlist -> skip
                {
                    cardId: null,
                    desiredVariant: null,
                    desiredCondition: null,
                    desiredGradingCompany: null,
                    desiredGrade: null,
                    collectionEntry: {
                        deletedAt: null,
                        cardId: 'sv3pt5-199',
                        variant: CardVariant.Holo,
                        condition: CardCondition.nearMint,
                        gradingCompany: null,
                        grade: null
                    }
                },
                // Same cardId but PSA 10 -> distinct spec, import!
                {
                    cardId: null,
                    desiredVariant: null,
                    desiredCondition: null,
                    desiredGradingCompany: null,
                    desiredGrade: null,
                    collectionEntry: {
                        deletedAt: null,
                        cardId: 'sv3pt5-199',
                        variant: CardVariant.Holo,
                        condition: CardCondition.graded,
                        gradingCompany: GradingCompany.PSA,
                        grade: '10'
                    }
                },
                // Duplicate of the PSA 10 slot inside same binder -> skip!
                {
                    cardId: 'sv3pt5-199',
                    desiredVariant: CardVariant.Holo,
                    desiredCondition: CardCondition.graded,
                    desiredGradingCompany: GradingCompany.PSA,
                    desiredGrade: '10',
                    collectionEntry: null
                }
            ]
        });

        mockPrisma.wishlistItem.findMany.mockResolvedValue([
            {
                cardId: 'sv3pt5-199',
                desiredVariant: CardVariant.Holo,
                desiredCondition: CardCondition.nearMint,
                desiredGradingCompany: null,
                desiredGrade: null
            }
        ]);
        mockPrisma.wishlistItem.createMany.mockResolvedValue({ count: 1 });

        const caller = createCaller('viewer_1');
        const res = await caller.wishlist.importFromPublicBinder({
            username: 'ash',
            binderSlug: '151-master-set'
        });

        expect(res).toEqual({ addedCount: 1, skippedCount: 2 });
        const created = mockPrisma.wishlistItem.createMany.mock.calls[0]?.[0]?.data;
        expect(created).toHaveLength(1);
        expect(created[0]).toMatchObject({
            cardId: 'sv3pt5-199',
            desiredVariant: CardVariant.Holo,
            desiredCondition: CardCondition.graded,
            desiredGradingCompany: GradingCompany.PSA,
            desiredGrade: '10',
            intent: WishlistIntent.NONE,
            note: null
        });
    });
});

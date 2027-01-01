import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
    BinderVisibility,
    CardCondition,
    CardVariant,
    GradingCompany,
    TradeStatus,
    WishlistIntent
} from '@/prisma/generated/enums';
import { RESIZE_TEMP_SLOT_OFFSET } from '@/src/shared-types/binder';

vi.mock('server-only', () => ({}));

const mockTx = {
    collectionEntry: {
        update: vi.fn()
    },
    binder: {
        update: vi.fn()
    },
    binderEntry: {
        findMany: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
        create: vi.fn()
    },
    showcaseCard: {
        deleteMany: vi.fn()
    },
    user: {
        updateMany: vi.fn()
    }
};

const mockPrisma = {
    $transaction: vi.fn(async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)),
    $executeRaw: vi.fn(),
    card: {
        findUnique: vi.fn()
    },
    collectionEntry: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn()
    },
    binder: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn()
    },
    binderEntry: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        update: vi.fn()
    },
    wishlistItem: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn()
    }
};

vi.mock('@/src/lib/prisma', () => ({
    prisma: mockPrisma
}));

vi.mock('@/src/lib/auth', () => ({
    auth: {
        api: {
            getSession: vi.fn()
        }
    }
}));

const authedUser = {
    id: 'user_1',
    email: 'collector@example.com',
    emailVerified: true,
    name: 'Collector',
    createdAt: new Date(),
    updatedAt: new Date()
};

describe('binderRouter, wishlistRouter & collectionRouter integrity', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('rejects unauthenticated callers on binder and wishlist routers', async () => {
        const { appRouter } = await import('@/src/server');
        const anon = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: null,
            headers: new Headers()
        });

        await expect(anon.binder.getBinders()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
        await expect(anon.wishlist.getWishlist()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    });

    it('cascades soft-delete tombstones from CollectionEntry to referencing BinderEntry rows in one transaction', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: authedUser,
            headers: new Headers()
        });

        const deleteTs = Date.UTC(2026, 11, 27, 15, 0, 0);
        mockPrisma.collectionEntry.findFirst.mockResolvedValue({
            id: 'entry_1',
            userId: 'user_1',
            updatedAt: new Date(deleteTs - 5000)
        });

        const res = await caller.collection.removeFromCollection({
            entryId: 'entry_1',
            clientTimestamp: deleteTs
        });

        expect(res).toEqual({ success: true });
        expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
        expect(mockTx.collectionEntry.update).toHaveBeenCalledWith({
            where: { id: 'entry_1' },
            data: { deletedAt: new Date(deleteTs) }
        });
        expect(mockTx.binderEntry.updateMany).toHaveBeenCalledWith({
            where: { collectionEntryId: 'entry_1', deletedAt: null },
            data: { deletedAt: new Date(deleteTs) }
        });
        expect(mockPrisma.$executeRaw).toHaveBeenCalledTimes(1);
    });

    it('performs safe 2-pass positive-offset remap inside $transaction during resizeBinder (3x3 -> 4x3)', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: authedUser,
            headers: new Headers()
        });

        const now = Date.UTC(2026, 11, 27, 16, 0, 0);
        mockPrisma.binder.findFirst.mockResolvedValue({
            id: 'binder_1',
            userId: 'user_1',
            cols: 3,
            rows: 3,
            updatedAt: new Date(now - 10_000)
        });
        mockTx.binderEntry.findMany
            .mockResolvedValueOnce([
                { id: 'slot_0', slotIndex: 0 }, // stays 0
                { id: 'slot_3', slotIndex: 3 }, // (0,1,0) -> 4
                { id: 'slot_9', slotIndex: 9 } // (1,0,0) -> 12
            ])
            .mockResolvedValueOnce([
                { id: 'slot_0', slotIndex: 0 },
                { id: 'slot_3', slotIndex: 4 },
                { id: 'slot_9', slotIndex: 12 }
            ]);
        mockTx.binder.update.mockResolvedValue({
            id: 'binder_1',
            userId: 'user_1',
            name: 'Grails',
            slug: 'grails',
            description: null,
            visibility: BinderVisibility.PRIVATE,
            cols: 4,
            rows: 3,
            hidePrices: false,
            color: null,
            coverCardId: null,
            coverCrop: null,
            createdAt: new Date(now - 20_000),
            updatedAt: new Date(now),
            deletedAt: null
        });

        const res = await caller.binder.resizeBinder({
            binderId: 'binder_1',
            cols: 4,
            rows: 3,
            mode: 'keep_pages',
            clientTimestamp: now
        });

        expect(res.success).toBe(true);
        expect(res.movedCount).toBe(2);

        // Pass 1 shifts to positive temp band (+1_000_000), Pass 2 writes final coordinates
        expect(mockTx.binderEntry.update.mock.calls).toEqual([
            [
                {
                    where: { id: 'slot_3' },
                    data: { slotIndex: 3 + RESIZE_TEMP_SLOT_OFFSET, updatedAt: new Date(now) }
                }
            ],
            [
                {
                    where: { id: 'slot_9' },
                    data: { slotIndex: 9 + RESIZE_TEMP_SLOT_OFFSET, updatedAt: new Date(now) }
                }
            ],
            [{ where: { id: 'slot_3' }, data: { slotIndex: 4, updatedAt: new Date(now) } }],
            [{ where: { id: 'slot_9' }, data: { slotIndex: 12, updatedAt: new Date(now) } }]
        ]);
        expect(mockTx.binder.update).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: 'binder_1' },
                data: { cols: 4, rows: 3, updatedAt: new Date(now) }
            })
        );
    });

    it('resolves LWW slotIndex collisions losslessly: newer incoming write wins slot and displaces older occupant', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: authedUser,
            headers: new Headers()
        });

        const existingTs = Date.UTC(2026, 11, 27, 16, 0, 0);
        const incomingTs = existingTs + 5000; // newer write

        mockPrisma.binder.findFirst.mockResolvedValue({ id: 'binder_1' });
        mockPrisma.collectionEntry.findFirst.mockResolvedValue({ id: 'copy_new' });
        mockTx.binderEntry.findMany.mockResolvedValue([
            {
                id: 'existing_0',
                slotIndex: 0,
                collectionEntryId: 'copy_0',
                updatedAt: new Date(existingTs)
            },
            {
                id: 'existing_1',
                slotIndex: 1,
                collectionEntryId: 'copy_1',
                updatedAt: new Date(existingTs)
            }
        ]);
        mockTx.binderEntry.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
            ...data,
            createdAt: new Date(incomingTs),
            updatedAt: new Date(incomingTs),
            deletedAt: null
        }));

        const res = await caller.binder.addEntry({
            id: 'new_slot_entry',
            binderId: 'binder_1',
            slotIndex: 1,
            collectionEntryId: 'copy_new',
            clientTimestamp: incomingTs
        });

        expect(res.needsPull).toBe(true);
        // Older occupant at slot 1 displaced to next open slot (2) first
        expect(mockTx.binderEntry.update).toHaveBeenCalledWith({
            where: { id: 'existing_1' },
            data: { slotIndex: 2, updatedAt: new Date(incomingTs) }
        });
        // Newer incoming entry wins slot 1
        expect(mockTx.binderEntry.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    id: 'new_slot_entry',
                    slotIndex: 1,
                    collectionEntryId: 'copy_new'
                })
            })
        );
    });

    it('resolves LWW slotIndex collisions when existing occupant is newer: occupant keeps slot and incoming shifts to next open slot', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: authedUser,
            headers: new Headers()
        });

        const existingTs = Date.UTC(2026, 11, 27, 16, 0, 10);
        const staleIncomingTs = existingTs - 5000;

        mockPrisma.binder.findFirst.mockResolvedValue({ id: 'binder_1' });
        mockPrisma.card.findUnique.mockResolvedValue({ id: 'base1-4' });
        mockTx.binderEntry.findMany.mockResolvedValue([
            {
                id: 'existing_0',
                slotIndex: 0,
                collectionEntryId: 'copy_0',
                updatedAt: new Date(existingTs)
            }
        ]);
        mockTx.binderEntry.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
            ...data,
            createdAt: new Date(staleIncomingTs),
            updatedAt: new Date(staleIncomingTs),
            deletedAt: null
        }));

        const res = await caller.binder.addEntry({
            id: 'chase_entry',
            binderId: 'binder_1',
            slotIndex: 0,
            cardId: 'base1-4',
            desiredVariant: CardVariant.Holo,
            clientTimestamp: staleIncomingTs
        });

        expect(res.needsPull).toBe(true);
        expect(mockTx.binderEntry.update).not.toHaveBeenCalled();
        expect(mockTx.binderEntry.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    id: 'chase_entry',
                    slotIndex: 1,
                    cardId: 'base1-4'
                })
            })
        );
    });

    it('rejects adding the exact same physical CollectionEntry twice in the same binder', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: authedUser,
            headers: new Headers()
        });

        mockPrisma.binder.findFirst.mockResolvedValue({ id: 'binder_1' });
        mockPrisma.collectionEntry.findFirst.mockResolvedValue({ id: 'copy_1' });
        mockTx.binderEntry.findMany.mockResolvedValue([
            {
                id: 'existing_0',
                slotIndex: 0,
                collectionEntryId: 'copy_1',
                updatedAt: new Date()
            }
        ]);

        await expect(
            caller.binder.addEntry({
                id: 'dup_entry',
                binderId: 'binder_1',
                slotIndex: 2,
                collectionEntryId: 'copy_1',
                clientTimestamp: Date.now()
            })
        ).rejects.toMatchObject({ code: 'CONFLICT' });
    });

    it('allows adding multiple wishlist entries for the same cardId with distinct variants/grades', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: authedUser,
            headers: new Headers()
        });

        mockPrisma.card.findUnique.mockResolvedValue({ id: 'base1-4' });
        mockPrisma.wishlistItem.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
            ...data,
            lastNotifiedAt: null,
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null
        }));

        const rawItem = await caller.wishlist.addItem({
            id: 'wish_raw',
            cardId: 'base1-4',
            desiredVariant: CardVariant.Holo,
            desiredCondition: CardCondition.nearMint,
            intent: WishlistIntent.WANT_TO_TRADE
        });

        const gradedItem = await caller.wishlist.addItem({
            id: 'wish_psa10',
            cardId: 'base1-4',
            desiredVariant: CardVariant.FirstEdition,
            desiredCondition: CardCondition.graded,
            desiredGradingCompany: GradingCompany.PSA,
            desiredGrade: '10',
            intent: WishlistIntent.WANT_TO_BUY,
            targetPrice: 5000,
            notifyEmail: true
        });

        expect(rawItem.cardId).toBe('base1-4');
        expect(gradedItem.desiredGradingCompany).toBe(GradingCompany.PSA);
        expect(gradedItem.desiredGrade).toBe('10');
        expect(gradedItem.targetPrice).toBe(5000);
        expect(mockPrisma.wishlistItem.create).toHaveBeenCalledTimes(2);
    });

    it('handles idempotent outbox retries for createBinder, addEntry, and wishlist.addItem without duplicate errors', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: authedUser,
            headers: new Headers()
        });

        const existingBinder = {
            id: 'binder_retry',
            userId: 'user_1',
            name: 'Trade Binder',
            slug: 'trade-binder',
            description: null,
            visibility: BinderVisibility.PRIVATE,
            cols: 3,
            rows: 3,
            hidePrices: false,
            color: null,
            coverCardId: null,
            coverCrop: null,
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null
        };
        mockPrisma.binder.findFirst.mockResolvedValueOnce(existingBinder);

        const retryBinder = await caller.binder.createBinder({
            id: 'binder_retry',
            name: 'Trade Binder'
        });
        expect(retryBinder.id).toBe('binder_retry');
        expect(mockPrisma.binder.create).not.toHaveBeenCalled();

        const existingSlot = {
            id: 'slot_retry',
            binderId: 'binder_retry',
            slotIndex: 0,
            collectionEntryId: 'copy_1',
            cardId: null,
            desiredVariant: null,
            desiredCondition: null,
            desiredGradingCompany: null,
            desiredGrade: null,
            note: null,
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null
        };
        mockPrisma.binderEntry.findFirst.mockResolvedValueOnce(existingSlot);

        const retrySlot = await caller.binder.addEntry({
            id: 'slot_retry',
            binderId: 'binder_retry',
            slotIndex: 0,
            collectionEntryId: 'copy_1',
            clientTimestamp: Date.now()
        });
        expect(retrySlot).toEqual({ entry: existingSlot, needsPull: false });
        expect(mockTx.binderEntry.create).not.toHaveBeenCalled();

        const existingWish = {
            id: 'wish_retry',
            userId: 'user_1',
            cardId: 'base1-4',
            desiredVariant: null,
            desiredCondition: null,
            desiredGradingCompany: null,
            desiredGrade: null,
            intent: WishlistIntent.NONE,
            note: null,
            targetPrice: null,
            notifyEmail: false,
            lastNotifiedAt: null,
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null
        };
        mockPrisma.wishlistItem.findFirst.mockResolvedValueOnce(existingWish);

        const retryWish = await caller.wishlist.addItem({
            id: 'wish_retry',
            cardId: 'base1-4'
        });
        expect(retryWish.id).toBe('wish_retry');
        expect(mockPrisma.wishlistItem.create).not.toHaveBeenCalled();
    });

    it('rejects setting askingPrice when tradeStatus is NONE on CollectionEntry', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: authedUser,
            headers: new Headers()
        });

        mockPrisma.card.findUnique.mockResolvedValue({
            id: 'base1-4',
            hasNormal: true,
            hasHolo: true,
            hasReverse: false,
            hasFirstEdition: false
        });
        // No existing row with this id (idempotent-retry guard must pass
        // through to validation).
        mockPrisma.collectionEntry.findFirst.mockResolvedValueOnce(null);

        await expect(
            caller.collection.addToCollection({
                id: 'col_1',
                cardId: 'base1-4',
                purchasePrice: 100,
                variant: CardVariant.Holo,
                tradeStatus: TradeStatus.NONE,
                askingPrice: 150
            })
        ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    });

    it('fulfills a chase slot with direct scalar fields (collectionEntryId + cardId: null) in one atomic UPDATE', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: authedUser,
            headers: new Headers()
        });

        const now = Date.UTC(2026, 11, 27, 21, 0, 0);
        mockPrisma.binderEntry.findFirst
            .mockResolvedValueOnce({
                id: 'chase_1',
                binderId: 'binder_1',
                slotIndex: 5,
                collectionEntryId: null,
                cardId: 'sv3-223',
                desiredVariant: CardVariant.Holo,
                desiredCondition: CardCondition.nearMint,
                desiredGradingCompany: null,
                desiredGrade: null,
                note: 'Grail',
                updatedAt: new Date(now - 5000)
            })
            .mockResolvedValueOnce(null); // no duplicate in binder
        mockPrisma.collectionEntry.findFirst.mockResolvedValueOnce({ id: 'copy_owned_1' });
        mockPrisma.binderEntry.update.mockResolvedValueOnce({
            id: 'chase_1',
            binderId: 'binder_1',
            slotIndex: 5,
            collectionEntryId: 'copy_owned_1',
            cardId: null,
            desiredVariant: null,
            desiredCondition: null,
            desiredGradingCompany: null,
            desiredGrade: null,
            note: 'Grail'
        });

        const res = await caller.binder.updateEntry({
            entryId: 'chase_1',
            fulfillWithCollectionEntryId: 'copy_owned_1',
            clientTimestamp: now
        });

        expect(res.success).toBe(true);
        expect(mockPrisma.binderEntry.update).toHaveBeenCalledWith({
            where: { id: 'chase_1' },
            data: {
                collectionEntryId: 'copy_owned_1',
                cardId: null,
                desiredVariant: null,
                desiredCondition: null,
                desiredGradingCompany: null,
                desiredGrade: null,
                updatedAt: new Date(now)
            }
        });
    });

    it('replaces an occupied pocket in-place when addEntry receives replaceOccupant: true', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: authedUser,
            headers: new Headers()
        });

        const now = Date.UTC(2026, 11, 27, 21, 5, 0);
        mockPrisma.binderEntry.findFirst.mockResolvedValueOnce(null);
        mockPrisma.binder.findFirst.mockResolvedValueOnce({ id: 'binder_1' });
        mockPrisma.collectionEntry.findFirst.mockResolvedValueOnce({ id: 'copy_new' });
        mockTx.binderEntry.findMany.mockResolvedValueOnce([
            {
                id: 'entry_old',
                slotIndex: 3,
                collectionEntryId: 'copy_old',
                updatedAt: new Date(now - 5000)
            }
        ]);
        mockTx.binderEntry.create.mockResolvedValueOnce({
            id: 'entry_new',
            binderId: 'binder_1',
            slotIndex: 3,
            collectionEntryId: 'copy_new',
            cardId: null
        });

        const res = await caller.binder.addEntry({
            id: 'entry_new',
            binderId: 'binder_1',
            slotIndex: 3,
            collectionEntryId: 'copy_new',
            replaceOccupant: true,
            clientTimestamp: now
        });

        expect(res.needsPull).toBe(false);
        expect(mockTx.binderEntry.update).toHaveBeenCalledWith({
            where: { id: 'entry_old' },
            data: { deletedAt: new Date(now), updatedAt: new Date(now) }
        });
        expect(mockTx.binderEntry.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    id: 'entry_new',
                    slotIndex: 3,
                    collectionEntryId: 'copy_new'
                })
            })
        );
    });

    it('always executes 3-step swap in moveEntry when swap is true, even if occupant updatedAt is slightly ahead of clientTimestamp', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: authedUser,
            headers: new Headers()
        });

        const clientTs = Date.UTC(2026, 11, 27, 21, 10, 0);
        mockPrisma.binderEntry.findFirst.mockResolvedValueOnce({
            id: 'entry_a',
            binderId: 'binder_1',
            slotIndex: 0,
            updatedAt: new Date(clientTs - 5000)
        });
        mockTx.binderEntry.findMany.mockResolvedValueOnce([
            { id: 'entry_a', slotIndex: 0, updatedAt: new Date(clientTs - 5000) },
            { id: 'entry_b', slotIndex: 2, updatedAt: new Date(clientTs + 2000) } // ahead due to clock skew
        ]);

        const res = await caller.binder.moveEntry({
            entryId: 'entry_a',
            targetSlotIndex: 2,
            swap: true,
            clientTimestamp: clientTs
        });

        expect(res).toEqual({ success: true, ignored: false, needsPull: false });
        expect(mockTx.binderEntry.update).toHaveBeenNthCalledWith(1, {
            where: { id: 'entry_a' },
            data: { slotIndex: RESIZE_TEMP_SLOT_OFFSET, updatedAt: new Date(clientTs) }
        });
        expect(mockTx.binderEntry.update).toHaveBeenNthCalledWith(2, {
            where: { id: 'entry_b' },
            data: { slotIndex: 0, updatedAt: new Date(clientTs) }
        });
        expect(mockTx.binderEntry.update).toHaveBeenNthCalledWith(3, {
            where: { id: 'entry_a' },
            data: { slotIndex: 2, updatedAt: new Date(clientTs) }
        });
    });

    it('persists coverCrop.rotate (-180..180) on createBinder', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: authedUser,
            headers: new Headers()
        });

        mockPrisma.binder.findFirst.mockResolvedValueOnce(null);
        mockPrisma.card.findUnique.mockResolvedValueOnce({ id: 'sv8pt5-161' });
        mockPrisma.binder.findMany.mockResolvedValueOnce([]);
        mockPrisma.binder.create.mockResolvedValueOnce({
            id: 'binder_rot',
            userId: 'user_1',
            name: 'Rotated',
            slug: 'rotated',
            description: null,
            visibility: BinderVisibility.PRIVATE,
            cols: 4,
            rows: 3,
            hidePrices: false,
            color: 'fire',
            coverCardId: 'sv8pt5-161',
            coverCrop: { x: 40, y: 60, zoom: 1.5, rotate: -90 },
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null
        });

        const created = await caller.binder.createBinder({
            id: 'binder_rot',
            name: 'Rotated',
            cols: 4,
            rows: 3,
            coverCardId: 'sv8pt5-161',
            coverCrop: { x: 40, y: 60, zoom: 1.5, rotate: -90 }
        });

        expect(created.coverCrop).toEqual({ x: 40, y: 60, zoom: 1.5, rotate: -90 });
    });

    it('unpins ShowcaseCard when soft-deleting a CollectionEntry and clears showcaseBinderId when deleting a Binder', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: authedUser,
            headers: new Headers()
        });

        const deleteTs = Date.now();
        mockPrisma.collectionEntry.findFirst.mockResolvedValueOnce({
            id: 'entry_spot',
            userId: 'user_1',
            updatedAt: new Date(deleteTs - 1000)
        });

        await caller.collection.removeFromCollection({
            entryId: 'entry_spot',
            clientTimestamp: deleteTs
        });

        expect(mockTx.showcaseCard.deleteMany).toHaveBeenCalledWith({
            where: { collectionEntryId: 'entry_spot' }
        });

        mockPrisma.binder.findFirst.mockResolvedValueOnce({
            id: 'binder_feat',
            userId: 'user_1',
            updatedAt: new Date(deleteTs - 1000)
        });

        await caller.binder.deleteBinder({
            binderId: 'binder_feat',
            clientTimestamp: deleteTs
        });

        expect(mockTx.user.updateMany).toHaveBeenCalledWith({
            where: { id: 'user_1', showcaseBinderId: 'binder_feat' },
            data: { showcaseBinderId: null }
        });
    });

    it('stamps wishlist create with the outbox capture time (LWW ordering fix)', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: authedUser,
            headers: new Headers()
        });

        mockPrisma.wishlistItem.findFirst.mockResolvedValueOnce(null);
        mockPrisma.card.findUnique.mockResolvedValueOnce({ id: 'base1-4' });
        mockPrisma.wishlistItem.create.mockResolvedValueOnce({
            id: 'wish_t0',
            userId: 'user_1',
            cardId: 'base1-4',
            createdAt: new Date(1000),
            updatedAt: new Date(1000),
            deletedAt: null
        });

        const captureTs = 1000;
        await caller.wishlist.addItem({
            id: 'wish_t0',
            cardId: 'base1-4',
            clientTimestamp: captureTs
        });

        expect(mockPrisma.wishlistItem.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ updatedAt: new Date(captureTs) })
            })
        );
    });

    it('stamps wishlist delete with its capture time so a queued delete after a queued create wins LWW', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: authedUser,
            headers: new Headers()
        });

        // Row created by the outbox ADD replay, stamped with the ADD's capture
        // time (1000) instead of server-now.
        mockPrisma.wishlistItem.findFirst.mockResolvedValueOnce({
            id: 'wish_t0',
            userId: 'user_1',
            cardId: 'base1-4',
            createdAt: new Date(1000),
            updatedAt: new Date(1000),
            deletedAt: null
        });

        const result = await caller.wishlist.removeItem({
            itemId: 'wish_t0',
            clientTimestamp: 2000
        });

        expect(result.ignored).toBe(false);
        expect(mockPrisma.wishlistItem.update).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    deletedAt: new Date(2000),
                    updatedAt: new Date(2000)
                })
            })
        );
    });

    it('keys wishlist delta sync on syncedAt, not updatedAt', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: authedUser,
            headers: new Headers()
        });

        mockPrisma.wishlistItem.findMany.mockResolvedValueOnce([]);

        await caller.wishlist.pullChanges({ lastSynced: 5000 });

        expect(mockPrisma.wishlistItem.findMany).toHaveBeenCalledWith({
            where: {
                userId: 'user_1',
                syncedAt: { gt: new Date(5000) }
            }
        });
    });

    it('stamps binder-entry writes with their capture time and keys delta sync on syncedAt (G25)', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: authedUser,
            headers: new Headers()
        });

        // updateEntry stamps updatedAt with the capture time.
        mockPrisma.binderEntry.findFirst.mockResolvedValueOnce({
            id: 'be_1',
            binderId: 'b_1',
            userId: 'user_1',
            slotIndex: 0,
            collectionEntryId: 'copy_1',
            cardId: null,
            note: null,
            desiredVariant: null,
            desiredCondition: null,
            desiredGradingCompany: null,
            desiredGrade: null,
            createdAt: new Date(1000),
            updatedAt: new Date(1000),
            syncedAt: new Date(1000),
            deletedAt: null
        });
        mockPrisma.binderEntry.update.mockResolvedValueOnce({ id: 'be_1' });

        await caller.binder.updateEntry({
            entryId: 'be_1',
            note: 'edited',
            clientTimestamp: 2000
        });

        expect(mockPrisma.binderEntry.update).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ updatedAt: new Date(2000) })
            })
        );

        // A queued delete that follows a queued create wins LWW once the create
        // stamps its capture time (row updatedAt == create capture).
        mockPrisma.binderEntry.findFirst.mockResolvedValueOnce({
            id: 'be_1',
            binderId: 'b_1',
            userId: 'user_1',
            createdAt: new Date(1000),
            updatedAt: new Date(1000),
            syncedAt: new Date(1000),
            deletedAt: null
        });
        const removeResult = await caller.binder.removeEntry({
            entryId: 'be_1',
            clientTimestamp: 3000
        });
        expect(removeResult.ignored).toBe(false);
        expect(mockPrisma.binderEntry.update).toHaveBeenLastCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    deletedAt: new Date(3000),
                    updatedAt: new Date(3000)
                })
            })
        );

        // Delta sync keys on syncedAt, not updatedAt.
        mockPrisma.binder.findMany.mockResolvedValueOnce([]);
        mockPrisma.binderEntry.findMany.mockResolvedValueOnce([]);
        await caller.binder.pullChanges({ lastSynced: 5000 });
        expect(mockPrisma.binder.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({ syncedAt: { gt: new Date(5000) } })
            })
        );
        expect(mockPrisma.binderEntry.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({ syncedAt: { gt: new Date(5000) } })
            })
        );
    });
});

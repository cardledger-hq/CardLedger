import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ProfileSectionVisibility } from '@/prisma/generated/enums';
import { USERNAME_CHANGE_COOLDOWN_MS } from '@/src/shared-types/profile';

vi.mock('server-only', () => ({}));

const mockTx = {
    $queryRaw: vi.fn(),
    showcaseCard: {
        findMany: vi.fn(),
        deleteMany: vi.fn(),
        create: vi.fn()
    },
    collectionEntry: {
        findMany: vi.fn()
    },
    user: {
        findUnique: vi.fn(),
        update: vi.fn()
    }
};

const mockPrisma = {
    $transaction: vi.fn(async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)),
    $executeRaw: vi.fn(),
    user: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
        delete: vi.fn()
    },
    card: {
        findUnique: vi.fn()
    },
    binder: {
        findFirst: vi.fn()
    },
    collectionEntry: {
        findMany: vi.fn()
    },
    showcaseCard: {
        findMany: vi.fn(),
        findFirst: vi.fn()
    }
};

vi.mock('@/src/lib/prisma', () => ({ prisma: mockPrisma }));
vi.mock('@/src/lib/auth', () => ({ auth: { api: { getSession: vi.fn() } } }));

const mockRevalidate = vi.fn();
const mockGetPublicProfileForViewer = vi.fn();
vi.mock('@/src/services/profileService', () => ({
    revalidateUserProfileCache: (...args: unknown[]) => mockRevalidate(...args),
    getPublicProfileForViewer: (...args: unknown[]) => mockGetPublicProfileForViewer(...args)
}));

const mockPurgeUserOgImages = vi.fn(async () => {});
const mockDeleteOgObjectsFromR2 = vi.fn(async () => {});
vi.mock('@/src/services/ogImageService', () => ({
    purgeUserOgImages: mockPurgeUserOgImages,
    deleteOgObjectsFromR2: mockDeleteOgObjectsFromR2
}));

const authedUser = {
    id: 'user_1',
    email: 'misty@example.com',
    emailVerified: true,
    name: 'Misty',
    createdAt: new Date(),
    updatedAt: new Date()
};

function makeDbProfile(overrides: Record<string, unknown> = {}) {
    return {
        id: 'user_1',
        name: 'Misty',
        image: null,
        username: 'misty',
        displayUsername: 'Misty',
        usernameUpdatedAt: null,
        bio: null,
        socialHandles: null,
        isProfilePublic: true,
        wishlistVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
        tradeListVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
        portfolioVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
        showPortfolioCostBasis: false,
        avatarCardId: null,
        avatarCrop: null,
        showcaseBinderId: null,
        updatedAt: new Date('2026-06-01T00:00:00Z'),
        createdAt: new Date('2026-01-01T00:00:00Z'),
        ...overrides
    };
}

describe('profileRouter', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('blocks reserved usernames and enforces 30-day cooldown on username changes', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: authedUser,
            headers: new Headers()
        });

        await expect(caller.profile.claimOrUpdateUsername({ username: 'admin' })).rejects.toThrow(
            /reserved/i
        );

        // Cooldown active (changed 2 days ago)
        mockPrisma.user.findUnique.mockResolvedValueOnce({
            id: 'user_1',
            username: 'misty',
            displayUsername: 'Misty',
            usernameUpdatedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
        });

        await expect(
            caller.profile.claimOrUpdateUsername({ username: 'brock' })
        ).rejects.toThrow(/change your username again in/i);

        // Cooldown elapsed (> 30 days) -> succeeds and revalidates both old and new usernames
        mockPrisma.user.findUnique.mockResolvedValueOnce({
            id: 'user_1',
            username: 'misty',
            displayUsername: 'Misty',
            usernameUpdatedAt: new Date(Date.now() - USERNAME_CHANGE_COOLDOWN_MS - 1000)
        });
        mockPrisma.user.findFirst.mockResolvedValueOnce(null);
        mockPrisma.user.update.mockResolvedValueOnce(
            makeDbProfile({ username: 'brock', displayUsername: 'Brock' })
        );

        const res = await caller.profile.claimOrUpdateUsername({ username: 'Brock' });
        expect(res.success).toBe(true);
        expect(res.profile.username).toBe('brock');
        expect(mockPrisma.user.findFirst).toHaveBeenCalledWith({
            where: { username: 'brock', id: { not: 'user_1' } },
            select: { id: true }
        });
        expect(mockRevalidate).toHaveBeenCalledWith('user_1', ['misty', 'brock']);
    });

    it('ignores stale updateProfileDisplay writes under LWW', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: authedUser,
            headers: new Headers()
        });

        const serverTime = new Date('2026-06-10T12:00:00Z');
        mockPrisma.user.findUnique.mockResolvedValueOnce(makeDbProfile({ updatedAt: serverTime }));

        const res = await caller.profile.updateProfileDisplay({
            bio: 'Old offline bio',
            clientTimestamp: serverTime.getTime() - 5000
        });

        expect(res.ignored).toBe(true);
        expect(mockPrisma.user.update).not.toHaveBeenCalled();
    });

    it('updates privacy settings immediately and invalidates profile cache', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: authedUser,
            headers: new Headers()
        });

        mockPrisma.user.update.mockResolvedValueOnce(
            makeDbProfile({ isProfilePublic: false, showPortfolioCostBasis: true })
        );

        const res = await caller.profile.updatePrivacySettings({
            isProfilePublic: false,
            showPortfolioCostBasis: true
        });

        expect(res.success).toBe(true);
        expect(res.profile.isProfilePublic).toBe(false);
        expect(res.profile.showPortfolioCostBasis).toBe(true);
        expect(mockRevalidate).toHaveBeenCalledWith('user_1', ['misty']);
    });

    it('replaces showcase slots atomically and rejects duplicate collection entries', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: authedUser,
            headers: new Headers()
        });

        await expect(
            caller.profile.setShowcaseSlots({
                slots: [
                    { slotIndex: 0, collectionEntryId: 'ce_1' },
                    { slotIndex: 1, collectionEntryId: 'ce_1' }
                ],
                clientTimestamp: Date.now()
            })
        ).rejects.toThrow(/only appear once/i);

        const ts = Date.now();
        mockTx.showcaseCard.findMany.mockResolvedValueOnce([]);
        mockTx.collectionEntry.findMany.mockResolvedValueOnce([{ id: 'ce_1' }]);
        mockTx.user.findUnique.mockResolvedValueOnce({
            username: 'misty',
            updatedAt: new Date(ts - 5000)
        });
        mockTx.showcaseCard.create.mockResolvedValueOnce({
            id: 'sc_1',
            slotIndex: 0,
            collectionEntryId: 'ce_1',
            updatedAt: new Date(ts)
        });

        const res = await caller.profile.setShowcaseSlots({
            slots: [{ slotIndex: 0, collectionEntryId: 'ce_1' }],
            clientTimestamp: ts
        });

        expect(res.ignored).toBe(false);
        expect(res.lastModified).toBeGreaterThanOrEqual(ts);
        expect(mockTx.showcaseCard.deleteMany).toHaveBeenCalledWith({
            where: { userId: 'user_1' }
        });
        expect(mockTx.user.update).toHaveBeenCalledWith({
            where: { id: 'user_1' },
            data: { updatedAt: expect.any(Date) }
        });
        expect(mockRevalidate).toHaveBeenCalledWith('user_1', ['misty']);

        // Clearing all slots (0 rows) still bumps user.updatedAt so multi-device pullChanges sees the clear
        mockTx.user.update.mockClear();
        mockTx.showcaseCard.findMany.mockResolvedValueOnce([
            {
                id: 'sc_1',
                slotIndex: 0,
                collectionEntryId: 'ce_1',
                updatedAt: new Date(ts)
            }
        ]);
        mockTx.user.findUnique.mockResolvedValueOnce({
            username: 'misty',
            updatedAt: new Date(ts)
        });
        const clearRes = await caller.profile.setShowcaseSlots({
            slots: [],
            clientTimestamp: ts + 1000
        });
        expect(clearRes.ignored).toBe(false);
        expect(clearRes.showcaseCards).toEqual([]);
        expect(clearRes.lastModified).toBeGreaterThan(ts);
        expect(mockTx.user.update).toHaveBeenCalledTimes(1);
    });

    it('delegates getPublicProfile to getPublicProfileForViewer', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: null,
            headers: new Headers()
        });

        mockGetPublicProfileForViewer.mockResolvedValueOnce({ status: 'private', username: 'misty' });
        const res = await caller.profile.getPublicProfile({ username: 'misty' });
        expect(res).toEqual({ status: 'private', username: 'misty' });
        expect(mockGetPublicProfileForViewer).toHaveBeenCalledWith('misty', null);
    });

    it('deletes account only with exact DELETE <username|email> confirmation and invalidates cached profile', async () => {
        const { appRouter } = await import('@/src/server');
        const caller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: authedUser,
            headers: new Headers()
        });

        mockPrisma.user.findUnique.mockResolvedValueOnce({
            id: 'user_1',
            username: 'misty',
            email: 'misty@example.com'
        });
        await expect(caller.profile.deleteAccount({ confirmation: 'DELETE' })).rejects.toThrow(
            /DELETE misty/i
        );
        expect(mockPrisma.user.delete).not.toHaveBeenCalled();

        mockPrisma.user.findUnique.mockResolvedValueOnce({
            id: 'user_1',
            username: 'misty',
            email: 'misty@example.com'
        });
        await expect(
            caller.profile.deleteAccount({ confirmation: 'DELETE brock' })
        ).rejects.toThrow(/DELETE misty/i);
        expect(mockPrisma.user.delete).not.toHaveBeenCalled();

        mockPrisma.user.findUnique.mockResolvedValueOnce({
            id: 'user_1',
            username: 'misty',
            email: 'misty@example.com'
        });
        mockPrisma.user.delete.mockResolvedValueOnce({ id: 'user_1' });

        const res = await caller.profile.deleteAccount({ confirmation: 'DELETE misty' });
        expect(res).toEqual({ success: true });
        expect(mockPrisma.user.delete).toHaveBeenCalledWith({ where: { id: 'user_1' } });
        expect(mockRevalidate).toHaveBeenCalledWith('user_1', ['misty']);

        // OAuth user without username uses email
        mockPrisma.user.findUnique.mockResolvedValueOnce({
            id: 'user_1',
            username: null,
            email: 'misty@example.com'
        });
        mockPrisma.user.delete.mockResolvedValueOnce({ id: 'user_1' });

        const oauthRes = await caller.profile.deleteAccount({
            confirmation: 'DELETE misty@example.com'
        });
        expect(oauthRes).toEqual({ success: true });
    });
});

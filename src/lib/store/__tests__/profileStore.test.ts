import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ProfileSectionVisibility } from '@/prisma/generated/enums';

const mockUpdateDisplayMutate = vi.fn();
const mockSetShowcaseSlotsMutate = vi.fn();
const mockClaimUsernameMutate = vi.fn();
const mockUpdatePrivacyMutate = vi.fn();
const mockGetMyProfileQuery = vi.fn();
const mockPullChangesQuery = vi.fn();

vi.mock('idb-keyval', () => ({
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue(undefined),
    del: vi.fn().mockResolvedValue(undefined)
}));

vi.mock('@/src/utils/trpc', () => ({
    trpcClient: {
        profile: {
            getMyProfile: { query: (...args: unknown[]) => mockGetMyProfileQuery(...args) },
            pullChanges: { query: (...args: unknown[]) => mockPullChangesQuery(...args) },
            updateProfileDisplay: {
                mutate: (...args: unknown[]) => mockUpdateDisplayMutate(...args)
            },
            setShowcaseSlots: {
                mutate: (...args: unknown[]) => mockSetShowcaseSlotsMutate(...args)
            },
            claimOrUpdateUsername: {
                mutate: (...args: unknown[]) => mockClaimUsernameMutate(...args)
            },
            updatePrivacySettings: {
                mutate: (...args: unknown[]) => mockUpdatePrivacyMutate(...args)
            }
        }
    }
}));

vi.mock('sonner', () => ({
    toast: {
        error: vi.fn(),
        success: vi.fn()
    }
}));

import { useProfileStore } from '../profileStore';

function makeProfile(overrides: Record<string, unknown> = {}) {
    return {
        id: 'user_1',
        name: 'Misty',
        image: null,
        username: 'misty',
        displayUsername: 'Misty',
        usernameUpdatedAt: null,
        bio: 'Original bio',
        socialHandles: {},
        isProfilePublic: true,
        wishlistVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
        tradeListVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
        portfolioVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
        showPortfolioCostBasis: false,
        avatarCardId: null,
        avatarCrop: null,
        showcaseBinderId: 'binder_1',
        updatedAt: new Date('2026-06-01T00:00:00Z'),
        createdAt: new Date('2026-01-01T00:00:00Z'),
        ...overrides
    };
}

describe('profileStore', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
        useProfileStore.getState().clearStore();
        useProfileStore.setState({
            userId: 'user_1',
            profile: makeProfile(),
            showcaseCards: [
                {
                    id: 'sc_1',
                    slotIndex: 0,
                    collectionEntryId: 'ce_1',
                    updatedAt: new Date('2026-06-01T00:00:00Z')
                }
            ],
            lastSynced: new Date('2026-06-01T00:00:00Z').getTime(),
            status: 'ready_from_network'
        });
    });

    afterEach(() => {
        Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    });

    it('queues display and showcase edits offline without calling tRPC', async () => {
        Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });

        const displayOk = await useProfileStore.getState().updateDisplay({ bio: 'Offline bio' });
        const slotsOk = await useProfileStore
            .getState()
            .setShowcaseSlots([{ slotIndex: 0, collectionEntryId: 'ce_2' }]);

        expect(displayOk).toBe('queued');
        expect(slotsOk).toBe(true);
        expect(useProfileStore.getState().profile?.bio).toBe('Offline bio');
        expect(useProfileStore.getState().offline_mutations).toHaveLength(2);
        expect(mockUpdateDisplayMutate).not.toHaveBeenCalled();
        expect(mockSetShowcaseSlotsMutate).not.toHaveBeenCalled();
    });

    it('rejects username and privacy changes while offline', async () => {
        Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });

        const userRes = await useProfileStore.getState().claimOrUpdateUsername('brock');
        const privRes = await useProfileStore.getState().updatePrivacy({ isProfilePublic: false });

        expect(userRes.ok).toBe(false);
        expect(privRes.ok).toBe(false);
        expect(mockClaimUsernameMutate).not.toHaveBeenCalled();
        expect(mockUpdatePrivacyMutate).not.toHaveBeenCalled();
        expect(useProfileStore.getState().offline_mutations).toHaveLength(0);
    });

    it('rolls back optimistic display update on 4xx rejection', async () => {
        mockUpdateDisplayMutate.mockRejectedValueOnce({
            data: { code: 'BAD_REQUEST', httpStatus: 400 },
            message: 'Invalid bio'
        });

        const ok = await useProfileStore.getState().updateDisplay({ bio: 'Bad update' });
        expect(ok).toBe('failed');
        expect(useProfileStore.getState().profile?.bio).toBe('Original bio');
    });

    it('reports LWW-ignored writes as ignored and pulls the winning state (B8)', async () => {
        mockUpdateDisplayMutate.mockResolvedValueOnce({ ignored: true });
        mockPullChangesQuery.mockResolvedValueOnce({ changed: false, timestamp: Date.now() });

        const outcome = await useProfileStore.getState().updateDisplay({ bio: 'Stale edit' });
        expect(outcome).toBe('ignored');
        expect(mockPullChangesQuery).toHaveBeenCalled();
    });

    it('defers sync correction until the outbox drains, then re-pulls (review finding)', async () => {
        // Queue two outbox records (display + showcase do not coalesce).
        Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
        await useProfileStore.getState().updateDisplay({ bio: 'Offline one' });
        await useProfileStore
            .getState()
            .setShowcaseSlots([{ slotIndex: 0, collectionEntryId: 'ce_2' }]);
        expect(useProfileStore.getState().offline_mutations).toHaveLength(2);

        // Back online: first replay is LWW-ignored (needsPull), second dies on
        // a network error mid-flush so the outbox is still busy at the end.
        Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
        const networkError = Object.assign(new Error('fetch failed'), {});
        mockUpdateDisplayMutate.mockResolvedValueOnce({ ignored: true });
        mockSetShowcaseSlotsMutate.mockRejectedValueOnce(networkError);
        await useProfileStore.getState().processQueue();

        // The correction pull must NOT run against a busy outbox (it would
        // clobber still-queued optimistic rows) — but it must not be lost.
        expect(mockPullChangesQuery).not.toHaveBeenCalled();
        expect(useProfileStore.getState().offline_mutations).toHaveLength(1);

        // Next flush drains the queue → the deferred correction re-arms and runs.
        mockSetShowcaseSlotsMutate.mockResolvedValueOnce({
            showcaseCards: [],
            lastModified: Date.now()
        });
        mockPullChangesQuery.mockResolvedValueOnce({ changed: false, timestamp: Date.now() });
        await useProfileStore.getState().processQueue();

        expect(useProfileStore.getState().offline_mutations).toHaveLength(0);
        expect(mockPullChangesQuery).toHaveBeenCalled();
    });

    it('removes showcase card and clears featured binder locally on delete', () => {
        useProfileStore.getState().removeShowcaseEntryLocally('ce_1');
        useProfileStore.getState().clearShowcaseBinderLocally('binder_1');

        expect(useProfileStore.getState().showcaseCards).toHaveLength(0);
        expect(useProfileStore.getState().profile?.showcaseBinderId).toBeNull();
    });

    it('coalesces consecutive offline display and showcase slot mutations', async () => {
        Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });

        await useProfileStore.getState().updateDisplay({ bio: 'First draft' });
        await useProfileStore.getState().updateDisplay({ bio: 'Final draft', avatarCardId: 'sv3-223' });
        await useProfileStore
            .getState()
            .setShowcaseSlots([{ slotIndex: 0, collectionEntryId: 'ce_1' }]);
        await useProfileStore
            .getState()
            .setShowcaseSlots([{ slotIndex: 0, collectionEntryId: 'ce_2' }]);

        const queue = useProfileStore.getState().offline_mutations;
        expect(queue).toHaveLength(2);
        expect(queue[0]).toMatchObject({
            type: 'UPDATE_DISPLAY',
            payload: { bio: 'Final draft', avatarCardId: 'sv3-223' }
        });
        expect(queue[1]).toMatchObject({
            type: 'SET_SHOWCASE_SLOTS',
            slots: [{ slotIndex: 0, collectionEntryId: 'ce_2' }]
        });
    });
});

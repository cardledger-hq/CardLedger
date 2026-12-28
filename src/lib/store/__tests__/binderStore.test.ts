import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BinderVisibility } from '@/prisma/generated/enums';

const mockUpdateBinderMutate = vi.fn();
const mockResizeBinderMutate = vi.fn();
const mockUpdateEntryMutate = vi.fn();
const mockRemoveEntryMutate = vi.fn();
const mockDeleteBinderMutate = vi.fn();
const mockPullChangesQuery = vi.fn();

vi.mock('idb-keyval', () => ({
    get: vi.fn(async () => null),
    set: vi.fn(async () => undefined),
    del: vi.fn(async () => undefined)
}));

vi.mock('sonner', () => ({
    toast: {
        success: vi.fn(),
        error: vi.fn(),
        info: vi.fn()
    }
}));

vi.mock('@/src/utils/trpc', () => ({
    trpcClient: {
        binder: {
            updateBinder: { mutate: (...args: unknown[]) => mockUpdateBinderMutate(...args) },
            resizeBinder: { mutate: (...args: unknown[]) => mockResizeBinderMutate(...args) },
            updateEntry: { mutate: (...args: unknown[]) => mockUpdateEntryMutate(...args) },
            removeEntry: { mutate: (...args: unknown[]) => mockRemoveEntryMutate(...args) },
            deleteBinder: { mutate: (...args: unknown[]) => mockDeleteBinderMutate(...args) },
            pullChanges: { query: (...args: unknown[]) => mockPullChangesQuery(...args) }
        }
    }
}));

import { useBinderStore, type FrontendBinder, type FrontendBinderEntry } from '../binderStore';

function makeBinder(overrides: Partial<FrontendBinder> = {}): FrontendBinder {
    const now = new Date('2026-12-28T00:00:00Z');
    return {
        id: 'b_1',
        userId: 'user_1',
        name: 'Trade Binder',
        slug: 'trade-binder',
        description: null,
        visibility: BinderVisibility.PRIVATE,
        cols: 4,
        rows: 3,
        hidePrices: false,
        color: 'slate',
        coverCardId: null,
        coverCrop: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        ...overrides
    };
}

function makeEntry(overrides: Partial<FrontendBinderEntry> = {}): FrontendBinderEntry {
    const now = new Date('2026-12-28T00:00:00Z');
    return {
        id: 'be_1',
        binderId: 'b_1',
        slotIndex: 0,
        collectionEntryId: null,
        cardId: 'sv3-223',
        desiredVariant: null,
        desiredCondition: null,
        desiredGradingCompany: null,
        desiredGrade: null,
        note: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        ...overrides
    };
}

describe('binderStore LWW timestamps & pullChanges race safety', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        useBinderStore.getState().clearStore();
    });

    it('sends strictly monotonic clientTimestamp across updateBinder -> resizeBinder even when server clock is ahead', async () => {
        const futureServerTime = new Date(Date.now() + 60_000);
        const binder = makeBinder({ updatedAt: futureServerTime });

        useBinderStore.setState({
            userId: 'user_1',
            binders: [binder],
            entries: [makeEntry({ updatedAt: futureServerTime })],
            lastSynced: Date.now(),
            status: 'ready_from_network'
        });

        const serverUpdatedAt = new Date(futureServerTime.getTime() + 5_000);
        mockUpdateBinderMutate.mockResolvedValue({
            success: true,
            ignored: false,
            binder: { ...binder, name: 'Renamed', updatedAt: serverUpdatedAt }
        });
        mockResizeBinderMutate.mockResolvedValue({
            success: true,
            ignored: false,
            binder: {
                ...binder,
                name: 'Renamed',
                cols: 3,
                rows: 3,
                updatedAt: new Date(serverUpdatedAt.getTime() + 100)
            },
            entries: [],
            appliedMode: 'keep_pages',
            movedCount: 0
        });

        await useBinderStore.getState().updateBinder('b_1', { name: 'Renamed' });
        await useBinderStore.getState().resizeBinder('b_1', 3, 3, 'keep_pages');

        expect(mockUpdateBinderMutate).toHaveBeenCalledTimes(1);
        expect(mockUpdateBinderMutate.mock.calls[0][0].clientTimestamp).toBeGreaterThan(
            futureServerTime.getTime()
        );

        // resizeBinder must exceed the synced serverUpdatedAt from updateBinder
        expect(mockResizeBinderMutate).toHaveBeenCalledTimes(1);
        expect(mockResizeBinderMutate.mock.calls[0][0].clientTimestamp).toBeGreaterThan(
            serverUpdatedAt.getTime()
        );
    });

    it('sends strictly monotonic clientTimestamp for updateEntry, removeEntry, and deleteBinder', async () => {
        const futureTime = new Date(Date.now() + 30_000);
        const binder = makeBinder({ updatedAt: futureTime });
        const entry = makeEntry({ updatedAt: futureTime });

        useBinderStore.setState({
            userId: 'user_1',
            binders: [binder],
            entries: [entry],
            lastSynced: Date.now(),
            status: 'ready_from_network'
        });

        const entryServerUpdated = new Date(futureTime.getTime() + 2_000);
        mockUpdateEntryMutate.mockResolvedValue({
            success: true,
            ignored: false,
            entry: { ...entry, note: 'Hi', updatedAt: entryServerUpdated }
        });
        mockRemoveEntryMutate.mockResolvedValue({ success: true, ignored: false });
        mockDeleteBinderMutate.mockResolvedValue({ success: true, ignored: false });

        await useBinderStore.getState().updateEntry('be_1', { note: 'Hi' });
        await useBinderStore.getState().removeEntry('be_1');
        await useBinderStore.getState().deleteBinder('b_1');

        expect(mockUpdateEntryMutate.mock.calls[0][0].clientTimestamp).toBeGreaterThan(
            futureTime.getTime()
        );
        expect(mockRemoveEntryMutate.mock.calls[0][0].clientTimestamp).toBeGreaterThan(
            entryServerUpdated.getTime()
        );
        expect(mockDeleteBinderMutate.mock.calls[0][0].clientTimestamp).toBeGreaterThan(
            futureTime.getTime()
        );
    });

    it('pullChanges merges against live state so optimistic mutations made while pull is in flight are preserved', async () => {
        const binder = makeBinder();
        const existingEntry = makeEntry({ id: 'be_existing', slotIndex: 0 });
        const remoteEntry = makeEntry({ id: 'be_remote', slotIndex: 1, cardId: 'base1-4' });
        const localOptimisticEntry = makeEntry({
            id: 'be_local_optimistic',
            slotIndex: 2,
            cardId: 'sv8pt5-161'
        });

        useBinderStore.setState({
            userId: 'user_1',
            binders: [binder],
            entries: [existingEntry],
            lastSynced: 100_000,
            status: 'ready_from_network'
        });

        let resolvePull!: (value: unknown) => void;
        mockPullChangesQuery.mockImplementation(
            () =>
                new Promise((resolve) => {
                    resolvePull = resolve;
                })
        );

        const pullPromise = useBinderStore.getState().pullChanges();

        // Simulate a concurrent optimistic entry added locally while pullChanges is awaiting network
        useBinderStore.setState((state) => ({
            entries: [...state.entries, localOptimisticEntry]
        }));

        resolvePull({
            binders: [],
            entries: [remoteEntry],
            timestamp: 200_000
        });
        await pullPromise;

        const ids = useBinderStore
            .getState()
            .entries.map((e) => e.id)
            .sort();
        expect(ids).toEqual(['be_existing', 'be_local_optimistic', 'be_remote']);
        expect(useBinderStore.getState().lastSynced).toBe(200_000);
    });

    it('pullChanges discards stale results if user signed out while pull was in flight', async () => {
        useBinderStore.setState({
            userId: 'user_1',
            binders: [makeBinder()],
            entries: [],
            lastSynced: 100_000,
            status: 'ready_from_network'
        });

        let resolvePull!: (value: unknown) => void;
        mockPullChangesQuery.mockImplementation(
            () =>
                new Promise((resolve) => {
                    resolvePull = resolve;
                })
        );

        const pullPromise = useBinderStore.getState().pullChanges();
        useBinderStore.getState().clearStore();

        resolvePull({
            binders: [makeBinder({ id: 'b_leaked' })],
            entries: [],
            timestamp: 200_000
        });
        await pullPromise;

        expect(useBinderStore.getState().userId).toBeNull();
        expect(useBinderStore.getState().binders).toEqual([]);
    });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BinderVisibility } from '@/prisma/generated/enums';

const mockAddCollectionMutate = vi.fn();
const mockCreateBinderMutate = vi.fn();
const mockUpdateBinderMutate = vi.fn();
const mockResizeBinderMutate = vi.fn();
const mockAddEntryMutate = vi.fn();
const mockUpdateEntryMutate = vi.fn();
const mockRemoveEntryMutate = vi.fn();
const mockDeleteBinderMutate = vi.fn();
const mockGetBindersQuery = vi.fn();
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
        collection: {
            addToCollection: { mutate: (...args: unknown[]) => mockAddCollectionMutate(...args) }
        },
        binder: {
            getBinders: { query: (...args: unknown[]) => mockGetBindersQuery(...args) },
            createBinder: { mutate: (...args: unknown[]) => mockCreateBinderMutate(...args) },
            updateBinder: { mutate: (...args: unknown[]) => mockUpdateBinderMutate(...args) },
            resizeBinder: { mutate: (...args: unknown[]) => mockResizeBinderMutate(...args) },
            addEntry: { mutate: (...args: unknown[]) => mockAddEntryMutate(...args) },
            updateEntry: { mutate: (...args: unknown[]) => mockUpdateEntryMutate(...args) },
            removeEntry: { mutate: (...args: unknown[]) => mockRemoveEntryMutate(...args) },
            deleteBinder: { mutate: (...args: unknown[]) => mockDeleteBinderMutate(...args) },
            pullChanges: { query: (...args: unknown[]) => mockPullChangesQuery(...args) }
        }
    }
}));

import { useBinderStore, type FrontendBinder, type FrontendBinderEntry } from '../binderStore';
import { useCollectionStore } from '../collectionStore';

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

    it('createBinder returns immediately with PUBLIC default, reconciles server slug, and sequences fast follow-up addEntry', async () => {
        useBinderStore.setState({
            userId: 'user_1',
            binders: [],
            entries: [],
            lastSynced: Date.now(),
            status: 'ready_from_network'
        });

        const callOrder: string[] = [];
        let resolveCreate!: (value: unknown) => void;
        mockCreateBinderMutate.mockImplementation(
            () =>
                new Promise((resolve) => {
                    callOrder.push('createBinder:start');
                    resolveCreate = resolve;
                })
        );
        mockAddEntryMutate.mockImplementation(async (payload: Record<string, unknown>) => {
            callOrder.push('addEntry:sent');
            return {
                entry: {
                    id: payload.id,
                    binderId: payload.binderId,
                    slotIndex: payload.slotIndex,
                    collectionEntryId: null,
                    cardId: payload.cardId,
                    desiredVariant: null,
                    desiredCondition: null,
                    desiredGradingCompany: null,
                    desiredGrade: null,
                    note: null,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                    deletedAt: null
                },
                needsPull: false
            };
        });

        // 1. createBinder returns immediately while server mutation is still pending
        const created = await useBinderStore.getState().createBinder({ name: 'Trade Binder' });
        expect(created).not.toBeNull();
        expect(created?.visibility).toBe(BinderVisibility.PUBLIC);
        expect(created?.slug).toBe('trade-binder');
        expect(useBinderStore.getState().binders).toHaveLength(1);

        // 2. Navigating immediately into the editor calls initialize(); it must NOT wipe the in-flight binder
        await useBinderStore.getState().initialize('user_1');
        expect(mockGetBindersQuery).not.toHaveBeenCalled();
        expect(useBinderStore.getState().binders).toHaveLength(1);

        // 3. Adding a card immediately updates local state optimistically, but waits on createBinder before network
        const addPromise = useBinderStore.getState().addEntry({
            binderId: created!.id,
            cardId: 'sv3-223',
            slotIndex: 0
        });
        expect(useBinderStore.getState().entries).toHaveLength(1);
        expect(mockAddEntryMutate).not.toHaveBeenCalled();

        // 4. Server commits binder with deduplicated slug (e.g., cross-device collision -> trade-binder-2)
        callOrder.push('createBinder:resolve');
        resolveCreate({
            ...created,
            slug: 'trade-binder-2',
            createdAt: created!.createdAt,
            updatedAt: created!.updatedAt
        });

        await addPromise;

        expect(callOrder).toEqual(['createBinder:start', 'createBinder:resolve', 'addEntry:sent']);
        expect(useBinderStore.getState().binders[0]?.slug).toBe('trade-binder-2');
    });

    it('queues CREATE_BINDER before waiting ADD_ENTRY on network failure and reconciles deduplicated slug on processQueue', async () => {
        useBinderStore.setState({
            userId: 'user_1',
            binders: [],
            entries: [],
            lastSynced: Date.now(),
            status: 'ready_from_network'
        });

        let rejectCreate!: (err: unknown) => void;
        mockCreateBinderMutate.mockImplementationOnce(
            () =>
                new Promise((_, reject) => {
                    rejectCreate = reject;
                })
        );

        const created = await useBinderStore.getState().createBinder({ name: 'Trade Binder' });
        const addPromise = useBinderStore.getState().addEntry({
            binderId: created!.id,
            cardId: 'sv3-223',
            slotIndex: 0
        });

        rejectCreate(new TypeError('Failed to fetch'));
        await addPromise;

        expect(mockAddEntryMutate).not.toHaveBeenCalled();
        expect(useBinderStore.getState().offline_mutations.map((m) => m.type)).toEqual([
            'CREATE_BINDER',
            'ADD_ENTRY'
        ]);

        // Reconnect and flush outbox: server deduplicates slug -> local binder updates immediately
        mockCreateBinderMutate.mockResolvedValueOnce({
            ...created,
            slug: 'trade-binder-2'
        });
        mockAddEntryMutate.mockResolvedValueOnce({
            entry: makeEntry({ binderId: created!.id }),
            needsPull: false
        });

        await useBinderStore.getState().processQueue();

        expect(useBinderStore.getState().offline_mutations).toHaveLength(0);
        expect(useBinderStore.getState().binders[0]?.slug).toBe('trade-binder-2');
    });

    it('rolls back optimistic binder and aborts waiting addEntry when server rejects createBinder with 4xx', async () => {
        useBinderStore.setState({
            userId: 'user_1',
            binders: [],
            entries: [],
            lastSynced: Date.now(),
            status: 'ready_from_network'
        });

        let rejectCreate!: (err: unknown) => void;
        mockCreateBinderMutate.mockImplementationOnce(
            () =>
                new Promise((_, reject) => {
                    rejectCreate = reject;
                })
        );

        const created = await useBinderStore.getState().createBinder({ name: 'Bad Binder' });
        const addPromise = useBinderStore.getState().addEntry({
            binderId: created!.id,
            cardId: 'sv3-223',
            slotIndex: 0
        });

        rejectCreate({ name: 'TRPCClientError', message: 'Invalid layout', data: { httpStatus: 400 } });
        const addResult = await addPromise;

        expect(addResult).toBeNull();
        expect(mockAddEntryMutate).not.toHaveBeenCalled();
        expect(useBinderStore.getState().binders).toEqual([]);
        expect(useBinderStore.getState().entries).toEqual([]);
    });

    it('returns collectionStore.addEntry immediately and serializes chase fulfillment after addToCollection lands', async () => {
        useCollectionStore.getState().clearStore();
        useCollectionStore.setState({
            userId: 'user_1',
            entries: [],
            lastSynced: Date.now(),
            status: 'ready_from_network'
        });

        const binder = makeBinder();
        const chaseSlot = makeEntry({ id: 'be_chase', binderId: binder.id, cardId: 'base1-4' });
        useBinderStore.setState({
            userId: 'user_1',
            binders: [binder],
            entries: [chaseSlot],
            lastSynced: Date.now(),
            status: 'ready_from_network'
        });

        const callOrder: string[] = [];
        let resolveCollectionAdd!: (value: unknown) => void;
        mockAddCollectionMutate.mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    callOrder.push('collection.add:start');
                    resolveCollectionAdd = resolve;
                })
        );
        mockUpdateEntryMutate.mockImplementationOnce(async (payload: Record<string, unknown>) => {
            callOrder.push('binder.fulfill:sent');
            return {
                success: true,
                ignored: false,
                entry: {
                    ...chaseSlot,
                    collectionEntryId: payload.fulfillWithCollectionEntryId,
                    cardId: null,
                    updatedAt: new Date()
                }
            };
        });

        // 1. collectionStore.addEntry returns immediately at 0ms while server addToCollection is still pending
        const createdCopy = await useCollectionStore.getState().addEntry({
            cardId: 'base1-4',
            purchasePrice: 450
        });
        expect(createdCopy).not.toBeNull();
        expect(useCollectionStore.getState().entries).toHaveLength(1);

        // 2. Fulfilling the chase slot immediately flips local binder slot to owned, but waits on addToCollection before network
        const fulfillPromise = useBinderStore.getState().updateEntry(chaseSlot.id, {
            fulfillWithCollectionEntryId: createdCopy!.id
        });
        expect(useBinderStore.getState().entries[0]?.collectionEntryId).toBe(createdCopy!.id);
        expect(useBinderStore.getState().entries[0]?.cardId).toBeNull();
        expect(mockUpdateEntryMutate).not.toHaveBeenCalled();

        // 3. Once collection add commits, binder fulfillment fires immediately in order
        callOrder.push('collection.add:resolve');
        resolveCollectionAdd({ id: createdCopy!.id });
        await fulfillPromise;

        expect(callOrder).toEqual([
            'collection.add:start',
            'collection.add:resolve',
            'binder.fulfill:sent'
        ]);
    });

    it('serves cached binders offline without a network call (SWR init)', async () => {
        Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
        try {
            useBinderStore.setState({
                userId: null,
                binders: [makeBinder()],
                entries: [],
                lastSynced: Date.now(),
                offline_mutations: [],
                status: 'idle'
            });

            await useBinderStore.getState().initialize('user_1');

            expect(mockGetBindersQuery).not.toHaveBeenCalled();
            expect(useBinderStore.getState().status).toBe('ready_from_cache');
        } finally {
            Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
        }
    });

    it('pullChanges makes no network call while offline', async () => {
        Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
        try {
            useBinderStore.setState({
                userId: 'user_1',
                binders: [],
                entries: [],
                lastSynced: Date.now(),
                offline_mutations: [],
                status: 'ready_from_cache'
            });

            await useBinderStore.getState().pullChanges();

            expect(mockPullChangesQuery).not.toHaveBeenCalled();
        } finally {
            Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
        }
    });
});

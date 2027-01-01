import { create } from 'zustand/react';
import { persist } from 'zustand/middleware';
import {
    collectionCreateBarrier,
    createIndexedDbStorage,
    flushOutbox,
    isClientNetworkError,
    isClientOffline,
    nextMonotonicTimestamp,
    revertEntities,
    type PendingCreateOutcome
} from './storeUtils';
import { CollectionEntry } from '@/prisma/generated/browser';
import { CardCondition, CardVariant, GradingCompany, TradeStatus } from '@/prisma/generated/enums';
import { trpcClient } from '@/src/utils/trpc';
import { toast } from 'sonner';
import { cardIdRedirects } from '@/src/lib/cardRedirects';
import { normalizeCertNumber } from '@/src/shared-types/grading';
import { normalizeOptionalText } from '@/src/shared-types/binder';
import { MAX_TRADE_HIGHLIGHTS } from '@/src/shared-types/wishlist';
import { useBinderStore } from './binderStore';
import { useProfileStore } from './profileStore';

let isPulling = false;
let pendingPull = false;
// A sync correction (LWW-ignored or permanently dropped outbox mutation)
// whose pull had to wait for the outbox to drain; re-armed on the next
// processQueue pass (review finding: needsPull with a non-empty queue).
let pendingSyncPull = false;

export type FrontendCollectionEntry = Omit<
    CollectionEntry,
    // `syncedAt` is a server-side delta-sync cursor only; the client tracks
    // sync progress via `lastSynced` instead. (A3)
    'purchasePrice' | 'customMarketValue' | 'askingPrice' | 'syncedAt'
> & {
    purchasePrice: number;
    customMarketValue: number | null;
    askingPrice: number | null;
};

type PersistedState = {
    userId: string | null;
    entries: FrontendCollectionEntry[];
    lastSynced: number | null; // Timestamp from server
    version: string | null; // Hash or timestamp
    offline_mutations: OfflineMutation[];
};

type CollectionEntryInput = {
    cardId: string;
    purchasePrice: number; // UI sends a number
    variant?: CardVariant;
    condition?: CardCondition;
    gradingCompany?: GradingCompany | null;
    grade?: string | null;
    certNumber?: string | null;
    customMarketValue?: number | null;
    tradeStatus?: TradeStatus;
    askingPrice?: number | null;
    tradeNote?: string | null;
};

function normalizeEntry(raw: Partial<FrontendCollectionEntry> & { id: string; cardId: string; userId: string }): FrontendCollectionEntry {
    const condition = raw.condition ?? CardCondition.nearMint;
    const isGraded = condition === CardCondition.graded;
    const tradeStatus = raw.tradeStatus ?? TradeStatus.NONE;
    return {
        ...raw,
        id: raw.id,
        cardId: raw.cardId,
        userId: raw.userId,
        createdAt: raw.createdAt ?? new Date(),
        updatedAt: raw.updatedAt ?? new Date(),
        deletedAt: raw.deletedAt ?? null,
        purchasePrice: Number(raw.purchasePrice ?? 0),
        variant: raw.variant || CardVariant.Normal,
        condition,
        gradingCompany: isGraded ? (raw.gradingCompany ?? null) : null,
        grade: isGraded ? (raw.grade ?? null) : null,
        certNumber: isGraded ? normalizeCertNumber(raw.certNumber) : null,
        customMarketValue:
            isGraded && raw.customMarketValue !== null && raw.customMarketValue !== undefined
                ? Number(raw.customMarketValue)
                : null,
        tradeStatus,
        askingPrice:
            tradeStatus !== TradeStatus.NONE &&
            raw.askingPrice !== null &&
            raw.askingPrice !== undefined
                ? Number(raw.askingPrice)
                : null,
        tradeNote: normalizeOptionalText(raw.tradeNote),
        tradeHighlightRank:
            tradeStatus !== TradeStatus.NONE && raw.tradeHighlightRank != null
                ? raw.tradeHighlightRank
                : null
    };
}

export type CollectionStoreState = PersistedState & {
    status: 'idle' | 'loading' | 'ready_from_cache' | 'ready_from_network' | 'error';
    initialize: (userId: string) => Promise<void>;
    addEntry: (entry: CollectionEntryInput) => Promise<FrontendCollectionEntry | null>;
    updateEntry: (entryId: string, updates: Partial<FrontendCollectionEntry>) => Promise<void>;
    setTradeHighlight: (entryId: string, highlighted: boolean) => Promise<void>;
    swapTradeHighlights: (entryId: string, otherEntryId: string) => Promise<void>;
    removeEntry: (entryId: string) => Promise<void>;
    setEntries: (entries: FrontendCollectionEntry[]) => void;
    clearStore: () => void;
    processQueue: () => Promise<void>;
    pullChanges: () => Promise<void>;
};

const indexedDbStorage = createIndexedDbStorage<PersistedState>();

// Offline mutation queue types
// Queue up the collection changes to be pushed to the server when online
export type OfflineMutation =
    | { type: 'ADD'; tempId: string; payload: CollectionEntryInput; timestamp: number }
    | { type: 'UPDATE'; entryId: string; payload: Partial<FrontendCollectionEntry>; timestamp: number }
    | { type: 'DELETE'; entryId: string; timestamp: number };

// copies IndexedDB to faster Zustand store
export const useCollectionStore = create<CollectionStoreState>()(
    persist(
        (set, get) => ({
            userId: null,
            entries: [],
            lastSynced: null,
            version: null,
            offline_mutations: [], // Outbox of entry mutations to be synced
            status: 'idle',
            setEntries: (entries) => {
                set({
                    entries: entries,
                    status: 'ready_from_network'
                });
            },

            clearStore: () => {
                set({
                    userId: null,
                    entries: [],
                    lastSynced: null,
                    version: null,
                    status: 'idle'
                });
            },

            // Checks for local cards in Indexeddb and compares to fetched version
            initialize: async (userId: string) => {

                // Checks that cached user matches current user
                const cachedUserId = get().userId;
                if (cachedUserId && cachedUserId !== userId) {
                    //console.log('[CollectionStore]: User mismatch, clearing cache');
                    set({
                        userId,
                        entries: [],
                        lastSynced: null,
                        version: null,
                        status: 'loading'
                    });
                } else {
                    // STALE-WHILE-REVALIDATE LOGIC
                    // If we already have entries from IDB, don't revert to loading.
                    // Just let the background fetch happen silently.
                    if (get().entries.length > 0) {
                        set({ status: 'ready_from_cache' }); 
                    } else if (get().status !== 'loading' && !get().status.startsWith('ready')) {
                        set({ status: 'loading' });
                    }
                }

                // Preserve in-flight optimistic adds or unsynced outbox items instead of clobbering with a stale fetch
                if (
                    cachedUserId === userId &&
                    (collectionCreateBarrier.hasPending() || get().offline_mutations.length > 0)
                ) {
                    return;
                }

                // Offline-first: serve the cache (or empty) without a network
                // attempt — the fetch below is the background refresh.
                if (isClientOffline()) {
                    set({
                        userId,
                        status: get().entries.length > 0 ? 'ready_from_cache' : 'idle'
                    });
                    return;
                }

                try {
                    const result = await trpcClient.collection.getCollection.query();
                    const { entries: serverEntries, lastModified: serverTimestamp } = result;

                    if (!serverEntries) {
                        throw new Error('No entries in server response');
                    }

                    // Compare server's lastModified with our cached version
                    const cachedTimestamp = get().lastSynced;
                    if (cachedTimestamp && cachedTimestamp >= serverTimestamp) {
                        //console.log('[CollectionStore]: ✅ Cache is up to date');
                        set({ status: 'ready_from_cache' });
                        return;
                    }
                    // console.log(
                    //     `[CollectionStore]: ✅ Loaded ${serverEntries.length} entries from network`
                    // );

                    const mappedEntries: FrontendCollectionEntry[] = serverEntries.map((e) =>
                        normalizeEntry(e)
                    );

                    set({
                        userId,
                        entries: mappedEntries,
                        lastSynced: serverTimestamp,
                        version: `${serverTimestamp}`,
                        status: 'ready_from_network'
                    });
                } catch (error) {
                    //console.error('[CollectionStore]: ❌ Error during initialization:', error);

                    // If we have cached data, use it despite error
                    if (get().entries.length > 0) {
                        //console.log('[CollectionStore]: Using cached data after error');
                        set({ status: 'ready_from_cache' });
                    } else {
                        set({ status: 'error' });
                    }
                }
            },
            addEntry: async (entryInput: CollectionEntryInput) => {
                const {
                    cardId,
                    purchasePrice,
                    variant,
                    condition = CardCondition.nearMint,
                    gradingCompany = null,
                    grade = null,
                    certNumber = null,
                    customMarketValue = null,
                    tradeStatus = TradeStatus.NONE,
                    askingPrice = null,
                    tradeNote = null
                } = entryInput;

                const isGraded = condition === CardCondition.graded;
                const cleanCert = isGraded ? normalizeCertNumber(certNumber) : null;
                const cleanCustomValue =
                    isGraded && customMarketValue !== null && customMarketValue !== undefined
                        ? Number(customMarketValue)
                        : null;
                const cleanAskingPrice =
                    tradeStatus !== TradeStatus.NONE &&
                    askingPrice !== null &&
                    askingPrice !== undefined
                        ? Number(askingPrice)
                        : null;
                const cleanTradeNote = normalizeOptionalText(tradeNote);

                const permanentId = crypto.randomUUID();
                const optimisticEntry: FrontendCollectionEntry = {
                    id: permanentId,
                    userId: get().userId || 'optimistic-user',
                    cardId,
                    purchasePrice,
                    variant: variant || CardVariant.Normal,
                    condition,
                    gradingCompany: isGraded ? gradingCompany : null,
                    grade: isGraded ? grade : null,
                    certNumber: cleanCert,
                    customMarketValue: cleanCustomValue,
                    tradeStatus,
                    askingPrice: cleanAskingPrice,
                    tradeNote: cleanTradeNote,
                    tradeHighlightRank: null,
                    createdAt: new Date(), // Pretend it happened right now,
                    updatedAt: new Date(),
                    deletedAt: null
                };

                // Instantly update the store -- The UI will react immediately.
                set((state) => ({
                    entries: [...state.entries, optimisticEntry]
                }));

                const normalizedPayload: CollectionEntryInput = {
                    cardId,
                    purchasePrice,
                    variant: variant || CardVariant.Normal,
                    condition,
                    gradingCompany: optimisticEntry.gradingCompany,
                    grade: optimisticEntry.grade,
                    certNumber: optimisticEntry.certNumber,
                    customMarketValue: optimisticEntry.customMarketValue,
                    tradeStatus: optimisticEntry.tradeStatus,
                    askingPrice: optimisticEntry.askingPrice,
                    tradeNote: optimisticEntry.tradeNote
                };

                const mutationRecord: OfflineMutation = {
                    type: 'ADD',
                    tempId: permanentId,
                    payload: normalizedPayload,
                    timestamp: nextMonotonicTimestamp()
                };

                // Check strict offline state
                if (isClientOffline()) {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutationRecord]
                    }));
                    return optimisticEntry;
                }

                // Fire the network mutation in the background so UI reacts at 0ms while
                // dependent mutations (update/delete/binder fulfillment) serialize via collectionCreateBarrier.
                const syncPromise: Promise<PendingCreateOutcome> = (async () => {
                    try {
                        await trpcClient.collection.addToCollection.mutate({
                            id: permanentId,
                            cardId: normalizedPayload.cardId,
                            purchasePrice: normalizedPayload.purchasePrice,
                            variant: normalizedPayload.variant || CardVariant.Normal,
                            condition: normalizedPayload.condition,
                            gradingCompany: normalizedPayload.gradingCompany,
                            grade: normalizedPayload.grade,
                            certNumber: normalizedPayload.certNumber,
                            customMarketValue: normalizedPayload.customMarketValue,
                            tradeStatus: normalizedPayload.tradeStatus,
                            askingPrice: normalizedPayload.askingPrice,
                            tradeNote: normalizedPayload.tradeNote
                        });
                        return 'synced';
                    } catch (error: any) {
                        if (isClientNetworkError(error)) {
                            console.log(
                                '[Store] Network error detected. Pushing ADD to Outbox.',
                                mutationRecord
                            );
                            set((state) => ({
                                offline_mutations: [...state.offline_mutations, mutationRecord]
                            }));
                            return 'queued';
                        }
                        // The server was reached, but rejected the data (e.g. 400 Bad Request)
                        toast.error(error?.message || 'Server rejected the update.');
                        set((state) => ({
                            entries: state.entries.filter((e) => e.id !== permanentId)
                        }));
                        return 'failed';
                    }
                })();

                collectionCreateBarrier.register(permanentId, syncPromise);
                return optimisticEntry;
            },

            updateEntry: async (entryId, updates) => {
                const previousEntries = get().entries;
                const cleanUpdates: Partial<FrontendCollectionEntry> = {};
                if (updates.variant !== undefined) {
                    cleanUpdates.variant = updates.variant;
                }
                if (updates.purchasePrice !== undefined) {
                    cleanUpdates.purchasePrice = Number(updates.purchasePrice);
                }
                if (updates.createdAt !== undefined) {
                    cleanUpdates.createdAt = updates.createdAt;
                }
                if (updates.condition !== undefined) {
                    cleanUpdates.condition = updates.condition;
                }
                if (updates.gradingCompany !== undefined) {
                    cleanUpdates.gradingCompany = updates.gradingCompany;
                }
                if (updates.grade !== undefined) {
                    cleanUpdates.grade = updates.grade;
                }
                if (updates.certNumber !== undefined) {
                    cleanUpdates.certNumber = normalizeCertNumber(updates.certNumber);
                }
                if (updates.customMarketValue !== undefined) {
                    cleanUpdates.customMarketValue =
                        updates.customMarketValue === null
                            ? null
                            : Number(updates.customMarketValue);
                }
                if (updates.tradeStatus !== undefined) {
                    cleanUpdates.tradeStatus = updates.tradeStatus;
                }
                if (updates.askingPrice !== undefined) {
                    cleanUpdates.askingPrice =
                        updates.askingPrice === null ? null : Number(updates.askingPrice);
                }
                if (updates.tradeNote !== undefined) {
                    cleanUpdates.tradeNote = normalizeOptionalText(updates.tradeNote);
                }
                if (updates.tradeHighlightRank !== undefined) {
                    cleanUpdates.tradeHighlightRank =
                        updates.tradeHighlightRank === null ? null : Number(updates.tradeHighlightRank);
                }

                // Switching to raw nearMint clears all slab-only fields atomically
                if (cleanUpdates.condition === CardCondition.nearMint) {
                    cleanUpdates.gradingCompany = null;
                    cleanUpdates.grade = null;
                    cleanUpdates.certNumber = null;
                    cleanUpdates.customMarketValue = null;
                }

                // Switching availability back to Personal Collection clears askingPrice + highlight atomically
                if (cleanUpdates.tradeStatus === TradeStatus.NONE) {
                    cleanUpdates.askingPrice = null;
                    cleanUpdates.tradeHighlightRank = null;
                }

                const mutationRecord: OfflineMutation = {
                    type: 'UPDATE',
                    entryId,
                    payload: cleanUpdates,
                    // Monotonic so LWW can't ignore the edit when the client
                    // clock trails the server-written updatedAt (audit B6).
                    timestamp: nextMonotonicTimestamp(
                        previousEntries.find((e) => e.id === entryId)?.updatedAt
                    )
                };

                // Optimistic update
                set((state: CollectionStoreState) => ({
                    entries: state.entries.map((e) => {
                        if (e.id === entryId) {
                            return { ...e, ...cleanUpdates } as FrontendCollectionEntry;
                        }
                        return e;
                    })
                }));

                if (isClientOffline()) {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutationRecord]
                    }));
                    return;
                }

                const createReady = await collectionCreateBarrier.waitFor(entryId, () =>
                    get().offline_mutations.some((m) => m.type === 'ADD' && m.tempId === entryId)
                );
                if (createReady === 'aborted') return;
                if (createReady === 'queue') {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutationRecord]
                    }));
                    return;
                }

                try {
                    const {
                        purchasePrice,
                        variant,
                        createdAt,
                        condition,
                        gradingCompany,
                        grade,
                        certNumber,
                        customMarketValue,
                        tradeStatus,
                        askingPrice,
                        tradeNote,
                        tradeHighlightRank
                    } = cleanUpdates;

                    await trpcClient.collection.updateEntry.mutate({
                        entryId,
                        purchasePrice,
                        variant,
                        createdAt,
                        condition,
                        gradingCompany,
                        grade,
                        certNumber,
                        customMarketValue,
                        tradeStatus,
                        askingPrice,
                        tradeNote,
                        tradeHighlightRank,
                        clientTimestamp: mutationRecord.timestamp
                    });

                } catch (error: any) {
                    if (isClientNetworkError(error)) {
                        // The server couldn't be reached. Save to outbox
                        set((state) => ({
                            offline_mutations: [...state.offline_mutations, mutationRecord]
                        }));
                    } else {
                        // The server was reached, but rejected the data (eg 400 Bad Request)
                        toast.error(error.message || 'Server rejected the update.');
                        // Revert only this entry so concurrent successful edits
                        // to other rows survive (audit B2).
                        set((state) => ({
                            entries: revertEntities(state.entries, previousEntries, [entryId])
                        }));
                        throw error;
                    }
                }
            },

            setTradeHighlight: async (entryId, highlighted) => {
                const previousEntries = get().entries;
                // Local copy may be absent when the profile page never hydrated the
                // store — the server call below remains authoritative.
                const target = previousEntries.find((e) => e.id === entryId);
                if (target && highlighted && target.tradeStatus === TradeStatus.NONE) {
                    toast.error('Mark the card For Trade or For Sale before highlighting it.');
                    return;
                }
                if (highlighted) {
                    const highlightedCount = previousEntries.filter(
                        (e) => e.id !== entryId && e.tradeHighlightRank != null
                    ).length;
                    if (highlightedCount >= MAX_TRADE_HIGHLIGHTS) {
                        toast.error(
                            `You can highlight up to ${MAX_TRADE_HIGHLIGHTS} Trade cards. Unhighlight one first.`
                        );
                        return;
                    }
                }

                const nextRank = highlighted
                    ? previousEntries.reduce(
                          (max, e) =>
                              e.tradeHighlightRank != null && e.tradeHighlightRank > max
                                  ? e.tradeHighlightRank
                                  : max,
                          -1
                      ) + 1
                    : null;

                const mutationRecord: OfflineMutation = {
                    type: 'UPDATE',
                    entryId,
                    payload: { tradeHighlightRank: nextRank },
                    timestamp: nextMonotonicTimestamp(
                        previousEntries.find((e) => e.id === entryId)?.updatedAt
                    )
                };

                if (target) {
                    set((state: CollectionStoreState) => ({
                        entries: state.entries.map((e) =>
                            e.id === entryId ? { ...e, tradeHighlightRank: nextRank } : e
                        )
                    }));
                }

                if (isClientOffline()) {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutationRecord]
                    }));
                    toast.success(
                        highlighted
                            ? 'Highlight saved — will sync when you are back online.'
                            : 'Highlight removed — will sync when you are back online.'
                    );
                    return;
                }

                try {
                    const result = await trpcClient.collection.setTradeHighlight.mutate({
                        entryId,
                        highlighted
                    });
                    const serverRank = result.tradeHighlightRank;
                    if (serverRank !== nextRank) {
                        set((state: CollectionStoreState) => ({
                            entries: state.entries.map((e) =>
                                e.id === entryId ? { ...e, tradeHighlightRank: serverRank } : e
                            )
                        }));
                    }
                    toast.success(
                        highlighted
                            ? 'Pinned to the top of your Trade list.'
                            : 'Removed from highlighted Trade cards.'
                    );
                } catch (error: any) {
                    if (isClientNetworkError(error)) {
                        set((state) => ({
                            offline_mutations: [...state.offline_mutations, mutationRecord]
                        }));
                        return;
                    }
                    toast.error(error?.message || 'Could not update highlight.');
                    set((state) => ({
                        entries: revertEntities(state.entries, previousEntries, [entryId])
                    }));
                }
            },

            swapTradeHighlights: async (entryId, otherEntryId) => {
                if (entryId === otherEntryId) return;
                const previousEntries = get().entries;
                const a = previousEntries.find((e) => e.id === entryId);
                const b = previousEntries.find((e) => e.id === otherEntryId);
                if (!a || !b || a.tradeHighlightRank == null || b.tradeHighlightRank == null) {
                    return;
                }

                const swapRanks = (rows: FrontendCollectionEntry[]): FrontendCollectionEntry[] =>
                    rows.map((e) => {
                        if (e.id === entryId) return { ...e, tradeHighlightRank: b.tradeHighlightRank };
                        if (e.id === otherEntryId)
                            return { ...e, tradeHighlightRank: a.tradeHighlightRank };
                        return e;
                    });

                set((state: CollectionStoreState) => ({ entries: swapRanks(state.entries) }));

                const mutations: OfflineMutation[] = [
                    {
                        type: 'UPDATE',
                        entryId,
                        payload: { tradeHighlightRank: b.tradeHighlightRank },
                        timestamp: nextMonotonicTimestamp(a.updatedAt)
                    },
                    {
                        type: 'UPDATE',
                        entryId: otherEntryId,
                        payload: { tradeHighlightRank: a.tradeHighlightRank },
                        timestamp: nextMonotonicTimestamp(b.updatedAt)
                    }
                ];

                if (isClientOffline()) {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, ...mutations]
                    }));
                    toast.success('Highlight order saved — will sync when you are back online.');
                    return;
                }

                try {
                    await trpcClient.collection.swapTradeHighlights.mutate({
                        entryId,
                        otherEntryId
                    });
                    toast.success('Highlight order updated.');
                } catch (error: any) {
                    if (isClientNetworkError(error)) {
                        set((state) => ({
                            offline_mutations: [...state.offline_mutations, ...mutations]
                        }));
                        return;
                    }
                    toast.error(error?.message || 'Could not update highlight order.');
                    set((state) => ({
                        entries: revertEntities(state.entries, previousEntries, [entryId, otherEntryId])
                    }));
                }
            },

            removeEntry: async (entryId) => {
                const previousEntries = get().entries;

                const mutationRecord: OfflineMutation = {
                    type: 'DELETE',
                    entryId,
                    timestamp: nextMonotonicTimestamp(
                        previousEntries.find((e) => e.id === entryId)?.updatedAt
                    )
                };

                // Remove card marked as 'deleted' from UI and mirror server tombstone
                // cascade by vacating any binder slots referencing this entry.
                set((state) => ({
                    entries: state.entries.filter((e) => e.id !== entryId)
                }));
                useBinderStore.getState().removeEntriesForCollectionEntry(entryId);
                useProfileStore.getState().removeShowcaseEntryLocally(entryId);

                if (isClientOffline()) {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutationRecord]
                    }));
                    return;
                }

                const createReady = await collectionCreateBarrier.waitFor(entryId, () =>
                    get().offline_mutations.some((m) => m.type === 'ADD' && m.tempId === entryId)
                );
                if (createReady === 'aborted') return;
                if (createReady === 'queue') {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutationRecord]
                    }));
                    return;
                }

                try {
                    await trpcClient.collection.removeFromCollection.mutate({
                        entryId,
                        clientTimestamp: mutationRecord.timestamp
                    });

                    //console.log('[CollectionStore]: ✅ Entry removed successfully');
                } catch (error: any) {
                    if (isClientNetworkError(error)) {
                        // The server couldn't be reached. Save to outbox
                        set((state) => ({
                            offline_mutations: [...state.offline_mutations, mutationRecord]
                        }));
                    } else {
                        // The server was reached, but rejected the data (eg 400 Bad Request)
                        toast.error(error.message || 'Server rejected the update.');
                        set((state) => ({
                            entries: revertEntities(state.entries, previousEntries, [entryId])
                        }));
                        void useBinderStore.getState().pullChanges();
                        void useProfileStore.getState().pullChanges();
                        // Rethrow so callers can gate success toasts on resolution
                        // (same contract as updateEntry; audit B5).
                        throw error;
                    }
                }
            },
            // Loops through offline mutations list when called by OfflineProvider when network switches to online
            // Runs the TRPC function for each offline-queued mutation
            processQueue: async () => {
                if (get().offline_mutations.length === 0) return;

                // Flush sequentially via the shared outbox engine: queue drops
                // are computed against live state so mutations enqueued while a
                // replay is in flight survive (audit B3).
                const { needsPull } = await flushOutbox<OfflineMutation>(
                    () => get(),
                    (partial) => set(partial),
                    async (mutation) => {
                        if (mutation.type === 'ADD') {
                            const result = await trpcClient.collection.addToCollection.mutate({
                                id: mutation.tempId,
                                cardId: mutation.payload.cardId,
                                purchasePrice: mutation.payload.purchasePrice,
                                variant: mutation.payload.variant || CardVariant.Normal,
                                condition: mutation.payload.condition,
                                gradingCompany: mutation.payload.gradingCompany,
                                grade: mutation.payload.grade,
                                certNumber: mutation.payload.certNumber,
                                customMarketValue: mutation.payload.customMarketValue,
                                tradeStatus: mutation.payload.tradeStatus,
                                askingPrice: mutation.payload.askingPrice,
                                tradeNote: mutation.payload.tradeNote,
                                // Preserve outbox LWW ordering: the created row
                                // must carry this mutation's capture time, or a
                                // queued edit/delete replaying after it is
                                // wrongly ignored as stale.
                                clientTimestamp: mutation.timestamp
                            });
                            // Update createdAt to perfectly match the server's database time
                            set((state) => ({
                                entries: state.entries.map((e) =>
                                    e.id === mutation.tempId
                                        ? { ...e, createdAt: new Date(result.createdAt) }
                                        : e
                                )
                            }));
                            return 'done';
                        }
                        if (mutation.type === 'UPDATE') {
                            const {
                                purchasePrice,
                                variant,
                                createdAt,
                                condition,
                                gradingCompany,
                                grade,
                                certNumber,
                                customMarketValue,
                                tradeStatus,
                                askingPrice,
                                tradeNote,
                                tradeHighlightRank
                            } = mutation.payload;
                            const result = await trpcClient.collection.updateEntry.mutate({
                                entryId: mutation.entryId,
                                purchasePrice,
                                variant,
                                createdAt,
                                condition,
                                gradingCompany,
                                grade,
                                certNumber,
                                customMarketValue,
                                tradeStatus,
                                askingPrice,
                                tradeNote,
                                // Pin/unpin/reorder queue `UPDATE` records whose payload is only
                                // { tradeHighlightRank }; dropping it here turns offline highlight
                                // edits into no-op updates. (A2)
                                tradeHighlightRank,
                                clientTimestamp: mutation.timestamp
                            });
                            return result.ignored ? 'ignored' : 'done';
                        }
                        const result = await trpcClient.collection.removeFromCollection.mutate({
                            entryId: mutation.entryId,
                            clientTimestamp: mutation.timestamp
                        });
                        return result.ignored ? 'ignored' : 'done';
                    },
                    (mutation) => {
                        // A permanently rejected replayed ADD leaves its
                        // optimistic row behind — drop the ghost (audit B4).
                        if (mutation.type === 'ADD') {
                            set((state) => ({
                                entries: state.entries.filter((e) => e.id !== mutation.tempId)
                            }));
                        }
                    }
                );

                // If the server overruled us (LWW-ignored write or dropped
                // logic error), pull the true state to fix the UI (audit B9).
                // pullChanges defers while the outbox is busy and re-arms via
                // pendingSyncPull, so this is safe even after a partial flush.
                if (needsPull || pendingSyncPull) {
                    void get().pullChanges();
                }
            },
            pullChanges: async () => {
                if (isClientOffline()) return;
                const { lastSynced, userId, entries } = get();
                if (!userId || !lastSynced) return;

                // Never merge server rows while outbox mutations are pending:
                // the server copy of queued rows is stale and would clobber
                // optimistic state (B2). Defer instead of dropping the pull —
                // the flag is re-checked at the end of every processQueue.
                if (get().offline_mutations.length > 0) {
                    pendingSyncPull = true;
                    return;
                }
                pendingSyncPull = false;

                if (isPulling) {
                    // console.log('[Sync] Pull in progress. Flagging for a follow-up sweep.');
                    pendingPull = true; 
                    return;
                }
                isPulling = true; // Lock the door

                try {
                    // Ask the server ONLY for what changed since our last sync.
                    // We subtract 5000ms to create an overlap buffer. This prevents a race condition 
                    // where a slow mutation finishes after a faster one. Without the buffer, the fast 
                    // mutation advances the sync cursor, causing the slower mutation to be permanently 
                    // skipped and never appear in the UI.
                    const safeCursor = lastSynced > 5000 ? lastSynced - 5000 : 0;
                    // Return every row whose sync cursor (`syncedAt`) is newer than safeCursor
                    const result = await trpcClient.collection.pullChanges.query({ 
                        lastSynced: safeCursor
                    });

                    const { changes, timestamp } = result;

                    if (changes.length > 0) {
                        const entryMap = new Map(entries.map((e) => [e.id, e]));

                        changes.forEach((change: any) => {
                            // Tombstone check
                            if (change.deletedAt !== null) {
                                entryMap.delete(change.id);
                            } else {
                                entryMap.set(change.id, normalizeEntry(change));
                            }
                        });

                        set({
                            entries: Array.from(entryMap.values()),
                            lastSynced: timestamp // The true high-water mark from the server
                        });
                    } else {
                        // Even if no changes, update cursor if server gave us a newer one
                        if (timestamp > lastSynced) {
                            set({ lastSynced: timestamp });
                        }
                    }
                } catch (error) {
                    console.error('[Sync] Failed to pull changes:', error);
                } finally {
                    isPulling = false;
                    // If any pings bounced off the door while we were locked,
                    // we immediately turn around and sweep them up.
                    if (pendingPull) {
                        pendingPull = false;
                        get().pullChanges(); 
                    }
                }
            }
        }),
        {
            name: 'collection-data-storage',
            storage: indexedDbStorage,
            partialize: (state): PersistedState => ({
                userId: state.userId,
                entries: state.entries,
                lastSynced: state.lastSynced,
                version: state.version,
                offline_mutations: state.offline_mutations
            }),
            onRehydrateStorage: () => (state) => {
                if (state) {
                    //console.log('[CollectionStore]: Rehydrated from IndexedDB');

                    // Backfill new condition/grading/trade defaults for pre-#131/#148 IndexedDB caches
                    // and remap merged-away card ids (dedupe pipeline) to their keepers.
                    const needsNormalization = (state.entries ?? []).some(
                        (e) =>
                            e.condition === undefined ||
                            e.gradingCompany === undefined ||
                            e.grade === undefined ||
                            e.certNumber === undefined ||
                            e.customMarketValue === undefined ||
                            e.tradeStatus === undefined ||
                            e.askingPrice === undefined ||
                            e.tradeNote === undefined
                    );
                    const hasCardRemap =
                        (state.entries ?? []).some((e) => !!cardIdRedirects[e.cardId]) ||
                        (state.offline_mutations ?? []).some(
                            (m) => m.type === 'ADD' && !!cardIdRedirects[m.payload.cardId]
                        );
                    if (hasCardRemap || needsNormalization) {
                        useCollectionStore.setState({
                            entries: (state.entries ?? []).map((e) => {
                                const remapped = cardIdRedirects[e.cardId]
                                    ? { ...e, cardId: cardIdRedirects[e.cardId] }
                                    : e;
                                return normalizeEntry(remapped);
                            }),
                            offline_mutations: (state.offline_mutations ?? []).map((m) =>
                                m.type === 'ADD' && cardIdRedirects[m.payload.cardId]
                                    ? {
                                          ...m,
                                          payload: {
                                              ...m.payload,
                                              cardId: cardIdRedirects[m.payload.cardId]
                                          }
                                      }
                                    : m
                            )
                        });
                    }

                    if (
                        state.lastSynced !== null ||
                        (state.entries && state.entries.length > 0)
                    ) {
                        useCollectionStore.setState({ status: 'ready_from_cache' });
                    }

                    // If we wake up and have offline mutations waiting...
                    if (state.offline_mutations && state.offline_mutations.length > 0) {
                        // console.log(`[Store] Woke up with ${state.offline_mutations.length} unsent mutations in IDB.`);
                        if (navigator.onLine) {
                            // Wait 1.5s for DNS/Routers to stabilize, then flush
                            setTimeout(() => {
                                // console.log('[Store] Network looks online. Triggering rehydration flush...');
                                if (state.offline_mutations && state.offline_mutations.length > 0) {
                                    useCollectionStore.getState().processQueue();
                                } else {
                                    // Rehydration Guard: If no queue, ping the server for any 
                                    // changes/tombstones that happened while the tab was closed
                                    useCollectionStore.getState().pullChanges();
                                }
                            }, 1500);
                        }
                    }
                }
            }
        }
    )
);

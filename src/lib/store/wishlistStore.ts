import { create } from 'zustand/react';
import { persist } from 'zustand/middleware';
import {
    createIndexedDbStorage,
    flushOutbox,
    isClientNetworkError,
    isClientOffline,
    nextMonotonicTimestamp,
    revertEntities
} from './storeUtils';
import { WishlistItem } from '@/prisma/generated/browser';
import {
    CardCondition,
    CardVariant,
    GradingCompany,
    WishlistIntent
} from '@/prisma/generated/enums';
import { trpcClient } from '@/src/utils/trpc';
import { toast } from 'sonner';
import { cardIdRedirects } from '@/src/lib/cardRedirects';
import { normalizeDesiredGrading, normalizeOptionalText } from '@/src/shared-types/binder';

let isPulling = false;
let pendingPull = false;
// Sync corrections (LWW-ignored / dropped mutations) whose pull had to wait
// for the outbox to drain; re-armed on the next processQueue pass.
let pendingSyncPull = false;

export type FrontendWishlistItem = Omit<
    WishlistItem,
    // `syncedAt` is a server-side delta-sync cursor only; the client tracks
    // sync progress via `lastSynced` instead.
    'targetPrice' | 'syncedAt'
> & {
    targetPrice: number | null;
};

export type AddWishlistItemInput = {
    cardId: string;
    desiredVariant?: CardVariant | null;
    desiredCondition?: CardCondition | null;
    desiredGradingCompany?: GradingCompany | null;
    desiredGrade?: string | null;
    intent?: WishlistIntent;
    note?: string | null;
    targetPrice?: number | null;
    notifyEmail?: boolean;
};

export type UpdateWishlistItemInput = {
    desiredVariant?: CardVariant | null;
    desiredCondition?: CardCondition | null;
    desiredGradingCompany?: GradingCompany | null;
    desiredGrade?: string | null;
    intent?: WishlistIntent;
    note?: string | null;
    targetPrice?: number | null;
    notifyEmail?: boolean;
};

type PersistedState = {
    userId: string | null;
    items: FrontendWishlistItem[];
    lastSynced: number | null;
    offline_mutations: WishlistOfflineMutation[];
};

export type WishlistOfflineMutation =
    | { type: 'ADD'; id: string; payload: AddWishlistItemInput; timestamp: number }
    | { type: 'UPDATE'; itemId: string; payload: UpdateWishlistItemInput; timestamp: number }
    | { type: 'DELETE'; itemId: string; timestamp: number };

function normalizeWishlistItem(
    raw: Partial<FrontendWishlistItem> & { id: string; userId: string; cardId: string }
): FrontendWishlistItem {
    return {
        id: raw.id,
        userId: raw.userId,
        cardId: raw.cardId,
        desiredVariant: raw.desiredVariant ?? null,
        desiredCondition: raw.desiredCondition ?? null,
        desiredGradingCompany: raw.desiredGradingCompany ?? null,
        desiredGrade: raw.desiredGrade ?? null,
        intent: raw.intent ?? WishlistIntent.NONE,
        note: raw.note ?? null,
        targetPrice:
            raw.targetPrice !== null && raw.targetPrice !== undefined
                ? Number(raw.targetPrice)
                : null,
        notifyEmail: Boolean(raw.notifyEmail),
        lastNotifiedAt: raw.lastNotifiedAt ?? null,
        createdAt: raw.createdAt ?? new Date(),
        updatedAt: raw.updatedAt ?? new Date(),
        deletedAt: raw.deletedAt ?? null
    };
}

const indexedDbStorage = createIndexedDbStorage<PersistedState>();

export type WishlistStoreState = PersistedState & {
    status: 'idle' | 'loading' | 'ready_from_cache' | 'ready_from_network' | 'error';
    initialize: (userId: string) => Promise<void>;
    addItem: (input: AddWishlistItemInput) => Promise<FrontendWishlistItem | null>;
    updateItem: (itemId: string, updates: UpdateWishlistItemInput) => Promise<void>;
    removeItem: (itemId: string) => Promise<void>;
    clearStore: () => void;
    processQueue: () => Promise<void>;
    pullChanges: () => Promise<void>;
};

export const useWishlistStore = create<WishlistStoreState>()(
    persist(
        (set, get) => ({
            userId: null,
            items: [],
            lastSynced: null,
            offline_mutations: [],
            status: 'idle',

            clearStore: () => {
                set({
                    userId: null,
                    items: [],
                    lastSynced: null,
                    offline_mutations: [],
                    status: 'idle'
                });
            },

            initialize: async (userId: string) => {
                const cachedUserId = get().userId;
                if (cachedUserId && cachedUserId !== userId) {
                    set({
                        userId,
                        items: [],
                        lastSynced: null,
                        offline_mutations: [],
                        status: 'loading'
                    });
                } else if (get().items.length > 0) {
                    set({ status: 'ready_from_cache' });
                } else if (get().status !== 'loading' && !get().status.startsWith('ready')) {
                    set({ status: 'loading' });
                }

                // Never overwrite unsynced local offline mutations before the outbox flushes
                if (get().offline_mutations.length > 0 && cachedUserId === userId) {
                    set({ userId, status: 'ready_from_cache' });
                    return;
                }

                // Offline-first: serve the cache (or empty) without a network
                // attempt — the fetch below is the background refresh.
                if (isClientOffline()) {
                    set({
                        userId,
                        status: get().items.length > 0 ? 'ready_from_cache' : 'idle'
                    });
                    return;
                }

                try {
                    const result = await trpcClient.wishlist.getWishlist.query();
                    const { items, lastModified } = result;

                    const cachedTimestamp = get().lastSynced;
                    if (
                        cachedTimestamp &&
                        cachedTimestamp >= lastModified &&
                        get().offline_mutations.length === 0
                    ) {
                        set({ userId, status: 'ready_from_cache' });
                        return;
                    }

                    set({
                        userId,
                        items: items.map((item) => normalizeWishlistItem(item)),
                        lastSynced: lastModified,
                        status: 'ready_from_network'
                    });
                } catch {
                    if (get().items.length > 0) {
                        set({ status: 'ready_from_cache' });
                    } else {
                        set({ status: 'error' });
                    }
                }
            },

            addItem: async (input) => {
                const validated = normalizeDesiredGrading(input);
                if (!validated.ok) {
                    toast.error(validated.error);
                    return null;
                }

                const previousItems = get().items;
                const id = crypto.randomUUID();
                const timestamp = nextMonotonicTimestamp();

                const cleanTargetPrice =
                    input.targetPrice !== null && input.targetPrice !== undefined
                        ? Number(input.targetPrice)
                        : null;

                const optimistic = normalizeWishlistItem({
                    id,
                    userId: get().userId || 'optimistic-user',
                    cardId: input.cardId,
                    ...validated.value,
                    intent: input.intent ?? WishlistIntent.NONE,
                    note: normalizeOptionalText(input.note),
                    targetPrice: cleanTargetPrice,
                    notifyEmail: input.notifyEmail ?? false,
                    createdAt: new Date(timestamp),
                    updatedAt: new Date(timestamp)
                });

                set((state) => ({ items: [optimistic, ...state.items] }));

                const normalizedPayload: AddWishlistItemInput = {
                    cardId: input.cardId,
                    ...validated.value,
                    intent: optimistic.intent,
                    note: optimistic.note,
                    targetPrice: cleanTargetPrice,
                    notifyEmail: optimistic.notifyEmail
                };

                const mutation: WishlistOfflineMutation = {
                    type: 'ADD',
                    id,
                    payload: normalizedPayload,
                    timestamp
                };

                if (isClientOffline()) {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutation]
                    }));
                    return optimistic;
                }

                try {
                    const created = await trpcClient.wishlist.addItem.mutate({
                        id,
                        ...normalizedPayload
                    });
                    const normalized = normalizeWishlistItem(created);
                    set((state) => ({
                        items: state.items.map((item) => (item.id === id ? normalized : item))
                    }));
                    return normalized;
                } catch (error: any) {
                    if (isClientNetworkError(error)) {
                        set((state) => ({
                            offline_mutations: [...state.offline_mutations, mutation]
                        }));
                        return optimistic;
                    }
                    toast.error(error?.message || 'Failed to add card to wishlist.');
                    // Revert only the optimistic row so concurrent edits to other
                    // items survive (audit B2).
                    set((state) => ({
                        items: revertEntities(state.items, previousItems, [id])
                    }));
                    return null;
                }
            },

            updateItem: async (itemId, updates) => {
                const previousItems = get().items;
                // Monotonic so LWW can't ignore the edit when the client clock
                // trails the server-written updatedAt (audit B6).
                const timestamp = nextMonotonicTimestamp(
                    previousItems.find((i) => i.id === itemId)?.updatedAt
                );

                const cleanUpdates: UpdateWishlistItemInput = { ...updates };
                if (cleanUpdates.note !== undefined) {
                    cleanUpdates.note = normalizeOptionalText(cleanUpdates.note);
                }
                if (cleanUpdates.targetPrice !== undefined) {
                    cleanUpdates.targetPrice =
                        cleanUpdates.targetPrice === null ? null : Number(cleanUpdates.targetPrice);
                }
                if (
                    cleanUpdates.desiredCondition !== undefined &&
                    (cleanUpdates.desiredCondition === null ||
                        cleanUpdates.desiredCondition === CardCondition.nearMint)
                ) {
                    cleanUpdates.desiredGradingCompany = null;
                    cleanUpdates.desiredGrade = null;
                }
                if (cleanUpdates.desiredGrade !== undefined) {
                    cleanUpdates.desiredGrade = normalizeOptionalText(cleanUpdates.desiredGrade);
                }

                set((state) => ({
                    items: state.items.map((item) =>
                        item.id === itemId
                            ? {
                                  ...item,
                                  ...cleanUpdates,
                                  updatedAt: new Date(timestamp)
                              }
                            : item
                    )
                }));

                const mutation: WishlistOfflineMutation = {
                    type: 'UPDATE',
                    itemId,
                    payload: cleanUpdates,
                    timestamp
                };

                if (isClientOffline()) {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutation]
                    }));
                    return;
                }

                try {
                    const result = await trpcClient.wishlist.updateItem.mutate({
                        itemId,
                        ...cleanUpdates,
                        clientTimestamp: timestamp
                    });
                    if (result.ignored) {
                        void get().pullChanges();
                    }
                } catch (error: any) {
                    if (isClientNetworkError(error)) {
                        set((state) => ({
                            offline_mutations: [...state.offline_mutations, mutation]
                        }));
                    } else {
                        toast.error(error?.message || 'Failed to update wishlist item.');
                        // Revert only this item so concurrent edits to other rows
                        // survive (audit B2).
                        set((state) => ({
                            items: revertEntities(state.items, previousItems, [itemId])
                        }));
                        throw error;
                    }
                }
            },

            removeItem: async (itemId) => {
                const previousItems = get().items;
                const timestamp = nextMonotonicTimestamp(
                    previousItems.find((i) => i.id === itemId)?.updatedAt
                );

                set((state) => ({
                    items: state.items.filter((item) => item.id !== itemId)
                }));

                const mutation: WishlistOfflineMutation = {
                    type: 'DELETE',
                    itemId,
                    timestamp
                };

                if (isClientOffline()) {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutation]
                    }));
                    return;
                }

                try {
                    const result = await trpcClient.wishlist.removeItem.mutate({
                        itemId,
                        clientTimestamp: timestamp
                    });
                    if (result.ignored) {
                        void get().pullChanges();
                    }
                } catch (error: any) {
                    if (isClientNetworkError(error)) {
                        set((state) => ({
                            offline_mutations: [...state.offline_mutations, mutation]
                        }));
                    } else {
                        toast.error(error?.message || 'Failed to remove wishlist item.');
                        // Revert only this item so concurrent edits to other rows
                        // survive (audit B2).
                        set((state) => ({
                            items: revertEntities(state.items, previousItems, [itemId])
                        }));
                        // Rethrow so callers can skip their success toast (audit B5).
                        throw error;
                    }
                }
            },

            processQueue: async () => {
                if (get().offline_mutations.length === 0) return;

                // Flush sequentially via the shared outbox engine: queue drops
                // are computed against live state so mutations enqueued while a
                // replay is in flight survive (audit B3).
                const { needsPull } = await flushOutbox<WishlistOfflineMutation>(
                    () => get(),
                    (partial) => set(partial),
                    async (mutation) => {
                        if (mutation.type === 'ADD') {
                            await trpcClient.wishlist.addItem.mutate({
                                id: mutation.id,
                                ...mutation.payload,
                                // Preserve outbox LWW ordering: the created row
                                // must carry this mutation's capture time, or a
                                // queued delete replaying after it is wrongly
                                // ignored as stale (resurrection bug).
                                clientTimestamp: mutation.timestamp
                            });
                            return 'done';
                        }
                        if (mutation.type === 'UPDATE') {
                            const result = await trpcClient.wishlist.updateItem.mutate({
                                itemId: mutation.itemId,
                                ...mutation.payload,
                                clientTimestamp: mutation.timestamp
                            });
                            return result.ignored ? 'ignored' : 'done';
                        }
                        const result = await trpcClient.wishlist.removeItem.mutate({
                            itemId: mutation.itemId,
                            clientTimestamp: mutation.timestamp
                        });
                        return result.ignored ? 'ignored' : 'done';
                    },
                    (mutation) => {
                        // A permanently rejected replayed ADD leaves its
                        // optimistic row behind — drop the ghost (audit B4).
                        if (mutation.type === 'ADD') {
                            set((state) => ({
                                items: state.items.filter((i) => i.id !== mutation.id)
                            }));
                        }
                    }
                );

                // If the server overruled us (LWW-ignored write or dropped
                // logic error), pull the true state to fix the UI (audit B9).
                if (needsPull || pendingSyncPull) {
                    void get().pullChanges();
                }
            },

            pullChanges: async () => {
                if (isClientOffline()) return;
                const { lastSynced, userId, items } = get();
                if (!userId || !lastSynced) return;

                // Never merge server rows while outbox mutations are pending:
                // the server copy of queued rows is stale and would clobber
                // optimistic state. Defer and re-arm instead of losing the pull.
                if (get().offline_mutations.length > 0) {
                    pendingSyncPull = true;
                    return;
                }
                pendingSyncPull = false;

                if (isPulling) {
                    pendingPull = true;
                    return;
                }
                isPulling = true;

                try {
                    const safeCursor = lastSynced > 5000 ? lastSynced - 5000 : 0;
                    const result = await trpcClient.wishlist.pullChanges.query({
                        lastSynced: safeCursor
                    });

                    const { changes, timestamp } = result;

                    if (changes.length > 0) {
                        const itemMap = new Map(items.map((i) => [i.id, i]));
                        for (const change of changes) {
                            if (change.deletedAt !== null) {
                                itemMap.delete(change.id);
                            } else {
                                itemMap.set(change.id, normalizeWishlistItem(change));
                            }
                        }

                        set({
                            items: Array.from(itemMap.values()),
                            lastSynced: Math.max(lastSynced, timestamp)
                        });
                    } else if (timestamp > lastSynced) {
                        set({ lastSynced: timestamp });
                    }
                } catch (error) {
                    console.error('[WishlistStore] Failed to pull changes:', error);
                } finally {
                    isPulling = false;
                    if (pendingPull) {
                        pendingPull = false;
                        void get().pullChanges();
                    }
                }
            }
        }),
        {
            name: 'wishlist-data-storage',
            storage: indexedDbStorage,
            partialize: (state): PersistedState => ({
                userId: state.userId,
                items: state.items,
                lastSynced: state.lastSynced,
                offline_mutations: state.offline_mutations
            }),
            onRehydrateStorage: () => (state) => {
                if (!state) return;

                const hasCardRemap =
                    (state.items ?? []).some((i) => Boolean(cardIdRedirects[i.cardId])) ||
                    (state.offline_mutations ?? []).some(
                        (m) => m.type === 'ADD' && Boolean(cardIdRedirects[m.payload.cardId])
                    );

                if (hasCardRemap) {
                    useWishlistStore.setState({
                        items: (state.items ?? []).map((i) =>
                            cardIdRedirects[i.cardId] ? { ...i, cardId: cardIdRedirects[i.cardId] } : i
                        ),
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

                if (state.lastSynced !== null || (state.items?.length ?? 0) > 0) {
                    useWishlistStore.setState({ status: 'ready_from_cache' });
                }
            }
        }
    )
);

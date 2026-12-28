import { create } from 'zustand/react';
import { persist, PersistStorage, StorageValue } from 'zustand/middleware';
import { get, set, del } from 'idb-keyval';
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

export type FrontendWishlistItem = Omit<WishlistItem, 'targetPrice'> & {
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

function isClientNetworkError(error: any): boolean {
    const code = error?.data?.code;
    if (
        code === 'BAD_REQUEST' ||
        code === 'NOT_FOUND' ||
        code === 'UNAUTHORIZED' ||
        code === 'FORBIDDEN' ||
        code === 'CONFLICT'
    ) {
        return false;
    }
    return (
        code === 'FETCH_ERROR' ||
        code === 'CLIENT_OFFLINE' ||
        error?.message?.toLowerCase().includes('fetch') ||
        error?.message?.toLowerCase().includes('network') ||
        (error?.name === 'TRPCClientError' && !error?.data?.httpStatus) ||
        (typeof navigator !== 'undefined' && !navigator.onLine)
    );
}

const indexedDbStorage: PersistStorage<PersistedState> = {
    getItem: async (name: string) => (await get(name)) || null,
    setItem: async (name: string, value: StorageValue<PersistedState>) => {
        await set(name, value);
    },
    removeItem: async (name: string) => {
        await del(name);
    }
};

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
                const timestamp = Date.now();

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

                if (typeof navigator !== 'undefined' && !navigator.onLine) {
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
                    set({ items: previousItems });
                    return null;
                }
            },

            updateItem: async (itemId, updates) => {
                const previousItems = get().items;
                const timestamp = Date.now();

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

                if (typeof navigator !== 'undefined' && !navigator.onLine) {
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
                        set({ items: previousItems });
                        throw error;
                    }
                }
            },

            removeItem: async (itemId) => {
                const previousItems = get().items;
                const timestamp = Date.now();

                set((state) => ({
                    items: state.items.filter((item) => item.id !== itemId)
                }));

                const mutation: WishlistOfflineMutation = {
                    type: 'DELETE',
                    itemId,
                    timestamp
                };

                if (typeof navigator !== 'undefined' && !navigator.onLine) {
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
                        set({ items: previousItems });
                    }
                }
            },

            processQueue: async () => {
                const { offline_mutations } = get();
                if (offline_mutations.length === 0) return;

                const currentMutations = [...offline_mutations];
                let needsPull = false;

                while (currentMutations.length > 0) {
                    const mutation = currentMutations[0];
                    try {
                        if (mutation.type === 'ADD') {
                            await trpcClient.wishlist.addItem.mutate({
                                id: mutation.id,
                                ...mutation.payload
                            });
                        } else if (mutation.type === 'UPDATE') {
                            const res = await trpcClient.wishlist.updateItem.mutate({
                                itemId: mutation.itemId,
                                ...mutation.payload,
                                clientTimestamp: mutation.timestamp
                            });
                            if (res.ignored) needsPull = true;
                        } else if (mutation.type === 'DELETE') {
                            const res = await trpcClient.wishlist.removeItem.mutate({
                                itemId: mutation.itemId,
                                clientTimestamp: mutation.timestamp
                            });
                            if (res.ignored) needsPull = true;
                        }

                        currentMutations.shift();
                        set({ offline_mutations: [...currentMutations] });
                    } catch (error: any) {
                        if (isClientNetworkError(error)) {
                            break;
                        }
                        currentMutations.shift();
                        needsPull = true;
                        set({ offline_mutations: [...currentMutations] });
                    }
                }

                if (get().offline_mutations.length === 0 && needsPull) {
                    void get().pullChanges();
                }
            },

            pullChanges: async () => {
                const { lastSynced, userId, items } = get();
                if (!userId || !lastSynced) return;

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

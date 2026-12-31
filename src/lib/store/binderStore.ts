import { create } from 'zustand/react';
import { persist } from 'zustand/middleware';
import {
    collectionCreateBarrier,
    createIndexedDbStorage,
    flushOutbox,
    isClientNetworkError,
    isClientOffline,
    nextMonotonicTimestamp,
    revertEntities
} from './storeUtils';
import { Binder, BinderEntry } from '@/prisma/generated/browser';
import {
    BinderVisibility,
    CardCondition,
    CardVariant,
    GradingCompany
} from '@/prisma/generated/enums';
import { trpcClient } from '@/src/utils/trpc';
import { useProfileStore } from './profileStore';
import { toast } from 'sonner';
import { cardIdRedirects } from '@/src/lib/cardRedirects';
import {
    BinderColor,
    BinderCoverCrop,
    BinderResizeMode,
    computeBinderResizeMoves,
    DEFAULT_BINDER_COLS,
    DEFAULT_BINDER_ROWS,
    findNextAvailableSlotIndex,
    normalizeDesiredGrading,
    normalizeOptionalText,
    resolveUniqueBinderSlug
} from '@/src/shared-types/binder';

let isPulling = false;
let pendingPull = false;
// Sync corrections (LWW-ignored / dropped mutations) whose pull had to wait
// for the outbox to drain; re-armed on the next processQueue pass.
let pendingSyncPull = false;

type PendingBinderCreateOutcome = 'synced' | 'queued' | 'failed';
const pendingBinderCreates = new Map<string, Promise<PendingBinderCreateOutcome>>();

function hasQueuedBinderCreate(
    binderId: string,
    mutations: BinderOfflineMutation[]
): boolean {
    return mutations.some((m) => m.type === 'CREATE_BINDER' && m.id === binderId);
}

async function waitForBinderReady(
    binderId: string,
    getState: () => BinderStoreState
): Promise<'ready' | 'queue' | 'aborted'> {
    const pending = pendingBinderCreates.get(binderId);
    if (pending) {
        const outcome = await pending;
        if (outcome === 'failed') return 'aborted';
        if (outcome === 'queued') return 'queue';
    }
    if (hasQueuedBinderCreate(binderId, getState().offline_mutations)) {
        return 'queue';
    }
    return 'ready';
}

export type FrontendBinder = Omit<Binder, 'coverCrop'> & {
    coverCrop: BinderCoverCrop | null;
};

export type FrontendBinderEntry = BinderEntry;

export type CreateBinderInput = {
    name: string;
    slug?: string;
    description?: string | null;
    visibility?: BinderVisibility;
    cols?: number;
    rows?: number;
    hidePrices?: boolean;
    color?: BinderColor | null;
    coverCardId?: string | null;
    coverCrop?: BinderCoverCrop | null;
};

export type UpdateBinderInput = {
    name?: string;
    slug?: string;
    description?: string | null;
    visibility?: BinderVisibility;
    hidePrices?: boolean;
    color?: BinderColor | null;
    coverCardId?: string | null;
    coverCrop?: BinderCoverCrop | null;
};

export type AddBinderEntryInput = {
    binderId: string;
    slotIndex?: number;
    collectionEntryId?: string | null;
    cardId?: string | null;
    desiredVariant?: CardVariant | null;
    desiredCondition?: CardCondition | null;
    desiredGradingCompany?: GradingCompany | null;
    desiredGrade?: string | null;
    note?: string | null;
    /** When true, drops on an occupied pocket replace the existing entry instead of displacing it. */
    replaceOccupant?: boolean;
};

export type UpdateBinderEntryInput = {
    note?: string | null;
    desiredVariant?: CardVariant | null;
    desiredCondition?: CardCondition | null;
    desiredGradingCompany?: GradingCompany | null;
    desiredGrade?: string | null;
    fulfillWithCollectionEntryId?: string;
};

export type BulkAddBinderItem = {
    collectionEntryId: string;
    note?: string | null;
};

type PersistedState = {
    userId: string | null;
    binders: FrontendBinder[];
    entries: FrontendBinderEntry[];
    lastSynced: number | null;
    offline_mutations: BinderOfflineMutation[];
};

export type BinderOfflineMutation =
    | { type: 'CREATE_BINDER'; id: string; payload: CreateBinderInput; timestamp: number }
    | { type: 'UPDATE_BINDER'; binderId: string; payload: UpdateBinderInput; timestamp: number }
    | { type: 'DELETE_BINDER'; binderId: string; timestamp: number }
    | {
          type: 'RESIZE_BINDER';
          binderId: string;
          cols: number;
          rows: number;
          mode?: BinderResizeMode;
          timestamp: number;
      }
    | { type: 'ADD_ENTRY'; id: string; payload: AddBinderEntryInput; timestamp: number }
    | {
          type: 'BULK_ADD_ENTRIES';
          binderId: string;
          items: Array<{ id: string; collectionEntryId: string; note?: string | null }>;
          timestamp: number;
      }
    | {
          type: 'MOVE_ENTRY';
          entryId: string;
          targetSlotIndex: number;
          swap: boolean;
          timestamp: number;
      }
    | {
          type: 'UPDATE_ENTRY';
          entryId: string;
          payload: UpdateBinderEntryInput;
          timestamp: number;
      }
    | { type: 'REMOVE_ENTRY'; entryId: string; timestamp: number };

function normalizeBinder(
    raw: Partial<FrontendBinder> & { id: string; userId: string; name: string; slug: string }
): FrontendBinder {
    return {
        id: raw.id,
        userId: raw.userId,
        name: raw.name,
        slug: raw.slug,
        description: raw.description ?? null,
        visibility: raw.visibility ?? BinderVisibility.PRIVATE,
        cols: raw.cols ?? DEFAULT_BINDER_COLS,
        rows: raw.rows ?? DEFAULT_BINDER_ROWS,
        hidePrices: Boolean(raw.hidePrices),
        color: raw.color ?? null,
        coverCardId: raw.coverCardId ?? null,
        coverCrop: raw.coverCrop ?? null,
        createdAt: raw.createdAt ?? new Date(),
        updatedAt: raw.updatedAt ?? new Date(),
        deletedAt: raw.deletedAt ?? null
    };
}

function normalizeBinderEntry(
    raw: Partial<FrontendBinderEntry> & { id: string; binderId: string; slotIndex: number }
): FrontendBinderEntry {
    return {
        id: raw.id,
        binderId: raw.binderId,
        slotIndex: raw.slotIndex,
        collectionEntryId: raw.collectionEntryId ?? null,
        cardId: raw.cardId ?? null,
        desiredVariant: raw.desiredVariant ?? null,
        desiredCondition: raw.desiredCondition ?? null,
        desiredGradingCompany: raw.desiredGradingCompany ?? null,
        desiredGrade: raw.desiredGrade ?? null,
        note: raw.note ?? null,
        createdAt: raw.createdAt ?? new Date(),
        updatedAt: raw.updatedAt ?? new Date(),
        deletedAt: raw.deletedAt ?? null
    };
}

const indexedDbStorage = createIndexedDbStorage<PersistedState>();

export type BinderStoreState = PersistedState & {
    status: 'idle' | 'loading' | 'ready_from_cache' | 'ready_from_network' | 'error';
    /** Session-scoped active binder ID so switching dashboard tabs resumes the open binder. */
    lastOpenedBinderId: string | null;
    setLastOpenedBinderId: (binderId: string | null) => void;
    initialize: (userId: string) => Promise<void>;
    createBinder: (input: CreateBinderInput) => Promise<FrontendBinder | null>;
    updateBinder: (binderId: string, updates: UpdateBinderInput) => Promise<void>;
    deleteBinder: (binderId: string) => Promise<void>;
    resizeBinder: (
        binderId: string,
        cols: number,
        rows: number,
        mode?: BinderResizeMode
    ) => Promise<void>;
    addEntry: (input: AddBinderEntryInput) => Promise<FrontendBinderEntry | null>;
    bulkAddEntries: (binderId: string, items: BulkAddBinderItem[]) => Promise<void>;
    moveEntry: (entryId: string, targetSlotIndex: number, swap?: boolean) => Promise<void>;
    updateEntry: (entryId: string, updates: UpdateBinderEntryInput) => Promise<void>;
    removeEntry: (entryId: string) => Promise<void>;
    /** Local-only mirror of server transactional cascade when a CollectionEntry is removed. */
    removeEntriesForCollectionEntry: (collectionEntryId: string) => void;
    clearStore: () => void;
    processQueue: () => Promise<void>;
    pullChanges: () => Promise<void>;
};

export const useBinderStore = create<BinderStoreState>()(
    persist(
        (set, get) => ({
            userId: null,
            binders: [],
            entries: [],
            lastSynced: null,
            offline_mutations: [],
            status: 'idle',
            lastOpenedBinderId: null,

            setLastOpenedBinderId: (binderId) => {
                set({ lastOpenedBinderId: binderId });
            },

            clearStore: () => {
                pendingBinderCreates.clear();
                set({
                    userId: null,
                    binders: [],
                    entries: [],
                    lastSynced: null,
                    offline_mutations: [],
                    status: 'idle',
                    lastOpenedBinderId: null
                });
            },

            removeEntriesForCollectionEntry: (collectionEntryId: string) => {
                set((state) => ({
                    entries: state.entries.filter(
                        (e) => e.collectionEntryId !== collectionEntryId
                    )
                }));
            },

            initialize: async (userId: string) => {
                const cachedUserId = get().userId;
                if (cachedUserId && cachedUserId !== userId) {
                    set({
                        userId,
                        binders: [],
                        entries: [],
                        lastSynced: null,
                        offline_mutations: [],
                        status: 'loading'
                    });
                } else if (get().binders.length > 0 || get().entries.length > 0) {
                    set({ status: 'ready_from_cache' });
                } else if (get().status !== 'loading' && !get().status.startsWith('ready')) {
                    set({ status: 'loading' });
                }

                // Never overwrite unsynced local offline or in-flight optimistic creations
                if (
                    (get().offline_mutations.length > 0 || pendingBinderCreates.size > 0) &&
                    cachedUserId === userId
                ) {
                    set({ userId, status: 'ready_from_cache' });
                    return;
                }

                try {
                    const result = await trpcClient.binder.getBinders.query();
                    const { binders, entries, lastModified } = result;

                    // Guard against sign-out or local mutations started while getBinders was in flight
                    if (get().userId && get().userId !== userId) {
                        return;
                    }
                    if (get().offline_mutations.length > 0 || pendingBinderCreates.size > 0) {
                        set({ userId, status: 'ready_from_cache' });
                        return;
                    }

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
                        binders: binders.map((b) => normalizeBinder(b)),
                        entries: entries.map((e) => normalizeBinderEntry(e)),
                        lastSynced: lastModified,
                        status: 'ready_from_network'
                    });
                } catch {
                    if (get().binders.length > 0 || get().entries.length > 0) {
                        set({ status: 'ready_from_cache' });
                    } else {
                        set({ status: 'error' });
                    }
                }
            },

            createBinder: async (input: CreateBinderInput) => {
                const previousBinders = get().binders;
                const id = crypto.randomUUID();
                const timestamp = nextMonotonicTimestamp();
                const existingSlugs = previousBinders.map((b) => b.slug);
                const optimisticSlug = input.slug
                    ? input.slug.trim().toLowerCase()
                    : resolveUniqueBinderSlug(input.name, existingSlugs);
                const resolvedVisibility = input.visibility ?? BinderVisibility.PUBLIC;
                const normalizedInput: CreateBinderInput = {
                    ...input,
                    name: input.name.trim(),
                    visibility: resolvedVisibility
                };

                const optimisticBinder = normalizeBinder({
                    id,
                    userId: get().userId || 'optimistic-user',
                    name: normalizedInput.name,
                    slug: optimisticSlug,
                    description: normalizeOptionalText(input.description),
                    visibility: resolvedVisibility,
                    cols: input.cols ?? DEFAULT_BINDER_COLS,
                    rows: input.rows ?? DEFAULT_BINDER_ROWS,
                    hidePrices: input.hidePrices ?? false,
                    color: input.color ?? null,
                    coverCardId: input.coverCardId ?? null,
                    coverCrop: input.coverCrop ?? null,
                    createdAt: new Date(timestamp),
                    updatedAt: new Date(timestamp)
                });

                set((state) => ({ binders: [...state.binders, optimisticBinder] }));

                const mutation: BinderOfflineMutation = {
                    type: 'CREATE_BINDER',
                    id,
                    payload: normalizedInput,
                    timestamp
                };

                if (isClientOffline()) {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutation]
                    }));
                    return optimisticBinder;
                }

                // Sync to the server in the background so creation feels instant & offline-first.
                // Follow-up mutations on this binder wait on `pendingBinderCreates` before hitting the network.
                const startUserId = get().userId;
                const syncPromise: Promise<PendingBinderCreateOutcome> = (async () => {
                    try {
                        const created = await trpcClient.binder.createBinder.mutate({
                            id,
                            name: normalizedInput.name,
                            slug: input.slug,
                            description: input.description,
                            visibility: resolvedVisibility,
                            cols: input.cols,
                            rows: input.rows,
                            hidePrices: input.hidePrices,
                            color: input.color,
                            coverCardId: input.coverCardId,
                            coverCrop: input.coverCrop
                        });
                        if (get().userId !== startUserId) return 'synced';
                        const normalized = normalizeBinder(created);
                        set((state) => ({
                            binders: state.binders.map((b) => {
                                if (b.id !== id) return b;
                                if (new Date(b.updatedAt).getTime() <= timestamp) {
                                    return normalized;
                                }
                                // Preserve newer local edits while reconciling server-deduplicated slug
                                return b.slug === optimisticSlug
                                    ? { ...b, slug: normalized.slug }
                                    : b;
                            })
                        }));
                        return 'synced';
                    } catch (error: any) {
                        if (get().userId !== startUserId) return 'failed';
                        if (isClientNetworkError(error)) {
                            set((state) => ({
                                offline_mutations: [...state.offline_mutations, mutation]
                            }));
                            return 'queued';
                        }
                        toast.error(error?.message || 'Failed to create binder.');
                        set((state) => ({
                            binders: state.binders.filter((b) => b.id !== id),
                            entries: state.entries.filter((e) => e.binderId !== id),
                            lastOpenedBinderId:
                                state.lastOpenedBinderId === id ? null : state.lastOpenedBinderId
                        }));
                        return 'failed';
                    } finally {
                        pendingBinderCreates.delete(id);
                    }
                })();

                pendingBinderCreates.set(id, syncPromise);
                return optimisticBinder;
            },

            updateBinder: async (binderId, updates) => {
                const previousBinders = get().binders;
                const existing = previousBinders.find((b) => b.id === binderId);
                const timestamp = nextMonotonicTimestamp(existing?.updatedAt);

                set((state) => ({
                    binders: state.binders.map((b) =>
                        b.id === binderId
                            ? {
                                  ...b,
                                  ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
                                  ...(updates.slug !== undefined
                                      ? { slug: updates.slug.trim().toLowerCase() }
                                      : {}),
                                  ...(updates.description !== undefined
                                      ? { description: normalizeOptionalText(updates.description) }
                                      : {}),
                                  ...(updates.visibility !== undefined
                                      ? { visibility: updates.visibility }
                                      : {}),
                                  ...(updates.hidePrices !== undefined
                                      ? { hidePrices: updates.hidePrices }
                                      : {}),
                                  ...(updates.color !== undefined ? { color: updates.color } : {}),
                                  ...(updates.coverCardId !== undefined
                                      ? { coverCardId: updates.coverCardId }
                                      : {}),
                                  ...(updates.coverCrop !== undefined
                                      ? { coverCrop: updates.coverCrop }
                                      : {}),
                                  updatedAt: new Date(timestamp)
                              }
                            : b
                    )
                }));

                const mutation: BinderOfflineMutation = {
                    type: 'UPDATE_BINDER',
                    binderId,
                    payload: updates,
                    timestamp
                };

                if (isClientOffline()) {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutation]
                    }));
                    return;
                }

                const ready = await waitForBinderReady(binderId, get);
                if (ready === 'aborted') return;
                if (ready === 'queue') {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutation]
                    }));
                    return;
                }

                try {
                    const result = await trpcClient.binder.updateBinder.mutate({
                        binderId,
                        ...updates,
                        clientTimestamp: timestamp
                    });
                    if (result.ignored) {
                        void get().pullChanges();
                    } else if (result.binder) {
                        const serverBinder = normalizeBinder(result.binder);
                        set((state) => ({
                            binders: state.binders.map((b) =>
                                b.id === binderId && new Date(b.updatedAt).getTime() <= timestamp
                                    ? serverBinder
                                    : b
                            )
                        }));
                    }
                } catch (error: any) {
                    if (isClientNetworkError(error)) {
                        set((state) => ({
                            offline_mutations: [...state.offline_mutations, mutation]
                        }));
                    } else {
                        toast.error(error?.message || 'Failed to update binder.');
                        // Revert only this binder so concurrent successful edits
                        // to other rows survive (audit B2).
                        set((state) => ({
                            binders: revertEntities(state.binders, previousBinders, [binderId])
                        }));
                        throw error;
                    }
                }
            },

            deleteBinder: async (binderId) => {
                const previousBinders = get().binders;
                const previousEntries = get().entries;
                const existing = previousBinders.find((b) => b.id === binderId);
                const timestamp = nextMonotonicTimestamp(existing?.updatedAt);

                set((state) => ({
                    binders: state.binders.filter((b) => b.id !== binderId),
                    entries: state.entries.filter((e) => e.binderId !== binderId),
                    lastOpenedBinderId:
                        state.lastOpenedBinderId === binderId ? null : state.lastOpenedBinderId
                }));
                useProfileStore.getState().clearShowcaseBinderLocally(binderId);

                const mutation: BinderOfflineMutation = {
                    type: 'DELETE_BINDER',
                    binderId,
                    timestamp
                };

                if (isClientOffline()) {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutation]
                    }));
                    return;
                }

                const ready = await waitForBinderReady(binderId, get);
                if (ready === 'aborted') return;
                if (ready === 'queue') {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutation]
                    }));
                    return;
                }

                try {
                    const result = await trpcClient.binder.deleteBinder.mutate({
                        binderId,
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
                        toast.error(error?.message || 'Failed to delete binder.');
                        // Revert only this binder and its entries so concurrent
                        // successful edits to other rows survive (audit B2).
                        const removedEntryIds = previousEntries
                            .filter((e) => e.binderId === binderId)
                            .map((e) => e.id);
                        set((state) => ({
                            binders: revertEntities(state.binders, previousBinders, [binderId]),
                            entries: revertEntities(state.entries, previousEntries, removedEntryIds)
                        }));
                    }
                }
            },

            resizeBinder: async (binderId, cols, rows, mode) => {
                const previousBinders = get().binders;
                const previousEntries = get().entries;
                const binder = previousBinders.find((b) => b.id === binderId);
                if (!binder) return;

                const binderEntries = previousEntries.filter((e) => e.binderId === binderId);
                const timestamp = nextMonotonicTimestamp(
                    binder.updatedAt,
                    ...binderEntries.map((e) => e.updatedAt)
                );

                const plan = computeBinderResizeMoves(
                    binderEntries,
                    binder.cols,
                    binder.rows,
                    cols,
                    rows,
                    mode
                );
                const moveMap = new Map(plan.moves.map((m) => [m.id, m.newSlotIndex]));

                set((state) => ({
                    binders: state.binders.map((b) =>
                        b.id === binderId
                            ? { ...b, cols, rows, updatedAt: new Date(timestamp) }
                            : b
                    ),
                    entries: state.entries.map((e) => {
                        const nextSlot = moveMap.get(e.id);
                        return nextSlot !== undefined
                            ? { ...e, slotIndex: nextSlot, updatedAt: new Date(timestamp) }
                            : e;
                    })
                }));

                const mutation: BinderOfflineMutation = {
                    type: 'RESIZE_BINDER',
                    binderId,
                    cols,
                    rows,
                    mode,
                    timestamp
                };

                if (isClientOffline()) {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutation]
                    }));
                    return;
                }

                const ready = await waitForBinderReady(binderId, get);
                if (ready === 'aborted') return;
                if (ready === 'queue') {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutation]
                    }));
                    return;
                }

                try {
                    const result = await trpcClient.binder.resizeBinder.mutate({
                        binderId,
                        cols,
                        rows,
                        mode,
                        clientTimestamp: timestamp
                    });
                    if (result.ignored) {
                        void get().pullChanges();
                    } else if ('binder' in result && result.binder) {
                        const serverBinder = normalizeBinder(result.binder);
                        const serverEntriesById = new Map(
                            (result.entries ?? []).map((e) => [e.id, normalizeBinderEntry(e)])
                        );
                        set((state) => ({
                            binders: state.binders.map((b) =>
                                b.id === binderId && new Date(b.updatedAt).getTime() <= timestamp
                                    ? serverBinder
                                    : b
                            ),
                            entries: state.entries.map((e) => {
                                const serverEntry = serverEntriesById.get(e.id);
                                return serverEntry && new Date(e.updatedAt).getTime() <= timestamp
                                    ? serverEntry
                                    : e;
                            })
                        }));
                    }
                } catch (error: any) {
                    if (isClientNetworkError(error)) {
                        set((state) => ({
                            offline_mutations: [...state.offline_mutations, mutation]
                        }));
                    } else {
                        toast.error(error?.message || 'Failed to resize binder.');
                        // Revert only this binder and the entries it moved so
                        // concurrent successful edits survive (audit B2).
                        set((state) => ({
                            binders: revertEntities(state.binders, previousBinders, [binderId]),
                            entries: revertEntities(
                                state.entries,
                                previousEntries,
                                plan.moves.map((m) => m.id)
                            )
                        }));
                        throw error;
                    }
                }
            },

            addEntry: async (input) => {
                const previousEntries = get().entries;
                const id = crypto.randomUUID();
                const timestamp = nextMonotonicTimestamp();

                const binderEntries = previousEntries.filter((e) => e.binderId === input.binderId);
                if (
                    input.collectionEntryId &&
                    binderEntries.some((e) => e.collectionEntryId === input.collectionEntryId)
                ) {
                    toast.error('This collection copy is already in this binder.');
                    return null;
                }
                const occupied = new Set(binderEntries.map((e) => e.slotIndex));
                const slotIndex =
                    input.slotIndex !== undefined
                        ? input.slotIndex
                        : findNextAvailableSlotIndex(occupied);

                const isChase = !input.collectionEntryId && Boolean(input.cardId);
                let desired = {
                    desiredVariant: null as CardVariant | null,
                    desiredCondition: null as CardCondition | null,
                    desiredGradingCompany: null as GradingCompany | null,
                    desiredGrade: null as string | null
                };
                if (isChase) {
                    const validated = normalizeDesiredGrading(input);
                    if (!validated.ok) {
                        toast.error(validated.error);
                        return null;
                    }
                    desired = validated.value;
                }

                const optimistic = normalizeBinderEntry({
                    id,
                    binderId: input.binderId,
                    slotIndex,
                    collectionEntryId: input.collectionEntryId ?? null,
                    cardId: isChase ? (input.cardId ?? null) : null,
                    ...desired,
                    note: normalizeOptionalText(input.note),
                    createdAt: new Date(timestamp),
                    updatedAt: new Date(timestamp)
                });

                // Optimistically handle local collision (replace in-place or displace to next free pocket)
                const occupant = binderEntries.find((e) => e.slotIndex === slotIndex);
                const shouldReplace = Boolean(input.replaceOccupant && occupant);
                const displacedSlot =
                    occupant && !shouldReplace ? findNextAvailableSlotIndex(occupied) : null;

                set((state) => ({
                    entries: [
                        ...state.entries
                            .filter((e) => !(shouldReplace && occupant && e.id === occupant.id))
                            .map((e) =>
                                occupant &&
                                !shouldReplace &&
                                e.id === occupant.id &&
                                displacedSlot !== null
                                    ? {
                                          ...e,
                                          slotIndex: displacedSlot,
                                          updatedAt: new Date(timestamp)
                                      }
                                    : e
                            ),
                        optimistic
                    ]
                }));

                const mutation: BinderOfflineMutation = {
                    type: 'ADD_ENTRY',
                    id,
                    payload: { ...input, slotIndex },
                    timestamp
                };

                if (isClientOffline()) {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutation]
                    }));
                    return optimistic;
                }

                const ready = await waitForBinderReady(input.binderId, get);
                if (ready === 'aborted') return null;
                if (ready === 'queue') {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutation]
                    }));
                    return optimistic;
                }

                if (input.collectionEntryId) {
                    const collectionReady = await collectionCreateBarrier.waitFor(
                        input.collectionEntryId
                    );
                    if (collectionReady === 'aborted') {
                        set((state) => ({
                            entries: state.entries.filter((e) => e.id !== id)
                        }));
                        return null;
                    }
                    if (collectionReady === 'queue') {
                        set((state) => ({
                            offline_mutations: [...state.offline_mutations, mutation]
                        }));
                        return optimistic;
                    }
                }

                try {
                    const result = await trpcClient.binder.addEntry.mutate({
                        id,
                        binderId: input.binderId,
                        slotIndex,
                        collectionEntryId: input.collectionEntryId ?? null,
                        cardId: isChase ? (input.cardId ?? null) : null,
                        desiredVariant: desired.desiredVariant,
                        desiredCondition: desired.desiredCondition,
                        desiredGradingCompany: desired.desiredGradingCompany,
                        desiredGrade: desired.desiredGrade,
                        note: optimistic.note,
                        replaceOccupant: Boolean(input.replaceOccupant),
                        clientTimestamp: timestamp
                    });
                    if (result.needsPull) {
                        void get().pullChanges();
                    }
                    const serverEntry = normalizeBinderEntry(result.entry);
                    set((state) => ({
                        entries: state.entries.map((e) => (e.id === id ? serverEntry : e))
                    }));
                    return serverEntry;
                } catch (error: any) {
                    if (isClientNetworkError(error)) {
                        set((state) => ({
                            offline_mutations: [...state.offline_mutations, mutation]
                        }));
                        return optimistic;
                    }
                    toast.error(error?.message || 'Failed to add card to binder.');
                    // Revert only this entry (and any displaced/replaced occupant)
                    // so concurrent successful edits survive (audit B2).
                    set((state) => ({
                        entries: revertEntities(
                            state.entries,
                            previousEntries,
                            occupant ? [id, occupant.id] : [id]
                        )
                    }));
                    return null;
                }
            },

            bulkAddEntries: async (binderId, items) => {
                if (items.length === 0) return;
                const previousEntries = get().entries;

                const binderEntries = previousEntries.filter((e) => e.binderId === binderId);
                const timestamp = nextMonotonicTimestamp(
                    ...binderEntries.map((e) => e.updatedAt)
                );
                const occupied = new Set(binderEntries.map((e) => e.slotIndex));
                const existingCopies = new Set(
                    binderEntries
                        .map((e) => e.collectionEntryId)
                        .filter((id): id is string => id !== null)
                );

                const queuedItems: Array<{
                    id: string;
                    collectionEntryId: string;
                    note?: string | null;
                }> = [];
                const optimisticNew: FrontendBinderEntry[] = [];

                for (const item of items) {
                    if (existingCopies.has(item.collectionEntryId)) continue;
                    const id = crypto.randomUUID();
                    const slotIndex = findNextAvailableSlotIndex(occupied);
                    occupied.add(slotIndex);
                    existingCopies.add(item.collectionEntryId);

                    queuedItems.push({
                        id,
                        collectionEntryId: item.collectionEntryId,
                        note: normalizeOptionalText(item.note)
                    });
                    optimisticNew.push(
                        normalizeBinderEntry({
                            id,
                            binderId,
                            slotIndex,
                            collectionEntryId: item.collectionEntryId,
                            note: normalizeOptionalText(item.note),
                            createdAt: new Date(timestamp),
                            updatedAt: new Date(timestamp)
                        })
                    );
                }

                if (queuedItems.length === 0) return;

                set((state) => ({ entries: [...state.entries, ...optimisticNew] }));

                const mutation: BinderOfflineMutation = {
                    type: 'BULK_ADD_ENTRIES',
                    binderId,
                    items: queuedItems,
                    timestamp
                };

                if (isClientOffline()) {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutation]
                    }));
                    return;
                }

                const ready = await waitForBinderReady(binderId, get);
                if (ready === 'aborted') return;
                if (ready === 'queue') {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutation]
                    }));
                    return;
                }

                try {
                    const result = await trpcClient.binder.bulkAddEntries.mutate({
                        binderId,
                        items: queuedItems
                    });
                    if (result.entries.length > 0) {
                        const serverById = new Map(
                            result.entries.map((e) => [e.id, normalizeBinderEntry(e)])
                        );
                        set((state) => ({
                            entries: state.entries.map((e) => serverById.get(e.id) ?? e)
                        }));
                    }
                } catch (error: any) {
                    if (isClientNetworkError(error)) {
                        set((state) => ({
                            offline_mutations: [...state.offline_mutations, mutation]
                        }));
                    } else {
                        toast.error(error?.message || 'Failed to add cards to binder.');
                        // Revert only the rows this bulk add created so concurrent
                        // successful edits survive (audit B2).
                        set((state) => ({
                            entries: revertEntities(
                                state.entries,
                                previousEntries,
                                queuedItems.map((i) => i.id)
                            )
                        }));
                    }
                }
            },

            moveEntry: async (entryId, targetSlotIndex, swap = true) => {
                const previousEntries = get().entries;
                const entry = previousEntries.find((e) => e.id === entryId);
                if (!entry || entry.slotIndex === targetSlotIndex) return;

                const binderEntries = previousEntries.filter((e) => e.binderId === entry.binderId);
                const occupant = binderEntries.find(
                    (e) => e.slotIndex === targetSlotIndex && e.id !== entry.id
                );

                // Keep clientTimestamp strictly ahead of local entry/occupant updatedAt
                // so slight client/server clock skew never drops an explicit swap.
                const timestamp = nextMonotonicTimestamp(entry.updatedAt, occupant?.updatedAt);

                const occupied = new Set(binderEntries.map((e) => e.slotIndex));
                const nextFreeSlot =
                    occupant && !swap ? findNextAvailableSlotIndex(occupied) : null;

                set((state) => ({
                    entries: state.entries.map((e) => {
                        if (e.id === entry.id) {
                            return { ...e, slotIndex: targetSlotIndex, updatedAt: new Date(timestamp) };
                        }
                        if (occupant && e.id === occupant.id) {
                            return {
                                ...e,
                                slotIndex: swap ? entry.slotIndex : (nextFreeSlot ?? e.slotIndex),
                                updatedAt: new Date(timestamp)
                            };
                        }
                        return e;
                    })
                }));

                const mutation: BinderOfflineMutation = {
                    type: 'MOVE_ENTRY',
                    entryId,
                    targetSlotIndex,
                    swap,
                    timestamp
                };

                if (isClientOffline()) {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutation]
                    }));
                    return;
                }

                const ready = await waitForBinderReady(entry.binderId, get);
                if (ready === 'aborted') return;
                if (ready === 'queue') {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutation]
                    }));
                    return;
                }

                try {
                    const result = await trpcClient.binder.moveEntry.mutate({
                        entryId,
                        targetSlotIndex,
                        swap,
                        clientTimestamp: timestamp
                    });
                    if (result.ignored || result.needsPull) {
                        void get().pullChanges();
                    }
                } catch (error: any) {
                    if (isClientNetworkError(error)) {
                        set((state) => ({
                            offline_mutations: [...state.offline_mutations, mutation]
                        }));
                    } else {
                        toast.error(error?.message || 'Failed to move card slot.');
                        // Revert only the moved entry (and its swap target) so
                        // concurrent successful edits survive (audit B2).
                        set((state) => ({
                            entries: revertEntities(
                                state.entries,
                                previousEntries,
                                occupant ? [entryId, occupant.id] : [entryId]
                            )
                        }));
                        throw error;
                    }
                }
            },

            updateEntry: async (entryId, updates) => {
                const previousEntries = get().entries;
                const entry = previousEntries.find((e) => e.id === entryId);
                if (!entry) return;

                const timestamp = nextMonotonicTimestamp(entry.updatedAt);

                set((state) => ({
                    entries: state.entries.map((e) => {
                        if (e.id !== entryId) return e;
                        if (updates.fulfillWithCollectionEntryId) {
                            return {
                                ...e,
                                collectionEntryId: updates.fulfillWithCollectionEntryId,
                                cardId: null,
                                desiredVariant: null,
                                desiredCondition: null,
                                desiredGradingCompany: null,
                                desiredGrade: null,
                                ...(updates.note !== undefined
                                    ? { note: normalizeOptionalText(updates.note) }
                                    : {}),
                                updatedAt: new Date(timestamp)
                            };
                        }
                        const clearingGrading =
                            updates.desiredCondition !== undefined &&
                            (updates.desiredCondition === null ||
                                updates.desiredCondition === CardCondition.nearMint);
                        return {
                            ...e,
                            ...(updates.note !== undefined
                                ? { note: normalizeOptionalText(updates.note) }
                                : {}),
                            ...(updates.desiredVariant !== undefined
                                ? { desiredVariant: updates.desiredVariant }
                                : {}),
                            ...(updates.desiredCondition !== undefined
                                ? { desiredCondition: updates.desiredCondition }
                                : {}),
                            ...(clearingGrading
                                ? { desiredGradingCompany: null, desiredGrade: null }
                                : {
                                      ...(updates.desiredGradingCompany !== undefined
                                          ? { desiredGradingCompany: updates.desiredGradingCompany }
                                          : {}),
                                      ...(updates.desiredGrade !== undefined
                                          ? { desiredGrade: normalizeOptionalText(updates.desiredGrade) }
                                          : {})
                                  }),
                            updatedAt: new Date(timestamp)
                        };
                    })
                }));

                const mutation: BinderOfflineMutation = {
                    type: 'UPDATE_ENTRY',
                    entryId,
                    payload: updates,
                    timestamp
                };

                if (isClientOffline()) {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutation]
                    }));
                    return;
                }

                const ready = await waitForBinderReady(entry.binderId, get);
                if (ready === 'aborted') return;
                if (ready === 'queue') {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutation]
                    }));
                    return;
                }

                if (updates.fulfillWithCollectionEntryId) {
                    const collectionReady = await collectionCreateBarrier.waitFor(
                        updates.fulfillWithCollectionEntryId
                    );
                    if (collectionReady === 'aborted') {
                        set((state) => ({
                            entries: state.entries.map((e) => (e.id === entryId ? entry : e))
                        }));
                        return;
                    }
                    if (collectionReady === 'queue') {
                        set((state) => ({
                            offline_mutations: [...state.offline_mutations, mutation]
                        }));
                        return;
                    }
                }

                try {
                    const result = await trpcClient.binder.updateEntry.mutate({
                        entryId,
                        ...updates,
                        clientTimestamp: timestamp
                    });
                    if (result.ignored) {
                        void get().pullChanges();
                    } else if (result.entry) {
                        const serverEntry = normalizeBinderEntry(result.entry);
                        set((state) => ({
                            entries: state.entries.map((e) =>
                                e.id === entryId && new Date(e.updatedAt).getTime() <= timestamp
                                    ? serverEntry
                                    : e
                            )
                        }));
                    }
                } catch (error: any) {
                    if (isClientNetworkError(error)) {
                        set((state) => ({
                            offline_mutations: [...state.offline_mutations, mutation]
                        }));
                    } else {
                        toast.error(error?.message || 'Failed to update binder slot.');
                        // Revert only this entry so concurrent successful edits
                        // survive (audit B2).
                        set((state) => ({
                            entries: revertEntities(state.entries, previousEntries, [entryId])
                        }));
                        throw error;
                    }
                }
            },

            removeEntry: async (entryId) => {
                const previousEntries = get().entries;
                const existing = previousEntries.find((e) => e.id === entryId);
                const timestamp = nextMonotonicTimestamp(existing?.updatedAt);

                set((state) => ({
                    entries: state.entries.filter((e) => e.id !== entryId)
                }));

                const mutation: BinderOfflineMutation = {
                    type: 'REMOVE_ENTRY',
                    entryId,
                    timestamp
                };

                if (isClientOffline()) {
                    set((state) => ({
                        offline_mutations: [...state.offline_mutations, mutation]
                    }));
                    return;
                }

                if (existing?.binderId) {
                    const ready = await waitForBinderReady(existing.binderId, get);
                    if (ready === 'aborted') return;
                    if (ready === 'queue') {
                        set((state) => ({
                            offline_mutations: [...state.offline_mutations, mutation]
                        }));
                        return;
                    }
                }

                try {
                    const result = await trpcClient.binder.removeEntry.mutate({
                        entryId,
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
                        toast.error(error?.message || 'Failed to remove card from binder.');
                        // Revert only this entry so concurrent successful edits
                        // survive (audit B2).
                        set((state) => ({
                            entries: revertEntities(state.entries, previousEntries, [entryId])
                        }));
                        throw error;
                    }
                }
            },

            processQueue: async () => {
                if (get().offline_mutations.length === 0) return;

                // Flush sequentially via the shared outbox engine: queue drops
                // are computed against live state so mutations enqueued while a
                // replay is in flight survive (audit B3).
                const { needsPull } = await flushOutbox<BinderOfflineMutation>(
                    () => get(),
                    (partial) => set(partial),
                    async (mutation) => {
                        if (mutation.type === 'CREATE_BINDER') {
                            const created = await trpcClient.binder.createBinder.mutate({
                                id: mutation.id,
                                ...mutation.payload
                            });
                            const normalized = normalizeBinder(created);
                            set((state) => ({
                                binders: state.binders.map((b) =>
                                    b.id === mutation.id ? { ...b, slug: normalized.slug } : b
                                )
                            }));
                            return 'done';
                        }
                        if (mutation.type === 'UPDATE_BINDER') {
                            const res = await trpcClient.binder.updateBinder.mutate({
                                binderId: mutation.binderId,
                                ...mutation.payload,
                                clientTimestamp: mutation.timestamp
                            });
                            return res.ignored ? 'ignored' : 'done';
                        }
                        if (mutation.type === 'DELETE_BINDER') {
                            const res = await trpcClient.binder.deleteBinder.mutate({
                                binderId: mutation.binderId,
                                clientTimestamp: mutation.timestamp
                            });
                            return res.ignored ? 'ignored' : 'done';
                        }
                        if (mutation.type === 'RESIZE_BINDER') {
                            const res = await trpcClient.binder.resizeBinder.mutate({
                                binderId: mutation.binderId,
                                cols: mutation.cols,
                                rows: mutation.rows,
                                mode: mutation.mode,
                                clientTimestamp: mutation.timestamp
                            });
                            return res.ignored ? 'ignored' : 'done';
                        }
                        if (mutation.type === 'ADD_ENTRY') {
                            const res = await trpcClient.binder.addEntry.mutate({
                                id: mutation.id,
                                ...mutation.payload,
                                clientTimestamp: mutation.timestamp
                            });
                            return res.needsPull ? 'ignored' : 'done';
                        }
                        if (mutation.type === 'BULK_ADD_ENTRIES') {
                            await trpcClient.binder.bulkAddEntries.mutate({
                                binderId: mutation.binderId,
                                items: mutation.items
                            });
                            return 'done';
                        }
                        if (mutation.type === 'MOVE_ENTRY') {
                            const res = await trpcClient.binder.moveEntry.mutate({
                                entryId: mutation.entryId,
                                targetSlotIndex: mutation.targetSlotIndex,
                                swap: mutation.swap,
                                clientTimestamp: mutation.timestamp
                            });
                            return res.ignored || res.needsPull ? 'ignored' : 'done';
                        }
                        if (mutation.type === 'UPDATE_ENTRY') {
                            const res = await trpcClient.binder.updateEntry.mutate({
                                entryId: mutation.entryId,
                                ...mutation.payload,
                                clientTimestamp: mutation.timestamp
                            });
                            return res.ignored ? 'ignored' : 'done';
                        }
                        const res = await trpcClient.binder.removeEntry.mutate({
                            entryId: mutation.entryId,
                            clientTimestamp: mutation.timestamp
                        });
                        return res.ignored ? 'ignored' : 'done';
                    },
                    (mutation) => {
                        // A permanently rejected replayed create leaves its
                        // optimistic rows behind — drop the ghosts (audit B4).
                        if (mutation.type === 'CREATE_BINDER') {
                            set((state) => ({
                                binders: state.binders.filter((b) => b.id !== mutation.id),
                                entries: state.entries.filter((e) => e.binderId !== mutation.id),
                                lastOpenedBinderId:
                                    state.lastOpenedBinderId === mutation.id
                                        ? null
                                        : state.lastOpenedBinderId
                            }));
                        } else if (mutation.type === 'ADD_ENTRY') {
                            set((state) => ({
                                entries: state.entries.filter((e) => e.id !== mutation.id)
                            }));
                        } else if (mutation.type === 'BULK_ADD_ENTRIES') {
                            const itemIds = new Set(mutation.items.map((i) => i.id));
                            set((state) => ({
                                entries: state.entries.filter((e) => !itemIds.has(e.id))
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
                const { lastSynced, userId } = get();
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
                    const result = await trpcClient.binder.pullChanges.query({
                        lastSynced: safeCursor
                    });

                    // Guard against sign-out or account switch while pull was in flight
                    if (get().userId !== userId) return;

                    const { binders: changedBinders, entries: changedEntries, timestamp } = result;

                    if (changedBinders.length > 0 || changedEntries.length > 0) {
                        set((state) => {
                            const binderMap = new Map(state.binders.map((b) => [b.id, b]));
                            const deletedBinderIds = new Set<string>();
                            for (const b of changedBinders) {
                                if (b.deletedAt !== null) {
                                    binderMap.delete(b.id);
                                    deletedBinderIds.add(b.id);
                                } else {
                                    binderMap.set(b.id, normalizeBinder(b));
                                }
                            }

                            const entryMap = new Map(state.entries.map((e) => [e.id, e]));
                            if (deletedBinderIds.size > 0) {
                                for (const [id, entry] of entryMap) {
                                    if (deletedBinderIds.has(entry.binderId)) {
                                        entryMap.delete(id);
                                    }
                                }
                            }
                            for (const e of changedEntries) {
                                if (e.deletedAt !== null || !binderMap.has(e.binderId)) {
                                    entryMap.delete(e.id);
                                } else {
                                    entryMap.set(e.id, normalizeBinderEntry(e));
                                }
                            }

                            return {
                                binders: Array.from(binderMap.values()),
                                entries: Array.from(entryMap.values()),
                                lastSynced: Math.max(state.lastSynced ?? 0, timestamp)
                            };
                        });
                    } else if (timestamp > (get().lastSynced ?? 0)) {
                        set((state) => ({
                            lastSynced: Math.max(state.lastSynced ?? 0, timestamp)
                        }));
                    }
                } catch (error) {
                    console.error('[BinderStore] Failed to pull changes:', error);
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
            name: 'binder-data-storage',
            storage: indexedDbStorage,
            partialize: (state): PersistedState => ({
                userId: state.userId,
                binders: state.binders,
                entries: state.entries,
                lastSynced: state.lastSynced,
                offline_mutations: state.offline_mutations
            }),
            onRehydrateStorage: () => (state) => {
                if (!state) return;

                const hasCardRemap =
                    (state.binders ?? []).some(
                        (b) => b.coverCardId && Boolean(cardIdRedirects[b.coverCardId])
                    ) ||
                    (state.entries ?? []).some(
                        (e) => e.cardId && Boolean(cardIdRedirects[e.cardId])
                    ) ||
                    (state.offline_mutations ?? []).some(
                        (m) =>
                            m.type === 'ADD_ENTRY' &&
                            m.payload.cardId &&
                            Boolean(cardIdRedirects[m.payload.cardId])
                    );

                if (hasCardRemap) {
                    useBinderStore.setState({
                        binders: (state.binders ?? []).map((b) =>
                            b.coverCardId && cardIdRedirects[b.coverCardId]
                                ? { ...b, coverCardId: cardIdRedirects[b.coverCardId] }
                                : b
                        ),
                        entries: (state.entries ?? []).map((e) =>
                            e.cardId && cardIdRedirects[e.cardId]
                                ? { ...e, cardId: cardIdRedirects[e.cardId] }
                                : e
                        ),
                        offline_mutations: (state.offline_mutations ?? []).map((m) =>
                            m.type === 'ADD_ENTRY' &&
                            m.payload.cardId &&
                            cardIdRedirects[m.payload.cardId]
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
                    (state.binders?.length ?? 0) > 0 ||
                    (state.entries?.length ?? 0) > 0
                ) {
                    useBinderStore.setState({ status: 'ready_from_cache' });
                }
            }
        }
    )
);

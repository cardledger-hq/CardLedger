import { create } from 'zustand/react';
import { persist, PersistStorage, StorageValue } from 'zustand/middleware';
import { get, set, del } from 'idb-keyval';
import { ProfileSectionVisibility } from '@/prisma/generated/enums';
import { trpcClient } from '@/src/utils/trpc';
import { toast } from 'sonner';
import {
    CardArtCrop,
    MAX_SHOWCASE_SLOTS,
    normalizeAndValidateSocialHandles,
    normalizeBio,
    normalizeCardArtCrop,
    parseStoredSocialHandles,
    SocialHandles
} from '@/src/shared-types/profile';

let isPulling = false;
let pendingPull = false;

export interface FrontendUserProfile {
    id: string;
    name: string | null;
    image: string | null;
    username: string | null;
    displayUsername: string | null;
    usernameUpdatedAt: Date | null;
    bio: string | null;
    socialHandles: SocialHandles;
    isProfilePublic: boolean;
    wishlistVisibility: ProfileSectionVisibility;
    tradeListVisibility: ProfileSectionVisibility;
    portfolioVisibility: ProfileSectionVisibility;
    showPortfolioCostBasis: boolean;
    avatarCardId: string | null;
    avatarCrop: CardArtCrop | null;
    showcaseBinderId: string | null;
    updatedAt: Date;
    createdAt: Date;
}

export interface FrontendShowcaseCard {
    id: string;
    slotIndex: number;
    collectionEntryId: string;
    updatedAt: Date;
}

export interface UpdateProfileDisplayInput {
    bio?: string | null;
    socialHandles?: SocialHandles | null;
    avatarCardId?: string | null;
    avatarCrop?: CardArtCrop | null;
    showcaseBinderId?: string | null;
}

export interface UpdatePrivacySettingsInput {
    isProfilePublic?: boolean;
    wishlistVisibility?: ProfileSectionVisibility;
    tradeListVisibility?: ProfileSectionVisibility;
    portfolioVisibility?: ProfileSectionVisibility;
    showPortfolioCostBasis?: boolean;
}

export interface ShowcaseSlotInput {
    slotIndex: number;
    collectionEntryId: string;
}

export type ProfileOfflineMutation =
    | { type: 'UPDATE_DISPLAY'; payload: UpdateProfileDisplayInput; timestamp: number }
    | { type: 'SET_SHOWCASE_SLOTS'; slots: ShowcaseSlotInput[]; timestamp: number };

type PersistedState = {
    userId: string | null;
    profile: FrontendUserProfile | null;
    showcaseCards: FrontendShowcaseCard[];
    lastSynced: number | null;
    offline_mutations: ProfileOfflineMutation[];
};

function toDateOrNow(value: Date | string | null | undefined): Date {
    if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
    if (typeof value === 'string') {
        const parsed = new Date(value);
        if (!Number.isNaN(parsed.getTime())) return parsed;
    }
    return new Date();
}

function toNullableDate(value: Date | string | null | undefined): Date | null {
    if (!value) return null;
    if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
    if (typeof value === 'string') {
        const parsed = new Date(value);
        if (!Number.isNaN(parsed.getTime())) return parsed;
    }
    return null;
}

function normalizeProfile(raw: Partial<FrontendUserProfile> & { id: string }): FrontendUserProfile {
    return {
        id: raw.id,
        name: raw.name ?? null,
        image: raw.image ?? null,
        username: raw.username ?? null,
        displayUsername: raw.displayUsername ?? null,
        usernameUpdatedAt: toNullableDate(raw.usernameUpdatedAt),
        bio: raw.bio ?? null,
        socialHandles: parseStoredSocialHandles(raw.socialHandles),
        isProfilePublic: raw.isProfilePublic ?? true,
        wishlistVisibility: raw.wishlistVisibility ?? ProfileSectionVisibility.INHERIT_PROFILE,
        tradeListVisibility: raw.tradeListVisibility ?? ProfileSectionVisibility.INHERIT_PROFILE,
        portfolioVisibility: raw.portfolioVisibility ?? ProfileSectionVisibility.INHERIT_PROFILE,
        showPortfolioCostBasis: Boolean(raw.showPortfolioCostBasis),
        avatarCardId: raw.avatarCardId ?? null,
        avatarCrop: normalizeCardArtCrop(raw.avatarCrop),
        showcaseBinderId: raw.showcaseBinderId ?? null,
        updatedAt: toDateOrNow(raw.updatedAt),
        createdAt: toDateOrNow(raw.createdAt)
    };
}

function normalizeShowcaseCards(
    cards: Array<{
        id: string;
        slotIndex: number;
        collectionEntryId: string;
        updatedAt?: Date | string;
    }>
): FrontendShowcaseCard[] {
    return cards
        .map((c) => ({
            id: c.id,
            slotIndex: c.slotIndex,
            collectionEntryId: c.collectionEntryId,
            updatedAt: toDateOrNow(c.updatedAt)
        }))
        .sort((a, b) => a.slotIndex - b.slotIndex);
}

function isClientNetworkError(error: unknown): boolean {
    const err = error as {
        data?: { code?: string; httpStatus?: number };
        message?: string;
        name?: string;
    };
    const code = err?.data?.code;
    if (
        code === 'BAD_REQUEST' ||
        code === 'NOT_FOUND' ||
        code === 'UNAUTHORIZED' ||
        code === 'FORBIDDEN' ||
        code === 'CONFLICT' ||
        code === 'TOO_MANY_REQUESTS'
    ) {
        return false;
    }
    return (
        code === 'FETCH_ERROR' ||
        code === 'CLIENT_OFFLINE' ||
        Boolean(err?.message?.toLowerCase().includes('fetch')) ||
        Boolean(err?.message?.toLowerCase().includes('network')) ||
        (err?.name === 'TRPCClientError' && !err?.data?.httpStatus) ||
        (typeof navigator !== 'undefined' && !navigator.onLine)
    );
}

function nextMonotonicTimestamp(existing?: Date | string | null): number {
    const now = Date.now();
    if (!existing) return now;
    const prev = existing instanceof Date ? existing.getTime() : new Date(existing).getTime();
    return Number.isFinite(prev) ? Math.max(now, prev + 1) : now;
}

function enqueueCoalescedMutation(
    queue: ProfileOfflineMutation[],
    incoming: ProfileOfflineMutation
): ProfileOfflineMutation[] {
    if (incoming.type === 'UPDATE_DISPLAY') {
        const last = queue[queue.length - 1];
        if (last && last.type === 'UPDATE_DISPLAY') {
            const merged: ProfileOfflineMutation = {
                type: 'UPDATE_DISPLAY',
                payload: { ...last.payload, ...incoming.payload },
                timestamp: incoming.timestamp
            };
            return [...queue.slice(0, -1), merged];
        }
        return [...queue, incoming];
    }

    // SET_SHOWCASE_SLOTS always replaces the entire 0..3 slot set, so keep only the newest
    const withoutPrevSlots = queue.filter((m) => m.type !== 'SET_SHOWCASE_SLOTS');
    return [...withoutPrevSlots, incoming];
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

export type ProfileStoreState = PersistedState & {
    status: 'idle' | 'loading' | 'ready_from_cache' | 'ready_from_network' | 'error';
    initialize: (userId: string) => Promise<void>;
    updateDisplay: (updates: UpdateProfileDisplayInput) => Promise<boolean>;
    setShowcaseSlots: (slots: ShowcaseSlotInput[]) => Promise<boolean>;
    claimOrUpdateUsername: (username: string) => Promise<{ ok: boolean; error?: string }>;
    updatePrivacy: (
        updates: UpdatePrivacySettingsInput
    ) => Promise<{ ok: boolean; error?: string }>;
    removeShowcaseEntryLocally: (collectionEntryId: string) => void;
    clearShowcaseBinderLocally: (binderId: string) => void;
    clearStore: () => void;
    processQueue: () => Promise<void>;
    pullChanges: () => Promise<void>;
};

export const useProfileStore = create<ProfileStoreState>()(
    persist(
        (set, get) => ({
            userId: null,
            profile: null,
            showcaseCards: [],
            lastSynced: null,
            offline_mutations: [],
            status: 'idle',

            clearStore: () => {
                set({
                    userId: null,
                    profile: null,
                    showcaseCards: [],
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
                        profile: null,
                        showcaseCards: [],
                        lastSynced: null,
                        offline_mutations: [],
                        status: 'loading'
                    });
                } else if (get().profile) {
                    set({ status: 'ready_from_cache' });
                } else if (get().status !== 'loading' && !get().status.startsWith('ready')) {
                    set({ status: 'loading' });
                }

                // Never overwrite unsynced local display/showcase mutations before outbox flushes
                if (get().offline_mutations.length > 0 && cachedUserId === userId) {
                    set({ userId, status: 'ready_from_cache' });
                    return;
                }

                try {
                    const result = await trpcClient.profile.getMyProfile.query();
                    const { profile, showcaseCards, lastModified } = result;

                    const cachedTimestamp = get().lastSynced;
                    if (
                        cachedTimestamp &&
                        cachedTimestamp >= lastModified &&
                        get().profile !== null &&
                        get().offline_mutations.length === 0
                    ) {
                        set({ userId, status: 'ready_from_network' });
                        return;
                    }

                    set({
                        userId,
                        profile: normalizeProfile(profile),
                        showcaseCards: normalizeShowcaseCards(showcaseCards),
                        lastSynced: lastModified,
                        status: 'ready_from_network'
                    });
                } catch {
                    if (get().profile) {
                        set({ status: 'ready_from_cache' });
                    } else {
                        set({ status: 'error' });
                    }
                }
            },

            updateDisplay: async (updates) => {
                const currentProfile = get().profile;
                if (!currentProfile) {
                    toast.error('Profile is still loading.');
                    return false;
                }

                const cleanPayload: UpdateProfileDisplayInput = {};

                if (updates.bio !== undefined) {
                    const check = normalizeBio(updates.bio);
                    if (!check.ok) {
                        toast.error(check.error);
                        return false;
                    }
                    cleanPayload.bio = check.value;
                }

                if (updates.socialHandles !== undefined) {
                    const check = normalizeAndValidateSocialHandles(updates.socialHandles);
                    if (!check.ok) {
                        toast.error(check.error);
                        return false;
                    }
                    cleanPayload.socialHandles = check.value;
                }

                if (updates.avatarCardId !== undefined) {
                    cleanPayload.avatarCardId = updates.avatarCardId;
                    if (updates.avatarCardId === null) {
                        cleanPayload.avatarCrop = null;
                    }
                }

                if (updates.avatarCrop !== undefined && cleanPayload.avatarCardId !== null) {
                    cleanPayload.avatarCrop = normalizeCardArtCrop(updates.avatarCrop);
                }

                if (updates.showcaseBinderId !== undefined) {
                    cleanPayload.showcaseBinderId = updates.showcaseBinderId;
                }

                const previousProfile = currentProfile;
                const timestamp = nextMonotonicTimestamp(currentProfile.updatedAt);

                const optimisticProfile: FrontendUserProfile = {
                    ...currentProfile,
                    ...(cleanPayload.bio !== undefined ? { bio: cleanPayload.bio } : {}),
                    ...(cleanPayload.socialHandles !== undefined
                        ? { socialHandles: cleanPayload.socialHandles ?? {} }
                        : {}),
                    ...(cleanPayload.avatarCardId !== undefined
                        ? { avatarCardId: cleanPayload.avatarCardId }
                        : {}),
                    ...(cleanPayload.avatarCrop !== undefined
                        ? { avatarCrop: cleanPayload.avatarCrop }
                        : {}),
                    ...(cleanPayload.showcaseBinderId !== undefined
                        ? { showcaseBinderId: cleanPayload.showcaseBinderId }
                        : {}),
                    updatedAt: new Date(timestamp)
                };

                set({ profile: optimisticProfile });

                const mutation: ProfileOfflineMutation = {
                    type: 'UPDATE_DISPLAY',
                    payload: cleanPayload,
                    timestamp
                };

                if (typeof navigator !== 'undefined' && !navigator.onLine) {
                    set((state) => ({
                        offline_mutations: enqueueCoalescedMutation(
                            state.offline_mutations,
                            mutation
                        )
                    }));
                    return true;
                }

                try {
                    const result = await trpcClient.profile.updateProfileDisplay.mutate({
                        ...cleanPayload,
                        clientTimestamp: timestamp
                    });
                    if (result.profile) {
                        const normalized = normalizeProfile(result.profile);
                        set((state) => ({
                            profile: normalized,
                            status: 'ready_from_network',
                            lastSynced: Math.max(
                                state.lastSynced ?? 0,
                                normalized.updatedAt.getTime()
                            )
                        }));
                    }
                    return true;
                } catch (error: unknown) {
                    if (isClientNetworkError(error)) {
                        set((state) => ({
                            offline_mutations: enqueueCoalescedMutation(
                                state.offline_mutations,
                                mutation
                            )
                        }));
                        return true;
                    }
                    const message = (error as { message?: string })?.message;
                    toast.error(message || 'Failed to update profile.');
                    set({ profile: previousProfile });
                    return false;
                }
            },

            setShowcaseSlots: async (slots) => {
                const seenSlots = new Set<number>();
                const seenEntries = new Set<string>();
                for (const slot of slots) {
                    if (
                        !Number.isInteger(slot.slotIndex) ||
                        slot.slotIndex < 0 ||
                        slot.slotIndex >= MAX_SHOWCASE_SLOTS ||
                        seenSlots.has(slot.slotIndex)
                    ) {
                        toast.error('Invalid showcase slot configuration.');
                        return false;
                    }
                    if (seenEntries.has(slot.collectionEntryId)) {
                        toast.error('Each copy can only appear once in your showcase.');
                        return false;
                    }
                    seenSlots.add(slot.slotIndex);
                    seenEntries.add(slot.collectionEntryId);
                }

                const previousCards = get().showcaseCards;
                const maxExisting = previousCards.reduce(
                    (max, c) => (c.updatedAt.getTime() > max ? c.updatedAt.getTime() : max),
                    0
                );
                const timestamp = nextMonotonicTimestamp(
                    maxExisting > 0 ? new Date(maxExisting) : null
                );

                const optimisticCards: FrontendShowcaseCard[] = [...slots]
                    .sort((a, b) => a.slotIndex - b.slotIndex)
                    .map((s) => ({
                        id: `temp-slot-${s.slotIndex}-${s.collectionEntryId}`,
                        slotIndex: s.slotIndex,
                        collectionEntryId: s.collectionEntryId,
                        updatedAt: new Date(timestamp)
                    }));

                set({ showcaseCards: optimisticCards });

                const mutation: ProfileOfflineMutation = {
                    type: 'SET_SHOWCASE_SLOTS',
                    slots: [...slots].sort((a, b) => a.slotIndex - b.slotIndex),
                    timestamp
                };

                if (typeof navigator !== 'undefined' && !navigator.onLine) {
                    set((state) => ({
                        offline_mutations: enqueueCoalescedMutation(
                            state.offline_mutations,
                            mutation
                        )
                    }));
                    return true;
                }

                try {
                    const result = await trpcClient.profile.setShowcaseSlots.mutate({
                        slots: mutation.slots,
                        clientTimestamp: timestamp
                    });
                    const normalized = normalizeShowcaseCards(result.showcaseCards);
                    const newestTs = normalized.reduce(
                        (max, c) => Math.max(max, c.updatedAt.getTime()),
                        0
                    );
                    const syncedTs = Math.max(result.lastModified ?? 0, newestTs, timestamp);
                    set((state) => ({
                        showcaseCards: normalized,
                        lastSynced: Math.max(state.lastSynced ?? 0, syncedTs),
                        ...(state.profile && syncedTs > state.profile.updatedAt.getTime()
                            ? {
                                  profile: {
                                      ...state.profile,
                                      updatedAt: new Date(syncedTs)
                                  }
                              }
                            : {})
                    }));
                    return true;
                } catch (error: unknown) {
                    if (isClientNetworkError(error)) {
                        set((state) => ({
                            offline_mutations: enqueueCoalescedMutation(
                                state.offline_mutations,
                                mutation
                            )
                        }));
                        return true;
                    }
                    const message = (error as { message?: string })?.message;
                    toast.error(message || 'Failed to update showcase cards.');
                    set({ showcaseCards: previousCards });
                    return false;
                }
            },

            claimOrUpdateUsername: async (username) => {
                if (typeof navigator !== 'undefined' && !navigator.onLine) {
                    const message = 'Changing your @username requires an internet connection.';
                    toast.error(message);
                    return { ok: false, error: message };
                }

                try {
                    const result = await trpcClient.profile.claimOrUpdateUsername.mutate({
                        username
                    });
                    const normalized = normalizeProfile(result.profile);
                    set((state) => ({
                        profile: normalized,
                        status: 'ready_from_network',
                        lastSynced: Math.max(
                            state.lastSynced ?? 0,
                            normalized.updatedAt.getTime()
                        )
                    }));
                    return { ok: true };
                } catch (error: unknown) {
                    const message =
                        (error as { message?: string })?.message || 'Could not update username.';
                    toast.error(message);
                    return { ok: false, error: message };
                }
            },

            updatePrivacy: async (updates) => {
                if (typeof navigator !== 'undefined' && !navigator.onLine) {
                    const message = 'Privacy settings require an internet connection to apply.';
                    toast.error(message);
                    return { ok: false, error: message };
                }

                try {
                    const result = await trpcClient.profile.updatePrivacySettings.mutate(updates);
                    const normalized = normalizeProfile(result.profile);
                    set((state) => ({
                        profile: normalized,
                        status: 'ready_from_network',
                        lastSynced: Math.max(
                            state.lastSynced ?? 0,
                            normalized.updatedAt.getTime()
                        )
                    }));
                    return { ok: true };
                } catch (error: unknown) {
                    const message =
                        (error as { message?: string })?.message ||
                        'Could not update privacy settings.';
                    toast.error(message);
                    return { ok: false, error: message };
                }
            },

            removeShowcaseEntryLocally: (collectionEntryId) => {
                set((state) => ({
                    showcaseCards: state.showcaseCards.filter(
                        (c) => c.collectionEntryId !== collectionEntryId
                    )
                }));
            },

            clearShowcaseBinderLocally: (binderId) => {
                set((state) => {
                    if (!state.profile || state.profile.showcaseBinderId !== binderId) {
                        return state;
                    }
                    return {
                        profile: {
                            ...state.profile,
                            showcaseBinderId: null
                        }
                    };
                });
            },

            processQueue: async () => {
                const { offline_mutations } = get();
                if (offline_mutations.length === 0) return;
                if (typeof navigator !== 'undefined' && !navigator.onLine) return;

                let remaining = [...offline_mutations];
                let shouldPull = false;

                for (const mutation of offline_mutations) {
                    try {
                        if (mutation.type === 'UPDATE_DISPLAY') {
                            const result = await trpcClient.profile.updateProfileDisplay.mutate({
                                ...mutation.payload,
                                clientTimestamp: mutation.timestamp
                            });
                            if (result.ignored) {
                                shouldPull = true;
                            } else if (result.profile) {
                                const normalized = normalizeProfile(result.profile);
                                set((state) => ({
                                    profile: normalized,
                                    lastSynced: Math.max(
                                        state.lastSynced ?? 0,
                                        normalized.updatedAt.getTime()
                                    )
                                }));
                            }
                        } else if (mutation.type === 'SET_SHOWCASE_SLOTS') {
                            const result = await trpcClient.profile.setShowcaseSlots.mutate({
                                slots: mutation.slots,
                                clientTimestamp: mutation.timestamp
                            });
                            if (result.ignored) {
                                shouldPull = true;
                            } else {
                                const normalized = normalizeShowcaseCards(result.showcaseCards);
                                const syncedTs = Math.max(
                                    result.lastModified ?? 0,
                                    mutation.timestamp
                                );
                                set((state) => ({
                                    showcaseCards: normalized,
                                    lastSynced: Math.max(state.lastSynced ?? 0, syncedTs),
                                    ...(state.profile &&
                                    syncedTs > state.profile.updatedAt.getTime()
                                        ? {
                                              profile: {
                                                  ...state.profile,
                                                  updatedAt: new Date(syncedTs)
                                              }
                                          }
                                        : {})
                                }));
                            }
                        }

                        remaining = remaining.filter((m) => m !== mutation);
                        set({ offline_mutations: remaining });
                    } catch (error: unknown) {
                        if (isClientNetworkError(error)) {
                            break;
                        }
                        // Drop permanent 4xx rejections so the queue cannot stall forever
                        remaining = remaining.filter((m) => m !== mutation);
                        set({ offline_mutations: remaining });
                        shouldPull = true;
                    }
                }

                if (shouldPull && get().offline_mutations.length === 0) {
                    await get().pullChanges();
                }
            },

            pullChanges: async () => {
                if (isPulling) {
                    pendingPull = true;
                    return;
                }
                const lastSynced = get().lastSynced;
                if (!lastSynced) return;
                if (get().offline_mutations.length > 0) return;

                isPulling = true;
                try {
                    const result = await trpcClient.profile.pullChanges.query({ lastSynced });
                    if (result.changed && result.profile) {
                        set({
                            profile: normalizeProfile(result.profile),
                            showcaseCards: normalizeShowcaseCards(result.showcaseCards),
                            lastSynced: result.timestamp,
                            status: 'ready_from_network'
                        });
                    }
                } catch {
                    // Best-effort sync; keep cached state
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
            name: 'cardledger-profile-storage',
            storage: indexedDbStorage,
            partialize: (state) => ({
                userId: state.userId,
                profile: state.profile,
                showcaseCards: state.showcaseCards,
                lastSynced: state.lastSynced,
                offline_mutations: state.offline_mutations
            })
        }
    )
);

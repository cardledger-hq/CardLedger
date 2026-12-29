'use client';

import { useAuthSession } from '@/src/providers/SessionProvider';
import { useEffect } from 'react';
import { useCollectionStore } from '../lib/store/collectionStore';
import { useBinderStore } from '../lib/store/binderStore';
import { useWishlistStore } from '../lib/store/wishlistStore';
import { useProfileStore } from '../lib/store/profileStore';
import { trpc, trpcClient } from '../utils/trpc';

const BASE_RECONNECT_DELAY_MS = 1000;
const MAX_RECONNECT_DELAY_MS = 30000;
const ACTIVITY_PING_INTERVAL_MS = 30 * 60 * 1000; // Refresh lastSeenAt at most every 30 min while visible
const ACTIVITY_ROLLOVER_CHECK_MS = 15 * 60 * 1000;

// Purely in-memory throttle (zero cookies / localStorage / sessionStorage)
const lastActivityPingByUser = new Map<string, { dayKey: string; at: number }>();

function getUtcDayKey(date: Date): string {
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, '0');
    const d = String(date.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export function CollectionDataInitializer() {
    const { data: session } = useAuthSession();
    const initializeCollection = useCollectionStore((state) => state.initialize);
    const initializeBinders = useBinderStore((state) => state.initialize);
    const initializeWishlist = useWishlistStore((state) => state.initialize);
    const initializeProfile = useProfileStore((state) => state.initialize);
    const utils = trpc.useUtils();

    // Initialize local-first user stores (collection, binders, wishlist, profile) and flush
    // any persisted offline mutations in strict dependency order: collection -> binders & wishlist -> profile.
    useEffect(() => {
        const userId = session?.user?.id;
        if (!userId) return;

        let cancelled = false;
        const bootstrap = async () => {
            if (typeof navigator !== 'undefined' && navigator.onLine) {
                await useCollectionStore.getState().processQueue();
                if (cancelled) return;
                await Promise.all([
                    useBinderStore.getState().processQueue(),
                    useWishlistStore.getState().processQueue()
                ]);
                if (cancelled) return;
                await useProfileStore.getState().processQueue();
                if (cancelled) return;
            }
            await Promise.all([
                initializeCollection(userId),
                initializeBinders(userId),
                initializeWishlist(userId),
                initializeProfile(userId)
            ]);
        };

        void bootstrap();
        return () => {
            cancelled = true;
        };
    }, [
        session?.user?.id,
        initializeCollection,
        initializeBinders,
        initializeWishlist,
        initializeProfile
    ]);

    // Authenticated real-time SSE listener with fresh-token reconnect
    useEffect(() => {
        const userId = session?.user?.id;
        if (!userId) return;

        const syncBaseUrl = (
            process.env.NEXT_PUBLIC_SYNC_URL || 'https://sync.cardledger.io'
        ).replace(/\/$/, '');

        let isCancelled = false;
        let isConnecting = false;
        let eventSource: EventSource | null = null;
        let syncTimeout: ReturnType<typeof setTimeout> | null = null;
        let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
        let retryAttempt = 0;

        const closeEventSource = () => {
            if (eventSource) {
                eventSource.close();
                eventSource = null;
            }
        };

        const clearReconnectTimer = () => {
            if (reconnectTimeout) {
                clearTimeout(reconnectTimeout);
                reconnectTimeout = null;
            }
        };

        const scheduleReconnect = () => {
            if (isCancelled || reconnectTimeout) return;
            if (typeof navigator !== 'undefined' && !navigator.onLine) {
                // Wait for the window `online` event rather than spinning retries offline
                return;
            }

            const expDelay = Math.min(
                MAX_RECONNECT_DELAY_MS,
                BASE_RECONNECT_DELAY_MS * 2 ** retryAttempt
            );
            const jitter = Math.floor(Math.random() * 500);
            retryAttempt = Math.min(retryAttempt + 1, 6);

            reconnectTimeout = setTimeout(() => {
                reconnectTimeout = null;
                void connect();
            }, expDelay + jitter);
        };

        const connect = async () => {
            if (isCancelled || isConnecting || eventSource) return;
            if (typeof navigator !== 'undefined' && !navigator.onLine) return;

            isConnecting = true;
            try {
                const { token } = await trpcClient.collection.getSyncToken.query();
                if (isCancelled) return;

                const syncUrl = `${syncBaseUrl}/stream?token=${encodeURIComponent(token)}`;
                const es = new EventSource(syncUrl);
                eventSource = es;

                es.onopen = () => {
                    retryAttempt = 0;
                };

                es.onmessage = (event) => {
                    try {
                        const data = JSON.parse(event.data);
                        if (data.type === 'SYNC_REQUIRED') {
                            if (syncTimeout) clearTimeout(syncTimeout);

                            // Wait 150ms for the user to finish clicking, then pull deltas across all user stores
                            syncTimeout = setTimeout(() => {
                                void useCollectionStore.getState().pullChanges();
                                void useBinderStore.getState().pullChanges();
                                void useWishlistStore.getState().pullChanges();
                                void useProfileStore.getState().pullChanges();
                                utils.collection.getPortfolioHistory.invalidate();
                            }, 150);
                        }
                    } catch {
                        // Ignore malformed non-JSON SSE frames
                    }
                };

                es.onerror = () => {
                    // Close immediately so native EventSource never loops retrying an expired ?token= URL.
                    // Instead, mint a fresh short-lived token after exponential backoff.
                    if (eventSource === es) {
                        closeEventSource();
                    } else {
                        es.close();
                    }
                    scheduleReconnect();
                };
            } catch (error: unknown) {
                const code = (error as { data?: { code?: string } })?.data?.code;
                if (code === 'UNAUTHORIZED') {
                    // Session expired or user logged out; stop reconnecting
                    return;
                }
                scheduleReconnect();
            } finally {
                isConnecting = false;
            }
        };

        const handleOnline = () => {
            if (isCancelled) return;
            if (!eventSource && !isConnecting) {
                retryAttempt = 0;
                clearReconnectTimer();
                void connect();
            }
        };

        const handleVisibilityChange = () => {
            if (isCancelled || document.visibilityState !== 'visible') return;
            if (eventSource && eventSource.readyState === EventSource.CLOSED) {
                closeEventSource();
            }
            if (!eventSource && !isConnecting) {
                retryAttempt = 0;
                clearReconnectTimer();
                void connect();
            }
        };

        window.addEventListener('online', handleOnline);
        document.addEventListener('visibilitychange', handleVisibilityChange);

        void connect();

        return () => {
            isCancelled = true;
            window.removeEventListener('online', handleOnline);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            if (syncTimeout) clearTimeout(syncTimeout);
            clearReconnectTimer();
            closeEventSource();
        };
    }, [session?.user?.id, utils]);

    // First-party authenticated daily activity heartbeat (only while tab is visible & online)
    useEffect(() => {
        const userId = session?.user?.id;
        if (!userId) return;

        let cancelled = false;
        let inFlight = false;

        const maybePingActivity = async () => {
            if (cancelled || inFlight) return;
            if (typeof navigator !== 'undefined' && !navigator.onLine) return;
            if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;

            const now = new Date();
            const nowMs = now.getTime();
            const dayKey = getUtcDayKey(now);
            const prev = lastActivityPingByUser.get(userId);

            if (
                prev &&
                prev.dayKey === dayKey &&
                nowMs - prev.at < ACTIVITY_PING_INTERVAL_MS
            ) {
                return;
            }

            inFlight = true;
            try {
                await trpcClient.activity.ping.mutate();
                if (!cancelled) {
                    lastActivityPingByUser.set(userId, { dayKey, at: Date.now() });
                }
            } catch {
                // Best-effort heartbeat; retry on next visibility/online event
            } finally {
                inFlight = false;
            }
        };

        const handleVisible = () => {
            if (document.visibilityState === 'visible') {
                void maybePingActivity();
            }
        };

        const handleOnline = () => {
            void maybePingActivity();
        };

        void maybePingActivity();
        window.addEventListener('online', handleOnline);
        document.addEventListener('visibilitychange', handleVisible);
        const rolloverTimer = setInterval(() => {
            void maybePingActivity();
        }, ACTIVITY_ROLLOVER_CHECK_MS);

        return () => {
            cancelled = true;
            window.removeEventListener('online', handleOnline);
            document.removeEventListener('visibilitychange', handleVisible);
            clearInterval(rolloverTimer);
        };
    }, [session?.user?.id]);

    return null;
}

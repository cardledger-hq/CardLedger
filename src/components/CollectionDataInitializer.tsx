'use client';

import { useAuthSession } from '@/src/providers/SessionProvider';
import { useEffect } from 'react';
import { useCollectionStore } from '../lib/store/collectionStore';
import { trpc, trpcClient } from '../utils/trpc';

const BASE_RECONNECT_DELAY_MS = 1000;
const MAX_RECONNECT_DELAY_MS = 30000;

export function CollectionDataInitializer() {
    const { data: session } = useAuthSession();
    const initialize = useCollectionStore((state) => state.initialize);
    const utils = trpc.useUtils();

    // Initialize collection
    useEffect(() => {
        if (session?.user?.id) {
            initialize(session.user.id);
        }
    }, [session?.user?.id, initialize]);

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

                            // Wait 150ms for the user to finish clicking, then pull data into local DB
                            syncTimeout = setTimeout(() => {
                                useCollectionStore.getState().pullChanges();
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

    return null;
}

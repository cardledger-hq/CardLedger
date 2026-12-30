import type { PersistStorage, StorageValue } from 'zustand/middleware';
import { del, get, set } from 'idb-keyval';

/**
 * Creates a typed Zustand `PersistStorage` backed by IndexedDB via `idb-keyval`.
 * Shared across all offline-first Zustand stores.
 */
export function createIndexedDbStorage<T>(): PersistStorage<T> {
    return {
        getItem: async (name: string) => (await get(name)) || null,
        setItem: async (name: string, value: StorageValue<T>) => {
            await set(name, value);
        },
        removeItem: async (name: string) => {
            await del(name);
        }
    };
}

const NON_NETWORK_TRPC_CODES = new Set([
    'BAD_REQUEST',
    'NOT_FOUND',
    'UNAUTHORIZED',
    'FORBIDDEN',
    'CONFLICT',
    'TOO_MANY_REQUESTS'
]);

/**
 * Classifies whether a tRPC mutation failure was caused by offline / transport
 * failure (should enqueue in `offline_mutations`) vs a server 4xx rejection
 * (should roll back optimistic state and surface the error).
 */
export function isClientNetworkError(error: unknown): boolean {
    const err = error as {
        data?: { code?: string; httpStatus?: number };
        message?: string;
        name?: string;
    };
    const code = err?.data?.code;
    if (code && NON_NETWORK_TRPC_CODES.has(code)) {
        return false;
    }
    const msg = err?.message?.toLowerCase() ?? '';
    return (
        code === 'FETCH_ERROR' ||
        code === 'CLIENT_OFFLINE' ||
        msg.includes('fetch') ||
        msg.includes('network') ||
        (err?.name === 'TRPCClientError' && !err?.data?.httpStatus) ||
        (typeof navigator !== 'undefined' && !navigator.onLine)
    );
}

/**
 * Returns a monotonic millisecond timestamp guaranteed to sit strictly after
 * `Date.now()` and any supplied existing record timestamps (prevents clock skew
 * from causing LWW server guards to ignore fresh client edits).
 */
export function nextMonotonicTimestamp(
    ...existingTimestamps: Array<Date | string | null | undefined>
): number {
    let maxExisting = 0;
    for (const raw of existingTimestamps) {
        if (!raw) continue;
        const ms = raw instanceof Date ? raw.getTime() : new Date(raw).getTime();
        if (Number.isFinite(ms) && ms > maxExisting) {
            maxExisting = ms;
        }
    }
    return Math.max(Date.now(), maxExisting + 1);
}

export function toDateOrNow(value: Date | string | null | undefined): Date {
    if (!value) return new Date();
    const d = value instanceof Date ? value : new Date(value);
    return Number.isNaN(d.getTime()) ? new Date() : d;
}

export function toNullableDate(value: Date | string | null | undefined): Date | null {
    if (!value) return null;
    const d = value instanceof Date ? value : new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
}

export type PendingCreateOutcome = 'synced' | 'queued' | 'failed';
export type BarrierResult = 'ready' | 'queue' | 'aborted';

export interface PendingCreateBarrier {
    register: (id: string, promise: Promise<PendingCreateOutcome>) => void;
    hasPending: () => boolean;
    waitFor: (id: string, isQueuedLocally?: () => boolean) => Promise<BarrierResult>;
}

/**
 * Coordinates optimistic creates with rapid follow-up mutations so UI returns in
 * 0ms while dependent network requests wait for the parent row to land in Postgres.
 */
export function createPendingCreateBarrier(): PendingCreateBarrier {
    const inflight = new Map<string, Promise<PendingCreateOutcome>>();
    return {
        register(id, promise) {
            inflight.set(id, promise);
            void promise.finally(() => {
                if (inflight.get(id) === promise) {
                    inflight.delete(id);
                }
            });
        },
        hasPending() {
            return inflight.size > 0;
        },
        async waitFor(id, isQueuedLocally) {
            const pending = inflight.get(id);
            if (pending) {
                const outcome = await pending;
                if (outcome === 'failed') return 'aborted';
                if (outcome === 'queued') return 'queue';
            }
            if (isQueuedLocally?.()) {
                return 'queue';
            }
            return 'ready';
        }
    };
}

/** Cross-store barrier so binder slot syncs wait on in-flight collection creates without circular imports. */
export const collectionCreateBarrier = createPendingCreateBarrier();

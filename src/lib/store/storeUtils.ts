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
    'CONFLICT'
]);

/**
 * Classifies whether a tRPC mutation failure should be retried later (offline
 * / transport failure, or transient 5xx server errors — enqueue in
 * `offline_mutations` and keep optimistic state) vs a permanent 4xx rejection
 * (roll back optimistic state and surface the error).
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
    // Transient failures (429 rate limits, 5xx server errors — restarts,
    // deploys, migrations, DB hiccups) must stay queued and retried; treating
    // them as permanent silently discards the user's outbox mutation.
    const httpStatus = err?.data?.httpStatus;
    if (httpStatus === 429 || (typeof httpStatus === 'number' && httpStatus >= 500)) {
        return true;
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

// ---------------------------------------------------------------------------
// Shared offline-outbox mutation engine (audit block B)
//
// The four offline-first stores (collection, wishlist, binder, profile) each
// grew their own copy of the optimistic-mutation / outbox / rollback loop and
// drifted apart. The primitives below are the single source of truth for the
// parts that must not drift: offline detection, outbox bookkeeping, targeted
// rollback, and queue flushing.
// ---------------------------------------------------------------------------

/** SSR-safe "definitively offline" check (the stores used this inline everywhere). */
export function isClientOffline(): boolean {
    return typeof navigator !== 'undefined' && !navigator.onLine;
}

interface OutboxState<T> {
    offline_mutations: T[];
}

/**
 * Functional outbox removal of one settled mutation. Never wholesale-replace
 * the queue array from a snapshot: mutations enqueued while a flush is
 * awaiting the network must survive (audit B3).
 */
export function dropOutboxMutation<T>(state: OutboxState<T>, mutation: T): OutboxState<T> {
    return { offline_mutations: state.offline_mutations.filter((m) => m !== mutation) };
}

/**
 * Reverts only the entity ids a failed mutation touched, restoring them from
 * the pre-mutation snapshot. Entities created by the mutation (absent from
 * `previous`) are removed; everything else — including rows changed by
 * concurrent successful mutations — survives (audit B2).
 */
export function revertEntities<T extends { id: string }>(
    current: T[],
    previous: T[],
    touchedIds: string[]
): T[] {
    const touched = new Set(touchedIds);
    const prevById = new Map(previous.filter((e) => touched.has(e.id)).map((e) => [e.id, e]));
    return current
        .filter((e) => !touched.has(e.id) || prevById.has(e.id))
        .map((e) => (touched.has(e.id) ? prevById.get(e.id)! : e));
}

/** Outcome of replaying one outbox mutation. */
export type OutboxReplayResult = 'done' | 'ignored';

export interface OutboxFlushReport {
    needsPull: boolean;
}

/**
 * Flushes the offline outbox in FIFO order.
 *
 * Contract for `replay`:
 *  - resolve `'done'`            → mutation is settled; drop it from the queue
 *  - resolve `'ignored'`         → server LWW-ignored the write; drop it and
 *                                  mark `needsPull` so state re-syncs
 *  - throw a network error       → keep the mutation and stop the flush (the
 *                                  rest of the queue stays queued, in order)
 *  - throw any other error       → permanent logic rejection; drop it so the
 *                                  queue cannot stall (audit B9 marks
 *                                  `needsPull`) and notify via `onDropPermanent`
 *                                  so callers can clean optimistic rows (B4).
 *
 * Queue bookkeeping is always computed against live state (audit B3), even
 * though iteration order comes from a snapshot taken at start.
 */
export async function flushOutbox<T>(
    getState: () => OutboxState<T>,
    setState: (partial: Partial<OutboxState<T>>) => void,
    replay: (mutation: T) => Promise<OutboxReplayResult>,
    onDropPermanent?: (mutation: T) => void
): Promise<OutboxFlushReport> {
    let needsPull = false;
    const pending = [...getState().offline_mutations];
    for (const mutation of pending) {
        try {
            const result = await replay(mutation);
            // Filter against LIVE state so mutations enqueued while we awaited
            // the network survive the drop (audit B3).
            setState(dropOutboxMutation(getState(), mutation));
            if (result === 'ignored') needsPull = true;
        } catch (error) {
            if (isClientNetworkError(error)) {
                break;
            }
            setState(dropOutboxMutation(getState(), mutation));
            needsPull = true;
            onDropPermanent?.(mutation);
        }
    }
    return { needsPull };
}

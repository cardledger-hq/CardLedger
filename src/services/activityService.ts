import type { PrismaClient } from '@/prisma/generated/client';

export const ACTIVITY_WRITE_THROTTLE_MS = 15 * 60 * 1000; // 15 minutes
const MAX_CACHE_ENTRIES = 5000;

interface ThrottleEntry {
    dayKey: string;
    lastWriteMs: number;
    didMutate: boolean;
}

const activityThrottleCache = new Map<string, ThrottleEntry>();

export function formatUtcDayKey(date: Date): string {
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

export function toUtcDayDate(date: Date): Date {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function clearActivityThrottleCache(): void {
    activityThrottleCache.clear();
}

function setCacheEntry(userId: string, entry: ThrottleEntry): void {
    if (!activityThrottleCache.has(userId) && activityThrottleCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = activityThrottleCache.keys().next().value;
        if (oldestKey !== undefined) {
            activityThrottleCache.delete(oldestKey);
        }
    }
    activityThrottleCache.set(userId, entry);
}

export interface RecordActivityOptions {
    mutated?: boolean;
    now?: Date;
    bypassThrottle?: boolean;
}

export interface RecordActivityResult {
    recorded: boolean;
    dayKey: string;
}

type ActivityDb = Pick<PrismaClient, 'userActivityDay'>;

/**
 * Records at most one row per signed-in user per UTC calendar day.
 * Preserves `didMutate = true` once set for that day and throttles repeat
 * writes per warm process so rapid clicks don't add DB contention.
 */
export async function recordUserActivity(
    db: ActivityDb,
    userId: string,
    options: RecordActivityOptions = {}
): Promise<RecordActivityResult> {
    const now = options.now ?? new Date();
    const mutated = Boolean(options.mutated);
    const dayKey = formatUtcDayKey(now);

    if (!userId) {
        return { recorded: false, dayKey };
    }

    const nowMs = now.getTime();
    const cached = activityThrottleCache.get(userId);
    if (
        !options.bypassThrottle &&
        cached &&
        cached.dayKey === dayKey &&
        nowMs - cached.lastWriteMs < ACTIVITY_WRITE_THROTTLE_MS &&
        (!mutated || cached.didMutate)
    ) {
        return { recorded: false, dayKey };
    }

    const day = toUtcDayDate(now);
    await db.userActivityDay.upsert({
        where: {
            userId_day: {
                userId,
                day
            }
        },
        create: {
            userId,
            day,
            firstSeenAt: now,
            lastSeenAt: now,
            didMutate: mutated
        },
        update: mutated
            ? {
                  lastSeenAt: now,
                  didMutate: true
              }
            : {
                  lastSeenAt: now
              }
    });

    setCacheEntry(userId, {
        dayKey,
        lastWriteMs: nowMs,
        didMutate: Boolean(cached?.dayKey === dayKey ? cached.didMutate || mutated : mutated)
    });

    return { recorded: true, dayKey };
}

/**
 * Best-effort wrapper for server middleware hooks: never throws and skips
 * cleanly when running against partial unit-test mocks.
 */
export async function recordUserActivitySafe(
    db: Partial<ActivityDb> | null | undefined,
    userId: string,
    options: RecordActivityOptions = {}
): Promise<void> {
    if (!userId || typeof db?.userActivityDay?.upsert !== 'function') {
        return;
    }
    try {
        await recordUserActivity(db as ActivityDb, userId, options);
    } catch {
        // Telemetry must never disrupt user-facing mutations
    }
}

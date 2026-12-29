import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
    ACTIVITY_WRITE_THROTTLE_MS,
    clearActivityThrottleCache,
    formatUtcDayKey,
    recordUserActivity,
    recordUserActivitySafe,
    toUtcDayDate
} from '@/src/services/activityService';

describe('activityService', () => {
    const upsert = vi.fn();
    const mockDb = {
        userActivityDay: { upsert }
    };

    beforeEach(() => {
        vi.clearAllMocks();
        clearActivityThrottleCache();
    });

    it('buckets timestamps to UTC calendar date regardless of time of day', () => {
        const lateUtc = new Date('2026-12-28T23:59:59.999Z');
        expect(formatUtcDayKey(lateUtc)).toBe('2026-12-28');
        expect(toUtcDayDate(lateUtc).toISOString()).toBe('2026-12-28T00:00:00.000Z');
    });

    it('upserts on first visit, throttles repeat pings within 15m, and writes immediately when didMutate upgrades', async () => {
        const t0 = new Date('2026-12-28T10:00:00.000Z');
        const r1 = await recordUserActivity(mockDb as never, 'u1', {
            mutated: false,
            now: t0
        });
        expect(r1).toEqual({ recorded: true, dayKey: '2026-12-28' });
        expect(upsert).toHaveBeenCalledTimes(1);
        expect(upsert).toHaveBeenLastCalledWith({
            where: {
                userId_day: {
                    userId: 'u1',
                    day: new Date('2026-12-28T00:00:00.000Z')
                }
            },
            create: {
                userId: 'u1',
                day: new Date('2026-12-28T00:00:00.000Z'),
                firstSeenAt: t0,
                lastSeenAt: t0,
                didMutate: false
            },
            update: {
                lastSeenAt: t0
            }
        });

        // Repeat browse ping 5 minutes later -> throttled
        const t1 = new Date(t0.getTime() + 5 * 60 * 1000);
        const r2 = await recordUserActivity(mockDb as never, 'u1', {
            mutated: false,
            now: t1
        });
        expect(r2).toEqual({ recorded: false, dayKey: '2026-12-28' });
        expect(upsert).toHaveBeenCalledTimes(1);

        // User makes a mutation 6 minutes later -> upgrades didMutate immediately
        const t2 = new Date(t0.getTime() + 6 * 60 * 1000);
        const r3 = await recordUserActivity(mockDb as never, 'u1', {
            mutated: true,
            now: t2
        });
        expect(r3).toEqual({ recorded: true, dayKey: '2026-12-28' });
        expect(upsert).toHaveBeenCalledTimes(2);
        expect(upsert).toHaveBeenLastCalledWith(
            expect.objectContaining({
                update: {
                    lastSeenAt: t2,
                    didMutate: true
                }
            })
        );

        // Another mutation 1 minute later -> throttled (already mutated today)
        const t3 = new Date(t2.getTime() + 60 * 1000);
        const r4 = await recordUserActivity(mockDb as never, 'u1', {
            mutated: true,
            now: t3
        });
        expect(r4.recorded).toBe(false);
        expect(upsert).toHaveBeenCalledTimes(2);

        // After throttle window expires -> updates lastSeenAt without resetting didMutate
        const t4 = new Date(t2.getTime() + ACTIVITY_WRITE_THROTTLE_MS + 1000);
        const r5 = await recordUserActivity(mockDb as never, 'u1', {
            mutated: false,
            now: t4
        });
        expect(r5.recorded).toBe(true);
        expect(upsert).toHaveBeenCalledTimes(3);
        expect(upsert).toHaveBeenLastCalledWith(
            expect.objectContaining({
                update: { lastSeenAt: t4 }
            })
        );

        // Next UTC day -> writes immediately even within 15 minutes
        const nextDay = new Date('2026-12-29T00:01:00.000Z');
        const r6 = await recordUserActivity(mockDb as never, 'u1', {
            mutated: false,
            now: nextDay
        });
        expect(r6).toEqual({ recorded: true, dayKey: '2026-12-29' });
        expect(upsert).toHaveBeenCalledTimes(4);
    });

    it('recordUserActivitySafe swallows errors and skips partial mocks safely', async () => {
        await expect(recordUserActivitySafe({}, 'u1')).resolves.toBeUndefined();
        upsert.mockRejectedValueOnce(new Error('db down'));
        await expect(recordUserActivitySafe(mockDb as never, 'u1')).resolves.toBeUndefined();
    });
});

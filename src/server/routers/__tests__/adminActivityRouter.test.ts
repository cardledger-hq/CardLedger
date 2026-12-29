import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
    buildWeeklyCohortRows,
    computeRate,
    getAdminAnalyticsOverview,
    getAdminUserActivityList
} from '@/src/services/adminAnalyticsService';
import { clearActivityThrottleCache } from '@/src/services/activityService';

const mockPrisma = {
    $queryRaw: vi.fn(),
    userActivityDay: {
        upsert: vi.fn()
    }
};

vi.mock('server-only', () => ({}));
vi.mock('@/src/lib/prisma', () => ({ prisma: mockPrisma }));
vi.mock('@/src/lib/auth', () => ({ auth: { api: { getSession: vi.fn() } } }));

const adminUser = {
    id: 'admin_1',
    email: 'founder@cardledger.io',
    emailVerified: true,
    name: 'Viet',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z')
};

const regularUser = {
    id: 'user_2',
    email: 'collector@example.com',
    emailVerified: true,
    name: 'Ash',
    createdAt: new Date('2026-12-01T00:00:00Z'),
    updatedAt: new Date('2026-12-01T00:00:00Z')
};

describe('adminRouter, activityRouter & adminAnalyticsService', () => {
    const originalAdminEmails = process.env.ADMIN_EMAILS;

    beforeEach(() => {
        vi.resetAllMocks();
        clearActivityThrottleCache();
        process.env.ADMIN_EMAILS = 'founder@cardledger.io';
    });

    afterEach(() => {
        if (originalAdminEmails === undefined) {
            delete process.env.ADMIN_EMAILS;
        } else {
            process.env.ADMIN_EMAILS = originalAdminEmails;
        }
    });

    it('rejects unauthenticated callers on activity and admin routes', async () => {
        const { appRouter } = await import('@/src/server');
        const anonCaller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: null,
            headers: new Headers()
        });

        await expect(anonCaller.activity.ping()).rejects.toThrow(/UNAUTHORIZED/);
        await expect(anonCaller.activity.getViewerFlags()).rejects.toThrow(/UNAUTHORIZED/);
        await expect(anonCaller.admin.getAnalyticsOverview()).rejects.toThrow(/UNAUTHORIZED/);
        await expect(anonCaller.admin.getUserActivityList()).rejects.toThrow(/UNAUTHORIZED/);
    });

    it('returns non-throwing viewer flags and forbids non-admins on admin routes', async () => {
        const { appRouter } = await import('@/src/server');
        const userCaller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: regularUser,
            headers: new Headers()
        });

        expect(await userCaller.activity.getViewerFlags()).toEqual({ isAdmin: false });

        mockPrisma.userActivityDay.upsert.mockResolvedValueOnce({});
        const pingRes = await userCaller.activity.ping();
        expect(pingRes.ok).toBe(true);
        expect(pingRes.recorded).toBe(true);

        await expect(userCaller.admin.getAnalyticsOverview()).rejects.toThrow(/Admin access required/);
        await expect(userCaller.admin.getUserActivityList()).rejects.toThrow(/Admin access required/);

        const unverifiedAdminCaller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: { ...adminUser, emailVerified: false },
            headers: new Headers()
        });
        expect(await unverifiedAdminCaller.activity.getViewerFlags()).toEqual({ isAdmin: false });
        await expect(unverifiedAdminCaller.admin.getAnalyticsOverview()).rejects.toThrow(
            /Admin access required/
        );

        const verifiedAdminCaller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: adminUser,
            headers: new Headers()
        });
        expect(await verifiedAdminCaller.activity.getViewerFlags()).toEqual({ isAdmin: true });
    });

    it('computes cohort matrix completeness and future week nulls accurately', () => {
        expect(computeRate(3, 10)).toBe(30);
        expect(computeRate(1, 3)).toBe(33.3);
        expect(computeRate(0, 0)).toBeNull();

        const cohorts = buildWeeklyCohortRows(
            [
                { cohortWeek: '2026-12-14', cohortSize: 10, weekOffset: 0, retained: 10 },
                { cohortWeek: '2026-12-14', cohortSize: 10, weekOffset: 1, retained: 4 },
                { cohortWeek: '2026-12-14', cohortSize: 10, weekOffset: 2, retained: 2 }
            ],
            '2026-12-29' // Tuesday of week +2 (2026-12-28 .. 2027-01-03)
        );

        expect(cohorts).toHaveLength(1);
        const w = cohorts[0].weeks;
        expect(w[0]).toEqual({ offset: 0, retained: 10, rate: 100, complete: true });
        expect(w[1]).toEqual({ offset: 1, retained: 4, rate: 40, complete: true });
        expect(w[2]).toEqual({ offset: 2, retained: 2, rate: 20, complete: false });
        expect(w[3]).toEqual({ offset: 3, retained: 0, rate: null, complete: false });
    });

    it('assembles analytics overview (funnel, L30 curve, cohorts) and user roster strips for verified admins', async () => {
        // 6 parallel queries in getAdminAnalyticsOverview
        mockPrisma.$queryRaw
            .mockResolvedValueOnce([
                {
                    total_users: BigInt(42),
                    verified_users: BigInt(40),
                    new_users_7d: BigInt(6),
                    new_users_30d: BigInt(18),
                    dau_today: BigInt(8),
                    dau_yesterday: BigInt(10),
                    wau: BigInt(20),
                    mau: BigInt(32),
                    mutating_wau: BigInt(14),
                    returning_wau: BigInt(15),
                    dormant_users: BigInt(12),
                    never_returned_users: BigInt(9)
                }
            ])
            .mockResolvedValueOnce([
                {
                    returned_eligible: BigInt(40),
                    returned_retained: BigInt(28),
                    d1_eligible: BigInt(40),
                    d1_retained: BigInt(16),
                    w0_return_eligible: BigInt(34),
                    w0_return_retained: BigInt(22),
                    w1_eligible: BigInt(28),
                    w1_retained: BigInt(14),
                    d30_eligible: BigInt(15),
                    d30_retained: BigInt(6)
                }
            ])
            .mockResolvedValueOnce([
                ...Array.from({ length: 7 }, (_, i) => ({
                    day: `2026-12-${String(21 + i).padStart(2, '0')}`,
                    dau: BigInt(10),
                    returning_dau: BigInt(7),
                    new_dau: BigInt(3),
                    mutating_dau: BigInt(6),
                    signups: BigInt(1),
                    wau: BigInt(20),
                    mau: BigInt(32)
                })),
                {
                    day: '2026-12-28',
                    dau: BigInt(8),
                    returning_dau: BigInt(6),
                    new_dau: BigInt(2),
                    mutating_dau: BigInt(5),
                    signups: BigInt(1),
                    wau: BigInt(20),
                    mau: BigInt(32)
                }
            ])
            .mockResolvedValueOnce([
                {
                    cohort_week: '2026-12-14',
                    cohort_size: BigInt(10),
                    week_offset: 0,
                    retained: BigInt(10)
                }
            ])
            .mockResolvedValueOnce([
                {
                    total_users: BigInt(42),
                    verified_users: BigInt(40),
                    username_users: BigInt(30),
                    collection_users: BigInt(25),
                    binder_users: BigInt(12),
                    wishlist_users: BigInt(15),
                    return_eligible_users: BigInt(40),
                    returned_users: BigInt(28)
                }
            ])
            .mockResolvedValueOnce([
                {
                    d1: BigInt(10),
                    d2_3: BigInt(8),
                    d4_7: BigInt(6),
                    d8_14: BigInt(5),
                    d15_plus: BigInt(3)
                }
            ]);

        const overview = await getAdminAnalyticsOverview(
            mockPrisma as never,
            14,
            new Date('2026-12-28T18:00:00Z')
        );

        expect(overview.todayUtc).toBe('2026-12-28');
        expect(overview.summary.avgDau7d).toBe(10);
        expect(overview.summary.browsingOnlyWau).toBe(6);
        expect(overview.summary.stickinessDauMau).toBe(31.3);
        expect(overview.summary.stickinessWauMau).toBe(62.5);
        expect(overview.retentionHighlights.returnedAfterSignup.rate).toBe(70);
        expect(overview.retentionHighlights.week2.rate).toBe(50);

        expect(overview.activationFunnel).toHaveLength(7);
        expect(overview.activationFunnel.find((s) => s.key === 'added_card')).toMatchObject({
            count: 25,
            denominator: 42,
            rate: 59.5
        });
        expect(overview.l30Distribution).toEqual([
            { key: '1d', label: '1 day', users: 10, share: 31.3 },
            { key: '2_3d', label: '2–3 days', users: 8, share: 25 },
            { key: '4_7d', label: '4–7 days', users: 6, share: 18.8 },
            { key: '8_14d', label: '8–14 days', users: 5, share: 15.6 },
            { key: '15_plus', label: '15+ days', users: 3, share: 9.4 }
        ]);

        // User roster via adminRouter (count + users + batch 30d activity strip)
        mockPrisma.$queryRaw
            .mockResolvedValueOnce([{ total: BigInt(2) }])
            .mockResolvedValueOnce([
                {
                    id: 'user_2',
                    name: 'Ash',
                    email: 'collector@example.com',
                    username: 'ash',
                    display_username: 'Ash',
                    is_profile_public: true,
                    email_verified: true,
                    created_at: new Date('2026-12-01T00:00:00Z'),
                    last_seen_at: new Date('2026-12-28T12:00:00Z'),
                    active_days_7d: BigInt(4),
                    mutating_days_7d: BigInt(2),
                    active_days_30d: BigInt(12),
                    active_days_total: BigInt(12),
                    mutating_days_30d: BigInt(7),
                    returned_after_signup: true,
                    collection_count: BigInt(150),
                    binder_count: BigInt(3),
                    wishlist_count: BigInt(19)
                },
                {
                    id: 'user_3',
                    name: 'Brock',
                    email: 'brock@example.com',
                    username: 'brock',
                    display_username: 'Brock',
                    is_profile_public: false,
                    email_verified: true,
                    created_at: new Date('2026-12-10T00:00:00Z'),
                    last_seen_at: new Date('2026-12-28T09:00:00Z'),
                    active_days_7d: BigInt(3),
                    mutating_days_7d: BigInt(0),
                    active_days_30d: BigInt(5),
                    active_days_total: BigInt(5),
                    mutating_days_30d: BigInt(1),
                    returned_after_signup: true,
                    collection_count: BigInt(20),
                    binder_count: BigInt(0),
                    wishlist_count: BigInt(4)
                }
            ])
            .mockResolvedValueOnce([
                { user_id: 'user_2', day: '2026-12-27', did_mutate: false },
                { user_id: 'user_2', day: '2026-12-28', did_mutate: true },
                { user_id: 'user_3', day: '2026-12-28', did_mutate: false }
            ]);

        const { appRouter } = await import('@/src/server');
        const adminCaller = appRouter.createCaller({
            prisma: mockPrisma as never,
            user: adminUser,
            headers: new Headers()
        });

        const roster = await adminCaller.admin.getUserActivityList({
            filter: 'engaging_7d',
            search: 'ash'
        });

        expect(roster.total).toBe(2);
        expect(roster.users[0]).toMatchObject({
            username: 'ash',
            engagementStatus7d: 'engaging',
            activeDays7d: 4,
            mutatingDays7d: 2,
            recent30dActivity: [
                { day: '2026-12-27', didMutate: false },
                { day: '2026-12-28', didMutate: true }
            ]
        });
        expect(roster.users[1]).toMatchObject({
            username: 'brock',
            engagementStatus7d: 'browsing',
            activeDays7d: 3,
            mutatingDays7d: 0,
            recent30dActivity: [{ day: '2026-12-28', didMutate: false }]
        });
    });

    it('clamps pagination limits and skips batch strip query when roster is empty', async () => {
        mockPrisma.$queryRaw.mockResolvedValueOnce([{ total: BigInt(0) }]).mockResolvedValueOnce([]);
        const res = await getAdminUserActivityList(mockPrisma as never, {
            filter: 'browsing_7d',
            limit: 999,
            offset: -10,
            now: new Date('2026-12-28T10:00:00Z')
        });
        expect(res).toEqual({ todayUtc: '2026-12-28', total: 0, users: [] });
        expect(mockPrisma.$queryRaw).toHaveBeenCalledTimes(2);
    });
});

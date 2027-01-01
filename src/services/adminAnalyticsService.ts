import { Prisma, type PrismaClient } from '@/prisma/generated/client';
import { formatUtcDayKey } from './activityService';
import {
    COHORT_WEEK_OFFSETS,
    type ActivationFunnelStep,
    type AdminAnalyticsOverview,
    type AdminUserActivityListResult,
    type AdminUserActivityRow,
    type AnalyticsRangeDays,
    type DailyActivityPoint,
    type L30FrequencyBucket,
    type RetentionRateStat,
    type UserActivityDayDot,
    type UserActivityFilter,
    type UserEngagementStatus7d,
    type WeeklyCohortCell,
    type WeeklyCohortRow
} from '@/src/shared-types/adminAnalytics';

export {
    COHORT_WEEK_OFFSETS,
    type ActivationFunnelStep,
    type AdminAnalyticsOverview,
    type AdminUserActivityListResult,
    type AdminUserActivityRow,
    type AnalyticsRangeDays,
    type DailyActivityPoint,
    type L30FrequencyBucket,
    type RetentionRateStat,
    type UserActivityDayDot,
    type UserActivityFilter,
    type UserEngagementStatus7d,
    type WeeklyCohortCell,
    type WeeklyCohortRow
};

export function computeRate(retained: number, eligible: number): number | null {
    if (eligible <= 0) return null;
    return Math.round((retained / eligible) * 1000) / 10;
}

function addUtcDays(dayKey: string, deltaDays: number): string {
    const [y, m, d] = dayKey.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
    return formatUtcDayKey(dt);
}

interface SummarySqlRow {
    total_users: bigint;
    verified_users: bigint;
    new_users_7d: bigint;
    new_users_30d: bigint;
    dau_today: bigint;
    dau_yesterday: bigint;
    wau: bigint;
    mau: bigint;
    mutating_wau: bigint;
    returning_wau: bigint;
    dormant_users: bigint;
    never_returned_users: bigint;
}

interface RetentionSqlRow {
    returned_eligible: bigint;
    returned_retained: bigint;
    d1_eligible: bigint;
    d1_retained: bigint;
    w0_return_eligible: bigint;
    w0_return_retained: bigint;
    w1_eligible: bigint;
    w1_retained: bigint;
    d30_eligible: bigint;
    d30_retained: bigint;
}

interface DailySeriesSqlRow {
    day: string;
    dau: bigint;
    returning_dau: bigint;
    new_dau: bigint;
    mutating_dau: bigint;
    signups: bigint;
    wau: bigint;
    mau: bigint;
}

interface CohortWeekSqlRow {
    cohort_week: string;
    cohort_size: bigint;
    week_offset: number | null;
    retained: bigint;
}

interface ActivationFunnelSqlRow {
    total_users: bigint;
    verified_users: bigint;
    username_users: bigint;
    collection_users: bigint;
    binder_users: bigint;
    wishlist_users: bigint;
    return_eligible_users: bigint;
    returned_users: bigint;
}

interface L30DistributionSqlRow {
    d1: bigint;
    d2_3: bigint;
    d4_7: bigint;
    d8_14: bigint;
    d15_plus: bigint;
}

interface UserRosterSqlRow {
    id: string;
    name: string | null;
    email: string;
    username: string | null;
    display_username: string | null;
    is_profile_public: boolean;
    email_verified: boolean;
    created_at: Date;
    last_seen_at: Date | null;
    active_days_7d: bigint;
    mutating_days_7d: bigint;
    active_days_30d: bigint;
    active_days_total: bigint;
    mutating_days_30d: bigint;
    returned_after_signup: boolean;
    collection_count: bigint;
    binder_count: bigint;
    wishlist_count: bigint;
}

interface UserRecentDaySqlRow {
    user_id: string;
    day: string;
    did_mutate: boolean;
}

export function buildWeeklyCohortRows(
    rows: Array<{
        cohortWeek: string;
        cohortSize: number;
        weekOffset: number | null;
        retained: number;
    }>,
    todayUtc: string
): WeeklyCohortRow[] {
    const byWeek = new Map<string, { cohortSize: number; retainedByOffset: Map<number, number> }>();

    for (const row of rows) {
        let entry = byWeek.get(row.cohortWeek);
        if (!entry) {
            entry = { cohortSize: row.cohortSize, retainedByOffset: new Map() };
            byWeek.set(row.cohortWeek, entry);
        }
        if (row.weekOffset !== null && row.weekOffset >= 0) {
            entry.retainedByOffset.set(row.weekOffset, row.retained);
        }
    }

    return Array.from(byWeek.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([cohortWeek, data]) => {
            const weeks: WeeklyCohortCell[] = COHORT_WEEK_OFFSETS.map((offset) => {
                const periodStart = addUtcDays(cohortWeek, offset * 7);
                const periodEnd = addUtcDays(cohortWeek, offset * 7 + 6);

                if (periodStart > todayUtc) {
                    return {
                        offset,
                        retained: 0,
                        rate: null,
                        complete: false
                    };
                }

                const retained = data.retainedByOffset.get(offset) ?? 0;
                return {
                    offset,
                    retained,
                    rate: computeRate(retained, data.cohortSize),
                    complete: periodEnd <= todayUtc
                };
            });

            return {
                cohortWeek,
                cohortSize: data.cohortSize,
                weeks
            };
        });
}

export async function getAdminAnalyticsOverview(
    db: Pick<PrismaClient, '$queryRaw'>,
    rangeDays: AnalyticsRangeDays = 30,
    now: Date = new Date()
): Promise<AdminAnalyticsOverview> {
    const todayUtc = formatUtcDayKey(now);

    const [summaryRows, retentionRows, dailyRows, cohortRows, funnelRows, l30Rows] =
        await Promise.all([
        db.$queryRaw<SummarySqlRow[]>`
            WITH anchor AS (SELECT CAST(${todayUtc} AS DATE) AS today),
            user_stats AS (
                SELECT
                    COUNT(*) AS total_users,
                    COUNT(*) FILTER (WHERE u."emailVerified" = true) AS verified_users,
                    COUNT(*) FILTER (WHERE u."createdAt"::date >= a.today - 6) AS new_users_7d,
                    COUNT(*) FILTER (WHERE u."createdAt"::date >= a.today - 29) AS new_users_30d
                FROM "user" u
                CROSS JOIN anchor a
            ),
            activity_stats AS (
                SELECT
                    COUNT(DISTINCT ua."userId") FILTER (WHERE ua."day" = a.today) AS dau_today,
                    COUNT(DISTINCT ua."userId") FILTER (WHERE ua."day" = a.today - 1) AS dau_yesterday,
                    COUNT(DISTINCT ua."userId") FILTER (WHERE ua."day" BETWEEN a.today - 6 AND a.today) AS wau,
                    COUNT(DISTINCT ua."userId") FILTER (WHERE ua."day" BETWEEN a.today - 29 AND a.today) AS mau,
                    COUNT(DISTINCT ua."userId") FILTER (
                        WHERE ua."day" BETWEEN a.today - 6 AND a.today
                          AND ua."didMutate" = true
                    ) AS mutating_wau,
                    COUNT(DISTINCT ua."userId") FILTER (
                        WHERE ua."day" BETWEEN a.today - 6 AND a.today
                          AND ua."day" > u."createdAt"::date
                    ) AS returning_wau
                FROM "UserActivityDay" ua
                INNER JOIN "user" u ON u."id" = ua."userId"
                CROSS JOIN anchor a
                WHERE ua."day" BETWEEN a.today - 29 AND a.today
            ),
            user_rollups AS (
                SELECT
                    u."id",
                    u."createdAt"::date AS signup_day,
                    MAX(ua."day") AS last_day,
                    BOOL_OR(ua."day" > u."createdAt"::date) AS has_returned
                FROM "user" u
                LEFT JOIN "UserActivityDay" ua ON ua."userId" = u."id"
                GROUP BY u."id", u."createdAt"::date
            ),
            segment_stats AS (
                SELECT
                    COUNT(*) FILTER (
                        WHERE ur.last_day BETWEEN a.today - 29 AND a.today - 7
                    ) AS dormant_users,
                    COUNT(*) FILTER (
                        WHERE ur.signup_day <= a.today - 1
                          AND COALESCE(ur.has_returned, false) = false
                    ) AS never_returned_users
                FROM user_rollups ur
                CROSS JOIN anchor a
            )
            SELECT
                us.total_users,
                us.verified_users,
                us.new_users_7d,
                us.new_users_30d,
                act.dau_today,
                act.dau_yesterday,
                act.wau,
                act.mau,
                act.mutating_wau,
                act.returning_wau,
                ss.dormant_users,
                ss.never_returned_users
            FROM user_stats us
            CROSS JOIN activity_stats act
            CROSS JOIN segment_stats ss
        `,
        db.$queryRaw<RetentionSqlRow[]>`
            WITH anchor AS (SELECT CAST(${todayUtc} AS DATE) AS today),
            per_user AS (
                SELECT
                    u."id",
                    u."createdAt"::date AS signup_day,
                    BOOL_OR(ua."day" > u."createdAt"::date) AS returned_after_signup,
                    BOOL_OR(ua."day" = u."createdAt"::date + 1) AS active_d1,
                    BOOL_OR(ua."day" BETWEEN u."createdAt"::date + 1 AND u."createdAt"::date + 7) AS active_d1_7,
                    BOOL_OR(ua."day" BETWEEN u."createdAt"::date + 7 AND u."createdAt"::date + 13) AS active_d7_13,
                    BOOL_OR(ua."day" BETWEEN u."createdAt"::date + 28 AND u."createdAt"::date + 34) AS active_d28_34
                FROM "user" u
                LEFT JOIN "UserActivityDay" ua ON ua."userId" = u."id"
                GROUP BY u."id", u."createdAt"::date
            )
            SELECT
                COUNT(*) FILTER (WHERE p.signup_day <= a.today - 1) AS returned_eligible,
                COUNT(*) FILTER (WHERE p.signup_day <= a.today - 1 AND COALESCE(p.returned_after_signup, false)) AS returned_retained,
                COUNT(*) FILTER (WHERE p.signup_day <= a.today - 1) AS d1_eligible,
                COUNT(*) FILTER (WHERE p.signup_day <= a.today - 1 AND COALESCE(p.active_d1, false)) AS d1_retained,
                COUNT(*) FILTER (WHERE p.signup_day <= a.today - 7) AS w0_return_eligible,
                COUNT(*) FILTER (WHERE p.signup_day <= a.today - 7 AND COALESCE(p.active_d1_7, false)) AS w0_return_retained,
                COUNT(*) FILTER (WHERE p.signup_day <= a.today - 13) AS w1_eligible,
                COUNT(*) FILTER (WHERE p.signup_day <= a.today - 13 AND COALESCE(p.active_d7_13, false)) AS w1_retained,
                COUNT(*) FILTER (WHERE p.signup_day <= a.today - 34) AS d30_eligible,
                COUNT(*) FILTER (WHERE p.signup_day <= a.today - 34 AND COALESCE(p.active_d28_34, false)) AS d30_retained
            FROM per_user p
            CROSS JOIN anchor a
        `,
        db.$queryRaw<DailySeriesSqlRow[]>`
            WITH anchor AS (SELECT CAST(${todayUtc} AS DATE) AS today),
            days AS (
                SELECT generate_series(
                    a.today - (${rangeDays}::int - 1),
                    a.today,
                    INTERVAL '1 day'
                )::date AS day
                FROM anchor a
            ),
            daily_activity AS (
                SELECT
                    ua."day",
                    COUNT(DISTINCT ua."userId") AS dau,
                    COUNT(DISTINCT ua."userId") FILTER (WHERE ua."day" > u."createdAt"::date) AS returning_dau,
                    COUNT(DISTINCT ua."userId") FILTER (WHERE ua."day" <= u."createdAt"::date) AS new_dau,
                    COUNT(DISTINCT ua."userId") FILTER (WHERE ua."didMutate" = true) AS mutating_dau
                FROM "UserActivityDay" ua
                INNER JOIN "user" u ON u."id" = ua."userId"
                CROSS JOIN anchor a
                WHERE ua."day" BETWEEN a.today - (${rangeDays}::int - 1) AND a.today
                GROUP BY ua."day"
            ),
            daily_signups AS (
                SELECT
                    u."createdAt"::date AS day,
                    COUNT(*) AS signups
                FROM "user" u
                CROSS JOIN anchor a
                WHERE u."createdAt"::date BETWEEN a.today - (${rangeDays}::int - 1) AND a.today
                GROUP BY u."createdAt"::date
            ),
            window_activity AS (
                SELECT ua."userId", ua."day"
                FROM "UserActivityDay" ua
                CROSS JOIN anchor a
                WHERE ua."day" BETWEEN a.today - (${rangeDays}::int + 28) AND a.today
            ),
            rolling AS (
                SELECT
                    d.day,
                    COUNT(DISTINCT wa."userId") FILTER (
                        WHERE wa."day" BETWEEN d.day - 6 AND d.day
                    ) AS wau,
                    COUNT(DISTINCT wa."userId") FILTER (
                        WHERE wa."day" BETWEEN d.day - 29 AND d.day
                    ) AS mau
                FROM days d
                LEFT JOIN window_activity wa
                    ON wa."day" BETWEEN d.day - 29 AND d.day
                GROUP BY d.day
            )
            SELECT
                TO_CHAR(d.day, 'YYYY-MM-DD') AS day,
                COALESCE(da.dau, 0) AS dau,
                COALESCE(da.returning_dau, 0) AS returning_dau,
                COALESCE(da.new_dau, 0) AS new_dau,
                COALESCE(da.mutating_dau, 0) AS mutating_dau,
                COALESCE(ds.signups, 0) AS signups,
                COALESCE(r.wau, 0) AS wau,
                COALESCE(r.mau, 0) AS mau
            FROM days d
            LEFT JOIN daily_activity da ON da."day" = d.day
            LEFT JOIN daily_signups ds ON ds.day = d.day
            LEFT JOIN rolling r ON r.day = d.day
            ORDER BY d.day ASC
        `,
        db.$queryRaw<CohortWeekSqlRow[]>`
            WITH anchor AS (
                SELECT date_trunc('week', CAST(${todayUtc} AS TIMESTAMP))::date AS current_week
            ),
            cohorts AS (
                SELECT
                    u."id" AS user_id,
                    date_trunc('week', u."createdAt")::date AS cohort_week
                FROM "user" u
                CROSS JOIN anchor a
                WHERE date_trunc('week', u."createdAt")::date >= a.current_week - INTERVAL '9 weeks'
            ),
            cohort_sizes AS (
                SELECT cohort_week, COUNT(*) AS cohort_size
                FROM cohorts
                GROUP BY cohort_week
            ),
            cohort_retention AS (
                SELECT
                    c.cohort_week,
                    ((ua."day" - c.cohort_week) / 7)::int AS week_offset,
                    COUNT(DISTINCT c.user_id) AS retained
                FROM cohorts c
                INNER JOIN "UserActivityDay" ua
                    ON ua."userId" = c.user_id
                   AND ua."day" >= c.cohort_week
                WHERE ((ua."day" - c.cohort_week) / 7)::int IN (0, 1, 2, 3, 4, 6, 8)
                GROUP BY c.cohort_week, ((ua."day" - c.cohort_week) / 7)::int
            )
            SELECT
                TO_CHAR(cs.cohort_week, 'YYYY-MM-DD') AS cohort_week,
                cs.cohort_size,
                cr.week_offset,
                COALESCE(cr.retained, 0) AS retained
            FROM cohort_sizes cs
            LEFT JOIN cohort_retention cr ON cr.cohort_week = cs.cohort_week
            ORDER BY cs.cohort_week ASC, cr.week_offset ASC
        `,
        db.$queryRaw<ActivationFunnelSqlRow[]>`
            WITH anchor AS (SELECT CAST(${todayUtc} AS DATE) AS today),
            collection_users AS (
                SELECT DISTINCT "userId" FROM "CollectionEntry" WHERE "deletedAt" IS NULL
            ),
            binder_users AS (
                SELECT DISTINCT "userId" FROM "Binder" WHERE "deletedAt" IS NULL
            ),
            wishlist_users AS (
                SELECT DISTINCT "userId" FROM "WishlistItem" WHERE "deletedAt" IS NULL
            ),
            returning_users AS (
                SELECT DISTINCT ua."userId"
                FROM "UserActivityDay" ua
                INNER JOIN "user" u ON u."id" = ua."userId"
                WHERE ua."day" > u."createdAt"::date
            )
            SELECT
                COUNT(*) AS total_users,
                COUNT(*) FILTER (WHERE u."emailVerified" = true) AS verified_users,
                COUNT(*) FILTER (WHERE u."username" IS NOT NULL) AS username_users,
                COUNT(*) FILTER (WHERE cu."userId" IS NOT NULL) AS collection_users,
                COUNT(*) FILTER (WHERE bu."userId" IS NOT NULL) AS binder_users,
                COUNT(*) FILTER (WHERE wu."userId" IS NOT NULL) AS wishlist_users,
                COUNT(*) FILTER (WHERE u."createdAt"::date <= a.today - 1) AS return_eligible_users,
                COUNT(*) FILTER (
                    WHERE u."createdAt"::date <= a.today - 1
                      AND ru."userId" IS NOT NULL
                ) AS returned_users
            FROM "user" u
            CROSS JOIN anchor a
            LEFT JOIN collection_users cu ON cu."userId" = u."id"
            LEFT JOIN binder_users bu ON bu."userId" = u."id"
            LEFT JOIN wishlist_users wu ON wu."userId" = u."id"
            LEFT JOIN returning_users ru ON ru."userId" = u."id"
        `,
        db.$queryRaw<L30DistributionSqlRow[]>`
            WITH anchor AS (SELECT CAST(${todayUtc} AS DATE) AS today),
            user_l30 AS (
                SELECT
                    ua."userId",
                    COUNT(*)::int AS active_days
                FROM "UserActivityDay" ua
                CROSS JOIN anchor a
                WHERE ua."day" BETWEEN a.today - 29 AND a.today
                GROUP BY ua."userId"
            )
            SELECT
                COUNT(*) FILTER (WHERE active_days = 1) AS d1,
                COUNT(*) FILTER (WHERE active_days BETWEEN 2 AND 3) AS d2_3,
                COUNT(*) FILTER (WHERE active_days BETWEEN 4 AND 7) AS d4_7,
                COUNT(*) FILTER (WHERE active_days BETWEEN 8 AND 14) AS d8_14,
                COUNT(*) FILTER (WHERE active_days >= 15) AS d15_plus
            FROM user_l30
        `
    ]);

    const s = summaryRows[0];
    const r = retentionRows[0];
    const f = funnelRows[0];
    const l30 = l30Rows[0];

    const dailySeries: DailyActivityPoint[] = dailyRows.map((row) => ({
        day: row.day,
        dau: Number(row.dau),
        returningDau: Number(row.returning_dau),
        newDau: Number(row.new_dau),
        mutatingDau: Number(row.mutating_dau),
        signups: Number(row.signups),
        wau: Number(row.wau),
        mau: Number(row.mau)
    }));

    // Trailing 7 completed UTC days (excludes incomplete "today") for stable avg DAU & stickiness
    const completedLast7 = dailySeries.slice(-8, -1);
    const avgDau7d =
        completedLast7.length > 0
            ? Math.round(
                  (completedLast7.reduce((acc, p) => acc + p.dau, 0) / completedLast7.length) * 10
              ) / 10
            : Number(s?.dau_today ?? 0);

    const wau = Number(s?.wau ?? 0);
    const mau = Number(s?.mau ?? 0);
    const mutatingWau = Number(s?.mutating_wau ?? 0);
    const browsingOnlyWau = Math.max(0, wau - mutatingWau);

    const funnelTotal = Number(f?.total_users ?? s?.total_users ?? 0);
    const funnelReturnEligible = Number(f?.return_eligible_users ?? 0);
    const activationFunnel: ActivationFunnelStep[] = [
        {
            key: 'signed_up',
            label: 'Signed up',
            hint: 'All registered accounts',
            count: funnelTotal,
            denominator: funnelTotal,
            rate: funnelTotal > 0 ? 100 : null
        },
        {
            key: 'verified_email',
            label: 'Verified email',
            hint: 'Completed email or OAuth verification',
            count: Number(f?.verified_users ?? 0),
            denominator: funnelTotal,
            rate: computeRate(Number(f?.verified_users ?? 0), funnelTotal)
        },
        {
            key: 'claimed_username',
            label: 'Claimed @username',
            hint: 'Set up public collector handle',
            count: Number(f?.username_users ?? 0),
            denominator: funnelTotal,
            rate: computeRate(Number(f?.username_users ?? 0), funnelTotal)
        },
        {
            key: 'added_card',
            label: 'Added ≥ 1 card',
            hint: 'Active owned collection entry',
            count: Number(f?.collection_users ?? 0),
            denominator: funnelTotal,
            rate: computeRate(Number(f?.collection_users ?? 0), funnelTotal)
        },
        {
            key: 'created_binder',
            label: 'Created ≥ 1 binder',
            hint: 'Curated a binder layout',
            count: Number(f?.binder_users ?? 0),
            denominator: funnelTotal,
            rate: computeRate(Number(f?.binder_users ?? 0), funnelTotal)
        },
        {
            key: 'added_wishlist',
            label: 'Added ≥ 1 wishlist item',
            hint: 'Tracked an unowned chase card',
            count: Number(f?.wishlist_users ?? 0),
            denominator: funnelTotal,
            rate: computeRate(Number(f?.wishlist_users ?? 0), funnelTotal)
        },
        {
            key: 'returned_after_signup',
            label: 'Returned after Day 0',
            hint: 'Active on a later UTC day (accounts ≥ 1d old)',
            count: Number(f?.returned_users ?? 0),
            denominator: funnelReturnEligible,
            rate: computeRate(Number(f?.returned_users ?? 0), funnelReturnEligible)
        }
    ];

    const l30Counts = {
        d1: Number(l30?.d1 ?? 0),
        d2_3: Number(l30?.d2_3 ?? 0),
        d4_7: Number(l30?.d4_7 ?? 0),
        d8_14: Number(l30?.d8_14 ?? 0),
        d15_plus: Number(l30?.d15_plus ?? 0)
    };
    const l30Total =
        l30Counts.d1 +
        l30Counts.d2_3 +
        l30Counts.d4_7 +
        l30Counts.d8_14 +
        l30Counts.d15_plus;

    const l30Distribution: L30FrequencyBucket[] = [
        { key: '1d', label: '1 day', users: l30Counts.d1, share: computeRate(l30Counts.d1, l30Total) },
        {
            key: '2_3d',
            label: '2–3 days',
            users: l30Counts.d2_3,
            share: computeRate(l30Counts.d2_3, l30Total)
        },
        {
            key: '4_7d',
            label: '4–7 days',
            users: l30Counts.d4_7,
            share: computeRate(l30Counts.d4_7, l30Total)
        },
        {
            key: '8_14d',
            label: '8–14 days',
            users: l30Counts.d8_14,
            share: computeRate(l30Counts.d8_14, l30Total)
        },
        {
            key: '15_plus',
            label: '15+ days',
            users: l30Counts.d15_plus,
            share: computeRate(l30Counts.d15_plus, l30Total)
        }
    ];

    const weeklyCohorts = buildWeeklyCohortRows(
        cohortRows.map((row) => ({
            cohortWeek: row.cohort_week,
            cohortSize: Number(row.cohort_size),
            weekOffset: row.week_offset === null ? null : Number(row.week_offset),
            retained: Number(row.retained)
        })),
        todayUtc
    );

    const makeRetention = (retained: bigint | undefined, eligible: bigint | undefined): RetentionRateStat => {
        const ret = Number(retained ?? 0);
        const elig = Number(eligible ?? 0);
        return {
            retained: ret,
            eligible: elig,
            rate: computeRate(ret, elig)
        };
    };

    return {
        generatedAt: now.toISOString(),
        todayUtc,
        rangeDays,
        summary: {
            totalUsers: Number(s?.total_users ?? 0),
            verifiedUsers: Number(s?.verified_users ?? 0),
            newUsers7d: Number(s?.new_users_7d ?? 0),
            newUsers30d: Number(s?.new_users_30d ?? 0),
            dauToday: Number(s?.dau_today ?? 0),
            dauYesterday: Number(s?.dau_yesterday ?? 0),
            avgDau7d,
            wau,
            mau,
            mutatingWau,
            browsingOnlyWau,
            returningWau: Number(s?.returning_wau ?? 0),
            stickinessDauMau: computeRate(avgDau7d, mau),
            stickinessWauMau: computeRate(wau, mau),
            dormantUsers: Number(s?.dormant_users ?? 0),
            neverReturnedUsers: Number(s?.never_returned_users ?? 0)
        },
        retentionHighlights: {
            returnedAfterSignup: makeRetention(r?.returned_retained, r?.returned_eligible),
            d1: makeRetention(r?.d1_retained, r?.d1_eligible),
            firstWeekReturn: makeRetention(r?.w0_return_retained, r?.w0_return_eligible),
            week2: makeRetention(r?.w1_retained, r?.w1_eligible),
            day30Window: makeRetention(r?.d30_retained, r?.d30_eligible)
        },
        activationFunnel,
        l30Distribution,
        dailySeries,
        weeklyCohorts
    };
}

export async function getAdminUserActivityList(
    db: Pick<PrismaClient, '$queryRaw'>,
    options: {
        filter?: UserActivityFilter;
        search?: string;
        limit?: number;
        offset?: number;
        now?: Date;
    } = {}
): Promise<AdminUserActivityListResult> {
    const filter = options.filter ?? 'all';
    const search = options.search?.trim() ?? '';
    const limit = Math.min(Math.max(options.limit ?? 50, 1), 100);
    const offset = Math.max(options.offset ?? 0, 0);
    const todayUtc = formatUtcDayKey(options.now ?? new Date());

    const conditions: Prisma.Sql[] = [Prisma.sql`TRUE`];

    if (search.length > 0) {
        // Escape LIKE wildcards so users can search literal %/_ (audit G9).
        const escaped = search.replace(/[\\%_]/g, (m) => '\\' + m);
        const pattern = `%${escaped}%`;
        conditions.push(
            Prisma.sql`(u."email" ILIKE ${pattern} OR COALESCE(u."username", '') ILIKE ${pattern} OR COALESCE(u."name", '') ILIKE ${pattern})`
        );
    }

    switch (filter) {
        case 'engaging_7d':
            conditions.push(Prisma.sql`COALESCE(act.mutating_days_7d, 0) > 0`);
            break;
        case 'browsing_7d':
            conditions.push(
                Prisma.sql`COALESCE(act.active_days_7d, 0) > 0 AND COALESCE(act.mutating_days_7d, 0) = 0`
            );
            break;
        case 'active_7d':
            conditions.push(
                Prisma.sql`act.last_day BETWEEN CAST(${todayUtc} AS DATE) - 6 AND CAST(${todayUtc} AS DATE)`
            );
            break;
        case 'active_30d':
            conditions.push(
                Prisma.sql`act.last_day BETWEEN CAST(${todayUtc} AS DATE) - 29 AND CAST(${todayUtc} AS DATE)`
            );
            break;
        case 'dormant_30d':
            conditions.push(
                Prisma.sql`act.last_day BETWEEN CAST(${todayUtc} AS DATE) - 29 AND CAST(${todayUtc} AS DATE) - 7`
            );
            break;
        case 'never_returned':
            conditions.push(
                Prisma.sql`u."createdAt"::date <= CAST(${todayUtc} AS DATE) - 1 AND COALESCE(act.returned_after_signup, false) = false`
            );
            break;
        default:
            break;
    }

    const whereClause = Prisma.join(conditions, ' AND ');

    const [countRows, rows] = await Promise.all([
        db.$queryRaw<Array<{ total: bigint }>>`
            WITH activity_agg AS (
                SELECT
                    ua."userId",
                    MAX(ua."day") AS last_day,
                    COUNT(*) FILTER (
                        WHERE ua."day" BETWEEN CAST(${todayUtc} AS DATE) - 6 AND CAST(${todayUtc} AS DATE)
                    ) AS active_days_7d,
                    COUNT(*) FILTER (
                        WHERE ua."day" BETWEEN CAST(${todayUtc} AS DATE) - 6 AND CAST(${todayUtc} AS DATE)
                          AND ua."didMutate" = true
                    ) AS mutating_days_7d,
                    BOOL_OR(ua."day" > u2."createdAt"::date) AS returned_after_signup
                FROM "UserActivityDay" ua
                INNER JOIN "user" u2 ON u2."id" = ua."userId"
                GROUP BY ua."userId"
            )
            SELECT COUNT(*) AS total
            FROM "user" u
            LEFT JOIN activity_agg act ON act."userId" = u."id"
            WHERE ${whereClause}
        `,
        db.$queryRaw<UserRosterSqlRow[]>`
            WITH activity_agg AS (
                SELECT
                    ua."userId",
                    MAX(ua."day") AS last_day,
                    MAX(ua."lastSeenAt") AS last_seen_at,
                    COUNT(*) FILTER (
                        WHERE ua."day" BETWEEN CAST(${todayUtc} AS DATE) - 6 AND CAST(${todayUtc} AS DATE)
                    ) AS active_days_7d,
                    COUNT(*) FILTER (
                        WHERE ua."day" BETWEEN CAST(${todayUtc} AS DATE) - 6 AND CAST(${todayUtc} AS DATE)
                          AND ua."didMutate" = true
                    ) AS mutating_days_7d,
                    COUNT(*) FILTER (
                        WHERE ua."day" BETWEEN CAST(${todayUtc} AS DATE) - 29 AND CAST(${todayUtc} AS DATE)
                    ) AS active_days_30d,
                    COUNT(*) AS active_days_total,
                    COUNT(*) FILTER (
                        WHERE ua."day" BETWEEN CAST(${todayUtc} AS DATE) - 29 AND CAST(${todayUtc} AS DATE)
                          AND ua."didMutate" = true
                    ) AS mutating_days_30d,
                    BOOL_OR(ua."day" > u2."createdAt"::date) AS returned_after_signup
                FROM "UserActivityDay" ua
                INNER JOIN "user" u2 ON u2."id" = ua."userId"
                GROUP BY ua."userId"
            ),
            col_counts AS (
                SELECT "userId", COUNT(*) AS cnt
                FROM "CollectionEntry"
                WHERE "deletedAt" IS NULL
                GROUP BY "userId"
            ),
            binder_counts AS (
                SELECT "userId", COUNT(*) AS cnt
                FROM "Binder"
                WHERE "deletedAt" IS NULL
                GROUP BY "userId"
            ),
            wish_counts AS (
                SELECT "userId", COUNT(*) AS cnt
                FROM "WishlistItem"
                WHERE "deletedAt" IS NULL
                GROUP BY "userId"
            )
            SELECT
                u."id",
                u."name",
                u."email",
                u."username",
                u."displayUsername" AS display_username,
                u."isProfilePublic" AS is_profile_public,
                u."emailVerified" AS email_verified,
                u."createdAt" AS created_at,
                act.last_seen_at,
                COALESCE(act.active_days_7d, 0) AS active_days_7d,
                COALESCE(act.mutating_days_7d, 0) AS mutating_days_7d,
                COALESCE(act.active_days_30d, 0) AS active_days_30d,
                COALESCE(act.active_days_total, 0) AS active_days_total,
                COALESCE(act.mutating_days_30d, 0) AS mutating_days_30d,
                COALESCE(act.returned_after_signup, false) AS returned_after_signup,
                COALESCE(cc.cnt, 0) AS collection_count,
                COALESCE(bc.cnt, 0) AS binder_count,
                COALESCE(wc.cnt, 0) AS wishlist_count
            FROM "user" u
            LEFT JOIN activity_agg act ON act."userId" = u."id"
            LEFT JOIN col_counts cc ON cc."userId" = u."id"
            LEFT JOIN binder_counts bc ON bc."userId" = u."id"
            LEFT JOIN wish_counts wc ON wc."userId" = u."id"
            WHERE ${whereClause}
            ORDER BY act.last_seen_at DESC NULLS LAST, u."createdAt" DESC
            LIMIT ${limit}
            OFFSET ${offset}
        `
    ]);

    const recentByUser = new Map<string, UserActivityDayDot[]>();
    if (rows.length > 0) {
        const userIds = rows.map((row) => row.id);
        const recentDayRows = await db.$queryRaw<UserRecentDaySqlRow[]>`
            SELECT
                ua."userId" AS user_id,
                TO_CHAR(ua."day", 'YYYY-MM-DD') AS day,
                ua."didMutate" AS did_mutate
            FROM "UserActivityDay" ua
            WHERE ua."userId" IN (${Prisma.join(userIds)})
              AND ua."day" BETWEEN CAST(${todayUtc} AS DATE) - 29 AND CAST(${todayUtc} AS DATE)
            ORDER BY ua."day" ASC
        `;
        for (const item of recentDayRows) {
            let list = recentByUser.get(item.user_id);
            if (!list) {
                list = [];
                recentByUser.set(item.user_id, list);
            }
            list.push({ day: item.day, didMutate: Boolean(item.did_mutate) });
        }
    }

    return {
        todayUtc,
        total: Number(countRows[0]?.total ?? 0),
        users: rows.map((row) => {
            const activeDays7d = Number(row.active_days_7d);
            const mutatingDays7d = Number(row.mutating_days_7d);
            const engagementStatus7d: UserEngagementStatus7d =
                mutatingDays7d > 0
                    ? 'engaging'
                    : activeDays7d > 0
                      ? 'browsing'
                      : 'inactive';

            return {
                id: row.id,
                name: row.name,
                email: row.email,
                username: row.username,
                displayUsername: row.display_username,
                isProfilePublic: row.is_profile_public,
                emailVerified: row.email_verified,
                createdAt: row.created_at.toISOString(),
                lastSeenAt: row.last_seen_at ? row.last_seen_at.toISOString() : null,
                activeDays7d,
                mutatingDays7d,
                engagementStatus7d,
                activeDays30d: Number(row.active_days_30d),
                activeDaysTotal: Number(row.active_days_total),
                mutatingDays30d: Number(row.mutating_days_30d),
                returnedAfterSignup: Boolean(row.returned_after_signup),
                collectionCount: Number(row.collection_count),
                binderCount: Number(row.binder_count),
                wishlistCount: Number(row.wishlist_count),
                recent30dActivity: recentByUser.get(row.id) ?? []
            };
        })
    };
}

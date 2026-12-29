export type AnalyticsRangeDays = 14 | 30 | 90;

export type UserActivityFilter =
    | 'all'
    | 'engaging_7d'
    | 'browsing_7d'
    | 'active_7d'
    | 'active_30d'
    | 'dormant_30d'
    | 'never_returned';

export type UserEngagementStatus7d = 'engaging' | 'browsing' | 'inactive';

export const COHORT_WEEK_OFFSETS = [0, 1, 2, 3, 4, 6, 8] as const;

export interface RetentionRateStat {
    retained: number;
    eligible: number;
    rate: number | null;
}

export interface ActivationFunnelStep {
    key:
        | 'signed_up'
        | 'verified_email'
        | 'claimed_username'
        | 'added_card'
        | 'created_binder'
        | 'added_wishlist'
        | 'returned_after_signup';
    label: string;
    hint: string;
    count: number;
    denominator: number;
    rate: number | null;
}

export interface L30FrequencyBucket {
    key: '1d' | '2_3d' | '4_7d' | '8_14d' | '15_plus';
    label: string;
    users: number;
    share: number | null;
}

export interface DailyActivityPoint {
    day: string;
    dau: number;
    returningDau: number;
    newDau: number;
    mutatingDau: number;
    signups: number;
    wau: number;
    mau: number;
}

export interface WeeklyCohortCell {
    offset: number;
    retained: number;
    rate: number | null;
    complete: boolean;
}

export interface WeeklyCohortRow {
    cohortWeek: string;
    cohortSize: number;
    weeks: WeeklyCohortCell[];
}

export interface AdminAnalyticsOverview {
    generatedAt: string;
    todayUtc: string;
    rangeDays: AnalyticsRangeDays;
    summary: {
        totalUsers: number;
        verifiedUsers: number;
        newUsers7d: number;
        newUsers30d: number;
        dauToday: number;
        dauYesterday: number;
        avgDau7d: number;
        wau: number;
        mau: number;
        mutatingWau: number;
        browsingOnlyWau: number;
        returningWau: number;
        stickinessDauMau: number | null;
        stickinessWauMau: number | null;
        dormantUsers: number;
        neverReturnedUsers: number;
    };
    retentionHighlights: {
        returnedAfterSignup: RetentionRateStat;
        d1: RetentionRateStat;
        firstWeekReturn: RetentionRateStat;
        week2: RetentionRateStat;
        day30Window: RetentionRateStat;
    };
    activationFunnel: ActivationFunnelStep[];
    l30Distribution: L30FrequencyBucket[];
    dailySeries: DailyActivityPoint[];
    weeklyCohorts: WeeklyCohortRow[];
}

export interface UserActivityDayDot {
    day: string;
    didMutate: boolean;
}

export interface AdminUserActivityRow {
    id: string;
    name: string | null;
    email: string;
    username: string | null;
    displayUsername: string | null;
    isProfilePublic: boolean;
    emailVerified: boolean;
    createdAt: string;
    lastSeenAt: string | null;
    activeDays7d: number;
    mutatingDays7d: number;
    engagementStatus7d: UserEngagementStatus7d;
    activeDays30d: number;
    activeDaysTotal: number;
    mutatingDays30d: number;
    returnedAfterSignup: boolean;
    collectionCount: number;
    binderCount: number;
    wishlistCount: number;
    recent30dActivity: UserActivityDayDot[];
}

export interface AdminUserActivityListResult {
    todayUtc: string;
    total: number;
    users: AdminUserActivityRow[];
}

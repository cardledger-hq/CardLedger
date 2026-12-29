'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatDistanceToNowStrict, parseISO } from 'date-fns';
import {
    Activity,
    BookOpen,
    Bookmark,
    ExternalLink,
    Layers,
    RefreshCw,
    Search,
    Users
} from 'lucide-react';
import { trpc } from '@/src/utils/trpc';
import type {
    AdminAnalyticsOverview,
    AdminUserActivityListResult,
    AnalyticsRangeDays,
    RetentionRateStat,
    UserActivityFilter
} from '@/src/shared-types/adminAnalytics';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { ActivityTrendChart } from './ActivityTrendChart';
import { RetentionCohortTable } from './RetentionCohortTable';
import { ActivationFunnelCard } from './ActivationFunnelCard';
import { EngagementFrequencyCard } from './EngagementFrequencyCard';
import { UserActivityStrip } from './UserActivityStrip';

interface AdminAnalyticsClientProps {
    initialOverview: AdminAnalyticsOverview;
    initialUserList: AdminUserActivityListResult;
}

const RANGE_OPTIONS: AnalyticsRangeDays[] = [14, 30, 90];

const USER_FILTER_OPTIONS: Array<{ id: UserActivityFilter; label: string }> = [
    { id: 'all', label: 'All accounts' },
    { id: 'engaging_7d', label: 'Engaging 7d' },
    { id: 'browsing_7d', label: 'Browsing only 7d' },
    { id: 'active_7d', label: 'All active 7d' },
    { id: 'active_30d', label: 'Active 30d' },
    { id: 'dormant_30d', label: 'Dormant 8–30d' },
    { id: 'never_returned', label: 'Never returned' }
];

const PAGE_SIZE = 50;

function formatRate(rate: number | null): string {
    if (rate === null) return '—';
    return `${rate.toFixed(rate % 1 === 0 ? 0 : 1)}%`;
}

function formatRelativeUtc(iso: string | null): string {
    if (!iso) return 'Never';
    try {
        return formatDistanceToNowStrict(parseISO(iso), { addSuffix: true });
    } catch {
        return iso;
    }
}

const utcShortDateFormatter = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
});

const utcDateTimeFormatter = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC'
});

function formatShortDate(iso: string): string {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    return utcShortDateFormatter.format(dt);
}

function formatExactUtc(iso: string | null): string {
    if (!iso) return 'No recorded activity';
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    return `${utcDateTimeFormatter.format(dt)} UTC`;
}

function MetricCell({
    label,
    value,
    subtext,
    accentClass = 'text-foreground'
}: {
    label: string;
    value: string;
    subtext: string;
    accentClass?: string;
}) {
    return (
        <div className='flex flex-col justify-between gap-1 p-4 sm:p-5'>
            <span className='text-xs font-medium text-muted-foreground'>{label}</span>
            <div className={`text-2xl font-bold tracking-tight tabular-nums ${accentClass}`}>
                {value}
            </div>
            <span className='text-xs tabular-nums text-muted-foreground'>{subtext}</span>
        </div>
    );
}

function RetentionMilestoneBar({
    label,
    windowHint,
    stat
}: {
    label: string;
    windowHint: string;
    stat: RetentionRateStat;
}) {
    const pct = stat.rate ?? 0;
    return (
        <div className='space-y-1.5'>
            <div className='flex items-baseline justify-between gap-2 text-xs'>
                <div>
                    <span className='font-medium text-foreground'>{label}</span>
                    <span className='ml-1.5 text-muted-foreground'>{windowHint}</span>
                </div>
                <div className='shrink-0 tabular-nums'>
                    <span className='font-semibold text-foreground'>{formatRate(stat.rate)}</span>
                    <span className='ml-1.5 text-muted-foreground'>
                        ({stat.retained}/{stat.eligible})
                    </span>
                </div>
            </div>
            <div className='h-2 w-full overflow-hidden rounded-full bg-muted/50'>
                <div
                    className='h-full rounded-full bg-emerald-500 transition-all duration-300'
                    style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                />
            </div>
        </div>
    );
}

export function AdminAnalyticsClient({
    initialOverview,
    initialUserList
}: AdminAnalyticsClientProps) {
    const [rangeDays, setRangeDays] = useState<AnalyticsRangeDays>(30);
    const [userFilter, setUserFilter] = useState<UserActivityFilter>('all');
    const [searchInput, setSearchInput] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [pageOffset, setPageOffset] = useState(0);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchInput.trim());
            setPageOffset(0);
        }, 250);
        return () => clearTimeout(timer);
    }, [searchInput]);

    const overviewQuery = trpc.admin.getAnalyticsOverview.useQuery(
        { rangeDays },
        {
            initialData: rangeDays === initialOverview.rangeDays ? initialOverview : undefined,
            staleTime: 60_000
        }
    );

    const isInitialRosterQuery =
        userFilter === 'all' && debouncedSearch === '' && pageOffset === 0;

    const usersQuery = trpc.admin.getUserActivityList.useQuery(
        {
            filter: userFilter,
            search: debouncedSearch || undefined,
            limit: PAGE_SIZE,
            offset: pageOffset
        },
        {
            initialData: isInitialRosterQuery ? initialUserList : undefined,
            staleTime: 60_000
        }
    );

    const overview = overviewQuery.data ?? initialOverview;
    const roster = usersQuery.data ?? initialUserList;
    const { summary, retentionHighlights } = overview;

    const isRefreshing = overviewQuery.isFetching || usersQuery.isFetching;

    const handleRefresh = () => {
        void Promise.all([overviewQuery.refetch(), usersQuery.refetch()]);
    };

    const handleJumpToRosterFilter = (filter: 'engaging_7d' | 'browsing_7d') => {
        setUserFilter(filter);
        setPageOffset(0);
        document.getElementById('member-activity-roster')?.scrollIntoView({
            behavior: 'smooth',
            block: 'start'
        });
    };

    const totalPages = Math.max(1, Math.ceil(roster.total / PAGE_SIZE));
    const currentPage = Math.floor(pageOffset / PAGE_SIZE) + 1;

    return (
        <div className='mx-auto max-w-screen-2xl space-y-6 px-4 py-8 md:px-8'>
            {/* Header Bar */}
            <header className='flex flex-wrap items-end justify-between gap-4'>
                <div className='space-y-1'>
                    <div className='flex items-center gap-2'>
                        <Activity className='h-5 w-5 text-muted-foreground' aria-hidden='true' />
                        <h1 className='text-2xl font-bold tracking-tight text-foreground'>
                            Operator Analytics
                        </h1>
                    </div>
                    <p className='text-sm text-muted-foreground'>
                        First-party Postgres activity rollup · UTC day{' '}
                        <span className='font-medium tabular-nums text-foreground'>
                            {overview.todayUtc}
                        </span>{' '}
                        · updated {formatRelativeUtc(overview.generatedAt)}
                    </p>
                </div>

                <div className='flex flex-wrap items-center gap-2'>
                    <div
                        role='group'
                        aria-label='Date range'
                        className='inline-flex rounded-lg border border-border bg-card p-0.5'
                    >
                        {RANGE_OPTIONS.map((days) => {
                            const active = rangeDays === days;
                            return (
                                <button
                                    key={days}
                                    type='button'
                                    onClick={() => setRangeDays(days)}
                                    className={`rounded-md px-3 py-1.5 text-xs font-medium tabular-nums transition-colors ${
                                        active
                                            ? 'bg-primary text-primary-foreground'
                                            : 'text-muted-foreground hover:text-foreground'
                                    }`}
                                >
                                    {days}d
                                </button>
                            );
                        })}
                    </div>

                    <Button
                        type='button'
                        variant='outline'
                        size='sm'
                        onClick={handleRefresh}
                        disabled={isRefreshing}
                        className='gap-1.5'
                    >
                        <RefreshCw
                            className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
                        />
                        <span>Refresh</span>
                    </Button>
                </div>
            </header>

            {/* Unified KPI Strip */}
            <section
                aria-label='Headline metrics'
                className='grid grid-cols-2 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-y-0'
            >
                <MetricCell
                    label='DAU (today UTC)'
                    value={String(summary.dauToday)}
                    subtext={`7d avg ${summary.avgDau7d} · yest ${summary.dauYesterday}`}
                />
                <MetricCell
                    label='WAU (7d)'
                    value={String(summary.wau)}
                    subtext={`${summary.mutatingWau} edited · ${summary.browsingOnlyWau} browse-only`}
                />
                <MetricCell
                    label='MAU (30d)'
                    value={String(summary.mau)}
                    subtext={`WAU / MAU ${formatRate(summary.stickinessWauMau)}`}
                />
                <MetricCell
                    label='Stickiness (DAU / MAU)'
                    value={formatRate(summary.stickinessDauMau)}
                    subtext='Uses 7d completed avg DAU'
                    accentClass={
                        summary.stickinessDauMau !== null && summary.stickinessDauMau >= 20
                            ? 'text-trend-up'
                            : 'text-foreground'
                    }
                />
                <MetricCell
                    label='Returned after signup'
                    value={formatRate(retentionHighlights.returnedAfterSignup.rate)}
                    subtext={`${retentionHighlights.returnedAfterSignup.retained} / ${retentionHighlights.returnedAfterSignup.eligible} eligible`}
                />
                <MetricCell
                    label='Total accounts'
                    value={String(summary.totalUsers)}
                    subtext={`+${summary.newUsers7d} in 7d · +${summary.newUsers30d} in 30d`}
                />
            </section>

            {/* Primary Chart + Retention & Account Health */}
            <div className='grid grid-cols-1 gap-6 lg:grid-cols-12'>
                <div className='lg:col-span-8'>
                    <ActivityTrendChart series={overview.dailySeries} />
                </div>

                <aside className='flex flex-col justify-between gap-6 rounded-xl border border-border bg-card p-5 lg:col-span-4'>
                    <div className='space-y-4'>
                        <div>
                            <h2 className='text-base font-semibold text-foreground'>
                                Retention milestones
                            </h2>
                            <p className='text-xs text-muted-foreground'>
                                All-time share of eligible signups who returned during each window
                            </p>
                        </div>

                        <div className='space-y-3.5'>
                            <RetentionMilestoneBar
                                label='Day 1'
                                windowHint='day +1'
                                stat={retentionHighlights.d1}
                            />
                            <RetentionMilestoneBar
                                label='First week return'
                                windowHint='days 1–7'
                                stat={retentionHighlights.firstWeekReturn}
                            />
                            <RetentionMilestoneBar
                                label='Week 2'
                                windowHint='days 7–13'
                                stat={retentionHighlights.week2}
                            />
                            <RetentionMilestoneBar
                                label='Day 30 window'
                                windowHint='days 28–34'
                                stat={retentionHighlights.day30Window}
                            />
                        </div>
                    </div>

                    <div className='space-y-3 border-t border-border pt-4'>
                        <h3 className='text-xs font-medium text-muted-foreground'>
                            Account health snapshot
                        </h3>
                        <dl className='grid grid-cols-2 gap-3 text-sm'>
                            <div className='rounded-lg border border-border bg-background/60 p-3'>
                                <dt className='text-xs text-muted-foreground'>Verified emails</dt>
                                <dd className='mt-0.5 text-lg font-semibold tabular-nums text-foreground'>
                                    {summary.verifiedUsers}
                                    <span className='ml-1 text-xs font-normal text-muted-foreground'>
                                        / {summary.totalUsers}
                                    </span>
                                </dd>
                            </div>
                            <div className='rounded-lg border border-border bg-background/60 p-3'>
                                <dt className='text-xs text-muted-foreground'>Edited (7d)</dt>
                                <dd className='mt-0.5 text-lg font-semibold tabular-nums text-foreground'>
                                    {summary.mutatingWau}
                                    <span className='ml-1 text-xs font-normal text-muted-foreground'>
                                        / {summary.wau} WAU
                                    </span>
                                </dd>
                            </div>
                            <div className='rounded-lg border border-border bg-background/60 p-3'>
                                <dt className='text-xs text-muted-foreground'>Dormant (8–30d)</dt>
                                <dd className='mt-0.5 text-lg font-semibold tabular-nums text-amber-600 dark:text-amber-400'>
                                    {summary.dormantUsers}
                                </dd>
                            </div>
                            <div className='rounded-lg border border-border bg-background/60 p-3'>
                                <dt className='text-xs text-muted-foreground'>Never returned</dt>
                                <dd className='mt-0.5 text-lg font-semibold tabular-nums text-muted-foreground'>
                                    {summary.neverReturnedUsers}
                                </dd>
                            </div>
                        </dl>
                    </div>
                </aside>
            </div>

            {/* Activation Funnel & Power-User Curve */}
            <div className='grid grid-cols-1 gap-6 lg:grid-cols-12'>
                <div className='lg:col-span-7'>
                    <ActivationFunnelCard steps={overview.activationFunnel} />
                </div>
                <div className='lg:col-span-5'>
                    <EngagementFrequencyCard
                        buckets={overview.l30Distribution}
                        mau={summary.mau}
                        wau={summary.wau}
                        mutatingWau={summary.mutatingWau}
                        browsingOnlyWau={summary.browsingOnlyWau}
                        onSelectFilter={handleJumpToRosterFilter}
                    />
                </div>
            </div>

            {/* Weekly Retention Cohort Heatmap */}
            <RetentionCohortTable cohorts={overview.weeklyCohorts} />

            {/* Member Activity Roster */}
            <section
                id='member-activity-roster'
                className='scroll-mt-20 rounded-xl border border-border bg-card'
            >
                <div className='flex flex-col gap-4 border-b border-border px-5 py-4 lg:flex-row lg:items-center lg:justify-between'>
                    <div className='flex items-center gap-2'>
                        <Users className='h-4 w-4 text-muted-foreground' aria-hidden='true' />
                        <div>
                            <h2 className='text-base font-semibold text-foreground'>
                                Member activity
                            </h2>
                            <p className='text-xs text-muted-foreground'>
                                Sorted by most recent activity · {roster.total} matching{' '}
                                {roster.total === 1 ? 'account' : 'accounts'}
                            </p>
                        </div>
                    </div>

                    <div className='flex flex-wrap items-center gap-2'>
                        <div className='flex flex-wrap items-center gap-1'>
                            {USER_FILTER_OPTIONS.map((opt) => {
                                const active = userFilter === opt.id;
                                return (
                                    <button
                                        key={opt.id}
                                        type='button'
                                        onClick={() => {
                                            setUserFilter(opt.id);
                                            setPageOffset(0);
                                        }}
                                        className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                                            active
                                                ? 'border-primary bg-primary text-primary-foreground'
                                                : 'border-border bg-background text-muted-foreground hover:text-foreground'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                );
                            })}
                        </div>

                        <div className='relative w-full sm:w-64'>
                            <Search
                                className='pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground'
                                aria-hidden='true'
                            />
                            <Input
                                type='search'
                                value={searchInput}
                                onChange={(e) => setSearchInput(e.target.value)}
                                placeholder='Filter @username, name, email'
                                aria-label='Filter accounts'
                                className='h-8 pl-8 text-xs'
                            />
                        </div>
                    </div>
                </div>

                {roster.users.length === 0 ? (
                    <div className='px-5 py-12 text-center text-sm text-muted-foreground'>
                        No accounts match this filter.
                    </div>
                ) : (
                    <div className='overflow-x-auto'>
                        <table className='w-full border-collapse text-sm'>
                            <thead>
                                <tr className='border-b border-border bg-background/50 text-left text-xs font-medium text-muted-foreground'>
                                    <th className='px-5 py-3 font-medium'>Account</th>
                                    <th className='px-4 py-3 font-medium'>Last active</th>
                                    <th className='px-4 py-3 font-medium'>
                                        <div className='flex items-center gap-2'>
                                            <span>Last 30 days</span>
                                            <span className='inline-flex items-center gap-1 text-[10px] font-normal'>
                                                <span className='inline-block h-2 w-2 rounded-[2px] bg-emerald-500' />
                                                Edited
                                            </span>
                                            <span className='inline-flex items-center gap-1 text-[10px] font-normal'>
                                                <span className='inline-block h-2 w-2 rounded-[2px] bg-sky-500/85' />
                                                Browsed
                                            </span>
                                        </div>
                                    </th>
                                    <th className='px-4 py-3 font-medium'>Signed up</th>
                                    <th className='px-4 py-3 text-right font-medium'>
                                        Active days (30d / total)
                                    </th>
                                    <th className='px-4 py-3 text-right font-medium'>
                                        Collection / Binders / Wants
                                    </th>
                                </tr>
                            </thead>
                            <tbody className='divide-y divide-border'>
                                {roster.users.map((u) => (
                                    <tr key={u.id} className='hover:bg-accent/30'>
                                        <td className='px-5 py-3'>
                                            <div className='flex flex-col'>
                                                <div className='flex flex-wrap items-center gap-1.5'>
                                                    <span className='font-medium text-foreground'>
                                                        {u.displayUsername
                                                            ? `@${u.displayUsername}`
                                                            : u.name || 'Unnamed account'}
                                                    </span>
                                                    {u.username && u.isProfilePublic && (
                                                        <Link
                                                            href={`/u/${u.username}`}
                                                            target='_blank'
                                                            rel='noreferrer'
                                                            className='text-muted-foreground hover:text-foreground'
                                                            aria-label={`View @${u.username} profile`}
                                                        >
                                                            <ExternalLink className='h-3 w-3' />
                                                        </Link>
                                                    )}
                                                    {u.engagementStatus7d === 'engaging' && (
                                                        <span className='rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300'>
                                                            Engaging 7d
                                                        </span>
                                                    )}
                                                    {u.engagementStatus7d === 'browsing' && (
                                                        <span className='rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300'>
                                                            Browsing 7d
                                                        </span>
                                                    )}
                                                    {!u.emailVerified && (
                                                        <span className='rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300'>
                                                            Unverified
                                                        </span>
                                                    )}
                                                    {u.returnedAfterSignup &&
                                                        u.engagementStatus7d === 'inactive' && (
                                                            <span className='rounded border border-border px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground'>
                                                                Returned
                                                            </span>
                                                        )}
                                                </div>
                                                <span className='text-xs text-muted-foreground'>
                                                    {u.email}
                                                    {u.name && u.displayUsername
                                                        ? ` · ${u.name}`
                                                        : ''}
                                                </span>
                                            </div>
                                        </td>
                                        <td
                                            className='whitespace-nowrap px-4 py-3 tabular-nums text-foreground'
                                            title={formatExactUtc(u.lastSeenAt)}
                                        >
                                            <div>{formatRelativeUtc(u.lastSeenAt)}</div>
                                            {u.lastSeenAt && (
                                                <div className='text-[11px] text-muted-foreground'>
                                                    {formatExactUtc(u.lastSeenAt)}
                                                </div>
                                            )}
                                        </td>
                                        <td className='whitespace-nowrap px-4 py-3'>
                                            <UserActivityStrip
                                                todayUtc={roster.todayUtc}
                                                recent30dActivity={u.recent30dActivity}
                                            />
                                        </td>
                                        <td className='whitespace-nowrap px-4 py-3 tabular-nums text-muted-foreground'>
                                            {formatShortDate(u.createdAt)}
                                        </td>
                                        <td className='whitespace-nowrap px-4 py-3 text-right tabular-nums'>
                                            <span className='font-semibold text-foreground'>
                                                {u.activeDays30d}
                                            </span>
                                            <span className='text-muted-foreground'>
                                                {' '}
                                                / {u.activeDaysTotal}
                                            </span>
                                            {u.mutatingDays30d > 0 && (
                                                <div className='text-[11px] text-amber-600 dark:text-amber-400'>
                                                    {u.mutatingDays30d}d edited
                                                </div>
                                            )}
                                        </td>
                                        <td className='whitespace-nowrap px-4 py-3 text-right tabular-nums text-muted-foreground'>
                                            <div className='inline-flex items-center gap-3 text-xs'>
                                                <span
                                                    className='inline-flex items-center gap-1'
                                                    title='Owned cards'
                                                >
                                                    <Layers className='h-3.5 w-3.5' />
                                                    <span className='font-medium text-foreground'>
                                                        {u.collectionCount}
                                                    </span>
                                                </span>
                                                <span
                                                    className='inline-flex items-center gap-1'
                                                    title='Binders'
                                                >
                                                    <BookOpen className='h-3.5 w-3.5' />
                                                    <span>{u.binderCount}</span>
                                                </span>
                                                <span
                                                    className='inline-flex items-center gap-1'
                                                    title='Wishlist items'
                                                >
                                                    <Bookmark className='h-3.5 w-3.5' />
                                                    <span>{u.wishlistCount}</span>
                                                </span>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {roster.total > PAGE_SIZE && (
                    <div className='flex items-center justify-between border-t border-border px-5 py-3 text-xs text-muted-foreground'>
                        <span className='tabular-nums'>
                            Page {currentPage} of {totalPages} ({roster.total} accounts)
                        </span>
                        <div className='flex items-center gap-2'>
                            <Button
                                type='button'
                                variant='outline'
                                size='sm'
                                disabled={pageOffset === 0}
                                onClick={() => setPageOffset(Math.max(0, pageOffset - PAGE_SIZE))}
                            >
                                Previous
                            </Button>
                            <Button
                                type='button'
                                variant='outline'
                                size='sm'
                                disabled={pageOffset + PAGE_SIZE >= roster.total}
                                onClick={() => setPageOffset(pageOffset + PAGE_SIZE)}
                            >
                                Next
                            </Button>
                        </div>
                    </div>
                )}
            </section>
        </div>
    );
}

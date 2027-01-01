'use client';

import type { L30FrequencyBucket } from '@/src/shared-types/adminAnalytics';
import { formatPercent } from './format';

interface EngagementFrequencyCardProps {
    buckets: L30FrequencyBucket[];
    mau: number;
    wau: number;
    mutatingWau: number;
    browsingOnlyWau: number;
    onSelectFilter?: (filter: 'engaging_7d' | 'browsing_7d') => void;
}

// Shares default to 0% (not "—") when unknown.
const formatShare = (share: number | null) => formatPercent(share, '0%');

export function EngagementFrequencyCard({
    buckets,
    mau,
    wau,
    mutatingWau,
    browsingOnlyWau,
    onSelectFilter
}: EngagementFrequencyCardProps) {
    const maxUsers = Math.max(1, ...buckets.map((b) => b.users));
    const engagingShare = wau > 0 ? Math.round((mutatingWau / wau) * 100) : 0;
    const browsingShare = wau > 0 ? 100 - engagingShare : 0;

    return (
        <section className='flex flex-col justify-between rounded-xl border border-border bg-card'>
            <div className='border-b border-border px-5 py-4'>
                <h2 className='text-base font-semibold text-foreground'>
                    Power-user curve (L30)
                </h2>
                <p className='text-xs text-muted-foreground'>
                    How many days each of your {mau} MAU visited in the last 30 days
                </p>
            </div>

            <div className='flex flex-1 flex-col justify-between gap-6 p-5'>
                {mau === 0 ? (
                    <div className='flex flex-1 items-center justify-center py-8 text-sm text-muted-foreground'>
                        No active users in the last 30 days yet.
                    </div>
                ) : (
                    <div
                        className='grid h-44 grid-cols-5 items-end gap-3 pt-4'
                        role='img'
                        aria-label='Distribution of monthly active users by active days in the last 30 days'
                    >
                        {buckets.map((bucket) => {
                            const heightPct =
                                bucket.users > 0
                                    ? Math.max(10, Math.round((bucket.users / maxUsers) * 100))
                                    : 4;
                            const isPower = bucket.key === '8_14d' || bucket.key === '15_plus';

                            return (
                                <div
                                    key={bucket.key}
                                    className='flex h-full flex-col items-center justify-end gap-1.5'
                                    title={`${bucket.label}: ${bucket.users} users (${formatShare(bucket.share)} of MAU)`}
                                >
                                    <div className='text-center tabular-nums'>
                                        <div className='text-xs font-semibold text-foreground'>
                                            {bucket.users}
                                        </div>
                                        <div className='text-[10px] text-muted-foreground'>
                                            {formatShare(bucket.share)}
                                        </div>
                                    </div>
                                    <div className='flex h-24 w-full items-end'>
                                        <div
                                            className={`w-full rounded-t-md transition-all duration-300 ${
                                                bucket.users === 0
                                                    ? 'bg-muted/35'
                                                    : isPower
                                                      ? 'bg-emerald-500 dark:bg-emerald-400'
                                                      : 'bg-blue-500/80 dark:bg-blue-400/80'
                                            }`}
                                            style={{ height: `${heightPct}%` }}
                                        />
                                    </div>
                                    <span className='whitespace-nowrap text-[11px] font-medium tabular-nums text-muted-foreground'>
                                        {bucket.label}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                )}

                <div className='space-y-2.5 border-t border-border pt-4'>
                    <div className='flex items-baseline justify-between text-xs'>
                        <span className='font-medium text-foreground'>
                            7d active split (Engaging vs. Browsing)
                        </span>
                        <span className='tabular-nums text-muted-foreground'>{wau} WAU</span>
                    </div>

                    <div className='flex h-2.5 w-full overflow-hidden rounded-full bg-muted/50'>
                        {wau > 0 && (
                            <>
                                <div
                                    className='h-full bg-emerald-500 transition-all duration-300'
                                    style={{ width: `${engagingShare}%` }}
                                    title={`Engaging (edited): ${mutatingWau}`}
                                />
                                <div
                                    className='h-full bg-sky-500 transition-all duration-300'
                                    style={{ width: `${browsingShare}%` }}
                                    title={`Browsing only: ${browsingOnlyWau}`}
                                />
                            </>
                        )}
                    </div>

                    <div className='flex flex-wrap items-center justify-between gap-2 text-xs'>
                        <button
                            type='button'
                            onClick={() => onSelectFilter?.('engaging_7d')}
                            className='inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground'
                        >
                            <span className='h-2 w-2 rounded-full bg-emerald-500' />
                            <span className='tabular-nums'>
                                <strong className='font-semibold text-foreground'>
                                    {mutatingWau}
                                </strong>{' '}
                                engaging ({engagingShare}%)
                            </span>
                        </button>
                        <button
                            type='button'
                            onClick={() => onSelectFilter?.('browsing_7d')}
                            className='inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground'
                        >
                            <span className='h-2 w-2 rounded-full bg-sky-500' />
                            <span className='tabular-nums'>
                                <strong className='font-semibold text-foreground'>
                                    {browsingOnlyWau}
                                </strong>{' '}
                                browsing only ({browsingShare}%)
                            </span>
                        </button>
                    </div>
                </div>
            </div>
        </section>
    );
}

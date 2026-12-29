'use client';

import {
    COHORT_WEEK_OFFSETS,
    type WeeklyCohortRow
} from '@/src/shared-types/adminAnalytics';

interface RetentionCohortTableProps {
    cohorts: WeeklyCohortRow[];
}

const utcCohortWeekFormatter = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
});

function formatCohortWeek(weekStr: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(weekStr);
    if (!match) return weekStr;
    const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    return utcCohortWeekFormatter.format(dt);
}

function getHeatClasses(rate: number | null, offset: number): string {
    if (rate === null) {
        return 'bg-transparent text-muted-foreground/40';
    }
    if (offset === 0) {
        return 'bg-muted/40 text-foreground';
    }
    if (rate >= 50) {
        return 'bg-emerald-500/30 text-emerald-950 dark:bg-emerald-500/35 dark:text-emerald-100';
    }
    if (rate >= 30) {
        return 'bg-emerald-500/20 text-emerald-900 dark:bg-emerald-500/25 dark:text-emerald-200';
    }
    if (rate >= 15) {
        return 'bg-emerald-500/12 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300';
    }
    if (rate > 0) {
        return 'bg-emerald-500/5 text-foreground';
    }
    return 'bg-muted/20 text-muted-foreground';
}

export function RetentionCohortTable({ cohorts }: RetentionCohortTableProps) {
    return (
        <section className='rounded-xl border border-border bg-card'>
            <div className='flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-5 py-4'>
                <div>
                    <h2 className='text-base font-semibold text-foreground'>
                        Weekly retention cohorts
                    </h2>
                    <p className='text-xs text-muted-foreground'>
                        Share of each Monday-UTC signup cohort active during Week +N (dashed cells
                        are still in progress)
                    </p>
                </div>
            </div>

            {cohorts.length === 0 ? (
                <div className='px-5 py-10 text-center text-sm text-muted-foreground'>
                    No signup cohorts in the past 10 weeks yet.
                </div>
            ) : (
                <div className='overflow-x-auto'>
                    <table className='w-full border-collapse text-sm'>
                        <thead>
                            <tr className='border-b border-border bg-background/50 text-left text-xs font-medium text-muted-foreground'>
                                <th className='sticky left-0 z-10 bg-card px-4 py-3 font-medium'>
                                    Signup week
                                </th>
                                <th className='px-3 py-3 text-right font-medium'>Users</th>
                                {COHORT_WEEK_OFFSETS.map((offset) => (
                                    <th
                                        key={offset}
                                        className='min-w-[78px] px-2 py-3 text-center font-medium tabular-nums'
                                    >
                                        {offset === 0 ? 'Week 0' : `Week +${offset}`}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className='divide-y divide-border'>
                            {cohorts.map((row) => (
                                <tr key={row.cohortWeek} className='hover:bg-accent/30'>
                                    <td className='sticky left-0 z-10 whitespace-nowrap bg-card px-4 py-2.5 font-medium text-foreground'>
                                        {formatCohortWeek(row.cohortWeek)}
                                    </td>
                                    <td className='whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums text-muted-foreground'>
                                        {row.cohortSize}
                                    </td>
                                    {row.weeks.map((cell) => (
                                        <td key={cell.offset} className='p-1.5 text-center'>
                                            {cell.rate === null ? (
                                                <span className='block py-1.5 text-xs text-muted-foreground/40'>
                                                    —
                                                </span>
                                            ) : (
                                                <div
                                                    title={`${cell.retained} of ${row.cohortSize} users active in Week +${cell.offset}${cell.complete ? '' : ' (week in progress)'}`}
                                                    className={`rounded-md px-2 py-1.5 tabular-nums ${getHeatClasses(cell.rate, cell.offset)} ${
                                                        cell.complete
                                                            ? ''
                                                            : 'border border-dashed border-border'
                                                    }`}
                                                >
                                                    <div className='text-xs font-semibold leading-tight'>
                                                        {cell.rate.toFixed(
                                                            cell.rate % 1 === 0 ? 0 : 1
                                                        )}
                                                        %
                                                    </div>
                                                    <div className='text-[10px] leading-tight opacity-75'>
                                                        {cell.retained}/{row.cohortSize}
                                                    </div>
                                                </div>
                                            )}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}

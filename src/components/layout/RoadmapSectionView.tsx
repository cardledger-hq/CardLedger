import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import {
    GITHUB_PROJECT_URL,
    KANBAN_COLUMN_LABELS,
    getIssueUrl,
    type KanbanColumn,
    type LatestUpdateItem,
    type RoadmapBoardItem
} from '@/src/lib/landingRoadmap';

const COLUMN_PILL_CLASSES: Record<KanbanColumn, string> = {
    in_review:
        'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    in_progress: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400',
    ready: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400',
    backlog: 'border-border bg-muted/50 text-muted-foreground'
};

export interface RoadmapSectionViewProps {
    latestUpdates: readonly LatestUpdateItem[];
    upcomingItems: readonly RoadmapBoardItem[];
    totalUpcomingCount: number;
}

export function RoadmapSectionView({
    latestUpdates,
    upcomingItems,
    totalUpcomingCount
}: RoadmapSectionViewProps) {
    return (
        <section
            id='roadmap'
            aria-labelledby='roadmap-heading'
            className='border-t border-border bg-background'
        >
            <div className='mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:py-20 lg:grid-cols-12 lg:gap-12'>
                {/* Left column: context + dated Latest updates */}
                <div className='flex flex-col gap-6 lg:col-span-5'>
                    <div className='space-y-3'>
                        <h2
                            id='roadmap-heading'
                            className='text-3xl font-semibold tracking-tight md:text-[34px] md:leading-[1.15]'
                        >
                            Built in the open.
                        </h2>
                        <p className='max-w-[44ch] text-base leading-relaxed text-muted-foreground md:text-[17px] md:leading-[1.6]'>
                            We ship iteratively and track every milestone on a public board. See
                            what landed recently or follow what is queued next on GitHub.
                        </p>
                    </div>

                    <div className='space-y-3 border-t border-border pt-5'>
                        <p className='text-sm font-semibold text-foreground'>Latest updates</p>
                        <ul className='list-none divide-y divide-border/60 pl-0'>
                            {latestUpdates.map((item) => (
                                <li
                                    key={item.id}
                                    className='my-0 flex items-baseline justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-sm'
                                >
                                    <div className='min-w-0'>
                                        {item.href ? (
                                            <Link
                                                href={item.href}
                                                className='font-medium text-foreground hover:underline underline-offset-4'
                                            >
                                                {item.title}
                                            </Link>
                                        ) : (
                                            <span className='font-medium text-foreground'>
                                                {item.title}
                                            </span>
                                        )}
                                        <span className='ml-2 font-mono text-xs text-muted-foreground'>
                                            <a
                                                href={getIssueUrl(item.issueNumber)}
                                                target='_blank'
                                                rel='noopener noreferrer'
                                                className='hover:text-foreground'
                                            >
                                                #{item.issueNumber}
                                            </a>
                                        </span>
                                    </div>
                                    <time className='shrink-0 text-xs tabular-nums text-muted-foreground'>
                                        {item.shippedAt}
                                    </time>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>

                {/* Right column: Kanban-ordered roadmap (In review → In progress → Ready → Backlog) */}
                <div className='lg:col-span-7'>
                    <div className='overflow-hidden rounded-xl border border-border bg-card'>
                        <div className='flex items-center justify-between border-b border-border px-4 py-3 sm:px-5'>
                            <h3 className='text-sm font-semibold text-foreground'>
                                Up next on the roadmap
                            </h3>
                            <a
                                href={GITHUB_PROJECT_URL}
                                target='_blank'
                                rel='noopener noreferrer'
                                className='inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground'
                            >
                                Track on GitHub
                                <ArrowUpRight className='h-3.5 w-3.5' aria-hidden='true' />
                            </a>
                        </div>

                        <div className='divide-y divide-border'>
                            {upcomingItems.map((item) => (
                                <div
                                    key={item.id}
                                    className='flex flex-col gap-2 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-4 sm:px-5'
                                >
                                    <div className='min-w-0 space-y-1'>
                                        <a
                                            href={item.url}
                                            target='_blank'
                                            rel='noopener noreferrer'
                                            className='block text-sm font-semibold text-foreground hover:underline underline-offset-4'
                                        >
                                            {item.title}
                                        </a>
                                        {item.summary && (
                                            <p className='max-w-[58ch] text-sm text-muted-foreground'>
                                                {item.summary}
                                            </p>
                                        )}
                                    </div>

                                    <div className='flex shrink-0 items-center gap-2 pt-0.5'>
                                        <span
                                            className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${COLUMN_PILL_CLASSES[item.column]}`}
                                        >
                                            {KANBAN_COLUMN_LABELS[item.column]}
                                        </span>
                                        <a
                                            href={item.url}
                                            target='_blank'
                                            rel='noopener noreferrer'
                                            aria-label={`View GitHub issue #${item.issueNumber} for ${item.title}`}
                                            className='inline-flex items-center gap-0.5 font-mono text-xs text-muted-foreground hover:text-foreground'
                                        >
                                            #{item.issueNumber}
                                            <ArrowUpRight className='h-3 w-3' aria-hidden='true' />
                                        </a>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {totalUpcomingCount > upcomingItems.length && (
                            <div className='flex items-center justify-between border-t border-border bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground sm:px-5'>
                                <span>
                                    Showing {upcomingItems.length} of {totalUpcomingCount} open
                                    board items
                                </span>
                                <a
                                    href={GITHUB_PROJECT_URL}
                                    target='_blank'
                                    rel='noopener noreferrer'
                                    className='inline-flex items-center gap-1 font-medium text-foreground hover:underline underline-offset-4'
                                >
                                    View full board
                                    <ArrowUpRight className='h-3 w-3' aria-hidden='true' />
                                </a>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </section>
    );
}

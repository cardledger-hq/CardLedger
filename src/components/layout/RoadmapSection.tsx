import Link from 'next/link';
import { ArrowUpRight, CheckCircle2 } from 'lucide-react';
import {
    getIssueUrl,
    getShippedLandingItems,
    getUpcomingRoadmapItems
} from '@/src/lib/landingRoadmap';

export function RoadmapSection() {
    const shippedItems = getShippedLandingItems();
    const upcomingItems = getUpcomingRoadmapItems();

    return (
        <section
            id='roadmap'
            aria-labelledby='roadmap-heading'
            className='border-t border-border bg-background'
        >
            <div className='mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:py-20 lg:grid-cols-12 lg:gap-12'>
                {/* Left column: context + recently shipped links */}
                <div className='flex flex-col gap-5 lg:col-span-5'>
                    <div className='space-y-2.5'>
                        <h2
                            id='roadmap-heading'
                            className='text-2xl font-semibold tracking-tight md:text-[28px]'
                        >
                            Built in the open.
                        </h2>
                        <p className='max-w-[44ch] text-[15px] leading-relaxed text-muted-foreground'>
                            We ship iteratively and track every milestone publicly. Jump to what is
                            live today or follow what is queued next on GitHub.
                        </p>
                    </div>

                    <div className='space-y-2.5 border-t border-border pt-5'>
                        <p className='text-sm font-semibold text-foreground'>Live today</p>
                        <ul className='list-none space-y-2 pl-0'>
                            {shippedItems.map((item) => (
                                <li key={item.id} className='my-0'>
                                    <div className='flex items-center justify-between gap-2 text-sm'>
                                        <span className='flex items-center gap-2 text-foreground'>
                                            <CheckCircle2
                                                className='h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400'
                                                aria-hidden='true'
                                            />
                                            {item.href ? (
                                                <Link
                                                    href={item.href}
                                                    className='hover:underline underline-offset-4'
                                                >
                                                    {item.title}
                                                </Link>
                                            ) : (
                                                <span>{item.title}</span>
                                            )}
                                        </span>
                                        <a
                                            href={getIssueUrl(item.issueNumber)}
                                            target='_blank'
                                            rel='noopener noreferrer'
                                            className='shrink-0 font-mono text-xs text-muted-foreground hover:text-foreground'
                                        >
                                            #{item.issueNumber}
                                        </a>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>

                {/* Right column: honest upcoming roadmap ledger */}
                <div className='lg:col-span-7'>
                    <div className='overflow-hidden rounded-xl border border-border bg-card'>
                        <div className='flex items-center justify-between border-b border-border px-4 py-3 sm:px-5'>
                            <h3 className='text-sm font-semibold text-foreground'>
                                Up next on the roadmap
                            </h3>
                            <a
                                href={getIssueUrl(168)}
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
                                        <p className='text-sm font-semibold text-foreground'>
                                            {item.title}
                                        </p>
                                        <p className='max-w-[58ch] text-sm text-muted-foreground'>
                                            {item.summary}
                                        </p>
                                    </div>

                                    <div className='flex shrink-0 items-center gap-2 pt-0.5'>
                                        <span
                                            className={
                                                item.status === 'in_progress'
                                                    ? 'rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-xs font-medium text-sky-700 dark:text-sky-400'
                                                    : 'rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-xs font-medium text-muted-foreground'
                                            }
                                        >
                                            {item.status === 'in_progress'
                                                ? 'In progress'
                                                : 'Planned'}
                                        </span>
                                        <a
                                            href={getIssueUrl(item.issueNumber)}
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
                    </div>
                </div>
            </div>
        </section>
    );
}

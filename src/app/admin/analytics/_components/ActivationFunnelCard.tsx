'use client';

import type { ActivationFunnelStep } from '@/src/shared-types/adminAnalytics';

interface ActivationFunnelCardProps {
    steps: ActivationFunnelStep[];
}

function formatPct(rate: number | null): string {
    if (rate === null) return '—';
    return `${rate.toFixed(rate % 1 === 0 ? 0 : 1)}%`;
}

export function ActivationFunnelCard({ steps }: ActivationFunnelCardProps) {
    return (
        <section className='flex flex-col rounded-xl border border-border bg-card'>
            <div className='border-b border-border px-5 py-4'>
                <h2 className='text-base font-semibold text-foreground'>
                    Activation &amp; feature adoption
                </h2>
                <p className='text-xs text-muted-foreground'>
                    Share of accounts reaching each collector milestone from live database state
                </p>
            </div>

            <div className='space-y-3.5 p-5'>
                {steps.map((step) => {
                    const width = Math.min(100, Math.max(0, step.rate ?? 0));
                    const isOutcome = step.key === 'returned_after_signup';
                    const isBase = step.key === 'signed_up';

                    return (
                        <div key={step.key} className='space-y-1.5'>
                            <div className='flex items-baseline justify-between gap-2 text-xs'>
                                <div className='min-w-0'>
                                    <span className='font-medium text-foreground'>
                                        {step.label}
                                    </span>
                                    <span className='ml-2 hidden text-muted-foreground sm:inline'>
                                        {step.hint}
                                    </span>
                                </div>
                                <div className='shrink-0 tabular-nums'>
                                    <span className='font-semibold text-foreground'>
                                        {formatPct(step.rate)}
                                    </span>
                                    <span className='ml-1.5 text-muted-foreground'>
                                        ({step.count}/{step.denominator})
                                    </span>
                                </div>
                            </div>
                            <div className='h-2 w-full overflow-hidden rounded-full bg-muted/50'>
                                <div
                                    className={`h-full rounded-full transition-all duration-300 ${
                                        isOutcome
                                            ? 'bg-emerald-500'
                                            : isBase
                                              ? 'bg-foreground/70'
                                              : 'bg-blue-500 dark:bg-blue-400'
                                    }`}
                                    style={{ width: `${width}%` }}
                                />
                            </div>
                        </div>
                    );
                })}
            </div>
        </section>
    );
}

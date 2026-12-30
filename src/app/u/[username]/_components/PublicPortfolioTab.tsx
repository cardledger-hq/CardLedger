'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { Award, CircleDollarSign, EyeOff, Info, Layers, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import type { PublicPortfolioData } from '@/src/services/profileService';
import { PortfolioChart } from '@/src/components/portfolio/PortfolioChart';
import { DataTable } from '@/src/app/(workspace)/_components/DataTable';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { CardCondition } from '@/prisma/generated/enums';
import { formatGradeBadge } from '@/src/shared-types/grading';
import { VARIANT_SHORT_LABELS } from '@/src/shared-types/wishlist';
import {
    createPublicPortfolioColumns,
    PublicPortfolioRow
} from './PublicPortfolioColumns';

export function PublicPortfolioTab({
    portfolio,
    isOwner
}: {
    portfolio: PublicPortfolioData;
    isOwner: boolean;
}) {
    const formatPrice = useFormatPrice();

    const columns = useMemo(
        () => createPublicPortfolioColumns({ showCostBasis: portfolio.showCostBasis }),
        [portfolio.showCostBasis]
    );

    const rows: PublicPortfolioRow[] = useMemo(
        () =>
            portfolio.holdings.map((h) => {
                const date = new Date(h.acquiredAt);
                const conditionLabel =
                    h.condition === CardCondition.graded && h.gradingCompany && h.grade
                        ? formatGradeBadge(h.gradingCompany, h.grade)
                        : 'Raw (NM)';

                return {
                    id: h.id,
                    cardId: h.cardId,
                    name: h.cardName,
                    cardNumber: h.cardNumber,
                    setName: h.setName,
                    imageKey: h.imageKey,
                    variant: VARIANT_SHORT_LABELS[h.variant],
                    rawVariant: h.variant,
                    condition: h.condition,
                    gradingCompany: h.gradingCompany,
                    grade: h.grade,
                    conditionLabel,
                    tradeStatus: h.tradeStatus,
                    askingPrice: h.askingPrice,
                    acquiredAt: date.toLocaleDateString(),
                    acquiredAtMs: date.getTime(),
                    marketValue: h.marketValue,
                    ...(portfolio.showCostBasis
                        ? {
                              purchasePrice: h.purchasePrice,
                              gain: h.gain,
                              gainPercent: h.gainPercent
                          }
                        : {})
                };
            }),
        [portfolio.holdings, portfolio.showCostBasis]
    );

    const totalProfit = portfolio.totalProfit ?? 0;
    const profitPercent = portfolio.profitPercent ?? 0;
    const TrendIcon = profitPercent >= 0 ? TrendingUp : TrendingDown;

    return (
        <div className='space-y-6'>
            {isOwner && !portfolio.showCostBasis && (
                <div className='flex items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground'>
                    <EyeOff className='h-3.5 w-3.5 shrink-0' />
                    <span>
                        Card spending &amp; cost basis are hidden from visitors. You can toggle
                        this in{' '}
                        <Link href='/settings' className='font-medium text-primary hover:underline'>
                            Settings
                        </Link>
                        .
                    </span>
                </div>
            )}

            <div className='space-y-2'>
                <section
                    aria-label='Public portfolio summary'
                    className='grid grid-cols-1 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-sm sm:grid-cols-3 sm:divide-x sm:divide-y-0'
                >
                    <div className='flex flex-col justify-center gap-1 p-4 sm:p-5'>
                        <div className='flex items-center gap-1.5 text-xs font-medium text-muted-foreground'>
                            <Wallet className='h-3.5 w-3.5' />
                            <span>Market Value</span>
                        </div>
                        <div className='text-2xl font-bold tabular-nums text-foreground'>
                            {formatPrice(portfolio.totalMarketValue)}
                        </div>
                    </div>

                    {portfolio.showCostBasis ? (
                        <>
                            <div className='flex flex-col justify-center gap-1 p-4 sm:p-5'>
                                <div
                                    className={`flex items-center gap-1.5 text-xs font-medium ${
                                        totalProfit >= 0 ? 'text-trend-up' : 'text-trend-down'
                                    }`}
                                >
                                    <CircleDollarSign className='h-3.5 w-3.5' />
                                    <span className='text-muted-foreground'>Total Profit</span>
                                </div>
                                <div
                                    className={`text-2xl font-bold tabular-nums ${
                                        totalProfit >= 0 ? 'text-trend-up' : 'text-trend-down'
                                    }`}
                                >
                                    {totalProfit >= 0 ? '▲ ' : '▼ '}
                                    {formatPrice(Math.abs(totalProfit))}
                                </div>
                            </div>
                            <div className='flex flex-col justify-center gap-1 p-4 sm:p-5'>
                                <div
                                    className={`flex items-center gap-1.5 text-xs font-medium ${
                                        profitPercent >= 0 ? 'text-trend-up' : 'text-trend-down'
                                    }`}
                                >
                                    <TrendIcon className='h-3.5 w-3.5' />
                                    <span className='text-muted-foreground'>All-Time Return</span>
                                </div>
                                <div
                                    className={`text-2xl font-bold tabular-nums ${
                                        profitPercent >= 0 ? 'text-trend-up' : 'text-trend-down'
                                    }`}
                                >
                                    {profitPercent >= 0 ? '▲ ' : '▼ '}
                                    {Math.abs(profitPercent).toFixed(2)}%
                                </div>
                            </div>
                        </>
                    ) : (
                        <>
                            <div className='flex flex-col justify-center gap-1 p-4 sm:p-5'>
                                <div className='flex items-center gap-1.5 text-xs font-medium text-muted-foreground'>
                                    <Layers className='h-3.5 w-3.5' />
                                    <span>Tracked Cards</span>
                                </div>
                                <div className='text-2xl font-bold tabular-nums text-foreground'>
                                    {portfolio.totalCards}
                                </div>
                            </div>
                            <div className='flex flex-col justify-center gap-1 p-4 sm:p-5'>
                                <div className='flex items-center gap-1.5 text-xs font-medium text-muted-foreground'>
                                    <Award className='h-3.5 w-3.5' />
                                    <span>Graded Slabs</span>
                                </div>
                                <div className='text-2xl font-bold tabular-nums text-foreground'>
                                    {portfolio.gradedCount}
                                </div>
                            </div>
                        </>
                    )}
                </section>

                {portfolio.unpricedGradedCount > 0 && (
                    <p className='flex items-center gap-1.5 text-xs text-muted-foreground'>
                        <Info className='h-3.5 w-3.5 shrink-0' />
                        <span>
                            Excludes {portfolio.unpricedGradedCount} unpriced{' '}
                            {portfolio.unpricedGradedCount === 1 ? 'slab' : 'slabs'} from market
                            value totals &amp; chart.
                        </span>
                    </p>
                )}
            </div>

            <div className='rounded-xl border border-border bg-card p-4 shadow-sm'>
                <h3 className='mb-4 text-lg font-semibold text-foreground'>
                    {portfolio.showCostBasis ? 'Performance History' : 'Market Value History'}
                </h3>
                {portfolio.history.length > 0 ? (
                    <PortfolioChart
                        initialData={portfolio.history}
                        showCostBasis={portfolio.showCostBasis}
                    />
                ) : (
                    <div className='flex h-56 items-center justify-center text-sm text-muted-foreground'>
                        Not enough data history to display chart.
                    </div>
                )}
            </div>

            <div className='space-y-3'>
                <div className='flex flex-wrap items-baseline justify-between gap-2'>
                    <h3 className='text-lg font-semibold text-foreground'>Holdings</h3>
                    <p className='text-xs text-muted-foreground'>
                        TCGplayer links are{' '}
                        <Link
                            href='/terms#affiliate-disclosure'
                            className='underline underline-offset-2 hover:text-foreground'
                        >
                            affiliate links
                        </Link>
                        .
                    </p>
                </div>
                <DataTable columns={columns} data={rows} />
            </div>
        </div>
    );
}

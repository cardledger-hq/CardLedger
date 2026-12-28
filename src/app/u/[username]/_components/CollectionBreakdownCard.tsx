'use client';

import { ArrowRight, Award, Layers, LayoutGrid, Lock, TrendingDown, TrendingUp } from 'lucide-react';
import type { PublicPortfolioData } from '@/src/services/profileService';
import { useFormatPrice } from '@/src/lib/store/currencyStore';

export interface CollectionBreakdownCardProps {
    portfolio: PublicPortfolioData;
    isPrivate?: boolean;
    onViewCollection: () => void;
    onViewPortfolio: () => void;
}

/**
 * Compact right-sidebar Collection Breakdown card replacing the squeezed
 * sparkline chart. Keeps detailed charts & holdings inside the Portfolio tab.
 */
export function CollectionBreakdownCard({
    portfolio,
    isPrivate = false,
    onViewCollection,
    onViewPortfolio
}: CollectionBreakdownCardProps) {
    const formatPrice = useFormatPrice();

    const showProfit = portfolio.showCostBasis && typeof portfolio.totalProfit === 'number';
    const totalProfit = portfolio.totalProfit ?? 0;
    const profitPercent = portfolio.profitPercent ?? 0;

    return (
        <section
            aria-label='Collection breakdown'
            className='flex flex-col gap-3.5 rounded-xl border border-border bg-card p-4 shadow-sm'
        >
            <div className='flex items-center justify-between gap-2'>
                <div className='flex items-center gap-1.5'>
                    {isPrivate && (
                        <Lock className='h-3.5 w-3.5 text-muted-foreground' aria-hidden='true' />
                    )}
                    <h2 className='text-sm font-semibold text-foreground'>Collection</h2>
                </div>
                <button
                    type='button'
                    onClick={onViewCollection}
                    className='inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline'
                >
                    Browse
                    <ArrowRight className='h-3 w-3' aria-hidden='true' />
                </button>
            </div>

            <div className='grid grid-cols-2 gap-2.5'>
                <div className='rounded-lg border border-border/70 bg-muted/25 p-2.5'>
                    <div className='flex items-center gap-1 text-[11px] text-muted-foreground'>
                        <Layers className='h-3 w-3' aria-hidden='true' />
                        <span>Total Cards</span>
                    </div>
                    <p className='mt-0.5 text-lg font-bold tabular-nums text-foreground'>
                        {portfolio.totalCards.toLocaleString()}
                    </p>
                </div>

                <div className='rounded-lg border border-border/70 bg-muted/25 p-2.5'>
                    <div className='flex items-center gap-1 text-[11px] text-muted-foreground'>
                        <LayoutGrid className='h-3 w-3' aria-hidden='true' />
                        <span>Unique Sets</span>
                    </div>
                    <p className='mt-0.5 text-lg font-bold tabular-nums text-foreground'>
                        {portfolio.uniqueSetCount.toLocaleString()}
                    </p>
                </div>

                <div className='rounded-lg border border-border/70 bg-muted/25 p-2.5'>
                    <p className='text-[11px] text-muted-foreground'>Raw NM</p>
                    <p className='mt-0.5 text-lg font-bold tabular-nums text-foreground'>
                        {portfolio.rawCount.toLocaleString()}
                    </p>
                </div>

                <div className='rounded-lg border border-border/70 bg-muted/25 p-2.5'>
                    <div className='flex items-center gap-1 text-[11px] text-muted-foreground'>
                        <Award className='h-3 w-3' aria-hidden='true' />
                        <span>Graded Slabs</span>
                    </div>
                    <p className='mt-0.5 text-lg font-bold tabular-nums text-foreground'>
                        {portfolio.gradedCount.toLocaleString()}
                    </p>
                </div>
            </div>

            <div className='flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3'>
                <div className='min-w-0'>
                    <p className='text-[11px] text-muted-foreground'>Market Value</p>
                    <p className='text-base font-bold tabular-nums text-foreground'>
                        {formatPrice(portfolio.totalMarketValue)}
                    </p>
                    {showProfit && (
                        <p
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums ${
                                totalProfit >= 0 ? 'text-trend-up' : 'text-trend-down'
                            }`}
                        >
                            {totalProfit >= 0 ? (
                                <TrendingUp className='h-3 w-3' aria-hidden='true' />
                            ) : (
                                <TrendingDown className='h-3 w-3' aria-hidden='true' />
                            )}
                            <span>
                                {totalProfit >= 0 ? '+' : '−'}
                                {formatPrice(Math.abs(totalProfit))} (
                                {Math.abs(profitPercent).toFixed(1)}%)
                            </span>
                        </p>
                    )}
                </div>

                <button
                    type='button'
                    onClick={onViewPortfolio}
                    className='inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline'
                >
                    View Portfolio
                    <ArrowRight className='h-3 w-3' aria-hidden='true' />
                </button>
            </div>
        </section>
    );
}

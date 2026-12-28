'use client';

import { useMemo } from 'react';
import { ArrowRight, Lock, TrendingDown, TrendingUp } from 'lucide-react';
import type { PublicPortfolioData } from '@/src/services/profileService';
import { useFormatPrice } from '@/src/lib/store/currencyStore';

export interface PortfolioSparklineCardProps {
    portfolio: PublicPortfolioData;
    isPrivate?: boolean;
    onViewFull: () => void;
}

const SVG_WIDTH = 240;
const SVG_HEIGHT = 60;
const SVG_PAD_Y = 6;

/**
 * Compact right-sidebar snapshot for the Letterboxd-style profile overview.
 * Renders a lightweight SVG sparkline colored by range delta (never leaking
 * cost basis P/L colors when `portfolio.showCostBasis` is false).
 */
export function PortfolioSparklineCard({
    portfolio,
    isPrivate = false,
    onViewFull
}: PortfolioSparklineCardProps) {
    const formatPrice = useFormatPrice();

    const sparkline = useMemo(() => {
        const points = portfolio.history;
        if (points.length < 2) return null;

        const values = points.map((p) => p.price);
        const minVal = Math.min(...values);
        const maxVal = Math.max(...values);
        const span = maxVal - minVal || 1;
        const innerHeight = SVG_HEIGHT - SVG_PAD_Y * 2;

        const coords = values.map((v, i) => {
            const x = (i / (values.length - 1)) * SVG_WIDTH;
            const y = SVG_PAD_Y + innerHeight - ((v - minVal) / span) * innerHeight;
            return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
        });

        const linePath = coords
            .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
            .join(' ');
        const areaPath = `${linePath} L ${SVG_WIDTH} ${SVG_HEIGHT} L 0 ${SVG_HEIGHT} Z`;
        const isUp = values[values.length - 1] >= values[0];

        return { linePath, areaPath, isUp };
    }, [portfolio.history]);

    const showProfit = portfolio.showCostBasis && typeof portfolio.totalProfit === 'number';
    const totalProfit = portfolio.totalProfit ?? 0;
    const profitPercent = portfolio.profitPercent ?? 0;

    return (
        <section
            aria-label='Portfolio snapshot'
            className='flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-sm'
        >
            <div className='flex items-center justify-between gap-2'>
                <div className='flex items-center gap-1.5'>
                    {isPrivate && (
                        <Lock className='h-3.5 w-3.5 text-muted-foreground' aria-hidden='true' />
                    )}
                    <h2 className='text-sm font-semibold text-foreground'>Portfolio</h2>
                </div>
                <button
                    type='button'
                    onClick={onViewFull}
                    className='inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline'
                >
                    View full portfolio
                    <ArrowRight className='h-3 w-3' aria-hidden='true' />
                </button>
            </div>

            <div className='space-y-0.5'>
                <p className='text-2xl font-bold tabular-nums tracking-tight text-foreground'>
                    {formatPrice(portfolio.totalMarketValue)}
                </p>
                <p className='text-[11px] text-muted-foreground'>
                    Market value · {portfolio.totalCards}{' '}
                    {portfolio.totalCards === 1 ? 'card' : 'cards'}
                    {portfolio.gradedCount > 0 &&
                        ` · ${portfolio.gradedCount} ${
                            portfolio.gradedCount === 1 ? 'slab' : 'slabs'
                        }`}
                </p>
                {showProfit && (
                    <p
                        className={`inline-flex items-center gap-1 pt-0.5 text-xs font-semibold tabular-nums ${
                            totalProfit >= 0 ? 'text-trend-up' : 'text-trend-down'
                        }`}
                    >
                        {totalProfit >= 0 ? (
                            <TrendingUp className='h-3.5 w-3.5' aria-hidden='true' />
                        ) : (
                            <TrendingDown className='h-3.5 w-3.5' aria-hidden='true' />
                        )}
                        <span>
                            {totalProfit >= 0 ? '+' : '−'}
                            {formatPrice(Math.abs(totalProfit))} ({Math.abs(profitPercent).toFixed(1)}
                            %)
                        </span>
                    </p>
                )}
            </div>

            {sparkline ? (
                <div className='overflow-hidden rounded-md bg-muted/30 px-1 py-1'>
                    <svg
                        viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
                        preserveAspectRatio='none'
                        aria-hidden='true'
                        className='h-14 w-full'
                    >
                        <path
                            d={sparkline.areaPath}
                            className={
                                sparkline.isUp
                                    ? 'fill-emerald-500/15 dark:fill-emerald-400/15'
                                    : 'fill-red-500/15 dark:fill-red-400/15'
                            }
                        />
                        <path
                            d={sparkline.linePath}
                            fill='none'
                            strokeWidth='2'
                            strokeLinejoin='round'
                            strokeLinecap='round'
                            className={
                                sparkline.isUp
                                    ? 'stroke-emerald-600 dark:stroke-emerald-400'
                                    : 'stroke-red-600 dark:stroke-red-400'
                            }
                        />
                    </svg>
                </div>
            ) : (
                <p className='rounded-md bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground'>
                    Not enough price history yet.
                </p>
            )}
        </section>
    );
}

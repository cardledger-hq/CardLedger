'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
    ArrowRight,
    Award,
    Layers,
    LayoutGrid,
    Lock,
    TrendingDown,
    TrendingUp
} from 'lucide-react';
import { format } from 'date-fns';
import type { PublicPortfolioData } from '@/src/services/profileService';
import type { PublicPortfolioChartPoint } from '@/src/services/portfolioService';
import { PortfolioSparkline } from '@/src/components/portfolio/PortfolioSparkline';
import { useFormatPrice } from '@/src/lib/store/currencyStore';

export interface CollectionBreakdownCardProps {
    portfolio: PublicPortfolioData;
    isPrivate?: boolean;
    collectionHref: string;
    portfolioHref: string;
}

const PREVIEW_WINDOW_MONTHS = 6;

function parseHistoryDate(dateStr: string): Date {
    return /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
        ? new Date(`${dateStr}T12:00:00Z`)
        : new Date(dateStr);
}

function formatHoverDate(dateStr: string): string {
    const parsed = parseHistoryDate(dateStr);
    if (Number.isNaN(parsed.getTime())) return dateStr;
    return format(parsed, 'MMM d, yyyy');
}

function sliceRecentMonths(
    history: readonly PublicPortfolioChartPoint[],
    months: number
): { points: PublicPortfolioChartPoint[]; rangeLabel: '6M' | 'ALL' | null } {
    if (history.length < 2) {
        return { points: [...history], rangeLabel: null };
    }

    const latestDate = parseHistoryDate(history[history.length - 1].date);
    if (Number.isNaN(latestDate.getTime())) {
        return { points: [...history], rangeLabel: 'ALL' };
    }

    const cutoff = new Date(latestDate.getTime());
    cutoff.setUTCMonth(cutoff.getUTCMonth() - months);

    const filtered = history.filter((point) => {
        const parsed = parseHistoryDate(point.date);
        return !Number.isNaN(parsed.getTime()) && parsed >= cutoff;
    });

    if (filtered.length >= 2 && filtered.length < history.length) {
        return { points: filtered, rangeLabel: '6M' };
    }

    return { points: [...history], rangeLabel: 'ALL' };
}

/**
 * Compact right-sidebar Portfolio Sparkline + Collection Breakdown card.
 * Windows history deterministically to the trailing 6 months (or ALL if shorter).
 * Keeps interactive full Chart.js charts & holdings inside `/portfolio`.
 */
export function CollectionBreakdownCard({
    portfolio,
    isPrivate = false,
    collectionHref,
    portfolioHref
}: CollectionBreakdownCardProps) {
    const formatPrice = useFormatPrice();
    const [hoveredPoint, setHoveredPoint] = useState<PublicPortfolioChartPoint | null>(null);

    const { points: previewHistory, rangeLabel } = useMemo(
        () => sliceRecentMonths(portfolio.history, PREVIEW_WINDOW_MONTHS),
        [portfolio.history]
    );

    const showProfit = portfolio.showCostBasis && typeof portfolio.totalProfit === 'number';
    const totalProfit = portfolio.totalProfit ?? 0;
    const profitPercent = portfolio.profitPercent ?? 0;

    // In market-value-only mode, derive delta strictly from the displayed
    // previewHistory market-value range so cost basis can never be inferred.
    const firstPrice = previewHistory[0]?.price ?? null;
    const lastPrice = previewHistory[previewHistory.length - 1]?.price ?? null;
    const showRangeDelta =
        !showProfit &&
        previewHistory.length >= 2 &&
        firstPrice !== null &&
        lastPrice !== null &&
        firstPrice > 0;
    const rangeDelta = showRangeDelta ? lastPrice - firstPrice : 0;
    const rangeDeltaPct = showRangeDelta ? (rangeDelta / firstPrice) * 100 : 0;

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
                    <h2 className='text-sm font-semibold text-foreground'>Portfolio</h2>
                </div>
                <Link
                    href={portfolioHref}
                    className='inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline'
                >
                    View Portfolio
                    <ArrowRight className='h-3 w-3' aria-hidden='true' />
                </Link>
            </div>

            <div className='space-y-2'>
                <div className='min-w-0'>
                    <p className='text-[11px] text-muted-foreground'>
                        {hoveredPoint
                            ? formatHoverDate(hoveredPoint.date)
                            : rangeLabel
                              ? `Market Value · ${rangeLabel}`
                              : 'Market Value'}
                    </p>
                    <div className='flex flex-wrap items-baseline gap-x-2 gap-y-0.5'>
                        <p className='text-xl font-bold tabular-nums text-foreground'>
                            {formatPrice(hoveredPoint ? hoveredPoint.price : portfolio.totalMarketValue)}
                        </p>
                        {!hoveredPoint && showProfit && (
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
                        {!hoveredPoint && showRangeDelta && (
                            <span
                                className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                                    rangeDelta >= 0 ? 'badge-trend-up' : 'badge-trend-down'
                                }`}
                            >
                                {rangeDelta >= 0 ? '+' : '−'}
                                {Math.abs(rangeDeltaPct).toFixed(1)}%
                            </span>
                        )}
                    </div>
                </div>

                <PortfolioSparkline
                    history={previewHistory}
                    showCostBasis={portfolio.showCostBasis}
                    height={84}
                    onHoverPoint={setHoveredPoint}
                />
            </div>

            <div className='grid grid-cols-2 gap-2 border-t border-border/70 pt-3'>
                <div className='rounded-lg border border-border/70 bg-muted/25 p-2'>
                    <div className='flex items-center gap-1 text-[10px] text-muted-foreground'>
                        <Layers className='h-3 w-3' aria-hidden='true' />
                        <span>Total Cards</span>
                    </div>
                    <p className='mt-0.5 text-base font-bold tabular-nums text-foreground'>
                        {portfolio.totalCards.toLocaleString()}
                    </p>
                </div>

                <div className='rounded-lg border border-border/70 bg-muted/25 p-2'>
                    <div className='flex items-center gap-1 text-[10px] text-muted-foreground'>
                        <LayoutGrid className='h-3 w-3' aria-hidden='true' />
                        <span>Unique Sets</span>
                    </div>
                    <p className='mt-0.5 text-base font-bold tabular-nums text-foreground'>
                        {portfolio.uniqueSetCount.toLocaleString()}
                    </p>
                </div>

                <div className='rounded-lg border border-border/70 bg-muted/25 p-2'>
                    <p className='text-[10px] text-muted-foreground'>Raw NM</p>
                    <p className='mt-0.5 text-base font-bold tabular-nums text-foreground'>
                        {portfolio.rawCount.toLocaleString()}
                    </p>
                </div>

                <div className='rounded-lg border border-border/70 bg-muted/25 p-2'>
                    <div className='flex items-center gap-1 text-[10px] text-muted-foreground'>
                        <Award className='h-3 w-3' aria-hidden='true' />
                        <span>Graded Slabs</span>
                    </div>
                    <p className='mt-0.5 text-base font-bold tabular-nums text-foreground'>
                        {portfolio.gradedCount.toLocaleString()}
                    </p>
                </div>
            </div>

            <div className='flex items-center justify-between gap-2 border-t border-border/70 pt-2.5'>
                <span className='text-xs font-semibold text-foreground'>Collection</span>
                <Link
                    href={collectionHref}
                    className='inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline'
                >
                    Browse
                    <ArrowRight className='h-3 w-3' aria-hidden='true' />
                </Link>
            </div>
        </section>
    );
}

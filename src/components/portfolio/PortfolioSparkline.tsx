'use client';

import { useId, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import type { PublicPortfolioChartPoint } from '@/src/services/portfolioService';
import { useFormatPrice } from '@/src/lib/store/currencyStore';

export interface PortfolioSparklineProps {
    history: readonly PublicPortfolioChartPoint[];
    showCostBasis?: boolean;
    height?: number;
    interactive?: boolean;
    onHoverPoint?: (point: PublicPortfolioChartPoint | null) => void;
    className?: string;
}

const MAX_SAMPLES = 90;
const VIEWBOX_WIDTH = 300;
const VIEWBOX_HEIGHT = 100;
const PAD_TOP = 8;
const PAD_BOTTOM = 6;

function parseSafeChartDate(dateStr: string): Date {
    // Parse YYYY-MM-DD at midday UTC so US timezones never shift the day backward.
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        return new Date(`${dateStr}T12:00:00Z`);
    }
    return new Date(dateStr);
}

function formatAxisDate(dateStr: string, longRange: boolean): string {
    const parsed = parseSafeChartDate(dateStr);
    if (Number.isNaN(parsed.getTime())) return dateStr;
    return format(parsed, longRange ? 'MMM yyyy' : 'MMM d');
}

function downsamplePoints(
    points: readonly PublicPortfolioChartPoint[],
    maxCount: number
): PublicPortfolioChartPoint[] {
    if (points.length <= maxCount) return [...points];

    const keptIndices = new Set<number>([0, points.length - 1]);
    let minIdx = 0;
    let maxIdx = 0;
    for (let i = 1; i < points.length; i += 1) {
        if (points[i].price < points[minIdx].price) minIdx = i;
        if (points[i].price > points[maxIdx].price) maxIdx = i;
    }
    keptIndices.add(minIdx);
    keptIndices.add(maxIdx);

    const step = (points.length - 1) / (maxCount - 1);
    for (let i = 1; i < maxCount - 1; i += 1) {
        keptIndices.add(Math.round(i * step));
    }

    return Array.from(keptIndices)
        .sort((a, b) => a - b)
        .map((idx) => points[idx]);
}

function buildPolylinePath(coords: readonly { x: number; y: number }[]): string {
    if (coords.length === 0) return '';
    return coords
        .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`)
        .join(' ');
}

/**
 * Lightweight, zero-Chart.js, SSR-safe inline SVG sparkline for cached
 * portfolio history. Respects cost-basis privacy identically to PortfolioChart.
 */
export function PortfolioSparkline({
    history,
    showCostBasis = false,
    height = 88,
    interactive = true,
    onHoverPoint,
    className
}: PortfolioSparklineProps) {
    const gradientId = useId().replace(/:/g, '');
    const formatPrice = useFormatPrice();
    const containerRef = useRef<HTMLDivElement>(null);
    const [hoverIndex, setHoverIndex] = useState<number | null>(null);

    const sampled = useMemo(() => downsamplePoints(history, MAX_SAMPLES), [history]);

    const geometry = useMemo(() => {
        if (sampled.length === 0) return null;

        const hasCostBasis =
            showCostBasis && sampled.some((point) => typeof point.costBasis === 'number');

        const first = sampled[0];
        const last = sampled[sampled.length - 1];
        const isPositive = hasCostBasis
            ? last.price >= (last.costBasis ?? 0)
            : last.price >= first.price;

        const values: number[] = [];
        for (const p of sampled) {
            values.push(p.price);
            if (hasCostBasis && typeof p.costBasis === 'number') {
                values.push(p.costBasis);
            }
        }

        const rawMin = Math.min(...values);
        const rawMax = Math.max(...values);
        const span = rawMax - rawMin;
        const innerHeight = VIEWBOX_HEIGHT - PAD_TOP - PAD_BOTTOM;

        const yForValue = (val: number) => {
            if (span === 0) return PAD_TOP + innerHeight / 2;
            return PAD_TOP + (1 - (val - rawMin) / span) * innerHeight;
        };

        const coords =
            sampled.length === 1
                ? [
                      { x: 0, y: yForValue(first.price) },
                      { x: VIEWBOX_WIDTH, y: yForValue(first.price) }
                  ]
                : sampled.map((p, idx) => ({
                      x: (idx / (sampled.length - 1)) * VIEWBOX_WIDTH,
                      y: yForValue(p.price)
                  }));

        const linePath = buildPolylinePath(coords);
        const areaPath = `${linePath} L ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT} L 0 ${VIEWBOX_HEIGHT} Z`;

        let costPath = '';
        if (hasCostBasis && sampled.length >= 2) {
            const costCoords = sampled
                .map((p, idx) =>
                    typeof p.costBasis === 'number'
                        ? {
                              x: (idx / (sampled.length - 1)) * VIEWBOX_WIDTH,
                              y: yForValue(p.costBasis)
                          }
                        : null
                )
                .filter((pt): pt is { x: number; y: number } => pt !== null);
            costPath = buildPolylinePath(costCoords);
        }

        const firstDate = parseSafeChartDate(first.date);
        const lastDate = parseSafeChartDate(last.date);
        const dayDiff = Math.abs(lastDate.getTime() - firstDate.getTime()) / (1000 * 60 * 60 * 24);
        const longRange = dayDiff > 180;

        return {
            hasCostBasis,
            isPositive,
            linePath,
            areaPath,
            costPath,
            coords,
            startLabel: formatAxisDate(first.date, longRange),
            endLabel: formatAxisDate(last.date, longRange),
            ariaLabel: `Portfolio market value from ${formatPrice(first.price)} on ${formatAxisDate(first.date, true)} to ${formatPrice(last.price)} on ${formatAxisDate(last.date, true)}, trending ${isPositive ? 'up' : 'down'}.`
        };
    }, [sampled, showCostBasis, formatPrice]);

    if (!geometry) {
        return (
            <div
                style={{ height }}
                className={`flex items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 px-3 text-center text-[11px] text-muted-foreground ${className ?? ''}`}
            >
                Not enough price history yet
            </div>
        );
    }

    const colorClass = geometry.isPositive
        ? 'text-emerald-600 dark:text-emerald-400'
        : 'text-red-600 dark:text-red-400';

    const updateHoverFromClientX = (clientX: number) => {
        if (!interactive || sampled.length < 2 || !containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        if (rect.width <= 0) return;
        const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
        const nextIdx = Math.round(ratio * (sampled.length - 1));
        setHoverIndex(nextIdx);
        onHoverPoint?.(sampled[nextIdx] ?? null);
    };

    const handleLeave = () => {
        setHoverIndex(null);
        onHoverPoint?.(null);
    };

    const activeCoord =
        hoverIndex !== null && sampled.length >= 2 ? geometry.coords[hoverIndex] : null;
    const activeXPct = activeCoord ? (activeCoord.x / VIEWBOX_WIDTH) * 100 : 0;
    const activeYPct = activeCoord ? (activeCoord.y / VIEWBOX_HEIGHT) * 100 : 0;

    return (
        <div className={className}>
            <div
                ref={containerRef}
                role='img'
                aria-label={geometry.ariaLabel}
                style={{ height }}
                onMouseMove={
                    interactive && sampled.length >= 2
                        ? (e) => updateHoverFromClientX(e.clientX)
                        : undefined
                }
                onTouchMove={
                    interactive && sampled.length >= 2
                        ? (e) => {
                              const touch = e.touches[0];
                              if (touch) updateHoverFromClientX(touch.clientX);
                          }
                        : undefined
                }
                onMouseLeave={interactive ? handleLeave : undefined}
                onTouchEnd={interactive ? handleLeave : undefined}
                className={`relative w-full select-none ${colorClass} ${
                    interactive && sampled.length >= 2 ? 'cursor-crosshair' : ''
                }`}
            >
                <svg
                    viewBox={`0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
                    preserveAspectRatio='none'
                    aria-hidden='true'
                    className='h-full w-full overflow-visible'
                >
                    <defs>
                        <linearGradient id={gradientId} x1='0' x2='0' y1='0' y2='1'>
                            <stop offset='0%' stopColor='currentColor' stopOpacity='0.24' />
                            <stop offset='100%' stopColor='currentColor' stopOpacity='0.01' />
                        </linearGradient>
                    </defs>

                    <path d={geometry.areaPath} fill={`url(#${gradientId})`} />

                    {geometry.costPath && (
                        <path
                            d={geometry.costPath}
                            fill='none'
                            stroke='currentColor'
                            strokeWidth='1.5'
                            strokeDasharray='4 3'
                            vectorEffect='non-scaling-stroke'
                            className='text-muted-foreground/60'
                        />
                    )}

                    <path
                        d={geometry.linePath}
                        fill='none'
                        stroke='currentColor'
                        strokeWidth='2'
                        strokeLinecap='round'
                        strokeLinejoin='round'
                        vectorEffect='non-scaling-stroke'
                    />
                </svg>

                {sampled.length === 1 && (
                    <span
                        aria-hidden='true'
                        className='pointer-events-none absolute right-1 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-current ring-2 ring-card'
                    />
                )}

                {activeCoord && (
                    <>
                        <span
                            aria-hidden='true'
                            style={{ left: `${activeXPct}%` }}
                            className='pointer-events-none absolute inset-y-0 w-px -translate-x-1/2 bg-border'
                        />
                        <span
                            aria-hidden='true'
                            style={{ left: `${activeXPct}%`, top: `${activeYPct}%` }}
                            className='pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current ring-2 ring-card'
                        />
                    </>
                )}
            </div>

            <div className='mt-1 flex items-center justify-between text-[10px] tabular-nums text-muted-foreground'>
                <span>{geometry.startLabel}</span>
                {sampled.length >= 2 && <span>{geometry.endLabel}</span>}
            </div>
        </div>
    );
}

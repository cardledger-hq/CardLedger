'use client';
import {
    Chart,
    type ChartOptions,
    LineController,
    LineElement,
    PointElement,
    LinearScale,
    TimeScale,
    Filler,
    Tooltip,
    Legend
} from 'chart.js';
import { useEffect, useRef, useState, useMemo, useSyncExternalStore } from 'react';
import { PriceHistoryDataPoint } from '@/src/shared-types/price-api';
import 'chartjs-adapter-date-fns';
import { Button } from '../ui/button';
import { useTheme } from 'next-themes';
import { useCardHistory } from '@/hooks/useCardHistory';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { useCardStore } from '@/src/lib/store/cardStore';
import { useHistoryStore } from '@/src/lib/store/historyStore';
import {
    TIME_RANGES,
    TimeRange,
    getPreLoadStartDate,
    getRangeCutoffs,
    isRangeDisabled,
    parseHistoryDate,
    resolveDefaultRange
} from '@/src/utils/priceHistoryRange';

const noopSubscribe = () => () => {};

Chart.register(
    LineController,
    LineElement,
    PointElement,
    LinearScale,
    TimeScale,
    Filler,
    Tooltip,
    Legend
);

/**
 * Card price history chart.
 *
 * Default range & disabled-button strategy:
 * 1. Per-card price histories live in IndexedDB behind a 10-card LRU cache, so
 *    clicking an uncached card starts in `loading = true` while IDB resolves.
 *    To avoid highlighting a hardcoded '3m' pill or flashing unavailable ranges
 *    as enabled before fading them out, we render the real range bar right away
 *    and derive both the default pill and disabled states from the card's set
 *    `releaseDate` (passed 1-hop from RSC/offline callers, with a granular
 *    `cardStore` selector fallback, floored by `historyStore.index.dates[0]`).
 * 2. Date-relative cutoffs are gated behind `isClient` (`useSyncExternalStore`)
 *    so SSR/ISR HTML cached across day/month boundaries renders neutral outline
 *    pills with bounded ranges disabled — zero hydration mismatches and no
 *    `new Date()` calls during Next.js prerendering.
 * 3. Active range is pure derived state (`userSelection ?? defaultRange`) rather
 *    than a post-paint `useEffect`, eliminating the 1-frame 'All' flash on load
 *    and resetting cleanly when `cardId` changes.
 */
export function PriceHistoryChart({
    cardId,
    releaseDate
}: {
    cardId: string;
    releaseDate?: string | null;
}) {
    const { data: initialData, loading } = useCardHistory(cardId);
    const chartRef = useRef<HTMLCanvasElement>(null);
    const chartInstanceRef = useRef<Chart | null>(null);
    const { resolvedTheme } = useTheme();
    const formatPrice = useFormatPrice();

    // Granular primitive selectors: fallback if a caller omits `releaseDate`,
    // plus the global history archive start date as a floor on short/dev archives.
    const storeReleaseDate = useCardStore((s) => {
        const card = s.cardMap.get(cardId);
        return card !== undefined ? s.sets[card.s]?.releaseDate : undefined;
    });
    const historyIndexFirstDate = useHistoryStore((s) => s.index?.dates[0]);
    const effectiveReleaseDate = releaseDate ?? storeReleaseDate;

    const isClient = useSyncExternalStore(
        noopSubscribe,
        () => true,
        () => false
    );

    const cutoffs = useMemo(
        () => (isClient ? getRangeCutoffs(new Date()) : null),
        [isClient]
    );

    const parsedReleaseDate = useMemo(
        () => parseHistoryDate(effectiveReleaseDate),
        [effectiveReleaseDate]
    );

    const parsedHistoryIndexFirstDate = useMemo(
        () => parseHistoryDate(historyIndexFirstDate),
        [historyIndexFirstDate]
    );

    const preLoadStartDate = useMemo(
        () => getPreLoadStartDate(parsedReleaseDate, parsedHistoryIndexFirstDate),
        [parsedReleaseDate, parsedHistoryIndexFirstDate]
    );

    const earliestDate = useMemo(
        () =>
            initialData && initialData.length > 0
                ? parseHistoryDate(initialData[0].timestamp)
                : null,
        [initialData]
    );

    // While loading, disable ranges beyond `preLoadStartDate` (or all bounded
    // ranges if releaseDate/client clock isn't available yet) so unavailable
    // ranges never appear clickable and then fade out on load.
    const rangeBoundaryDate = loading ? preLoadStartDate : earliestDate;

    const predictedDefaultRange = useMemo<TimeRange | null>(() => {
        if (!cutoffs) return null;
        return resolveDefaultRange({
            releaseDate: parsedReleaseDate,
            historyIndexFirstDate: parsedHistoryIndexFirstDate,
            earliestDataDate: earliestDate,
            hasLoadedHistory: !loading,
            cutoffs
        });
    }, [cutoffs, parsedReleaseDate, parsedHistoryIndexFirstDate, earliestDate, loading]);

    const [userSelection, setUserSelection] = useState<{
        cardId: string;
        range: TimeRange;
    } | null>(null);

    const activeRange: TimeRange | null =
        userSelection &&
        userSelection.cardId === cardId &&
        (!cutoffs || !isRangeDisabled(rangeBoundaryDate, userSelection.range, cutoffs))
            ? userSelection.range
            : predictedDefaultRange;

    const effectiveActiveRange: TimeRange = activeRange ?? 'All';

    const filteredData = useMemo(() => {
        if (!initialData) return [];

        let filtered = initialData;
        if (effectiveActiveRange !== 'All' && cutoffs) {
            const startDate = cutoffs[effectiveActiveRange];
            filtered = initialData.filter((d) => new Date(d.timestamp) >= startDate);
        }

        const dayMap = new Map<string, PriceHistoryDataPoint>();
        for (const d of filtered) {
            const dayKey = new Date(d.timestamp).toISOString().split('T')[0];
            dayMap.set(dayKey, d);
        }
        return Array.from(dayMap.values());
    }, [initialData, effectiveActiveRange, cutoffs]);

    useEffect(() => {
        if (!resolvedTheme) return;

        const timerId = setTimeout(() => {
            if (loading || !chartRef.current || !filteredData || filteredData.length === 0) {
                if (chartInstanceRef.current) {
                    chartInstanceRef.current.destroy();
                    chartInstanceRef.current = null;
                }
                return;
            }
            const hasData = filteredData.some((d) =>
                d.tcgNormal !== null ||
                d.tcgHolo !== null ||
                d.tcgReverse !== null ||
                d.tcgFirstEdition !== null
            );
            if (!hasData) {
                if (chartInstanceRef.current) {
                    chartInstanceRef.current.destroy();
                    chartInstanceRef.current = null;
                }
                return;
            }

            const style = getComputedStyle(document.documentElement);
            const foregroundColor = `oklch(${style.getPropertyValue('--foreground').trim()})`;
            const borderColor = `oklch(${style.getPropertyValue('--border').trim()})`;

            const labels = filteredData.map((d) => d.timestamp);

            const rawDatasets = [
                {
                    label: 'Normal',
                    data: filteredData.map((d) => d.tcgNormal),
                    borderColor: '#10B981',
                    tension: 0.1,
                    spanGaps: true
                },
                {
                    label: 'Holofoil',
                    data: filteredData.map((d) => d.tcgHolo),
                    borderColor: '#6366F1',
                    tension: 0.1,
                    spanGaps: true
                },
                {
                    label: 'Reverse Holofoil',
                    data: filteredData.map((d) => d.tcgReverse),
                    borderColor: '#F59E0B',
                    tension: 0.1,
                    spanGaps: true
                },
                {
                    label: 'First Edition',
                    data: filteredData.map((d) => d.tcgFirstEdition),
                    borderColor: '#EF4444',
                    tension: 0.1,
                    spanGaps: true
                }
            ];

            const datasets = rawDatasets.filter((d) => d.data.some((val) => val !== null));

            let timeUnit: 'day' | 'week' | 'month' = 'day';
            if (filteredData.length > 1) {
                const start = new Date(filteredData[0].timestamp).getTime();
                const end = new Date(filteredData[filteredData.length - 1].timestamp).getTime();
                const diffDays = (end - start) / (1000 * 60 * 60 * 24);
                if (diffDays > 180) timeUnit = 'month';
                else if (diffDays > 30) timeUnit = 'week';
                else timeUnit = 'day';
            }

            const chartOptions: ChartOptions = {
                responsive: true,
                maintainAspectRatio: false,
                color: foregroundColor,
                scales: {
                    x: {
                        type: 'time',
                        time: {
                            unit: timeUnit,
                            tooltipFormat: 'MMM d, yyyy'
                        },
                        title: { display: false },
                        ticks: {
                            maxTicksLimit: 6,
                            color: foregroundColor,
                            maxRotation: 45,
                            minRotation: 45,
                            autoSkip: true,
                            font: { size: 12 }
                        },
                        grid: { color: borderColor }
                    },
                    y: {
                        title: { display: false },
                        ticks: {
                            callback: (value: string | number) => {
                                return formatPrice(Number(value), { compact: true });
                            },
                            color: foregroundColor,
                            font: { size: 12 }
                        },
                        grid: { color: borderColor }
                    }
                },
                plugins: {
                    legend: {
                        labels: { color: foregroundColor }
                    },
                    tooltip: {
                        mode: 'index',
                        intersect: false,
                        callbacks: {
                            label: (context) => {
                                let label = context.dataset.label || '';
                                if (label) label += ': ';
                                if (context.parsed.y !== null) {
                                    label += formatPrice(context.parsed.y);
                                }
                                return label;
                            }
                        }
                    }
                }
            };

            if (chartInstanceRef.current) {
                const chart = chartInstanceRef.current;
                chart.data.labels = labels;
                chart.data.datasets = datasets;
                chart.options = chartOptions;
                chart.update('none');
            } else {
                chartInstanceRef.current = new Chart(chartRef.current, {
                    type: 'line',
                    data: {
                        labels: labels,
                        datasets: datasets
                    },
                    options: chartOptions
                });
            }
        }, 0);

        return () => clearTimeout(timerId);
    }, [filteredData, loading, resolvedTheme, formatPrice]);

    useEffect(() => {
        return () => {
            if (chartInstanceRef.current) {
                chartInstanceRef.current.destroy();
                chartInstanceRef.current = null;
            }
        };
    }, []);

    const hasData =
        !loading &&
        filteredData.some(
            (d) =>
                d.tcgNormal !== null ||
                d.tcgHolo !== null ||
                d.tcgReverse !== null ||
                d.tcgFirstEdition !== null
        );

    return (
        <div>
            <div className='mb-4 flex gap-2'>
                {TIME_RANGES.map((range) => {
                    const isDisabled = cutoffs
                        ? isRangeDisabled(rangeBoundaryDate, range, cutoffs)
                        : range !== 'All';

                    return (
                        <Button
                            key={range}
                            onClick={() => setUserSelection({ cardId, range })}
                            variant={activeRange === range ? 'default' : 'outline'}
                            size='sm'
                            disabled={isDisabled}
                            className='flex-1 sm:flex-none'
                        >
                            {range.toUpperCase()}
                        </Button>
                    );
                })}
            </div>
            {loading ? (
                /* Chart area — empty 300px spacer matching the loaded canvas container */
                <div className='h-[300px] w-full' aria-hidden='true' />
            ) : !hasData ? (
                <div className='flex min-h-[300px] items-center justify-center rounded-md bg-muted text-sm text-muted-foreground'>
                    No price history available for this period.
                </div>
            ) : (
                <div className='relative h-[300px] w-full'>
                    <canvas ref={chartRef} aria-hidden='true' />
                </div>
            )}
        </div>
    );
}
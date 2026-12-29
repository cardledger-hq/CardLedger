'use client';

import { useEffect, useRef, useState } from 'react';
import {
    Chart,
    type ChartConfiguration,
    LineController,
    BarController,
    LineElement,
    BarElement,
    PointElement,
    CategoryScale,
    LinearScale,
    Filler,
    Tooltip,
    Legend
} from 'chart.js';
import { useTheme } from 'next-themes';
import type { DailyActivityPoint } from '@/src/shared-types/adminAnalytics';

Chart.register(
    LineController,
    BarController,
    LineElement,
    BarElement,
    PointElement,
    CategoryScale,
    LinearScale,
    Filler,
    Tooltip,
    Legend
);

type ChartMode = 'active' | 'composition' | 'engagement';

interface ActivityTrendChartProps {
    series: DailyActivityPoint[];
}

const CHART_MODES: Array<{ id: ChartMode; label: string }> = [
    { id: 'active', label: 'DAU / WAU / MAU' },
    { id: 'composition', label: 'Returning vs. New' },
    { id: 'engagement', label: 'Engaged vs. Browse' }
];

const utcShortDayFormatter = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC'
});

const utcTooltipDayFormatter = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
});

function parseUtcDayKey(dayStr: string): Date | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayStr);
    if (!match) return null;
    return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

function formatShortDay(dayStr: string): string {
    const dt = parseUtcDayKey(dayStr);
    return dt ? utcShortDayFormatter.format(dt) : dayStr;
}

function formatTooltipDay(dayStr: string): string {
    const dt = parseUtcDayKey(dayStr);
    return dt ? `${utcTooltipDayFormatter.format(dt)} UTC` : dayStr;
}

export function ActivityTrendChart({ series }: ActivityTrendChartProps) {
    const [mode, setMode] = useState<ChartMode>('active');
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const chartRef = useRef<Chart | null>(null);
    const { resolvedTheme } = useTheme();

    useEffect(() => {
        if (!resolvedTheme || !canvasRef.current) return;

        const timerId = setTimeout(() => {
            if (!canvasRef.current) return;

            if (chartRef.current) {
                chartRef.current.destroy();
                chartRef.current = null;
            }

            if (series.length === 0) return;

            const isDark = resolvedTheme === 'dark';
            const style = getComputedStyle(document.documentElement);
            const fg = `oklch(${style.getPropertyValue('--foreground').trim()})`;
            const mutedFg = `oklch(${style.getPropertyValue('--muted-foreground').trim()})`;
            const border = `oklch(${style.getPropertyValue('--border').trim()})`;

            const blue = isDark ? '#60A5FA' : '#2563EB';
            const emerald = isDark ? '#34D399' : '#059669';
            const violet = isDark ? '#A78BFA' : '#7C3AED';
            const amber = isDark ? '#FBBF24' : '#D97706';
            const slate = isDark ? '#52525B' : '#A1A1AA';
            const sky = isDark ? '#38BDF8' : '#0284C7';

            const labels = series.map((pt) => formatShortDay(pt.day));

            let config: ChartConfiguration;

            if (mode === 'active') {
                config = {
                    type: 'line',
                    data: {
                        labels,
                        datasets: [
                            {
                                label: 'DAU',
                                data: series.map((pt) => pt.dau),
                                borderColor: blue,
                                backgroundColor: isDark
                                    ? 'rgba(96, 165, 250, 0.14)'
                                    : 'rgba(37, 99, 235, 0.10)',
                                borderWidth: 2,
                                fill: true,
                                tension: 0.25,
                                pointRadius: series.length <= 16 ? 3 : 0,
                                pointHoverRadius: 4
                            },
                            {
                                label: 'WAU (7d)',
                                data: series.map((pt) => pt.wau),
                                borderColor: emerald,
                                borderWidth: 2,
                                fill: false,
                                tension: 0.25,
                                pointRadius: 0,
                                pointHoverRadius: 4
                            },
                            {
                                label: 'MAU (30d)',
                                data: series.map((pt) => pt.mau),
                                borderColor: violet,
                                borderDash: [5, 4],
                                borderWidth: 1.75,
                                fill: false,
                                tension: 0.25,
                                pointRadius: 0,
                                pointHoverRadius: 4
                            }
                        ]
                    },
                    options: buildOptions({ fg, mutedFg, border, stacked: false, series })
                };
            } else if (mode === 'composition') {
                config = {
                    type: 'bar',
                    data: {
                        labels,
                        datasets: [
                            {
                                type: 'bar',
                                label: 'Returning DAU',
                                data: series.map((pt) => pt.returningDau),
                                backgroundColor: emerald,
                                borderRadius: 2,
                                stack: 'dau'
                            },
                            {
                                type: 'bar',
                                label: 'Same-day signup DAU',
                                data: series.map((pt) => pt.newDau),
                                backgroundColor: sky,
                                borderRadius: 2,
                                stack: 'dau'
                            },
                            {
                                type: 'line',
                                label: 'New signups',
                                data: series.map((pt) => pt.signups),
                                borderColor: violet,
                                borderWidth: 2,
                                tension: 0.25,
                                pointRadius: series.length <= 16 ? 2.5 : 0,
                                pointHoverRadius: 4,
                                order: 0
                            }
                        ]
                    },
                    options: buildOptions({ fg, mutedFg, border, stacked: true, series })
                };
            } else {
                config = {
                    type: 'bar',
                    data: {
                        labels,
                        datasets: [
                            {
                                label: 'Mutated collection / binders / wishlist',
                                data: series.map((pt) => pt.mutatingDau),
                                backgroundColor: amber,
                                borderRadius: 2,
                                stack: 'engagement'
                            },
                            {
                                label: 'Browse-only DAU',
                                data: series.map((pt) => Math.max(0, pt.dau - pt.mutatingDau)),
                                backgroundColor: slate,
                                borderRadius: 2,
                                stack: 'engagement'
                            }
                        ]
                    },
                    options: buildOptions({ fg, mutedFg, border, stacked: true, series })
                };
            }

            chartRef.current = new Chart(canvasRef.current, config);
        }, 0);

        return () => clearTimeout(timerId);
    }, [series, mode, resolvedTheme]);

    useEffect(() => {
        return () => {
            if (chartRef.current) {
                chartRef.current.destroy();
                chartRef.current = null;
            }
        };
    }, []);

    return (
        <section className='flex flex-col rounded-xl border border-border bg-card'>
            <div className='flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4'>
                <div>
                    <h2 className='text-base font-semibold text-foreground'>Daily activity</h2>
                    <p className='text-xs text-muted-foreground'>
                        Authenticated UTC daily activity — unaffected by adblockers
                    </p>
                </div>

                <div
                    role='tablist'
                    aria-label='Activity chart mode'
                    className='inline-flex rounded-lg border border-border bg-background p-0.5'
                >
                    {CHART_MODES.map((item) => {
                        const active = mode === item.id;
                        return (
                            <button
                                key={item.id}
                                type='button'
                                role='tab'
                                aria-selected={active}
                                onClick={() => setMode(item.id)}
                                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                                    active
                                        ? 'bg-card text-foreground shadow-sm'
                                        : 'text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                {item.label}
                            </button>
                        );
                    })}
                </div>
            </div>

            <div className='p-5'>
                {series.length === 0 ? (
                    <div className='flex h-[300px] items-center justify-center text-sm text-muted-foreground'>
                        No activity recorded in this window yet.
                    </div>
                ) : (
                    <div className='relative h-[300px] w-full sm:h-[330px]'>
                        <canvas ref={canvasRef} aria-label='Daily activity chart' />
                    </div>
                )}
            </div>
        </section>
    );
}

function buildOptions({
    fg,
    mutedFg,
    border,
    stacked,
    series
}: {
    fg: string;
    mutedFg: string;
    border: string;
    stacked: boolean;
    series: DailyActivityPoint[];
}): ChartConfiguration['options'] {
    return {
        responsive: true,
        maintainAspectRatio: false,
        color: fg,
        interaction: {
            mode: 'index',
            intersect: false
        },
        scales: {
            x: {
                stacked,
                ticks: {
                    color: mutedFg,
                    maxTicksLimit: 10,
                    autoSkip: true,
                    maxRotation: 0
                },
                grid: {
                    display: false
                },
                border: {
                    color: border
                }
            },
            y: {
                stacked,
                beginAtZero: true,
                ticks: {
                    color: mutedFg,
                    precision: 0
                },
                grid: {
                    color: border
                },
                border: {
                    display: false
                }
            }
        },
        plugins: {
            legend: {
                display: true,
                position: 'top',
                align: 'start',
                labels: {
                    color: fg,
                    boxWidth: 10,
                    boxHeight: 10,
                    usePointStyle: true,
                    padding: 16,
                    font: {
                        size: 12
                    }
                }
            },
            tooltip: {
                mode: 'index',
                intersect: false,
                callbacks: {
                    title: (items) => {
                        const idx = items[0]?.dataIndex;
                        if (idx === undefined || !series[idx]) return '';
                        return formatTooltipDay(series[idx].day);
                    }
                }
            }
        }
    };
}

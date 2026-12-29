'use client';

import { useMemo } from 'react';
import type { UserActivityDayDot } from '@/src/shared-types/adminAnalytics';

interface UserActivityStripProps {
    todayUtc: string;
    recent30dActivity: UserActivityDayDot[];
}

const utcLabelFormatter = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
});

function buildLast30UtcDays(todayUtc: string): Array<{ key: string; label: string }> {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(todayUtc);
    if (!match) return [];
    const y = Number(match[1]);
    const m = Number(match[2]) - 1;
    const d = Number(match[3]);

    const days: Array<{ key: string; label: string }> = [];
    for (let offset = 29; offset >= 0; offset--) {
        const dt = new Date(Date.UTC(y, m, d - offset));
        const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
        days.push({ key, label: utcLabelFormatter.format(dt) });
    }
    return days;
}

export function UserActivityStrip({ todayUtc, recent30dActivity }: UserActivityStripProps) {
    const days = useMemo(() => buildLast30UtcDays(todayUtc), [todayUtc]);
    const byDay = useMemo(() => {
        const map = new Map<string, boolean>();
        for (const item of recent30dActivity) {
            map.set(item.day, item.didMutate);
        }
        return map;
    }, [recent30dActivity]);

    if (days.length === 0) return null;

    return (
        <div
            className='inline-flex items-center gap-[2px]'
            aria-label='Last 30 UTC days activity strip'
        >
            {days.map((day) => {
                const state = byDay.get(day.key);
                let colorClass = 'bg-muted/35';
                let statusLabel = 'Inactive';
                if (state === true) {
                    colorClass = 'bg-emerald-500 dark:bg-emerald-400';
                    statusLabel = 'Edited';
                } else if (state === false) {
                    colorClass = 'bg-sky-500/85 dark:bg-sky-400/85';
                    statusLabel = 'Browsed';
                }

                return (
                    <span
                        key={day.key}
                        title={`${day.label} UTC · ${statusLabel}`}
                        className={`block h-3.5 w-1.5 rounded-[2px] ${colorClass}`}
                    />
                );
            })}
        </div>
    );
}

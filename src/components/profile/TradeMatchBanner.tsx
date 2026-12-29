'use client';

import { ArrowLeftRight, Filter, Sparkles } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import type { TradeMatchQuality } from '@/src/shared-types/tradeMatch';

export interface TradeMatchBannerProps {
    messages: readonly string[];
    matchCount: number;
    matchesOnly: boolean;
    onToggleMatchesOnly: () => void;
}

/**
 * Zero-query client-side Trade Match callout displayed when a signed-in visitor
 * has local IndexedDB overlap with another collector's public binder, trade list,
 * or wishlist.
 */
export function TradeMatchBanner({
    messages,
    matchCount,
    matchesOnly,
    onToggleMatchesOnly
}: TradeMatchBannerProps) {
    if (matchCount <= 0 || messages.length === 0) return null;

    return (
        <div
            role='region'
            aria-label='Trade Match'
            className='flex flex-col gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between'
        >
            <div className='flex min-w-0 items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200'>
                <div className='mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'>
                    <ArrowLeftRight className='h-3.5 w-3.5' aria-hidden='true' />
                </div>
                <div className='min-w-0 space-y-0.5'>
                    <div className='flex items-center gap-1.5 font-semibold'>
                        <Sparkles className='h-3 w-3 shrink-0' aria-hidden='true' />
                        <span>Trade Match</span>
                    </div>
                    <div className='flex flex-col gap-0.5 text-emerald-800/95 dark:text-emerald-200/90'>
                        {messages.map((msg, idx) => (
                            <p key={idx} className='leading-snug'>
                                {msg}
                            </p>
                        ))}
                    </div>
                </div>
            </div>

            <Button
                type='button'
                size='sm'
                variant={matchesOnly ? 'default' : 'outline'}
                aria-pressed={matchesOnly}
                onClick={onToggleMatchesOnly}
                className={`h-8 shrink-0 gap-1.5 text-xs ${
                    matchesOnly
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400'
                        : 'border-emerald-500/40 bg-background/80 text-emerald-800 hover:bg-emerald-500/15 dark:text-emerald-200'
                }`}
            >
                <Filter className='h-3.5 w-3.5' aria-hidden='true' />
                <span>
                    {matchesOnly ? `Showing ${matchCount} matches` : `Highlight matches (${matchCount})`}
                </span>
            </Button>
        </div>
    );
}

export function TradeMatchBadge({
    kind,
    quality,
    ownedCount,
    forTradeOrSaleCount,
    compact = false
}: {
    kind: 'want' | 'have';
    quality: TradeMatchQuality;
    ownedCount?: number;
    forTradeOrSaleCount?: number;
    compact?: boolean;
}) {
    const isExact = quality === 'exact';

    if (kind === 'want') {
        const label = compact
            ? isExact
                ? 'On wishlist'
                : 'Wishlist (diff spec)'
            : isExact
              ? 'On your Wishlist · Exact match'
              : 'On your Wishlist · Different variant/grade';

        return (
            <span
                title={label}
                className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${
                    isExact
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                }`}
            >
                <Sparkles className='h-2.5 w-2.5 shrink-0' aria-hidden='true' />
                <span className='truncate'>{label}</span>
            </span>
        );
    }

    const ownedText =
        ownedCount && ownedCount > 1 ? `You own ${ownedCount}` : 'You own this';
    const ftText =
        forTradeOrSaleCount && forTradeOrSaleCount > 0
            ? ` (${forTradeOrSaleCount} FT/FS)`
            : '';
    const specSuffix = !isExact ? (compact ? ' · diff spec' : ' · Different variant/grade') : '';
    const label = `${ownedText}${ftText}${specSuffix}`;

    return (
        <span
            title={label}
            className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${
                isExact
                    ? 'border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                    : 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300'
            }`}
        >
            <ArrowLeftRight className='h-2.5 w-2.5 shrink-0' aria-hidden='true' />
            <span className='truncate'>{label}</span>
        </span>
    );
}

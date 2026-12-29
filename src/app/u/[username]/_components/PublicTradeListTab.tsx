'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { CardCondition, TradeStatus } from '@/prisma/generated/enums';
import type { PublicTradeEntry } from '@/src/services/profileService';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { formatGradeBadge, getGradePillClassName } from '@/src/shared-types/grading';
import {
    getTradeStatusPillClasses,
    matchesAvailabilityFilter,
    TRADE_STATUS_BADGE_LABELS,
    VARIANT_SHORT_LABELS
} from '@/src/shared-types/wishlist';

const TRADE_FILTERS: readonly { label: string; value: 'ALL' | TradeStatus }[] = [
    { label: 'All', value: 'ALL' },
    { label: 'For Trade', value: TradeStatus.FOR_TRADE },
    { label: 'For Sale', value: TradeStatus.FOR_SALE }
];

export function PublicTradeListTab({ items }: { items: PublicTradeEntry[] }) {
    const [filter, setFilter] = useState<'ALL' | TradeStatus>('ALL');
    const formatPrice = useFormatPrice();

    const filtered = useMemo(
        () =>
            filter === 'ALL'
                ? items
                : items.filter((item) => matchesAvailabilityFilter(item.tradeStatus, filter)),
        [items, filter]
    );

    if (items.length === 0) {
        return (
            <div className='rounded-xl border border-dashed border-border bg-card/40 px-6 py-12 text-center'>
                <p className='text-sm text-muted-foreground'>
                    No cards are currently listed For Trade or For Sale.
                </p>
            </div>
        );
    }

    return (
        <div className='space-y-4'>
            <div className='flex flex-wrap items-center gap-2' role='group' aria-label='Filter trade list'>
                {TRADE_FILTERS.map((opt) => {
                    const active = filter === opt.value;
                    return (
                        <button
                            key={opt.value}
                            type='button'
                            aria-pressed={active}
                            onClick={() => setFilter(opt.value)}
                            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                                active
                                    ? 'border-primary bg-primary text-primary-foreground'
                                    : 'border-border bg-card text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            {opt.label}
                        </button>
                    );
                })}
                <span className='ml-auto text-xs tabular-nums text-muted-foreground'>
                    {filtered.length} {filtered.length === 1 ? 'card' : 'cards'}
                </span>
            </div>

            {filtered.length === 0 ? (
                <p className='py-8 text-center text-sm text-muted-foreground'>
                    No cards match this filter.
                </p>
            ) : (
                <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3'>
                    {filtered.map((item) => {
                        const isGraded =
                            item.condition === CardCondition.graded &&
                            item.gradingCompany &&
                            item.grade;

                        return (
                            <article
                                key={item.id}
                                className='flex gap-3 rounded-xl border border-border bg-card p-3 shadow-sm'
                            >
                                <Link
                                    href={`/cards/${encodeURIComponent(item.cardId)}`}
                                    className='relative aspect-[2.5/3.5] h-24 w-auto shrink-0 overflow-hidden rounded border border-border bg-muted'
                                >
                                    <ResilientImage
                                        loader={r2ImageLoader}
                                        src={item.imageKey}
                                        alt={item.cardName}
                                        fill
                                        sizes='96px'
                                        className='object-cover'
                                    />
                                </Link>

                                <div className='flex min-w-0 flex-1 flex-col gap-1'>
                                    <Link
                                        href={`/cards/${encodeURIComponent(item.cardId)}`}
                                        className='truncate text-sm font-semibold text-foreground hover:underline'
                                    >
                                        {item.cardName}
                                    </Link>
                                    <p className='truncate text-xs text-muted-foreground'>
                                        {item.setName} #{item.cardNumber}
                                    </p>

                                    <div className='flex flex-wrap items-center gap-1 pt-0.5'>
                                        <span className='rounded border border-border bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium text-foreground'>
                                            {VARIANT_SHORT_LABELS[item.variant]}
                                        </span>
                                        {isGraded ? (
                                            <span
                                                className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${getGradePillClassName(item.gradingCompany!, item.grade!)}`}
                                            >
                                                {formatGradeBadge(item.gradingCompany!, item.grade!)}
                                            </span>
                                        ) : (
                                            <span className='rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted-foreground'>
                                                Raw NM
                                            </span>
                                        )}
                                        <span
                                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getTradeStatusPillClasses(item.tradeStatus)}`}
                                        >
                                            {TRADE_STATUS_BADGE_LABELS[item.tradeStatus]}
                                        </span>
                                    </div>

                                    {item.tradeNote && (
                                        <p className='line-clamp-2 text-[11px] text-muted-foreground'>
                                            {item.tradeNote}
                                        </p>
                                    )}

                                    <div className='mt-auto flex flex-wrap items-baseline justify-between gap-x-2 pt-1 text-xs'>
                                        {item.askingPrice !== null ? (
                                            <span className='font-semibold tabular-nums text-foreground'>
                                                Ask {formatPrice(item.askingPrice)}
                                            </span>
                                        ) : (
                                            <span className='text-[11px] text-muted-foreground'>
                                                Open to offers
                                            </span>
                                        )}
                                        {item.marketValue !== null && (
                                            <span className='tabular-nums text-[11px] text-muted-foreground'>
                                                Mkt {formatPrice(item.marketValue)}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

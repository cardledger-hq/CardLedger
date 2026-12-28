'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { WishlistIntent } from '@/prisma/generated/enums';
import type { PublicWishlistItem } from '@/src/services/profileService';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import {
    formatWishlistSpecLabel,
    WISHLIST_INTENT_SHORT_LABELS
} from '@/src/shared-types/wishlist';

const INTENT_FILTERS: readonly { label: string; value: 'ALL' | WishlistIntent }[] = [
    { label: 'All', value: 'ALL' },
    { label: 'WTB', value: WishlistIntent.WANT_TO_BUY },
    { label: 'WTT', value: WishlistIntent.WANT_TO_TRADE }
];

function getIntentClasses(intent: WishlistIntent): string {
    switch (intent) {
        case WishlistIntent.WANT_TO_BUY:
            return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400';
        case WishlistIntent.WANT_TO_TRADE:
            return 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400';
        case WishlistIntent.WTB_OR_WTT:
            return 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-400';
        case WishlistIntent.NONE:
        default:
            return 'border-border bg-muted/60 text-muted-foreground';
    }
}

export function PublicWishlistTab({ items }: { items: PublicWishlistItem[] }) {
    const [filter, setFilter] = useState<'ALL' | WishlistIntent>('ALL');
    const formatPrice = useFormatPrice();

    const filtered = useMemo(() => {
        if (filter === 'ALL') return items;
        return items.filter((item) => {
            if (filter === WishlistIntent.WANT_TO_BUY) {
                return (
                    item.intent === WishlistIntent.WANT_TO_BUY ||
                    item.intent === WishlistIntent.WTB_OR_WTT
                );
            }
            if (filter === WishlistIntent.WANT_TO_TRADE) {
                return (
                    item.intent === WishlistIntent.WANT_TO_TRADE ||
                    item.intent === WishlistIntent.WTB_OR_WTT
                );
            }
            return item.intent === filter;
        });
    }, [items, filter]);

    if (items.length === 0) {
        return (
            <div className='rounded-xl border border-dashed border-border bg-card/40 px-6 py-12 text-center'>
                <p className='text-sm text-muted-foreground'>No wishlist items yet.</p>
            </div>
        );
    }

    return (
        <div className='space-y-4'>
            <div className='flex flex-wrap items-center gap-2' role='group' aria-label='Filter wishlist'>
                {INTENT_FILTERS.map((opt) => {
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
                    {filtered.length} {filtered.length === 1 ? 'item' : 'items'}
                </span>
            </div>

            {filtered.length === 0 ? (
                <p className='py-8 text-center text-sm text-muted-foreground'>
                    No wishlist items match this filter.
                </p>
            ) : (
                <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3'>
                    {filtered.map((item) => (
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
                                        {formatWishlistSpecLabel(item)}
                                    </span>
                                    {item.intent !== WishlistIntent.NONE && (
                                        <span
                                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getIntentClasses(item.intent)}`}
                                        >
                                            {WISHLIST_INTENT_SHORT_LABELS[item.intent]}
                                        </span>
                                    )}
                                </div>
                                {item.note && (
                                    <p className='line-clamp-2 text-[11px] text-muted-foreground'>
                                        {item.note}
                                    </p>
                                )}
                                <div className='mt-auto pt-1 text-xs'>
                                    {item.marketValue !== null ? (
                                        <span className='font-semibold tabular-nums text-foreground'>
                                            {formatPrice(item.marketValue)}
                                        </span>
                                    ) : (
                                        <span className='text-[11px] text-muted-foreground'>
                                            Graded comp
                                        </span>
                                    )}
                                </div>
                            </div>
                        </article>
                    ))}
                </div>
            )}
        </div>
    );
}

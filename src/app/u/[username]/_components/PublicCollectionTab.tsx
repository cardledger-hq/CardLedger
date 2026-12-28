'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, X } from 'lucide-react';
import { CardCondition, TradeStatus } from '@/prisma/generated/enums';
import type { PublicPortfolioHolding } from '@/src/services/profileService';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import { Input } from '@/src/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue
} from '@/src/components/ui/select';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { formatGradeBadge, getGradePillClassName } from '@/src/shared-types/grading';
import {
    getTradeStatusOverlayClasses,
    matchesAvailabilityFilter,
    TRADE_STATUS_BADGE_LABELS,
    VARIANT_SHORT_LABELS
} from '@/src/shared-types/wishlist';

type ConditionFilter = 'ALL' | 'RAW' | 'GRADED';
type AvailabilityFilter = 'ALL' | 'FOR_TRADE' | 'FOR_SALE';
type SortOption = 'newest' | 'value-desc' | 'name-asc';

const CONDITION_FILTERS: readonly { label: string; value: ConditionFilter }[] = [
    { label: 'All', value: 'ALL' },
    { label: 'Raw', value: 'RAW' },
    { label: 'Graded', value: 'GRADED' }
];

const AVAILABILITY_FILTERS: readonly { label: string; value: AvailabilityFilter }[] = [
    { label: 'All', value: 'ALL' },
    { label: 'For Trade', value: 'FOR_TRADE' },
    { label: 'For Sale', value: 'FOR_SALE' }
];

/**
 * Privacy-safe searchable & filterable card gallery for a collector's public
 * collection. Strictly never renders purchasePrice/cost basis or certNumber.
 */
export function PublicCollectionTab({ holdings }: { holdings: PublicPortfolioHolding[] }) {
    const formatPrice = useFormatPrice();
    const [search, setSearch] = useState('');
    const [setFilter, setSetFilter] = useState('ALL');
    const [conditionFilter, setConditionFilter] = useState<ConditionFilter>('ALL');
    const [availabilityFilter, setAvailabilityFilter] = useState<AvailabilityFilter>('ALL');
    const [sortBy, setSortBy] = useState<SortOption>('newest');

    const availableSets = useMemo(() => {
        const map = new Map<string, string>();
        for (const h of holdings) {
            if (!map.has(h.setId)) map.set(h.setId, h.setName);
        }
        return Array.from(map.entries())
            .map(([id, name]) => ({ id, name }))
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [holdings]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        const list = holdings.filter((h) => {
            if (setFilter !== 'ALL' && h.setId !== setFilter) return false;
            if (conditionFilter === 'RAW' && h.condition === CardCondition.graded) return false;
            if (conditionFilter === 'GRADED' && h.condition !== CardCondition.graded) return false;
            if (
                availabilityFilter !== 'ALL' &&
                !matchesAvailabilityFilter(
                    h.tradeStatus,
                    availabilityFilter === 'FOR_TRADE'
                        ? TradeStatus.FOR_TRADE
                        : TradeStatus.FOR_SALE
                )
            ) {
                return false;
            }
            if (!q) return true;
            return (
                h.cardName.toLowerCase().includes(q) ||
                h.setName.toLowerCase().includes(q) ||
                h.cardNumber.toLowerCase().includes(q)
            );
        });

        return [...list].sort((a, b) => {
            if (sortBy === 'value-desc') {
                return (b.marketValue ?? -1) - (a.marketValue ?? -1);
            }
            if (sortBy === 'name-asc') {
                return a.cardName.localeCompare(b.cardName);
            }
            return new Date(b.acquiredAt).getTime() - new Date(a.acquiredAt).getTime();
        });
    }, [holdings, search, setFilter, conditionFilter, availabilityFilter, sortBy]);

    if (holdings.length === 0) {
        return (
            <div className='rounded-xl border border-dashed border-border bg-card/40 px-6 py-12 text-center'>
                <p className='text-sm text-muted-foreground'>No cards in this collection yet.</p>
            </div>
        );
    }

    return (
        <div className='space-y-4'>
            {/* Search & filter controls */}
            <div className='flex flex-col gap-3 rounded-xl border border-border bg-card p-3 shadow-sm'>
                <div className='flex flex-col gap-2 sm:flex-row sm:items-center'>
                    <div className='relative flex-1'>
                        <Search
                            className='pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground'
                            aria-hidden='true'
                        />
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder='Search collection by card name, set, or #…'
                            aria-label='Search public collection'
                            className='h-9 bg-background pl-9 pr-8 text-sm'
                        />
                        {search && (
                            <button
                                type='button'
                                aria-label='Clear search'
                                onClick={() => setSearch('')}
                                className='absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground'
                            >
                                <X className='h-3.5 w-3.5' />
                            </button>
                        )}
                    </div>

                    <Select value={setFilter} onValueChange={setSetFilter}>
                        <SelectTrigger aria-label='Filter by set' className='h-9 sm:w-48'>
                            <SelectValue placeholder='All sets' />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value='ALL'>All sets ({availableSets.length})</SelectItem>
                            {availableSets.map((s) => (
                                <SelectItem key={s.id} value={s.id}>
                                    {s.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortOption)}>
                        <SelectTrigger aria-label='Sort collection' className='h-9 sm:w-40'>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value='newest'>Newest added</SelectItem>
                            <SelectItem value='value-desc'>Value: High–Low</SelectItem>
                            <SelectItem value='name-asc'>Name: A–Z</SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                <div className='flex flex-wrap items-center gap-2'>
                    <div
                        role='group'
                        aria-label='Filter by condition'
                        className='inline-flex rounded-full border border-border bg-muted/40 p-0.5'
                    >
                        {CONDITION_FILTERS.map((opt) => (
                            <button
                                key={opt.value}
                                type='button'
                                aria-pressed={conditionFilter === opt.value}
                                onClick={() => setConditionFilter(opt.value)}
                                className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors ${
                                    conditionFilter === opt.value
                                        ? 'bg-card text-foreground shadow-sm'
                                        : 'text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>

                    <div
                        role='group'
                        aria-label='Filter by availability'
                        className='inline-flex rounded-full border border-border bg-muted/40 p-0.5'
                    >
                        {AVAILABILITY_FILTERS.map((opt) => (
                            <button
                                key={opt.value}
                                type='button'
                                aria-pressed={availabilityFilter === opt.value}
                                onClick={() => setAvailabilityFilter(opt.value)}
                                className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors ${
                                    availabilityFilter === opt.value
                                        ? 'bg-card text-foreground shadow-sm'
                                        : 'text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>

                    <span className='ml-auto text-xs tabular-nums text-muted-foreground'>
                        {filtered.length.toLocaleString()}{' '}
                        {filtered.length === 1 ? 'card' : 'cards'}
                    </span>
                </div>
            </div>

            {filtered.length === 0 ? (
                <div className='rounded-xl border border-dashed border-border bg-card/40 px-6 py-12 text-center'>
                    <p className='text-sm text-muted-foreground'>
                        No cards match your current filters.
                    </p>
                </div>
            ) : (
                <div className='grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5'>
                    {filtered.map((item) => {
                        const isGraded =
                            item.condition === CardCondition.graded &&
                            item.gradingCompany &&
                            item.grade;

                        return (
                            <Link
                                key={item.id}
                                href={`/cards/${encodeURIComponent(item.cardId)}`}
                                className='group flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-colors hover:border-foreground/30'
                            >
                                <div className='relative aspect-[2.5/3.5] w-full overflow-hidden bg-muted'>
                                    <ResilientImage
                                        loader={r2ImageLoader}
                                        src={item.imageKey}
                                        alt={item.cardName}
                                        fill
                                        sizes='200px'
                                        className='object-cover transition-transform duration-300 group-hover:scale-[1.02]'
                                    />
                                    {item.tradeStatus !== TradeStatus.NONE && (
                                        <span
                                            className={`absolute right-1.5 top-1.5 rounded border px-1.5 py-0.5 text-[10px] font-bold backdrop-blur-sm ${getTradeStatusOverlayClasses(item.tradeStatus)}`}
                                        >
                                            {TRADE_STATUS_BADGE_LABELS[item.tradeStatus]}
                                        </span>
                                    )}
                                    {isGraded && (
                                        <span
                                            className={`absolute bottom-1.5 left-1.5 rounded border px-1.5 py-0.5 text-[10px] font-bold shadow-sm ${getGradePillClassName(item.gradingCompany!, item.grade!)}`}
                                        >
                                            {formatGradeBadge(item.gradingCompany!, item.grade!)}
                                        </span>
                                    )}
                                </div>

                                <div className='flex flex-1 flex-col gap-0.5 p-2.5'>
                                    <p className='truncate text-xs font-semibold text-foreground'>
                                        {item.cardName}
                                    </p>
                                    <p className='truncate text-[10px] text-muted-foreground'>
                                        {item.setName} #{item.cardNumber}
                                    </p>
                                    <div className='mt-auto flex items-baseline justify-between gap-1 pt-1 text-[11px]'>
                                        <span className='truncate text-[10px] text-muted-foreground'>
                                            {VARIANT_SHORT_LABELS[item.variant]}
                                        </span>
                                        {item.marketValue !== null ? (
                                            <span className='shrink-0 font-semibold tabular-nums text-foreground'>
                                                {formatPrice(item.marketValue)}
                                            </span>
                                        ) : (
                                            <span className='shrink-0 text-[10px] text-muted-foreground'>
                                                Unpriced
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </Link>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

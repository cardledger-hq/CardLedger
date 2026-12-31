'use client';

import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { CardCondition, CardVariant, TradeStatus } from '@/prisma/generated/enums';
import type { PublicPortfolioHolding } from '@/src/services/profileService';
import type { SocialHandles } from '@/src/shared-types/profile';
import { ProfileCardTile } from '@/src/components/profile/ProfileCardTile';
import { Input } from '@/src/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue
} from '@/src/components/ui/select';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { matchesAvailabilityFilter, VARIANT_SHORT_LABELS } from '@/src/shared-types/wishlist';
import { CollectionEntryDetailModal } from '@/src/components/cards/CollectionEntryDetailModal';
import { toDetailItem } from '@/src/components/cards/mapToDetailItem';
import { useCollectionEntryDetail } from '@/src/components/cards/useCollectionEntryDetail';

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
export function PublicCollectionTab({
    holdings,
    isOwner = false,
    ownerDisplayUsername,
    ownerSocialHandles
}: {
    holdings: PublicPortfolioHolding[];
    isOwner?: boolean;
    ownerDisplayUsername?: string;
    ownerSocialHandles?: SocialHandles;
}) {
    const formatPrice = useFormatPrice();
    const router = useRouter();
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

    // Copy-detail modal: scan flow follows the currently filtered grid.
    const detailSource = useMemo(
        () => filtered.map((row) => toDetailItem(row, { section: 'Collection' })),
        [filtered]
    );
    const detail = useCollectionEntryDetail(detailSource);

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
                    {detail.items.map((item) => (
                        <ProfileCardTile
                            key={item.id}
                            cardId={item.cardId}
                            imageKey={item.imageKey}
                            cardName={item.cardName}
                            subtitle={`${item.setName} #${item.cardNumber}`}
                            footerLeft={VARIANT_SHORT_LABELS[item.variant ?? CardVariant.Normal]}
                            footerRight={
                                item.marketPrice !== null ? (
                                    <span className='font-semibold tabular-nums text-foreground'>
                                        {formatPrice(item.marketPrice)}
                                    </span>
                                ) : (
                                    <span className='text-[10px] text-muted-foreground'>
                                        {item.condition === CardCondition.graded
                                            ? 'Unpriced slab'
                                            : 'No market data'}
                                    </span>
                                )
                            }
                            tradeStatus={item.tradeStatus}
                            condition={item.condition ?? undefined}
                            gradingCompany={item.gradingCompany}
                            grade={item.grade}
                            density='comfortable'
                            sizes='192px'
                            onOpen={() => detail.open(item.id, item.section)}
                        />
                    ))}
                </div>
            )}

            <CollectionEntryDetailModal
                isOpen={detail.isOpen}
                onClose={detail.close}
                item={detail.activeItem}
                isOwner={isOwner}
                onItemPatched={detail.patchItem}
                onEdited={() => router.refresh()}
                onPrev={detail.goPrev}
                onNext={detail.goNext}
                canPrev={detail.canPrev}
                canNext={detail.canNext}
                position={detail.position}
                count={detail.count}
                owner={
                    ownerDisplayUsername
                        ? {
                              username: ownerDisplayUsername,
                              displayUsername: ownerDisplayUsername,
                              socialHandles: ownerSocialHandles
                          }
                        : undefined
                }
            />
        </div>
    );
}

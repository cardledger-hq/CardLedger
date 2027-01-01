'use client';
import { useEffect, useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useSearchStore } from '@/src/lib/store/searchStore';
import { CardFilterControls } from '@/src/components/search/CardFilterControls';
import { SimpleCardGrid } from '@/src/components/cards/SimpleCardGrid';
import { CardCollectionStats } from '@/src/components/cards/PokemonCard';
import { DenormalizedCard, FilterOptions, SetObject } from '@/src/shared-types/card-index';
import { SortableKey } from '@/src/services/pokemonCardValidator';
import {
    GRADING_COMPANIES,
    RAW_CONDITION_LABEL,
    matchesConditionFilter,
    resolveEntryMarketValue
} from '@/src/shared-types/grading';
import { TradeStatus } from '@/prisma/generated/enums';
import { matchesAvailabilityFilter } from '@/src/shared-types/wishlist';
// Modeled after /setId page view

interface DashboardCard extends DenormalizedCard {
    uniqueId?: string;
    collectionStats?: CardCollectionStats;
}

interface CollectionPageViewProps {
    cards: DashboardCard[];
}

// --- HELPER: Resolve effective market value (null for unpriced graded slabs) ---
function getEffectivePrice(card: DashboardCard): number | null {
    return resolveEntryMarketValue(card.collectionStats ?? {}, card.variants, card.price);
}

const CONDITION_FILTER_OPTIONS = [
    { id: 'raw', name: RAW_CONDITION_LABEL },
    { id: 'graded', name: 'All Graded' },
    ...GRADING_COMPANIES.map((company) => ({ id: company, name: company }))
];

const AVAILABILITY_FILTER_OPTIONS = [
    { id: 'available', name: 'Available (FT / FS)' },
    { id: TradeStatus.FOR_TRADE, name: 'For Trade' },
    { id: TradeStatus.FOR_SALE, name: 'For Sale' },
    { id: TradeStatus.FOR_TRADE_OR_SALE, name: 'For Trade / Sale' },
    { id: TradeStatus.NONE, name: 'Personal Collection' }
];

function useCollectionFilters(initialCards: DashboardCard[]) {
    const { filters } = useSearchStore(useShallow((state) => ({ filters: state.filters })));

    const filteredAndSortedCards = useMemo(() => {
        // Apply filters
        const filtered = initialCards.filter((card) => {
            if (filters.search && !card.n.toLowerCase().includes(filters.search.toLowerCase())) {
                return false;
            }
            if (filters.setId && card.set.id !== filters.setId) {
                return false;
            }
            if (
                filters.condition &&
                !matchesConditionFilter(card.collectionStats ?? {}, filters.condition)
            ) {
                return false;
            }
            if (
                filters.availability &&
                !matchesAvailabilityFilter(card.collectionStats?.tradeStatus, filters.availability)
            ) {
                return false;
            }
            if (filters.rarity && card.rarity !== filters.rarity) {
                return false;
            }
            if (filters.type && !card.types.includes(filters.type)) {
                return false;
            }
            if (filters.subtype && !card.subtypes.includes(filters.subtype)) {
                return false;
            }
            if (filters.artist && card.artist !== filters.artist) {
                return false;
            }
            if (filters.weakness && !card.weaknesses.some((w) => w.type === filters.weakness)) {
                return false;
            }
            if (
                filters.resistance &&
                !card.resistances.some((r) => r.type === filters.resistance)
            ) {
                return false;
            }
            return true;
        });

        const sortBy = (filters.sortBy || 'acquired') as SortableKey;
        const sortOrder = filters.sortOrder || 'desc';
        const dir = sortOrder === 'desc' ? -1 : 1;

        filtered.sort((a, b) => {
            switch (sortBy) {
                case 'price': {
                    const priceA = getEffectivePrice(a);
                    const priceB = getEffectivePrice(b);
                    // Unpriced slabs always sort last in both directions
                    if (priceA === null && priceB === null) return 0;
                    if (priceA === null) return 1;
                    if (priceB === null) return -1;
                    return (priceA - priceB) * dir;
                }
                case 'cost':
                    return ((a.collectionStats?.cost || 0) - (b.collectionStats?.cost || 0)) * dir;
                case 'acquired':
                    return (
                        (new Date(a.collectionStats?.acquiredAt || 0).getTime() -
                            new Date(b.collectionStats?.acquiredAt || 0).getTime()) *
                        dir
                    );
                case 'gain': {
                    const priceA = getEffectivePrice(a);
                    const priceB = getEffectivePrice(b);
                    // Unpriced slabs have no gain and always sort last in both directions
                    if (priceA === null && priceB === null) return 0;
                    if (priceA === null) return 1;
                    if (priceB === null) return -1;
                    const gainA = priceA - (a.collectionStats?.cost || 0);
                    const gainB = priceB - (b.collectionStats?.cost || 0);
                    return (gainA - gainB) * dir;
                }
                case 'n':
                    return a.n.localeCompare(b.n) * dir;
                case 'num':
                    return a.num.localeCompare(b.num, undefined, { numeric: true }) * dir;
                default:
                    return 0;
            }
        });

        return filtered;
    }, [initialCards, filters]);

    return { filteredAndSortedCards };
}

export function CollectionPageView({ cards }: CollectionPageViewProps) {
    const { replaceFilters } = useSearchStore();

    // Reset filters when entering dashboard
    useEffect(() => {
        replaceFilters({ sortBy: 'price', sortOrder: 'desc' });
        return () => replaceFilters({});
    }, [replaceFilters]);

    const { filteredAndSortedCards } = useCollectionFilters(cards);

    // Dynamic filter options for cards we own
    const filterOptions: FilterOptions & { sets?: SetObject[] } = useMemo(() => {
        const artists = new Set<string>();
        const rarities = new Set<string>();
        const types = new Set<string>();
        const subtypes = new Set<string>();
        const weaknesses = new Set<string>();
        const resistances = new Set<string>();
        const setsMap = new Map<string, SetObject>();

        cards.forEach((c) => {
            if (c.artist) artists.add(c.artist);
            if (c.rarity) rarities.add(c.rarity);
            c.types?.forEach((t) => types.add(t));
            c.subtypes?.forEach((s) => subtypes.add(s));
            c.weaknesses?.forEach((w) => weaknesses.add(w.type));
            c.resistances?.forEach((r) => resistances.add(r.type));
            if (c.set) setsMap.set(c.set.id, c.set);
        });

        return {
            availabilities: cards.length > 0 ? AVAILABILITY_FILTER_OPTIONS : [],
            conditions: cards.length > 0 ? CONDITION_FILTER_OPTIONS : [],
            artists: Array.from(artists).sort(),
            rarities: Array.from(rarities).sort(),
            types: Array.from(types).sort(),
            subtypes: Array.from(subtypes).sort(),
            weaknesses: Array.from(weaknesses).sort(),
            resistances: Array.from(resistances).sort(),
            // Sort sets by release date (newest first)
            sets: Array.from(setsMap.values()).sort(
                (a, b) => new Date(b.releaseDate).getTime() - new Date(a.releaseDate).getTime()
            )
        };
    }, [cards]);

    const sortOptions: { label: string; value: SortableKey }[] = [
        { label: 'Date Acquired', value: 'acquired' },
        { label: 'Market Value', value: 'price' },
        { label: 'Purchase Price', value: 'cost' },
        { label: 'Total Gain', value: 'gain' },
        { label: 'Name', value: 'n' }
    ];

    return (
        // Full-bleed, low-chrome layout matching /cards (CardPageView) — no nested
        // rounded-xl shell so owned cards sit above the fold (issue #163).
        <div className='flex flex-col gap-2 pb-12'>
            <CardFilterControls filterOptions={filterOptions} sortOptions={sortOptions} />

            <div className='flex min-h-[28px] items-center justify-between px-4'>
                <p className='text-sm text-muted-foreground'>
                    Showing{' '}
                    <span className='font-medium text-foreground'>
                        {filteredAndSortedCards.length.toLocaleString()}
                    </span>{' '}
                    cards
                </p>
            </div>

            <div className='flex-grow'>
                <SimpleCardGrid cards={filteredAndSortedCards} />
            </div>
        </div>
    );
}

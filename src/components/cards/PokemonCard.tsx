'use client';

import { DenormalizedCard } from '@/src/shared-types/card-index';
import { format } from 'date-fns';
import { CollectionControl } from '../portfolio/CollectionControl';
import { CardActionFooter } from './CardActionFooter';
import { TransitionLink } from '@/src/components/ui/TransitionLink';
import { ResilientImage } from './ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { CardCondition, GradingCompany, TradeStatus } from '@/prisma/generated/enums';
import {
    formatGradeBadge,
    getGradePillClassName,
    resolveEntryMarketValue
} from '@/src/shared-types/grading';
import {
    getTradeStatusOverlayClasses,
    TRADE_STATUS_BADGE_LABELS
} from '@/src/shared-types/wishlist';

export interface CardCollectionStats {
    cost: number;
    acquiredAt: Date;
    variant: string;
    condition?: CardCondition;
    gradingCompany?: GradingCompany | null;
    grade?: string | null;
    certNumber?: string | null;
    customMarketValue?: number | null;
    tradeStatus?: TradeStatus;
    askingPrice?: number | null;
}

interface DashboardCard extends DenormalizedCard {
    uniqueId?: string;
    collectionStats?: CardCollectionStats;
}

interface PokemonCardProps {
    card: DashboardCard;
    priority?: boolean;
    entryId?: string;
    collectionStats?: CardCollectionStats;
}

export function PokemonCard({
    card,
    priority = false,
    entryId,
    collectionStats: propStats
}: PokemonCardProps) {
    const formatPrice = useFormatPrice();
    const cardHref = `/cards/${encodeURIComponent(card.id)}`;
    const stats = propStats || card.collectionStats;
    const isDashboardCopy = Boolean(entryId || card.uniqueId || stats);

    const isGraded =
        stats?.condition === CardCondition.graded &&
        stats?.gradingCompany != null &&
        stats?.grade != null;

    // -- PRICE SELECTION LOGIC --
    const currentPrice = stats
        ? resolveEntryMarketValue(stats, card.variants, card.price)
        : resolveEntryMarketValue({}, card.variants, card.price);

    const isUnpricedGraded = isGraded && currentPrice === null;

    // --- FINANCIAL LOGIC ---
    const cost = stats ? stats.cost : 0;
    const gain = stats && currentPrice !== null ? currentPrice - cost : null;
    const rawPercent = gain !== null && cost > 0 ? (gain / cost) * 100 : 0;

    const displayPercent = Math.abs(rawPercent).toFixed(0);
    const isNeutral = displayPercent === '0';

    let overlayColor = 'text-zinc-300';
    let bodyColor = 'text-muted-foreground';

    let TrendIconComponent = Minus;

    if (!isUnpricedGraded && !isNeutral) {
        if (rawPercent > 0) {
            overlayColor = 'text-emerald-400';
            bodyColor = 'text-trend-up';
            TrendIconComponent = TrendingUp;
        } else {
            overlayColor = 'text-rose-400';
            bodyColor = 'text-trend-down';
            TrendIconComponent = TrendingDown;
        }
    }

    const gradeBadgeLabel =
        isGraded && stats ? formatGradeBadge(stats.gradingCompany, stats.grade) : null;

    const gradePillClasses =
        isGraded && stats ? getGradePillClassName(stats.gradingCompany, stats.grade) : '';

    const activeTradeStatus =
        stats?.tradeStatus && stats.tradeStatus !== TradeStatus.NONE ? stats.tradeStatus : null;

    const variantLabels: Record<string, string> = {
        Normal: 'Normal',
        Holo: 'Holo',
        Reverse: 'Reverse',
        FirstEdition: '1st Ed'
    };
    const variantLabel = stats?.variant ? variantLabels[stats.variant] || stats.variant : '';

    return (
        <div className='group relative flex w-full flex-col overflow-hidden rounded-xl border border-border/50 bg-card text-card-foreground transition-colors hover:border-border'>
            {/* Dashboard-only floating copy edit/delete controls */}
            {isDashboardCopy && (
                <div className='absolute right-2 top-2 z-10 opacity-100 transition-opacity duration-200 lg:opacity-0 lg:focus-within:opacity-100 lg:group-hover:opacity-100'>
                    <CollectionControl
                        cardId={card.id}
                        currentPrice={card.price}
                        entryId={entryId || card.uniqueId}
                        cardName={card.n}
                    />
                </div>
            )}

            <TransitionLink
                href={cardHref}
                prefetch={false}
                className='flex flex-grow flex-col'
            >
                {/* --- IMAGE AREA (100% unobstructed in browse mode) --- */}
                <div className='relative aspect-[2.5/3.5] w-full'>
                    <ResilientImage
                        loader={r2ImageLoader}
                        src={card.img}
                        alt={card.n}
                        fill
                        sizes='192px'
                        decoding='async'
                        className='object-cover'
                        loading={priority ? 'eager' : 'lazy'}
                        fetchPriority={priority ? 'high' : 'auto'}
                        style={{
                            viewTransitionName: `card-image-${card.id}`,
                            viewTransitionClass: 'card-expand'
                        }}
                    />

                    {(gradeBadgeLabel || activeTradeStatus) && (
                        <div className='absolute left-2 top-2 z-10 flex flex-col items-start gap-1'>
                            {gradeBadgeLabel && (
                                <div
                                    className={`rounded-md border px-1.5 py-0.5 text-[11px] font-bold tracking-tight shadow-md backdrop-blur-sm ${gradePillClasses}`}
                                >
                                    {gradeBadgeLabel}
                                </div>
                            )}
                            {activeTradeStatus && (
                                <div
                                    className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tracking-tight shadow-md backdrop-blur-sm ${getTradeStatusOverlayClasses(activeTradeStatus)}`}
                                >
                                    {TRADE_STATUS_BADGE_LABELS[activeTradeStatus]}
                                </div>
                            )}
                        </div>
                    )}

                    {stats && (
                        <div className='absolute bottom-0 left-0 rounded-tr-lg bg-black/80 px-2 py-1 text-xs font-bold text-white'>
                            {variantLabel}
                        </div>
                    )}

                    {stats && !isUnpricedGraded && (
                        <div
                            className={`absolute bottom-0 right-0 z-10 flex min-w-[60px] items-center justify-center gap-1.5 rounded-tl-lg bg-black/80 px-2 py-1 font-mono text-xs font-bold ${overlayColor}`}
                        >
                            <TrendIconComponent className='h-3.5 w-3.5 stroke-[3px]' />
                            {displayPercent}%
                        </div>
                    )}
                </div>

                {/* --- INFO AREA --- */}
                {stats ? (
                    <div className='flex h-[5.5rem] flex-col gap-1 py-2'>
                        <div className='flex w-full items-start justify-between px-2'>
                            <p className='w-full truncate text-sm font-bold leading-snug'>
                                {card.n}
                            </p>
                        </div>
                        <div className='mt-auto flex items-end justify-between border-t border-border/50 px-1 pt-1 md:px-2'>
                            <div className='flex flex-col gap-0'>
                                <span className='text-[10px] uppercase tracking-wider text-muted-foreground'>
                                    Acquired
                                </span>
                                <span className='whitespace-nowrap text-[10px] font-medium leading-tight'>
                                    {format(new Date(stats.acquiredAt), 'MMM d, yy')}
                                </span>
                            </div>

                            <div className='flex flex-col items-end gap-0.5'>
                                <div className='flex items-baseline gap-1'>
                                    {isUnpricedGraded ? (
                                        <span className='text-xs font-semibold text-muted-foreground'>
                                            Unpriced
                                        </span>
                                    ) : (
                                        <span className={`text-sm font-bold ${bodyColor}`}>
                                            {formatPrice(currentPrice ?? 0)}
                                        </span>
                                    )}
                                </div>
                                <div className='flex items-baseline gap-1'>
                                    <span className='text-[10px] text-muted-foreground'>
                                        Cost:
                                    </span>
                                    <span className='text-xs text-muted-foreground'>
                                        {formatPrice(cost)}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className='flex flex-col gap-0.5 px-2 pt-2'>
                        <p className='truncate text-sm font-semibold leading-tight'>{card.n}</p>
                        <p className='truncate text-[11px] text-muted-foreground'>
                            {card.set.name} · {card.num}/{card.set.printedTotal}
                        </p>
                    </div>
                )}
            </TransitionLink>

            {/* Browse-mode space-efficient bottom controls (outside TransitionLink) */}
            {!isDashboardCopy && (
                <CardActionFooter
                    cardId={card.id}
                    cardName={card.n}
                    price={card.price ?? null}
                    variants={card.variants}
                    capabilities={{
                        hasNormal: card.hasNormal,
                        hasHolo: card.hasHolo,
                        hasReverse: card.hasReverse,
                        hasFirstEdition: card.hasFirstEdition
                    }}
                />
            )}
        </div>
    );
}

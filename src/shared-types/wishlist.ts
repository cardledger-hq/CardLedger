import {
    CardCondition,
    CardVariant,
    GradingCompany,
    TradeStatus,
    WishlistIntent
} from '@/prisma/generated/enums';
import { CardPrices } from './price-api';
import { DEFAULT_GRADE, formatGradeBadge, isValidGrade } from './grading';

export interface CardVariantCapabilities {
    hasNormal?: boolean;
    hasHolo?: boolean;
    hasReverse?: boolean;
    hasFirstEdition?: boolean;
}

/**
 * FT/FS "Highlights" act as a trade showcase: at most this many curated
 * listings, shown in owner-defined order on the profile Overview row and the
 * Trade tab Highlights row.
 */
export const MAX_TRADE_HIGHLIGHTS = 4;

export const VARIANT_DISPLAY_LABELS: Record<CardVariant, string> = {
    [CardVariant.Normal]: 'Normal',
    [CardVariant.Holo]: 'Holo',
    [CardVariant.Reverse]: 'Reverse Holo',
    [CardVariant.FirstEdition]: '1st Edition'
};

export const VARIANT_SHORT_LABELS: Record<CardVariant, string> = {
    [CardVariant.Normal]: 'Normal',
    [CardVariant.Holo]: 'Holo',
    [CardVariant.Reverse]: 'Reverse',
    [CardVariant.FirstEdition]: '1st Ed'
};

export const WISHLIST_INTENT_LABELS: Record<WishlistIntent, string> = {
    [WishlistIntent.NONE]: 'General',
    [WishlistIntent.WANT_TO_BUY]: 'Want to Buy',
    [WishlistIntent.WANT_TO_TRADE]: 'Want to Trade',
    [WishlistIntent.WTB_OR_WTT]: 'WTB / WTT'
};

export const WISHLIST_INTENT_SHORT_LABELS: Record<WishlistIntent, string> = {
    [WishlistIntent.NONE]: 'General',
    [WishlistIntent.WANT_TO_BUY]: 'WTB',
    [WishlistIntent.WANT_TO_TRADE]: 'WTT',
    [WishlistIntent.WTB_OR_WTT]: 'WTB / WTT'
};

export const TRADE_STATUS_LABELS: Record<TradeStatus, string> = {
    [TradeStatus.NONE]: 'Personal Collection',
    [TradeStatus.FOR_TRADE]: 'For Trade',
    [TradeStatus.FOR_SALE]: 'For Sale',
    [TradeStatus.FOR_TRADE_OR_SALE]: 'For Trade / Sale'
};

export const TRADE_STATUS_BADGE_LABELS: Record<TradeStatus, string> = {
    [TradeStatus.NONE]: 'Personal',
    [TradeStatus.FOR_TRADE]: 'For Trade',
    [TradeStatus.FOR_SALE]: 'For Sale',
    [TradeStatus.FOR_TRADE_OR_SALE]: 'FT / FS'
};

export function getTradeStatusOverlayClasses(status: TradeStatus): string {
    switch (status) {
        case TradeStatus.FOR_TRADE:
            return 'border-sky-400/50 bg-sky-950/85 text-sky-200';
        case TradeStatus.FOR_SALE:
            return 'border-emerald-400/50 bg-emerald-950/85 text-emerald-200';
        case TradeStatus.FOR_TRADE_OR_SALE:
            return 'border-violet-400/50 bg-violet-950/85 text-violet-200';
        case TradeStatus.NONE:
        default:
            return '';
    }
}

export function getTradeStatusPillClasses(status: TradeStatus): string {
    switch (status) {
        case TradeStatus.FOR_TRADE:
            return 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400';
        case TradeStatus.FOR_SALE:
            return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400';
        case TradeStatus.FOR_TRADE_OR_SALE:
            return 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-400';
        case TradeStatus.NONE:
        default:
            return 'border-border bg-muted/60 text-muted-foreground';
    }
}

export function getTradeStatusAccentBorderClass(status: TradeStatus): string {
    switch (status) {
        case TradeStatus.FOR_TRADE:
            return 'border-l-[3px] border-l-sky-500';
        case TradeStatus.FOR_SALE:
            return 'border-l-[3px] border-l-emerald-500';
        case TradeStatus.FOR_TRADE_OR_SALE:
            return 'border-l-[3px] border-l-violet-500';
        case TradeStatus.NONE:
        default:
            return '';
    }
}

export function matchesAvailabilityFilter(
    tradeStatus: TradeStatus | null | undefined,
    filter: string | undefined
): boolean {
    if (!filter) return true;
    const status = tradeStatus ?? TradeStatus.NONE;
    if (filter === 'available') {
        return status !== TradeStatus.NONE;
    }
    if (filter === TradeStatus.FOR_TRADE) {
        return status === TradeStatus.FOR_TRADE || status === TradeStatus.FOR_TRADE_OR_SALE;
    }
    if (filter === TradeStatus.FOR_SALE) {
        return status === TradeStatus.FOR_SALE || status === TradeStatus.FOR_TRADE_OR_SALE;
    }
    return status === filter;
}

export interface OwnedTradeAvailabilitySummary {
    availableCount: number;
    forTradeCount: number;
    forSaleCount: number;
    bothCount: number;
    summaryLabel: string | null;
}

export function summarizeOwnedTradeAvailability(
    entries: readonly { tradeStatus?: TradeStatus | null }[]
): OwnedTradeAvailabilitySummary {
    let forTradeCount = 0;
    let forSaleCount = 0;
    let bothCount = 0;

    for (const entry of entries) {
        const status = entry.tradeStatus ?? TradeStatus.NONE;
        if (status === TradeStatus.FOR_TRADE) forTradeCount += 1;
        else if (status === TradeStatus.FOR_SALE) forSaleCount += 1;
        else if (status === TradeStatus.FOR_TRADE_OR_SALE) bothCount += 1;
    }

    const availableCount = forTradeCount + forSaleCount + bothCount;
    let summaryLabel: string | null = null;
    if (availableCount > 0) {
        if (forSaleCount === availableCount) {
            summaryLabel = `${availableCount} for sale`;
        } else if (forTradeCount === availableCount) {
            summaryLabel = `${availableCount} for trade`;
        } else {
            summaryLabel = `${availableCount} for trade/sale`;
        }
    }

    return {
        availableCount,
        forTradeCount,
        forSaleCount,
        bothCount,
        summaryLabel
    };
}

export function getAvailableCardVariants(
    card: CardVariantCapabilities | null | undefined
): CardVariant[] {
    if (!card) return [CardVariant.Normal];
    const variants: CardVariant[] = [];
    if (card.hasNormal) variants.push(CardVariant.Normal);
    if (card.hasHolo) variants.push(CardVariant.Holo);
    if (card.hasReverse) variants.push(CardVariant.Reverse);
    if (card.hasFirstEdition) variants.push(CardVariant.FirstEdition);
    if (variants.length === 0) variants.push(CardVariant.Normal);
    return variants;
}

export function getDefaultCardVariant(
    card: CardVariantCapabilities | null | undefined
): CardVariant {
    return getAvailableCardVariants(card)[0];
}

/**
 * Determines whether clicking `−` on a browse card should open CollectionManagerModal
 * instead of performing a 1-tap instant removal:
 * - Safe 1-tap remove when all owned copies are raw (`nearMint`) and share one variant.
 * - Open manager modal when user owns >1 distinct variant or any graded slab.
 */
export function shouldOpenMinusManager(
    entriesForCard: readonly { variant?: CardVariant | null; condition?: CardCondition | null }[]
): boolean {
    if (entriesForCard.length === 0) return false;

    const variants = new Set<CardVariant>();
    for (const entry of entriesForCard) {
        if ((entry.condition ?? CardCondition.nearMint) === CardCondition.graded) {
            return true;
        }
        variants.add(entry.variant ?? CardVariant.Normal);
        if (variants.size > 1) return true;
    }

    return false;
}

/**
 * Resolves the current raw market price for a specific card variant (USD).
 *
 * Intentionally separate from grading.ts resolveEntryMarketValue and
 * portfolioService getPriceForVariant (D4 semantic split): returns null when
 * nothing is priced so callers render "unpriced" instead of $0, rejects
 * non-finite/<=0 fallbacks, and never invents a Normal price for a null variant.
 */
export function resolveVariantRawPrice(
    variant: CardVariant | null | undefined,
    cardVariants: CardPrices | null | undefined,
    fallbackRawPrice?: number | null
): number | null {
    if (cardVariants) {
        if (variant) {
            const key = `tcg${variant}` as keyof CardPrices;
            const specific = cardVariants[key];
            if (typeof specific === 'number' && Number.isFinite(specific)) {
                return specific;
            }
        }
        const fallback =
            cardVariants.tcgNearMint ??
            cardVariants.tcgNormal ??
            cardVariants.tcgHolo ??
            cardVariants.tcgReverse ??
            cardVariants.tcgFirstEdition;
        if (typeof fallback === 'number' && Number.isFinite(fallback)) {
            return fallback;
        }
    }

    return typeof fallbackRawPrice === 'number' &&
        Number.isFinite(fallbackRawPrice) &&
        fallbackRawPrice > 0
        ? fallbackRawPrice
        : null;
}

/**
 * Single source of truth for resolving a wishlist item's comparable market price (USD).
 * Graded wishlist items return `null` (never falsely priced with raw NM prices).
 */
export function resolveWishlistItemMarketValue(
    item: {
        desiredCondition?: CardCondition | null;
        desiredVariant?: CardVariant | null;
    },
    cardVariants: CardPrices | null | undefined,
    fallbackRawPrice?: number | null
): number | null {
    if (item.desiredCondition === CardCondition.graded) {
        return null;
    }
    return resolveVariantRawPrice(item.desiredVariant, cardVariants, fallbackRawPrice);
}

export function isAtOrBelowTargetPrice(
    item: { targetPrice?: number | null },
    currentMarketPrice: number | null
): boolean {
    if (
        item.targetPrice === null ||
        item.targetPrice === undefined ||
        !Number.isFinite(item.targetPrice) ||
        currentMarketPrice === null ||
        !Number.isFinite(currentMarketPrice)
    ) {
        return false;
    }
    return currentMarketPrice <= item.targetPrice;
}

export function formatWishlistSpecLabel(item: {
    desiredVariant?: CardVariant | null;
    desiredCondition?: CardCondition | null;
    desiredGradingCompany?: GradingCompany | null;
    desiredGrade?: string | null;
}): string {
    const parts: string[] = [];
    if (item.desiredVariant) {
        parts.push(VARIANT_SHORT_LABELS[item.desiredVariant]);
    }
    if (item.desiredCondition === CardCondition.graded) {
        if (item.desiredGradingCompany && item.desiredGrade) {
            parts.push(formatGradeBadge(item.desiredGradingCompany, item.desiredGrade));
        } else if (item.desiredGradingCompany) {
            parts.push(`${item.desiredGradingCompany} Graded`);
        } else {
            parts.push('Any Graded');
        }
    } else if (item.desiredCondition === CardCondition.nearMint) {
        parts.push('Raw NM');
    }
    return parts.length > 0 ? parts.join(' · ') : 'Any variant';
}

export interface WishlistDisplayRow {
    id: string;
    cardId: string;
    cardName: string;
    setId: string;
    setName: string;
    cardNumber: string;
    printedTotal: number;
    imageKey: string | null;
    desiredVariant: CardVariant | null;
    desiredCondition: CardCondition | null;
    desiredGradingCompany: GradingCompany | null;
    desiredGrade: string | null;
    intent: WishlistIntent;
    targetPrice: number | null;
    note: string | null;
    createdAt: Date;
    marketPrice: number | null;
    isAtTarget: boolean;
    /** `marketPrice - targetPrice` (negative = below target / good deal) */
    targetDelta: number | null;
}

export interface WishlistSummary {
    totalEntries: number;
    uniqueCards: number;
    estimatedRawTotal: number;
    gradedCount: number;
    atTargetCount: number;
}

export function computeWishlistSummary(rows: readonly WishlistDisplayRow[]): WishlistSummary {
    const uniqueCardIds = new Set<string>();
    let estimatedRawTotal = 0;
    let gradedCount = 0;
    let atTargetCount = 0;

    for (const row of rows) {
        uniqueCardIds.add(row.cardId);
        if (row.desiredCondition === CardCondition.graded) {
            gradedCount += 1;
        } else if (row.marketPrice !== null && Number.isFinite(row.marketPrice)) {
            estimatedRawTotal += row.marketPrice;
        }
        if (row.isAtTarget) {
            atTargetCount += 1;
        }
    }

    return {
        totalEntries: rows.length,
        uniqueCards: uniqueCardIds.size,
        estimatedRawTotal,
        gradedCount,
        atTargetCount
    };
}

export type WishlistSortBy = 'added' | 'price' | 'targetDelta' | 'name';

export interface WishlistFilterOptions {
    search?: string;
    setId?: string;
    intent?: WishlistIntent | 'ALL';
    dealsOnly?: boolean;
    sortBy?: WishlistSortBy;
    sortOrder?: 'asc' | 'desc';
}

function matchesIntentFilter(
    itemIntent: WishlistIntent,
    filter: WishlistIntent | 'ALL' | undefined
): boolean {
    if (!filter || filter === 'ALL') return true;
    if (filter === WishlistIntent.WANT_TO_BUY) {
        return (
            itemIntent === WishlistIntent.WANT_TO_BUY || itemIntent === WishlistIntent.WTB_OR_WTT
        );
    }
    if (filter === WishlistIntent.WANT_TO_TRADE) {
        return (
            itemIntent === WishlistIntent.WANT_TO_TRADE || itemIntent === WishlistIntent.WTB_OR_WTT
        );
    }
    return itemIntent === filter;
}

export function filterAndSortWishlistRows(
    rows: readonly WishlistDisplayRow[],
    options: WishlistFilterOptions = {}
): WishlistDisplayRow[] {
    const searchLower = options.search?.trim().toLowerCase() ?? '';
    const filtered = rows.filter((row) => {
        if (
            searchLower &&
            !row.cardName.toLowerCase().includes(searchLower) &&
            !row.setName.toLowerCase().includes(searchLower) &&
            !(row.note && row.note.toLowerCase().includes(searchLower))
        ) {
            return false;
        }
        if (options.setId && options.setId !== 'ALL' && row.setId !== options.setId) {
            return false;
        }
        if (!matchesIntentFilter(row.intent, options.intent)) {
            return false;
        }
        if (options.dealsOnly && !row.isAtTarget) {
            return false;
        }
        return true;
    });

    const sortBy = options.sortBy ?? 'added';
    const sortOrder = options.sortOrder ?? (sortBy === 'name' || sortBy === 'targetDelta' ? 'asc' : 'desc');
    const dir = sortOrder === 'desc' ? -1 : 1;

    return [...filtered].sort((a, b) => {
        switch (sortBy) {
            case 'price': {
                if (a.marketPrice === null && b.marketPrice === null) return 0;
                if (a.marketPrice === null) return 1;
                if (b.marketPrice === null) return -1;
                return (a.marketPrice - b.marketPrice) * dir;
            }
            case 'targetDelta': {
                if (a.targetDelta === null && b.targetDelta === null) return 0;
                if (a.targetDelta === null) return 1;
                if (b.targetDelta === null) return -1;
                return (a.targetDelta - b.targetDelta) * dir;
            }
            case 'name':
                return a.cardName.localeCompare(b.cardName) * dir;
            case 'added':
            default:
                return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * dir;
        }
    });
}

export interface AcquireDefaults {
    variant: CardVariant;
    condition: CardCondition;
    gradingCompany: GradingCompany | null;
    grade: string | null;
    purchasePrice: number;
}

/**
 * Builds pre-filled Add-to-Collection defaults when converting a WishlistItem via "Got It!".
 */
export function buildAcquireDefaultsFromWishlistItem(
    item: {
        cardId: string;
        desiredVariant?: CardVariant | null;
        desiredCondition?: CardCondition | null;
        desiredGradingCompany?: GradingCompany | null;
        desiredGrade?: string | null;
        targetPrice?: number | null;
    },
    card: CardVariantCapabilities | null | undefined,
    cardVariants: CardPrices | null | undefined,
    fallbackRawPrice?: number | null
): AcquireDefaults {
    const available = getAvailableCardVariants(card);
    const variant =
        item.desiredVariant && available.includes(item.desiredVariant)
            ? item.desiredVariant
            : available[0];

    const condition = item.desiredCondition ?? CardCondition.nearMint;

    if (condition === CardCondition.graded) {
        const gradingCompany = item.desiredGradingCompany ?? GradingCompany.PSA;
        const grade =
            item.desiredGrade && isValidGrade(gradingCompany, item.desiredGrade)
                ? item.desiredGrade
                : DEFAULT_GRADE;
        return {
            variant,
            condition,
            gradingCompany,
            grade,
            purchasePrice: item.targetPrice ?? 0
        };
    }

    const marketPrice = resolveVariantRawPrice(variant, cardVariants, fallbackRawPrice);
    return {
        variant,
        condition: CardCondition.nearMint,
        gradingCompany: null,
        grade: null,
        purchasePrice: marketPrice ?? item.targetPrice ?? 0
    };
}

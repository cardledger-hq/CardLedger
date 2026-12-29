import {
    CardCondition,
    CardVariant,
    GradingCompany,
    TradeStatus
} from '@/prisma/generated/enums';

export type TradeMatchQuality = 'exact' | 'different_spec';

export interface WantSpecLike {
    desiredVariant?: CardVariant | null;
    desiredCondition?: CardCondition | null;
    desiredGradingCompany?: GradingCompany | null;
    desiredGrade?: string | null;
}

export interface OwnedCopyLike {
    id: string;
    cardId: string;
    variant?: CardVariant | null;
    condition?: CardCondition | null;
    gradingCompany?: GradingCompany | null;
    grade?: string | null;
    tradeStatus?: TradeStatus | null;
    deletedAt?: Date | string | null;
}

export interface ViewerWishlistItemLike extends WantSpecLike {
    id: string;
    cardId: string;
    deletedAt?: Date | string | null;
}

export interface PublicWishlistMatchTarget extends WantSpecLike {
    id: string;
    cardId: string;
}

export interface PublicTradeMatchTarget {
    id: string;
    cardId: string;
    variant?: CardVariant | null;
    condition?: CardCondition | null;
    gradingCompany?: GradingCompany | null;
    grade?: string | null;
    tradeStatus: TradeStatus;
}

export interface PublicBinderSlotMatchTarget {
    id: string;
    cardId: string;
    isChase: boolean;
    variant?: CardVariant | null;
    condition?: CardCondition | null;
    gradingCompany?: GradingCompany | null;
    grade?: string | null;
    tradeStatus: TradeStatus;
}

export interface WishlistCardMatch {
    quality: TradeMatchQuality;
    ownedCount: number;
    forTradeOrSaleCount: number;
}

export interface TradeCardMatch {
    quality: TradeMatchQuality;
    matchedWishlistCount: number;
}

export interface WishlistTradeMatchResult {
    byItemId: Map<string, WishlistCardMatch>;
    matchedItemCount: number;
    uniqueMatchedCardCount: number;
    exactMatchCount: number;
    forTradeOrSaleMatchCount: number;
}

export interface TradeListMatchResult {
    byItemId: Map<string, TradeCardMatch>;
    matchedItemCount: number;
    uniqueMatchedCardCount: number;
    exactMatchCount: number;
}

export interface BinderTradeMatchResult {
    /** Their FT/FS owned cards in this binder that appear on the viewer's wishlist. */
    wantMatchesBySlotId: Map<string, TradeCardMatch>;
    /** Their unowned Chase Slots in this binder that the viewer owns in their collection. */
    haveMatchesBySlotId: Map<string, WishlistCardMatch>;
    wantMatchCount: number;
    wantExactMatchCount: number;
    haveMatchCount: number;
    haveExactMatchCount: number;
    haveForTradeOrSaleCount: number;
    totalMatchedSlotCount: number;
}

function isAvailableForTradeOrSale(status: TradeStatus | null | undefined): boolean {
    return (
        status === TradeStatus.FOR_TRADE ||
        status === TradeStatus.FOR_SALE ||
        status === TradeStatus.FOR_TRADE_OR_SALE
    );
}

/**
 * Compares a wishlist/chase desired specification against an owned card copy.
 * Null desired fields act as wildcards ("Any"). Returns `'exact'` when every
 * specified desired field matches the owned copy, otherwise `'different_spec'`.
 */
export function evaluateSpecMatch(
    want: WantSpecLike,
    owned: Pick<OwnedCopyLike, 'variant' | 'condition' | 'gradingCompany' | 'grade'>
): TradeMatchQuality {
    const ownedVariant = owned.variant ?? CardVariant.Normal;
    const ownedCondition = owned.condition ?? CardCondition.nearMint;

    if (want.desiredVariant && ownedVariant !== want.desiredVariant) {
        return 'different_spec';
    }

    if (want.desiredCondition && ownedCondition !== want.desiredCondition) {
        return 'different_spec';
    }

    if (want.desiredCondition === CardCondition.graded) {
        if (want.desiredGradingCompany && owned.gradingCompany !== want.desiredGradingCompany) {
            return 'different_spec';
        }
        const desiredGrade = want.desiredGrade?.trim().toLowerCase() ?? '';
        if (desiredGrade) {
            const ownedGrade = owned.grade?.trim().toLowerCase() ?? '';
            if (ownedGrade !== desiredGrade) {
                return 'different_spec';
            }
        }
    }

    return 'exact';
}

function groupTradeableOwnedByCardId<T extends OwnedCopyLike>(
    entries: readonly T[]
): Map<string, T[]> {
    const map = new Map<string, T[]>();
    for (const entry of entries) {
        if (entry.deletedAt != null) continue;
        if (!isAvailableForTradeOrSale(entry.tradeStatus)) continue;
        const list = map.get(entry.cardId);
        if (list) {
            list.push(entry);
        } else {
            map.set(entry.cardId, [entry]);
        }
    }
    return map;
}

function groupActiveWishlistByCardId<T extends ViewerWishlistItemLike>(
    items: readonly T[]
): Map<string, T[]> {
    const map = new Map<string, T[]>();
    for (const item of items) {
        if (item.deletedAt != null) continue;
        const list = map.get(item.cardId);
        if (list) {
            list.push(item);
        } else {
            map.set(item.cardId, [item]);
        }
    }
    return map;
}

function matchWantAgainstOwnedCopies(
    want: WantSpecLike,
    ownedCopies: readonly OwnedCopyLike[]
): WishlistCardMatch {
    let quality: TradeMatchQuality = 'different_spec';
    let forTradeOrSaleCount = 0;

    for (const copy of ownedCopies) {
        if (quality !== 'exact' && evaluateSpecMatch(want, copy) === 'exact') {
            quality = 'exact';
        }
        if (isAvailableForTradeOrSale(copy.tradeStatus)) {
            forTradeOrSaleCount += 1;
        }
    }

    return {
        quality,
        ownedCount: ownedCopies.length,
        forTradeOrSaleCount
    };
}

function matchOwnedCopyAgainstWants(
    copy: Pick<OwnedCopyLike, 'variant' | 'condition' | 'gradingCompany' | 'grade'>,
    wants: readonly WantSpecLike[]
): TradeCardMatch {
    let quality: TradeMatchQuality = 'different_spec';
    for (const want of wants) {
        if (evaluateSpecMatch(want, copy) === 'exact') {
            quality = 'exact';
            break;
        }
    }
    return {
        quality,
        matchedWishlistCount: wants.length
    };
}

/**
 * Zero-query client-side match on another collector's public Wishlist against
 * the signed-in visitor's local `collectionStore` (strictly copies marked
 * For Trade / For Sale; Personal Collection copies with `NONE` are ignored).
 */
export function computeWishlistTradeMatches(
    publicWishlistItems: readonly PublicWishlistMatchTarget[],
    viewerCollectionEntries: readonly OwnedCopyLike[]
): WishlistTradeMatchResult {
    const ownedByCard = groupTradeableOwnedByCardId(viewerCollectionEntries);
    const byItemId = new Map<string, WishlistCardMatch>();
    const uniqueMatchedCards = new Set<string>();
    let exactMatchCount = 0;
    let forTradeOrSaleMatchCount = 0;

    for (const item of publicWishlistItems) {
        const copies = ownedByCard.get(item.cardId);
        if (!copies || copies.length === 0) continue;

        const match = matchWantAgainstOwnedCopies(item, copies);
        byItemId.set(item.id, match);
        uniqueMatchedCards.add(item.cardId);
        if (match.quality === 'exact') exactMatchCount += 1;
        if (match.forTradeOrSaleCount > 0) forTradeOrSaleMatchCount += 1;
    }

    return {
        byItemId,
        matchedItemCount: byItemId.size,
        uniqueMatchedCardCount: uniqueMatchedCards.size,
        exactMatchCount,
        forTradeOrSaleMatchCount
    };
}

/**
 * Zero-query client-side match on another collector's public For Trade / Sale
 * list against the signed-in visitor's local `wishlistStore`.
 */
export function computeTradeListMatches(
    publicTradeItems: readonly PublicTradeMatchTarget[],
    viewerWishlistItems: readonly ViewerWishlistItemLike[]
): TradeListMatchResult {
    const wantsByCard = groupActiveWishlistByCardId(viewerWishlistItems);
    const byItemId = new Map<string, TradeCardMatch>();
    const uniqueMatchedCards = new Set<string>();
    let exactMatchCount = 0;

    for (const item of publicTradeItems) {
        if (!isAvailableForTradeOrSale(item.tradeStatus)) continue;
        const wants = wantsByCard.get(item.cardId);
        if (!wants || wants.length === 0) continue;

        const match = matchOwnedCopyAgainstWants(item, wants);
        byItemId.set(item.id, match);
        uniqueMatchedCards.add(item.cardId);
        if (match.quality === 'exact') exactMatchCount += 1;
    }

    return {
        byItemId,
        matchedItemCount: byItemId.size,
        uniqueMatchedCardCount: uniqueMatchedCards.size,
        exactMatchCount
    };
}

/**
 * Zero-query bidirectional client-side match on a public Binder:
 * - Their FT/FS owned cards matching the visitor's `wishlistStore`
 * - Their Chase Slots matching the visitor's FT/FS copies in `collectionStore`
 */
export function computeBinderTradeMatches(
    publicBinderSlots: readonly PublicBinderSlotMatchTarget[],
    viewerCollectionEntries: readonly OwnedCopyLike[],
    viewerWishlistItems: readonly ViewerWishlistItemLike[]
): BinderTradeMatchResult {
    const ownedByCard = groupTradeableOwnedByCardId(viewerCollectionEntries);
    const wantsByCard = groupActiveWishlistByCardId(viewerWishlistItems);

    const wantMatchesBySlotId = new Map<string, TradeCardMatch>();
    const haveMatchesBySlotId = new Map<string, WishlistCardMatch>();

    let wantExactMatchCount = 0;
    let haveExactMatchCount = 0;
    let haveForTradeOrSaleCount = 0;

    for (const slot of publicBinderSlots) {
        if (slot.isChase) {
            const copies = ownedByCard.get(slot.cardId);
            if (!copies || copies.length === 0) continue;

            const match = matchWantAgainstOwnedCopies(
                {
                    desiredVariant: slot.variant,
                    desiredCondition: slot.condition,
                    desiredGradingCompany: slot.gradingCompany,
                    desiredGrade: slot.grade
                },
                copies
            );
            haveMatchesBySlotId.set(slot.id, match);
            if (match.quality === 'exact') haveExactMatchCount += 1;
            if (match.forTradeOrSaleCount > 0) haveForTradeOrSaleCount += 1;
        } else if (isAvailableForTradeOrSale(slot.tradeStatus)) {
            const wants = wantsByCard.get(slot.cardId);
            if (!wants || wants.length === 0) continue;

            const match = matchOwnedCopyAgainstWants(slot, wants);
            wantMatchesBySlotId.set(slot.id, match);
            if (match.quality === 'exact') wantExactMatchCount += 1;
        }
    }

    return {
        wantMatchesBySlotId,
        haveMatchesBySlotId,
        wantMatchCount: wantMatchesBySlotId.size,
        wantExactMatchCount,
        haveMatchCount: haveMatchesBySlotId.size,
        haveExactMatchCount,
        haveForTradeOrSaleCount,
        totalMatchedSlotCount: wantMatchesBySlotId.size + haveMatchesBySlotId.size
    };
}

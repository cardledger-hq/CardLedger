import uFuzzy from '@leeoniya/ufuzzy';
import { NormalizedCard } from '@/src/shared-types/card-index';

/**
 * Shared uFuzzy options used across CardLedger's local catalog & set pickers:
 * single-error typo tolerance (`intraMode: 1`) + starts-with / shortest-match relevance sort.
 */
export const CARD_UFUZZY_OPTIONS: uFuzzy.Options = {
    intraMode: 1,
    intraChars: '[a-z0-9]',
    sort: (info, haystack) => {
        const { idx, start } = info;
        const order = new Array<number>(idx.length);
        for (let i = 0; i < idx.length; i++) order[i] = i;

        order.sort((a, b) => {
            if (start[a] !== start[b]) {
                return start[a] - start[b];
            }
            return haystack[idx[a]].length - haystack[idx[b]].length;
        });

        return order;
    }
};

export function runUfuzzySearch<T>(
    ufInstance: uFuzzy,
    haystack: string[],
    items: readonly T[],
    query: string
): T[] {
    const [idxs, info, order] = ufInstance.search(haystack, query);
    const matched: T[] = [];

    if (order && info) {
        for (let i = 0; i < order.length; i++) {
            const item = items[info.idx[order[i]]];
            if (item !== undefined) matched.push(item);
        }
    } else if (idxs) {
        for (let i = 0; i < idxs.length; i++) {
            const item = items[idxs[i]];
            if (item !== undefined) matched.push(item);
        }
    }

    return matched;
}

export interface CatalogSearchCardResult {
    id: string;
    name: string;
    setName: string;
    number: string;
    imageKey: string;
}

export interface SearchCatalogCardsParams {
    query: string;
    setId: string;
    /** When false, returns `[]` if both `query` is empty and `setId === 'ALL'`. */
    allowEmpty?: boolean;
    cardMap: Map<string, NormalizedCard>;
    cards?: readonly NormalizedCard[];
    names: readonly string[];
    sets: readonly { id: string; name: string }[];
    setIndex?: Map<string, Set<string>>;
    ufInstance?: uFuzzy | null;
    searchHaystack?: string[];
}

/**
 * Shared local card search across the 22k+ RAM index (used by Binder Catalog,
 * Custom Cover Art picker, and future Profile Card-Art Avatar picker).
 * Uses `uFuzzy` when text is entered and `setIndex` for O(set size) set filtering.
 */
export function searchCatalogCards({
    query,
    setId,
    allowEmpty = true,
    cardMap,
    cards,
    names,
    sets,
    setIndex,
    ufInstance,
    searchHaystack
}: SearchCatalogCardsParams): CatalogSearchCardResult[] {
    const rawQuery = query.trim();
    const lowerQuery = rawQuery.toLowerCase();
    if (!allowEmpty && !rawQuery && setId === 'ALL') {
        return [];
    }

    const results: CatalogSearchCardResult[] = [];

    const toResult = (card: NormalizedCard): CatalogSearchCardResult | null => {
        const setInfo = sets[card.s];
        const cardSetId = setInfo?.id ?? '';
        if (setId !== 'ALL' && cardSetId !== setId) {
            return null;
        }
        return {
            id: card.id,
            name: names[card.n] ?? card.id,
            setName: setInfo?.name ?? '',
            number: card.num,
            imageKey: card.img ?? `cards/${card.id}`
        };
    };

    if (rawQuery && ufInstance && searchHaystack && searchHaystack.length > 0 && cards?.length) {
        const matched = runUfuzzySearch(ufInstance, searchHaystack, cards, rawQuery);
        for (const card of matched) {
            const item = toResult(card);
            if (item) results.push(item);
        }
        return results;
    }

    const pushIfMatch = (card: NormalizedCard) => {
        const item = toResult(card);
        if (!item) return;
        if (
            lowerQuery &&
            !item.name.toLowerCase().includes(lowerQuery) &&
            !item.setName.toLowerCase().includes(lowerQuery) &&
            !item.number.toLowerCase().includes(lowerQuery) &&
            !item.id.toLowerCase().includes(lowerQuery)
        ) {
            return;
        }
        results.push(item);
    };

    const indexedSetCardIds = setId !== 'ALL' ? setIndex?.get(setId) : undefined;
    if (indexedSetCardIds && indexedSetCardIds.size > 0) {
        for (const cardId of indexedSetCardIds) {
            const card = cardMap.get(cardId);
            if (card) pushIfMatch(card);
        }
    } else {
        for (const card of cardMap.values()) {
            pushIfMatch(card);
        }
    }

    return results;
}

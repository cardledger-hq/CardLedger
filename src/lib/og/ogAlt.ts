/**
 * Builds concise, natural-language alt text describing what is visually
 * pictured in 1200x630 CardLedger OG previews (surfaced by Discord's ALT
 * badge, X/Twitter ALT overlays, and screen readers).
 */

export function formatCardListSnippet(cardNames: readonly string[]): string | null {
    const unique: string[] = [];
    const seen = new Set<string>();
    for (const raw of cardNames) {
        const clean = raw.replace(/\s+/g, ' ').trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        unique.push(clean);
        if (unique.length === 4) break;
    }

    if (unique.length === 0) return null;
    if (unique.length === 1) return unique[0];
    if (unique.length === 2) return `${unique[0]} and ${unique[1]}`;
    return `${unique.slice(0, -1).join(', ')}, and ${unique[unique.length - 1]}`;
}

export function buildBinderOgAlt(params: {
    binderName: string;
    displayUsername: string;
    cols: number;
    rows: number;
    totalSlots: number;
    completionPercent: number | null;
    hasCustomCover: boolean;
    previewCardNames: readonly string[];
}): string {
    const cardLabel = `${params.totalSlots} ${params.totalSlots === 1 ? 'card' : 'cards'}`;
    const completionClause =
        params.completionPercent !== null ? `, ${params.completionPercent}% complete` : '';
    const cardList = formatCardListSnippet(params.previewCardNames);

    let visualClause = '';
    if (params.hasCustomCover) {
        visualClause = ', featuring custom cover artwork';
    } else if (cardList) {
        visualClause = `, showing ${cardList}`;
    } else if (params.totalSlots === 0) {
        visualClause = ', currently empty';
    }

    return `Preview of "${params.binderName}" binder by @${params.displayUsername} — ${cardLabel} in a ${params.cols}×${params.rows} spread${completionClause}${visualClause}.`;
}

export function buildProfileOgAlt(params: {
    displayUsername: string;
    publicBinderCount: number;
    tradeItemCount: number | null;
    wishlistItemCount: number | null;
    previewCardNames: readonly string[];
}): string {
    const parts: string[] = [
        `${params.publicBinderCount} public ${params.publicBinderCount === 1 ? 'binder' : 'binders'}`
    ];
    if (params.tradeItemCount !== null && params.tradeItemCount > 0) {
        parts.push(`${params.tradeItemCount} for trade or sale`);
    }
    if (params.wishlistItemCount !== null && params.wishlistItemCount > 0) {
        parts.push(`${params.wishlistItemCount} on wishlist`);
    }

    const cardList = formatCardListSnippet(params.previewCardNames);
    const visualClause = cardList ? `, showing ${cardList}` : '';

    return `Collector profile preview for @${params.displayUsername} — ${parts.join(', ')}${visualClause}.`;
}

export function buildWishlistOgAlt(params: {
    displayUsername: string;
    totalCount: number;
    wtbCount: number;
    wttCount: number;
    previewCardNames: readonly string[];
}): string {
    const cardLabel = `${params.totalCount} ${params.totalCount === 1 ? 'card' : 'cards'}`;
    const intentParts: string[] = [];
    if (params.wtbCount > 0) intentParts.push(`${params.wtbCount} want to buy`);
    if (params.wttCount > 0) intentParts.push(`${params.wttCount} want to trade`);
    const intentClause = intentParts.length > 0 ? ` (${intentParts.join(', ')})` : '';
    const cardList = formatCardListSnippet(params.previewCardNames);
    const visualClause = cardList ? `, showing ${cardList}` : '';

    return `Wishlist preview for @${params.displayUsername} — ${cardLabel}${intentClause}${visualClause}.`;
}

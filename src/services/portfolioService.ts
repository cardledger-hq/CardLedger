import { prisma } from '../lib/prisma';
import { cacheTag, cacheLife } from 'next/cache';
import { CardCondition, CardVariant } from '@/prisma/generated/client';

type PriceRow = {
    cardId: string;
    timestamp: string;
    tcgNearMint: number | null; // Base Price
    tcgNormal: number | null;
    tcgHolo: number | null;
    tcgReverse: number | null;
    tcgFirstEdition: number | null;
};

// Intentionally separate from shared-types' resolveEntryMarketValue /
// resolveVariantRawPrice (D4 semantic split): price-history rows fall back
// only to tcgNearMint and then to 0 — chart series need concrete numbers —
// while the shared resolvers walk the full variant chain and end in
// fallbackRawPrice / null.
function getPriceForVariant(row: PriceRow, variant: CardVariant) {
    let specificPrice: number | null = null;

    switch (variant) {
        case 'Normal':
            specificPrice = row.tcgNormal;
            break;
        case 'Holo':
            specificPrice = row.tcgHolo;
            break;
        case 'Reverse':
            specificPrice = row.tcgReverse;
            break;
        case 'FirstEdition':
            specificPrice = row.tcgFirstEdition;
            break;
    }
    // Fall back to tcgNearMint price value
    return specificPrice ?? row.tcgNearMint ?? 0;
}

// Complete price history of crds
export async function getCachedBulkPriceHistory(cardIds: string[]) {
    'use cache';
    cacheTag('portfolio-prices');
    cacheLife('days');

    const history = await prisma.priceHistory.findMany({
        where: {
            cardId: { in: cardIds }
        },
        orderBy: { timestamp: 'asc' },
        select: {
            cardId: true,
            timestamp: true,
            tcgNearMint: true,
            tcgNormal: true,
            tcgHolo: true,
            tcgReverse: true,
            tcgFirstEdition: true
        }
    });

    return history.map((row) => ({
        cardId: row.cardId,
        timestamp: row.timestamp.toISOString().split('T')[0],
        tcgNearMint: row.tcgNearMint ? Math.round(row.tcgNearMint.toNumber() * 100) / 100 : null,
        tcgNormal: row.tcgNormal ? Math.round(row.tcgNormal.toNumber() * 100) / 100 : null,
        tcgHolo: row.tcgHolo ? Math.round(row.tcgHolo.toNumber() * 100) / 100 : null,
        tcgReverse: row.tcgReverse ? Math.round(row.tcgReverse.toNumber() * 100) / 100 : null,
        tcgFirstEdition: row.tcgFirstEdition ? Math.round(row.tcgFirstEdition.toNumber() * 100) / 100 : null
    }));
}

export type PortfolioChartPoint = {
    date: string;
    price: number;
    costBasis: number;
};

export type PublicPortfolioChartPoint = {
    date: string;
    price: number;
    costBasis?: number;
};

export type GetPortfolioValueOptions = {
    includeCostBasis?: boolean;
    /** IANA timezone for chart day bucketing (defaults to UTC). */
    timeZone?: string;
};

/**
 * Calendar day key ('YYYY-MM-DD') for an instant in a given IANA timezone.
 * Chart series are bucketed on the requester's local day so the "today" point
 * matches their calendar — UTC bucketing shifted late-evening purchases into
 * tomorrow. (audit G12/bucketing)
 */
export function localDayKey(instant: Date, timeZone: string): string {
    try {
        return new Intl.DateTimeFormat('en-CA', {
            timeZone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).format(instant);
    } catch {
        return instant.toISOString().split('T')[0];
    }
}

export async function getPortfolioValue(
    userId: string,
    options?: { includeCostBasis?: true; timeZone?: string }
): Promise<PortfolioChartPoint[]>;
export async function getPortfolioValue(
    userId: string,
    options: { includeCostBasis: false }
): Promise<PublicPortfolioChartPoint[]>;
export async function getPortfolioValue(
    userId: string,
    options?: GetPortfolioValueOptions
): Promise<PublicPortfolioChartPoint[]>;
export async function getPortfolioValue(
    userId: string,
    options?: GetPortfolioValueOptions
): Promise<PublicPortfolioChartPoint[]> {
    const includeCostBasis = options?.includeCostBasis ?? true;

    const collection = await prisma.collectionEntry.findMany({
        where: { userId, deletedAt: null },
        select: includeCostBasis
            ? {
                  cardId: true,
                  createdAt: true,
                  purchasePrice: true,
                  variant: true,
                  condition: true,
                  customMarketValue: true
              }
            : {
                  cardId: true,
                  createdAt: true,
                  variant: true,
                  condition: true,
                  customMarketValue: true
              }
    });
    if (collection.length === 0) return [];

    // Separate raw nearMint entries from graded slabs.
    // Graded slabs with customMarketValue are plotted flat at their custom estimate.
    // Unpriced graded slabs (customMarketValue === null) are excluded from both
    // market value and cost basis so they never produce artificial losses.
    const rawEntries = collection.filter((c) => c.condition !== CardCondition.graded);
    const pricedGradedEntries = collection.filter(
        (c) =>
            c.condition === CardCondition.graded &&
            c.customMarketValue !== null &&
            c.customMarketValue !== undefined
    );

    if (rawEntries.length === 0 && pricedGradedEntries.length === 0) {
        return [];
    }

    const distinctRawCardIds = Array.from(new Set(rawEntries.map((c) => c.cardId)));
    const rawHistory =
        distinctRawCardIds.length > 0 ? await getCachedBulkPriceHistory(distinctRawCardIds) : [];

    // Bucket the series on the requester's local calendar day: market
    // snapshots carry UTC day keys, mapped into the same local-day space so
    // comparisons stay consistent. (audit G12/bucketing)
    const tz = options?.timeZone ?? 'UTC';
    // Day-label snapshots ('YYYY-MM-DD') anchor at UTC day start so the
    // in-progress day's snapshot lands on the viewer's own today instead of a
    // future point; real instant timestamps pass through unchanged.
    const dayKeyOfUtcDay = (ts: string | Date) =>
        localDayKey(
            new Date(typeof ts === 'string' ? `${ts}T00:00:00.000Z` : ts),
            tz
        );
    const dateSet = new Set(rawHistory.map((h) => dayKeyOfUtcDay(h.timestamp)));
    // Always plot through today: a copy added since the last market snapshot
    // must appear in the chart immediately (at its last known price) instead of
    // waiting for the next daily market job.
    dateSet.add(localDayKey(new Date(), tz));
    if (pricedGradedEntries.length > 0 && rawHistory.length === 0) {
        for (const entry of pricedGradedEntries) {
            dateSet.add(localDayKey(entry.createdAt, tz));
        }
    }
    const allDates = Array.from(dateSet).sort();

    const priceLookup = new Map<string, Map<string, PriceRow>>();
    for (const h of rawHistory) {
        if (!priceLookup.has(h.cardId)) {
            priceLookup.set(h.cardId, new Map());
        }
        // Later snapshots overwrite earlier ones when both map to the same
        // local day — iteration order preserves recency.
        priceLookup.get(h.cardId)!.set(dayKeyOfUtcDay(h.timestamp), h);
    }

    const chartData: PublicPortfolioChartPoint[] = [];
    const lastKnownPrices = new Map<string, number>();

    for (const date of allDates) {
        let dailyMarket = 0;
        let dailyCost = 0;

        for (const entry of rawEntries) {
            const purchaseDate = localDayKey(entry.createdAt, tz);
            const variant = entry.variant ?? CardVariant.Normal;
            const cacheKey = `${entry.cardId}:${variant}`;

            // "Last Known Price" cache per (cardId, variant)
            const cardPrices = priceLookup.get(entry.cardId);
            const todaysPriceRow = cardPrices?.get(date);

            if (todaysPriceRow) {
                const price = getPriceForVariant(todaysPriceRow, variant);
                lastKnownPrices.set(cacheKey, price);
            }

            // Only count towards portfolio total if we owned it on this date
            if (date < purchaseDate) continue;

            if (includeCostBasis && 'purchasePrice' in entry) {
                dailyCost += Number(entry.purchasePrice);
            }
            dailyMarket += lastKnownPrices.get(cacheKey) || 0;
        }

        for (const entry of pricedGradedEntries) {
            const purchaseDate = localDayKey(entry.createdAt, tz);
            if (date < purchaseDate) continue;

            if (includeCostBasis && 'purchasePrice' in entry) {
                dailyCost += Number(entry.purchasePrice);
            }
            dailyMarket += Number(entry.customMarketValue);
        }

        if (includeCostBasis) {
            if (dailyCost > 0 || dailyMarket > 0) {
                chartData.push({
                    date,
                    price: Number(dailyMarket.toFixed(2)),
                    costBasis: Number(dailyCost.toFixed(2))
                });
            }
        } else if (dailyMarket > 0) {
            chartData.push({
                date,
                price: Number(dailyMarket.toFixed(2))
            });
        }
    }
    return chartData;
}

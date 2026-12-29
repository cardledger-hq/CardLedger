import type { Decimal } from '@prisma/client/runtime/client';
import type { CardPrices } from '@/src/shared-types/price-api';

export function toRoundedCurrency(val: Decimal | number | null | undefined): number | null {
    if (val === null || val === undefined) return null;
    const num = Number(val);
    return Number.isFinite(num) ? Math.round(num * 100) / 100 : null;
}

export function toNullableRawPrice(val: Decimal | number | null | undefined): number | null {
    if (val === null || val === undefined) return null;
    const num = Number(val);
    return Number.isFinite(num) ? num : null;
}

export interface RawMarketStatsRow {
    tcgNearMintLatest: Decimal | null;
    tcgNormalLatest: Decimal | null;
    tcgHoloLatest: Decimal | null;
    tcgReverseLatest: Decimal | null;
    tcgFirstEditionLatest: Decimal | null;
}

export function mapMarketStats(stats: RawMarketStatsRow | null | undefined): CardPrices | null {
    if (!stats) return null;
    return {
        tcgNearMint: toRoundedCurrency(stats.tcgNearMintLatest),
        tcgNormal: toRoundedCurrency(stats.tcgNormalLatest),
        tcgHolo: toRoundedCurrency(stats.tcgHoloLatest),
        tcgReverse: toRoundedCurrency(stats.tcgReverseLatest),
        tcgFirstEdition: toRoundedCurrency(stats.tcgFirstEditionLatest)
    };
}

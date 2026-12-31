import type {
    CardCondition,
    CardVariant,
    GradingCompany,
    TradeStatus
} from '@/prisma/generated/enums';
import type { CollectionEntryDetailItem } from './CollectionEntryDetailModal';

/**
 * Row shape shared by `PublicTradeEntry`, `PublicPortfolioHolding` and
 * `PublicShowcaseCardItem` (showcase rows pass `id: collectionEntryId`).
 */
export interface DetailItemSource {
    id: string;
    cardId: string;
    cardName: string;
    cardNumber: string;
    setName: string;
    imageKey: string | null;
    variant: CardVariant;
    condition: CardCondition;
    gradingCompany: GradingCompany | null;
    grade: string | null;
    tradeStatus: TradeStatus;
    askingPrice: number | null;
    marketValue: number | null;
    tradeNote?: string | null;
    acquiredAt?: string | null;
    updatedAt?: string | null;
    highlightRank?: number | null;
    availableVariants?: CardVariant[];
    section?: string;
}

export function toDetailItem(
    row: DetailItemSource,
    extras?: Partial<CollectionEntryDetailItem>
): CollectionEntryDetailItem {
    return {
        id: row.id,
        cardId: row.cardId,
        cardName: row.cardName,
        setName: row.setName,
        cardNumber: row.cardNumber,
        imageKey: row.imageKey,
        variant: row.variant,
        condition: row.condition,
        gradingCompany: row.gradingCompany,
        grade: row.grade,
        tradeStatus: row.tradeStatus,
        askingPrice: row.askingPrice,
        tradeNote: row.tradeNote ?? null,
        marketPrice: row.marketValue,
        acquiredAt: row.acquiredAt ?? null,
        updatedAt: row.updatedAt ?? null,
        highlightRank: row.highlightRank ?? null,
        availableVariants: row.availableVariants,
        ...extras
    };
}

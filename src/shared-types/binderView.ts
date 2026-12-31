import { format } from 'date-fns';
import {
    CardCondition,
    CardVariant,
    GradingCompany,
    TradeStatus
} from '@/prisma/generated/enums';
import { CardPrices } from './price-api';
import { BinderColor, getSlotCoordinates, getSlotIndexFromCoordinates } from './binder';
import { resolveEntryMarketValue } from './grading';

/** Default dimensions when creating a new binder (4×3 = 12 pockets per page). */
export const DEFAULT_NEW_BINDER_COLS = 4;
export const DEFAULT_NEW_BINDER_ROWS = 3;

export interface BinderColorStyle {
    label: string;
    spineBg: string;
    swatchBg: string;
    dotBg: string;
    coverBorder: string;
    coverBg: string;
}

export const BINDER_COLOR_STYLES: Record<BinderColor, BinderColorStyle> = {
    slate: {
        label: 'Slate',
        spineBg: 'bg-zinc-500 dark:bg-zinc-400',
        swatchBg: 'bg-zinc-500',
        dotBg: 'bg-zinc-500',
        coverBorder: 'border-zinc-500/40 dark:border-zinc-400/30',
        coverBg: 'bg-zinc-500/[0.04] dark:bg-zinc-900/35'
    },
    fire: {
        label: 'Fire',
        spineBg: 'bg-orange-500',
        swatchBg: 'bg-orange-500',
        dotBg: 'bg-orange-500',
        coverBorder: 'border-orange-500/45 dark:border-orange-400/35',
        coverBg: 'bg-orange-500/[0.04] dark:bg-orange-950/20'
    },
    water: {
        label: 'Water',
        spineBg: 'bg-sky-500',
        swatchBg: 'bg-sky-500',
        dotBg: 'bg-sky-500',
        coverBorder: 'border-sky-500/45 dark:border-sky-400/35',
        coverBg: 'bg-sky-500/[0.04] dark:bg-sky-950/20'
    },
    grass: {
        label: 'Grass',
        spineBg: 'bg-emerald-500',
        swatchBg: 'bg-emerald-500',
        dotBg: 'bg-emerald-500',
        coverBorder: 'border-emerald-500/45 dark:border-emerald-400/35',
        coverBg: 'bg-emerald-500/[0.04] dark:bg-emerald-950/20'
    },
    lightning: {
        label: 'Lightning',
        spineBg: 'bg-amber-400',
        swatchBg: 'bg-amber-400',
        dotBg: 'bg-amber-400',
        coverBorder: 'border-amber-400/50 dark:border-amber-400/35',
        coverBg: 'bg-amber-400/[0.05] dark:bg-amber-950/20'
    },
    psychic: {
        label: 'Psychic',
        spineBg: 'bg-purple-500',
        swatchBg: 'bg-purple-500',
        dotBg: 'bg-purple-500',
        coverBorder: 'border-purple-500/45 dark:border-purple-400/35',
        coverBg: 'bg-purple-500/[0.04] dark:bg-purple-950/20'
    },
    fighting: {
        label: 'Fighting',
        spineBg: 'bg-amber-700',
        swatchBg: 'bg-amber-700',
        dotBg: 'bg-amber-700',
        coverBorder: 'border-amber-700/45 dark:border-amber-600/35',
        coverBg: 'bg-amber-700/[0.05] dark:bg-amber-950/25'
    },
    darkness: {
        label: 'Darkness',
        spineBg: 'bg-zinc-800 dark:bg-zinc-200',
        swatchBg: 'bg-zinc-800',
        dotBg: 'bg-zinc-700 dark:bg-zinc-300',
        coverBorder: 'border-zinc-700/50 dark:border-zinc-400/35',
        coverBg: 'bg-zinc-900/[0.05] dark:bg-zinc-950/50'
    },
    metal: {
        label: 'Metal',
        spineBg: 'bg-slate-400',
        swatchBg: 'bg-slate-400',
        dotBg: 'bg-slate-400',
        coverBorder: 'border-slate-400/50 dark:border-slate-400/35',
        coverBg: 'bg-slate-400/[0.05] dark:bg-slate-900/30'
    },
    dragon: {
        label: 'Dragon',
        spineBg: 'bg-indigo-500',
        swatchBg: 'bg-indigo-500',
        dotBg: 'bg-indigo-500',
        coverBorder: 'border-indigo-500/45 dark:border-indigo-400/35',
        coverBg: 'bg-indigo-500/[0.04] dark:bg-indigo-950/20'
    },
    gold: {
        label: 'Gold',
        spineBg: 'bg-yellow-500',
        swatchBg: 'bg-yellow-500',
        dotBg: 'bg-yellow-500',
        coverBorder: 'border-yellow-500/50 dark:border-yellow-400/35',
        coverBg: 'bg-yellow-500/[0.05] dark:bg-yellow-950/20'
    }
};

export const BINDER_COLOR_HEX: Record<BinderColor, string> = {
    slate: '#71717a',
    fire: '#f97316',
    water: '#0ea5e9',
    grass: '#10b981',
    lightning: '#fbbf24',
    psychic: '#a855f7',
    fighting: '#b45309',
    darkness: '#27272a',
    metal: '#94a3b8',
    dragon: '#6366f1',
    gold: '#eab308'
};

export function resolveBinderColorHex(color: string | null | undefined): string {
    if (color && color in BINDER_COLOR_HEX) {
        return BINDER_COLOR_HEX[color as BinderColor];
    }
    return BINDER_COLOR_HEX.slate;
}

export function resolveBinderColorStyle(color: string | null | undefined): BinderColorStyle {
    if (color && color in BINDER_COLOR_STYLES) {
        return BINDER_COLOR_STYLES[color as BinderColor];
    }
    return BINDER_COLOR_STYLES.slate;
}

export interface BinderCatalogCardMeta {
    id: string;
    name: string;
    setId: string;
    setName: string;
    number: string;
    printedTotal: number;
    imageKey: string | null;
}

export interface BinderCatalogCardLookup {
    getCard: (cardId: string) => BinderCatalogCardMeta | undefined;
    getPrices: (cardId: string) => CardPrices | null | undefined;
}

export interface BinderEntryLike {
    id: string;
    binderId: string;
    slotIndex: number;
    collectionEntryId: string | null;
    cardId: string | null;
    desiredVariant: CardVariant | null;
    desiredCondition: CardCondition | null;
    desiredGradingCompany: GradingCompany | null;
    desiredGrade: string | null;
    note: string | null;
}

export interface CollectionEntryLike {
    id: string;
    cardId: string;
    variant: CardVariant | null;
    condition?: CardCondition | null;
    gradingCompany?: GradingCompany | null;
    grade?: string | null;
    customMarketValue?: number | null;
    purchasePrice: number;
    tradeStatus?: TradeStatus | null;
    askingPrice?: number | null;
    tradeNote?: string | null;
    createdAt?: Date | string | null;
}

export interface ResolvedBinderSlot {
    id: string;
    binderId: string;
    slotIndex: number;
    isChase: boolean;
    collectionEntryId: string | null;
    cardId: string;
    cardName: string;
    setId: string;
    setName: string;
    cardNumber: string;
    printedTotal: number;
    imageKey: string | null;
    variant: CardVariant | null;
    condition: CardCondition | null;
    gradingCompany: GradingCompany | null;
    grade: string | null;
    tradeStatus: TradeStatus;
    askingPrice: number | null;
    tradeNote: string | null;
    purchasePrice: number | null;
    /** Raw market value or custom slab estimate; always `null` for chase slots and unpriced slabs. */
    marketPrice: number | null;
    /** Acquisition timestamp of the linked CollectionEntry; `null` for chase slots. */
    acquiredAt: Date | null;
    note: string | null;
}

function normalizeOptionalDate(raw: Date | string | null | undefined): Date | null {
    if (!raw) return null;
    const d = raw instanceof Date ? raw : new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Joins raw binder entries against owned `CollectionEntry` rows and the local
 * 21k card/market index, preserving honest valuations (chase slots & unpriced slabs = `null`).
 */
export function resolveBinderSlots(
    binderEntries: readonly BinderEntryLike[],
    collectionEntries: readonly CollectionEntryLike[],
    lookup: BinderCatalogCardLookup
): ResolvedBinderSlot[] {
    const collectionById = new Map(collectionEntries.map((c) => [c.id, c]));
    const resolved: ResolvedBinderSlot[] = [];

    for (const entry of binderEntries) {
        if (entry.collectionEntryId) {
            const owned = collectionById.get(entry.collectionEntryId);
            if (!owned) continue;

            const meta = lookup.getCard(owned.cardId);
            const prices = lookup.getPrices(owned.cardId);
            const condition = owned.condition ?? CardCondition.nearMint;
            const variant = owned.variant ?? CardVariant.Normal;
            const marketPrice = resolveEntryMarketValue(
                {
                    condition,
                    variant,
                    customMarketValue: owned.customMarketValue ?? null
                },
                prices
            );

            resolved.push({
                id: entry.id,
                binderId: entry.binderId,
                slotIndex: entry.slotIndex,
                isChase: false,
                collectionEntryId: owned.id,
                cardId: owned.cardId,
                cardName: meta?.name ?? owned.cardId,
                setId: meta?.setId ?? '',
                setName: meta?.setName ?? 'Unknown Set',
                cardNumber: meta?.number ?? '',
                printedTotal: meta?.printedTotal ?? 0,
                imageKey: meta?.imageKey ?? null,
                variant,
                condition,
                gradingCompany: owned.gradingCompany ?? null,
                grade: owned.grade ?? null,
                tradeStatus: owned.tradeStatus ?? TradeStatus.NONE,
                askingPrice: owned.askingPrice ?? null,
                tradeNote: owned.tradeNote ?? null,
                purchasePrice: Number(owned.purchasePrice),
                marketPrice,
                acquiredAt: normalizeOptionalDate(owned.createdAt),
                note: entry.note
            });
            continue;
        }

        if (entry.cardId) {
            const meta = lookup.getCard(entry.cardId);
            resolved.push({
                id: entry.id,
                binderId: entry.binderId,
                slotIndex: entry.slotIndex,
                isChase: true,
                collectionEntryId: null,
                cardId: entry.cardId,
                cardName: meta?.name ?? entry.cardId,
                setId: meta?.setId ?? '',
                setName: meta?.setName ?? 'Unknown Set',
                cardNumber: meta?.number ?? '',
                printedTotal: meta?.printedTotal ?? 0,
                imageKey: meta?.imageKey ?? null,
                variant: entry.desiredVariant,
                condition: entry.desiredCondition,
                gradingCompany: entry.desiredGradingCompany,
                grade: entry.desiredGrade,
                tradeStatus: TradeStatus.NONE,
                askingPrice: null,
                tradeNote: null,
                purchasePrice: null,
                marketPrice: null,
                acquiredAt: null,
                note: entry.note
            });
        }
    }

    return resolved.sort((a, b) => a.slotIndex - b.slotIndex);
}

export interface BinderSummary {
    totalSlots: number;
    ownedCount: number;
    chaseCount: number;
    /** Rounded 0..100 when chase slots exist; `null` when binder has no chase slots. */
    completionPercent: number | null;
    totalMarketValue: number;
    unpricedGradedCount: number;
}

/** Minimal slot shape needed to roll up binder summary stats. */
export interface BinderSummarySlot {
    isChase: boolean;
    marketPrice: number | null;
    condition: CardCondition | null;
    /**
     * Un-rounded market value. Summary totals accumulate this when present so
     * per-slot display rounding of `marketPrice` cannot drift the aggregate.
     */
    rawMarketPrice?: number | null;
}

export function computeBinderSummary(slots: readonly BinderSummarySlot[]): BinderSummary {
    let ownedCount = 0;
    let chaseCount = 0;
    let totalMarketValue = 0;
    let unpricedGradedCount = 0;

    for (const slot of slots) {
        if (slot.isChase) {
            chaseCount += 1;
            continue;
        }
        ownedCount += 1;
        if (slot.marketPrice !== null && Number.isFinite(slot.marketPrice)) {
            totalMarketValue += slot.rawMarketPrice ?? slot.marketPrice;
        } else if (slot.condition === CardCondition.graded) {
            unpricedGradedCount += 1;
        }
    }

    const totalSlots = ownedCount + chaseCount;
    const completionPercent =
        chaseCount > 0 && totalSlots > 0 ? Math.round((ownedCount / totalSlots) * 100) : null;

    return {
        totalSlots,
        ownedCount,
        chaseCount,
        completionPercent,
        totalMarketValue,
        unpricedGradedCount
    };
}

export function getBinderPageCount(
    entries: readonly { slotIndex: number }[],
    cols: number,
    rows: number,
    requestedMinPages = 0,
    minPages = 1
): number {
    let maxOccupiedPage = -1;
    for (const entry of entries) {
        const { page } = getSlotCoordinates(entry.slotIndex, cols, rows);
        if (page > maxOccupiedPage) maxOccupiedPage = page;
    }
    const basePages = maxOccupiedPage >= 0 ? maxOccupiedPage + 1 : 1;
    return Math.max(minPages, basePages, Math.max(0, requestedMinPages));
}

/** A slot is "graded" only when it is an owned copy with both company and grade set. */
export function isGradedSlot(slot: {
    isChase: boolean;
    condition: CardCondition | null;
    gradingCompany: GradingCompany | null;
    grade: string | null;
}): boolean {
    return (
        !slot.isChase &&
        slot.condition === CardCondition.graded &&
        Boolean(slot.gradingCompany) &&
        Boolean(slot.grade)
    );
}

export interface BinderPaginationState {
    isTwoPageSpread: boolean;
    pageStep: number;
    displayTotalPages: number;
    maxStartPage: number;
    safeStartPage: number;
    rightPageIndex: number;
    isOnLastPage: boolean;
    minRequiredPages: number;
    canRemoveTrailingPage: boolean;
}

/**
 * Shared page-window math for the binder editor & public viewer pagination
 * stacks (spread mode steps two pages and always shows an even page count).
 */
export function computeBinderPagination(params: {
    entries: readonly { slotIndex: number }[];
    cols: number;
    rows: number;
    currentPage: number;
    isTwoPageSpread: boolean;
    requestedPages?: number;
}): BinderPaginationState {
    const { entries, cols, rows, currentPage, isTwoPageSpread, requestedPages = 0 } = params;
    const minPages = isTwoPageSpread ? 2 : 1;
    const basePages = getBinderPageCount(entries, cols, rows, 0, minPages);
    const minRequiredPages = isTwoPageSpread ? Math.ceil(basePages / 2) * 2 : basePages;
    const totalPages = getBinderPageCount(entries, cols, rows, requestedPages, minPages);
    const pageStep = isTwoPageSpread ? 2 : 1;
    const displayTotalPages = isTwoPageSpread ? Math.ceil(totalPages / 2) * 2 : totalPages;
    const maxStartPage = isTwoPageSpread
        ? Math.max(0, displayTotalPages - 2)
        : Math.max(0, displayTotalPages - 1);
    const safeStartPage = isTwoPageSpread
        ? Math.min(Math.floor(currentPage / 2) * 2, maxStartPage)
        : Math.min(currentPage, Math.max(0, displayTotalPages - 1));

    return {
        isTwoPageSpread,
        pageStep,
        displayTotalPages,
        maxStartPage,
        safeStartPage,
        rightPageIndex: safeStartPage + 1,
        isOnLastPage: safeStartPage >= maxStartPage,
        minRequiredPages,
        canRemoveTrailingPage: displayTotalPages > minRequiredPages
    };
}

export interface BinderPocketCell {
    slotIndex: number;
    row: number;
    col: number;
    entry: ResolvedBinderSlot | null;
}

export function buildBinderPageSlots(
    slots: readonly ResolvedBinderSlot[],
    pageIndex: number,
    cols: number,
    rows: number
): BinderPocketCell[] {
    const bySlot = new Map(slots.map((s) => [s.slotIndex, s]));
    const pockets: BinderPocketCell[] = [];

    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            const slotIndex = getSlotIndexFromCoordinates(pageIndex, row, col, cols, rows);
            pockets.push({
                slotIndex,
                row,
                col,
                entry: bySlot.get(slotIndex) ?? null
            });
        }
    }

    return pockets;
}

export function getBinderCoverPreviewCards<T extends { slotIndex: number }>(
    slots: readonly T[],
    limit = 4
): T[] {
    return [...slots].sort((a, b) => a.slotIndex - b.slotIndex).slice(0, limit);
}

export interface BinderPreviewCard {
    imageKey: string | null;
    isChase: boolean;
}

/** Raw binder-entry shape used to classify owned vs chase pockets for preview strips. */
export interface BinderPreviewEntryLike {
    collectionEntry: { deletedAt: Date | string | null; card: { imageKey: string | null } } | null;
    card: { imageKey: string | null } | null;
}

/** Classifies a raw binder entry into an owned/chase pocket, skipping soft-deleted copies. */
export function classifyBinderEntry(entry: BinderPreviewEntryLike): BinderPreviewCard | null {
    if (entry.collectionEntry && entry.collectionEntry.deletedAt === null) {
        return { imageKey: entry.collectionEntry.card.imageKey ?? null, isChase: false };
    }
    if (entry.card) {
        return { imageKey: entry.card.imageKey ?? null, isChase: true };
    }
    return null;
}

/**
 * First `limit` fillable pockets in slot order for cover/OG preview strips,
 * skipping entries whose owned copy was soft-deleted.
 */
export function collectBinderPreviewCards(
    entries: readonly BinderPreviewEntryLike[],
    limit = 4
): BinderPreviewCard[] {
    const previewCards: BinderPreviewCard[] = [];
    for (const entry of entries) {
        if (previewCards.length >= limit) break;
        const pocket = classifyBinderEntry(entry);
        if (pocket) previewCards.push(pocket);
    }
    return previewCards;
}

/** Summary stats straight from raw binder entries (OG renders price-free summaries). */
export function summarizeBinderEntries(entries: readonly BinderPreviewEntryLike[]): BinderSummary {
    return computeBinderSummary(
        entries
            .map(classifyBinderEntry)
            .filter((pocket): pocket is BinderPreviewCard => pocket !== null)
            .map((pocket) => ({ isChase: pocket.isChase, marketPrice: null, condition: null }))
    );
}

export function getFulfillableCollectionCopies<T extends { id: string; cardId: string }>(
    chaseCardId: string,
    collectionEntries: readonly T[],
    binderEntries: readonly { collectionEntryId: string | null }[]
): T[] {
    const placedIds = new Set(
        binderEntries
            .map((e) => e.collectionEntryId)
            .filter((id): id is string => id !== null)
    );
    return collectionEntries.filter((c) => c.cardId === chaseCardId && !placedIds.has(c.id));
}

export function formatBinderDate(raw: Date | string | null | undefined): string | null {
    const d = normalizeOptionalDate(raw);
    return d ? format(d, 'MMM d, yyyy') : null;
}

export function resolveBindersNavState(
    pathname: string,
    binders: readonly { id: string }[],
    lastOpenedBinderId: string | null
): { href: string; isInsideSpecificBinder: boolean } {
    const isInsideSpecificBinder =
        pathname.startsWith('/binders/') && pathname !== '/binders';
    const activeBinderExists =
        lastOpenedBinderId !== null && binders.some((b) => b.id === lastOpenedBinderId);
    const href =
        !isInsideSpecificBinder && activeBinderExists
            ? `/binders/${lastOpenedBinderId}`
            : '/binders';

    return { href, isInsideSpecificBinder };
}

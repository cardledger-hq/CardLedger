/**
 * Shared domain types & pure helpers for CardLedger's Haves / Wants / Binders split:
 * - `CollectionEntry` ("Haves"): owned copies counted in portfolio value, optionally tagged
 *   `FOR_TRADE` / `FOR_SALE` (`TradeStatus`) + `askingPrice` as display badges for IRL/external trades.
 * - `WishlistItem` ("Wants"): unowned/desired cards excluded from portfolio stats, optionally tagged
 *   `WANT_TO_BUY` / `WANT_TO_TRADE` (`WishlistIntent`) + `targetPrice` watchlist alerts.
 * - `Binder` / `BinderEntry`: fixed-pocket presentations (2x2, 3x3, 4x3) referencing owned
 *   `CollectionEntry` copies (M:N) plus optional unowned chase slots (`cardId`).
 */
import {
    BinderVisibility,
    CardCondition,
    CardVariant,
    GradingCompany,
    TradeStatus,
    WishlistIntent
} from '@/prisma/generated/enums';
import { isValidGrade } from './grading';

export interface BinderPreset {
    id: '2x2' | '3x3' | '4x3';
    label: string;
    cols: number;
    rows: number;
    slotsPerPage: number;
}

export const BINDER_PRESETS: readonly BinderPreset[] = [
    { id: '2x2', label: '2×2 (4 per page)', cols: 2, rows: 2, slotsPerPage: 4 },
    { id: '3x3', label: '3×3 (9 per page)', cols: 3, rows: 3, slotsPerPage: 9 },
    { id: '4x3', label: '4×3 (12 per page)', cols: 4, rows: 3, slotsPerPage: 12 }
] as const;

export const DEFAULT_BINDER_COLS = 3;
export const DEFAULT_BINDER_ROWS = 3;
export const MAX_BINDER_SLOT_INDEX = 99_999;
export const MAX_FORK_BINDER_SLOTS = 500;

/**
 * Positive temporary offset applied inside `$transaction` during "Keep pages intact"
 * batch remaps so `CHECK ("slotIndex" >= 0)` and the partial unique index on
 * `(binderId, slotIndex)` are both satisfied without collision.
 */
export const RESIZE_TEMP_SLOT_OFFSET = 1_000_000;

export const BINDER_COLORS = [
    'slate',
    'fire',
    'water',
    'grass',
    'lightning',
    'psychic',
    'fighting',
    'darkness',
    'metal',
    'dragon',
    'gold'
] as const;

export type BinderColor = (typeof BINDER_COLORS)[number];

export interface BinderCoverCrop {
    /** Horizontal focus percentage (0..100) */
    x: number;
    /** Vertical focus percentage (0..100) */
    y: number;
    /** Zoom multiplier (1..4) */
    zoom: number;
    /** Optional rotation/tilt angle in degrees (-180..180, default 0) */
    rotate?: number;
}

export const RESERVED_BINDER_SLUGS = new Set([
    'wishlist',
    'new',
    'edit',
    'settings',
    'binders',
    'collection',
    'trade',
    'portfolio',
    'following',
    'followers',
    'activity'
]);

export const TRADE_STATUSES: readonly TradeStatus[] = [
    TradeStatus.NONE,
    TradeStatus.FOR_TRADE,
    TradeStatus.FOR_SALE,
    TradeStatus.FOR_TRADE_OR_SALE
] as const;

export const BINDER_VISIBILITIES: readonly BinderVisibility[] = [
    BinderVisibility.PRIVATE,
    BinderVisibility.PUBLIC
] as const;

export const WISHLIST_INTENTS: readonly WishlistIntent[] = [
    WishlistIntent.NONE,
    WishlistIntent.WANT_TO_BUY,
    WishlistIntent.WANT_TO_TRADE,
    WishlistIntent.WTB_OR_WTT
] as const;

export function isValidBinderDimensions(cols: number, rows: number): boolean {
    return BINDER_PRESETS.some((p) => p.cols === cols && p.rows === rows);
}

export interface SlotCoordinates {
    page: number;
    posInPage: number;
    row: number;
    col: number;
    slotsPerPage: number;
}

export function getSlotCoordinates(
    slotIndex: number,
    cols: number,
    rows: number
): SlotCoordinates {
    const slotsPerPage = cols * rows;
    const page = Math.floor(slotIndex / slotsPerPage);
    const posInPage = slotIndex % slotsPerPage;
    const row = Math.floor(posInPage / cols);
    const col = posInPage % cols;
    return { page, posInPage, row, col, slotsPerPage };
}

export function getSlotIndexFromCoordinates(
    page: number,
    row: number,
    col: number,
    cols: number,
    rows: number
): number {
    return page * (cols * rows) + row * cols + col;
}

export function findNextAvailableSlotIndex(
    occupiedSlots: Iterable<number>,
    startFrom = 0
): number {
    const occupied = occupiedSlots instanceof Set ? occupiedSlots : new Set(occupiedSlots);
    let candidate = Math.max(0, Math.floor(startFrom));
    while (occupied.has(candidate)) {
        candidate += 1;
    }
    return candidate;
}

export interface SlotPositionedEntry {
    id: string;
    slotIndex: number;
}

export interface SlotRemapMove {
    id: string;
    oldSlotIndex: number;
    newSlotIndex: number;
}

export type BinderResizeCase = 'unchanged' | 'upsize' | 'downsize_lossless' | 'downsize_clipped';
export type BinderResizeMode = 'keep_pages' | 'reflow' | 'compact';

export interface BinderResizeAnalysis {
    kind: BinderResizeCase;
    clippedEntryIds: string[];
    clippedCount: number;
    keepPagesRemap: SlotRemapMove[];
}

/**
 * Pure helper classifying a binder dimension change (`2x2`, `3x3`, `4x3`):
 * - `unchanged`: identical dimensions
 * - `upsize`: `newCols >= oldCols && newRows >= oldRows` (no clipped cards)
 * - `downsize_lossless`: downsizing, but outer removed col/row is empty on all pages
 * - `downsize_clipped`: at least one card sits in a removed col/row (`col >= newCols || row >= newRows`)
 */
export function analyzeBinderResize(
    entries: readonly SlotPositionedEntry[],
    oldCols: number,
    oldRows: number,
    newCols: number,
    newRows: number
): BinderResizeAnalysis {
    if (!isValidBinderDimensions(oldCols, oldRows) || !isValidBinderDimensions(newCols, newRows)) {
        throw new Error(
            `Invalid binder dimensions: ${oldCols}x${oldRows} -> ${newCols}x${newRows}`
        );
    }

    if (oldCols === newCols && oldRows === newRows) {
        return {
            kind: 'unchanged',
            clippedEntryIds: [],
            clippedCount: 0,
            keepPagesRemap: []
        };
    }

    const isUpsize = newCols >= oldCols && newRows >= oldRows;
    const clippedEntryIds: string[] = [];
    const keepPagesRemap: SlotRemapMove[] = [];

    for (const entry of entries) {
        const { page, row, col } = getSlotCoordinates(entry.slotIndex, oldCols, oldRows);
        if (col >= newCols || row >= newRows) {
            clippedEntryIds.push(entry.id);
        } else {
            const newSlotIndex = getSlotIndexFromCoordinates(page, row, col, newCols, newRows);
            keepPagesRemap.push({
                id: entry.id,
                oldSlotIndex: entry.slotIndex,
                newSlotIndex
            });
        }
    }

    if (isUpsize) {
        return {
            kind: 'upsize',
            clippedEntryIds: [],
            clippedCount: 0,
            keepPagesRemap
        };
    }

    if (clippedEntryIds.length === 0) {
        return {
            kind: 'downsize_lossless',
            clippedEntryIds: [],
            clippedCount: 0,
            keepPagesRemap
        };
    }

    return {
        kind: 'downsize_clipped',
        clippedEntryIds,
        clippedCount: clippedEntryIds.length,
        keepPagesRemap: []
    };
}

/**
 * Resolves the concrete `slotIndex` moves to apply for a resize operation.
 * Returns only entries whose `slotIndex` actually changes.
 */
export function computeBinderResizeMoves(
    entries: readonly SlotPositionedEntry[],
    oldCols: number,
    oldRows: number,
    newCols: number,
    newRows: number,
    requestedMode?: BinderResizeMode
): { analysis: BinderResizeAnalysis; appliedMode: BinderResizeMode; moves: SlotRemapMove[] } {
    const analysis = analyzeBinderResize(entries, oldCols, oldRows, newCols, newRows);

    if (analysis.kind === 'unchanged') {
        return { analysis, appliedMode: 'keep_pages', moves: [] };
    }

    if (analysis.kind === 'upsize' || analysis.kind === 'downsize_lossless') {
        const mode: BinderResizeMode = requestedMode ?? 'keep_pages';
        if (mode === 'keep_pages') {
            return {
                analysis,
                appliedMode: 'keep_pages',
                moves: analysis.keepPagesRemap.filter((m) => m.oldSlotIndex !== m.newSlotIndex)
            };
        }
        if (mode === 'compact') {
            const sorted = [...entries].sort((a, b) => a.slotIndex - b.slotIndex);
            const moves = sorted
                .map((entry, idx) => ({
                    id: entry.id,
                    oldSlotIndex: entry.slotIndex,
                    newSlotIndex: idx
                }))
                .filter((m) => m.oldSlotIndex !== m.newSlotIndex);
            return { analysis, appliedMode: 'compact', moves };
        }
        return { analysis, appliedMode: 'reflow', moves: [] };
    }

    // downsize_clipped
    const mode: BinderResizeMode = requestedMode ?? 'reflow';
    if (mode === 'keep_pages') {
        throw new Error(
            'Cannot keep pages intact when downsizing clips occupied slots. Choose "reflow" or "compact".'
        );
    }
    if (mode === 'compact') {
        const sorted = [...entries].sort((a, b) => a.slotIndex - b.slotIndex);
        const moves = sorted
            .map((entry, idx) => ({
                id: entry.id,
                oldSlotIndex: entry.slotIndex,
                newSlotIndex: idx
            }))
            .filter((m) => m.oldSlotIndex !== m.newSlotIndex);
        return { analysis, appliedMode: 'compact', moves };
    }
    return { analysis, appliedMode: 'reflow', moves: [] };
}

export function normalizeOptionalText(value: string | null | undefined): string | null {
    if (value === null || value === undefined) return null;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
}

export function slugifyBinderName(input: string): string {
    const cleaned = input
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 50)
        .replace(/-+$/g, '');

    if (!cleaned) return 'binder';
    if (RESERVED_BINDER_SLUGS.has(cleaned)) {
        return `${cleaned}-binder`;
    }
    return cleaned;
}

export function isValidCustomSlug(slug: string): boolean {
    if (!slug || slug.length > 60) return false;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return false;
    if (RESERVED_BINDER_SLUGS.has(slug.toLowerCase())) return false;
    return true;
}

export function resolveUniqueBinderSlug(
    baseSlug: string,
    existingSlugs: Iterable<string>
): string {
    const taken = new Set(Array.from(existingSlugs, (s) => s.toLowerCase()));
    const normalizedBase = slugifyBinderName(baseSlug);
    if (!taken.has(normalizedBase)) return normalizedBase;

    let suffix = 2;
    while (taken.has(`${normalizedBase}-${suffix}`)) {
        suffix += 1;
    }
    return `${normalizedBase}-${suffix}`;
}

export interface DesiredGradingFields {
    desiredVariant: CardVariant | null;
    desiredCondition: CardCondition | null;
    desiredGradingCompany: GradingCompany | null;
    desiredGrade: string | null;
}

/**
 * Validates optional desired variant/condition/grading fields shared by
 * `WishlistItem` and `BinderEntry` chase slots.
 * Mirrors the Postgres CHECK constraints in `migration.sql`.
 */
export function normalizeDesiredGrading(input: {
    desiredVariant?: CardVariant | null;
    desiredCondition?: CardCondition | null;
    desiredGradingCompany?: GradingCompany | null;
    desiredGrade?: string | null;
}): { ok: true; value: DesiredGradingFields } | { ok: false; error: string } {
    const desiredVariant = input.desiredVariant ?? null;
    const desiredCondition = input.desiredCondition ?? null;
    const desiredGradingCompany = input.desiredGradingCompany ?? null;
    const desiredGrade = normalizeOptionalText(input.desiredGrade);

    if (desiredCondition === null || desiredCondition === CardCondition.nearMint) {
        if (desiredGradingCompany !== null || desiredGrade !== null) {
            return {
                ok: false,
                error: 'Grading company and grade can only be set when desired condition is graded.'
            };
        }
        return {
            ok: true,
            value: {
                desiredVariant,
                desiredCondition,
                desiredGradingCompany: null,
                desiredGrade: null
            }
        };
    }

    // desiredCondition === CardCondition.graded
    if (desiredGradingCompany === null && desiredGrade !== null) {
        return {
            ok: false,
            error: 'Select a grading company before specifying a desired grade.'
        };
    }

    if (
        desiredGradingCompany !== null &&
        desiredGrade !== null &&
        !isValidGrade(desiredGradingCompany, desiredGrade)
    ) {
        return {
            ok: false,
            error: `Invalid grade "${desiredGrade}" for grading company "${desiredGradingCompany}".`
        };
    }

    return {
        ok: true,
        value: {
            desiredVariant,
            desiredCondition: CardCondition.graded,
            desiredGradingCompany,
            desiredGrade
        }
    };
}

/**
 * Deterministic deduplication key for wishlist items based on card ID plus
 * desired variant, condition, grading company, and grade.
 */
export function buildWishlistSpecDedupKey(spec: {
    cardId: string;
    desiredVariant?: CardVariant | null;
    desiredCondition?: CardCondition | null;
    desiredGradingCompany?: GradingCompany | null;
    desiredGrade?: string | null;
}): string {
    const condition = spec.desiredCondition ?? '';
    const company = condition === CardCondition.graded ? (spec.desiredGradingCompany ?? '') : '';
    const grade =
        condition === CardCondition.graded
            ? (spec.desiredGrade?.trim().toLowerCase() ?? '')
            : '';
    return `${spec.cardId}|${spec.desiredVariant ?? ''}|${condition}|${company}|${grade}`;
}

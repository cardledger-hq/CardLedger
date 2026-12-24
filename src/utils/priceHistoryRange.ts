import { subMonths, subYears } from 'date-fns';

export type TimeRange = '1m' | '3m' | '6m' | '1y' | 'YTD' | 'All';
export type BoundedTimeRange = Exclude<TimeRange, 'All'>;

export const TIME_RANGES: readonly TimeRange[] = ['1m', '3m', '6m', '1y', 'YTD', 'All'];

export type RangeCutoffs = Record<BoundedTimeRange, Date>;

export function getRangeCutoffs(now: Date): RangeCutoffs {
    return {
        '1m': subMonths(now, 1),
        '3m': subMonths(now, 3),
        '6m': subMonths(now, 6),
        '1y': subYears(now, 1),
        YTD: new Date(now.getFullYear(), 0, 1)
    };
}

export function parseHistoryDate(value: Date | string | null | undefined): Date | null {
    if (!value) return null;
    const parsed = value instanceof Date ? value : new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function laterDate(a: Date | null, b: Date | null): Date | null {
    if (!a) return b;
    if (!b) return a;
    return a.getTime() >= b.getTime() ? a : b;
}

export function getPreLoadStartDate(
    releaseDate: Date | null,
    historyIndexFirstDate: Date | null
): Date | null {
    return releaseDate ? laterDate(releaseDate, historyIndexFirstDate) : null;
}

export function isRangeDisabled(
    earliestDate: Date | null,
    range: TimeRange,
    cutoffs: RangeCutoffs
): boolean {
    if (range === 'All') return false;
    if (!earliestDate) return true;
    return earliestDate > cutoffs[range];
}

/**
 * Derives the default chart range using the exact same cutoff comparison as
 * `isRangeDisabled`, preventing calendar-month vs 30/90-day mismatches from
 * selecting a disabled range button.
 */
export function deriveDefaultRange(startDate: Date | null, cutoffs: RangeCutoffs): TimeRange {
    if (!startDate) return 'All';
    if (startDate <= cutoffs['3m']) return '3m';
    if (startDate <= cutoffs['1m']) return '1m';
    return 'All';
}

export interface ResolveDefaultRangeParams {
    releaseDate: Date | null;
    historyIndexFirstDate: Date | null;
    earliestDataDate: Date | null;
    hasLoadedHistory: boolean;
    cutoffs: RangeCutoffs;
}

/**
 * Resolves the default range both before and after per-card IDB history loads:
 * - While loading: predicts from `releaseDate` (floored by the global history
 *   index's earliest date when known). Returns `null` if `releaseDate` is
 *   unavailable so the loading skeleton stays neutral instead of flashing '3m'.
 * - Once loaded: keeps the release-date default whenever the loaded data
 *   supports it (zero pill jump even with pre-release pricing), clamping down
 *   to the data-supported range only if a card has sparser/later history.
 */
export function resolveDefaultRange({
    releaseDate,
    historyIndexFirstDate,
    earliestDataDate,
    hasLoadedHistory,
    cutoffs
}: ResolveDefaultRangeParams): TimeRange | null {
    const preLoadStart = getPreLoadStartDate(releaseDate, historyIndexFirstDate);
    const releaseDefault = preLoadStart ? deriveDefaultRange(preLoadStart, cutoffs) : null;

    if (!hasLoadedHistory) {
        return releaseDefault;
    }

    if (!earliestDataDate) {
        return 'All';
    }

    const dataDefault = deriveDefaultRange(earliestDataDate, cutoffs);
    if (!releaseDefault) {
        return dataDefault;
    }

    return isRangeDisabled(earliestDataDate, releaseDefault, cutoffs)
        ? dataDefault
        : releaseDefault;
}

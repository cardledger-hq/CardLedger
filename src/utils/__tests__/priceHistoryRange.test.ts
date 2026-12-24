import { describe, expect, it } from 'vitest';
import {
    TIME_RANGES,
    deriveDefaultRange,
    getPreLoadStartDate,
    getRangeCutoffs,
    isRangeDisabled,
    laterDate,
    parseHistoryDate,
    resolveDefaultRange
} from '../priceHistoryRange';

describe('priceHistoryRange', () => {
    // Fixed reference date after a 31-day stretch (Sep 24 -> Dec 24 = 91 days)
    // to exercise calendar-month vs 30/90-day boundary parity.
    const now = new Date('2026-12-24T12:00:00Z');
    const cutoffs = getRangeCutoffs(now);
    const indexFirst = parseHistoryDate('2025-10-01');

    describe('parseHistoryDate & laterDate', () => {
        it('handles null, undefined, empty, and invalid values safely', () => {
            expect(parseHistoryDate(null)).toBeNull();
            expect(parseHistoryDate(undefined)).toBeNull();
            expect(parseHistoryDate('')).toBeNull();
            expect(parseHistoryDate('not-a-date')).toBeNull();
            expect(parseHistoryDate('2026-11-10')?.toISOString()).toBe('2026-11-10T00:00:00.000Z');
        });

        it('returns the later of two dates, handling nulls', () => {
            const older = parseHistoryDate('2025-01-01');
            const newer = parseHistoryDate('2026-06-01');
            expect(laterDate(older, newer)).toBe(newer);
            expect(laterDate(newer, older)).toBe(newer);
            expect(laterDate(null, newer)).toBe(newer);
            expect(laterDate(older, null)).toBe(older);
            expect(laterDate(null, null)).toBeNull();
        });

        it('computes pre-load start date only when releaseDate is known', () => {
            expect(getPreLoadStartDate(null, indexFirst)).toBeNull();
            expect(getPreLoadStartDate(parseHistoryDate('1999-01-09'), indexFirst)).toEqual(
                indexFirst
            );
            expect(getPreLoadStartDate(parseHistoryDate('2026-11-10'), indexFirst)).toEqual(
                parseHistoryDate('2026-11-10')
            );
            expect(getPreLoadStartDate(parseHistoryDate('2026-11-10'), null)).toEqual(
                parseHistoryDate('2026-11-10')
            );
        });
    });

    describe('deriveDefaultRange & cutoff parity', () => {
        it('returns 3m for sets >= 3 months old, 1m for 1-3 months, All for < 1 month or future', () => {
            expect(deriveDefaultRange(parseHistoryDate('1999-01-09'), cutoffs)).toBe('3m');
            expect(deriveDefaultRange(parseHistoryDate('2026-09-24'), cutoffs)).toBe('3m');
            expect(deriveDefaultRange(parseHistoryDate('2026-11-10'), cutoffs)).toBe('1m');
            expect(deriveDefaultRange(parseHistoryDate('2026-11-24'), cutoffs)).toBe('1m');
            expect(deriveDefaultRange(parseHistoryDate('2026-12-10'), cutoffs)).toBe('All');
            expect(deriveDefaultRange(parseHistoryDate('2027-02-01'), cutoffs)).toBe('All');
            expect(deriveDefaultRange(null, cutoffs)).toBe('All');
        });

        it('never picks a disabled range at 31-day / 91-day calendar boundaries', () => {
            // 90 days before 2026-12-24 is 2026-09-25, which is AFTER cutoffs['3m'] (2026-09-24).
            // Old diffDays >= 90 logic picked '3m' while the '3m' button was disabled.
            const ninetyDaysAgo = parseHistoryDate('2026-09-25');
            expect(isRangeDisabled(ninetyDaysAgo, '3m', cutoffs)).toBe(true);
            const selected = deriveDefaultRange(ninetyDaysAgo, cutoffs);
            expect(selected).toBe('1m');
            expect(isRangeDisabled(ninetyDaysAgo, selected, cutoffs)).toBe(false);

            // End-of-month clamping with date-fns subMonths (March 31 - 1 month -> Feb 28, not Mar 3)
            const mar31Cutoffs = getRangeCutoffs(new Date('2026-03-31T12:00:00Z'));
            expect(mar31Cutoffs['1m'].getMonth()).toBe(1); // February
        });

        it('disables all bounded ranges when earliestDate is null', () => {
            for (const range of TIME_RANGES) {
                expect(isRangeDisabled(null, range, cutoffs)).toBe(range !== 'All');
            }
        });
    });

    describe('resolveDefaultRange (pre-load & post-load Option A)', () => {
        it('predicts range from releaseDate while loading (LRU miss / IDB pending)', () => {
            expect(
                resolveDefaultRange({
                    releaseDate: parseHistoryDate('2026-11-10'),
                    historyIndexFirstDate: indexFirst,
                    earliestDataDate: null,
                    hasLoadedHistory: false,
                    cutoffs
                })
            ).toBe('1m');

            expect(
                resolveDefaultRange({
                    releaseDate: parseHistoryDate('2026-12-10'),
                    historyIndexFirstDate: indexFirst,
                    earliestDataDate: null,
                    hasLoadedHistory: false,
                    cutoffs
                })
            ).toBe('All');

            expect(
                resolveDefaultRange({
                    releaseDate: parseHistoryDate('1999-01-09'),
                    historyIndexFirstDate: indexFirst,
                    earliestDataDate: null,
                    hasLoadedHistory: false,
                    cutoffs
                })
            ).toBe('3m');
        });

        it('returns null while loading when releaseDate is unknown (keeps skeleton neutral)', () => {
            // Even if historyIndexFirstDate is > 90d old, do not guess '3m' without releaseDate.
            expect(
                resolveDefaultRange({
                    releaseDate: null,
                    historyIndexFirstDate: indexFirst,
                    earliestDataDate: null,
                    hasLoadedHistory: false,
                    cutoffs
                })
            ).toBeNull();
        });

        it('floors releaseDate by historyIndexFirstDate on short/fresh history archives', () => {
            const shortArchiveStart = parseHistoryDate('2026-12-10');
            expect(
                resolveDefaultRange({
                    releaseDate: parseHistoryDate('1999-01-09'),
                    historyIndexFirstDate: shortArchiveStart,
                    earliestDataDate: null,
                    hasLoadedHistory: false,
                    cutoffs
                })
            ).toBe('All');
        });

        it('Option A: keeps releaseDate default when pre-release prices extend earlier (zero jump)', () => {
            // Set released 80 days ago ('1m'), pre-release pricing started 95 days ago ('3m' enabled)
            const releaseDate = parseHistoryDate('2026-10-05');
            const preReleaseStart = parseHistoryDate('2026-09-20');

            const preLoad = resolveDefaultRange({
                releaseDate,
                historyIndexFirstDate: indexFirst,
                earliestDataDate: null,
                hasLoadedHistory: false,
                cutoffs
            });
            const postLoad = resolveDefaultRange({
                releaseDate,
                historyIndexFirstDate: indexFirst,
                earliestDataDate: preReleaseStart,
                hasLoadedHistory: true,
                cutoffs
            });

            expect(preLoad).toBe('1m');
            expect(postLoad).toBe('1m');
            expect(isRangeDisabled(preReleaseStart, '3m', cutoffs)).toBe(false);
        });

        it('clamps down when an older set has sparse/late-starting price history', () => {
            // Set released in 2015 ('3m'), but card only has 45 days of tracked price data ('1m')
            const releaseDate = parseHistoryDate('2015-05-06');
            const sparseStart = parseHistoryDate('2026-11-09');

            const postLoad = resolveDefaultRange({
                releaseDate,
                historyIndexFirstDate: indexFirst,
                earliestDataDate: sparseStart,
                hasLoadedHistory: true,
                cutoffs
            });

            expect(postLoad).toBe('1m');
            expect(isRangeDisabled(sparseStart, postLoad!, cutoffs)).toBe(false);
        });

        it('falls back to All when loaded card has no price history', () => {
            expect(
                resolveDefaultRange({
                    releaseDate: parseHistoryDate('1999-01-09'),
                    historyIndexFirstDate: indexFirst,
                    earliestDataDate: null,
                    hasLoadedHistory: true,
                    cutoffs
                })
            ).toBe('All');
        });

        it('falls back to data span when loaded without a releaseDate', () => {
            expect(
                resolveDefaultRange({
                    releaseDate: null,
                    historyIndexFirstDate: indexFirst,
                    earliestDataDate: parseHistoryDate('2026-11-10'),
                    hasLoadedHistory: true,
                    cutoffs
                })
            ).toBe('1m');
        });
    });
});

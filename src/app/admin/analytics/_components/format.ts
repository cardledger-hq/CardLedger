/**
 * Formats a 0-100 rate as a compact percent — single source for the admin
 * analytics cards (audit G18).
 */
export function formatPercent(rate: number | null, nullLabel = '\u2014'): string {
    if (rate === null) return nullLabel;
    return `${rate.toFixed(rate % 1 === 0 ? 0 : 1)}%`;
}

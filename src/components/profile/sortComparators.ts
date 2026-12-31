/** Shared public-tab sort comparators (value / name / recency). */

export function compareValueDesc(
    a: number | null | undefined,
    b: number | null | undefined
): number {
    return (b ?? -1) - (a ?? -1);
}

export function compareValueAsc(
    a: number | null | undefined,
    b: number | null | undefined
): number {
    return (a ?? Number.MAX_SAFE_INTEGER) - (b ?? Number.MAX_SAFE_INTEGER);
}

export function compareNameAsc(a: string, b: string): number {
    return a.localeCompare(b);
}

export function compareNewest(
    a: string | null | undefined,
    b: string | null | undefined
): number {
    return (b ? new Date(b).getTime() : 0) - (a ? new Date(a).getTime() : 0);
}

/**
 * Money & currencies — the contract (audit G12, owner decision 2027-01-01):
 *
 * - Stored as Decimal(12,6): 6 decimal places is the single source of truth.
 *   The precision is INTENTIONAL — cards can be saved in one currency (e.g.
 *   KRW) and viewed/converted in others (USD⇄KRW) and back; the round-trip
 *   must stay lossless at display precision. Never "fix" this to integer
 *   cents or float-only storage without owner sign-off.
 * - Conversion happens at full precision; never round mid-pipeline.
 * - Round only at display (useFormatPrice/formatPrice) and at the API
 *   boundary (round6dp below — mirrors the DB's Decimal(12,6) rounding
 *   deterministically before Prisma sees the value).
 */

/** Rounds to the storage contract of Decimal(12,6). */
export function round6dp(value: number): number {
    return Math.round(value * 1e6) / 1e6;
}

/**
 * USD ↔ local-currency input converters for editable price fields and modal
 * forms. Part of the `currencyStore` module family (kept in a sister module
 * because component tests replace `./currencyStore` wholesale with mocks that
 * only expose `useCurrencyStore`/`CURRENCIES`/`useFormatPrice`/`useConvertToUsd` —
 * importing new names from that path would be `undefined` under those mocks).
 */
import { useCallback } from 'react';
import { CURRENCIES, type Currency, useCurrencyStore } from './currencyStore';

function getFractionDigits(currency: Currency): number {
    return (
        new Intl.NumberFormat(CURRENCIES[currency].locale, {
            style: 'currency',
            currency
        }).resolvedOptions().maximumFractionDigits ?? 2
    );
}

/** USD amount → local-currency input string ('' for null/undefined/non-finite). */
export function useUsdToLocalInputString(): (
    usdAmount: number | null | undefined
) => string {
    const currency = useCurrencyStore((s) => s.currency);

    return useCallback(
        (usdAmount: number | null | undefined) => {
            if (usdAmount === null || usdAmount === undefined || !Number.isFinite(usdAmount)) {
                return '';
            }
            const rate = useCurrencyStore.getState().rates[currency] ?? 1;
            return (usdAmount * rate).toFixed(getFractionDigits(currency));
        },
        [currency]
    );
}

/** USD amount → local-currency amount rounded to the currency's native decimals. */
export function useUsdToLocalAmount(): (usdAmount: number) => number {
    const currency = useCurrencyStore((s) => s.currency);

    return useCallback(
        (usdAmount: number) => {
            const rate = useCurrencyStore.getState().rates[currency] ?? 1;
            return Number((usdAmount * rate).toFixed(getFractionDigits(currency)));
        },
        [currency]
    );
}

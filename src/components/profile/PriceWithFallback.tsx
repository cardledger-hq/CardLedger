import type { CardCondition } from '@/prisma/generated/enums';
import { getMarketValueFallbackLabel } from '@/src/shared-types/grading';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { cn } from '@/src/lib/utils';

/**
 * Market-value tile: formatted price when a value exists, otherwise the
 * honest per-condition fallback label ("No market data" / "Unpriced slab").
 */
export function PriceWithFallback({
    marketPrice,
    condition,
    prefix,
    className,
    fallbackClassName,
    fallbackLabel
}: {
    marketPrice: number | null;
    condition?: CardCondition | null;
    /** Leading text on the priced branch (e.g. "Mkt "). */
    prefix?: string;
    className?: string;
    fallbackClassName?: string;
    /** Overrides the per-condition fallback label when the caller needs its own. */
    fallbackLabel?: string;
}) {
    const formatPrice = useFormatPrice();

    if (marketPrice !== null) {
        return (
            <span className={cn('tabular-nums', className)}>
                {prefix}
                {formatPrice(marketPrice)}
            </span>
        );
    }

    return (
        <span className={cn('text-[11px] text-muted-foreground', fallbackClassName)}>
            {fallbackLabel ?? getMarketValueFallbackLabel(condition ?? null)}
        </span>
    );
}

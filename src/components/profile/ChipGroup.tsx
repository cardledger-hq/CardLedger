'use client';

import { cn } from '@/src/lib/utils';

export interface ChipGroupOption<T extends string> {
    label: string;
    value: T;
}

/**
 * Filter-pill group. `outline` renders standalone pills in a wrapping row
 * (trade / wishlist tabs); `segmented` renders them inside a rounded
 * segmented container (collection condition / availability filters).
 */
export function ChipGroup<T extends string>({
    label,
    options,
    value,
    onChange,
    variant = 'outline',
    trailing
}: {
    label: string;
    options: readonly ChipGroupOption<T>[];
    value: T;
    onChange: (value: T) => void;
    variant?: 'outline' | 'segmented';
    /** Right-aligned extras (sort select, share button, count…). */
    trailing?: React.ReactNode;
}) {
    const chips = options.map((opt) => {
        const active = value === opt.value;
        return (
            <button
                key={opt.value}
                type='button'
                aria-pressed={active}
                onClick={() => onChange(opt.value)}
                className={cn(
                    'rounded-full text-xs font-medium transition-colors',
                    variant === 'segmented'
                        ? cn(
                              'px-2.5 py-0.5',
                              active
                                  ? 'bg-card text-foreground shadow-sm'
                                  : 'text-muted-foreground hover:text-foreground'
                          )
                        : cn(
                              'border px-3 py-1',
                              active
                                  ? 'border-primary bg-primary text-primary-foreground'
                                  : 'border-border bg-card text-muted-foreground hover:text-foreground'
                          )
                )}
            >
                {opt.label}
            </button>
        );
    });

    if (variant === 'segmented') {
        return (
            <div
                role='group'
                aria-label={label}
                className='inline-flex rounded-full border border-border bg-muted/40 p-0.5'
            >
                {chips}
            </div>
        );
    }

    return (
        <div role='group' aria-label={label} className='flex flex-wrap items-center gap-2'>
            {chips}
            {trailing}
        </div>
    );
}

/** "12 cards" / "1 item" count badge beside the filter pills. */
export function FilterCountBadge({
    value,
    unit,
    locale = false,
    className
}: {
    value: number;
    unit: string;
    /** Render the count with locale digit grouping (e.g. "1,234"). */
    locale?: boolean;
    className?: string;
}) {
    return (
        <span className={cn('text-xs tabular-nums text-muted-foreground', className)}>
            {locale ? value.toLocaleString() : value} {value === 1 ? unit : `${unit}s`}
        </span>
    );
}

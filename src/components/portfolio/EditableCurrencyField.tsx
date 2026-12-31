'use client';

import { useCallback, useState } from 'react';
import { Input } from '@/src/components/ui/input';
import { Button } from '@/src/components/ui/button';
import { Pencil, Check, X } from 'lucide-react';
import { toast } from 'sonner';
import {
    CURRENCIES,
    useConvertToUsd,
    useCurrencyStore,
    useFormatPrice
} from '@/src/lib/store/currencyStore';
import { useUsdToLocalAmount } from '@/src/lib/store/currencyConverters';

/**
 * Shared inline edit/save/cancel currency widget used by the cost, estimated
 * value, and asking-price fields. Values are USD at the API boundary; display
 * and editing happen in the active display currency.
 */
export interface EditableCurrencyFieldProps {
    /** Current USD value; `null` renders `emptyLabel` (clear-to-null fields). */
    value: number | null;
    /** Persists the USD value; `null` means "cleared". Throw to keep the editor open. */
    onSave: (usdValue: number | null) => Promise<void>;
    onMutated?: () => void;
    /** 'md' = table cost column (h-8, no cancel). 'sm' = inline trade fields (h-7, cancel). */
    size?: 'sm' | 'md';
    /** Empty input saves `null` instead of being invalid (est. value / asking price). */
    allowClear?: boolean;
    /** Adds tabular-nums to the display value and edit input. */
    tabular?: boolean;
    /** Idle label when `value` is null (e.g. 'Unpriced', 'Open to offers'). */
    emptyLabel?: string;
    /** Edit-input placeholder (e.g. 'Unpriced', 'Open to offers'). */
    placeholder?: string;
    /** aria-label for the edit input (e.g. 'Asking price'). */
    inputAriaLabel?: string;
    /** aria-label for the display button (e.g. 'Edit asking price'). */
    editAriaLabel?: string;
    saveAriaLabel?: string;
    cancelAriaLabel?: string;
    /** Toast when the input isn't a valid non-negative number. */
    invalidMessage: string;
    /** Toast after successfully saving a number. */
    savedMessage: string;
    /** Toast after clearing to null (defaults to `savedMessage`). */
    clearedMessage?: string;
}

const SIZE_CLASSES = {
    md: {
        displayButton: 'group h-8 gap-2 px-2 text-sm font-normal',
        displayValue: undefined as string | undefined,
        pencil: 'h-3.5 w-3.5 text-foreground opacity-50 transition-opacity group-hover:opacity-100',
        editRow: 'flex items-center gap-2',
        symbol: 'pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-sm text-muted-foreground',
        input: 'h-8 w-28 border-border bg-card pl-6',
        saveButton: 'h-8 w-8 text-green-500 hover:text-green-600 hover:bg-green-500/10 hover:bg-accent border border-border border-accent-foreground hover:border-accent',
        saveIcon: 'h-4 w-4',
        cancelButton: null,
        cancelIcon: null
    },
    sm: {
        displayButton: 'group h-7 gap-1.5 px-1.5 text-xs font-normal',
        displayValue: 'font-semibold text-foreground',
        pencil: 'h-3 w-3 text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100',
        editRow: 'inline-flex items-center gap-1.5',
        symbol: 'pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground',
        input: 'h-7 w-28 border-border bg-card pl-6 text-xs',
        saveButton: 'h-7 w-7 text-green-500 hover:bg-green-500/10 hover:text-green-600',
        saveIcon: 'h-3.5 w-3.5',
        cancelButton: 'h-7 w-7 text-muted-foreground',
        cancelIcon: 'h-3.5 w-3.5'
    }
} as const;

export function EditableCurrencyField({
    value,
    onSave,
    onMutated,
    size = 'sm',
    allowClear = true,
    tabular = false,
    emptyLabel,
    placeholder,
    inputAriaLabel,
    editAriaLabel,
    saveAriaLabel,
    cancelAriaLabel,
    invalidMessage,
    savedMessage,
    clearedMessage
}: EditableCurrencyFieldProps) {
    const currency = useCurrencyStore((s) => s.currency);
    const formatPrice = useFormatPrice();
    const convertToUsd = useConvertToUsd();
    const toLocalAmount = useUsdToLocalAmount();
    const classes = SIZE_CLASSES[size];
    const showCancel = size === 'sm';

    const [editValue, setEditValue] = useState('');
    const [isEditing, setIsEditing] = useState(false);

    const startEditing = () => {
        setEditValue(value !== null ? String(toLocalAmount(value)) : '');
        setIsEditing(true);
    };

    const onSaveValue = async () => {
        const trimmed = editValue.trim();

        // Empty input clears a nullable field back to null (Unpriced / Open to offers)
        if (trimmed === '' && allowClear) {
            if (value === null) {
                setIsEditing(false);
                return;
            }
            try {
                await onSave(null);
                toast.success(clearedMessage ?? savedMessage);
                setIsEditing(false);
                onMutated?.();
            } catch {
                // Store handles rollback + toast
            }
            return;
        }

        const parsed = Number(trimmed);
        if (!Number.isFinite(parsed) || parsed < 0) {
            toast.error(invalidMessage);
            return;
        }

        const usdValue = currency === 'USD' ? parsed : convertToUsd(parsed, currency);
        // Compare formatted display strings — currency-aware (JPY/KRW compare as integers, USD/EUR as 2-decimal)
        if (value !== null && formatPrice(usdValue) === formatPrice(value)) {
            setIsEditing(false);
            return;
        }

        try {
            await onSave(usdValue);
            toast.success(savedMessage);
            setIsEditing(false);
            onMutated?.();
        } catch {
            // Store handles rollback + toast
        }
    };

    if (isEditing) {
        const currencyInfo = CURRENCIES[currency];
        return (
            <div className={classes.editRow}>
                <div className='relative'>
                    <span className={classes.symbol}>{currencyInfo.symbol}</span>
                    <Input
                        autoFocus
                        type='number'
                        min='0'
                        step='any'
                        placeholder={placeholder}
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') void onSaveValue();
                            if (e.key === 'Escape') setIsEditing(false);
                        }}
                        aria-label={inputAriaLabel}
                        className={`${classes.input}${tabular ? ' tabular-nums' : ''}`}
                    />
                </div>
                <Button
                    type='button'
                    size='icon'
                    variant='outline'
                    className={classes.saveButton}
                    onClick={() => void onSaveValue()}
                    aria-label={saveAriaLabel}
                >
                    <Check className={classes.saveIcon} />
                </Button>
                {showCancel && (
                    <Button
                        type='button'
                        size='icon'
                        variant='ghost'
                        className={classes.cancelButton ?? undefined}
                        onClick={() => setIsEditing(false)}
                        aria-label={cancelAriaLabel}
                    >
                        <X className={classes.cancelIcon ?? undefined} />
                    </Button>
                )}
            </div>
        );
    }

    const displayValueClass = classes.displayValue
        ? `${classes.displayValue}${tabular ? ' tabular-nums' : ''}`
        : undefined;

    return (
        <Button
            type='button'
            variant='ghost'
            size='sm'
            onClick={startEditing}
            aria-label={editAriaLabel}
            className={classes.displayButton}
        >
            {value !== null ? (
                <span className={displayValueClass}>{formatPrice(value)}</span>
            ) : (
                <span className='italic text-muted-foreground'>{emptyLabel}</span>
            )}
            <Pencil className={classes.pencil} />
        </Button>
    );
}

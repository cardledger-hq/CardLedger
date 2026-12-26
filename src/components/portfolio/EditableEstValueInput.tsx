'use client';

import { useState, useCallback } from 'react';
import { Input } from '@/src/components/ui/input';
import { Button } from '@/src/components/ui/button';
import { Pencil, Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import {
    useCurrencyStore,
    useFormatPrice,
    useConvertToUsd,
    CURRENCIES
} from '@/src/lib/store/currencyStore';

interface EditableEstValueInputProps {
    id: string;
    initialValue: number | null;
    onMutated?: () => void;
}

export function EditableEstValueInput({
    id,
    initialValue,
    onMutated
}: EditableEstValueInputProps) {
    const currency = useCurrencyStore((s) => s.currency);
    const formatPrice = useFormatPrice();
    const convertToUsd = useConvertToUsd();
    const updateEntry = useCollectionStore((state) => state.updateEntry);

    const toLocalCurrency = useCallback(
        (usdAmount: number) => {
            const decimals =
                new Intl.NumberFormat(CURRENCIES[currency].locale, {
                    style: 'currency',
                    currency
                }).resolvedOptions().maximumFractionDigits ?? 2;
            const rate = useCurrencyStore.getState().rates[currency] ?? 1;
            return Number((usdAmount * rate).toFixed(decimals));
        },
        [currency]
    );

    const [editValue, setEditValue] = useState('');
    const [isEditing, setIsEditing] = useState(false);

    const startEditing = () => {
        setEditValue(initialValue !== null ? String(toLocalCurrency(initialValue)) : '');
        setIsEditing(true);
    };

    const onSave = async () => {
        const trimmed = editValue.trim();

        // Empty input clears customMarketValue back to null (Unpriced)
        if (trimmed === '') {
            if (initialValue === null) {
                setIsEditing(false);
                return;
            }
            try {
                await updateEntry(id, { customMarketValue: null });
                toast.success('Estimated value cleared');
                setIsEditing(false);
                onMutated?.();
            } catch {
                // Store handles rollback + toast
            }
            return;
        }

        const parsed = Number(trimmed);
        if (!Number.isFinite(parsed) || parsed < 0) {
            toast.error('Please enter a valid non-negative value');
            return;
        }

        const usdValue = currency === 'USD' ? parsed : convertToUsd(parsed, currency);
        if (initialValue !== null && formatPrice(usdValue) === formatPrice(initialValue)) {
            setIsEditing(false);
            return;
        }

        try {
            await updateEntry(id, { customMarketValue: usdValue });
            toast.success('Estimated value updated');
            setIsEditing(false);
            onMutated?.();
        } catch {
            // Store handles rollback + toast
        }
    };

    if (isEditing) {
        const currencyInfo = CURRENCIES[currency];
        return (
            <div className='inline-flex items-center gap-1.5'>
                <div className='relative'>
                    <span className='pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground'>
                        {currencyInfo.symbol}
                    </span>
                    <Input
                        autoFocus
                        type='number'
                        min='0'
                        step='any'
                        placeholder='Unpriced'
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') onSave();
                            if (e.key === 'Escape') setIsEditing(false);
                        }}
                        aria-label='Estimated market value'
                        className='h-7 w-28 border-border bg-card pl-6 text-xs'
                    />
                </div>
                <Button
                    type='button'
                    size='icon'
                    variant='outline'
                    className='h-7 w-7 text-green-500 hover:bg-green-500/10 hover:text-green-600'
                    onClick={onSave}
                    aria-label='Save estimated value'
                >
                    <Check className='h-3.5 w-3.5' />
                </Button>
                <Button
                    type='button'
                    size='icon'
                    variant='ghost'
                    className='h-7 w-7 text-muted-foreground'
                    onClick={() => setIsEditing(false)}
                    aria-label='Cancel editing estimated value'
                >
                    <X className='h-3.5 w-3.5' />
                </Button>
            </div>
        );
    }

    return (
        <Button
            type='button'
            variant='ghost'
            size='sm'
            onClick={startEditing}
            className='group h-7 gap-1.5 px-1.5 text-xs font-normal'
        >
            {initialValue !== null ? (
                <span className='font-semibold text-foreground'>{formatPrice(initialValue)}</span>
            ) : (
                <span className='italic text-muted-foreground'>Unpriced</span>
            )}
            <Pencil className='h-3 w-3 text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100' />
        </Button>
    );
}

'use client';

import { useState, useCallback } from 'react';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue
} from '@/src/components/ui/select';
import { Input } from '@/src/components/ui/input';
import { Button } from '@/src/components/ui/button';
import { Check, Pencil, X } from 'lucide-react';
import { toast } from 'sonner';
import { TradeStatus } from '@/prisma/generated/enums';
import { TRADE_STATUS_LABELS } from '@/src/shared-types/wishlist';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import {
    CURRENCIES,
    useConvertToUsd,
    useCurrencyStore,
    useFormatPrice
} from '@/src/lib/store/currencyStore';

const ALL_TRADE_STATUSES: readonly TradeStatus[] = [
    TradeStatus.NONE,
    TradeStatus.FOR_TRADE,
    TradeStatus.FOR_SALE,
    TradeStatus.FOR_TRADE_OR_SALE
];

export function EditableTradeStatusSelect({
    id,
    tradeStatus
}: {
    id: string;
    tradeStatus: TradeStatus;
}) {
    const updateEntry = useCollectionStore((state) => state.updateEntry);

    const handleChange = async (value: string) => {
        const nextStatus = value as TradeStatus;
        if (nextStatus === tradeStatus) return;

        try {
            if (nextStatus === TradeStatus.NONE) {
                await updateEntry(id, { tradeStatus: TradeStatus.NONE, askingPrice: null });
            } else {
                await updateEntry(id, { tradeStatus: nextStatus });
            }
            toast.success(`Availability set to ${TRADE_STATUS_LABELS[nextStatus]}`);
        } catch {
            // Store rolls back and displays error toast
        }
    };

    return (
        <Select value={tradeStatus} onValueChange={handleChange}>
            <SelectTrigger
                aria-label='Availability'
                className='h-7 w-[160px] border-border bg-card text-xs'
            >
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {ALL_TRADE_STATUSES.map((status) => (
                    <SelectItem key={status} value={status} className='text-xs'>
                        {TRADE_STATUS_LABELS[status]}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

export function EditableAskingPriceInput({
    id,
    initialValue
}: {
    id: string;
    initialValue: number | null;
}) {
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

    const [isEditing, setIsEditing] = useState(false);
    const [editValue, setEditValue] = useState('');

    const startEditing = () => {
        setEditValue(initialValue !== null ? String(toLocalCurrency(initialValue)) : '');
        setIsEditing(true);
    };

    const onSave = async () => {
        const trimmed = editValue.trim();

        if (trimmed === '') {
            if (initialValue === null) {
                setIsEditing(false);
                return;
            }
            try {
                await updateEntry(id, { askingPrice: null });
                toast.success('Asking price cleared');
                setIsEditing(false);
            } catch {
                // Store handles rollback + toast
            }
            return;
        }

        const parsed = Number(trimmed);
        if (!Number.isFinite(parsed) || parsed < 0) {
            toast.error('Enter a valid non-negative asking price');
            return;
        }

        const usdValue = currency === 'USD' ? parsed : convertToUsd(parsed, currency);
        if (initialValue !== null && formatPrice(usdValue) === formatPrice(initialValue)) {
            setIsEditing(false);
            return;
        }

        try {
            await updateEntry(id, { askingPrice: usdValue });
            toast.success('Asking price updated');
            setIsEditing(false);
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
                        placeholder='Open to offers'
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') void onSave();
                            if (e.key === 'Escape') setIsEditing(false);
                        }}
                        aria-label='Asking price'
                        className='h-7 w-28 border-border bg-card pl-6 text-xs tabular-nums'
                    />
                </div>
                <Button
                    type='button'
                    size='icon'
                    variant='outline'
                    className='h-7 w-7 text-green-500 hover:bg-green-500/10 hover:text-green-600'
                    onClick={() => void onSave()}
                    aria-label='Save asking price'
                >
                    <Check className='h-3.5 w-3.5' />
                </Button>
                <Button
                    type='button'
                    size='icon'
                    variant='ghost'
                    className='h-7 w-7 text-muted-foreground'
                    onClick={() => setIsEditing(false)}
                    aria-label='Cancel editing asking price'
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
            aria-label='Edit asking price'
            className='group h-7 gap-1.5 px-1.5 text-xs font-normal'
        >
            {initialValue !== null ? (
                <span className='font-semibold tabular-nums text-foreground'>
                    {formatPrice(initialValue)}
                </span>
            ) : (
                <span className='italic text-muted-foreground'>Open to offers</span>
            )}
            <Pencil className='h-3 w-3 text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100' />
        </Button>
    );
}

export function EditableTradeNoteInput({
    id,
    initialNote
}: {
    id: string;
    initialNote: string | null;
}) {
    const updateEntry = useCollectionStore((state) => state.updateEntry);
    const [isEditing, setIsEditing] = useState(false);
    const [editValue, setEditValue] = useState('');

    const startEditing = () => {
        setEditValue(initialNote ?? '');
        setIsEditing(true);
    };

    const onSave = async () => {
        const trimmed = editValue.trim();
        const normalized = trimmed.length > 0 ? trimmed : null;
        if (normalized === (initialNote ?? null)) {
            setIsEditing(false);
            return;
        }

        try {
            await updateEntry(id, { tradeNote: normalized });
            toast.success(normalized ? 'Trade note updated' : 'Trade note cleared');
            setIsEditing(false);
        } catch {
            // Store handles rollback + toast
        }
    };

    if (isEditing) {
        return (
            <div className='inline-flex items-center gap-1.5'>
                <Input
                    autoFocus
                    type='text'
                    maxLength={280}
                    placeholder='e.g. Minty, swirl'
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') void onSave();
                        if (e.key === 'Escape') setIsEditing(false);
                    }}
                    aria-label='Trade note'
                    className='h-7 w-44 border-border bg-card text-xs'
                />
                <Button
                    type='button'
                    size='icon'
                    variant='outline'
                    className='h-7 w-7 text-green-500 hover:bg-green-500/10 hover:text-green-600'
                    onClick={() => void onSave()}
                    aria-label='Save trade note'
                >
                    <Check className='h-3.5 w-3.5' />
                </Button>
                <Button
                    type='button'
                    size='icon'
                    variant='ghost'
                    className='h-7 w-7 text-muted-foreground'
                    onClick={() => setIsEditing(false)}
                    aria-label='Cancel editing trade note'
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
            aria-label='Edit trade note'
            className='group h-7 max-w-[220px] gap-1.5 px-1.5 text-xs font-normal'
        >
            {initialNote ? (
                <span className='truncate font-medium text-foreground'>{initialNote}</span>
            ) : (
                <span className='italic text-muted-foreground'>Add note</span>
            )}
            <Pencil className='h-3 w-3 shrink-0 text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100' />
        </Button>
    );
}

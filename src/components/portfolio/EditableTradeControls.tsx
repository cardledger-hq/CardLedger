'use client';

import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue
} from '@/src/components/ui/select';
import { toast } from 'sonner';
import { TradeStatus } from '@/prisma/generated/enums';
import { TRADE_STATUS_LABELS } from '@/src/shared-types/wishlist';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { EditableCurrencyField } from '@/src/components/portfolio/EditableCurrencyField';
import { EditableTextField } from '@/src/components/portfolio/EditableTextField';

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
    const updateEntry = useCollectionStore((state) => state.updateEntry);

    return (
        <EditableCurrencyField
            value={initialValue}
            allowClear
            tabular
            emptyLabel='Open to offers'
            placeholder='Open to offers'
            inputAriaLabel='Asking price'
            editAriaLabel='Edit asking price'
            saveAriaLabel='Save asking price'
            cancelAriaLabel='Cancel editing asking price'
            invalidMessage='Enter a valid non-negative asking price'
            savedMessage='Asking price updated'
            clearedMessage='Asking price cleared'
            onSave={(usdValue) => updateEntry(id, { askingPrice: usdValue })}
        />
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

    return (
        <EditableTextField
            value={initialNote}
            placeholder='e.g. Minty, swirl'
            emptyLabel='Add note'
            maxLength={280}
            inputAriaLabel='Trade note'
            editAriaLabel='Edit trade note'
            saveAriaLabel='Save trade note'
            cancelAriaLabel='Cancel editing trade note'
            savedMessage='Trade note updated'
            clearedMessage='Trade note cleared'
            onSave={(text) => updateEntry(id, { tradeNote: text })}
        />
    );
}

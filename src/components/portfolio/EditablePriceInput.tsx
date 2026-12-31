'use client';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { EditableCurrencyField } from '@/src/components/portfolio/EditableCurrencyField';

export function EditablePriceInput({
    id,
    initialPrice,
    onMutated
}: {
    id: string;
    initialPrice: number;
    onMutated?: () => void;
}) {
    const updateEntry = useCollectionStore((state) => state.updateEntry);

    return (
        <EditableCurrencyField
            value={initialPrice}
            size='md'
            allowClear={false}
            invalidMessage='Please enter a valid non-negative price'
            savedMessage='Price updated'
            onSave={(usdValue) => updateEntry(id, { purchasePrice: usdValue ?? 0 })}
            onMutated={onMutated}
        />
    );
}

'use client';

import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { EditableCurrencyField } from '@/src/components/portfolio/EditableCurrencyField';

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
    const updateEntry = useCollectionStore((state) => state.updateEntry);

    return (
        <EditableCurrencyField
            value={initialValue}
            allowClear
            emptyLabel='Unpriced'
            placeholder='Unpriced'
            inputAriaLabel='Estimated market value'
            saveAriaLabel='Save estimated value'
            cancelAriaLabel='Cancel editing estimated value'
            invalidMessage='Please enter a valid non-negative value'
            savedMessage='Estimated value updated'
            clearedMessage='Estimated value cleared'
            onSave={(usdValue) => updateEntry(id, { customMarketValue: usdValue })}
            onMutated={onMutated}
        />
    );
}

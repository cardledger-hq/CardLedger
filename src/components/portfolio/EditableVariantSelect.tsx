'use client';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue
} from '@/src/components/ui/select';
import { CardVariant } from '@/prisma/generated/enums';
import { VARIANT_DISPLAY_LABELS } from '@/src/shared-types/wishlist';
import { toast } from 'sonner';
import { useState } from 'react';

export function EditableVariantSelect({
    id,
    initialVariant,
    validVariants
}: {
    id: string;
    initialVariant: CardVariant;
    validVariants: CardVariant[];
}) {
    const updateEntry = useCollectionStore((state) => state.updateEntry);
    const [val, setVal] = useState(initialVariant);
    const [seedVariant, setSeedVariant] = useState(initialVariant);

    // Resync when the prop changes without a remount (e.g. live-entry refresh),
    // keeping the Select controlled by the source of truth while allowing the
    // optimistic pick below to stand during an in-flight save. (E13)
    if (initialVariant !== seedVariant) {
        setSeedVariant(initialVariant);
        setVal(initialVariant);
    }

    const handleChange = async (newValue: string) => {
        const variant = newValue as CardVariant;
        const previousVal = val;
        setVal(variant); // Optimistic UI update

        try {
            await updateEntry(id, { variant });
            toast.success('Variant updated');
        } catch {
            // updateEntry already toasts the error (and rethrows); do not
            // double-toast here. (audit G13)
            setVal(previousVal); // Revert on error
        }
    };

    return (
        <Select value={val} onValueChange={handleChange}>
            <SelectTrigger
                aria-label='Variant'
                className='h-8 w-[140px] border-border bg-card'
            >
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {validVariants.map((v) => (
                    <SelectItem key={v} value={v}>
                        {VARIANT_DISPLAY_LABELS[v]}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

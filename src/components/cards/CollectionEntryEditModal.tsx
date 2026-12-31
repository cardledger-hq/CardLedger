'use client';

import { Button } from '@/src/components/ui/button';
import { ResponsiveModal } from '@/src/components/ui/responsive-modal';
import { CollectionEntryEditPanel } from '@/src/components/cards/CollectionEntryEditPanel';
import type { CollectionEntryDetailItem } from '@/src/components/cards/CollectionEntryDetailModal';

/**
 * Focused "Edit listing" dialog for a single copy's trade-surface fields
 * (variant, condition/grade, availability, asking / trade value, trade note).
 * Reuses `CollectionEntryEditPanel` — the same self-saving editor as the
 * copy-detail modal — so editing behaves identically everywhere.
 */
export function CollectionEntryEditModal({
    isOpen,
    onClose,
    item
}: {
    isOpen: boolean;
    onClose: () => void;
    item: CollectionEntryDetailItem | null;
}) {
    if (!isOpen || !item) return null;

    const subtitle = `${item.setName} #${item.cardNumber}`;

    return (
        <ResponsiveModal
            open={isOpen}
            onOpenChange={(open) => !open && onClose()}
            title='Edit listing'
            description={`${item.cardName} · ${subtitle}`}
            contentClassName='sm:max-w-lg'
            footer={
                <Button type='button' variant='outline' size='sm' onClick={onClose}>
                    Done
                </Button>
            }
        >
            <CollectionEntryEditPanel key={item.id} item={item} />
        </ResponsiveModal>
    );
}

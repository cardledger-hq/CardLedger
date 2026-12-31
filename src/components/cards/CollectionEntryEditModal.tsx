'use client';

import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/src/components/ui/dialog';
import {
    Drawer,
    DrawerContent,
    DrawerDescription,
    DrawerFooter,
    DrawerHeader,
    DrawerTitle
} from '@/src/components/ui/drawer';
import { Button } from '@/src/components/ui/button';
import { CollectionEntryEditPanel } from '@/src/components/cards/CollectionEntryEditPanel';
import type { CollectionEntryDetailItem } from '@/src/components/cards/CollectionEntryDetailModal';
import { useIsSmUp } from '@/hooks/useMediaQuery';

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
    const isDesktop = useIsSmUp();

    if (!isOpen || !item) return null;

    const subtitle = `${item.setName} #${item.cardNumber}`;

    const body = <CollectionEntryEditPanel key={item.id} item={item} />;

    const footer = (
        <Button type='button' variant='outline' size='sm' onClick={onClose}>
            Done
        </Button>
    );

    if (isDesktop) {
        return (
            <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
                <DialogContent className='sm:max-w-lg'>
                    <DialogHeader>
                        <DialogTitle>Edit listing</DialogTitle>
                        <DialogDescription>
                            {item.cardName} · {subtitle}
                        </DialogDescription>
                    </DialogHeader>
                    {body}
                    <DialogFooter>{footer}</DialogFooter>
                </DialogContent>
            </Dialog>
        );
    }

    return (
        <Drawer open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DrawerContent className='max-h-[88dvh]'>
                <DrawerHeader className='text-left'>
                    <DrawerTitle>Edit listing</DrawerTitle>
                    <DrawerDescription>
                        {item.cardName} · {subtitle}
                    </DrawerDescription>
                </DrawerHeader>
                <div className='overflow-y-auto px-4 pb-2'>{body}</div>
                <DrawerFooter>{footer}</DrawerFooter>
            </DrawerContent>
        </Drawer>
    );
}

'use client';

import { useState, useMemo } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter
} from '@/src/components/ui/dialog';
import { Button } from '@/src/components/ui/button';
import {
    analyzeBinderResize,
    BinderResizeMode,
    SlotPositionedEntry
} from '@/src/shared-types/binder';
import { AlertTriangle, LayoutGrid } from 'lucide-react';

export interface BinderResizeModalProps {
    isOpen: boolean;
    onClose: () => void;
    binderName: string;
    oldCols: number;
    oldRows: number;
    newCols: number;
    newRows: number;
    entries: readonly SlotPositionedEntry[];
    onConfirm: (mode: BinderResizeMode) => void | Promise<void>;
}

export function BinderResizeModal(props: BinderResizeModalProps) {
    if (!props.isOpen) return null;
    const key = `${props.oldCols}x${props.oldRows}->${props.newCols}x${props.newRows}`;
    return <BinderResizeModalContent key={key} {...props} />;
}

function BinderResizeModalContent({
    isOpen,
    onClose,
    binderName,
    oldCols,
    oldRows,
    newCols,
    newRows,
    entries,
    onConfirm
}: BinderResizeModalProps) {
    const analysis = useMemo(
        () => analyzeBinderResize(entries, oldCols, oldRows, newCols, newRows),
        [entries, oldCols, oldRows, newCols, newRows]
    );

    const isClippedDownsize = analysis.kind === 'downsize_clipped';
    const [selectedMode, setSelectedMode] = useState<BinderResizeMode>(
        isClippedDownsize ? 'reflow' : 'keep_pages'
    );
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSubmit = async () => {
        setIsSubmitting(true);
        try {
            await onConfirm(selectedMode);
            onClose();
        } finally {
            setIsSubmitting(false);
        }
    };

    const options: Array<{
        value: BinderResizeMode;
        title: string;
        description: string;
    }> = isClippedDownsize
        ? [
              {
                  value: 'reflow',
                  title: 'Reflow cards',
                  description:
                      'Keep each slot index and let cards flow naturally into the smaller page size.'
              },
              {
                  value: 'compact',
                  title: 'Compact slots',
                  description:
                      'Close empty pocket gaps and pack all cards sequentially starting at Page 1.'
              }
          ]
        : [
              {
                  value: 'keep_pages',
                  title: 'Keep pages intact (recommended)',
                  description:
                      'Every card stays on its exact page, row, and column; new outer pockets start empty.'
              },
              {
                  value: 'reflow',
                  title: 'Reflow cards',
                  description:
                      'Keep raw slot order and let cards fill the new grid dimensions naturally.'
              }
          ];

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className='sm:max-w-md'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        {isClippedDownsize ? (
                            <AlertTriangle className='h-4 w-4 text-amber-500' />
                        ) : (
                            <LayoutGrid className='h-4 w-4 text-muted-foreground' />
                        )}
                        <span>
                            Resize {binderName} ({oldCols}×{oldRows} → {newCols}×{newRows})
                        </span>
                    </DialogTitle>
                    <DialogDescription>
                        {isClippedDownsize
                            ? `${analysis.clippedCount} ${
                                  analysis.clippedCount === 1 ? 'card sits' : 'cards sit'
                              } in removed outer columns or rows and will cause the binder to reflow across pages.`
                            : 'Choose how existing cards should map into the larger grid.'}
                    </DialogDescription>
                </DialogHeader>

                <div className='space-y-2' role='radiogroup' aria-label='Resize mode'>
                    {options.map((opt) => {
                        const active = selectedMode === opt.value;
                        return (
                            <button
                                key={opt.value}
                                type='button'
                                role='radio'
                                aria-checked={active}
                                onClick={() => setSelectedMode(opt.value)}
                                className={`flex w-full flex-col gap-0.5 rounded-lg border p-3 text-left transition-colors ${
                                    active
                                        ? 'border-primary bg-primary/5 ring-1 ring-primary/40'
                                        : 'border-border bg-card hover:bg-accent/50'
                                }`}
                            >
                                <span className='text-sm font-medium text-foreground'>
                                    {opt.title}
                                </span>
                                <span className='text-xs text-muted-foreground'>
                                    {opt.description}
                                </span>
                            </button>
                        );
                    })}
                </div>

                <DialogFooter className='gap-2 sm:gap-0'>
                    <Button type='button' variant='outline' onClick={onClose}>
                        Cancel
                    </Button>
                    <Button type='button' disabled={isSubmitting} onClick={() => void handleSubmit()}>
                        {isClippedDownsize ? 'Resize & reflow' : 'Resize binder'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

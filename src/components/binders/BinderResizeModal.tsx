'use client';

import { useState, useMemo, useRef } from 'react';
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
    const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

    const handleSubmit = async () => {
        setIsSubmitting(true);
        try {
            await onConfirm(selectedMode);
            onClose();
        } catch {
            // Store already rolled back and displayed an error toast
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

    const handleOptionKeyDown = (
        e: React.KeyboardEvent<HTMLButtonElement>,
        currentIndex: number
    ) => {
        let nextIndex: number | null = null;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
            nextIndex = (currentIndex + 1) % options.length;
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
            nextIndex = (currentIndex - 1 + options.length) % options.length;
        }
        if (nextIndex === null) return;
        e.preventDefault();
        setSelectedMode(options[nextIndex].value);
        optionRefs.current[nextIndex]?.focus();
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className='sm:max-w-md'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        {isClippedDownsize ? (
                            <AlertTriangle
                                className='h-4 w-4 text-amber-500'
                                aria-hidden='true'
                            />
                        ) : (
                            <LayoutGrid
                                className='h-4 w-4 text-muted-foreground'
                                aria-hidden='true'
                            />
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
                    {options.map((opt, idx) => {
                        const active = selectedMode === opt.value;
                        return (
                            <button
                                key={opt.value}
                                ref={(el) => {
                                    optionRefs.current[idx] = el;
                                }}
                                type='button'
                                role='radio'
                                aria-checked={active}
                                tabIndex={active ? 0 : -1}
                                onClick={() => setSelectedMode(opt.value)}
                                onKeyDown={(e) => handleOptionKeyDown(e, idx)}
                                className={`flex w-full flex-col gap-0.5 rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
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

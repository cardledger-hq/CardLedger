'use client';

import { useMemo, useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter
} from '@/src/components/ui/dialog';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle
} from '@/src/components/ui/alert-dialog';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { BinderVisibility } from '@/prisma/generated/enums';
import {
    BINDER_COLORS,
    BINDER_PRESETS,
    BinderColor,
    BinderCoverCrop,
    BinderResizeMode,
    analyzeBinderResize
} from '@/src/shared-types/binder';
import {
    BINDER_COLOR_STYLES,
    DEFAULT_NEW_BINDER_COLS,
    DEFAULT_NEW_BINDER_ROWS
} from '@/src/shared-types/binderView';
import { useBinderStore, FrontendBinder } from '@/src/lib/store/binderStore';
import { useProfileStore } from '@/src/lib/store/profileStore';
import { useIsOffline } from '@/src/providers/OfflineProvider';
import { CardArtCropEditor } from '@/src/components/cards/CardArtCropEditor';
import { ClaimUsernameModal } from '@/src/components/profile/ClaimUsernameModal';
import { ChevronDown, Loader2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { BinderResizeModal } from './BinderResizeModal';

export interface BinderFormModalProps {
    isOpen: boolean;
    onClose: () => void;
    /** When provided, edits this binder; otherwise creates a new one defaulting to 4x3. */
    editingBinder?: FrontendBinder | null;
    onCreated?: (binder: FrontendBinder) => void;
    onDeleted?: () => void;
    /** Notifies parent when the follow-up BinderResizeModal opens/closes. */
    onResizeModalOpenChange?: (open: boolean) => void;
}

interface PendingResizeRequest {
    binderId: string;
    binderName: string;
    oldCols: number;
    oldRows: number;
    newCols: number;
    newRows: number;
}

export function BinderFormModal(props: BinderFormModalProps) {
    const [pendingResize, setPendingResize] = useState<PendingResizeRequest | null>(null);
    const allBinderEntries = useBinderStore((s) => s.entries);
    const resizeBinder = useBinderStore((s) => s.resizeBinder);

    const updatePendingResize = (next: PendingResizeRequest | null) => {
        setPendingResize(next);
        props.onResizeModalOpenChange?.(Boolean(next));
    };

    const pendingEntries = useMemo(
        () =>
            pendingResize
                ? allBinderEntries.filter((e) => e.binderId === pendingResize.binderId)
                : [],
        [allBinderEntries, pendingResize]
    );

    if (!props.isOpen && !pendingResize) return null;

    const key = props.editingBinder ? `edit-${props.editingBinder.id}` : 'create-new';

    const handleConfirmResize = async (mode: BinderResizeMode) => {
        if (!pendingResize) return;
        await resizeBinder(
            pendingResize.binderId,
            pendingResize.newCols,
            pendingResize.newRows,
            mode
        );
        toast.success(`Resized to ${pendingResize.newCols}×${pendingResize.newRows}`);
        updatePendingResize(null);
    };

    return (
        <>
            {props.isOpen && (
                <BinderFormModalContent
                    key={key}
                    {...props}
                    onRequestResize={(req) => updatePendingResize(req)}
                />
            )}
            {pendingResize && (
                <BinderResizeModal
                    isOpen
                    onClose={() => updatePendingResize(null)}
                    binderName={pendingResize.binderName}
                    oldCols={pendingResize.oldCols}
                    oldRows={pendingResize.oldRows}
                    newCols={pendingResize.newCols}
                    newRows={pendingResize.newRows}
                    entries={pendingEntries}
                    onConfirm={handleConfirmResize}
                />
            )}
        </>
    );
}

function BinderFormModalContent({
    isOpen,
    onClose,
    editingBinder = null,
    onCreated,
    onDeleted,
    onRequestResize
}: BinderFormModalProps & {
    onRequestResize: (req: PendingResizeRequest) => void;
}) {
    const isEdit = Boolean(editingBinder);
    const createBinder = useBinderStore((s) => s.createBinder);
    const updateBinder = useBinderStore((s) => s.updateBinder);
    const deleteBinder = useBinderStore((s) => s.deleteBinder);
    const resizeBinder = useBinderStore((s) => s.resizeBinder);
    const allBinderEntries = useBinderStore((s) => s.entries);
    const userProfile = useProfileStore((s) => s.profile);
    const isOffline = useIsOffline();

    const [name, setName] = useState(editingBinder?.name ?? '');
    const [description, setDescription] = useState(editingBinder?.description ?? '');
    const [cols, setCols] = useState(editingBinder?.cols ?? DEFAULT_NEW_BINDER_COLS);
    const [rows, setRows] = useState(editingBinder?.rows ?? DEFAULT_NEW_BINDER_ROWS);
    const [color, setColor] = useState<BinderColor>(
        editingBinder?.color && BINDER_COLORS.includes(editingBinder.color as BinderColor)
            ? (editingBinder.color as BinderColor)
            : 'slate'
    );
    const defaultNewVisibility =
        userProfile !== null && userProfile.username === null
            ? BinderVisibility.PRIVATE
            : BinderVisibility.PUBLIC;
    const [visibility, setVisibility] = useState<BinderVisibility>(
        editingBinder?.visibility ?? defaultNewVisibility
    );
    const [hidePrices, setHidePrices] = useState(Boolean(editingBinder?.hidePrices));
    const [coverCardId, setCoverCardId] = useState<string | null>(
        editingBinder?.coverCardId ?? null
    );
    const [coverSectionOpen, setCoverSectionOpen] = useState(
        Boolean(editingBinder?.coverCardId)
    );
    const [coverCrop, setCoverCrop] = useState<BinderCoverCrop>({
        x: editingBinder?.coverCrop?.x ?? 50,
        y: editingBinder?.coverCrop?.y ?? 50,
        zoom: editingBinder?.coverCrop?.zoom ?? 1,
        rotate: editingBinder?.coverCrop?.rotate ?? 0
    });
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
    const [claimUsernameOpen, setClaimUsernameOpen] = useState(false);

    const binderEntries = useMemo(
        () =>
            editingBinder
                ? allBinderEntries.filter((e) => e.binderId === editingBinder.id)
                : [],
        [allBinderEntries, editingBinder]
    );

    const layoutChanged = Boolean(
        editingBinder && (cols !== editingBinder.cols || rows !== editingBinder.rows)
    );

    const resizeAnalysis = useMemo(() => {
        if (!editingBinder || !layoutChanged) return null;
        return analyzeBinderResize(
            binderEntries,
            editingBinder.cols,
            editingBinder.rows,
            cols,
            rows
        );
    }, [editingBinder, layoutChanged, binderEntries, cols, rows]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmedName = name.trim();
        if (!trimmedName) {
            toast.error('Enter a binder name.');
            return;
        }

        setIsSubmitting(true);
        try {
            if (isEdit && editingBinder) {
                await updateBinder(editingBinder.id, {
                    name: trimmedName,
                    description: description.trim() || null,
                    visibility,
                    hidePrices,
                    color,
                    coverCardId,
                    coverCrop: coverCardId ? coverCrop : null
                });
                if (layoutChanged) {
                    if (resizeAnalysis?.kind === 'downsize_lossless') {
                        await resizeBinder(editingBinder.id, cols, rows, 'keep_pages');
                        toast.success(
                            isOffline
                                ? 'Binder saved locally — reconnect to sync across devices.'
                                : 'Binder settings saved'
                        );
                        onClose();
                    } else {
                        onRequestResize({
                            binderId: editingBinder.id,
                            binderName: trimmedName,
                            oldCols: editingBinder.cols,
                            oldRows: editingBinder.rows,
                            newCols: cols,
                            newRows: rows
                        });
                        onClose();
                    }
                } else {
                    toast.success(
                        isOffline
                            ? 'Binder saved locally — reconnect to sync across devices.'
                            : 'Binder settings saved'
                    );
                    onClose();
                }
            } else {
                const created = await createBinder({
                    name: trimmedName,
                    description: description.trim() || null,
                    cols,
                    rows,
                    visibility,
                    hidePrices,
                    color,
                    coverCardId,
                    coverCrop: coverCardId ? coverCrop : null
                });
                if (created) {
                    toast.success(
                        isOffline
                            ? 'Binder saved locally — reconnect to sync across devices.'
                            : 'Binder created'
                    );
                    onCreated?.(created);
                    onClose();
                }
            }
        } catch {
            // Store rolls back and shows error toast
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDelete = async () => {
        if (!editingBinder) return;
        await deleteBinder(editingBinder.id);
        toast.success('Binder deleted');
        setConfirmDeleteOpen(false);
        onClose();
        onDeleted?.();
    };

    return (
        <>
            <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
                <DialogContent className='flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg'>
                    <DialogHeader className='shrink-0 border-b border-border px-4 py-4 pr-10 sm:px-6'>
                        <DialogTitle>{isEdit ? 'Binder settings' : 'Create binder'}</DialogTitle>
                        <DialogDescription>
                            {isEdit
                                ? 'Update binder details, layout, spine color, privacy, or cover card.'
                                : 'Choose a layout, spine accent, and visibility for your new binder.'}
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={handleSubmit} className='flex min-h-0 flex-1 flex-col'>
                        <div className='min-w-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6'>
                        <div className='space-y-1.5'>
                            <Label htmlFor='binder-name-input'>Binder name</Label>
                            <Input
                                id='binder-name-input'
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder='e.g. Trade Binder, 151 Master Set'
                                maxLength={80}
                                autoFocus
                                className='bg-background'
                            />
                        </div>

                        <div className='space-y-1.5'>
                            <Label htmlFor='binder-desc-input'>Description (optional)</Label>
                            <Input
                                id='binder-desc-input'
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder='Short note about what this binder holds'
                                maxLength={500}
                                className='bg-background'
                            />
                        </div>

                        {/* Layout preset selector (create & edit — edit safely handles resizing on save) */}
                        <div
                            role='group'
                            aria-labelledby='binder-layout-group-label'
                            className='space-y-1.5'
                        >
                            <span
                                id='binder-layout-group-label'
                                className='block text-sm font-medium leading-none'
                            >
                                Page layout
                            </span>
                            <div className='grid grid-cols-3 gap-2'>
                                {BINDER_PRESETS.map((preset) => {
                                    const active = cols === preset.cols && rows === preset.rows;
                                    return (
                                        <button
                                            key={preset.id}
                                            type='button'
                                            aria-pressed={active}
                                            onClick={() => {
                                                setCols(preset.cols);
                                                setRows(preset.rows);
                                            }}
                                            className={`rounded-lg border px-2 py-2 text-center text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                                active
                                                    ? 'border-primary bg-primary text-primary-foreground'
                                                    : 'border-border bg-card text-muted-foreground hover:text-foreground'
                                            }`}
                                        >
                                            <div className='font-semibold'>
                                                {preset.cols}×{preset.rows}
                                            </div>
                                            <div
                                                className={`text-[11px] ${
                                                    active
                                                        ? 'text-primary-foreground/80'
                                                        : 'text-muted-foreground'
                                                }`}
                                            >
                                                {preset.slotsPerPage}/page
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                            {isEdit && (
                                <p className='text-[11px] text-muted-foreground'>
                                    {!layoutChanged
                                        ? 'Changing grid size may reflow cards across pages.'
                                        : resizeAnalysis?.kind === 'downsize_lossless'
                                          ? 'Outer pockets are empty — pages will stay intact on save.'
                                          : resizeAnalysis?.kind === 'upsize'
                                            ? "You'll choose whether to keep pages intact or reflow on save."
                                            : `${resizeAnalysis?.clippedCount ?? 0} ${
                                                  resizeAnalysis?.clippedCount === 1
                                                      ? 'card sits'
                                                      : 'cards sit'
                                              } in removed columns or rows — you'll confirm reflow on save.`}
                                </p>
                            )}
                        </div>

                        {/* 11-color vinyl spine accent picker */}
                        <div
                            role='group'
                            aria-labelledby='binder-color-group-label'
                            className='space-y-1.5'
                        >
                            <span
                                id='binder-color-group-label'
                                className='block text-sm font-medium leading-none'
                            >
                                Spine color
                            </span>
                            <div className='flex flex-wrap gap-2'>
                                {BINDER_COLORS.map((c) => {
                                    const style = BINDER_COLOR_STYLES[c];
                                    const active = color === c;
                                    return (
                                        <button
                                            key={c}
                                            type='button'
                                            aria-label={style.label}
                                            aria-pressed={active}
                                            title={style.label}
                                            onClick={() => setColor(c)}
                                            className={`flex h-7 w-7 items-center justify-center rounded-full border-2 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                                active
                                                    ? 'scale-110 border-foreground ring-2 ring-ring/50'
                                                    : 'border-transparent hover:scale-105'
                                            }`}
                                        >
                                            <span
                                                className={`h-5 w-5 rounded-full border border-foreground/20 ${style.swatchBg}`}
                                            />
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Visibility & Hide Prices */}
                        <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                            <div
                                role='group'
                                aria-labelledby='binder-visibility-group-label'
                                className='space-y-1.5'
                            >
                                <span
                                    id='binder-visibility-group-label'
                                    className='block text-sm font-medium leading-none'
                                >
                                    Visibility
                                </span>
                                <div className='grid grid-cols-2 rounded-md border border-border bg-muted/40 p-0.5'>
                                    <button
                                        type='button'
                                        aria-pressed={visibility === BinderVisibility.PUBLIC}
                                        onClick={() => {
                                            if (
                                                userProfile !== null &&
                                                userProfile.username === null
                                            ) {
                                                setClaimUsernameOpen(true);
                                                return;
                                            }
                                            setVisibility(BinderVisibility.PUBLIC);
                                        }}
                                        className={`rounded-sm px-2 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                            visibility === BinderVisibility.PUBLIC
                                                ? 'bg-card text-foreground shadow-sm'
                                                : 'text-muted-foreground hover:text-foreground'
                                        }`}
                                    >
                                        Public
                                    </button>
                                    <button
                                        type='button'
                                        aria-pressed={visibility === BinderVisibility.PRIVATE}
                                        onClick={() => setVisibility(BinderVisibility.PRIVATE)}
                                        className={`rounded-sm px-2 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                            visibility === BinderVisibility.PRIVATE
                                                ? 'bg-card text-foreground shadow-sm'
                                                : 'text-muted-foreground hover:text-foreground'
                                        }`}
                                    >
                                        Private
                                    </button>
                                </div>
                            </div>

                            <div className='flex items-end'>
                                <label className='flex h-9 w-full cursor-pointer items-center gap-2 rounded-md border border-border bg-muted/20 px-3 text-xs'>
                                    <input
                                        type='checkbox'
                                        checked={hidePrices}
                                        onChange={(e) => setHidePrices(e.target.checked)}
                                        className='h-3.5 w-3.5 accent-primary'
                                    />
                                    <span>Hide market values</span>
                                </label>
                            </div>
                        </div>

                        {/* Collapsible optional custom cover card + pan/zoom/rotate */}
                        <div className='space-y-2 rounded-lg border border-border bg-muted/15 p-2.5'>
                            <button
                                type='button'
                                aria-expanded={coverSectionOpen}
                                onClick={() => setCoverSectionOpen((open) => !open)}
                                className='flex w-full items-center justify-between gap-2 rounded-md px-1 py-0.5 text-left text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                            >
                                <span>Custom cover card (optional)</span>
                                <span className='flex items-center gap-2'>
                                    <span className='rounded-full border border-border bg-card px-2 py-0.5 text-[10px] font-medium text-muted-foreground'>
                                        {coverCardId ? 'Custom art' : '2×2 mosaic'}
                                    </span>
                                    <ChevronDown
                                        className={`h-4 w-4 text-muted-foreground transition-transform ${
                                            coverSectionOpen ? 'rotate-180' : ''
                                        }`}
                                        aria-hidden='true'
                                    />
                                </span>
                            </button>

                            {coverSectionOpen && (
                                <CardArtCropEditor
                                    cardId={coverCardId}
                                    crop={coverCrop}
                                    onChangeCardId={setCoverCardId}
                                    onChangeCrop={setCoverCrop}
                                    shape='card'
                                    groupLabel='Cover card artwork'
                                    groupLabelId='binder-cover-group-label'
                                    searchPlaceholder='Search card art for cover…'
                                    searchAriaLabel='Search card art for cover'
                                    setFilterAriaLabel='Filter cover cards by set'
                                    emptyHint='Defaults to a 2×2 mosaic of your first 4 binder cards.'
                                    clearLabel='Use 2×2 mosaic'
                                    selectAriaLabel={(cardName, setName) =>
                                        `Select ${cardName} (${setName}) as cover`
                                    }
                                />
                            )}
                        </div>
                        </div>

                        <DialogFooter className='shrink-0 flex-col-reverse gap-2 border-t border-border bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6'>
                            <div className='flex items-center gap-2'>
                                {isEdit && (
                                    <Button
                                        type='button'
                                        variant='outline'
                                        size='sm'
                                        onClick={() => setConfirmDeleteOpen(true)}
                                        className='border-red-500/40 text-red-600 hover:bg-destructive hover:text-destructive-foreground dark:border-red-400/40 dark:text-red-400'
                                    >
                                        <Trash2 className='mr-1.5 h-3.5 w-3.5' aria-hidden='true' />
                                        Delete binder
                                    </Button>
                                )}
                                {isOffline && (
                                    <span className='text-[11px] text-amber-600 dark:text-amber-400'>
                                        Saves locally · reconnect to sync
                                    </span>
                                )}
                            </div>
                            <div className='flex items-center justify-end gap-2'>
                                <Button type='button' variant='outline' onClick={onClose}>
                                    Cancel
                                </Button>
                                <Button type='submit' disabled={isSubmitting}>
                                    {isEdit && isSubmitting && (
                                        <Loader2
                                            className='mr-2 h-4 w-4 animate-spin'
                                            aria-hidden='true'
                                        />
                                    )}
                                    {isEdit ? 'Save changes' : 'Create binder'}
                                </Button>
                            </div>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <AlertDialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete {editingBinder?.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This removes the binder layout only. Your owned cards stay safe in your
                            collection.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => void handleDelete()}
                            className='bg-destructive text-destructive-foreground hover:bg-destructive/90'
                        >
                            Delete binder
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <ClaimUsernameModal
                isOpen={claimUsernameOpen}
                onClose={() => setClaimUsernameOpen(false)}
                title='Claim a @username to publish'
                description='Set your @username first so your public binder has a personal link under /u/username.'
                onClaimed={() => setVisibility(BinderVisibility.PUBLIC)}
            />
        </>
    );
}

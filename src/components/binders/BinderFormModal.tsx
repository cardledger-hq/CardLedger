'use client';

import { forwardRef, HTMLAttributes, useEffect, useMemo, useRef, useState } from 'react';
import { VirtuosoGrid, VirtuosoGridHandle, VirtuosoGridProps } from 'react-virtuoso';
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
import { FrontendBinder, useBinderStore } from '@/src/lib/store/binderStore';
import { useCardStore } from '@/src/lib/store/cardStore';
import { NormalizedCard } from '@/src/shared-types/card-index';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import { Loader2, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { BinderResizeModal } from './BinderResizeModal';
import { BinderSetFilter } from './BinderSetFilter';

const CoverGridList = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
    ({ children, ...props }, ref) => (
        <div ref={ref} {...props} className='grid grid-cols-4 gap-1.5 py-0.5 pr-1'>
            {children}
        </div>
    )
);
CoverGridList.displayName = 'CoverGridList';

const CoverGridItem = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>((props, ref) => (
    <div ref={ref} {...props} className='w-full min-w-0' />
));
CoverGridItem.displayName = 'CoverGridItem';

const coverGridComponents: VirtuosoGridProps<unknown, undefined>['components'] = {
    List: CoverGridList,
    Item: CoverGridItem
};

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

    const cardMap = useCardStore((s) => s.cardMap);
    const cards = useCardStore((s) => s.cards);
    const names = useCardStore((s) => s.names);
    const sets = useCardStore((s) => s.sets);
    const setIndex = useCardStore((s) => s.setIndex);
    const ufInstance = useCardStore((s) => s.ufInstance);
    const searchHaystack = useCardStore((s) => s.searchHaystack);

    const [name, setName] = useState(editingBinder?.name ?? '');
    const [description, setDescription] = useState(editingBinder?.description ?? '');
    const [cols, setCols] = useState(editingBinder?.cols ?? DEFAULT_NEW_BINDER_COLS);
    const [rows, setRows] = useState(editingBinder?.rows ?? DEFAULT_NEW_BINDER_ROWS);
    const [color, setColor] = useState<BinderColor>(
        editingBinder?.color && BINDER_COLORS.includes(editingBinder.color as BinderColor)
            ? (editingBinder.color as BinderColor)
            : 'slate'
    );
    const [visibility, setVisibility] = useState<BinderVisibility>(
        editingBinder?.visibility ?? BinderVisibility.PRIVATE
    );
    const [hidePrices, setHidePrices] = useState(Boolean(editingBinder?.hidePrices));
    const [coverCardId, setCoverCardId] = useState<string | null>(
        editingBinder?.coverCardId ?? null
    );
    const [coverCrop, setCoverCrop] = useState<BinderCoverCrop>({
        x: editingBinder?.coverCrop?.x ?? 50,
        y: editingBinder?.coverCrop?.y ?? 50,
        zoom: editingBinder?.coverCrop?.zoom ?? 1,
        rotate: editingBinder?.coverCrop?.rotate ?? 0
    });
    const [coverCropDraft, setCoverCropDraft] = useState({
        x: String(editingBinder?.coverCrop?.x ?? 50),
        y: String(editingBinder?.coverCrop?.y ?? 50),
        zoom: String(editingBinder?.coverCrop?.zoom ?? 1),
        rotate: String(editingBinder?.coverCrop?.rotate ?? 0)
    });

    const updateCropField = (
        field: 'x' | 'y' | 'zoom' | 'rotate',
        rawValue: string,
        min: number,
        max: number
    ) => {
        setCoverCropDraft((prev) => ({ ...prev, [field]: rawValue }));
        const parsed = Number(rawValue);
        if (rawValue.trim() !== '' && Number.isFinite(parsed)) {
            const clamped = Math.min(max, Math.max(min, parsed));
            setCoverCrop((prev) => ({ ...prev, [field]: clamped }));
        }
    };

    const commitCropFieldBlur = (
        field: 'x' | 'y' | 'zoom' | 'rotate',
        min: number,
        max: number,
        fallback: number
    ) => {
        const parsed = Number(coverCropDraft[field]);
        const clamped =
            coverCropDraft[field].trim() !== '' && Number.isFinite(parsed)
                ? Math.min(max, Math.max(min, parsed))
                : fallback;
        setCoverCrop((prev) => ({ ...prev, [field]: clamped }));
        setCoverCropDraft((prev) => ({ ...prev, [field]: String(clamped) }));
    };

    const resetCoverCrop = () => {
        setCoverCrop({ x: 50, y: 50, zoom: 1, rotate: 0 });
        setCoverCropDraft({ x: '50', y: '50', zoom: '1', rotate: '0' });
    };
    const [coverSearch, setCoverSearch] = useState('');
    const [coverSetId, setCoverSetId] = useState('ALL');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

    const coverGridRef = useRef<VirtuosoGridHandle | null>(null);

    const coverMatches = useMemo(() => {
        const rawQuery = coverSearch.trim();
        const lowerQuery = rawQuery.toLowerCase();
        if (!rawQuery && coverSetId === 'ALL') return [];
        const results: Array<{ id: string; name: string; setName: string; img: string }> = [];

        const pushCard = (card: NormalizedCard) => {
            const setInfo = sets[card.s];
            const setId = setInfo?.id ?? '';
            if (coverSetId !== 'ALL' && setId !== coverSetId) {
                return;
            }
            results.push({
                id: card.id,
                name: names[card.n] ?? '',
                setName: setInfo?.name ?? '',
                img: card.img ?? `cards/${card.id}`
            });
        };

        if (rawQuery && ufInstance && searchHaystack && searchHaystack.length > 0 && cards?.length) {
            const [idxs, info, order] = ufInstance.search(searchHaystack, rawQuery);
            if (order && info) {
                for (let i = 0; i < order.length; i++) {
                    const card = cards[info.idx[order[i]]];
                    if (card) pushCard(card);
                }
            } else if (idxs) {
                for (let i = 0; i < idxs.length; i++) {
                    const card = cards[idxs[i]];
                    if (card) pushCard(card);
                }
            }
            return results;
        }

        const pushIfMatch = (card: NonNullable<ReturnType<typeof cardMap.get>>) => {
            const setInfo = sets[card.s];
            const setId = setInfo?.id ?? '';
            if (coverSetId !== 'ALL' && setId !== coverSetId) {
                return;
            }
            const cardName = names[card.n] ?? '';
            const setName = setInfo?.name ?? '';
            if (
                lowerQuery &&
                !cardName.toLowerCase().includes(lowerQuery) &&
                !setName.toLowerCase().includes(lowerQuery) &&
                !card.num.toLowerCase().includes(lowerQuery) &&
                !card.id.toLowerCase().includes(lowerQuery)
            ) {
                return;
            }
            results.push({
                id: card.id,
                name: cardName,
                setName,
                img: card.img ?? `cards/${card.id}`
            });
        };

        const indexedSetCardIds = coverSetId !== 'ALL' ? setIndex?.get(coverSetId) : undefined;
        if (indexedSetCardIds && indexedSetCardIds.size > 0) {
            for (const cardId of indexedSetCardIds) {
                const card = cardMap.get(cardId);
                if (card) pushIfMatch(card);
            }
        } else {
            for (const card of cardMap.values()) {
                pushIfMatch(card);
            }
        }

        return results;
    }, [coverSearch, coverSetId, cardMap, cards, names, sets, setIndex, ufInstance, searchHaystack]);

    useEffect(() => {
        coverGridRef.current?.scrollTo({ top: 0 });
    }, [coverSearch, coverSetId]);

    const selectedCoverImg = useMemo(() => {
        if (!coverCardId) return null;
        const card = cardMap.get(coverCardId);
        return card?.img ?? `cards/${coverCardId}`;
    }, [coverCardId, cardMap]);

    const selectedCoverName = useMemo(() => {
        if (!coverCardId) return null;
        const card = cardMap.get(coverCardId);
        return card ? (names[card.n] ?? coverCardId) : coverCardId;
    }, [coverCardId, cardMap, names]);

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
                        toast.success('Binder settings saved');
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
                    toast.success('Binder settings saved');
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
                    toast.success('Binder created');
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
                <DialogContent className='max-h-[90vh] overflow-y-auto overflow-x-hidden px-4 sm:max-w-lg sm:px-6'>
                    <DialogHeader>
                        <DialogTitle>{isEdit ? 'Binder settings' : 'Create binder'}</DialogTitle>
                        <DialogDescription>
                            {isEdit
                                ? 'Update binder details, layout, spine color, privacy, or cover card.'
                                : 'Choose a layout, spine accent, and visibility for your new binder.'}
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={handleSubmit} className='min-w-0 space-y-4'>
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
                                    <button
                                        type='button'
                                        aria-pressed={visibility === BinderVisibility.PUBLIC}
                                        onClick={() => setVisibility(BinderVisibility.PUBLIC)}
                                        className={`rounded-sm px-2 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                            visibility === BinderVisibility.PUBLIC
                                                ? 'bg-card text-foreground shadow-sm'
                                                : 'text-muted-foreground hover:text-foreground'
                                        }`}
                                    >
                                        Public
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
                                    <span>Hide prices on cover</span>
                                </label>
                            </div>
                        </div>

                        {/* Optional custom cover card + pan/zoom */}
                        <div
                            role='group'
                            aria-labelledby='binder-cover-group-label'
                            className='min-w-0 space-y-2 rounded-lg border border-border bg-muted/20 p-3'
                        >
                            <div className='flex flex-wrap items-center justify-between gap-2'>
                                <span
                                    id='binder-cover-group-label'
                                    className='text-xs font-medium leading-none'
                                >
                                    Custom cover card (optional)
                                </span>
                                {coverCardId && (
                                    <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
                                        {(coverCrop.x !== 50 ||
                                            coverCrop.y !== 50 ||
                                            coverCrop.zoom !== 1 ||
                                            (coverCrop.rotate ?? 0) !== 0) && (
                                            <button
                                                type='button'
                                                onClick={resetCoverCrop}
                                                className='inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                                            >
                                                <RotateCcw className='h-3 w-3' aria-hidden='true' />
                                                Reset
                                            </button>
                                        )}
                                        <button
                                            type='button'
                                            onClick={() => {
                                                setCoverCardId(null);
                                                resetCoverCrop();
                                            }}
                                            className='inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                                        >
                                            <X className='h-3 w-3' aria-hidden='true' />
                                            Use 2×2 mosaic
                                        </button>
                                    </div>
                                )}
                            </div>

                            {coverCardId && selectedCoverImg ? (
                                <div className='flex min-w-0 flex-col items-center gap-3 sm:flex-row sm:items-center'>
                                    <div className='relative aspect-[2.5/3.5] w-20 shrink-0 overflow-hidden rounded border border-border bg-muted'>
                                        <ResilientImage
                                            loader={r2ImageLoader}
                                            src={selectedCoverImg}
                                            alt={selectedCoverName ?? 'Cover'}
                                            fill
                                            sizes='640px'
                                            className='object-cover'
                                            style={{
                                                objectPosition: `${coverCrop.x}% ${coverCrop.y}%`,
                                                transform: `scale(${coverCrop.zoom}) rotate(${coverCrop.rotate ?? 0}deg)`,
                                                transformOrigin: `${coverCrop.x}% ${coverCrop.y}%`
                                            }}
                                        />
                                    </div>
                                    <div className='w-full min-w-0 flex-1 space-y-2 text-[11px]'>
                                        <p className='truncate font-medium text-foreground'>
                                            {selectedCoverName}
                                        </p>
                                        {(
                                            [
                                                {
                                                    field: 'x' as const,
                                                    label: 'Pan X',
                                                    min: 0,
                                                    max: 100,
                                                    step: 1,
                                                    fallback: 50,
                                                    unit: '%'
                                                },
                                                {
                                                    field: 'y' as const,
                                                    label: 'Pan Y',
                                                    min: 0,
                                                    max: 100,
                                                    step: 1,
                                                    fallback: 50,
                                                    unit: '%'
                                                },
                                                {
                                                    field: 'zoom' as const,
                                                    label: 'Zoom',
                                                    min: 1,
                                                    max: 4,
                                                    step: 0.1,
                                                    fallback: 1,
                                                    unit: '×'
                                                },
                                                {
                                                    field: 'rotate' as const,
                                                    label: 'Rotate',
                                                    min: -180,
                                                    max: 180,
                                                    step: 1,
                                                    fallback: 0,
                                                    unit: '°'
                                                }
                                            ] as const
                                        ).map(({ field, label, min, max, step, fallback, unit }) => {
                                            const numericVal =
                                                field === 'rotate'
                                                    ? (coverCrop.rotate ?? 0)
                                                    : coverCrop[field];
                                            return (
                                                <div
                                                    key={field}
                                                    className='flex min-w-0 items-center gap-2'
                                                >
                                                    <span className='w-10 shrink-0 text-muted-foreground sm:w-11'>
                                                        {label}
                                                    </span>
                                                    <input
                                                        type='range'
                                                        aria-label={`${label} slider`}
                                                        min={min}
                                                        max={max}
                                                        step={step}
                                                        value={numericVal}
                                                        onChange={(e) =>
                                                            updateCropField(
                                                                field,
                                                                e.target.value,
                                                                min,
                                                                max
                                                            )
                                                        }
                                                        className='w-full min-w-0 flex-1 accent-primary'
                                                    />
                                                    <div className='flex shrink-0 items-center gap-1'>
                                                        <Input
                                                            type='number'
                                                            aria-label={`${label} value`}
                                                            min={min}
                                                            max={max}
                                                            step={step}
                                                            value={coverCropDraft[field]}
                                                            onChange={(e) =>
                                                                updateCropField(
                                                                    field,
                                                                    e.target.value,
                                                                    min,
                                                                    max
                                                                )
                                                            }
                                                            onBlur={() =>
                                                                commitCropFieldBlur(
                                                                    field,
                                                                    min,
                                                                    max,
                                                                    fallback
                                                                )
                                                            }
                                                            className='h-7 w-14 bg-background px-1.5 text-right text-xs tabular-nums sm:w-16'
                                                        />
                                                        <span className='w-3 text-[10px] text-muted-foreground'>
                                                            {unit}
                                                        </span>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            ) : (
                                <p className='text-[11px] text-muted-foreground'>
                                    Defaults to a 2×2 mosaic of your first 4 binder cards.
                                </p>
                            )}

                            <div className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
                                <div className='relative'>
                                    <Search
                                        className='pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground'
                                        aria-hidden='true'
                                    />
                                    <Input
                                        value={coverSearch}
                                        onChange={(e) => setCoverSearch(e.target.value)}
                                        placeholder='Search card art for cover…'
                                        aria-label='Search card art for cover'
                                        className='h-8 bg-background pl-8 text-xs'
                                    />
                                </div>
                                <BinderSetFilter
                                    sets={sets}
                                    value={coverSetId}
                                    onChange={setCoverSetId}
                                    ariaLabel='Filter cover cards by set'
                                />
                            </div>

                            {(coverSearch.trim() !== '' || coverSetId !== 'ALL') && (
                                <div className='space-y-1 pt-0.5'>
                                    <p className='text-[10px] tabular-nums text-muted-foreground'>
                                        {coverMatches.length.toLocaleString()}{' '}
                                        {coverMatches.length === 1 ? 'card' : 'cards'}
                                    </p>
                                    {coverMatches.length === 0 ? (
                                        <p className='py-3 text-center text-xs text-muted-foreground'>
                                            No matching cards.
                                        </p>
                                    ) : (
                                        <div className='h-48 w-full'>
                                            <VirtuosoGrid
                                                ref={coverGridRef}
                                                style={{ height: '100%' }}
                                                totalCount={coverMatches.length}
                                                increaseViewportBy={{ top: 180, bottom: 320 }}
                                                components={coverGridComponents}
                                                itemContent={(index) => {
                                                    const card = coverMatches[index];
                                                    if (!card) return null;
                                                    return (
                                                        <button
                                                            key={card.id}
                                                            type='button'
                                                            aria-label={`Select ${card.name} (${card.setName}) as cover`}
                                                            onClick={() => {
                                                                setCoverCardId(card.id);
                                                                resetCoverCrop();
                                                                setCoverSearch('');
                                                                setCoverSetId('ALL');
                                                            }}
                                                            title={`${card.name} (${card.setName})`}
                                                            className='relative block aspect-[2.5/3.5] w-full box-border overflow-hidden rounded border border-border bg-muted transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                                                        >
                                                            <ResilientImage
                                                                loader={r2ImageLoader}
                                                                src={card.img}
                                                                alt={card.name}
                                                                fill
                                                                sizes='80px'
                                                                className='object-cover'
                                                            />
                                                        </button>
                                                    );
                                                }}
                                            />
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        <DialogFooter className='flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between'>
                            <div>
                                {isEdit && (
                                    <Button
                                        type='button'
                                        variant='outline'
                                        size='sm'
                                        onClick={() => setConfirmDeleteOpen(true)}
                                        className='border-destructive/50 text-destructive hover:bg-destructive hover:text-destructive-foreground'
                                    >
                                        <Trash2 className='mr-1.5 h-3.5 w-3.5' aria-hidden='true' />
                                        Delete binder
                                    </Button>
                                )}
                            </div>
                            <div className='flex items-center justify-end gap-2'>
                                <Button type='button' variant='outline' onClick={onClose}>
                                    Cancel
                                </Button>
                                <Button type='submit' disabled={isSubmitting}>
                                    {isSubmitting && (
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
        </>
    );
}

'use client';

import { forwardRef, HTMLAttributes, useEffect, useMemo, useRef, useState } from 'react';
import { VirtuosoGrid, VirtuosoGridHandle, VirtuosoGridProps } from 'react-virtuoso';
import { Input } from '@/src/components/ui/input';
import { useCardStore } from '@/src/lib/store/cardStore';
import { searchCatalogCards } from '@/src/lib/catalogSearch';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import { CroppedCardArt } from '@/src/components/cards/CroppedCardArt';
import r2ImageLoader from '@/src/lib/loader';
import { BinderSetFilter } from '@/src/components/binders/BinderSetFilter';
import { CardArtCrop, DEFAULT_CARD_ART_CROP } from '@/src/shared-types/profile';
import { RotateCcw, Search, X } from 'lucide-react';

const CropGridList = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
    ({ children, ...props }, ref) => (
        <div ref={ref} {...props} className='grid grid-cols-4 gap-1.5 py-0.5 pr-1'>
            {children}
        </div>
    )
);
CropGridList.displayName = 'CropGridList';

const CropGridItem = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>((props, ref) => (
    <div ref={ref} {...props} className='w-full min-w-0' />
));
CropGridItem.displayName = 'CropGridItem';

const cropGridComponents: VirtuosoGridProps<unknown, undefined>['components'] = {
    List: CropGridList,
    Item: CropGridItem
};

const CROP_CONTROLS = [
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
] as const;

export interface CardArtCropEditorProps {
    cardId: string | null;
    crop: CardArtCrop;
    onChangeCardId: (nextCardId: string | null) => void;
    onChangeCrop: (nextCrop: CardArtCrop) => void;
    shape?: 'card' | 'circle';
    groupLabel?: string;
    groupLabelId?: string;
    searchPlaceholder?: string;
    searchAriaLabel?: string;
    setFilterAriaLabel?: string;
    emptyHint?: string;
    clearLabel?: string;
    selectAriaLabel?: (cardName: string, setName: string) => string;
}

export function CardArtCropEditor({
    cardId,
    crop,
    onChangeCardId,
    onChangeCrop,
    shape = 'card',
    groupLabel = 'Custom cover card (optional)',
    groupLabelId = 'card-art-crop-group-label',
    searchPlaceholder = 'Search card art…',
    searchAriaLabel = 'Search card art',
    setFilterAriaLabel = 'Filter cards by set',
    emptyHint = 'Search any Pokémon card to use its artwork.',
    clearLabel = 'Clear card art',
    selectAriaLabel = (name, setName) => `Select ${name} (${setName})`
}: CardArtCropEditorProps) {
    const cardMap = useCardStore((s) => s.cardMap);
    const cards = useCardStore((s) => s.cards);
    const names = useCardStore((s) => s.names);
    const sets = useCardStore((s) => s.sets);
    const setIndex = useCardStore((s) => s.setIndex);
    const ufInstance = useCardStore((s) => s.ufInstance);
    const searchHaystack = useCardStore((s) => s.searchHaystack);

    const [cropDraft, setCropDraft] = useState({
        x: String(crop.x),
        y: String(crop.y),
        zoom: String(crop.zoom),
        rotate: String(crop.rotate ?? 0)
    });
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedSetId, setSelectedSetId] = useState('ALL');
    const gridRef = useRef<VirtuosoGridHandle | null>(null);

    const syncDraftFromCrop = (next: CardArtCrop) => {
        setCropDraft({
            x: String(next.x),
            y: String(next.y),
            zoom: String(next.zoom),
            rotate: String(next.rotate ?? 0)
        });
    };

    const updateCropField = (
        field: 'x' | 'y' | 'zoom' | 'rotate',
        rawValue: string,
        min: number,
        max: number
    ) => {
        setCropDraft((prev) => ({ ...prev, [field]: rawValue }));
        const parsed = Number(rawValue);
        if (rawValue.trim() !== '' && Number.isFinite(parsed)) {
            const clamped = Math.min(max, Math.max(min, parsed));
            onChangeCrop({ ...crop, [field]: clamped });
        }
    };

    const commitCropFieldBlur = (
        field: 'x' | 'y' | 'zoom' | 'rotate',
        min: number,
        max: number,
        fallback: number
    ) => {
        const parsed = Number(cropDraft[field]);
        const clamped =
            cropDraft[field].trim() !== '' && Number.isFinite(parsed)
                ? Math.min(max, Math.max(min, parsed))
                : fallback;
        onChangeCrop({ ...crop, [field]: clamped });
        setCropDraft((prev) => ({ ...prev, [field]: String(clamped) }));
    };

    const resetCrop = () => {
        onChangeCrop({ ...DEFAULT_CARD_ART_CROP });
        syncDraftFromCrop(DEFAULT_CARD_ART_CROP);
    };

    const matches = useMemo(
        () =>
            searchCatalogCards({
                query: searchQuery,
                setId: selectedSetId,
                allowEmpty: false,
                cardMap,
                cards,
                names,
                sets,
                setIndex,
                ufInstance,
                searchHaystack
            }),
        [searchQuery, selectedSetId, cardMap, cards, names, sets, setIndex, ufInstance, searchHaystack]
    );

    useEffect(() => {
        gridRef.current?.scrollTo({ top: 0 });
    }, [searchQuery, selectedSetId]);

    const selectedImg = useMemo(() => {
        if (!cardId) return null;
        const card = cardMap.get(cardId);
        return card?.img ?? `cards/${cardId}`;
    }, [cardId, cardMap]);

    const selectedName = useMemo(() => {
        if (!cardId) return null;
        const card = cardMap.get(cardId);
        return card ? (names[card.n] ?? cardId) : cardId;
    }, [cardId, cardMap, names]);

    const isModified =
        crop.x !== 50 || crop.y !== 50 || crop.zoom !== 1 || (crop.rotate ?? 0) !== 0;

    return (
        <div
            role='group'
            aria-labelledby={groupLabelId}
            className='min-w-0 space-y-2 rounded-lg border border-border bg-muted/20 p-3'
        >
            <div className='flex flex-wrap items-center justify-between gap-2'>
                <span id={groupLabelId} className='text-xs font-medium leading-none'>
                    {groupLabel}
                </span>
                {cardId && (
                    <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
                        {isModified && (
                            <button
                                type='button'
                                onClick={resetCrop}
                                className='inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                            >
                                <RotateCcw className='h-3 w-3' aria-hidden='true' />
                                Reset
                            </button>
                        )}
                        <button
                            type='button'
                            onClick={() => {
                                onChangeCardId(null);
                                resetCrop();
                            }}
                            className='inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                        >
                            <X className='h-3 w-3' aria-hidden='true' />
                            {clearLabel}
                        </button>
                    </div>
                )}
            </div>

            {cardId && selectedImg ? (
                <div className='flex min-w-0 flex-col items-center gap-3 sm:flex-row sm:items-center'>
                    {shape === 'circle' ? (
                        <div className='relative h-24 w-24 shrink-0 overflow-hidden rounded-full border border-border bg-muted shadow-sm'>
                            <CroppedCardArt
                                src={selectedImg}
                                alt={selectedName ?? 'Avatar preview'}
                                crop={crop}
                                sizes='640px'
                            />
                        </div>
                    ) : (
                        <div className='relative aspect-[2.5/3.5] w-20 shrink-0 overflow-hidden rounded border border-border bg-muted'>
                            <CroppedCardArt
                                src={selectedImg}
                                alt={selectedName ?? 'Cover'}
                                crop={crop}
                                sizes='640px'
                            />
                        </div>
                    )}

                    <div className='w-full min-w-0 flex-1 space-y-2 text-[11px]'>
                        <p className='truncate font-medium text-foreground'>{selectedName}</p>
                        {CROP_CONTROLS.map(({ field, label, min, max, step, fallback, unit }) => {
                            const numericVal = field === 'rotate' ? (crop.rotate ?? 0) : crop[field];
                            return (
                                <div key={field} className='flex min-w-0 items-center gap-2'>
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
                                            updateCropField(field, e.target.value, min, max)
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
                                            value={cropDraft[field]}
                                            onChange={(e) =>
                                                updateCropField(field, e.target.value, min, max)
                                            }
                                            onBlur={() =>
                                                commitCropFieldBlur(field, min, max, fallback)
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
                <p className='text-[11px] text-muted-foreground'>{emptyHint}</p>
            )}

            <div className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
                <div className='relative'>
                    <Search
                        className='pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground'
                        aria-hidden='true'
                    />
                    <Input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={searchPlaceholder}
                        aria-label={searchAriaLabel}
                        className='h-8 bg-background pl-8 text-xs'
                    />
                </div>
                <BinderSetFilter
                    sets={sets}
                    value={selectedSetId}
                    onChange={setSelectedSetId}
                    ariaLabel={setFilterAriaLabel}
                />
            </div>

            {(searchQuery.trim() !== '' || selectedSetId !== 'ALL') && (
                <div className='space-y-1 pt-0.5'>
                    <p className='text-[10px] tabular-nums text-muted-foreground'>
                        {matches.length.toLocaleString()} {matches.length === 1 ? 'card' : 'cards'}
                    </p>
                    {matches.length === 0 ? (
                        <p className='py-3 text-center text-xs text-muted-foreground'>
                            No matching cards.
                        </p>
                    ) : (
                        <div className='h-48 w-full'>
                            <VirtuosoGrid
                                ref={gridRef}
                                style={{ height: '100%' }}
                                totalCount={matches.length}
                                increaseViewportBy={{ top: 180, bottom: 320 }}
                                components={cropGridComponents}
                                itemContent={(index) => {
                                    const card = matches[index];
                                    if (!card) return null;
                                    return (
                                        <button
                                            key={card.id}
                                            type='button'
                                            aria-label={selectAriaLabel(card.name, card.setName)}
                                            onClick={() => {
                                                onChangeCardId(card.id);
                                                onChangeCrop({ ...DEFAULT_CARD_ART_CROP });
                                                syncDraftFromCrop(DEFAULT_CARD_ART_CROP);
                                                setSearchQuery('');
                                                setSelectedSetId('ALL');
                                            }}
                                            title={`${card.name} (${card.setName})`}
                                            className='relative block aspect-[2.5/3.5] w-full box-border overflow-hidden rounded border border-border bg-muted transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                                        >
                                            <ResilientImage
                                                loader={r2ImageLoader}
                                                src={card.imageKey}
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
    );
}

'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
    ArrowUpRight,
    BookOpen,
    Check,
    Copy,
    List,
    RectangleVertical,
    Share2
} from 'lucide-react';
import {
    CardCondition,
    CardVariant,
    GradingCompany,
    TradeStatus
} from '@/prisma/generated/enums';
import { BinderColor } from '@/src/shared-types/binder';
import {
    BINDER_COLOR_HEX,
    BINDER_COLOR_STYLES,
    type ResolvedBinderSlot
} from '@/src/shared-types/binderView';
import { BinderCard } from '@/src/components/binders/BinderCard';
import {
    BinderCoverArtwork,
    type BinderCoverPreviewCard
} from '@/src/components/binders/BinderCoverArtwork';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger
} from '@/src/components/ui/tooltip';
import { cn } from '@/src/lib/utils';

type ViewMode = 'page' | 'list' | 'share';
type GridPreset = '2x2' | '3x3' | '4x3';

export const LIVE_DEMO_BINDER_HREF = '/u/misty/grail-master-set';
export const LIVE_DEMO_BINDER_URL = 'cardledger.io/u/misty/grail-master-set';

const SPINE_OPTIONS: readonly BinderColor[] = ['slate', 'fire', 'water', 'grass'];

interface DemoSlotSeed {
    id: string;
    cardId: string;
    cardName: string;
    setId: string;
    setName: string;
    cardNumber: string;
    printedTotal: number;
    imageKey: string;
    defaultChase: boolean;
}

/**
 * Matches the live public binder at `/u/misty/grail-master-set` (4×3, 3 owned + 9 chase).
 */
const MISTY_GRAIL_SLOTS: readonly DemoSlotSeed[] = [
    {
        id: 'misty-slot-0',
        cardId: 'swsh7-218',
        cardName: 'Rayquaza VMAX',
        setId: 'swsh7',
        setName: 'Evolving Skies',
        cardNumber: '218',
        printedTotal: 203,
        imageKey: 'cards/swsh7-218',
        defaultChase: true
    },
    {
        id: 'misty-slot-1',
        cardId: 'neo1-9',
        cardName: 'Lugia',
        setId: 'neo1',
        setName: 'Neo Genesis',
        cardNumber: '9',
        printedTotal: 111,
        imageKey: 'cards/neo1-9',
        defaultChase: false
    },
    {
        id: 'misty-slot-2',
        cardId: '30th-c-001',
        cardName: 'Charizard',
        setId: '30th-c',
        setName: '30th Classic Collection',
        cardNumber: '001',
        printedTotal: 30,
        imageKey: 'cards/30th-c-001',
        defaultChase: false
    },
    {
        id: 'misty-slot-3',
        cardId: 'swsh7-215',
        cardName: 'Umbreon VMAX',
        setId: 'swsh7',
        setName: 'Evolving Skies',
        cardNumber: '215',
        printedTotal: 203,
        imageKey: 'cards/swsh7-215',
        defaultChase: false
    },
    {
        id: 'misty-slot-4',
        cardId: 'sv10.5b-171',
        cardName: 'Victini',
        setId: 'sv10.5b',
        setName: 'Black Bolt',
        cardNumber: '171',
        printedTotal: 86,
        imageKey: 'cards/sv10.5b-171',
        defaultChase: true
    },
    {
        id: 'misty-slot-5',
        cardId: 'sv10.5w-173',
        cardName: 'Reshiram ex',
        setId: 'sv10.5w',
        setName: 'White Flare',
        cardNumber: '173',
        printedTotal: 86,
        imageKey: 'cards/sv10.5w-173',
        defaultChase: true
    },
    {
        id: 'misty-slot-6',
        cardId: 'sm3.5-78',
        cardName: 'Mewtwo GX',
        setId: 'sm3.5',
        setName: 'Shining Legends',
        cardNumber: '78',
        printedTotal: 73,
        imageKey: 'cards/sm3.5-78',
        defaultChase: true
    },
    {
        id: 'misty-slot-7',
        cardId: 'swsh8-271',
        cardName: 'Gengar VMAX',
        setId: 'swsh8',
        setName: 'Fusion Strike',
        cardNumber: '271',
        printedTotal: 264,
        imageKey: 'cards/swsh8-271',
        defaultChase: true
    },
    {
        id: 'misty-slot-8',
        cardId: 'sm9-170',
        cardName: 'Latias & Latios GX',
        setId: 'sm9',
        setName: 'Team Up',
        cardNumber: '170',
        printedTotal: 181,
        imageKey: 'cards/sm9-170',
        defaultChase: true
    },
    {
        id: 'misty-slot-9',
        cardId: 'swsh11-186',
        cardName: 'Giratina V',
        setId: 'swsh11',
        setName: 'Lost Origin',
        cardNumber: '186',
        printedTotal: 196,
        imageKey: 'cards/swsh11-186',
        defaultChase: true
    },
    {
        id: 'misty-slot-10',
        cardId: 'bw5-107',
        cardName: 'Darkrai-EX',
        setId: 'bw5',
        setName: 'Dark Explorers',
        cardNumber: '107',
        printedTotal: 108,
        imageKey: 'cards/bw5-107',
        defaultChase: true
    },
    {
        id: 'misty-slot-11',
        cardId: 'sv04.5-232',
        cardName: 'Mew ex',
        setId: 'sv04.5',
        setName: 'Paldean Fates',
        cardNumber: '232',
        printedTotal: 91,
        imageKey: 'cards/sv04.5-232',
        defaultChase: true
    }
];

function toResolvedSlot(seed: DemoSlotSeed, slotIndex: number, isChase: boolean): ResolvedBinderSlot {
    return {
        id: seed.id,
        binderId: 'misty-demo-binder',
        slotIndex,
        isChase,
        collectionEntryId: isChase ? null : `demo-ce-${seed.id}`,
        cardId: seed.cardId,
        cardName: seed.cardName,
        setId: seed.setId,
        setName: seed.setName,
        cardNumber: seed.cardNumber,
        printedTotal: seed.printedTotal,
        imageKey: seed.imageKey,
        variant: CardVariant.Holo,
        condition: CardCondition.nearMint,
        gradingCompany: null as GradingCompany | null,
        grade: null,
        tradeStatus: TradeStatus.NONE,
        askingPrice: null,
        tradeNote: null,
        purchasePrice: null,
        marketPrice: null,
        acquiredAt: isChase ? null : new Date('2026-12-30T00:00:00Z'),
        note: null
    };
}

const PRESET_CONFIG: Record<
    GridPreset,
    { cols: number; count: number; label: string; widthClass: string; gapClass: string }
> = {
    '2x2': {
        cols: 2,
        count: 4,
        label: '2×2',
        widthClass: 'w-full max-w-[244px] sm:max-w-[258px]',
        gapClass: 'gap-2'
    },
    '3x3': {
        cols: 3,
        count: 9,
        label: '3×3',
        widthClass: 'w-full max-w-[244px] sm:max-w-[258px]',
        gapClass: 'gap-1.5'
    },
    '4x3': {
        cols: 4,
        count: 12,
        label: '4×3',
        widthClass: 'w-full max-w-[324px] sm:max-w-[346px]',
        gapClass: 'gap-1.5'
    }
};

export function BinderSharingShowcase() {
    const [viewMode, setViewMode] = useState<ViewMode>('page');
    const [preset, setPreset] = useState<GridPreset>('4x3');
    const [spineColor, setSpineColor] = useState<BinderColor>('slate');
    const [fulfilledIds, setFulfilledIds] = useState<ReadonlySet<string>>(() => new Set());
    const [copiedLink, setCopiedLink] = useState(false);
    const copyTimerRef = useRef<number | null>(null);

    useEffect(() => {
        return () => {
            if (copyTimerRef.current !== null) {
                window.clearTimeout(copyTimerRef.current);
            }
        };
    }, []);

    const activePreset = PRESET_CONFIG[preset];

    const allSlots = useMemo(
        () =>
            MISTY_GRAIL_SLOTS.map((seed, idx) => ({
                seed,
                slot: toResolvedSlot(seed, idx, seed.defaultChase && !fulfilledIds.has(seed.id))
            })),
        [fulfilledIds]
    );

    const visibleSlots = useMemo(
        () => (viewMode === 'page' ? allSlots.slice(0, activePreset.count) : allSlots),
        [allSlots, activePreset.count, viewMode]
    );

    const ownedCount = visibleSlots.filter(({ slot }) => !slot.isChase).length;
    const chaseCount = visibleSlots.length - ownedCount;
    const completionPercent = Math.round((ownedCount / visibleSlots.length) * 100);

    const totalOwned = allSlots.filter(({ slot }) => !slot.isChase).length;
    const totalCompletion = Math.round((totalOwned / allSlots.length) * 100);

    const spineStyle = BINDER_COLOR_STYLES[spineColor];
    const spineHex = BINDER_COLOR_HEX[spineColor];

    const previewCards: BinderCoverPreviewCard[] = useMemo(
        () =>
            allSlots.slice(0, 4).map(({ slot }) => ({
                id: slot.id,
                cardName: slot.cardName,
                imageKey: slot.imageKey,
                isChase: slot.isChase
            })),
        [allSlots]
    );

    const toggleChaseSlot = (id: string) => {
        setFulfilledIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const handleCopyLink = () => {
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
            void navigator.clipboard
                .writeText(`https://www.${LIVE_DEMO_BINDER_URL}`)
                .catch(() => {});
        }
        setCopiedLink(true);
        if (copyTimerRef.current !== null) {
            window.clearTimeout(copyTimerRef.current);
        }
        copyTimerRef.current = window.setTimeout(() => {
            setCopiedLink(false);
            copyTimerRef.current = null;
        }, 1600);
    };

    return (
        <TooltipProvider delayDuration={150}>
            <div className='flex h-full w-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm'>
                {/* Unified Toolbar matching BinderSpreadEditor */}
                <div className='flex flex-wrap items-center justify-between gap-2 border-b border-border px-3.5 py-2.5 sm:px-4'>
                    <div className='flex min-w-0 items-center gap-2'>
                        <span
                            aria-hidden='true'
                            className={cn('h-2.5 w-2.5 shrink-0 rounded-full', spineStyle.dotBg)}
                        />
                        <Link
                            href={LIVE_DEMO_BINDER_HREF}
                            className='group inline-flex min-w-0 items-center gap-1 text-sm font-semibold text-foreground hover:underline underline-offset-4'
                        >
                            <span className='truncate'>Grail Master Set</span>
                            <ArrowUpRight
                                className='h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground'
                                aria-hidden='true'
                            />
                        </Link>
                    </div>

                    {/* View Switcher: Spread (muted link + tooltip) | Page | List | Share */}
                    <div
                        role='tablist'
                        aria-label='Binder preview view'
                        className='inline-flex items-center rounded-lg border border-border bg-background p-0.5'
                    >
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Link
                                    href={LIVE_DEMO_BINDER_HREF}
                                    aria-label='Open full binder to view 2-page spread'
                                    className='inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground/45 transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                                >
                                    <BookOpen className='h-3.5 w-3.5' aria-hidden='true' />
                                    <span className='hidden sm:inline'>Spread</span>
                                </Link>
                            </TooltipTrigger>
                            <TooltipContent side='top' className='text-xs'>
                                Open full binder to view 2-page spread
                            </TooltipContent>
                        </Tooltip>

                        <button
                            type='button'
                            role='tab'
                            aria-selected={viewMode === 'page'}
                            onClick={() => setViewMode('page')}
                            className={cn(
                                'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors',
                                viewMode === 'page'
                                    ? 'bg-primary text-primary-foreground'
                                    : 'text-muted-foreground hover:text-foreground'
                            )}
                        >
                            <RectangleVertical className='h-3.5 w-3.5' aria-hidden='true' />
                            Page
                        </button>

                        <button
                            type='button'
                            role='tab'
                            aria-selected={viewMode === 'list'}
                            onClick={() => setViewMode('list')}
                            className={cn(
                                'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors',
                                viewMode === 'list'
                                    ? 'bg-primary text-primary-foreground'
                                    : 'text-muted-foreground hover:text-foreground'
                            )}
                        >
                            <List className='h-3.5 w-3.5' aria-hidden='true' />
                            List
                        </button>

                        <button
                            type='button'
                            role='tab'
                            aria-selected={viewMode === 'share'}
                            onClick={() => setViewMode('share')}
                            className={cn(
                                'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors',
                                viewMode === 'share'
                                    ? 'bg-primary text-primary-foreground'
                                    : 'text-muted-foreground hover:text-foreground'
                            )}
                        >
                            <Share2 className='h-3.5 w-3.5' aria-hidden='true' />
                            Share
                        </button>
                    </div>
                </div>

                {/* Sub-bar: Completion stats + Grid Preset (2x2 / 3x3 / 4x3) + Spine Swatches */}
                <div className='flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/20 px-3.5 py-2 text-xs sm:px-4'>
                    <div className='flex items-center gap-2 tabular-nums text-muted-foreground'>
                        <span>
                            <strong className='font-semibold text-foreground'>{ownedCount}</strong>{' '}
                            owned
                        </span>
                        <span aria-hidden='true'>·</span>
                        <span>
                            <strong className='font-semibold text-foreground'>{chaseCount}</strong>{' '}
                            chase ({completionPercent}%)
                        </span>
                    </div>

                    <div className='flex items-center gap-2.5'>
                        {viewMode === 'page' && (
                            <div
                                role='group'
                                aria-label='Binder grid size'
                                className='inline-flex items-center rounded-md border border-border bg-background p-0.5 text-[11px]'
                            >
                                {(['2x2', '3x3', '4x3'] as const).map((option) => (
                                    <button
                                        key={option}
                                        type='button'
                                        aria-pressed={preset === option}
                                        onClick={() => setPreset(option)}
                                        className={cn(
                                            'rounded px-1.5 py-0.5 font-mono font-medium transition-colors',
                                            preset === option
                                                ? 'bg-primary text-primary-foreground'
                                                : 'text-muted-foreground hover:text-foreground'
                                        )}
                                    >
                                        {PRESET_CONFIG[option].label}
                                    </button>
                                ))}
                            </div>
                        )}

                        <div
                            className='flex items-center gap-1.5'
                            role='group'
                            aria-label='Binder spine color'
                        >
                            {SPINE_OPTIONS.map((color) => (
                                <button
                                    key={color}
                                    type='button'
                                    aria-label={`${BINDER_COLOR_STYLES[color].label} binder spine`}
                                    aria-pressed={spineColor === color}
                                    onClick={() => setSpineColor(color)}
                                    className={cn(
                                        'h-3.5 w-3.5 rounded-full transition-transform',
                                        BINDER_COLOR_STYLES[color].swatchBg,
                                        spineColor === color
                                            ? 'scale-110 ring-2 ring-foreground ring-offset-2 ring-offset-background'
                                            : 'opacity-65 hover:opacity-100'
                                    )}
                                />
                            ))}
                        </div>
                    </div>
                </div>

                {/* Constant-Height Stage: identical height across 2x2, 3x3, 4x3, List, and Share */}
                <div className='flex h-[372px] w-full overflow-hidden sm:h-[388px]'>
                    <div aria-hidden='true' className={cn('w-2 shrink-0', spineStyle.spineBg)} />

                    {viewMode === 'page' && (
                        <div className='flex min-w-0 flex-1 flex-col items-center justify-center p-3 sm:p-4'>
                            <div
                                data-testid={`demo-binder-grid-${preset}`}
                                className={cn(
                                    'grid',
                                    activePreset.widthClass,
                                    activePreset.gapClass
                                )}
                                style={{
                                    gridTemplateColumns: `repeat(${activePreset.cols}, minmax(0, 1fr))`
                                }}
                            >
                                {visibleSlots.map(({ seed, slot }) =>
                                    seed.defaultChase ? (
                                        <button
                                            key={slot.id}
                                            type='button'
                                            onClick={() => toggleChaseSlot(seed.id)}
                                            aria-label={
                                                slot.isChase
                                                    ? `Fulfill ${slot.cardName} chase slot`
                                                    : `Revert ${slot.cardName} to chase slot`
                                            }
                                            className='group relative rounded-[6px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                                        >
                                            <BinderCard slot={slot} />
                                            {!slot.isChase && (
                                                <span
                                                    aria-hidden='true'
                                                    className='pointer-events-none absolute right-1 top-1 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600 text-white shadow'
                                                >
                                                    <Check className='h-2.5 w-2.5' />
                                                </span>
                                            )}
                                        </button>
                                    ) : (
                                        <div key={slot.id} className='relative'>
                                            <BinderCard slot={slot} />
                                        </div>
                                    )
                                )}
                            </div>
                        </div>
                    )}

                    {viewMode === 'list' && (
                        <div className='min-w-0 flex-1 overflow-y-auto divide-y divide-border/70'>
                            {allSlots.map(({ seed, slot }, index) => (
                                <div
                                    key={slot.id}
                                    className='flex items-center gap-3 px-3.5 py-2 text-xs sm:px-4'
                                >
                                    <span className='w-4 shrink-0 font-mono text-[11px] text-muted-foreground'>
                                        {index + 1}
                                    </span>
                                    <div className='relative aspect-[2.5/3.5] w-8 shrink-0 overflow-hidden rounded border border-border bg-muted'>
                                        <ResilientImage
                                            loader={r2ImageLoader}
                                            src={slot.imageKey}
                                            alt={slot.cardName}
                                            fill
                                            sizes='192px'
                                            className={cn(
                                                'object-cover',
                                                slot.isChase && 'opacity-65 grayscale-[55%]'
                                            )}
                                        />
                                    </div>
                                    <div className='min-w-0 flex-1'>
                                        <p className='truncate text-sm font-medium text-foreground'>
                                            {slot.cardName}
                                        </p>
                                        <p className='truncate text-[11px] text-muted-foreground'>
                                            {slot.setName} #{slot.cardNumber}
                                        </p>
                                    </div>
                                    {seed.defaultChase ? (
                                        <button
                                            type='button'
                                            onClick={() => toggleChaseSlot(seed.id)}
                                            className={cn(
                                                'shrink-0 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors',
                                                slot.isChase
                                                    ? 'border-border bg-background text-foreground hover:bg-accent'
                                                    : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                                            )}
                                        >
                                            {slot.isChase ? 'Fulfill' : 'Owned'}
                                        </button>
                                    ) : (
                                        <span className='shrink-0 text-[11px] font-medium text-muted-foreground'>
                                            Owned
                                        </span>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}

                    {viewMode === 'share' && (
                        <div className='flex min-w-0 flex-1 flex-col justify-center gap-3.5 p-4 sm:p-5'>
                            {/* Clickable public URL strip */}
                            <div className='flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs'>
                                <Link
                                    href={LIVE_DEMO_BINDER_HREF}
                                    className='truncate font-mono text-foreground hover:underline underline-offset-4'
                                >
                                    {LIVE_DEMO_BINDER_URL}
                                </Link>
                                <button
                                    type='button'
                                    onClick={handleCopyLink}
                                    className='inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-accent'
                                >
                                    {copiedLink ? (
                                        <>
                                            <Check
                                                className='h-3 w-3 text-emerald-500'
                                                aria-hidden='true'
                                            />
                                            Copied
                                        </>
                                    ) : (
                                        <>
                                            <Copy className='h-3 w-3' aria-hidden='true' />
                                            Copy
                                        </>
                                    )}
                                </button>
                            </div>

                            {/* Clickable social link preview card (mirrors real R2-cached v6 OG card) */}
                            <Link
                                href={LIVE_DEMO_BINDER_HREF}
                                aria-label='Open live Grail Master Set binder by @misty'
                                className='group block overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-50 shadow-md transition-colors hover:border-zinc-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                            >
                                <div className='flex items-stretch'>
                                    <div
                                        aria-hidden='true'
                                        className='w-1.5 shrink-0'
                                        style={{ backgroundColor: spineHex }}
                                    />
                                    <div className='grid flex-1 grid-cols-[1fr_132px] items-center gap-4 p-4 sm:grid-cols-[1fr_152px] sm:p-5'>
                                        <div className='flex min-w-0 flex-col gap-2.5'>
                                            <span className='text-[10px] font-semibold tracking-wider text-zinc-400'>
                                                BINDER
                                            </span>
                                            <div>
                                                <p className='truncate text-lg font-bold tracking-tight text-white group-hover:underline underline-offset-4 sm:text-xl'>
                                                    Grail Master Set
                                                </p>
                                                <p className='mt-1 text-xs text-zinc-300'>
                                                    by @misty
                                                </p>
                                            </div>
                                            <p className='text-xs tabular-nums text-zinc-300'>
                                                <strong className='text-white'>12</strong> cards ·{' '}
                                                <strong className='text-emerald-400'>
                                                    {totalCompletion}%
                                                </strong>{' '}
                                                complete
                                            </p>
                                            <div className='flex items-center gap-1.5 pt-1 text-[11px] text-zinc-400'>
                                                <span className='inline-flex h-4 w-4 items-center justify-center rounded border border-zinc-300 bg-black text-[8px] font-bold text-white'>
                                                    CL
                                                </span>
                                                <span>cardledger.io</span>
                                            </div>
                                        </div>

                                        <div className='w-full'>
                                            <BinderCoverArtwork
                                                binderName='Grail Master Set'
                                                previewCards={previewCards}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </Link>

                            <p className='text-[11px] text-muted-foreground'>
                                Click the preview above to open the live binder at{' '}
                                <Link
                                    href={LIVE_DEMO_BINDER_HREF}
                                    className='font-medium text-foreground hover:underline underline-offset-4'
                                >
                                    /u/misty/grail-master-set
                                </Link>
                                .
                            </p>
                        </div>
                    )}
                </div>

                {/* Quiet single-line footer hint */}
                <div className='flex items-center justify-between border-t border-border/60 bg-muted/15 px-3.5 py-2 text-[11px] text-muted-foreground sm:px-4'>
                    <span>
                        {viewMode === 'share'
                            ? 'Rich link previews unfurl automatically in Discord and Reddit.'
                            : 'Tap any faded chase slot to mark it owned.'}
                    </span>
                    <Link
                        href={LIVE_DEMO_BINDER_HREF}
                        className='shrink-0 font-medium text-foreground hover:underline underline-offset-4'
                    >
                        Open live binder
                    </Link>
                </div>
            </div>
        </TooltipProvider>
    );
}

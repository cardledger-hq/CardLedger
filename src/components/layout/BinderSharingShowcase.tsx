'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
    ArrowUpRight,
    BookOpen,
    Check,
    ChevronLeft,
    ChevronRight,
    Copy,
    List,
    Share2
} from 'lucide-react';
import {
    CardCondition,
    CardVariant,
    GradingCompany,
    TradeStatus
} from '@/prisma/generated/enums';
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
import { cn } from '@/src/lib/utils';

type ViewMode = 'binder' | 'list' | 'share';
type GridPreset = '2x2' | '3x3' | '4x3';
type DemoSpineColor = 'water' | 'fire' | 'grass' | 'dragon';

export const LIVE_DEMO_BINDER_HREF = '/u/misty/grail-master-set';
export const LIVE_DEMO_BINDER_URL = 'cardledger.io/u/misty/grail-master-set';

const SPINE_OPTIONS: readonly DemoSpineColor[] = ['water', 'fire', 'grass', 'dragon'];

const BINDER_SHELL_THEMES: Record<
    DemoSpineColor,
    { coverBorder: string; coverBg: string }
> = {
    water: {
        coverBorder: 'border-sky-500/45 dark:border-sky-400/35',
        coverBg: 'bg-sky-500/[0.04] dark:bg-sky-950/20'
    },
    fire: {
        coverBorder: 'border-orange-500/45 dark:border-orange-400/35',
        coverBg: 'bg-orange-500/[0.04] dark:bg-orange-950/20'
    },
    grass: {
        coverBorder: 'border-emerald-500/45 dark:border-emerald-400/35',
        coverBg: 'bg-emerald-500/[0.04] dark:bg-emerald-950/20'
    },
    dragon: {
        coverBorder: 'border-indigo-500/45 dark:border-indigo-400/35',
        coverBg: 'bg-indigo-500/[0.04] dark:bg-indigo-950/20'
    }
};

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
 * Page 1 (slots 0..11) mirrors the live public binder at `/u/misty/grail-master-set`
 * (4×3, 3 owned + 9 chase). Page 2 (slots 12..16) adds 5 verified catalog cards
 * followed by empty dashed pockets so the open 2-page spread reads unmistakably
 * as a real collector's binder in progress.
 */
const DEMO_BINDER_SLOTS: readonly DemoSlotSeed[] = [
    // Page 1 — exact live `/u/misty/grail-master-set` lineup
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
    },
    // Page 2 — partial spread with remaining empty dashed binder pockets
    {
        id: 'misty-slot-12',
        cardId: 'base1-4',
        cardName: 'Charizard',
        setId: 'base1',
        setName: 'Base Set',
        cardNumber: '4',
        printedTotal: 102,
        imageKey: 'cards/base1-4',
        defaultChase: false
    },
    {
        id: 'misty-slot-13',
        cardId: 'ex8-102',
        cardName: 'Rayquaza ex',
        setId: 'ex8',
        setName: 'Deoxys',
        cardNumber: '102',
        printedTotal: 108,
        imageKey: 'cards/ex8-102',
        defaultChase: true
    },
    {
        id: 'misty-slot-14',
        cardId: 'ex13-8',
        cardName: 'Gyarados δ',
        setId: 'ex13',
        setName: 'Holon Phantoms',
        cardNumber: '8',
        printedTotal: 110,
        imageKey: 'cards/ex13-8',
        defaultChase: false
    },
    {
        id: 'misty-slot-15',
        cardId: 'smp-SM168',
        cardName: 'Pikachu & Zekrom GX',
        setId: 'smp',
        setName: 'SM Black Star Promos',
        cardNumber: 'SM168',
        printedTotal: 248,
        imageKey: 'cards/smp-SM168',
        defaultChase: true
    },
    {
        id: 'misty-slot-16',
        cardId: 'swsh12pt5gg-GG69',
        cardName: 'Giratina VSTAR',
        setId: 'swsh12pt5gg',
        setName: 'Crown Zenith',
        cardNumber: 'GG69',
        printedTotal: 70,
        imageKey: 'cards/swsh12pt5gg-GG69',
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
        acquiredAt: isChase ? null : new Date('2026-12-29T00:00:00Z'),
        note: null
    };
}

interface PresetSpec {
    cols: number;
    perPage: number;
    label: string;
    pageGridClass: string;
    gapClass: string;
}

/**
 * Calibrated page grid widths so 2×2, 3×3, and 4×3 share the exact same vertical
 * footprint inside the constant-height spread stage (desktop & mobile).
 */
const PRESET_CONFIG: Record<GridPreset, PresetSpec> = {
    '2x2': {
        cols: 2,
        perPage: 4,
        label: '2×2',
        pageGridClass: 'w-full max-w-[238px] sm:max-w-[264px] lg:max-w-[308px]',
        gapClass: 'gap-2 sm:gap-2.5'
    },
    '3x3': {
        cols: 3,
        perPage: 9,
        label: '3×3',
        pageGridClass: 'w-full max-w-[238px] sm:max-w-[264px] lg:max-w-[310px]',
        gapClass: 'gap-1.5 sm:gap-2'
    },
    '4x3': {
        cols: 4,
        perPage: 12,
        label: '4×3',
        pageGridClass: 'w-full max-w-[318px] sm:max-w-[352px] lg:max-w-[416px]',
        gapClass: 'gap-1.5 sm:gap-2'
    }
};

interface ResolvedDemoEntry {
    seed: DemoSlotSeed;
    slot: ResolvedBinderSlot;
}

function BinderPageSheet({
    pageNumber,
    preset,
    activePreset,
    pockets,
    onToggleChase,
    mobilePageControls,
    className
}: {
    pageNumber: 1 | 2;
    preset: GridPreset;
    activePreset: PresetSpec;
    pockets: readonly (ResolvedDemoEntry | null)[];
    onToggleChase: (id: string) => void;
    mobilePageControls?: React.ReactNode;
    className?: string;
}) {
    const filledCount = pockets.filter((entry) => entry !== null).length;

    return (
        <div
            data-testid={`demo-binder-page-${pageNumber}`}
            className={cn(
                'flex min-w-0 flex-1 flex-col rounded-lg border border-border/80 bg-card/95 p-2.5 shadow-sm dark:bg-zinc-900/75 sm:p-3',
                className
            )}
        >
            <div className='mb-2 flex items-center justify-between gap-2 px-0.5 text-[11px] font-medium tabular-nums text-muted-foreground'>
                <span>Page {pageNumber}</span>
                <div className='flex items-center gap-2'>
                    <span>
                        {filledCount}/{activePreset.perPage}
                    </span>
                    {mobilePageControls}
                </div>
            </div>

            <div className='flex flex-1 items-center justify-center'>
                <div
                    data-testid={`demo-binder-grid-${preset}-p${pageNumber}`}
                    className={cn('grid', activePreset.pageGridClass, activePreset.gapClass)}
                    style={{
                        gridTemplateColumns: `repeat(${activePreset.cols}, minmax(0, 1fr))`
                    }}
                >
                    {pockets.map((entry, idx) => {
                        if (!entry) {
                            return (
                                <div
                                    key={`empty-${pageNumber}-${idx}`}
                                    aria-hidden='true'
                                    data-testid='demo-binder-empty-pocket'
                                    className='aspect-[2.5/3.5] rounded-[6px] border border-dashed border-border/70 bg-muted/25 dark:bg-zinc-950/40'
                                />
                            );
                        }

                        const { seed, slot } = entry;
                        if (seed.defaultChase) {
                            return (
                                <button
                                    key={slot.id}
                                    type='button'
                                    onClick={() => onToggleChase(seed.id)}
                                    aria-label={
                                        slot.isChase
                                            ? `Fulfill ${slot.cardName} chase slot`
                                            : `Revert ${slot.cardName} to chase slot`
                                    }
                                    className='group relative rounded-[6px] text-left transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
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
                            );
                        }

                        return (
                            <div key={slot.id} className='relative'>
                                <BinderCard slot={slot} />
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}

export function BinderSharingShowcase() {
    const [viewMode, setViewMode] = useState<ViewMode>('binder');
    const [preset, setPreset] = useState<GridPreset>('4x3');
    const [spineColor, setSpineColor] = useState<DemoSpineColor>('water');
    const [mobilePage, setMobilePage] = useState<1 | 2>(1);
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

    const allEntries: ResolvedDemoEntry[] = useMemo(
        () =>
            DEMO_BINDER_SLOTS.map((seed, idx) => ({
                seed,
                slot: toResolvedSlot(seed, idx, seed.defaultChase && !fulfilledIds.has(seed.id))
            })),
        [fulfilledIds]
    );

    const spreadCapacity = activePreset.perPage * 2;
    const spreadEntries = useMemo(
        () => allEntries.slice(0, spreadCapacity),
        [allEntries, spreadCapacity]
    );

    const page1Pockets = useMemo<(ResolvedDemoEntry | null)[]>(
        () =>
            Array.from(
                { length: activePreset.perPage },
                (_, idx) => spreadEntries[idx] ?? null
            ),
        [spreadEntries, activePreset.perPage]
    );

    const page2Pockets = useMemo<(ResolvedDemoEntry | null)[]>(
        () =>
            Array.from(
                { length: activePreset.perPage },
                (_, idx) => spreadEntries[activePreset.perPage + idx] ?? null
            ),
        [spreadEntries, activePreset.perPage]
    );

    const activeStatsEntries = viewMode === 'binder' ? spreadEntries : allEntries;
    const ownedCount = activeStatsEntries.filter(({ slot }) => !slot.isChase).length;
    const chaseCount = activeStatsEntries.length - ownedCount;
    const completionPercent = Math.round((ownedCount / activeStatsEntries.length) * 100);

    const totalOwned = allEntries.filter(({ slot }) => !slot.isChase).length;
    const totalCompletion = Math.round((totalOwned / allEntries.length) * 100);

    const spineStyle = BINDER_COLOR_STYLES[spineColor];
    const spineHex = BINDER_COLOR_HEX[spineColor];
    const shellTheme = BINDER_SHELL_THEMES[spineColor];

    const previewCards: BinderCoverPreviewCard[] = useMemo(
        () =>
            allEntries.slice(0, 4).map(({ slot }) => ({
                id: slot.id,
                cardName: slot.cardName,
                imageKey: slot.imageKey,
                isChase: slot.isChase
            })),
        [allEntries]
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

    const mobilePageSwitcher = (
        <div className='inline-flex items-center gap-0.5 rounded-md border border-border bg-background p-0.5 lg:hidden'>
            <button
                type='button'
                aria-label='Previous binder page'
                disabled={mobilePage === 1}
                onClick={() => setMobilePage(1)}
                className='inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground transition-colors hover:text-foreground disabled:opacity-35'
            >
                <ChevronLeft className='h-3.5 w-3.5' aria-hidden='true' />
            </button>
            <span className='px-1 font-mono text-[10px] font-medium text-foreground'>
                {mobilePage}/2
            </span>
            <button
                type='button'
                aria-label='Next binder page'
                disabled={mobilePage === 2}
                onClick={() => setMobilePage(2)}
                className='inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground transition-colors hover:text-foreground disabled:opacity-35'
            >
                <ChevronRight className='h-3.5 w-3.5' aria-hidden='true' />
            </button>
        </div>
    );

    return (
        <div className='flex w-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm'>
            {/* Unified Toolbar: Binder title + 3-tab Switcher (Binder | List | Share) */}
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

                <div
                    role='tablist'
                    aria-label='Binder preview view'
                    className='inline-flex items-center rounded-lg border border-border bg-background p-0.5'
                >
                    <button
                        type='button'
                        role='tab'
                        aria-selected={viewMode === 'binder'}
                        onClick={() => setViewMode('binder')}
                        className={cn(
                            'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                            viewMode === 'binder'
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:text-foreground'
                        )}
                    >
                        <BookOpen className='h-3.5 w-3.5' aria-hidden='true' />
                        Binder
                    </button>

                    <button
                        type='button'
                        role='tab'
                        aria-selected={viewMode === 'list'}
                        onClick={() => setViewMode('list')}
                        className={cn(
                            'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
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
                            'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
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

            {/* Constant-Height Sub-bar: Completion stats + Grid Presets + Cover Color Swatches */}
            <div className='flex min-h-[44px] flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/20 px-3.5 py-2 text-xs sm:px-4'>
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

                <div className='flex min-h-[26px] items-center gap-3'>
                    {viewMode === 'binder' ? (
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
                    ) : (
                        <span className='hidden text-[11px] text-muted-foreground sm:inline'>
                            {viewMode === 'list'
                                ? `${allEntries.length} cards across 2 pages`
                                : 'Public binder link & preview'}
                        </span>
                    )}

                    <div
                        className='flex items-center gap-1.5'
                        role='group'
                        aria-label='Binder cover color'
                    >
                        {SPINE_OPTIONS.map((color) => (
                            <button
                                key={color}
                                type='button'
                                aria-label={`${BINDER_COLOR_STYLES[color].label} binder cover`}
                                aria-pressed={spineColor === color}
                                onClick={() => setSpineColor(color)}
                                className={cn(
                                    'h-3.5 w-3.5 rounded-full transition-transform',
                                    BINDER_COLOR_STYLES[color].swatchBg,
                                    spineColor === color
                                        ? 'scale-110 ring-2 ring-foreground ring-offset-2 ring-offset-background'
                                        : 'opacity-70 hover:opacity-100'
                                )}
                            />
                        ))}
                    </div>
                </div>
            </div>

            {/* Constant-Height Stage: identical height across 2×2, 3×3, 4×3, List, and Share */}
            <div className='flex h-[432px] w-full overflow-hidden sm:h-[468px] lg:h-[516px]'>
                {viewMode === 'binder' && (
                    <div className='flex min-w-0 flex-1 items-stretch p-2.5 sm:p-3.5 lg:p-4'>
                        {/* Tactile Virtual Binder Outer Cover Shell */}
                        <div
                            data-testid='demo-binder-shell'
                            className={cn(
                                'flex min-w-0 flex-1 overflow-hidden rounded-xl border-2 shadow-inner transition-colors',
                                shellTheme.coverBorder,
                                shellTheme.coverBg
                            )}
                        >
                            {/* Left binder cover edge */}
                            <div
                                aria-hidden='true'
                                className={cn('w-1.5 shrink-0 transition-colors', spineStyle.spineBg)}
                            />

                            {/* Open 2-Page Spread (desktop) / Framed Single-Page Sleeve (mobile) */}
                            <div className='flex min-w-0 flex-1 items-stretch gap-2 p-2 sm:p-2.5 lg:gap-0 lg:p-3'>
                                <BinderPageSheet
                                    pageNumber={1}
                                    preset={preset}
                                    activePreset={activePreset}
                                    pockets={page1Pockets}
                                    onToggleChase={toggleChaseSlot}
                                    mobilePageControls={mobilePageSwitcher}
                                    className={mobilePage === 1 ? 'flex' : 'hidden lg:flex'}
                                />

                                {/* Center Binder Spine Crease & Rings (desktop 2-page spread) */}
                                <div
                                    aria-hidden='true'
                                    className='relative mx-2 hidden w-3.5 shrink-0 flex-col items-center justify-evenly rounded-full bg-gradient-to-r from-black/[0.06] via-black/[0.14] to-black/[0.06] dark:from-white/[0.03] dark:via-black/55 dark:to-white/[0.03] lg:flex'
                                >
                                    <div className='absolute inset-y-2 left-1/2 w-px -translate-x-1/2 bg-border/80' />
                                    <span className='relative z-10 h-1.5 w-3 rounded-full border border-border/80 bg-muted shadow-sm' />
                                    <span className='relative z-10 h-1.5 w-3 rounded-full border border-border/80 bg-muted shadow-sm' />
                                    <span className='relative z-10 h-1.5 w-3 rounded-full border border-border/80 bg-muted shadow-sm' />
                                </div>

                                <BinderPageSheet
                                    pageNumber={2}
                                    preset={preset}
                                    activePreset={activePreset}
                                    pockets={page2Pockets}
                                    onToggleChase={toggleChaseSlot}
                                    mobilePageControls={mobilePageSwitcher}
                                    className={mobilePage === 2 ? 'flex' : 'hidden lg:flex'}
                                />
                            </div>

                            {/* Symmetric right binder cover edge (desktop open spread) */}
                            <div
                                aria-hidden='true'
                                className={cn(
                                    'hidden w-1.5 shrink-0 transition-colors lg:block',
                                    spineStyle.spineBg
                                )}
                            />
                        </div>
                    </div>
                )}

                {viewMode === 'list' && (
                    <div className='min-w-0 flex-1 overflow-y-auto divide-y divide-border/70'>
                        {allEntries.map(({ seed, slot }, index) => (
                            <div
                                key={slot.id}
                                className='flex items-center gap-3 px-4 py-2.5 text-xs sm:px-5'
                            >
                                <span className='w-5 shrink-0 font-mono text-[11px] text-muted-foreground'>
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
                                            'shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors',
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
                    <div className='flex min-w-0 flex-1 flex-col items-center justify-center p-4 sm:p-6'>
                        <div className='flex w-full max-w-xl flex-col gap-4'>
                            {/* Clickable public URL strip */}
                            <div className='flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-3.5 py-2.5 text-xs'>
                                <Link
                                    href={LIVE_DEMO_BINDER_HREF}
                                    className='truncate font-mono text-foreground hover:underline underline-offset-4'
                                >
                                    {LIVE_DEMO_BINDER_URL}
                                </Link>
                                <button
                                    type='button'
                                    onClick={handleCopyLink}
                                    className='inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-accent'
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

                            {/* Clickable social link preview card (mirrors real R2-cached OG card) */}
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
                                    <div className='grid flex-1 grid-cols-[1fr_140px] items-center gap-4 p-4 sm:grid-cols-[1fr_176px] sm:p-5'>
                                        <div className='flex min-w-0 flex-col gap-2.5'>
                                            <span className='text-[10px] font-semibold tracking-wider text-zinc-400'>
                                                BINDER
                                            </span>
                                            <div>
                                                <p className='truncate text-lg font-bold tracking-tight text-white group-hover:underline underline-offset-4 sm:text-2xl'>
                                                    Grail Master Set
                                                </p>
                                                <p className='mt-1 text-xs text-zinc-300 sm:text-sm'>
                                                    by @misty
                                                </p>
                                            </div>
                                            <p className='text-xs tabular-nums text-zinc-300 sm:text-sm'>
                                                <strong className='text-white'>
                                                    {allEntries.length}
                                                </strong>{' '}
                                                cards ·{' '}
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

                            <p className='text-center text-xs text-muted-foreground'>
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
    );
}

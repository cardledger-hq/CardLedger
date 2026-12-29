'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
    BookOpen,
    Check,
    Copy,
    GitFork,
    Globe,
    Share2,
    Sparkles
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
import { UserAvatar } from '@/src/components/profile/UserAvatar';
import { cn } from '@/src/lib/utils';

type ShowcaseMode = 'spread' | 'share';
type SpreadPreset = '3x3' | '2x2';

const SPINE_OPTIONS: readonly BinderColor[] = ['fire', 'water', 'grass', 'dragon'];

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
    marketPrice: number;
    note?: string;
}

const DEMO_SLOT_SEEDS: readonly DemoSlotSeed[] = [
    {
        id: 'demo-slot-0',
        cardId: 'base1-4',
        cardName: 'Charizard',
        setId: 'base1',
        setName: 'Base Set',
        cardNumber: '4',
        printedTotal: 102,
        imageKey: 'cards/base1-4',
        defaultChase: false,
        marketPrice: 488.02,
        note: 'Clean holo foil'
    },
    {
        id: 'demo-slot-1',
        cardId: 'neo1-9',
        cardName: 'Lugia',
        setId: 'neo1',
        setName: 'Neo Genesis',
        cardNumber: '9',
        printedTotal: 111,
        imageKey: 'cards/neo1-9',
        defaultChase: false,
        marketPrice: 482.24
    },
    {
        id: 'demo-slot-2',
        cardId: 'swsh7-215',
        cardName: 'Umbreon VMAX',
        setId: 'swsh7',
        setName: 'Evolving Skies',
        cardNumber: '215',
        printedTotal: 203,
        imageKey: 'cards/swsh7-215',
        defaultChase: true,
        marketPrice: 1771.37
    },
    {
        id: 'demo-slot-3',
        cardId: 'swsh12pt5gg-GG69',
        cardName: 'Giratina VSTAR',
        setId: 'swsh12pt5gg',
        setName: 'Crown Zenith',
        cardNumber: 'GG69',
        printedTotal: 70,
        imageKey: 'cards/swsh12pt5gg-GG69',
        defaultChase: false,
        marketPrice: 192.43
    },
    {
        id: 'demo-slot-4',
        cardId: 'ex8-102',
        cardName: 'Rayquaza ex',
        setId: 'ex8',
        setName: 'Deoxys',
        cardNumber: '102',
        printedTotal: 108,
        imageKey: 'cards/ex8-102',
        defaultChase: true,
        marketPrice: 239.99
    },
    {
        id: 'demo-slot-5',
        cardId: 'ex13-8',
        cardName: 'Gyarados δ',
        setId: 'ex13',
        setName: 'Holon Phantoms',
        cardNumber: '8',
        printedTotal: 110,
        imageKey: 'cards/ex13-8',
        defaultChase: false,
        marketPrice: 349.99
    }
];

function toResolvedSlot(seed: DemoSlotSeed, slotIndex: number, isChase: boolean): ResolvedBinderSlot {
    return {
        id: seed.id,
        binderId: 'demo-binder',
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
        tradeStatus: slotIndex === 0 ? TradeStatus.FOR_TRADE : TradeStatus.NONE,
        askingPrice: null,
        tradeNote: null,
        purchasePrice: isChase ? null : Number((seed.marketPrice * 0.82).toFixed(2)),
        marketPrice: isChase ? null : seed.marketPrice,
        acquiredAt: isChase ? null : new Date('2026-04-12T00:00:00Z'),
        note: seed.note ?? null
    };
}

export function BinderSharingShowcase() {
    const [mode, setMode] = useState<ShowcaseMode>('spread');
    const [preset, setPreset] = useState<SpreadPreset>('3x3');
    const [spineColor, setSpineColor] = useState<BinderColor>('fire');
    const [fulfilledIds, setFulfilledIds] = useState<ReadonlySet<string>>(() => new Set());
    const [copiedDemo, setCopiedDemo] = useState(false);
    const copyTimerRef = useRef<number | null>(null);

    useEffect(() => {
        return () => {
            if (copyTimerRef.current !== null) {
                window.clearTimeout(copyTimerRef.current);
            }
        };
    }, []);

    const cols = preset === '2x2' ? 2 : 3;
    const pocketCount = preset === '2x2' ? 4 : 6;

    const visibleSlots = useMemo(() => {
        return DEMO_SLOT_SEEDS.slice(0, pocketCount).map((seed, idx) => {
            const isChase = seed.defaultChase && !fulfilledIds.has(seed.id);
            return {
                seed,
                slot: toResolvedSlot(seed, idx, isChase)
            };
        });
    }, [pocketCount, fulfilledIds]);

    const ownedCount = visibleSlots.filter(({ slot }) => !slot.isChase).length;
    const chaseCount = visibleSlots.length - ownedCount;
    const completionPercent = Math.round((ownedCount / visibleSlots.length) * 100);
    const spineStyle = BINDER_COLOR_STYLES[spineColor];
    const spineHex = BINDER_COLOR_HEX[spineColor];

    const previewCards: BinderCoverPreviewCard[] = useMemo(
        () =>
            visibleSlots.slice(0, 4).map(({ slot }) => ({
                id: slot.id,
                cardName: slot.cardName,
                imageKey: slot.imageKey,
                isChase: slot.isChase
            })),
        [visibleSlots]
    );

    const toggleChaseSlot = (id: string) => {
        setFulfilledIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const handleCopyDemoLink = () => {
        setCopiedDemo(true);
        if (copyTimerRef.current !== null) {
            window.clearTimeout(copyTimerRef.current);
        }
        copyTimerRef.current = window.setTimeout(() => {
            setCopiedDemo(false);
            copyTimerRef.current = null;
        }, 1600);
    };

    return (
        <div className='flex h-full w-full flex-col gap-4 bg-muted/20 p-4 sm:p-6'>
            {/* Interactive mode switch */}
            <div className='flex flex-wrap items-center justify-between gap-2'>
                <div
                    role='tablist'
                    aria-label='Binder showcase view'
                    className='inline-flex rounded-lg border border-border bg-background p-0.5'
                >
                    <button
                        type='button'
                        role='tab'
                        aria-selected={mode === 'spread'}
                        onClick={() => setMode('spread')}
                        className={cn(
                            'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                            mode === 'spread'
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:text-foreground'
                        )}
                    >
                        <BookOpen className='h-3.5 w-3.5' aria-hidden='true' />
                        Binder spread
                    </button>
                    <button
                        type='button'
                        role='tab'
                        aria-selected={mode === 'share'}
                        onClick={() => setMode('share')}
                        className={cn(
                            'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                            mode === 'share'
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:text-foreground'
                        )}
                    >
                        <Share2 className='h-3.5 w-3.5' aria-hidden='true' />
                        Shared link &amp; Trade Match
                    </button>
                </div>

                {/* Spine color selector — updates both spread & OG link preview */}
                <div className='flex items-center gap-1.5' role='group' aria-label='Binder spine color'>
                    {SPINE_OPTIONS.map((color) => (
                        <button
                            key={color}
                            type='button'
                            aria-label={`${BINDER_COLOR_STYLES[color].label} binder spine`}
                            aria-pressed={spineColor === color}
                            onClick={() => setSpineColor(color)}
                            className={cn(
                                'h-4 w-4 rounded-full transition-transform',
                                BINDER_COLOR_STYLES[color].swatchBg,
                                spineColor === color
                                    ? 'scale-110 ring-2 ring-foreground ring-offset-2 ring-offset-background'
                                    : 'opacity-70 hover:opacity-100'
                            )}
                        />
                    ))}
                </div>
            </div>

            {mode === 'spread' ? (
                /* Interactive Vinyl-Sleeve Binder Spread */
                <div className='flex overflow-hidden rounded-xl border border-border bg-card shadow-sm'>
                    <div aria-hidden='true' className={cn('w-2.5 shrink-0', spineStyle.spineBg)} />

                    <div className='flex min-w-0 flex-1 flex-col gap-3 p-3.5 sm:p-4'>
                        <div className='flex flex-wrap items-center justify-between gap-2'>
                            <div className='min-w-0'>
                                <div className='flex items-center gap-2'>
                                    <span className='truncate text-sm font-semibold text-foreground'>
                                        Grail Master Set
                                    </span>
                                    <span className='inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400'>
                                        <Globe className='h-2.5 w-2.5' aria-hidden='true' />
                                        Public
                                    </span>
                                </div>
                                <p className='text-xs tabular-nums text-muted-foreground'>
                                    {ownedCount} owned · {chaseCount} chase · {completionPercent}% complete
                                </p>
                            </div>

                            {/* Fixed-pocket preset switcher */}
                            <div
                                role='group'
                                aria-label='Pocket grid preset'
                                className='inline-flex rounded-md border border-border bg-muted/40 p-0.5 text-[11px]'
                            >
                                {(['2x2', '3x3'] as const).map((option) => (
                                    <button
                                        key={option}
                                        type='button'
                                        aria-pressed={preset === option}
                                        onClick={() => setPreset(option)}
                                        className={cn(
                                            'rounded px-2 py-0.5 font-mono font-medium transition-colors',
                                            preset === option
                                                ? 'bg-background text-foreground shadow-sm'
                                                : 'text-muted-foreground hover:text-foreground'
                                        )}
                                    >
                                        {option === '2x2' ? '2×2' : '3×3'}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Progress bar */}
                        <div className='h-1.5 w-full overflow-hidden rounded-full bg-muted'>
                            <div
                                className={cn('h-full rounded-full transition-all duration-300', spineStyle.spineBg)}
                                style={{ width: `${completionPercent}%` }}
                            />
                        </div>

                        {/* Fixed-pocket spread using real BinderCard */}
                        <div
                            className='grid gap-2 sm:gap-2.5'
                            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
                        >
                            {visibleSlots.map(({ seed, slot }) => {
                                const isInteractiveChase = seed.defaultChase;
                                if (isInteractiveChase) {
                                    return (
                                        <button
                                            key={slot.id}
                                            type='button'
                                            onClick={() => toggleChaseSlot(seed.id)}
                                            aria-label={
                                                slot.isChase
                                                    ? `Fulfill ${slot.cardName} chase slot`
                                                    : `Revert ${slot.cardName} to chase slot`
                                            }
                                            className='group relative rounded-[7px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                                        >
                                            <BinderCard slot={slot} />
                                            <span
                                                className={cn(
                                                    'pointer-events-none absolute inset-x-1 bottom-1.5 z-10 flex items-center justify-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold shadow-sm transition-colors',
                                                    slot.isChase
                                                        ? 'bg-black/80 text-white group-hover:bg-emerald-600'
                                                        : 'bg-emerald-600/95 text-white'
                                                )}
                                            >
                                                {slot.isChase ? (
                                                    'Tap to fulfill'
                                                ) : (
                                                    <>
                                                        <Check className='h-2.5 w-2.5' aria-hidden='true' />
                                                        Owned
                                                    </>
                                                )}
                                            </span>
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

                        <p className='text-[11px] text-muted-foreground'>
                            Tap a faded chase slot to fulfill it with an owned copy and watch completion update.
                        </p>
                    </div>
                </div>
            ) : (
                /* Shared Link + Trade Match + Social Unfurl Preview */
                <div className='flex flex-col gap-3'>
                    {/* Public URL & action strip */}
                    <div className='flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2.5 shadow-sm'>
                        <div className='flex min-w-0 items-center gap-2 text-xs'>
                            <UserAvatar
                                name='Misty'
                                username='misty'
                                avatarCardId='neo1-9'
                                avatarImageKey='cards/neo1-9'
                                avatarCrop={{ x: 52, y: 34, zoom: 1.8, rotate: 0 }}
                                sizeClass='h-6 w-6'
                                sizes='64px'
                            />
                            <span className='truncate font-mono text-foreground'>
                                cardledger.io/u/misty/grails
                            </span>
                        </div>
                        <div className='flex shrink-0 items-center gap-1.5'>
                            <button
                                type='button'
                                onClick={handleCopyDemoLink}
                                className='inline-flex items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-accent'
                            >
                                {copiedDemo ? (
                                    <>
                                        <Check className='h-3 w-3 text-emerald-500' aria-hidden='true' />
                                        Copied
                                    </>
                                ) : (
                                    <>
                                        <Copy className='h-3 w-3' aria-hidden='true' />
                                        Share
                                    </>
                                )}
                            </button>
                            <span className='inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium text-muted-foreground'>
                                <GitFork className='h-3 w-3' aria-hidden='true' />
                                Fork
                            </span>
                        </div>
                    </div>

                    {/* Trade Match banner preview */}
                    <div className='flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs'>
                        <div className='flex items-center gap-2 font-medium text-emerald-800 dark:text-emerald-300'>
                            <Sparkles className='h-3.5 w-3.5 shrink-0' aria-hidden='true' />
                            <span>2 trade matches with your collection</span>
                        </div>
                        <div className='flex flex-wrap items-center gap-1.5 text-[11px]'>
                            <span className='rounded-full bg-emerald-600 px-2 py-0.5 font-medium text-white'>
                                1 Want (Charizard)
                            </span>
                            <span className='rounded-full bg-sky-600 px-2 py-0.5 font-medium text-white'>
                                1 FT/FS match (Umbreon)
                            </span>
                        </div>
                    </div>

                    {/* Social / Discord OG link unfurl preview mirroring the real R2-cached template */}
                    <div className='overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-50 shadow-lg'>
                        <div className='flex items-stretch'>
                            <div
                                aria-hidden='true'
                                className='w-2 shrink-0'
                                style={{ backgroundColor: spineHex }}
                            />
                            <div className='grid flex-1 grid-cols-[1fr_148px] items-center gap-4 p-4 sm:grid-cols-[1fr_172px] sm:p-5'>
                                <div className='flex min-w-0 flex-col gap-3'>
                                    <span className='text-[11px] font-semibold tracking-wider text-zinc-400'>
                                        BINDER
                                    </span>
                                    <div>
                                        <p className='truncate text-xl font-bold tracking-tight text-white sm:text-2xl'>
                                            Grail Master Set
                                        </p>
                                        <div className='mt-2 flex items-center gap-2 text-xs text-zinc-300'>
                                            <UserAvatar
                                                name='Misty'
                                                username='misty'
                                                avatarCardId='neo1-9'
                                                avatarImageKey='cards/neo1-9'
                                                avatarCrop={{ x: 52, y: 34, zoom: 1.8, rotate: 0 }}
                                                sizeClass='h-5 w-5'
                                                sizes='64px'
                                            />
                                            <span>by @misty</span>
                                        </div>
                                    </div>
                                    <p className='text-xs font-medium tabular-nums text-zinc-300'>
                                        <strong className='text-white'>{visibleSlots.length}</strong> cards
                                        {' · '}
                                        <strong className='text-emerald-400'>
                                            {completionPercent}%
                                        </strong>{' '}
                                        complete
                                    </p>
                                    <div className='flex items-center gap-1.5 pt-1 text-[11px] font-medium text-zinc-400'>
                                        <span className='inline-flex h-5 w-5 items-center justify-center rounded border border-zinc-200 bg-black text-[9px] font-bold text-white'>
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
                    </div>
                </div>
            )}
        </div>
    );
}

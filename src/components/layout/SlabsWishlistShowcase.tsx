'use client';

import { useState } from 'react';
import { Award, Bookmark, Check, ExternalLink, RotateCcw } from 'lucide-react';
import {
    CardCondition,
    GradingCompany,
    TradeStatus,
    WishlistIntent
} from '@/prisma/generated/enums';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import {
    formatGradeBadge,
    getGradePillClassName
} from '@/src/shared-types/grading';
import {
    getTradeStatusOverlayClasses,
    TRADE_STATUS_BADGE_LABELS,
    WISHLIST_INTENT_SHORT_LABELS
} from '@/src/shared-types/wishlist';
import { cn } from '@/src/lib/utils';

type WorkbenchTab = 'slabs' | 'wishlist';

interface SlabPreset {
    id: string;
    label: string;
    condition: CardCondition;
    gradingCompany: GradingCompany | null;
    grade: string | null;
    certNumber: string | null;
    estimateLabel: string;
    estimateValue: string;
    rawComp: string;
    tradeStatus: TradeStatus;
    askingLabel: string | null;
}

const SLAB_PRESETS: readonly SlabPreset[] = [
    {
        id: 'psa-10',
        label: 'PSA 10',
        condition: CardCondition.graded,
        gradingCompany: GradingCompany.PSA,
        grade: '10',
        certNumber: '84920144',
        estimateLabel: 'Custom slab estimate',
        estimateValue: '$1,650.00',
        rawComp: '$482.24',
        tradeStatus: TradeStatus.FOR_SALE,
        askingLabel: 'Ask $1,600'
    },
    {
        id: 'bgs-95',
        label: 'BGS 9.5',
        condition: CardCondition.graded,
        gradingCompany: GradingCompany.BGS,
        grade: '9.5',
        certNumber: '0015938271',
        estimateLabel: 'Custom slab estimate',
        estimateValue: '$1,120.00',
        rawComp: '$482.24',
        tradeStatus: TradeStatus.FOR_TRADE,
        askingLabel: 'TV $1,150'
    },
    {
        id: 'cgc-10',
        label: 'CGC 10',
        condition: CardCondition.graded,
        gradingCompany: GradingCompany.CGC,
        grade: '10',
        certNumber: '4291085003',
        estimateLabel: 'Custom slab estimate',
        estimateValue: '$1,380.00',
        rawComp: '$482.24',
        tradeStatus: TradeStatus.FOR_TRADE_OR_SALE,
        askingLabel: 'Ask $1,350'
    },
    {
        id: 'tag-10',
        label: 'TAG 10',
        condition: CardCondition.graded,
        gradingCompany: GradingCompany.TAG,
        grade: '10',
        certNumber: 'Q8410294',
        estimateLabel: 'Custom slab estimate',
        estimateValue: '$1,420.00',
        rawComp: '$482.24',
        tradeStatus: TradeStatus.NONE,
        askingLabel: null
    },
    {
        id: 'raw-nm',
        label: 'Raw NM',
        condition: CardCondition.nearMint,
        gradingCompany: null,
        grade: null,
        certNumber: null,
        estimateLabel: 'Live raw market',
        estimateValue: '$482.24',
        rawComp: '$482.24',
        tradeStatus: TradeStatus.FOR_TRADE,
        askingLabel: 'TV $480'
    }
];

interface DemoWishlistRow {
    id: string;
    cardName: string;
    setLabel: string;
    imageKey: string;
    intent: WishlistIntent;
    spec: string;
    marketPrice: number;
}

const DEMO_WISHLIST: readonly DemoWishlistRow[] = [
    {
        id: 'wish-1',
        cardName: 'Umbreon VMAX',
        setLabel: 'Evolving Skies · #215',
        imageKey: 'cards/swsh7-215',
        intent: WishlistIntent.WANT_TO_TRADE,
        spec: 'Raw NM · Holo',
        marketPrice: 1771.37
    },
    {
        id: 'wish-2',
        cardName: 'Rayquaza ex',
        setLabel: 'Deoxys · #102',
        imageKey: 'cards/ex8-102',
        intent: WishlistIntent.WANT_TO_BUY,
        spec: 'PSA 9+',
        marketPrice: 239.99
    },
    {
        id: 'wish-3',
        cardName: 'Pikachu & Zekrom GX',
        setLabel: 'SM Promos · #SM168',
        imageKey: 'cards/smp-SM168',
        intent: WishlistIntent.WTB_OR_WTT,
        spec: 'Raw NM',
        marketPrice: 153.75
    }
];

export function SlabsWishlistShowcase() {
    const [tab, setTab] = useState<WorkbenchTab>('slabs');
    const [selectedSlabId, setSelectedSlabId] = useState<string>('psa-10');
    const [acquiredIds, setAcquiredIds] = useState<ReadonlySet<string>>(() => new Set());

    const activeSlab = SLAB_PRESETS.find((p) => p.id === selectedSlabId) ?? SLAB_PRESETS[0];
    const isGraded =
        activeSlab.condition === CardCondition.graded &&
        activeSlab.gradingCompany !== null &&
        activeSlab.grade !== null;

    const addedPortfolioValue = DEMO_WISHLIST.reduce(
        (sum, row) => (acquiredIds.has(row.id) ? sum + row.marketPrice : sum),
        0
    );
    const remainingWishlistCount = DEMO_WISHLIST.length - acquiredIds.size;

    const toggleAcquired = (id: string) => {
        setAcquiredIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    return (
        <div className='flex h-full w-full flex-col gap-4 bg-muted/20 p-4 sm:p-6'>
            {/* View toggle */}
            <div className='flex items-center justify-between gap-2'>
                <div
                    role='tablist'
                    aria-label='Slabs and wishlist view'
                    className='inline-flex rounded-lg border border-border bg-background p-0.5'
                >
                    <button
                        type='button'
                        role='tab'
                        aria-selected={tab === 'slabs'}
                        onClick={() => setTab('slabs')}
                        className={cn(
                            'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                            tab === 'slabs'
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:text-foreground'
                        )}
                    >
                        <Award className='h-3.5 w-3.5' aria-hidden='true' />
                        Graded slabs
                    </button>
                    <button
                        type='button'
                        role='tab'
                        aria-selected={tab === 'wishlist'}
                        onClick={() => setTab('wishlist')}
                        className={cn(
                            'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                            tab === 'wishlist'
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:text-foreground'
                        )}
                    >
                        <Bookmark className='h-3.5 w-3.5' aria-hidden='true' />
                        Wishlist &amp; Got It!
                    </button>
                </div>
            </div>

            {tab === 'slabs' ? (
                <div className='flex flex-col gap-4 rounded-xl border border-border bg-card p-4 shadow-sm'>
                    {/* Grader selector pills */}
                    <div className='flex flex-wrap gap-1.5' role='group' aria-label='Condition or grading company'>
                        {SLAB_PRESETS.map((preset) => (
                            <button
                                key={preset.id}
                                type='button'
                                aria-pressed={selectedSlabId === preset.id}
                                onClick={() => setSelectedSlabId(preset.id)}
                                className={cn(
                                    'rounded-md border px-2.5 py-1 font-mono text-xs font-semibold transition-colors',
                                    selectedSlabId === preset.id
                                        ? 'border-foreground bg-foreground text-background'
                                        : 'border-border bg-background text-muted-foreground hover:text-foreground'
                                )}
                            >
                                {preset.label}
                            </button>
                        ))}
                    </div>

                    {/* Card + live slab ledger details */}
                    <div className='flex flex-col items-center gap-4 sm:flex-row sm:items-stretch'>
                        <div className='relative aspect-[2.5/3.5] w-40 shrink-0 overflow-hidden rounded-lg border border-border bg-muted shadow-md'>
                            <ResilientImage
                                loader={r2ImageLoader}
                                src='cards/neo1-9'
                                alt='Lugia Neo Genesis'
                                fill
                                sizes='192px'
                                className='object-cover'
                            />
                            <div className='absolute left-2 top-2 z-10 flex flex-col items-start gap-1'>
                                {isGraded && (
                                    <span
                                        className={cn(
                                            'rounded-md border px-1.5 py-0.5 text-[11px] font-bold tracking-tight shadow-md backdrop-blur-sm',
                                            getGradePillClassName(
                                                activeSlab.gradingCompany!,
                                                activeSlab.grade!
                                            )
                                        )}
                                    >
                                        {formatGradeBadge(
                                            activeSlab.gradingCompany!,
                                            activeSlab.grade!
                                        )}
                                    </span>
                                )}
                                {activeSlab.tradeStatus !== TradeStatus.NONE && (
                                    <span
                                        className={cn(
                                            'rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tracking-tight shadow-md backdrop-blur-sm',
                                            getTradeStatusOverlayClasses(activeSlab.tradeStatus)
                                        )}
                                    >
                                        {TRADE_STATUS_BADGE_LABELS[activeSlab.tradeStatus]}
                                    </span>
                                )}
                            </div>
                        </div>

                        <div className='flex min-w-0 flex-1 flex-col justify-between gap-3'>
                            <div>
                                <p className='text-base font-semibold text-foreground'>Lugia</p>
                                <p className='text-xs text-muted-foreground'>
                                    Neo Genesis · #9/111 · Holo Rare
                                </p>
                            </div>

                            <dl className='grid grid-cols-2 gap-2.5 rounded-lg border border-border/80 bg-muted/25 p-3 text-xs'>
                                <div>
                                    <dt className='text-[11px] text-muted-foreground'>
                                        {activeSlab.estimateLabel}
                                    </dt>
                                    <dd className='mt-0.5 font-mono text-base font-bold text-foreground'>
                                        {activeSlab.estimateValue}
                                    </dd>
                                </div>
                                <div>
                                    <dt className='text-[11px] text-muted-foreground'>
                                        {activeSlab.certNumber ? 'Cert number' : 'Raw NM comp'}
                                    </dt>
                                    <dd className='mt-0.5 font-mono text-sm font-semibold text-foreground'>
                                        {activeSlab.certNumber
                                            ? `#${activeSlab.certNumber}`
                                            : activeSlab.rawComp}
                                    </dd>
                                </div>
                                <div>
                                    <dt className='text-[11px] text-muted-foreground'>Availability</dt>
                                    <dd className='mt-0.5 font-medium text-foreground'>
                                        {activeSlab.tradeStatus === TradeStatus.NONE
                                            ? 'Personal collection'
                                            : TRADE_STATUS_BADGE_LABELS[activeSlab.tradeStatus]}
                                    </dd>
                                </div>
                                <div>
                                    <dt className='text-[11px] text-muted-foreground'>
                                        {activeSlab.askingLabel ? 'Asking / TV' : 'Privacy'}
                                    </dt>
                                    <dd className='mt-0.5 font-mono font-semibold text-foreground'>
                                        {activeSlab.askingLabel ?? 'Cert hidden publicly'}
                                    </dd>
                                </div>
                            </dl>

                            <div className='flex items-center justify-between gap-2 text-xs text-muted-foreground'>
                                <span>Direct eBay Sold comps for quick slab pricing</span>
                                <span className='inline-flex shrink-0 items-center gap-1 font-medium text-foreground'>
                                    eBay Sold
                                    <ExternalLink className='h-3 w-3' aria-hidden='true' />
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            ) : (
                <div className='flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-sm'>
                    {/* Honest portfolio separation readout */}
                    <div className='flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3 text-xs'>
                        <div>
                            <p className='font-semibold text-foreground'>
                                Wishlist ({remainingWishlistCount})
                            </p>
                            <p className='text-muted-foreground'>
                                Unowned wants stay separate from portfolio value
                            </p>
                        </div>
                        <div className='text-right font-mono'>
                            <p className='text-[10px] text-muted-foreground'>Added to portfolio</p>
                            <p
                                className={cn(
                                    'text-sm font-bold',
                                    addedPortfolioValue > 0
                                        ? 'text-trend-up'
                                        : 'text-muted-foreground'
                                )}
                            >
                                +$
                                {addedPortfolioValue.toLocaleString(undefined, {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2
                                })}
                            </p>
                        </div>
                    </div>

                    {/* Interactive Wishlist list */}
                    <div className='divide-y divide-border/70'>
                        {DEMO_WISHLIST.map((row) => {
                            const isOwned = acquiredIds.has(row.id);
                            return (
                                <div
                                    key={row.id}
                                    className='flex items-center gap-3 py-2.5 first:pt-0 last:pb-0'
                                >
                                    <div className='relative aspect-[2.5/3.5] w-10 shrink-0 overflow-hidden rounded border border-border bg-muted'>
                                        <ResilientImage
                                            loader={r2ImageLoader}
                                            src={row.imageKey}
                                            alt={row.cardName}
                                            fill
                                            sizes='192px'
                                            className='object-cover'
                                        />
                                    </div>
                                    <div className='min-w-0 flex-1'>
                                        <div className='flex items-center gap-1.5'>
                                            <p className='truncate text-sm font-medium text-foreground'>
                                                {row.cardName}
                                            </p>
                                            {!isOwned && (
                                                <span className='shrink-0 rounded border border-border bg-muted/60 px-1.5 py-0.5 text-[10px] font-semibold text-foreground'>
                                                    {WISHLIST_INTENT_SHORT_LABELS[row.intent]}
                                                </span>
                                            )}
                                        </div>
                                        <p className='truncate text-xs text-muted-foreground'>
                                            {row.setLabel} · {row.spec}
                                        </p>
                                    </div>

                                    <div className='flex shrink-0 items-center gap-2'>
                                        <span className='hidden font-mono text-xs font-semibold text-foreground sm:inline'>
                                            ${row.marketPrice.toFixed(2)}
                                        </span>
                                        <button
                                            type='button'
                                            onClick={() => toggleAcquired(row.id)}
                                            className={cn(
                                                'inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                                                isOwned
                                                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400'
                                                    : 'border-border bg-background text-foreground hover:bg-accent'
                                            )}
                                        >
                                            {isOwned ? (
                                                <>
                                                    <Check className='h-3 w-3' aria-hidden='true' />
                                                    In collection
                                                    <RotateCcw className='ml-0.5 h-3 w-3 opacity-70' aria-hidden='true' />
                                                </>
                                            ) : (
                                                'Got it!'
                                            )}
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}

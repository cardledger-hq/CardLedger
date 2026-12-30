'use client';

import { useState } from 'react';
import { ArrowLeftRight, Bookmark, Check, RotateCcw } from 'lucide-react';
import { TradeStatus, WishlistIntent } from '@/prisma/generated/enums';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import {
    getTradeStatusPillClasses,
    TRADE_STATUS_BADGE_LABELS,
    WISHLIST_INTENT_SHORT_LABELS
} from '@/src/shared-types/wishlist';
import { cn } from '@/src/lib/utils';

type WorkbenchTab = 'wishlist' | 'trade';

interface DemoWishlistRow {
    id: string;
    cardName: string;
    setLabel: string;
    imageKey: string;
    intent: WishlistIntent;
    spec: string;
    marketPrice: number;
}

interface DemoTradeRow {
    id: string;
    cardName: string;
    setLabel: string;
    imageKey: string;
    defaultStatus: TradeStatus;
    askingLabel: string;
}

const DEMO_WISHLIST: readonly DemoWishlistRow[] = [
    {
        id: 'wish-1',
        cardName: 'Rayquaza VMAX',
        setLabel: 'Evolving Skies #218',
        imageKey: 'cards/swsh7-218',
        intent: WishlistIntent.WANT_TO_TRADE,
        spec: 'Raw NM',
        marketPrice: 642.5
    },
    {
        id: 'wish-2',
        cardName: 'Gengar VMAX',
        setLabel: 'Fusion Strike #271',
        imageKey: 'cards/swsh8-271',
        intent: WishlistIntent.WANT_TO_BUY,
        spec: 'Raw NM',
        marketPrice: 418.0
    },
    {
        id: 'wish-3',
        cardName: 'Giratina V',
        setLabel: 'Lost Origin #186',
        imageKey: 'cards/swsh11-186',
        intent: WishlistIntent.WTB_OR_WTT,
        spec: 'Raw NM',
        marketPrice: 486.25
    },
    {
        id: 'wish-4',
        cardName: 'Mew ex',
        setLabel: 'Paldean Fates #232',
        imageKey: 'cards/sv04.5-232',
        intent: WishlistIntent.WANT_TO_BUY,
        spec: 'Raw NM',
        marketPrice: 315.4
    }
];

const DEMO_TRADE_COPIES: readonly DemoTradeRow[] = [
    {
        id: 'trade-1',
        cardName: 'Lugia',
        setLabel: 'Neo Genesis #9 · Holo',
        imageKey: 'cards/neo1-9',
        defaultStatus: TradeStatus.FOR_TRADE,
        askingLabel: 'TV $485'
    },
    {
        id: 'trade-2',
        cardName: 'Umbreon VMAX',
        setLabel: 'Evolving Skies #215 · Alt Art',
        imageKey: 'cards/swsh7-215',
        defaultStatus: TradeStatus.FOR_SALE,
        askingLabel: 'Ask $1,750'
    },
    {
        id: 'trade-3',
        cardName: 'Charizard',
        setLabel: 'Base Set #4 · Holo',
        imageKey: 'cards/base1-4',
        defaultStatus: TradeStatus.FOR_TRADE_OR_SALE,
        askingLabel: 'Ask $490'
    },
    {
        id: 'trade-4',
        cardName: 'Gyarados δ',
        setLabel: 'Holon Phantoms #8 · Holo',
        imageKey: 'cards/ex13-8',
        defaultStatus: TradeStatus.NONE,
        askingLabel: 'Ask $350'
    }
];

const TRADE_CYCLE: readonly TradeStatus[] = [
    TradeStatus.FOR_TRADE,
    TradeStatus.FOR_SALE,
    TradeStatus.FOR_TRADE_OR_SALE,
    TradeStatus.NONE
];

function nextTradeStatus(current: TradeStatus): TradeStatus {
    const idx = TRADE_CYCLE.indexOf(current);
    return TRADE_CYCLE[(idx + 1) % TRADE_CYCLE.length];
}

export function WishlistTradeShowcase() {
    const [tab, setTab] = useState<WorkbenchTab>('wishlist');
    const [acquiredIds, setAcquiredIds] = useState<ReadonlySet<string>>(() => new Set());
    const [tradeStatuses, setTradeStatuses] = useState<Record<string, TradeStatus>>(() =>
        Object.fromEntries(DEMO_TRADE_COPIES.map((row) => [row.id, row.defaultStatus]))
    );

    const addedPortfolioValue = DEMO_WISHLIST.reduce(
        (sum, row) => (acquiredIds.has(row.id) ? sum + row.marketPrice : sum),
        0
    );
    const remainingWishlistCount = DEMO_WISHLIST.length - acquiredIds.size;
    const activeTradeCount = DEMO_TRADE_COPIES.filter(
        (row) => (tradeStatuses[row.id] ?? row.defaultStatus) !== TradeStatus.NONE
    ).length;

    const toggleAcquired = (id: string) => {
        setAcquiredIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const cycleTradeStatus = (id: string) => {
        setTradeStatuses((prev) => ({
            ...prev,
            [id]: nextTradeStatus(prev[id] ?? TradeStatus.NONE)
        }));
    };

    return (
        <div className='flex h-full w-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm'>
            {/* Header matching unified high-contrast switcher */}
            <div className='flex flex-wrap items-center justify-between gap-2 border-b border-border px-3.5 py-2.5 sm:px-4'>
                <div
                    role='tablist'
                    aria-label='Wishlist and trade list view'
                    className='inline-flex items-center rounded-lg border border-border bg-background p-0.5'
                >
                    <button
                        type='button'
                        role='tab'
                        aria-selected={tab === 'wishlist'}
                        onClick={() => setTab('wishlist')}
                        className={cn(
                            'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                            tab === 'wishlist'
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:text-foreground'
                        )}
                    >
                        <Bookmark className='h-3.5 w-3.5' aria-hidden='true' />
                        Wishlist
                    </button>
                    <button
                        type='button'
                        role='tab'
                        aria-selected={tab === 'trade'}
                        onClick={() => setTab('trade')}
                        className={cn(
                            'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                            tab === 'trade'
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:text-foreground'
                        )}
                    >
                        <ArrowLeftRight className='h-3.5 w-3.5' aria-hidden='true' />
                        For Trade / Sale
                    </button>
                </div>

                {tab === 'wishlist' ? (
                    <div className='flex items-center gap-2 text-xs tabular-nums'>
                        <span className='text-muted-foreground'>
                            Added:{' '}
                            <strong
                                className={cn(
                                    'font-mono font-semibold',
                                    addedPortfolioValue > 0
                                        ? 'text-trend-up'
                                        : 'text-foreground'
                                )}
                            >
                                +$
                                {addedPortfolioValue.toLocaleString(undefined, {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2
                                })}
                            </strong>
                        </span>
                    </div>
                ) : (
                    <span className='text-xs tabular-nums text-muted-foreground'>
                        <strong className='font-semibold text-foreground'>
                            {activeTradeCount}
                        </strong>{' '}
                        available
                    </span>
                )}
            </div>

            {/* Sub-bar context */}
            <div className='flex items-center justify-between border-b border-border/60 bg-muted/20 px-3.5 py-2 text-xs text-muted-foreground sm:px-4'>
                {tab === 'wishlist' ? (
                    <>
                        <span>Wishlist ({remainingWishlistCount})</span>
                        <span>$0 impact on portfolio until owned</span>
                    </>
                ) : (
                    <>
                        <span>Owned duplicates</span>
                        <span>Click a status pill to cycle FT / FS</span>
                    </>
                )}
            </div>

            {/* Fixed-height list body */}
            <div className='flex h-[288px] flex-col divide-y divide-border/70 overflow-y-auto px-3.5 sm:px-4'>
                {tab === 'wishlist'
                    ? DEMO_WISHLIST.map((row) => {
                          const isOwned = acquiredIds.has(row.id);
                          return (
                              <div
                                  key={row.id}
                                  className='flex flex-1 items-center gap-3 py-2.5'
                              >
                                  <div className='relative aspect-[2.5/3.5] w-9 shrink-0 overflow-hidden rounded border border-border bg-muted'>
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
                                              <span className='shrink-0 rounded border border-border bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground'>
                                                  {WISHLIST_INTENT_SHORT_LABELS[row.intent]}
                                              </span>
                                          )}
                                      </div>
                                      <p className='truncate text-xs text-muted-foreground'>
                                          {row.setLabel} · {row.spec}
                                      </p>
                                  </div>
                                  <div className='flex shrink-0 items-center gap-2.5'>
                                      <span className='hidden font-mono text-xs text-muted-foreground sm:inline'>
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
                                                  <RotateCcw
                                                      className='ml-0.5 h-3 w-3 opacity-70'
                                                      aria-hidden='true'
                                                  />
                                              </>
                                          ) : (
                                              'Got it!'
                                          )}
                                      </button>
                                  </div>
                              </div>
                          );
                      })
                    : DEMO_TRADE_COPIES.map((row) => {
                          const status = tradeStatuses[row.id] ?? row.defaultStatus;
                          const isListed = status !== TradeStatus.NONE;
                          return (
                              <div
                                  key={row.id}
                                  className='flex flex-1 items-center gap-3 py-2.5'
                              >
                                  <div className='relative aspect-[2.5/3.5] w-9 shrink-0 overflow-hidden rounded border border-border bg-muted'>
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
                                      <p className='truncate text-sm font-medium text-foreground'>
                                          {row.cardName}
                                      </p>
                                      <p className='truncate text-xs text-muted-foreground'>
                                          {row.setLabel}
                                      </p>
                                  </div>
                                  <div className='flex shrink-0 items-center gap-2.5'>
                                      {isListed && (
                                          <span className='hidden font-mono text-xs font-medium text-foreground sm:inline'>
                                              {row.askingLabel}
                                          </span>
                                      )}
                                      <button
                                          type='button'
                                          onClick={() => cycleTradeStatus(row.id)}
                                          aria-label={`Change trade status for ${row.cardName}`}
                                          className={cn(
                                              'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                                              isListed
                                                  ? getTradeStatusPillClasses(status)
                                                  : 'border-border bg-background text-muted-foreground hover:text-foreground'
                                          )}
                                      >
                                          {isListed
                                              ? TRADE_STATUS_BADGE_LABELS[status]
                                              : 'Personal'}
                                      </button>
                                  </div>
                              </div>
                          );
                      })}
            </div>
        </div>
    );
}

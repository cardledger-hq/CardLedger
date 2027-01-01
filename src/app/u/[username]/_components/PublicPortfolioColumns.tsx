'use client';

import Link from 'next/link';
import { ColumnDef } from '@tanstack/react-table';
import { ArrowUpDown, ExternalLink } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { CardCondition, CardVariant, GradingCompany, TradeStatus } from '@/prisma/generated/enums';
import {
    RAW_CONDITION_LABEL,
    formatGradeBadge,
    getEbaySoldUrl,
    getGradePillClassName
} from '@/src/shared-types/grading';
import {
    getTradeStatusPillClasses,
    TRADE_STATUS_BADGE_LABELS
} from '@/src/shared-types/wishlist';
import { getTcgPlayerUrl } from '@/src/utils/tcgplayer';

function FormattedPrice({ amount }: { amount: number }) {
    const formatPrice = useFormatPrice();
    return <>{formatPrice(amount)}</>;
}

export interface PublicPortfolioRow {
    id: string;
    cardId: string;
    name: string;
    cardNumber: string;
    setName: string;
    imageKey: string | null;
    variant: string;
    rawVariant: CardVariant;
    condition: CardCondition;
    gradingCompany: GradingCompany | null;
    grade: string | null;
    conditionLabel: string;
    tradeStatus: TradeStatus;
    askingPrice: number | null;
    acquiredAt: string;
    acquiredAtMs: number;
    marketValue: number | null;
    purchasePrice?: number;
    gain?: number | null;
    gainPercent?: number | null;
}

/**
 * Read-only columns for the public Profile Portfolio tab.
 * Strictly omits `certNumber` and any edit controls. Cost & Gain/Loss columns
 * are included ONLY when `showCostBasis === true`.
 */
export function createPublicPortfolioColumns({
    showCostBasis
}: {
    showCostBasis: boolean;
}): ColumnDef<PublicPortfolioRow>[] {
    const cols: ColumnDef<PublicPortfolioRow>[] = [
        {
            accessorKey: 'name',
            header: ({ column }) => (
                <Button
                    variant='ghost'
                    onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
                    className='justify-start pl-0 font-semibold hover:bg-transparent'
                >
                    Card
                    <ArrowUpDown className='ml-2 h-4 w-4' />
                </Button>
            ),
            cell: ({ row }) => (
                <Link
                    href={`/cards/${encodeURIComponent(row.original.cardId)}`}
                    className='flex items-center gap-3 py-1 hover:underline'
                >
                    <div className='relative aspect-[2.5/3.5] h-12 w-auto shrink-0 overflow-hidden rounded border bg-muted shadow-sm'>
                        <ResilientImage
                            loader={r2ImageLoader}
                            src={row.original.imageKey}
                            alt={row.original.name}
                            fill
                            sizes='48px'
                            className='object-cover'
                        />
                    </div>
                    <div className='flex flex-col'>
                        <span className='max-w-[140px] truncate text-sm font-semibold md:max-w-none'>
                            {row.original.name}
                        </span>
                        <span className='max-w-[140px] truncate text-xs text-muted-foreground md:max-w-none'>
                            {row.original.setName}
                        </span>
                    </div>
                </Link>
            )
        },
        {
            accessorKey: 'variant',
            header: ({ column }) => (
                <Button
                    variant='ghost'
                    onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
                    className='hover:bg-transparent'
                >
                    Variant
                    <ArrowUpDown className='ml-2 h-4 w-4' />
                </Button>
            ),
            cell: ({ row }) => (
                <span className='rounded-md border bg-muted px-2 py-1 text-xs font-medium'>
                    {row.original.variant}
                </span>
            )
        },
        {
            accessorKey: 'conditionLabel',
            header: ({ column }) => (
                <Button
                    variant='ghost'
                    onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
                    className='font-semibold hover:bg-transparent'
                >
                    Condition
                    <ArrowUpDown className='ml-2 h-4 w-4' />
                </Button>
            ),
            cell: ({ row }) => {
                const { condition, gradingCompany, grade } = row.original;
                if (condition !== CardCondition.graded || !gradingCompany || !grade) {
                    return (
                        <span className='inline-flex items-center rounded-md border border-border bg-muted/60 px-2 py-1 text-xs font-medium text-muted-foreground'>
                            {RAW_CONDITION_LABEL}
                        </span>
                    );
                }
                return (
                    <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-bold tracking-tight ${getGradePillClassName(gradingCompany, grade)}`}
                    >
                        {formatGradeBadge(gradingCompany, grade)}
                    </span>
                );
            }
        },
        {
            id: 'availability',
            accessorFn: (row) => (row.tradeStatus === TradeStatus.NONE ? undefined : row.tradeStatus),
            sortUndefined: 'last',
            header: ({ column }) => (
                <Button
                    variant='ghost'
                    onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
                    className='font-semibold hover:bg-transparent'
                >
                    Availability
                    <ArrowUpDown className='ml-2 h-4 w-4' />
                </Button>
            ),
            cell: ({ row }) => {
                const { tradeStatus, askingPrice } = row.original;
                if (tradeStatus === TradeStatus.NONE) {
                    return <span className='text-xs text-muted-foreground'>—</span>;
                }
                return (
                    <div className='flex flex-col items-start gap-0.5'>
                        <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${getTradeStatusPillClasses(tradeStatus)}`}
                        >
                            {TRADE_STATUS_BADGE_LABELS[tradeStatus]}
                        </span>
                        {askingPrice !== null && (
                            <span className='text-[11px] tabular-nums text-muted-foreground'>
                                Ask <FormattedPrice amount={askingPrice} />
                            </span>
                        )}
                    </div>
                );
            }
        },
        {
            accessorKey: 'acquiredAtMs',
            header: ({ column }) => (
                <Button
                    variant='ghost'
                    onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
                    className='font-semibold hover:bg-transparent'
                >
                    Acquired
                    <ArrowUpDown className='ml-2 h-4 w-4' />
                </Button>
            ),
            cell: ({ row }) => (
                <span className='text-xs text-muted-foreground'>{row.original.acquiredAt}</span>
            )
        }
    ];

    if (showCostBasis) {
        cols.push({
            id: 'purchasePrice',
            accessorFn: (row) => row.purchasePrice ?? undefined,
            sortUndefined: 'last',
            header: ({ column }) => (
                <div className='w-full text-right'>
                    <Button
                        variant='ghost'
                        onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
                        className='w-full justify-end pr-0 font-semibold hover:bg-transparent'
                    >
                        Cost
                        <ArrowUpDown className='ml-2 h-4 w-4' />
                    </Button>
                </div>
            ),
            cell: ({ row }) =>
                row.original.purchasePrice !== undefined ? (
                    <div className='text-right text-sm font-medium tabular-nums'>
                        <FormattedPrice amount={row.original.purchasePrice} />
                    </div>
                ) : (
                    <div className='text-right text-muted-foreground'>—</div>
                )
        });
    }

    cols.push({
        id: 'marketValue',
        accessorFn: (row) => row.marketValue ?? undefined,
        sortUndefined: 'last',
        header: ({ column }) => (
            <div className='w-full text-right'>
                <Button
                    variant='ghost'
                    onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
                    className='w-full justify-end pr-0 font-semibold hover:bg-transparent'
                >
                    Value
                    <ArrowUpDown className='ml-2 h-4 w-4' />
                </Button>
            </div>
        ),
        cell: ({ row }) => {
            const amount = row.original.marketValue;
            if (amount === null) {
                return (
                    <div className='text-right'>
                        <span className='inline-flex items-center rounded bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground'>
                            Unpriced
                        </span>
                    </div>
                );
            }
            return (
                <div className='flex flex-col items-end text-right'>
                    <span className='text-sm font-bold tabular-nums'>
                        <FormattedPrice amount={amount} />
                    </span>
                    {row.original.condition === CardCondition.graded && (
                        <span className='text-[10px] text-muted-foreground'>Est.</span>
                    )}
                </div>
            );
        }
    });

    if (showCostBasis) {
        cols.push({
            id: 'gain',
            accessorFn: (row) => row.gain ?? undefined,
            sortUndefined: 'last',
            header: ({ column }) => (
                <div className='w-full text-right'>
                    <Button
                        variant='ghost'
                        onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
                        className='w-full justify-end pr-0 font-semibold hover:bg-transparent'
                    >
                        Gain/Loss
                        <ArrowUpDown className='ml-2 h-4 w-4' />
                    </Button>
                </div>
            ),
            cell: ({ row }) => {
                const { gain, gainPercent } = row.original;
                if (gain === null || gain === undefined || gainPercent === null || gainPercent === undefined) {
                    return <div className='text-right text-sm text-muted-foreground'>—</div>;
                }
                const isProfit = gain >= 0;
                return (
                    <div
                        className={`flex flex-col items-end text-right tabular-nums ${
                            isProfit ? 'text-trend-up' : 'text-trend-down'
                        }`}
                    >
                        <span className='text-sm font-bold'>
                            {isProfit ? '+' : ''}
                            <FormattedPrice amount={gain} />
                        </span>
                        <span className='text-xs font-medium'>
                            {isProfit ? '▲' : '▼'} {gainPercent.toFixed(1)}%
                        </span>
                    </div>
                );
            }
        });
    }

    cols.push({
        id: 'shop',
        header: () => <div className='text-right font-semibold'>Comps</div>,
        cell: ({ row }) => {
            const { condition, gradingCompany, grade, name, cardNumber, setName, rawVariant } =
                row.original;
            if (condition === CardCondition.graded && gradingCompany && grade) {
                return (
                    <div className='text-right'>
                        <a
                            href={getEbaySoldUrl({
                                cardName: name,
                                cardNumber,
                                setName,
                                variant: rawVariant,
                                gradingCompany,
                                grade
                            })}
                            target='_blank'
                            rel='noopener noreferrer'
                            className='inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-xs font-semibold text-sky-600 hover:bg-sky-500/20 dark:text-sky-400'
                        >
                            <ExternalLink className='h-3 w-3' />
                            eBay Sold
                        </a>
                    </div>
                );
            }
            return (
                <div className='text-right'>
                    <a
                        href={getTcgPlayerUrl(null, name, setName)}
                        target='_blank'
                        rel='noopener noreferrer sponsored nofollow'
                        title='Affiliate link — CardLedger may earn a commission from qualifying purchases'
                        className='inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-600 hover:bg-emerald-500/20 dark:text-emerald-400'
                    >
                        <ExternalLink className='h-3 w-3' />
                        TCGplayer
                    </a>
                </div>
            );
        }
    });

    return cols;
}

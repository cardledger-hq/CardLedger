'use client';

import { ColumnDef } from '@tanstack/react-table';
import { ArrowUpDown, ExternalLink, Pencil } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/src/components/ui/tooltip';
import Image from 'next/image';
import { getTcgPlayerUrl } from '@/src/utils/tcgplayer';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { CardCondition, CardVariant, GradingCompany, TradeStatus } from '@/prisma/generated/enums';
import {
    RAW_CONDITION_LABEL,
    formatGradeBadge,
    getCertLookupUrl,
    getEbaySoldUrl,
    getGradePillClassName
} from '@/src/shared-types/grading';
import { getTradeStatusPillClasses, TRADE_STATUS_BADGE_LABELS } from '@/src/shared-types/wishlist';

function FormattedPrice({ amount }: { amount: number }) {
    const formatPrice = useFormatPrice();
    return <>{formatPrice(amount)}</>;
}

export type PortfolioRow = {
    id: string;
    cardId: string;
    name: string;
    cardNumber?: string;
    setName: string;
    image: string | null;
    variant: string;
    rawVariant: CardVariant;
    condition: CardCondition;
    gradingCompany: GradingCompany | null;
    grade: string | null;
    certNumber: string | null;
    conditionLabel: string;
    tradeStatus: TradeStatus;
    askingPrice: number | null;
    purchasedAt: string;
    purchasedAtMs: number;
    purchasePrice: number;
    currentPrice: number | null;
    gain: number | null;
    gainPercent: number | null;
};

export function createPortfolioColumns(
    onEdit?: (row: PortfolioRow) => void
): ColumnDef<PortfolioRow>[] {
    const cols: ColumnDef<PortfolioRow>[] = [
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
            cell: ({ row }) => {
                const img = row.original.image;
                return (
                    <div className='flex items-center gap-3 py-1'>
                        <div className='relative aspect-[2.5/3.5] h-12 w-auto shrink-0 overflow-hidden rounded border bg-muted shadow-sm'>
                            {img && (
                                <Image
                                    src={img}
                                    alt={row.original.name}
                                    fill
                                    className='object-cover'
                                    sizes='48px'
                                />
                            )}
                        </div>
                        <div className='flex flex-col'>
                            <span className='max-w-[120px] truncate text-base font-semibold md:max-w-none'>
                                {row.original.name}
                            </span>
                            <span className='max-w-[120px] truncate text-sm text-muted-foreground md:max-w-none'>
                                {row.original.setName}
                            </span>
                        </div>
                    </div>
                );
            }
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
                <div className='flex items-center'>
                    <span className='rounded-md border bg-muted px-2 py-1 text-sm font-medium'>
                        {row.original.variant}
                    </span>
                </div>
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
                const { condition, gradingCompany, grade, certNumber } = row.original;
                const isGraded =
                    condition === CardCondition.graded && gradingCompany !== null && grade !== null;

                if (!isGraded) {
                    return (
                        <span className='inline-flex items-center rounded-md border border-border bg-muted/60 px-2 py-1 text-xs font-medium text-muted-foreground'>
                            {RAW_CONDITION_LABEL}
                        </span>
                    );
                }

                const badgeText = formatGradeBadge(gradingCompany, grade);
                const pillClass = getGradePillClassName(gradingCompany, grade);
                const certUrl = getCertLookupUrl(gradingCompany, certNumber);

                return (
                    <div className='flex flex-col items-start gap-1'>
                        <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-bold tracking-tight ${pillClass}`}
                        >
                            {badgeText}
                        </span>
                        {certNumber && certUrl && (
                            <a
                                href={certUrl}
                                target='_blank'
                                rel='noopener noreferrer'
                                className='inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground transition-colors hover:text-primary hover:underline'
                                title={`Verify cert #${certNumber} on ${gradingCompany}`}
                            >
                                #{certNumber}
                                <ExternalLink className='h-2.5 w-2.5' />
                            </a>
                        )}
                    </div>
                );
            }
        },
        {
            id: 'availability',
            accessorFn: (row) =>
                row.tradeStatus === TradeStatus.NONE ? undefined : row.tradeStatus,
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
            accessorKey: 'purchasedAtMs',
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
                <span className='text-base text-muted-foreground'>{row.original.purchasedAt}</span>
            )
        },
        {
            accessorKey: 'purchasePrice',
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
            cell: ({ row }) => {
                const amount = row.original.purchasePrice;
                return (
                    <div className='text-right text-base font-medium'>
                        <FormattedPrice amount={amount} />
                    </div>
                );
            }
        },
        {
            id: 'currentPrice',
            accessorFn: (row) => row.currentPrice ?? undefined,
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
                const amount = row.original.currentPrice;
                const isGraded = row.original.condition === CardCondition.graded;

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
                        <span className='text-base font-bold'>
                            <FormattedPrice amount={amount} />
                        </span>
                        {isGraded && (
                            <span className='text-[11px] font-medium text-muted-foreground'>
                                Est.
                            </span>
                        )}
                    </div>
                );
            }
        },
        {
            id: 'shop',
            header: () => <div className='text-right font-semibold'>Comps / Shop</div>,
            cell: ({ row }) => {
                const { condition, gradingCompany, grade, name, cardNumber, setName, rawVariant } =
                    row.original;
                const isGraded =
                    condition === CardCondition.graded && gradingCompany !== null && grade !== null;

                if (isGraded) {
                    const ebayUrl = getEbaySoldUrl({
                        cardName: name,
                        cardNumber,
                        setName,
                        variant: rawVariant,
                        gradingCompany,
                        grade
                    });
                    return (
                        <div className='text-right'>
                            <a
                                href={ebayUrl}
                                target='_blank'
                                rel='noopener noreferrer'
                                className='inline-flex items-center gap-1.5 rounded-md border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-600 transition hover:bg-sky-500/20 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300'
                            >
                                <ExternalLink className='h-3 w-3' />
                                eBay Sold
                            </a>
                        </div>
                    );
                }

                const url = getTcgPlayerUrl(null, name, setName);
                return (
                    <div className='text-right'>
                        <a
                            href={url}
                            target='_blank'
                            rel='noopener noreferrer sponsored nofollow'
                            title='Affiliate link — CardLedger may earn a commission from qualifying purchases'
                            className='inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-600 transition hover:bg-emerald-500/20 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300'
                        >
                            <ExternalLink className='h-3 w-3' />
                            TCGplayer
                        </a>
                    </div>
                );
            }
        },
        {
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

                if (gain === null || gainPercent === null) {
                    return <div className='text-right text-base text-muted-foreground'>—</div>;
                }

                const isProfit = gain >= 0;

                return (
                    <div
                        className={`flex flex-col items-end text-right ${isProfit ? 'text-trend-up' : 'text-trend-down'}`}
                    >
                        <span className='text-base font-bold'>
                            {isProfit ? '+' : ''}
                            <FormattedPrice amount={gain} />
                        </span>
                        <span className='text-sm font-medium'>
                            {isProfit ? '▲' : '▼'} {gainPercent.toFixed(1)}%
                        </span>
                    </div>
                );
            }
        }
    ];

    if (onEdit) {
        cols.push({
            id: 'actions',
            header: () => <span className='sr-only'>Edit</span>,
            cell: ({ row }) => (
                <div className='flex justify-end'>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button
                                type='button'
                                variant='ghost'
                                size='icon'
                                className='h-8 w-8 text-muted-foreground hover:text-foreground'
                                onClick={() => onEdit(row.original)}
                                aria-label={`Edit ${row.original.name}`}
                            >
                                <Pencil className='h-4 w-4' />
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent className='px-2 py-1'>
                            <p className='text-xs'>Edit copy</p>
                        </TooltipContent>
                    </Tooltip>
                </div>
            )
        });
    }

    return cols;
}

export const columns: ColumnDef<PortfolioRow>[] = createPortfolioColumns();

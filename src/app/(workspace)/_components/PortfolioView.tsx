'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { PortfolioChart } from '@/src/components/portfolio/PortfolioChart';
import { CollectionManagerModal } from '@/src/components/portfolio/CollectionManagerModal';
import { PortfolioChartPoint } from '@/src/services/portfolioService';
import { CardCondition, CardVariant, GradingCompany, TradeStatus } from '@/prisma/generated/enums';
import { DataTable } from './DataTable';
import { createPortfolioColumns, PortfolioRow } from './Columns';
import { Wallet, TrendingUp, TrendingDown, CircleDollarSign, Info } from 'lucide-react';
import { CardPrices } from '@/src/shared-types/price-api';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { formatGradeBadge, resolveEntryMarketValue } from '@/src/shared-types/grading';

interface PortfolioEntry {
    id: string;
    cardId: string;
    purchasePrice: number;
    createdAt: Date | string;
    variant: CardVariant | null; // 'Normal' | 'Holo' | 'Reverse' | 'FirstEdition'
    condition?: CardCondition;
    gradingCompany?: GradingCompany | null;
    grade?: string | null;
    certNumber?: string | null;
    customMarketValue?: number | null;
    tradeStatus?: TradeStatus;
    askingPrice?: number | null;
    card: {
        name: string;
        number?: string;
        imageKey: string;
        set: {
            name: string;
        };
        variants: CardPrices | null;
    };
}

interface PortfolioViewProps {
    history: PortfolioChartPoint[];
    entries: PortfolioEntry[];
}

interface SummaryCardProps {
    label: string;
    value: number;
    isCurrency?: boolean;
    isProfit?: boolean;
    showSign?: boolean;
    suffix?: string;
    icon?: React.ElementType;
}

function formatVariant(variant: string) {
    // Cleaner display for variants
    if (variant === 'FirstEdition') return '1st Ed';
    if (variant === 'Reverse') return 'Reverse';
    return variant;
}

function SummaryMetric({
    label,
    value,
    isCurrency,
    isProfit,
    showSign,
    suffix = '',
    icon: Icon
}: SummaryCardProps) {
    const formatPrice = useFormatPrice();
    const formatted = isCurrency ? formatPrice(Math.abs(value)) : Math.abs(value).toFixed(2);

    let colorClass = 'text-foreground';
    let iconClass = 'text-muted-foreground';
    let sign = '';

    if (isProfit !== undefined) {
        colorClass = isProfit ? 'text-trend-up' : 'text-trend-down';
        iconClass = isProfit ? 'text-trend-up' : 'text-trend-down';

        if (showSign) {
            sign = isProfit ? '▲ ' : '▼ ';
        }
    }

    return (
        <div
            className='flex flex-col justify-center gap-1 p-4 sm:p-5'
            tabIndex={0}
            role='region'
            aria-label={`${label}: ${sign}${formatted}${suffix}`}
        >
            <div className={`flex items-center gap-1.5 text-xs font-medium ${iconClass}`}>
                {Icon && <Icon className='h-3.5 w-3.5' />}
                <span className='text-muted-foreground'>{label}</span>
            </div>

            <div
                className={`flex items-baseline text-2xl font-bold tabular-nums ${colorClass}`}
                aria-hidden='true'
            >
                {sign && <span className='mr-1 text-base'>{sign.trim()}</span>}
                <span>
                    {formatted}
                    {suffix}
                </span>
            </div>
        </div>
    );
}

export function PortfolioView({ history, entries }: PortfolioViewProps) {
    const [editingEntry, setEditingEntry] = useState<{
        entryId: string;
        cardId: string;
        cardName: string;
    } | null>(null);

    const columns = useMemo(
        () =>
            createPortfolioColumns((row) =>
                setEditingEntry({
                    entryId: row.id,
                    cardId: row.cardId,
                    cardName: row.name
                })
            ),
        []
    );

    const tableData: PortfolioRow[] = useMemo(
        () =>
            entries.map((entry) => {
                const variantType = entry.variant || CardVariant.Normal;
                const condition = entry.condition ?? CardCondition.nearMint;
                const gradingCompany = entry.gradingCompany ?? null;
                const grade = entry.grade ?? null;
                const certNumber = entry.certNumber ?? null;

                const currentPrice = resolveEntryMarketValue(
                    {
                        condition,
                        variant: variantType,
                        customMarketValue: entry.customMarketValue ?? null
                    },
                    entry.card.variants
                );

                const cost = entry.purchasePrice;
                const gain = currentPrice !== null ? currentPrice - cost : null;
                const percent = gain !== null ? (cost > 0 ? (gain / cost) * 100 : 0) : null;
                const createdDate = new Date(entry.createdAt);

                const conditionLabel =
                    condition === CardCondition.graded && gradingCompany && grade
                        ? formatGradeBadge(gradingCompany, grade)
                        : 'Raw (NM)';

                return {
                    id: entry.id,
                    cardId: entry.cardId,
                    name: entry.card.name,
                    cardNumber: entry.card.number,
                    setName: entry.card.set.name,
                    image: entry.card.imageKey,
                    variant: formatVariant(variantType),
                    rawVariant: variantType,
                    condition,
                    gradingCompany,
                    grade,
                    certNumber,
                    conditionLabel,
                    tradeStatus: entry.tradeStatus ?? TradeStatus.NONE,
                    askingPrice: entry.askingPrice ?? null,
                    purchasedAt: createdDate.toLocaleDateString(),
                    purchasedAtMs: createdDate.getTime(),
                    purchasePrice: cost,
                    currentPrice,
                    gain,
                    gainPercent: percent
                };
            }),
        [entries]
    );

    // Exclude unpriced graded slabs from Total Value, Profit, and All-Time Return
    const pricedRows = useMemo(
        () => tableData.filter((row) => row.currentPrice !== null),
        [tableData]
    );
    const unpricedCount = tableData.length - pricedRows.length;

    const totalValue = pricedRows.reduce((sum, row) => sum + (row.currentPrice ?? 0), 0);
    const totalCost = pricedRows.reduce((sum, row) => sum + row.purchasePrice, 0);
    const totalProfit = totalValue - totalCost;
    const profitPercent = totalCost > 0 ? (totalProfit / totalCost) * 100 : 0;

    const TrendIcon = profitPercent >= 0 ? TrendingUp : TrendingDown;

    return (
        <div className='space-y-6'>
            {/* Unified 3-column summary strip (matches Wishlist summary scale) */}
            <div className='space-y-2'>
                <section
                    aria-label='Portfolio summary'
                    className='grid grid-cols-1 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-sm sm:grid-cols-3 sm:divide-x sm:divide-y-0'
                >
                    <SummaryMetric
                        label='Total Value'
                        value={totalValue}
                        isCurrency
                        icon={Wallet}
                    />
                    <SummaryMetric
                        label='Total Profit'
                        value={totalProfit}
                        isCurrency
                        isProfit={totalProfit >= 0}
                        showSign
                        icon={CircleDollarSign}
                    />
                    <SummaryMetric
                        label='All-Time Return'
                        value={profitPercent}
                        suffix='%'
                        isProfit={profitPercent >= 0}
                        showSign
                        icon={TrendIcon}
                    />
                </section>
                {unpricedCount > 0 && (
                    <p className='flex items-center gap-1.5 text-xs text-muted-foreground'>
                        <Info className='h-3.5 w-3.5 shrink-0' />
                        <span>
                            {unpricedCount} unpriced {unpricedCount === 1 ? 'slab' : 'slabs'}{' '}
                            excluded from totals &amp; chart — click the edit icon on a slab to set
                            an Est. Value.
                        </span>
                    </p>
                )}
            </div>

            {/* The Chart */}
            <div className='rounded-xl border border-border bg-card p-4 shadow-sm'>
                <div className='mb-6 flex flex-wrap items-center justify-between gap-2'>
                    <h3 className='text-lg font-semibold'>Performance History</h3>
                    {unpricedCount > 0 && (
                        <span className='text-xs text-muted-foreground'>
                            Excludes {unpricedCount} unpriced{' '}
                            {unpricedCount === 1 ? 'slab' : 'slabs'}
                        </span>
                    )}
                </div>
                {history.length > 0 ? (
                    <PortfolioChart initialData={history} />
                ) : (
                    <div className='flex h-64 items-center justify-center text-muted-foreground'>
                        Not enough data history to display chart.
                    </div>
                )}
            </div>

            {/* The Holdings Table */}
            <div className='space-y-4'>
                <div className='flex flex-wrap items-baseline justify-between gap-2'>
                    <h3 className='text-lg font-semibold'>Holdings</h3>
                    <p className='text-xs text-muted-foreground'>
                        TCGplayer links are{' '}
                        <Link
                            href='/terms#affiliate-disclosure'
                            className='underline underline-offset-2 hover:text-foreground'
                        >
                            affiliate links
                        </Link>
                        .
                    </p>
                </div>
                <DataTable columns={columns} data={tableData} />
            </div>

            {editingEntry && (
                <CollectionManagerModal
                    isOpen={true}
                    onClose={() => setEditingEntry(null)}
                    cardId={editingEntry.cardId}
                    cardName={editingEntry.cardName}
                    entryId={editingEntry.entryId}
                />
            )}
        </div>
    );
}

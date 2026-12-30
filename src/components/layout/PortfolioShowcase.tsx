'use client';
import { TrendingUp, Wallet, Target } from 'lucide-react';
import { PortfolioChart } from '../portfolio/PortfolioChart';
import { PortfolioChartPoint } from '@/src/services/portfolioService';

// --- DETERMINISTIC RANDOM HELPER ---
function seededRandom(seed: number) {
    const x = Math.sin(seed) * 10000;
    return x - Math.floor(x);
}

// --- DATA GENERATOR ---
function generateMockHistory(): PortfolioChartPoint[] {
    const data: PortfolioChartPoint[] = [];
    const today = new Date();

    // Starting values
    let currentPrice = 1850;
    let currentCost = 1500;

    for (let i = 365; i >= 0; i--) {
        const date = new Date(today);
        date.setDate(date.getDate() - i);
        const dateStr = date.toISOString().split('T')[0];

        // Volatility + Growth Trend
        const volatility = (seededRandom(i) - 0.45) * 0.03;
        currentPrice = currentPrice * (1 + volatility);

        // Simulate Purchases (Steps)
        if (i % 45 === 0 && i !== 365) {
            const purchaseAmount = 150 + seededRandom(i + 100) * 200;
            currentCost += purchaseAmount;
            currentPrice += purchaseAmount;
        }

        data.push({
            date: dateStr,
            price: Number(currentPrice.toFixed(2)),
            costBasis: Number(currentCost.toFixed(2))
        });
    }
    return data;
}

const MOCK_PORTFOLIO_DATA = generateMockHistory();

export default function PortfolioShowcase() {
    const currentStats = MOCK_PORTFOLIO_DATA[MOCK_PORTFOLIO_DATA.length - 1];
    const currentValue = currentStats.price;
    const currentCost = currentStats.costBasis;
    const totalGain = currentValue - currentCost;
    const gainPercent = ((totalGain / currentCost) * 100).toFixed(1);

    return (
        <div className='flex h-[380px] w-full flex-col overflow-hidden bg-card'>
            {/* Header Stats */}
            <div className='grid grid-cols-3 divide-x divide-border border-b border-border bg-muted/20'>
                <div className='px-3.5 py-2.5'>
                    <div className='flex items-center gap-1 text-[11px] text-muted-foreground'>
                        <Wallet className='h-3 w-3' aria-hidden='true' />
                        <span>Value</span>
                    </div>
                    <div className='mt-0.5 font-mono text-base font-bold text-foreground sm:text-lg'>
                        ${currentValue.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                    </div>
                </div>

                <div className='px-3.5 py-2.5'>
                    <div className='flex items-center gap-1 text-[11px] text-muted-foreground'>
                        <Target className='h-3 w-3' aria-hidden='true' />
                        <span>Cost basis</span>
                    </div>
                    <div className='mt-0.5 font-mono text-base font-bold text-foreground sm:text-lg'>
                        ${currentCost.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                    </div>
                </div>

                <div className='px-3.5 py-2.5'>
                    <div className='flex items-center gap-1 text-[11px] text-muted-foreground'>
                        <TrendingUp className='h-3 w-3' aria-hidden='true' />
                        <span>Gain</span>
                    </div>
                    <div className='text-trend-up mt-0.5 font-mono text-base font-bold sm:text-lg'>
                        +{gainPercent}%
                    </div>
                </div>
            </div>

            {/* Chart Container */}
            <div className='flex min-h-0 flex-1 flex-col p-4'>
                <PortfolioChart initialData={MOCK_PORTFOLIO_DATA} />
            </div>
        </div>
    );
}

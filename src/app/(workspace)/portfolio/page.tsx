import { Metadata } from 'next';
import { PortfolioPageClient } from './_components/PortfolioPageClient';

export const metadata: Metadata = {
    title: 'Portfolio',
    description: 'Track your Pokémon card portfolio value, profit, and historical performance.'
};

export default function DashboardPortfolioPage() {
    return <PortfolioPageClient />;
}

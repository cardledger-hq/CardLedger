import { Metadata } from 'next';
import { DashboardClient } from '../_components/DashboardClient';

export const metadata: Metadata = {
    title: 'Collection',
    description: 'Browse, filter, and manage your Pokémon card collection.'
};

export default function DashboardPage() {
    return <DashboardClient />;
}

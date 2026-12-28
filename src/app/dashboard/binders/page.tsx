import { Metadata } from 'next';
import { BindersHubView } from './_components/BindersHubView';

export const metadata: Metadata = {
    title: 'Binders',
    description: 'Create and organize custom Pokémon card binders with fixed-pocket spreads.'
};

export default function DashboardBindersPage() {
    return <BindersHubView />;
}

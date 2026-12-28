'use client';

import { trpc } from '@/src/utils/trpc';
import { PortfolioView } from '../../_components/PortfolioView';
import { PortfolioSkeleton } from '../../_components/DashboardSkeleton';
import { useDashboardCollectionData } from '../../_components/useDashboardCollectionData';

export function PortfolioPageClient() {
    const { session, isAuthPending, serializedEntries, isLoading, hasData } =
        useDashboardCollectionData();

    const { data: portfolioHistory } = trpc.collection.getPortfolioHistory.useQuery(undefined, {
        enabled: !!session?.user
    });

    if (isLoading && !hasData) {
        return <PortfolioSkeleton />;
    }

    if (!isAuthPending && !session) return null;

    return <PortfolioView history={portfolioHistory || []} entries={serializedEntries} />;
}

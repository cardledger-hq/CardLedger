'use client';

import { trpc } from '@/src/utils/trpc';
import { PortfolioView } from '../../_components/PortfolioView';
import { PortfolioSkeleton } from '../../_components/DashboardSkeleton';
import { useDashboardCollectionData } from '../../_components/useDashboardCollectionData';

export function PortfolioPageClient() {
    const { session, isAuthPending, serializedEntries, isLoading, hasData } =
        useDashboardCollectionData();

    const { data: portfolioHistory } = trpc.collection.getPortfolioHistory.useQuery(
        {
            // Bucket chart days on this viewer's local calendar (audit G12).
            timeZone:
                typeof window !== 'undefined'
                    ? Intl.DateTimeFormat().resolvedOptions().timeZone
                    : undefined
        },
        {
        enabled: !!session?.user
    });

    if (isLoading && !hasData) {
        return <PortfolioSkeleton />;
    }

    if (!isAuthPending && !session) return null;

    return <PortfolioView history={portfolioHistory || []} entries={serializedEntries} />;
}

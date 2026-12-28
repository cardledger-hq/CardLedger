'use client';

import Link from 'next/link';
import { Button } from '@/src/components/ui/button';
import { CollectionPageView } from './CollectionPageView';
import { DashboardSkeleton } from './DashboardSkeleton';
import { useDashboardCollectionData } from './useDashboardCollectionData';

export function DashboardClient() {
    const { session, isAuthPending, gridCards, isLoading, hasData } =
        useDashboardCollectionData();

    if (isLoading && !hasData) {
        return <DashboardSkeleton />;
    }

    if (!isAuthPending && !session) return null;

    if (gridCards.length === 0) {
        return (
            <div className='flex h-64 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card/40 px-4 text-center'>
                <div className='space-y-1'>
                    <p className='font-medium text-foreground'>Your collection is empty</p>
                    <p className='text-sm text-muted-foreground'>
                        Add cards while browsing sets or search for a specific card to get started.
                    </p>
                </div>
                <Button asChild size='sm'>
                    <Link href='/cards'>Browse cards</Link>
                </Button>
            </div>
        );
    }

    return <CollectionPageView cards={gridCards} />;
}

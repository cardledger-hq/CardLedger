import { Skeleton } from '@/src/components/ui/skeleton';
import { CardFilterControlsSkeleton } from '@/src/components/search/CardFilterControlsSkeleton';
import { CardGridSkeleton } from '@/src/components/cards/CardGridSkeleton';

/**
 * Neutral shell fallback for `src/app/(workspace)/layout.tsx` while the server
 * session check streams in. Keeps route transitions neutral so Collection's
 * card-grid skeleton never flashes over Portfolio or Wishlist. No stacked
 * sub-nav — workspace tabs live on the main headerbar (issue #163).
 */
export function DashboardShellFallback() {
    return (
        <div className='mx-auto flex min-h-screen w-full flex-col px-4 pb-8 pt-4 text-foreground md:px-6 lg:px-8'>
            <Skeleton className='h-4 w-32 rounded' />
        </div>
    );
}

/**
 * Inner Collection Gallery skeleton matching the flattened full-bleed layout
 * (no nested rounded-xl shell).
 */
export function DashboardSkeleton() {
    return (
        <div className='flex animate-pulse flex-col gap-2 pb-12'>
            <CardFilterControlsSkeleton />
            <Skeleton className='mx-4 h-4 w-40 rounded' />
            <div className='flex-grow'>
                <CardGridSkeleton />
            </div>
        </div>
    );
}

/**
 * Inner Portfolio skeleton matching the unified 3-column summary strip + chart.
 */
export function PortfolioSkeleton() {
    return (
        <div className='animate-pulse space-y-6'>
            <div className='grid grid-cols-1 divide-y divide-border rounded-xl border border-border bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0'>
                <div className='p-4 sm:p-5'>
                    <Skeleton className='mb-2 h-3.5 w-24' />
                    <Skeleton className='h-7 w-32' />
                </div>
                <div className='p-4 sm:p-5'>
                    <Skeleton className='mb-2 h-3.5 w-24' />
                    <Skeleton className='h-7 w-28' />
                </div>
                <div className='p-4 sm:p-5'>
                    <Skeleton className='mb-2 h-3.5 w-28' />
                    <Skeleton className='h-7 w-24' />
                </div>
            </div>
            <Skeleton className='h-72 w-full rounded-xl' />
        </div>
    );
}

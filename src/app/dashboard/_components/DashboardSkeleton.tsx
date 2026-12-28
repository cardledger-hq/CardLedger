import { Skeleton } from '@/src/components/ui/skeleton';
import { CardFilterControlsSkeleton } from '@/src/components/search/CardFilterControlsSkeleton';
import { CardGridSkeleton } from '@/src/components/cards/CardGridSkeleton';

/**
 * Neutral shell fallback for `src/app/dashboard/layout.tsx` while the server
 * session check streams in. Keeps route transitions neutral so Collection's
 * card-grid skeleton never flashes over Portfolio or Wishlist.
 */
export function DashboardShellFallback() {
    return (
        <div className='mx-auto mb-16 flex min-h-screen w-full flex-col p-4 text-foreground lg:p-8'>
            <div className='flex h-[42px] items-center gap-6 border-b border-border'>
                <Skeleton className='h-4 w-20 rounded' />
                <Skeleton className='h-4 w-16 rounded' />
                <Skeleton className='h-4 w-16 rounded' />
                <Skeleton className='h-4 w-16 rounded' />
            </div>
        </div>
    );
}

/**
 * Inner Collection Gallery skeleton rendered underneath `DashboardSubNav`
 * (no duplicate sub-nav bar or page padding).
 */
export function DashboardSkeleton() {
    return (
        <div className='mb-12 flex animate-pulse flex-col gap-6'>
            <div className='rounded-xl border border-border bg-background text-card-foreground shadow-sm'>
                <div className='border-b border-border p-6'>
                    <CardFilterControlsSkeleton />
                </div>

                <div className='min-h-[500px] bg-muted/10 p-6'>
                    <Skeleton className='mb-4 h-4 w-40' />
                    <CardGridSkeleton />
                </div>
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

import { Skeleton } from '@/src/components/ui/skeleton';
import { CardFilterControlsSkeleton } from '@/src/components/search/CardFilterControlsSkeleton';
import { CardGridSkeleton } from '@/src/components/cards/CardGridSkeleton';

export function DashboardSkeleton() {
    return (
        <div className='mx-auto flex min-h-screen w-full animate-pulse flex-col space-y-6 p-4 text-foreground lg:p-8'>
            {/* Sub-nav bar skeleton */}
            <div className='flex items-center gap-3 border-b border-border pb-2.5'>
                <Skeleton className='h-8 w-28 rounded-md' />
                <Skeleton className='h-8 w-24 rounded-md' />
                <Skeleton className='h-8 w-24 rounded-md' />
            </div>

            {/* Content skeleton */}
            <div className='flex-grow'>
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
        </div>
    );
}

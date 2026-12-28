import { Skeleton } from '@/src/components/ui/skeleton';

export function ProfileSectionSkeleton() {
    return (
        <div className='animate-pulse space-y-6'>
            <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
                {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className='aspect-[2.5/3.5] rounded-xl' />
                ))}
            </div>
            <div className='grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4'>
                {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className='h-64 rounded-xl' />
                ))}
            </div>
        </div>
    );
}

export function ProfileLayoutSkeleton() {
    return (
        <div className='mx-auto max-w-6xl animate-pulse space-y-6 px-4 pb-16 pt-6 lg:px-8'>
            <div className='overflow-hidden rounded-2xl border border-border bg-card shadow-sm'>
                <div className='flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-6'>
                    <Skeleton className='h-24 w-24 shrink-0 rounded-full' />
                    <div className='flex-1 space-y-2.5'>
                        <Skeleton className='h-7 w-48' />
                        <Skeleton className='h-4 w-32' />
                        <Skeleton className='h-4 w-80 max-w-full' />
                    </div>
                </div>
                <div className='border-t border-border/70 px-5 py-3'>
                    <Skeleton className='h-5 w-72 max-w-full' />
                </div>
            </div>
            <ProfileSectionSkeleton />
        </div>
    );
}

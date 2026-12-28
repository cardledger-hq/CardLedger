export function PokemonCardSkeleton() {
    return (
        <div className='flex w-full animate-pulse flex-col overflow-hidden rounded-xl border border-border/50 bg-card'>
            {/* Image placeholder - Matches aspect-[2.5/3.5] */}
            <div className='aspect-[2.5/3.5] w-full bg-muted' />

            {/* Info + Price + Action Strip placeholder */}
            <div className='flex flex-col gap-1 px-2 pt-2'>
                <div className='h-4 w-3/4 rounded bg-muted' />
                <div className='h-3 w-1/2 rounded bg-muted' />
            </div>

            <div className='flex items-center justify-between px-2 pb-1.5 pt-1'>
                <div className='h-4 w-1/3 rounded bg-muted' />
                <div className='h-5 w-6 rounded bg-muted' />
            </div>

            <div className='flex items-center justify-between border-t border-border/60 px-2 py-1.5'>
                <div className='h-5 w-16 rounded bg-muted' />
                <div className='h-5 w-5 rounded bg-muted' />
            </div>
        </div>
    );
}

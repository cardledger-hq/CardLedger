'use client';

import dynamic from 'next/dynamic';

const BinderSharingShowcase = dynamic(
    () => import('./BinderSharingShowcase').then((m) => m.BinderSharingShowcase),
    {
        ssr: false,
        loading: () => (
            <div
                aria-hidden='true'
                className='h-[566px] w-full rounded-xl border border-border bg-card shadow-sm sm:h-[602px] lg:h-[650px]'
            />
        )
    }
);

const WishlistTradeShowcase = dynamic(
    () => import('./WishlistTradeShowcase').then((m) => m.WishlistTradeShowcase),
    {
        ssr: false,
        loading: () => (
            <div
                aria-hidden='true'
                className='h-[382px] w-full rounded-xl border border-border bg-card shadow-sm'
            />
        )
    }
);

const PortfolioShowcase = dynamic(() => import('./PortfolioShowcase'), {
    ssr: false,
    loading: () => <div aria-hidden='true' className='h-[452px] w-full bg-card' />
});

const DatabaseShowcase = dynamic(() => import('./DatabaseShowcase'), {
    ssr: false,
    loading: () => <div aria-hidden='true' className='h-[380px] w-full bg-card' />
});

const SyncShowcase = dynamic(
    () => import('./SyncShowcase').then((m) => m.SyncShowcase),
    {
        ssr: false,
        loading: () => <div aria-hidden='true' className='h-[340px] w-full bg-muted/15' />
    }
);

export {
    BinderSharingShowcase,
    WishlistTradeShowcase,
    PortfolioShowcase,
    DatabaseShowcase,
    SyncShowcase
};

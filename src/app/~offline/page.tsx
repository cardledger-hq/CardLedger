'use client';

import { WifiOff } from 'lucide-react';
import { OfflineCardView } from './OfflineCardView';
import CardPageView from '../cards/CardPageView';
import { OfflineSetDetailView } from './OfflineSetDetailView';
import { OfflineSetsView } from './OfflineSetsView';
import { DashboardSubNav } from '../dashboard/_components/DashboardSubNav';
import { DashboardClient } from '../dashboard/_components/DashboardClient';
import { PortfolioPageClient } from '../dashboard/portfolio/_components/PortfolioPageClient';
import { BindersHubView } from '../dashboard/binders/_components/BindersHubView';
import { BinderEditorRouteClient } from '../dashboard/binders/[binderId]/_components/BinderEditorRouteClient';
import { WishlistPageView } from '../dashboard/wishlist/_components/WishlistPageView';

function getRouteInfo() {
    if (typeof window === 'undefined') {
        return { type: 'generic' as const, id: null };
    }

    const path = window.location.pathname;

    // /dashboard sub-routes
    if (path === '/dashboard/portfolio') return { type: 'dashboardPortfolio' as const, id: null };
    if (path.startsWith('/dashboard/binders/')) {
        const binderId = path.split('/')[3];
        if (binderId) return { type: 'dashboardBinderDetail' as const, id: binderId };
    }
    if (path === '/dashboard/binders') return { type: 'dashboardBinders' as const, id: null };
    if (path === '/dashboard/wishlist') return { type: 'dashboardWishlist' as const, id: null };
    if (path === '/dashboard') return { type: 'dashboard' as const, id: null };

    // /cards routing
    if (path.startsWith('/cards/') && path.length > 7) {
        const id = path.split('/')[2];
        if (id) return { type: 'card' as const, id };
    }
    if (path === '/cards') return { type: 'cardGrid' as const, id: null };

    // /sets routing
    if (path.startsWith('/sets/') && path.length > 6) {
        const id = path.split('/')[2];
        if (id) return { type: 'setDetail' as const, id };
    }
    if (path === '/sets') return { type: 'setGrid' as const, id: null };

    return { type: 'generic' as const, id: null };
}

function OfflineDashboardShell({ children }: { children: React.ReactNode }) {
    return (
        <div className='mx-auto mb-16 flex min-h-screen w-full flex-col p-4 text-foreground lg:p-8'>
            <DashboardSubNav />
            <div className='mt-6 flex-grow'>{children}</div>
        </div>
    );
}

export default function OfflineFallback() {
    const { type, id } = getRouteInfo();

    // Dashboard routes
    if (type === 'dashboard') {
        return (
            <OfflineDashboardShell>
                <DashboardClient />
            </OfflineDashboardShell>
        );
    }

    if (type === 'dashboardPortfolio') {
        return (
            <OfflineDashboardShell>
                <PortfolioPageClient />
            </OfflineDashboardShell>
        );
    }

    if (type === 'dashboardBinders') {
        return (
            <OfflineDashboardShell>
                <BindersHubView />
            </OfflineDashboardShell>
        );
    }

    if (type === 'dashboardBinderDetail' && id) {
        return (
            <OfflineDashboardShell>
                <BinderEditorRouteClient binderId={id} />
            </OfflineDashboardShell>
        );
    }

    if (type === 'dashboardWishlist') {
        return (
            <OfflineDashboardShell>
                <WishlistPageView />
            </OfflineDashboardShell>
        );
    }

    // Cards page
    if (type === 'card' && id) {
        return <OfflineCardView cardId={id} />;
    }

    if (type === 'cardGrid') {
        return (
            <div className='flex min-h-screen flex-col'>
                <CardPageView />
            </div>
        );
    }

    // Sets page
    if (type === 'setDetail' && id) {
        return <OfflineSetDetailView setId={id} />;
    }
    if (type === 'setGrid') {
        return <OfflineSetsView />;
    }

    return (
        <main className='flex min-h-[50vh] flex-col items-center justify-center p-4 text-center'>
            <WifiOff className='mb-4 h-12 w-12 text-muted-foreground' />
            <h1 className='text-4xl font-bold tracking-tight'>You are offline.</h1>
            <p className='mt-4 max-w-md text-muted-foreground'>
                CardLedger is running in local-first mode. You can still browse your collection and
                view downloaded cards.
            </p>
        </main>
    );
}

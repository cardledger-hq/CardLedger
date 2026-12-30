import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { auth } from '@/src/lib/auth';
import { DashboardShellFallback } from './_components/DashboardSkeleton';
import { UsernameOnboardingBanner } from '@/src/components/profile/UsernameOnboardingBanner';

async function AuthenticatedDashboardShell({ children }: { children: React.ReactNode }) {
    const session = await auth.api.getSession({
        headers: await headers()
    });

    if (!session) {
        redirect('/sign-in');
    }

    // Flattened workspace shell — Collection/Binders/Wishlist/Portfolio live on
    // the main headerbar (issue #163), so no stacked DashboardSubNav here.
    return (
        <div className='mx-auto flex min-h-screen w-full flex-col px-4 pb-8 pt-4 text-foreground md:px-6 lg:px-8'>
            <UsernameOnboardingBanner />
            <div className='flex-grow'>{children}</div>
        </div>
    );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
    return (
        <Suspense fallback={<DashboardShellFallback />}>
            <AuthenticatedDashboardShell>{children}</AuthenticatedDashboardShell>
        </Suspense>
    );
}

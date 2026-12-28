import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { auth } from '@/src/lib/auth';
import { DashboardSubNav } from './_components/DashboardSubNav';
import { DashboardShellFallback } from './_components/DashboardSkeleton';
import { UsernameOnboardingBanner } from '@/src/components/profile/UsernameOnboardingBanner';

async function AuthenticatedDashboardShell({ children }: { children: React.ReactNode }) {
    const session = await auth.api.getSession({
        headers: await headers()
    });

    if (!session) {
        redirect('/sign-in');
    }

    return (
        <div className='mx-auto mb-16 flex min-h-screen w-full flex-col p-4 text-foreground lg:p-8'>
            <UsernameOnboardingBanner />
            <DashboardSubNav />
            <div className='mt-6 flex-grow'>{children}</div>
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

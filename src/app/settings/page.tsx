import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import type { Metadata } from 'next';
import { auth } from '@/src/lib/auth';
import { Skeleton } from '@/src/components/ui/skeleton';
import { SettingsClient } from './_components/SettingsClient';

export const metadata: Metadata = {
    title: 'Settings',
    description:
        'Manage your CardLedger profile, @username, card-art avatar, showcase, and privacy settings.'
};

function SettingsFallback() {
    return (
        <div className='mx-auto max-w-4xl animate-pulse space-y-6 px-4 py-8 lg:px-8'>
            <div className='space-y-2'>
                <Skeleton className='h-8 w-40' />
                <Skeleton className='h-4 w-72' />
            </div>
            {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className='h-44 w-full rounded-xl' />
            ))}
        </div>
    );
}

async function AuthenticatedSettingsContent() {
    const session = await auth.api.getSession({
        headers: await headers()
    });

    if (!session) {
        redirect('/sign-in');
    }

    return <SettingsClient />;
}

export default function SettingsPage() {
    return (
        <Suspense fallback={<SettingsFallback />}>
            <AuthenticatedSettingsContent />
        </Suspense>
    );
}

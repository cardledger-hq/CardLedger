import { Suspense } from 'react';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { auth } from '@/src/lib/auth';
import { isAdminUser } from '@/src/lib/adminAuth';
import { prisma } from '@/src/lib/prisma';
import {
    getAdminAnalyticsOverview,
    getAdminUserActivityList
} from '@/src/services/adminAnalyticsService';
import { Skeleton } from '@/src/components/ui/skeleton';
import { AdminAnalyticsClient } from './_components/AdminAnalyticsClient';

export const metadata: Metadata = {
    title: 'Operator Analytics',
    description: 'Internal authenticated retention, DAU/WAU/MAU, and cohort analytics for CardLedger.',
    robots: {
        index: false,
        follow: false
    }
};

function AdminAnalyticsFallback() {
    return (
        <div className='mx-auto max-w-screen-2xl space-y-6 px-4 py-8 md:px-8'>
            <div className='flex flex-wrap items-center justify-between gap-4'>
                <div className='space-y-2'>
                    <Skeleton className='h-8 w-52' />
                    <Skeleton className='h-4 w-72' />
                </div>
                <Skeleton className='h-9 w-48' />
            </div>
            <Skeleton className='h-28 w-full rounded-xl' />
            <div className='grid grid-cols-1 gap-6 lg:grid-cols-12'>
                <Skeleton className='h-[380px] rounded-xl lg:col-span-8' />
                <Skeleton className='h-[380px] rounded-xl lg:col-span-4' />
            </div>
            <Skeleton className='h-72 w-full rounded-xl' />
            <Skeleton className='h-96 w-full rounded-xl' />
        </div>
    );
}

async function AdminAnalyticsGate() {
    const session = await auth.api.getSession({
        headers: await headers()
    });

    if (!session?.user || !isAdminUser(session.user)) {
        notFound();
    }

    const [initialOverview, initialUserList] = await Promise.all([
        getAdminAnalyticsOverview(prisma, 30),
        getAdminUserActivityList(prisma, { filter: 'all', limit: 50, offset: 0 })
    ]);

    return (
        <AdminAnalyticsClient
            initialOverview={initialOverview}
            initialUserList={initialUserList}
        />
    );
}

export default function AdminAnalyticsPage() {
    return (
        <Suspense fallback={<AdminAnalyticsFallback />}>
            <AdminAnalyticsGate />
        </Suspense>
    );
}

import { Suspense } from 'react';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { auth } from '@/src/lib/auth';
import { isAdminUser } from '@/src/lib/adminAuth';

export const metadata: Metadata = {
    title: 'Admin',
    robots: {
        index: false,
        follow: false
    }
};

async function AdminIndexGate(): Promise<React.ReactNode> {
    const session = await auth.api.getSession({
        headers: await headers()
    });

    if (!session?.user || !isAdminUser(session.user)) {
        notFound();
    }

    redirect('/admin/analytics');
}

export default function AdminIndexPage() {
    return (
        <Suspense fallback={null}>
            <AdminIndexGate />
        </Suspense>
    );
}

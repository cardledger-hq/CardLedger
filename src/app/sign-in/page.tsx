import { Suspense } from 'react';
import Link from 'next/link';
import { AuthCardContent } from './_components/AuthCardContent';
import { Skeleton } from '@/src/components/ui/skeleton';

function AuthCardFallback() {
    return (
        <div className='space-y-4'>
            <Skeleton className='h-10 w-full' />
            <Skeleton className='h-10 w-full' />
            <Skeleton className='h-32 w-full' />
        </div>
    );
}

export default function AuthPage() {
    return (
        <div className='flex min-h-[80vh] flex-col items-center justify-start p-4 pt-12'>
            <div className='w-full max-w-[400px] space-y-6'>
                {/* Global Auth Section (Visible for both modes) */}
                <div className='space-y-2 text-center'>
                    <h1 className='text-2xl font-bold tracking-tight'>Welcome to CardLedger</h1>
                    <p className='text-muted-foreground'>Sign in to manage your collection</p>
                </div>

                <div className='rounded-lg border bg-card p-6 text-card-foreground shadow-sm'>
                    <Suspense fallback={<AuthCardFallback />}>
                        <AuthCardContent />
                    </Suspense>
                </div>

                <p className='px-4 text-center text-xs leading-relaxed text-muted-foreground'>
                    By signing in or creating an account, you agree to our{' '}
                    <Link
                        href='/terms'
                        className='font-medium text-foreground underline underline-offset-4 hover:text-muted-foreground'
                    >
                        Terms of Service
                    </Link>{' '}
                    and{' '}
                    <Link
                        href='/privacy'
                        className='font-medium text-foreground underline underline-offset-4 hover:text-muted-foreground'
                    >
                        Privacy Policy
                    </Link>
                    .
                </p>
            </div>
        </div>
    );
}

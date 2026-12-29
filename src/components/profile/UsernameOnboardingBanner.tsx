'use client';

import { useState } from 'react';
import { Button } from '@/src/components/ui/button';
import { useProfileStore } from '@/src/lib/store/profileStore';
import { ClaimUsernameModal } from './ClaimUsernameModal';
import { AtSign, X } from 'lucide-react';
import { useRouter } from 'next/navigation';

const DISMISS_KEY = 'cardledger-dismiss-username-banner';

export function UsernameOnboardingBanner() {
    const router = useRouter();
    const profile = useProfileStore((s) => s.profile);
    const status = useProfileStore((s) => s.status);
    const [dismissed, setDismissed] = useState(() => {
        if (typeof window === 'undefined') return false;
        try {
            return window.sessionStorage.getItem(DISMISS_KEY) === '1';
        } catch {
            return false;
        }
    });
    const [modalOpen, setModalOpen] = useState(false);

    const needsUsername =
        (status === 'ready_from_cache' || status === 'ready_from_network') &&
        profile !== null &&
        profile.username === null;

    if (!needsUsername || dismissed) {
        return null;
    }

    const handleDismiss = () => {
        setDismissed(true);
        try {
            window.sessionStorage.setItem(DISMISS_KEY, '1');
        } catch {
            // Ignore storage errors in restricted browsing modes
        }
    };

    return (
        <>
            <div
                role='status'
                className='mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-2.5 text-sm shadow-sm'
            >
                <div className='flex min-w-0 items-center gap-2.5'>
                    <AtSign className='h-4 w-4 shrink-0 text-primary' aria-hidden='true' />
                    <p className='text-xs text-foreground sm:text-sm'>
                        Claim a <span className='font-semibold'>@username</span> to unlock your
                        collector profile and shareable binder links.
                    </p>
                </div>
                <div className='flex items-center gap-2'>
                    <Button type='button' size='sm' onClick={() => setModalOpen(true)}>
                        Claim @username
                    </Button>
                    <Button
                        type='button'
                        variant='ghost'
                        size='icon'
                        aria-label='Dismiss username prompt'
                        onClick={handleDismiss}
                        className='h-8 w-8 text-muted-foreground hover:text-foreground'
                    >
                        <X className='h-4 w-4' />
                    </Button>
                </div>
            </div>

            <ClaimUsernameModal
                isOpen={modalOpen}
                onClose={() => setModalOpen(false)}
                onClaimed={(slug) => router.push(`/u/${slug}`)}
            />
        </>
    );
}

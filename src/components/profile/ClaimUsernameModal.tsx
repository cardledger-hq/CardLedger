'use client';

import { useEffect, useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/src/components/ui/dialog';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { trpcClient } from '@/src/utils/trpc';
import { useProfileStore } from '@/src/lib/store/profileStore';
import { useIsOffline } from '@/src/providers/OfflineProvider';
import { validateUsername } from '@/src/shared-types/profile';
import { Check, Loader2, WifiOff, X } from 'lucide-react';
import { toast } from 'sonner';

export interface ClaimUsernameModalProps {
    isOpen: boolean;
    onClose: () => void;
    title?: string;
    description?: string;
    onClaimed?: (normalizedUsername: string) => void;
}

export function ClaimUsernameModal({
    isOpen,
    onClose,
    title = 'Claim your @username',
    description = 'Pick a unique handle to unlock your public profile and shareable binder links.',
    onClaimed
}: ClaimUsernameModalProps) {
    const isOffline = useIsOffline();
    const claimOrUpdateUsername = useProfileStore((s) => s.claimOrUpdateUsername);

    const [username, setUsername] = useState('');
    const [checking, setChecking] = useState(false);
    const [checkResult, setCheckResult] = useState<{
        normalized: string;
        available: boolean | null;
        error: string | null;
    } | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);

    const validation = username.trim().length > 0 ? validateUsername(username) : null;
    const validNormalized = validation?.ok ? validation.normalized : null;
    const matchingResult =
        validNormalized && checkResult?.normalized === validNormalized ? checkResult : null;
    const effectiveAvailable =
        !validNormalized || isOffline ? null : (matchingResult?.available ?? null);
    const effectiveCheckError =
        !validNormalized || isOffline ? null : (matchingResult?.error ?? null);

    useEffect(() => {
        if (!isOpen || isOffline) return;
        const v = validateUsername(username);
        if (!v.ok) {
            return;
        }

        let cancelled = false;
        const timer = setTimeout(async () => {
            setChecking(true);
            try {
                const res = await trpcClient.profile.checkUsername.query({ username: v.display });
                if (cancelled) return;
                setCheckResult({
                    normalized: v.normalized,
                    available: res.available,
                    error: res.error
                });
            } catch {
                if (!cancelled) {
                    setCheckResult({
                        normalized: v.normalized,
                        available: null,
                        error: 'Unable to check availability right now.'
                    });
                }
            } finally {
                if (!cancelled) setChecking(false);
            }
        }, 250);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [username, isOpen, isOffline]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitError(null);

        const v = validateUsername(username);
        if (!v.ok) {
            setSubmitError(v.error);
            return;
        }

        setSubmitting(true);
        try {
            const res = await claimOrUpdateUsername(v.display);
            if (!res.ok) {
                setSubmitError(res.error || 'Could not claim username.');
                return;
            }
            toast.success(`Claimed @${v.display}`);
            setUsername('');
            setCheckResult(null);
            onClaimed?.(v.normalized);
            onClose();
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className='sm:max-w-md'>
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>{description}</DialogDescription>
                </DialogHeader>

                {isOffline && (
                    <div className='flex items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400'>
                        <WifiOff className='h-4 w-4 shrink-0' />
                        <span>Claiming a username requires an internet connection.</span>
                    </div>
                )}

                <form onSubmit={handleSubmit} className='space-y-4'>
                    <div className='space-y-1.5'>
                        <Label htmlFor='claim-username-input'>Username</Label>
                        <div className='relative flex items-center'>
                            <span className='pointer-events-none absolute left-3 text-sm text-muted-foreground'>
                                @
                            </span>
                            <Input
                                id='claim-username-input'
                                value={username}
                                onChange={(e) => {
                                    setUsername(e.target.value);
                                    setSubmitError(null);
                                }}
                                placeholder='misty_collector'
                                maxLength={20}
                                autoComplete='off'
                                autoFocus
                                disabled={isOffline || submitting}
                                className='pl-7 pr-9'
                            />
                            <div className='absolute right-3 flex items-center'>
                                {checking && (
                                    <Loader2 className='h-4 w-4 animate-spin text-muted-foreground' />
                                )}
                                {!checking && effectiveAvailable === true && (
                                    <Check className='h-4 w-4 text-emerald-500' />
                                )}
                                {!checking && effectiveAvailable === false && (
                                    <X className='h-4 w-4 text-red-600 dark:text-red-400' />
                                )}
                            </div>
                        </div>

                        {validation && !validation.ok && (
                            <p className='text-xs text-red-600 dark:text-red-400'>{validation.error}</p>
                        )}
                        {validation?.ok && !checking && effectiveCheckError && (
                            <p className='text-xs text-red-600 dark:text-red-400'>
                                {effectiveCheckError}
                            </p>
                        )}
                        {validation?.ok && !checking && effectiveAvailable === true && (
                            <p className='text-xs text-emerald-600 dark:text-emerald-400'>
                                cardledger.io/u/{validation.normalized} is available
                            </p>
                        )}
                        {submitError && <p className='text-xs text-red-600 dark:text-red-400'>{submitError}</p>}
                        <p className='text-[11px] text-muted-foreground'>
                            3–20 characters: letters, numbers, underscores, and hyphens.
                        </p>
                    </div>

                    <DialogFooter className='gap-2 sm:gap-0'>
                        <Button type='button' variant='outline' onClick={onClose}>
                            Cancel
                        </Button>
                        <Button
                            type='submit'
                            disabled={
                                isOffline ||
                                submitting ||
                                checking ||
                                !validation?.ok ||
                                effectiveAvailable !== true
                            }
                        >
                            {submitting && <Loader2 className='mr-2 h-4 w-4 animate-spin' />}
                            Claim username
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, Plus } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Skeleton } from '@/src/components/ui/skeleton';
import { useAuthSession } from '@/src/providers/SessionProvider';
import { FrontendBinder, useBinderStore } from '@/src/lib/store/binderStore';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { useCardStore } from '@/src/lib/store/cardStore';
import { useProfileStore } from '@/src/lib/store/profileStore';
import { BinderVisibility } from '@/prisma/generated/enums';
import { toast } from 'sonner';
import { computeBinderSummary, resolveBinderSlots } from '@/src/shared-types/binderView';
import { BinderHubCard } from '@/src/components/binders/BinderHubCard';
import { BinderFormModal } from '@/src/components/binders/BinderFormModal';
import { useBinderCardLookup } from '@/src/components/binders/useBinderCardLookup';

function BindersHubSkeleton() {
    return (
        <div className='animate-pulse space-y-6'>
            <div className='flex items-center justify-between'>
                <Skeleton className='h-7 w-40' />
                <Skeleton className='h-9 w-32 rounded-md' />
            </div>
            <div className='grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6'>
                {Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} className='h-64 rounded-xl sm:h-72' />
                ))}
            </div>
        </div>
    );
}

export function BindersHubView() {
    const router = useRouter();
    const { data: session, isPending: isAuthPending } = useAuthSession();

    const binders = useBinderStore((s) => s.binders);
    const binderEntries = useBinderStore((s) => s.entries);
    const status = useBinderStore((s) => s.status);
    const initializeBinders = useBinderStore((s) => s.initialize);

    const collectionEntries = useCollectionStore((s) => s.entries);
    const ownerUsername = useProfileStore((s) => s.profile?.username ?? null);
    const isProfilePublic = useProfileStore((s) => s.profile?.isProfilePublic ?? true);
    const cardMapSize = useCardStore((s) => s.cardMap.size);
    const cardLookup = useBinderCardLookup();

    const handleShareBinder = async (binder: FrontendBinder) => {
        if (!ownerUsername || binder.visibility !== BinderVisibility.PUBLIC) return;
        const publicBinderPath = `/u/${encodeURIComponent(ownerUsername)}/${encodeURIComponent(binder.slug)}`;
        const shareUrl =
            typeof window !== 'undefined'
                ? `${window.location.origin}${publicBinderPath}`
                : `https://www.cardledger.io${publicBinderPath}`;

        if (typeof window !== 'undefined' && isProfilePublic) {
            void fetch(`/api/og/binder/${encodeURIComponent(binder.id)}`, {
                method: 'GET',
                cache: 'no-store'
            }).catch(() => {});
        }

        try {
            await navigator.clipboard.writeText(shareUrl);
            toast.success('Public binder link copied', {
                action: {
                    label: 'View',
                    onClick: () => router.push(publicBinderPath)
                }
            });
        } catch {
            toast.error('Could not copy link');
        }
    };

    const [createOpen, setCreateOpen] = useState(false);
    const [editingBinder, setEditingBinder] = useState<FrontendBinder | null>(null);
    const [isOpeningBinder, startNavigation] = useTransition();

    useEffect(() => {
        if (!isAuthPending && !session) {
            router.push('/sign-in');
        }
    }, [session, isAuthPending, router]);

    useEffect(() => {
        if (session?.user?.id) {
            void initializeBinders(session.user.id);
        }
    }, [session?.user?.id, initializeBinders]);

    const binderCardsData = useMemo(() => {
        const entriesByBinder = new Map<string, typeof binderEntries>();
        for (const entry of binderEntries) {
            const list = entriesByBinder.get(entry.binderId);
            if (list) list.push(entry);
            else entriesByBinder.set(entry.binderId, [entry]);
        }

        return binders.map((binder) => {
            const rawEntries = entriesByBinder.get(binder.id) ?? [];
            const slots = resolveBinderSlots(rawEntries, collectionEntries, cardLookup);
            const summary = computeBinderSummary(slots);
            const coverMeta = binder.coverCardId ? cardLookup.getCard(binder.coverCardId) : null;
            return {
                binder,
                slots,
                summary,
                coverImageKey: coverMeta?.imageKey ?? null
            };
        });
    }, [binders, binderEntries, collectionEntries, cardLookup]);

    const isLoading =
        (status === 'loading' && binders.length === 0) ||
        (binders.length > 0 && cardMapSize === 0);

    if (isOpeningBinder) {
        return (
            <div className='animate-pulse space-y-4'>
                <Skeleton className='h-16 w-full rounded-xl' />
                <Skeleton className='h-[520px] w-full rounded-xl' />
            </div>
        );
    }

    if (isLoading) {
        return <BindersHubSkeleton />;
    }

    if (!isAuthPending && !session) return null;

    return (
        <div className='space-y-6'>
            <div className='flex flex-wrap items-center justify-between gap-3'>
                <div className='space-y-0.5'>
                    <h1 className='text-2xl font-bold tracking-tight text-foreground'>Binders</h1>
                    <p className='text-sm text-muted-foreground tabular-nums'>
                        {binders.length === 0
                            ? 'Organize owned cards and chase lists into fixed-pocket spreads.'
                            : `${binders.length} ${binders.length === 1 ? 'binder' : 'binders'}`}
                    </p>
                </div>

                {binders.length > 0 && (
                    <Button type='button' size='sm' onClick={() => setCreateOpen(true)}>
                        <Plus className='mr-1.5 h-4 w-4' />
                        New binder
                    </Button>
                )}
            </div>

            {binders.length === 0 ? (
                <div className='flex min-h-[320px] flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-border bg-card/40 px-6 text-center'>
                    <div className='flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card text-muted-foreground'>
                        <BookOpen className='h-5 w-5' />
                    </div>
                    <div className='max-w-sm space-y-1'>
                        <h2 className='text-lg font-semibold text-foreground'>No binders yet</h2>
                        <p className='text-sm text-muted-foreground'>
                            Create unlimited 4×3, 3×3, or 2×2 binders for master sets, trade
                            binders, or favorite artwork spreads.
                        </p>
                    </div>
                    <Button type='button' size='sm' onClick={() => setCreateOpen(true)}>
                        <Plus className='mr-1.5 h-4 w-4' />
                        Create binder
                    </Button>
                </div>
            ) : (
                <div className='grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6'>
                    {binderCardsData.map(({ binder, slots, summary, coverImageKey }) => (
                        <BinderHubCard
                            key={binder.id}
                            binder={binder}
                            slots={slots}
                            summary={summary}
                            coverImageKey={coverImageKey}
                            onEdit={(b) => setEditingBinder(b)}
                            onShare={ownerUsername ? (b) => void handleShareBinder(b) : undefined}
                        />
                    ))}
                </div>
            )}

            <BinderFormModal
                isOpen={createOpen}
                onClose={() => setCreateOpen(false)}
                onCreated={(created) => {
                    startNavigation(() => {
                        router.push(`/dashboard/binders/${encodeURIComponent(created.id)}`);
                    });
                }}
            />

            <BinderFormModal
                isOpen={Boolean(editingBinder)}
                onClose={() => setEditingBinder(null)}
                editingBinder={editingBinder}
            />
        </div>
    );
}

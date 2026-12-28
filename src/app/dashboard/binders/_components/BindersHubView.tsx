'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, Plus } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Skeleton } from '@/src/components/ui/skeleton';
import { useAuthSession } from '@/src/providers/SessionProvider';
import { FrontendBinder, useBinderStore } from '@/src/lib/store/binderStore';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { useCardStore } from '@/src/lib/store/cardStore';
import { useMarketStore } from '@/src/lib/store/marketStore';
import {
    BinderCatalogCardLookup,
    computeBinderSummary,
    resolveBinderSlots
} from '@/src/shared-types/binderView';
import { BinderHubCard } from '@/src/components/binders/BinderHubCard';
import { BinderFormModal } from '@/src/components/binders/BinderFormModal';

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
    const cardMap = useCardStore((s) => s.cardMap);
    const names = useCardStore((s) => s.names);
    const sets = useCardStore((s) => s.sets);
    const prices = useMarketStore((s) => s.prices);

    const [createOpen, setCreateOpen] = useState(false);
    const [editingBinder, setEditingBinder] = useState<FrontendBinder | null>(null);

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

    const cardLookup: BinderCatalogCardLookup = useMemo(
        () => ({
            getCard: (id: string) => {
                const local = cardMap.get(id);
                if (!local) return undefined;
                const setInfo = sets[local.s];
                return {
                    id: local.id,
                    name: names[local.n] ?? local.id,
                    setId: setInfo?.id ?? '',
                    setName: setInfo?.name ?? 'Unknown Set',
                    number: local.num,
                    printedTotal: setInfo?.printedTotal ?? 0,
                    imageKey: local.img ?? `cards/${local.id}`
                };
            },
            getPrices: (id: string) => prices[id]
        }),
        [cardMap, names, sets, prices]
    );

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
        (binderEntries.length > 0 && cardMap.size === 0);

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
                        />
                    ))}
                </div>
            )}

            <BinderFormModal
                isOpen={createOpen}
                onClose={() => setCreateOpen(false)}
                onCreated={(created) => {
                    router.push(`/dashboard/binders/${encodeURIComponent(created.id)}`);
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

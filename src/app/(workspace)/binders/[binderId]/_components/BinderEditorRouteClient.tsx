'use client';

import { useEffect } from 'react';
import { useAuthSession } from '@/src/providers/SessionProvider';
import { useBinderStore } from '@/src/lib/store/binderStore';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { useWishlistStore } from '@/src/lib/store/wishlistStore';
import { useCardStore } from '@/src/lib/store/cardStore';
import { BinderSpreadEditor } from '@/src/components/binders/BinderSpreadEditor';
import { Skeleton } from '@/src/components/ui/skeleton';

// `binderId` is passed by the server page (or the offline route) — no
// useParams() here: URL hooks in client components block prerendering on
// dynamic routes outside a Suspense boundary (Next 16.3 instant navigation).
export function BinderEditorRouteClient({ binderId: resolvedId = '' }: { binderId?: string }) {

    const { data: session } = useAuthSession();
    const initializeBinders = useBinderStore((s) => s.initialize);
    const setLastOpenedBinderId = useBinderStore((s) => s.setLastOpenedBinderId);
    const binderStatus = useBinderStore((s) => s.status);
    const bindersCount = useBinderStore((s) => s.binders.length);
    const initializeCollection = useCollectionStore((s) => s.initialize);
    const initializeWishlist = useWishlistStore((s) => s.initialize);
    const cardMapSize = useCardStore((s) => s.cardMap.size);

    useEffect(() => {
        if (resolvedId) {
            setLastOpenedBinderId(resolvedId);
        }
    }, [resolvedId, setLastOpenedBinderId]);

    useEffect(() => {
        if (session?.user?.id) {
            void initializeBinders(session.user.id);
            void initializeCollection(session.user.id);
            void initializeWishlist(session.user.id);
        }
    }, [session?.user?.id, initializeBinders, initializeCollection, initializeWishlist]);

    if (
        (binderStatus === 'loading' && bindersCount === 0) ||
        (cardMapSize === 0 && bindersCount > 0)
    ) {
        return <BinderEditorRouteSkeleton />;
    }

    return <BinderSpreadEditor key={resolvedId} binderId={resolvedId} />;
}

/** Streaming placeholder for the route's Suspense boundary (prerender-safe). */
export function BinderEditorRouteSkeleton() {
    return (
        <div className='animate-pulse space-y-4'>
            <Skeleton className='h-16 w-full rounded-xl' />
            <Skeleton className='h-[520px] w-full rounded-xl' />
        </div>
    );
}

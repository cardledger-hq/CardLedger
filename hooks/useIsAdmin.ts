'use client';

import { trpc } from '@/src/utils/trpc';
import { useAuthSession } from '@/src/providers/SessionProvider';
import { useIsOffline } from '@/src/providers/OfflineProvider';

/**
 * Queries server-evaluated admin status (`ADMIN_EMAILS`) without exposing the
 * allowlist to the client bundle or returning noisy 403s for standard users.
 */
export function useIsAdmin(): boolean {
    const { data: session } = useAuthSession();
    const isOffline = useIsOffline();
    const userId = session?.user?.id;

    const { data } = trpc.activity.getViewerFlags.useQuery(undefined, {
        enabled: Boolean(userId) && !isOffline,
        staleTime: 5 * 60_000,
        gcTime: 30 * 60_000,
        retry: false
    });

    return Boolean(userId && data?.isAdmin);
}

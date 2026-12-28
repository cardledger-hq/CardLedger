import { authClient } from '@/src/lib/auth-client';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { useBinderStore } from '@/src/lib/store/binderStore';
import { useWishlistStore } from '@/src/lib/store/wishlistStore';
import { useProfileStore } from '@/src/lib/store/profileStore';

/**
 * Wipes all user-scoped local caches (session cache, Service Worker caches, and
 * IndexedDB Zustand stores) so the next account on the same device never sees
 * stale private data.
 */
export async function clearLocalUserData(): Promise<void> {
    if (typeof window !== 'undefined') {
        try {
            window.localStorage.removeItem('cardledger-session-cache');
        } catch {
            // Ignore storage errors in restricted browsing modes
        }

        if ('caches' in window) {
            try {
                const cacheKeys = await caches.keys();
                await Promise.all(cacheKeys.map((key) => caches.delete(key)));
            } catch (err) {
                console.error('Failed to clear SW cache on logout', err);
            }
        }
    }

    useCollectionStore.getState().clearStore();
    useBinderStore.getState().clearStore();
    useWishlistStore.getState().clearStore();
    useProfileStore.getState().clearStore();
}

/**
 * Signs out the active user and wipes all local caches cleanly.
 * Swallows signOut errors when invoked right after account deletion (session is
 * already cascaded in Postgres).
 */
export async function signOutAndClearLocalData(): Promise<void> {
    try {
        await authClient.signOut();
    } catch {
        // Session may already be invalidated or deleted server-side
    }

    await clearLocalUserData();
}

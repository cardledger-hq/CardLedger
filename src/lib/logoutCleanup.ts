import { authClient } from '@/src/lib/auth-client';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { useBinderStore } from '@/src/lib/store/binderStore';
import { useWishlistStore } from '@/src/lib/store/wishlistStore';

/**
 * Signs out the active user and wipes all user-scoped local caches (Service Worker
 * caches and IndexedDB Zustand stores) so the next account on the same device
 * never sees stale private data.
 */
export async function signOutAndClearLocalData(): Promise<void> {
    await authClient.signOut();

    if (typeof window !== 'undefined' && 'caches' in window) {
        try {
            const cacheKeys = await caches.keys();
            await Promise.all(cacheKeys.map((key) => caches.delete(key)));
        } catch (err) {
            console.error('Failed to clear SW cache on logout', err);
        }
    }

    useCollectionStore.getState().clearStore();
    useBinderStore.getState().clearStore();
    useWishlistStore.getState().clearStore();
}

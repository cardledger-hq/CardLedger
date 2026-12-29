'use client';

import { toast } from 'sonner';

export interface SharePublicLinkOptions {
    /** Relative path on CardLedger, e.g. `/u/misty/trade-binder`. */
    path: string;
    /** Optional `/api/og/<kind>/<id>` path to lazily warm the R2 OG preview on share. */
    ogWarmPath?: string | null;
    /** Success toast title, e.g. `'Public binder link copied'`. */
    successMessage: string;
    /** Optional toast action button (e.g. `{ label: 'View', onClick }`). */
    action?: { label: string; onClick: () => void };
}

/**
 * Copies a public CardLedger link to the clipboard, optionally warms its lazy
 * R2-cached OG image in the background, and displays a consistent Sonner toast.
 */
export async function sharePublicLink({
    path,
    ogWarmPath,
    successMessage,
    action
}: SharePublicLinkOptions): Promise<boolean> {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const shareUrl =
        typeof window !== 'undefined'
            ? `${window.location.origin}${normalizedPath}`
            : `https://www.cardledger.io${normalizedPath}`;

    if (typeof window !== 'undefined' && ogWarmPath) {
        void fetch(ogWarmPath, { method: 'GET', cache: 'no-store' }).catch(() => {});
    }

    try {
        await navigator.clipboard.writeText(shareUrl);
        toast.success(successMessage, action ? { action } : undefined);
        return true;
    } catch {
        toast.error('Could not copy link');
        return false;
    }
}

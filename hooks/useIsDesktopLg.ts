'use client';

import { useCallback, useSyncExternalStore } from 'react';

const DESKTOP_LG_QUERY = '(min-width: 1024px)';

/**
 * Reactive media-query hook matching Tailwind's `lg` breakpoint (1024px),
 * SSR-safe via `useSyncExternalStore`.
 */
export function useIsDesktopLg(): boolean {
    const subscribe = useCallback((cb: () => void) => {
        if (typeof window === 'undefined' || !window.matchMedia) return () => {};
        const mq = window.matchMedia(DESKTOP_LG_QUERY);
        mq.addEventListener('change', cb);
        return () => mq.removeEventListener('change', cb);
    }, []);
    const getSnapshot = useCallback(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return true;
        return window.matchMedia(DESKTOP_LG_QUERY).matches;
    }, []);
    return useSyncExternalStore(subscribe, getSnapshot, () => true);
}

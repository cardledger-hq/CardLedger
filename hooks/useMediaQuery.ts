'use client';

import { useCallback, useSyncExternalStore } from 'react';

/**
 * SSR-safe reactive media query hook powered by `useSyncExternalStore`.
 * Pass `serverFallback = undefined` when callers want to distinguish SSR/pre-mount
 * from matched/unmatched states (e.g. skeleton fallback before breakpoint resolution).
 */
export function useMediaQuery(query: string): boolean;
export function useMediaQuery(query: string, serverFallback: boolean): boolean;
export function useMediaQuery(query: string, serverFallback: undefined): boolean | undefined;
export function useMediaQuery(
    query: string,
    serverFallback: boolean | undefined = true
): boolean | undefined {
    const subscribe = useCallback(
        (cb: () => void) => {
            if (typeof window === 'undefined' || !window.matchMedia) return () => {};
            const mq = window.matchMedia(query);
            mq.addEventListener('change', cb);
            return () => mq.removeEventListener('change', cb);
        },
        [query]
    );
    const getSnapshot = useCallback(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return serverFallback;
        return window.matchMedia(query).matches;
    }, [query, serverFallback]);
    const getServerSnapshot = useCallback(() => serverFallback, [serverFallback]);

    return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** Matches Tailwind `lg` breakpoint (`>= 1024px`). */
export function useIsDesktopLg(): boolean {
    return useMediaQuery('(min-width: 1024px)', true);
}

/** Matches Tailwind `sm` breakpoint (`>= 640px`). */
export function useIsSmUp(): boolean {
    return useMediaQuery('(min-width: 640px)', true);
}

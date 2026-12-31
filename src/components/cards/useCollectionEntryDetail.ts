'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import type { CollectionEntryDetailItem } from './CollectionEntryDetailModal';

/**
 * Selection + scan-flow state for `CollectionEntryDetailModal`:
 * open/close, prev/next across the visible list (arrow keys + buttons),
 * and shareable deep links (`?entry=<collectionEntryId>`).
 *
 * `orderItems` (optional) reorders rows after optimistic patches so scan
 * navigation follows the on-screen order (e.g. Highlights row first).
 */
export function useCollectionEntryDetail(
    items: readonly CollectionEntryDetailItem[],
    orderItems?: (items: CollectionEntryDetailItem[]) => CollectionEntryDetailItem[]
) {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    // One-time hydration from a shared `?entry=` deep link (validated on lookup).
    const [activeId, setActiveId] = useState<string | null>(() => searchParams.get('entry'));
    const [patches, setPatches] = useState<Record<string, Partial<CollectionEntryDetailItem>>>({});

    /** Optimistic per-row overlays (owner inline edits, highlight star). */
    const patchedItems = useMemo(
        () => items.map((item) => (patches[item.id] ? { ...item, ...patches[item.id] } : item)),
        [items, patches]
    );
    const orderedItems = useMemo(
        () => (orderItems ? orderItems(patchedItems) : patchedItems),
        [patchedItems, orderItems]
    );

    const patchItem = useCallback((id: string, patch: Partial<CollectionEntryDetailItem>) => {
        setPatches((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
    }, []);

    const index = useMemo(
        () => (activeId ? orderedItems.findIndex((i) => i.id === activeId) : -1),
        [activeId, orderedItems]
    );
    const activeItem = index >= 0 ? orderedItems[index] : null;

    // Scan navigation stays inside the section the copy was opened from
    // (Showcase / For Trade / Sale / Collection) so prev/next never jumps
    // across profile shelves without context.
    const sectionKey = activeItem ? (activeItem.section ?? null) : null;
    const scopedItems = useMemo(
        () =>
            sectionKey === null
                ? orderedItems
                : orderedItems.filter((i) => (i.section ?? null) === sectionKey),
        [orderedItems, sectionKey]
    );
    const scopedIndex = useMemo(
        () => (activeId ? scopedItems.findIndex((i) => i.id === activeId) : -1),
        [activeId, scopedItems]
    );

    const syncUrl = useCallback(
        (id: string | null) => {
            if (typeof window === 'undefined') return;
            const params = new URLSearchParams(window.location.search);
            if (id) params.set('entry', id);
            else params.delete('entry');
            const qs = params.toString();
            window.history.replaceState(null, '', qs ? `${pathname}?${qs}` : pathname);
        },
        [pathname]
    );

    // Drop a stale/unknown `?entry=` deep link once the row list is known.
    useEffect(() => {
        const entry = searchParams.get('entry');
        if (!entry || items.length === 0) return;
        if (!items.some((i) => i.id === entry)) {
            syncUrl(null);
        }
    }, [items, searchParams, syncUrl]);

    const open = useCallback(
        (id: string) => {
            setActiveId(id);
            syncUrl(id);
        },
        [syncUrl]
    );

    const close = useCallback(() => {
        setActiveId(null);
        syncUrl(null);
    }, [syncUrl]);

    const canPrev = scopedIndex > 0;
    const canNext = scopedIndex >= 0 && scopedIndex < scopedItems.length - 1;

    const goPrev = useCallback(() => {
        if (scopedIndex <= 0) return;
        const nextItem = scopedItems[scopedIndex - 1];
        setActiveId(nextItem.id);
        syncUrl(nextItem.id);
    }, [scopedIndex, scopedItems, syncUrl]);

    const goNext = useCallback(() => {
        if (scopedIndex < 0 || scopedIndex >= scopedItems.length - 1) return;
        const nextItem = scopedItems[scopedIndex + 1];
        setActiveId(nextItem.id);
        syncUrl(nextItem.id);
    }, [scopedIndex, scopedItems, syncUrl]);

    return {
        activeItem,
        /** Source rows with optimistic `patchItem` overlays applied, in display order. */
        items: orderedItems,
        patchItem,
        isOpen: activeItem !== null,
        open,
        close,
        goPrev,
        goNext,
        canPrev,
        canNext,
        /** 1-based position of the active item within its section (null when unknown). */
        position: scopedIndex >= 0 ? scopedIndex + 1 : null,
        count: scopedItems.length
    };
}

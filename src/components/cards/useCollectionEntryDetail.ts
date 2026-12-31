'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import type { CollectionEntryDetailItem } from './CollectionEntryDetailModal';

/**
 * Shared FT/FS highlight star handler: persists via the collection store,
 * overlays the resulting rank onto the row, and notifies the caller so lists
 * can re-sort. The store surfaces its own error toast and rolls back.
 */
export async function toggleTradeHighlight(
    entryId: string,
    highlighted: boolean,
    onPatched: (id: string, patch: Partial<CollectionEntryDetailItem>) => void,
    onEdited?: () => void
): Promise<void> {
    try {
        await useCollectionStore.getState().setTradeHighlight(entryId, highlighted);
        const updated = useCollectionStore.getState().entries.find((e) => e.id === entryId);
        onPatched(entryId, { highlightRank: updated?.tradeHighlightRank ?? null });
        onEdited?.();
    } catch {
        // Store displays its own error toast and rolls back.
    }
}

/** Active selection: `section: null` matches any occurrence (deep links). */
type ActiveSelection = { id: string; section: string | null };

function matchesSelection(item: CollectionEntryDetailItem, active: ActiveSelection): boolean {
    if (item.id !== active.id) return false;
    return active.section === null || (item.section ?? null) === active.section;
}

/**
 * Selection + scan-flow state for `CollectionEntryDetailModal`:
 * open/close, prev/next across the visible list (arrow keys + buttons),
 * and shareable deep links (`?entry=<collectionEntryId>`).
 *
 * A copy listed for trade AND pinned in the Showcase appears once per
 * section; `open(id, section)` picks the occurrence the user actually
 * clicked so the modal keeps its section context.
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
    const [active, setActive] = useState<ActiveSelection | null>(() => {
        const entry = searchParams.get('entry');
        return entry ? { id: entry, section: null } : null;
    });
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

    const index = useMemo(() => {
        if (!active) return -1;
        const exact = orderedItems.findIndex((i) => matchesSelection(i, active));
        if (exact >= 0) return exact;
        // Section-scoped selection fell through (list refiltered) — any occurrence.
        return orderedItems.findIndex((i) => i.id === active.id);
    }, [active, orderedItems]);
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
    const scopedIndex = useMemo(() => {
        if (!active) return -1;
        const exact = scopedItems.findIndex((i) => matchesSelection(i, active));
        if (exact >= 0) return exact;
        return scopedItems.findIndex((i) => i.id === active.id);
    }, [active, scopedItems]);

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
        (id: string, section?: string) => {
            setActive({ id, section: section ?? null });
            syncUrl(id);
        },
        [syncUrl]
    );

    const close = useCallback(() => {
        setActive(null);
        syncUrl(null);
    }, [syncUrl]);

    const canPrev = scopedIndex > 0;
    const canNext = scopedIndex >= 0 && scopedIndex < scopedItems.length - 1;

    const goPrev = useCallback(() => {
        if (scopedIndex <= 0) return;
        const nextItem = scopedItems[scopedIndex - 1];
        setActive({ id: nextItem.id, section: nextItem.section ?? null });
        syncUrl(nextItem.id);
    }, [scopedIndex, scopedItems, syncUrl]);

    const goNext = useCallback(() => {
        if (scopedIndex < 0 || scopedIndex >= scopedItems.length - 1) return;
        const nextItem = scopedItems[scopedIndex + 1];
        setActive({ id: nextItem.id, section: nextItem.section ?? null });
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

'use client';

import { useMemo } from 'react';
import { useCardStore } from '@/src/lib/store/cardStore';
import { useMarketStore } from '@/src/lib/store/marketStore';
import { BinderCatalogCardLookup } from '@/src/shared-types/binderView';

/**
 * Shared local lookup adapter joining binder slots against the 22k+ local
 * card index and market prices (reused by BindersHubView, BinderSpreadEditor,
 * and future public binder/profile client views).
 */
export function useBinderCardLookup(): BinderCatalogCardLookup {
    const cardMap = useCardStore((s) => s.cardMap);
    const names = useCardStore((s) => s.names);
    const sets = useCardStore((s) => s.sets);
    const prices = useMarketStore((s) => s.prices);

    return useMemo(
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
}

'use client';

import { useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useShallow } from 'zustand/react/shallow';
import { useAuthSession } from '@/src/providers/SessionProvider';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { useCardStore } from '@/src/lib/store/cardStore';
import { useMarketStore } from '@/src/lib/store/marketStore';
import { denormalizeSingleCard } from '@/src/utils/cardUtils';
import { CardCondition, TradeStatus } from '@/prisma/generated/enums';

export function useDashboardCollectionData() {
    const router = useRouter();
    const { data: session, isPending: isAuthPending } = useAuthSession();

    useEffect(() => {
        if (!isAuthPending && !session) {
            router.push('/sign-in');
        }
    }, [session, isAuthPending, router]);

    const initialize = useCollectionStore((state) => state.initialize);
    const entries = useCollectionStore((state) => state.entries);
    const status = useCollectionStore((state) => state.status);

    useEffect(() => {
        if (session?.user?.id) {
            initialize(session.user.id);
        }
    }, [session?.user?.id, initialize]);

    const cardMap = useCardStore((state) => state.cardMap);
    const lookups = useCardStore(
        useShallow((state) => ({
            artists: state.artists,
            rarities: state.rarities,
            sets: state.sets,
            types: state.types,
            subtypes: state.subtypes,
            supertypes: state.supertypes,
            abilities: state.abilities,
            attacks: state.attacks,
            rules: state.rules,
            names: state.names
        }))
    );
    const prices = useMarketStore((state) => state.prices);

    const { gridCards, serializedEntries } = useMemo(() => {
        const mappedGridCards = [];
        const mappedTableEntries = [];

        for (const entry of entries) {
            const localCard = cardMap.get(entry.cardId);
            if (!localCard) continue;

            const denormalized = denormalizeSingleCard(localCard, lookups, prices);
            const condition = entry.condition ?? CardCondition.nearMint;

            mappedGridCards.push({
                ...denormalized,
                uniqueId: entry.id,
                collectionStats: {
                    cost: Number(entry.purchasePrice),
                    acquiredAt: new Date(entry.createdAt),
                    variant: entry.variant || 'Normal',
                    condition,
                    gradingCompany: entry.gradingCompany ?? null,
                    grade: entry.grade ?? null,
                    certNumber: entry.certNumber ?? null,
                    customMarketValue: entry.customMarketValue ?? null,
                    tradeStatus: entry.tradeStatus ?? TradeStatus.NONE,
                    askingPrice: entry.askingPrice ?? null
                }
            });

            mappedTableEntries.push({
                id: entry.id,
                cardId: entry.cardId,
                purchasePrice: Number(entry.purchasePrice),
                createdAt: entry.createdAt,
                variant: entry.variant,
                condition,
                gradingCompany: entry.gradingCompany ?? null,
                grade: entry.grade ?? null,
                certNumber: entry.certNumber ?? null,
                customMarketValue: entry.customMarketValue ?? null,
                tradeStatus: entry.tradeStatus ?? TradeStatus.NONE,
                askingPrice: entry.askingPrice ?? null,
                card: {
                    name: lookups.names[localCard.n],
                    number: localCard.num,
                    imageKey: localCard.img ?? '',
                    set: { name: lookups.sets[localCard.s].name },
                    variants: denormalized.variants || null
                }
            });
        }

        return { gridCards: mappedGridCards, serializedEntries: mappedTableEntries };
    }, [entries, cardMap, lookups, prices]);

    const isHydratingCards = entries.length > 0 && cardMap.size === 0;
    const isLoading = (status === 'loading' && entries.length === 0) || isHydratingCards;
    const hasData = entries.length > 0 && !isHydratingCards;

    return {
        session,
        isAuthPending,
        gridCards,
        serializedEntries,
        isLoading,
        hasData
    };
}

'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Award, ListCheck, Plus, SlidersHorizontal } from 'lucide-react';
import {
    CardCondition,
    CardVariant,
    WishlistIntent
} from '@/prisma/generated/enums';
import type { CardPrices } from '@/src/shared-types/price-api';
import {
    CardVariantCapabilities,
    getAvailableCardVariants,
    resolveVariantRawPrice,
    shouldOpenMinusManager,
    summarizeOwnedTradeAvailability,
    VARIANT_DISPLAY_LABELS
} from '@/src/shared-types/wishlist';
import {
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator
} from '@/src/components/ui/dropdown-menu';
import { useAuthSession } from '@/src/providers/SessionProvider';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { collectionCreateBarrier } from '@/src/lib/store/storeUtils';
import { useWishlistStore } from '@/src/lib/store/wishlistStore';
import { getCurrentSignInHref } from '@/src/lib/authRedirect';
import { CollectionManagerModal } from '@/src/components/portfolio/CollectionManagerModal';
import { AddToCollectionModal } from '@/src/components/portfolio/AddToCollectionModal';
import { WishlistItemModal } from '@/src/components/wishlist/WishlistItemModal';
import { toast } from 'sonner';

export function useCardCollectionActions({
    cardId,
    variants,
    fallbackPrice,
    capabilities
}: {
    cardId: string;
    variants?: CardPrices | null;
    fallbackPrice?: number | null;
    capabilities?: CardVariantCapabilities;
}) {
    const { data: session } = useAuthSession();
    const router = useRouter();

    const collectionEntries = useCollectionStore((s) => s.entries);
    const addEntry = useCollectionStore((s) => s.addEntry);
    const removeEntry = useCollectionStore((s) => s.removeEntry);

    const wishlistItems = useWishlistStore((s) => s.items);
    const addWishlistItem = useWishlistStore((s) => s.addItem);

    const pendingDeletesRef = useRef<Set<string>>(new Set());

    // Lazy modal states (only mounted when open to keep 21k virtualized grid at 60fps)
    const [managerOpen, setManagerOpen] = useState(false);
    const [addModalState, setAddModalState] = useState<{
        open: boolean;
        condition: CardCondition;
    }>({ open: false, condition: CardCondition.nearMint });
    const [wishlistModalState, setWishlistModalState] = useState<{
        open: boolean;
        mode: 'add' | 'manage';
    }>({ open: false, mode: 'add' });

    const availableVariants = useMemo(
        () => getAvailableCardVariants(capabilities),
        [capabilities]
    );
    const isMultiVariant = availableVariants.length > 1;

    const myEntries = useMemo(
        () =>
            collectionEntries
                .filter((e) => e.cardId === cardId)
                .sort(
                    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
                ),
        [collectionEntries, cardId]
    );

    const variantCounts = useMemo(() => {
        const counts: Partial<Record<CardVariant, number>> = {};
        for (const e of myEntries) {
            const v = e.variant || CardVariant.Normal;
            counts[v] = (counts[v] ?? 0) + 1;
        }
        return counts;
    }, [myEntries]);

    const myWishlistCount = useMemo(
        () => wishlistItems.filter((item) => item.cardId === cardId).length,
        [wishlistItems, cardId]
    );

    const ownedCount = myEntries.length;
    const minusOpensManager = shouldOpenMinusManager(myEntries);
    const tradeSummary = useMemo(() => summarizeOwnedTradeAvailability(myEntries), [myEntries]);

    const requireAuth = (): boolean => {
        if (!session) {
            toast.info('Sign in to track your collection and wishlist');
            router.push(getCurrentSignInHref());
            return false;
        }
        return true;
    };

    const handleQuickAddVariant = async (variant: CardVariant) => {
        if (!requireAuth()) return;
        const variantPrice = resolveVariantRawPrice(variant, variants, fallbackPrice) ?? 0;
        const created = await addEntry({ cardId, variant, purchasePrice: variantPrice });
        if (!created) return;
        // addEntry resolves optimistically at 0ms; only announce success once
        // the background create lands or is durably queued offline (audit B10).
        const outcome = await collectionCreateBarrier.waitFor(created.id);
        if (outcome === 'aborted') return;
        toast.success(`Added ${VARIANT_DISPLAY_LABELS[variant]} to collection`);
    };

    const handleMinusClick = async () => {
        if (!requireAuth() || ownedCount === 0) return;

        // Multiple variants or any graded slab -> open CollectionManagerModal for safe removal
        if (minusOpensManager) {
            setManagerOpen(true);
            return;
        }

        const candidate = myEntries.find((e) => !pendingDeletesRef.current.has(e.id));
        if (!candidate) return;

        pendingDeletesRef.current.add(candidate.id);
        try {
            await removeEntry(candidate.id);
            toast.success('Removed from collection');
        } catch {
            // Store rolls back and displays error toast
        } finally {
            pendingDeletesRef.current.delete(candidate.id);
        }
    };

    const handleQuickWishlist = async (intent: WishlistIntent) => {
        if (!requireAuth()) return;
        const created = await addWishlistItem({ cardId, intent });
        if (created) {
            const label =
                intent === WishlistIntent.WANT_TO_BUY
                    ? 'Added to wishlist (WTB)'
                    : intent === WishlistIntent.WANT_TO_TRADE
                      ? 'Added to wishlist (WTT)'
                      : 'Added to wishlist';
            toast.success(label);
        }
    };

    const openManageOrAdd = () => {
        if (!requireAuth()) return;
        if (ownedCount > 0) {
            setManagerOpen(true);
        } else {
            setAddModalState({ open: true, condition: CardCondition.nearMint });
        }
    };

    const openAddModal = (condition: CardCondition) => {
        if (!requireAuth()) return;
        setAddModalState({ open: true, condition });
    };

    const openWishlistModal = (mode: 'add' | 'manage') => {
        if (!requireAuth()) return;
        setWishlistModalState({ open: true, mode });
    };

    return {
        availableVariants,
        isMultiVariant,
        variantCounts,
        myWishlistCount,
        ownedCount,
        minusOpensManager,
        tradeSummary,
        managerOpen,
        setManagerOpen,
        addModalState,
        setAddModalState,
        wishlistModalState,
        setWishlistModalState,
        requireAuth,
        handleQuickAddVariant,
        handleMinusClick,
        handleQuickWishlist,
        openManageOrAdd,
        openAddModal,
        openWishlistModal
    };
}

export function TradeAvailabilityDot({
    availableCount,
    forSaleCount,
    forTradeCount
}: {
    availableCount: number;
    forSaleCount: number;
    forTradeCount: number;
}) {
    if (availableCount <= 0) return null;
    const colorClass =
        forSaleCount === availableCount
            ? 'bg-emerald-500'
            : forTradeCount === availableCount
              ? 'bg-sky-500'
              : 'bg-violet-500';
    return <span aria-hidden='true' className={`h-1.5 w-1.5 rounded-full ${colorClass}`} />;
}

export function WishlistMenuItems({
    wishlistCount,
    onManage,
    onQuickWishlist,
    onAddWithOptions
}: {
    wishlistCount: number;
    onManage: () => void;
    onQuickWishlist: (intent: WishlistIntent) => void;
    onAddWithOptions: () => void;
}) {
    return (
        <>
            <DropdownMenuLabel className='text-xs font-medium text-muted-foreground'>
                Wishlist
            </DropdownMenuLabel>
            {wishlistCount > 0 && (
                <>
                    <DropdownMenuItem onSelect={onManage}>
                        <ListCheck className='mr-2 h-4 w-4' />
                        <span>Manage wishlist ({wishlistCount})</span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                </>
            )}
            <DropdownMenuItem onSelect={() => onQuickWishlist(WishlistIntent.NONE)}>
                <Plus className='mr-2 h-4 w-4' />
                <span>Add to wishlist</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onQuickWishlist(WishlistIntent.WANT_TO_BUY)}>
                <Plus className='mr-2 h-4 w-4' />
                <span>Want to Buy (WTB)</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onQuickWishlist(WishlistIntent.WANT_TO_TRADE)}>
                <Plus className='mr-2 h-4 w-4' />
                <span>Want to Trade (WTT)</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onAddWithOptions}>
                <SlidersHorizontal className='mr-2 h-4 w-4' />
                <span>Target price / variant…</span>
            </DropdownMenuItem>
        </>
    );
}

export function AddVariantMenuItems({
    availableVariants,
    variantCounts,
    onQuickAddVariant,
    onAddWithOptions,
    onAddGraded
}: {
    availableVariants: readonly CardVariant[];
    variantCounts: Partial<Record<CardVariant, number>>;
    onQuickAddVariant: (variant: CardVariant) => void;
    onAddWithOptions: () => void;
    onAddGraded: () => void;
}) {
    return (
        <>
            {availableVariants.map((v) => {
                const count = variantCounts[v] ?? 0;
                return (
                    <DropdownMenuItem
                        key={v}
                        onSelect={() => onQuickAddVariant(v)}
                        className='flex items-center justify-between'
                    >
                        <span className='flex items-center'>
                            <Plus className='mr-2 h-3.5 w-3.5' />
                            {VARIANT_DISPLAY_LABELS[v]}
                        </span>
                        <span
                            className={`ml-2 rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                                count > 0
                                    ? 'bg-primary text-primary-foreground'
                                    : 'bg-muted text-muted-foreground'
                            }`}
                        >
                            {count}
                        </span>
                    </DropdownMenuItem>
                );
            })}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onAddWithOptions}>
                <SlidersHorizontal className='mr-2 h-4 w-4' />
                <span>Add with options…</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onAddGraded}>
                <Award className='mr-2 h-4 w-4' />
                <span>Add graded card…</span>
            </DropdownMenuItem>
        </>
    );
}

export function CardCollectionModals({
    cardId,
    cardName,
    managerOpen,
    onCloseManager,
    addModalState,
    onCloseAdd,
    wishlistModalState,
    onCloseWishlist
}: {
    cardId: string;
    cardName: string;
    managerOpen: boolean;
    onCloseManager: () => void;
    addModalState: { open: boolean; condition: CardCondition };
    onCloseAdd: () => void;
    wishlistModalState: { open: boolean; mode: 'add' | 'manage' };
    onCloseWishlist: () => void;
}) {
    return (
        <>
            {managerOpen && (
                <CollectionManagerModal
                    isOpen={managerOpen}
                    onClose={onCloseManager}
                    cardId={cardId}
                    cardName={cardName}
                />
            )}

            {addModalState.open && (
                <AddToCollectionModal
                    isOpen={addModalState.open}
                    onClose={onCloseAdd}
                    cardId={cardId}
                    cardName={cardName}
                    initialCondition={addModalState.condition}
                />
            )}

            {wishlistModalState.open && (
                <WishlistItemModal
                    isOpen={wishlistModalState.open}
                    onClose={onCloseWishlist}
                    cardId={cardId}
                    cardName={cardName}
                    mode={wishlistModalState.mode}
                />
            )}
        </>
    );
}

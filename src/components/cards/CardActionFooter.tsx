'use client';

import { useState, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { getCurrentSignInHref } from '@/src/lib/authRedirect';
import {
    Award,
    Copy,
    Layers,
    ListCheck,
    ListPlus,
    Minus,
    MoreVertical,
    Plus,
    SlidersHorizontal
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger
} from '@/src/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/src/components/ui/tooltip';
import {
    CardCondition,
    CardVariant,
    WishlistIntent
} from '@/prisma/generated/enums';
import { CardPrices } from '@/src/shared-types/price-api';
import {
    CardVariantCapabilities,
    getAvailableCardVariants,
    resolveVariantRawPrice,
    shouldOpenMinusManager,
    summarizeOwnedTradeAvailability,
    VARIANT_DISPLAY_LABELS
} from '@/src/shared-types/wishlist';
import { useAuthSession } from '@/src/providers/SessionProvider';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { useWishlistStore } from '@/src/lib/store/wishlistStore';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { CollectionManagerModal } from '@/src/components/portfolio/CollectionManagerModal';
import { AddToCollectionModal } from '@/src/components/portfolio/AddToCollectionModal';
import { WishlistItemModal } from '@/src/components/wishlist/WishlistItemModal';
import { toast } from 'sonner';

export interface CardActionFooterProps {
    cardId: string;
    cardName: string;
    price: number | null;
    variants?: CardPrices | null;
    capabilities?: CardVariantCapabilities;
}

export function CardActionFooter({
    cardId,
    cardName,
    price,
    variants,
    capabilities
}: CardActionFooterProps) {
    const { data: session } = useAuthSession();
    const router = useRouter();
    const formatPrice = useFormatPrice();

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

    const myEntries = useMemo(() => {
        const list = collectionEntries.filter((e) => e.cardId === cardId);
        return list.sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
    }, [collectionEntries, cardId]);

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
        const variantPrice = resolveVariantRawPrice(variant, variants, price) ?? 0;
        toast.success(`Added ${VARIANT_DISPLAY_LABELS[variant]} to collection`);
        try {
            await addEntry({
                cardId,
                variant,
                purchasePrice: variantPrice
            });
        } catch {
            // Store rolls back and toasts error
        }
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
        toast.success('Removed from collection');
        try {
            await removeEntry(candidate.id);
        } catch {
            // Store handles rollback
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

    const handleCopyLink = async () => {
        try {
            const url = `${window.location.origin}/cards/${encodeURIComponent(cardId)}`;
            await navigator.clipboard.writeText(url);
            toast.success('Card link copied');
        } catch {
            toast.error('Could not copy link');
        }
    };

    return (
        <>
            <div className='flex flex-col'>
                {/* Row 1: Market Price + Lists/Wishlist Trigger */}
                <div className='flex items-center justify-between px-2 pb-1.5 pt-0.5'>
                    {price && price > 0 ? (
                        <span className='text-trend-up text-sm font-semibold tabular-nums'>
                            {formatPrice(price)}
                        </span>
                    ) : (
                        <span className='text-xs text-muted-foreground'>N/A</span>
                    )}

                    <DropdownMenu>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        type='button'
                                        variant='ghost'
                                        size='sm'
                                        aria-label={`Wishlist and lists for ${cardName}`}
                                        className={`h-6 gap-1 rounded-md px-1.5 text-xs ${
                                            myWishlistCount > 0
                                                ? 'bg-primary/10 font-semibold text-primary hover:bg-primary/15'
                                                : 'text-muted-foreground hover:text-foreground'
                                        }`}
                                    >
                                        {myWishlistCount > 0 ? (
                                            <>
                                                <ListCheck className='h-3.5 w-3.5' />
                                                <span className='tabular-nums'>
                                                    {myWishlistCount}
                                                </span>
                                            </>
                                        ) : (
                                            <ListPlus className='h-3.5 w-3.5' />
                                        )}
                                    </Button>
                                </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent side='top' className='px-2 py-1 text-xs'>
                                {myWishlistCount > 0
                                    ? `Wishlist (${myWishlistCount})`
                                    : 'Add to wishlist'}
                            </TooltipContent>
                        </Tooltip>
                        <DropdownMenuContent align='end' className='w-52'>
                            <DropdownMenuLabel className='text-xs font-medium text-muted-foreground'>
                                Wishlist
                            </DropdownMenuLabel>
                            {myWishlistCount > 0 && (
                                <>
                                    <DropdownMenuItem
                                        onSelect={() => {
                                            if (!requireAuth()) return;
                                            setWishlistModalState({ open: true, mode: 'manage' });
                                        }}
                                    >
                                        <ListCheck className='mr-2 h-4 w-4' />
                                        <span>Manage wishlist ({myWishlistCount})</span>
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                </>
                            )}
                            <DropdownMenuItem
                                onSelect={() => void handleQuickWishlist(WishlistIntent.NONE)}
                            >
                                <Plus className='mr-2 h-4 w-4' />
                                <span>Add to wishlist</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                onSelect={() =>
                                    void handleQuickWishlist(WishlistIntent.WANT_TO_BUY)
                                }
                            >
                                <Plus className='mr-2 h-4 w-4' />
                                <span>Want to Buy (WTB)</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                onSelect={() =>
                                    void handleQuickWishlist(WishlistIntent.WANT_TO_TRADE)
                                }
                            >
                                <Plus className='mr-2 h-4 w-4' />
                                <span>Want to Trade (WTT)</span>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                                onSelect={() => {
                                    if (!requireAuth()) return;
                                    setWishlistModalState({ open: true, mode: 'add' });
                                }}
                            >
                                <SlidersHorizontal className='mr-2 h-4 w-4' />
                                <span>Target price / variant…</span>
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>

                {/* Row 2: Collection Counter (- N +) + Overflow (⋮) */}
                <div className='flex items-center justify-between border-t border-border/60 px-1.5 py-1'>
                    <div className='flex items-center gap-0.5'>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button
                                    type='button'
                                    variant='ghost'
                                    size='icon'
                                    disabled={ownedCount === 0}
                                    onClick={() => void handleMinusClick()}
                                    aria-label={`Remove ${cardName} from collection`}
                                    className='h-7 w-7 text-muted-foreground hover:text-foreground disabled:opacity-30'
                                >
                                    <Minus className='h-3.5 w-3.5' />
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent side='top' className='px-2 py-1 text-xs'>
                                {minusOpensManager ? 'Manage copies' : 'Remove from collection'}
                            </TooltipContent>
                        </Tooltip>

                        <Tooltip>
                            <TooltipTrigger asChild>
                                <button
                                    type='button'
                                    onClick={() => {
                                        if (!requireAuth()) return;
                                        if (ownedCount > 0) {
                                            setManagerOpen(true);
                                        } else {
                                            setAddModalState({
                                                open: true,
                                                condition: CardCondition.nearMint
                                            });
                                        }
                                    }}
                                    aria-label={
                                        tradeSummary.summaryLabel
                                            ? `${ownedCount} copies of ${cardName} in collection (${tradeSummary.summaryLabel})`
                                            : `${ownedCount} copies of ${cardName} in collection`
                                    }
                                    className={`relative inline-flex min-w-[22px] items-center justify-center gap-1 rounded px-1 py-0.5 text-center text-xs font-semibold tabular-nums transition-colors hover:bg-accent ${
                                        ownedCount > 0
                                            ? 'text-foreground'
                                            : 'text-muted-foreground'
                                    }`}
                                >
                                    <span>{ownedCount}</span>
                                    {tradeSummary.availableCount > 0 && (
                                        <span
                                            aria-hidden='true'
                                            className={`h-1.5 w-1.5 rounded-full ${
                                                tradeSummary.forSaleCount ===
                                                tradeSummary.availableCount
                                                    ? 'bg-emerald-500'
                                                    : tradeSummary.forTradeCount ===
                                                        tradeSummary.availableCount
                                                      ? 'bg-sky-500'
                                                      : 'bg-violet-500'
                                            }`}
                                        />
                                    )}
                                </button>
                            </TooltipTrigger>
                            <TooltipContent side='top' className='px-2 py-1 text-xs'>
                                {ownedCount > 0
                                    ? tradeSummary.summaryLabel
                                        ? `Manage collection (${ownedCount} owned · ${tradeSummary.summaryLabel})`
                                        : `Manage collection (${ownedCount})`
                                    : 'Add to collection with options'}
                            </TooltipContent>
                        </Tooltip>

                        {isMultiVariant ? (
                            <DropdownMenu>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <DropdownMenuTrigger asChild>
                                            <Button
                                                type='button'
                                                variant='ghost'
                                                size='icon'
                                                aria-label={`Add ${cardName} variant`}
                                                className='h-7 w-7 text-muted-foreground hover:text-foreground'
                                            >
                                                <Plus className='h-3.5 w-3.5' />
                                            </Button>
                                        </DropdownMenuTrigger>
                                    </TooltipTrigger>
                                    <TooltipContent side='top' className='px-2 py-1 text-xs'>
                                        Add variant to collection
                                    </TooltipContent>
                                </Tooltip>
                                <DropdownMenuContent align='start' className='w-52'>
                                    {availableVariants.map((v) => {
                                        const count = variantCounts[v] ?? 0;
                                        return (
                                            <DropdownMenuItem
                                                key={v}
                                                onSelect={() => void handleQuickAddVariant(v)}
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
                                    <DropdownMenuItem
                                        onSelect={() => {
                                            if (!requireAuth()) return;
                                            setAddModalState({
                                                open: true,
                                                condition: CardCondition.nearMint
                                            });
                                        }}
                                    >
                                        <SlidersHorizontal className='mr-2 h-4 w-4' />
                                        <span>Add with options…</span>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                        onSelect={() => {
                                            if (!requireAuth()) return;
                                            setAddModalState({
                                                open: true,
                                                condition: CardCondition.graded
                                            });
                                        }}
                                    >
                                        <Award className='mr-2 h-4 w-4' />
                                        <span>Add graded card…</span>
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        ) : (
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button
                                        type='button'
                                        variant='ghost'
                                        size='icon'
                                        onClick={() =>
                                            void handleQuickAddVariant(availableVariants[0])
                                        }
                                        aria-label={`Add ${cardName} to collection`}
                                        className='h-7 w-7 text-muted-foreground hover:text-foreground'
                                    >
                                        <Plus className='h-3.5 w-3.5' />
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent side='top' className='px-2 py-1 text-xs'>
                                    Add to collection
                                </TooltipContent>
                            </Tooltip>
                        )}
                    </div>

                    <DropdownMenu>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        type='button'
                                        variant='ghost'
                                        size='icon'
                                        aria-label={`More actions for ${cardName}`}
                                        className='h-7 w-7 text-muted-foreground hover:text-foreground'
                                    >
                                        <MoreVertical className='h-3.5 w-3.5' />
                                    </Button>
                                </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent side='top' className='px-2 py-1 text-xs'>
                                More options
                            </TooltipContent>
                        </Tooltip>
                        <DropdownMenuContent align='end' className='w-52'>
                            {ownedCount > 0 && (
                                <DropdownMenuItem
                                    onSelect={() => {
                                        if (!requireAuth()) return;
                                        setManagerOpen(true);
                                    }}
                                >
                                    <Layers className='mr-2 h-4 w-4' />
                                    <span>Manage copies ({ownedCount})</span>
                                </DropdownMenuItem>
                            )}
                            <DropdownMenuItem
                                onSelect={() => {
                                    if (!requireAuth()) return;
                                    setAddModalState({
                                        open: true,
                                        condition: CardCondition.nearMint
                                    });
                                }}
                            >
                                <SlidersHorizontal className='mr-2 h-4 w-4' />
                                <span>Add with options…</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                onSelect={() => {
                                    if (!requireAuth()) return;
                                    setAddModalState({
                                        open: true,
                                        condition: CardCondition.graded
                                    });
                                }}
                            >
                                <Award className='mr-2 h-4 w-4' />
                                <span>Add graded card…</span>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onSelect={() => void handleCopyLink()}>
                                <Copy className='mr-2 h-4 w-4' />
                                <span>Copy card link</span>
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>

            {managerOpen && (
                <CollectionManagerModal
                    isOpen={managerOpen}
                    onClose={() => setManagerOpen(false)}
                    cardId={cardId}
                    cardName={cardName}
                />
            )}

            {addModalState.open && (
                <AddToCollectionModal
                    isOpen={addModalState.open}
                    onClose={() =>
                        setAddModalState((prev) => ({ ...prev, open: false }))
                    }
                    cardId={cardId}
                    cardName={cardName}
                    initialCondition={addModalState.condition}
                />
            )}

            {wishlistModalState.open && (
                <WishlistItemModal
                    isOpen={wishlistModalState.open}
                    onClose={() =>
                        setWishlistModalState((prev) => ({ ...prev, open: false }))
                    }
                    cardId={cardId}
                    cardName={cardName}
                    mode={wishlistModalState.mode}
                />
            )}
        </>
    );
}

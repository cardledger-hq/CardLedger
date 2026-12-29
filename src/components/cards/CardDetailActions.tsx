'use client';

import { useState, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { getCurrentSignInHref } from '@/src/lib/authRedirect';
import {
    Award,
    Layers,
    ListCheck,
    ListPlus,
    Minus,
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
import { useMarketStore } from '@/src/lib/store/marketStore';
import { CollectionManagerModal } from '@/src/components/portfolio/CollectionManagerModal';
import { AddToCollectionModal } from '@/src/components/portfolio/AddToCollectionModal';
import { WishlistItemModal } from '@/src/components/wishlist/WishlistItemModal';
import { toast } from 'sonner';

export interface CardDetailActionsProps {
    cardId: string;
    cardName: string;
    initialPrice?: number | null;
    capabilities: CardVariantCapabilities;
}

export function CardDetailActions({
    cardId,
    cardName,
    initialPrice,
    capabilities
}: CardDetailActionsProps) {
    const { data: session } = useAuthSession();
    const router = useRouter();

    const collectionEntries = useCollectionStore((s) => s.entries);
    const addEntry = useCollectionStore((s) => s.addEntry);
    const removeEntry = useCollectionStore((s) => s.removeEntry);

    const wishlistItems = useWishlistStore((s) => s.items);
    const addWishlistItem = useWishlistStore((s) => s.addItem);

    const marketVariants = useMarketStore((s) => s.prices[cardId]);
    const pendingDeletesRef = useRef<Set<string>>(new Set());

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

    const handleQuickAdd = async (variant: CardVariant) => {
        if (!requireAuth()) return;
        const variantPrice =
            resolveVariantRawPrice(variant, marketVariants, initialPrice) ?? 0;
        toast.success(`Added ${VARIANT_DISPLAY_LABELS[variant]} to collection`);
        try {
            await addEntry({ cardId, variant, purchasePrice: variantPrice });
        } catch {
            // Store rolls back and displays error toast
        }
    };

    const handleMinus = async () => {
        if (!requireAuth() || ownedCount === 0) return;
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

    return (
        <>
            <div className='flex flex-col gap-1.5 rounded-xl border border-border bg-card p-2 shadow-sm'>
                <div className='flex items-center gap-2'>
                    {/* Owned Collection Counter */}
                    <div className='flex flex-1 items-center justify-between rounded-lg border border-border bg-background px-1 py-0.5'>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button
                                    type='button'
                                    variant='ghost'
                                    size='icon'
                                    disabled={ownedCount === 0}
                                    onClick={() => void handleMinus()}
                                    aria-label={`Remove ${cardName} from collection`}
                                    className='h-7 w-7'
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
                                    className='flex items-center gap-1.5 px-2 text-sm font-semibold tabular-nums hover:underline'
                                >
                                    <span>{ownedCount}</span>
                                    <span className='text-xs font-normal text-muted-foreground'>
                                        owned
                                    </span>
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
                                        ? `Manage collection copies (${tradeSummary.summaryLabel})`
                                        : 'Manage collection copies'
                                    : 'Add with options'}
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
                                                className='h-7 w-7'
                                            >
                                                <Plus className='h-3.5 w-3.5' />
                                            </Button>
                                        </DropdownMenuTrigger>
                                    </TooltipTrigger>
                                    <TooltipContent side='top' className='px-2 py-1 text-xs'>
                                        Add variant to collection
                                    </TooltipContent>
                                </Tooltip>
                                <DropdownMenuContent align='end' className='w-56'>
                                    {availableVariants.map((v) => {
                                        const count = variantCounts[v] ?? 0;
                                        return (
                                            <DropdownMenuItem
                                                key={v}
                                                onSelect={() => void handleQuickAdd(v)}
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
                                        onClick={() => void handleQuickAdd(availableVariants[0])}
                                        aria-label={`Add ${cardName} to collection`}
                                        className='h-7 w-7'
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

                    {/* Lists / Wishlist Trigger */}
                    <DropdownMenu>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        type='button'
                                        variant={myWishlistCount > 0 ? 'default' : 'outline'}
                                        className='h-8 gap-1.5 px-2.5'
                                        aria-label={`Wishlist and lists for ${cardName}`}
                                    >
                                        {myWishlistCount > 0 ? (
                                            <>
                                                <ListCheck className='h-3.5 w-3.5' />
                                                <span className='text-xs font-semibold tabular-nums'>
                                                    Wishlist ({myWishlistCount})
                                                </span>
                                            </>
                                        ) : (
                                            <>
                                                <ListPlus className='h-3.5 w-3.5' />
                                                <span className='text-xs font-semibold'>
                                                    Wishlist
                                                </span>
                                            </>
                                        )}
                                    </Button>
                                </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent side='top' className='px-2 py-1 text-xs'>
                                {myWishlistCount > 0
                                    ? 'Manage wishlist entries'
                                    : 'Add to wishlist or set WTB / WTT'}
                            </TooltipContent>
                        </Tooltip>
                        <DropdownMenuContent align='end' className='w-56'>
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

                {/* Secondary quick actions row */}
                <div className='flex items-center justify-between gap-2 px-1 text-xs'>
                    <button
                        type='button'
                        onClick={() => {
                            if (!requireAuth()) return;
                            setAddModalState({ open: true, condition: CardCondition.graded });
                        }}
                        className='inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground'
                    >
                        <Award className='h-3.5 w-3.5' />
                        <span>Add graded</span>
                    </button>

                    <button
                        type='button'
                        onClick={() => {
                            if (!requireAuth()) return;
                            if (ownedCount > 0) {
                                setManagerOpen(true);
                            } else {
                                setAddModalState({ open: true, condition: CardCondition.nearMint });
                            }
                        }}
                        className='inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground'
                    >
                        {ownedCount > 0 ? (
                            <>
                                <Layers className='h-3.5 w-3.5' />
                                <span>Manage copies</span>
                            </>
                        ) : (
                            <>
                                <SlidersHorizontal className='h-3.5 w-3.5' />
                                <span>Add with options</span>
                            </>
                        )}
                    </button>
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

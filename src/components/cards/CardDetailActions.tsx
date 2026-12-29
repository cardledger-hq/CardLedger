'use client';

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
    DropdownMenuTrigger
} from '@/src/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/src/components/ui/tooltip';
import { CardCondition } from '@/prisma/generated/enums';
import { CardVariantCapabilities } from '@/src/shared-types/wishlist';
import { useMarketStore } from '@/src/lib/store/marketStore';
import {
    AddVariantMenuItems,
    CardCollectionModals,
    TradeAvailabilityDot,
    useCardCollectionActions,
    WishlistMenuItems
} from './CardCollectionActionsShared';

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
    const marketVariants = useMarketStore((s) => s.prices[cardId]);
    const actions = useCardCollectionActions({
        cardId,
        variants: marketVariants,
        fallbackPrice: initialPrice,
        capabilities
    });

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
                                    disabled={actions.ownedCount === 0}
                                    onClick={() => void actions.handleMinusClick()}
                                    aria-label={`Remove ${cardName} from collection`}
                                    className='h-7 w-7'
                                >
                                    <Minus className='h-3.5 w-3.5' />
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent side='top' className='px-2 py-1 text-xs'>
                                {actions.minusOpensManager
                                    ? 'Manage copies'
                                    : 'Remove from collection'}
                            </TooltipContent>
                        </Tooltip>

                        <Tooltip>
                            <TooltipTrigger asChild>
                                <button
                                    type='button'
                                    onClick={actions.openManageOrAdd}
                                    className='flex items-center gap-1.5 px-2 text-sm font-semibold tabular-nums hover:underline'
                                >
                                    <span>{actions.ownedCount}</span>
                                    <span className='text-xs font-normal text-muted-foreground'>
                                        owned
                                    </span>
                                    <TradeAvailabilityDot
                                        availableCount={actions.tradeSummary.availableCount}
                                        forSaleCount={actions.tradeSummary.forSaleCount}
                                        forTradeCount={actions.tradeSummary.forTradeCount}
                                    />
                                </button>
                            </TooltipTrigger>
                            <TooltipContent side='top' className='px-2 py-1 text-xs'>
                                {actions.ownedCount > 0
                                    ? actions.tradeSummary.summaryLabel
                                        ? `Manage collection copies (${actions.tradeSummary.summaryLabel})`
                                        : 'Manage collection copies'
                                    : 'Add with options'}
                            </TooltipContent>
                        </Tooltip>

                        {actions.isMultiVariant ? (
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
                                    <AddVariantMenuItems
                                        availableVariants={actions.availableVariants}
                                        variantCounts={actions.variantCounts}
                                        onQuickAddVariant={(v) =>
                                            void actions.handleQuickAddVariant(v)
                                        }
                                        onAddWithOptions={() =>
                                            actions.openAddModal(CardCondition.nearMint)
                                        }
                                        onAddGraded={() =>
                                            actions.openAddModal(CardCondition.graded)
                                        }
                                    />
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
                                            void actions.handleQuickAddVariant(
                                                actions.availableVariants[0]
                                            )
                                        }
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
                                        variant={actions.myWishlistCount > 0 ? 'default' : 'outline'}
                                        className='h-8 gap-1.5 px-2.5'
                                        aria-label={`Wishlist and lists for ${cardName}`}
                                    >
                                        {actions.myWishlistCount > 0 ? (
                                            <>
                                                <ListCheck className='h-3.5 w-3.5' />
                                                <span className='text-xs font-semibold tabular-nums'>
                                                    Wishlist ({actions.myWishlistCount})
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
                                {actions.myWishlistCount > 0
                                    ? 'Manage wishlist entries'
                                    : 'Add to wishlist or set WTB / WTT'}
                            </TooltipContent>
                        </Tooltip>
                        <DropdownMenuContent align='end' className='w-56'>
                            <WishlistMenuItems
                                wishlistCount={actions.myWishlistCount}
                                onManage={() => actions.openWishlistModal('manage')}
                                onQuickWishlist={(intent) => void actions.handleQuickWishlist(intent)}
                                onAddWithOptions={() => actions.openWishlistModal('add')}
                            />
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>

                {/* Secondary quick actions row */}
                <div className='flex items-center justify-between gap-2 px-1 text-xs'>
                    <button
                        type='button'
                        onClick={() => actions.openAddModal(CardCondition.graded)}
                        className='inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground'
                    >
                        <Award className='h-3.5 w-3.5' />
                        <span>Add graded</span>
                    </button>

                    <button
                        type='button'
                        onClick={actions.openManageOrAdd}
                        className='inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground'
                    >
                        {actions.ownedCount > 0 ? (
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

            <CardCollectionModals
                cardId={cardId}
                cardName={cardName}
                managerOpen={actions.managerOpen}
                onCloseManager={() => actions.setManagerOpen(false)}
                addModalState={actions.addModalState}
                onCloseAdd={() => actions.setAddModalState((prev) => ({ ...prev, open: false }))}
                wishlistModalState={actions.wishlistModalState}
                onCloseWishlist={() =>
                    actions.setWishlistModalState((prev) => ({ ...prev, open: false }))
                }
            />
        </>
    );
}

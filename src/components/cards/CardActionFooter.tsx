'use client';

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
    DropdownMenuSeparator,
    DropdownMenuTrigger
} from '@/src/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/src/components/ui/tooltip';
import { CardCondition } from '@/prisma/generated/enums';
import { CardPrices } from '@/src/shared-types/price-api';
import { CardVariantCapabilities } from '@/src/shared-types/wishlist';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { sharePublicLink } from '@/src/lib/shareLink';
import {
    AddVariantMenuItems,
    CardCollectionModals,
    TradeAvailabilityDot,
    useCardCollectionActions,
    WishlistMenuItems
} from './CardCollectionActionsShared';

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
    const formatPrice = useFormatPrice();
    const actions = useCardCollectionActions({
        cardId,
        variants,
        fallbackPrice: price,
        capabilities
    });

    const handleCopyLink = async () => {
        await sharePublicLink({
            path: `/cards/${encodeURIComponent(cardId)}`,
            successMessage: 'Card link copied'
        });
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
                                            actions.myWishlistCount > 0
                                                ? 'bg-primary/10 font-semibold text-primary hover:bg-primary/15'
                                                : 'text-muted-foreground hover:text-foreground'
                                        }`}
                                    >
                                        {actions.myWishlistCount > 0 ? (
                                            <>
                                                <ListCheck className='h-3.5 w-3.5' />
                                                <span className='tabular-nums'>
                                                    {actions.myWishlistCount}
                                                </span>
                                            </>
                                        ) : (
                                            <ListPlus className='h-3.5 w-3.5' />
                                        )}
                                    </Button>
                                </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent side='top' className='px-2 py-1 text-xs'>
                                {actions.myWishlistCount > 0
                                    ? `Wishlist (${actions.myWishlistCount})`
                                    : 'Add to wishlist'}
                            </TooltipContent>
                        </Tooltip>
                        <DropdownMenuContent align='end' className='w-52'>
                            <WishlistMenuItems
                                wishlistCount={actions.myWishlistCount}
                                onManage={() => actions.openWishlistModal('manage')}
                                onQuickWishlist={(intent) => void actions.handleQuickWishlist(intent)}
                                onAddWithOptions={() => actions.openWishlistModal('add')}
                            />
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
                                    disabled={actions.ownedCount === 0}
                                    onClick={() => void actions.handleMinusClick()}
                                    aria-label={`Remove ${cardName} from collection`}
                                    className='h-7 w-7 text-muted-foreground hover:text-foreground disabled:opacity-30'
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
                                    aria-label={
                                        actions.tradeSummary.summaryLabel
                                            ? `${actions.ownedCount} copies of ${cardName} in collection (${actions.tradeSummary.summaryLabel})`
                                            : `${actions.ownedCount} copies of ${cardName} in collection`
                                    }
                                    className={`relative inline-flex min-w-[22px] items-center justify-center gap-1 rounded px-1 py-0.5 text-center text-xs font-semibold tabular-nums transition-colors hover:bg-accent ${
                                        actions.ownedCount > 0
                                            ? 'text-foreground'
                                            : 'text-muted-foreground'
                                    }`}
                                >
                                    <span>{actions.ownedCount}</span>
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
                                        ? `Manage collection (${actions.ownedCount} owned · ${actions.tradeSummary.summaryLabel})`
                                        : `Manage collection (${actions.ownedCount})`
                                    : 'Add to collection with options'}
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
                            {actions.ownedCount > 0 && (
                                <DropdownMenuItem
                                    onSelect={() => {
                                        if (!actions.requireAuth()) return;
                                        actions.setManagerOpen(true);
                                    }}
                                >
                                    <Layers className='mr-2 h-4 w-4' />
                                    <span>Manage copies ({actions.ownedCount})</span>
                                </DropdownMenuItem>
                            )}
                            <DropdownMenuItem
                                onSelect={() => actions.openAddModal(CardCondition.nearMint)}
                            >
                                <SlidersHorizontal className='mr-2 h-4 w-4' />
                                <span>Add with options…</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                onSelect={() => actions.openAddModal(CardCondition.graded)}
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

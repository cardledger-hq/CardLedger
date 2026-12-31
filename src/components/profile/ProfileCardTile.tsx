'use client';

import Link from 'next/link';
import {
    CardCondition,
    GradingCompany,
    TradeStatus,
    WishlistIntent
} from '@/prisma/generated/enums';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import { formatGradeBadge, getGradePillClassName } from '@/src/shared-types/grading';
import {
    getTradeStatusOverlayClasses,
    TRADE_STATUS_BADGE_LABELS,
    WISHLIST_INTENT_SHORT_LABELS
} from '@/src/shared-types/wishlist';

export interface ProfileCardTileProps {
    cardId: string;
    imageKey: string | null;
    cardName: string;
    subtitle?: React.ReactNode;
    footerLeft?: React.ReactNode;
    footerRight?: React.ReactNode;
    tradeStatus?: TradeStatus;
    wishlistIntent?: WishlistIntent;
    condition?: CardCondition;
    gradingCompany?: GradingCompany | null;
    grade?: string | null;
    density?: 'compact' | 'comfortable';
    variant?: 'default' | 'artwork-only';
    sizes?: string;
    /**
     * Opens the copy-detail modal instead of navigating to /cards/[cardId].
     * Middle-click / cmd-click still deep-links to the card page.
     */
    onOpen?: () => void;
}

function getWishlistIntentOverlayClasses(intent: WishlistIntent): string {
    switch (intent) {
        case WishlistIntent.WANT_TO_BUY:
            return 'border-emerald-400/50 bg-emerald-950/85 text-emerald-200';
        case WishlistIntent.WANT_TO_TRADE:
            return 'border-sky-400/50 bg-sky-950/85 text-sky-200';
        case WishlistIntent.WTB_OR_WTT:
            return 'border-violet-400/50 bg-violet-950/85 text-violet-200';
        case WishlistIntent.NONE:
        default:
            return '';
    }
}

/**
 * Reusable read-only Pokémon card tile shared across public profile surfaces:
 * Showcase spotlight cards, Overview FT/FS & Wishlist shelves, and the full
 * Collection gallery.
 */
export function ProfileCardTile({
    cardId,
    imageKey,
    cardName,
    subtitle,
    footerLeft,
    footerRight,
    tradeStatus = TradeStatus.NONE,
    wishlistIntent = WishlistIntent.NONE,
    condition,
    gradingCompany,
    grade,
    density = 'compact',
    variant = 'default',
    sizes = '192px',
    onOpen
}: ProfileCardTileProps) {
    const isGraded = condition === CardCondition.graded && Boolean(gradingCompany) && Boolean(grade);
    const isComfortable = density === 'comfortable';
    const hasFooter = footerLeft !== undefined || footerRight !== undefined;
    const showTradeBadge = tradeStatus !== TradeStatus.NONE;
    const showWishlistBadge = !showTradeBadge && wishlistIntent !== WishlistIntent.NONE;

    const handleClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
        if (!onOpen) return;
        event.preventDefault();
        onOpen();
    };

    if (variant === 'artwork-only') {
        return (
            <Link
                href={`/cards/${encodeURIComponent(cardId)}`}
                onClick={handleClick}
                className='group relative block aspect-[2.5/3.5] w-full overflow-hidden rounded-lg border border-border bg-muted shadow-sm transition-colors hover:border-foreground/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
            >
                <ResilientImage
                    loader={r2ImageLoader}
                    src={imageKey}
                    alt={cardName}
                    fill
                    sizes={sizes}
                    className='object-cover transition-transform duration-300 group-hover:scale-[1.02]'
                />
                {isGraded && (
                    <span
                        className={`absolute left-1 top-1 z-10 rounded border px-1 py-0.5 text-[9px] font-bold shadow-sm ${getGradePillClassName(gradingCompany!, grade!)}`}
                    >
                        {formatGradeBadge(gradingCompany!, grade!)}
                    </span>
                )}
                {showTradeBadge && (
                    <span
                        className={`absolute right-1 top-1 z-10 rounded border px-1 py-0.5 text-[9px] font-bold backdrop-blur-sm ${getTradeStatusOverlayClasses(tradeStatus)}`}
                    >
                        {TRADE_STATUS_BADGE_LABELS[tradeStatus]}
                    </span>
                )}
                {showWishlistBadge && (
                    <span
                        className={`absolute right-1 top-1 z-10 rounded border px-1 py-0.5 text-[9px] font-bold backdrop-blur-sm ${getWishlistIntentOverlayClasses(wishlistIntent)}`}
                    >
                        {WISHLIST_INTENT_SHORT_LABELS[wishlistIntent]}
                    </span>
                )}
                <div className='pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/95 via-black/80 to-transparent px-2 pb-2 pt-10 text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100'>
                    <p className='truncate text-[11px] font-semibold leading-tight [text-shadow:0_1px_2px_rgb(0_0_0_/_80%)]'>
                        {cardName}
                    </p>
                    {subtitle !== undefined && (
                        <p className='truncate text-[10px] text-white/90 [text-shadow:0_1px_2px_rgb(0_0_0_/_80%)]'>
                            {subtitle}
                        </p>
                    )}
                </div>
            </Link>
        );
    }

    return (
        <Link
            href={`/cards/${encodeURIComponent(cardId)}`}
            onClick={handleClick}
            className={`group flex flex-col overflow-hidden border border-border bg-card shadow-sm transition-colors hover:border-foreground/30 ${
                isComfortable ? 'rounded-xl' : 'rounded-lg'
            }`}
        >
            <div className='relative aspect-[2.5/3.5] w-full overflow-hidden bg-muted'>
                <ResilientImage
                    loader={r2ImageLoader}
                    src={imageKey}
                    alt={cardName}
                    fill
                    sizes={sizes}
                    className='object-cover transition-transform duration-300 group-hover:scale-[1.02]'
                />
                {showTradeBadge && (
                    <span
                        className={`absolute rounded border font-bold backdrop-blur-sm ${
                            isComfortable
                                ? 'right-1.5 top-1.5 px-1.5 py-0.5 text-[10px]'
                                : 'right-1 top-1 px-1 py-0.5 text-[9px]'
                        } ${getTradeStatusOverlayClasses(tradeStatus)}`}
                    >
                        {TRADE_STATUS_BADGE_LABELS[tradeStatus]}
                    </span>
                )}
                {showWishlistBadge && (
                    <span
                        className={`absolute rounded border font-bold backdrop-blur-sm ${
                            isComfortable
                                ? 'right-1.5 top-1.5 px-1.5 py-0.5 text-[10px]'
                                : 'right-1 top-1 px-1 py-0.5 text-[9px]'
                        } ${getWishlistIntentOverlayClasses(wishlistIntent)}`}
                    >
                        {WISHLIST_INTENT_SHORT_LABELS[wishlistIntent]}
                    </span>
                )}
                {isGraded && (
                    <span
                        className={`absolute rounded border font-bold shadow-sm ${
                            isComfortable
                                ? 'bottom-1.5 left-1.5 px-1.5 py-0.5 text-[10px]'
                                : 'bottom-1 left-1 px-1 py-0.5 text-[9px]'
                        } ${getGradePillClassName(gradingCompany!, grade!)}`}
                    >
                        {formatGradeBadge(gradingCompany!, grade!)}
                    </span>
                )}
            </div>

            <div
                className={
                    isComfortable
                        ? 'flex flex-1 flex-col gap-0.5 p-2.5'
                        : 'space-y-0.5 p-2'
                }
            >
                <p
                    className={`truncate font-semibold text-foreground ${
                        isComfortable ? 'text-xs' : 'text-[11px]'
                    }`}
                >
                    {cardName}
                </p>
                {subtitle !== undefined && (
                    <p className='truncate text-[10px] text-muted-foreground'>{subtitle}</p>
                )}
                {hasFooter && (
                    <div className='mt-auto flex items-baseline justify-between gap-1 pt-1 text-[11px]'>
                        <span className='truncate text-[10px] text-muted-foreground'>
                            {footerLeft}
                        </span>
                        {footerRight !== undefined && (
                            <span className='shrink-0'>{footerRight}</span>
                        )}
                    </div>
                )}
            </div>
        </Link>
    );
}

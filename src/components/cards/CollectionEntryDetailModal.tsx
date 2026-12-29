'use client';

import { useCallback, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
    Calendar,
    Copy,
    ExternalLink,
    Sparkles,
    StickyNote,
    Tag
} from 'lucide-react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/src/components/ui/dialog';
import {
    Drawer,
    DrawerContent,
    DrawerDescription,
    DrawerFooter,
    DrawerHeader,
    DrawerTitle
} from '@/src/components/ui/drawer';
import { Button } from '@/src/components/ui/button';
import {
    CardCondition,
    CardVariant,
    GradingCompany,
    TradeStatus
} from '@/prisma/generated/enums';
import { formatBinderDate } from '@/src/shared-types/binderView';
import { formatGradeBadge, getGradePillClassName } from '@/src/shared-types/grading';
import { SOCIAL_PLATFORMS, type SocialHandles } from '@/src/shared-types/profile';
import type { TradeMatchQuality } from '@/src/shared-types/tradeMatch';
import {
    formatWishlistSpecLabel,
    getTradeStatusPillClasses,
    TRADE_STATUS_BADGE_LABELS,
    VARIANT_DISPLAY_LABELS
} from '@/src/shared-types/wishlist';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import { toast } from 'sonner';

function useIsSmUp() {
    const subscribe = useCallback((cb: () => void) => {
        if (typeof window === 'undefined' || !window.matchMedia) return () => {};
        const mq = window.matchMedia('(min-width: 640px)');
        mq.addEventListener('change', cb);
        return () => mq.removeEventListener('change', cb);
    }, []);
    const getSnapshot = useCallback(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return true;
        return window.matchMedia('(min-width: 640px)').matches;
    }, []);
    return useSyncExternalStore(subscribe, getSnapshot, () => true);
}

export interface CollectionEntryDetailItem {
    id: string;
    cardId: string;
    cardName: string;
    setName: string;
    cardNumber: string;
    printedTotal?: number;
    imageKey: string;
    isChase?: boolean;
    variant: CardVariant | null;
    condition: CardCondition | null;
    gradingCompany: GradingCompany | null;
    grade: string | null;
    tradeStatus: TradeStatus;
    askingPrice: number | null;
    tradeNote: string | null;
    /** Market value (raw or custom slab comp); omitted when `hideMarketPrice` is true. */
    marketPrice: number | null;
    acquiredAt?: string | null;
    slotNote?: string | null;
    slotLocationLabel?: string | null;
}

export interface CollectionEntryDetailOwner {
    username: string;
    displayUsername: string;
    socialHandles?: SocialHandles;
}

export interface CollectionEntryDetailTradeMatch {
    kind: 'want' | 'have';
    quality: TradeMatchQuality;
    label: string;
}

export interface CollectionEntryDetailModalProps {
    isOpen: boolean;
    onClose: () => void;
    item: CollectionEntryDetailItem | null;
    /** Suppresses market valuation display (e.g. when `binder.hidePrices === true`). */
    hideMarketPrice?: boolean;
    owner?: CollectionEntryDetailOwner;
    tradeMatch?: CollectionEntryDetailTradeMatch | null;
    /** Optional owner action (e.g. "Edit in binder" in #152, or inline edit mode in #172). */
    ownerAction?: React.ReactNode;
}

/**
 * Shared privacy-safe read-only card detail modal/drawer designed for reuse across
 * public binder spreads (#152) and public profile views (#172).
 * Never renders `purchasePrice` (cost basis) or `certNumber`.
 */
export function CollectionEntryDetailModal({
    isOpen,
    onClose,
    item,
    hideMarketPrice = false,
    owner,
    tradeMatch = null,
    ownerAction
}: CollectionEntryDetailModalProps) {
    const isDesktop = useIsSmUp();
    const formatPrice = useFormatPrice();

    if (!isOpen || !item) return null;

    const isChase = Boolean(item.isChase);
    const isGraded =
        !isChase &&
        item.condition === CardCondition.graded &&
        Boolean(item.gradingCompany) &&
        Boolean(item.grade);
    const isTradeOrSale = !isChase && item.tradeStatus !== TradeStatus.NONE;
    const acquiredLabel = !isChase ? formatBinderDate(item.acquiredAt) : null;

    const showMarketPrice = !isChase && !hideMarketPrice;
    const showAskingPrice = isTradeOrSale && item.askingPrice !== null;

    const activeSocials =
        owner?.socialHandles && (isTradeOrSale || isChase)
            ? SOCIAL_PLATFORMS.filter((p) => Boolean(owner.socialHandles?.[p.key]))
            : [];

    const subtitle = [
        `${item.setName} #${item.cardNumber}${item.printedTotal && item.printedTotal > 0 ? `/${item.printedTotal}` : ''}`,
        item.slotLocationLabel
    ]
        .filter(Boolean)
        .join(' · ');

    const handleCopyDiscord = async (handle: string) => {
        try {
            await navigator.clipboard.writeText(handle);
            toast.success(`Copied Discord handle: ${handle}`);
        } catch {
            toast.error('Could not copy handle');
        }
    };

    const bodyContent = (
        <div className='space-y-4'>
            {tradeMatch && (
                <div
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                        tradeMatch.kind === 'want'
                            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                    }`}
                >
                    <Sparkles className='h-3.5 w-3.5 shrink-0' aria-hidden='true' />
                    <span>{tradeMatch.label}</span>
                    {tradeMatch.quality === 'different_spec' && (
                        <span className='ml-auto shrink-0 rounded-full border border-current/30 px-1.5 py-0.5 text-[10px]'>
                            Different variant/grade
                        </span>
                    )}
                </div>
            )}

            <div className='flex flex-col gap-4 sm:flex-row'>
                {/* High-res 5:7 card artwork */}
                <div
                    className={`relative mx-auto aspect-[2.5/3.5] w-44 shrink-0 overflow-hidden rounded-lg border bg-muted shadow-sm sm:mx-0 sm:w-40 ${
                        isChase
                            ? 'border-dashed border-muted-foreground/65'
                            : 'border-border'
                    }`}
                >
                    <ResilientImage
                        loader={r2ImageLoader}
                        src={item.imageKey}
                        alt={item.cardName}
                        fill
                        sizes='240px'
                        className={`object-cover ${isChase ? 'opacity-70 grayscale-[55%]' : ''}`}
                    />
                </div>

                {/* Metadata column */}
                <div className='flex min-w-0 flex-1 flex-col gap-3 text-xs'>
                    {/* Condition / Variant / Trade status pills */}
                    <div className='flex flex-wrap items-center gap-1.5'>
                        {isChase ? (
                            <>
                                <span className='rounded border border-dashed border-muted-foreground/60 bg-muted/60 px-2 py-0.5 font-medium text-muted-foreground'>
                                    Chase Slot
                                </span>
                                <span className='rounded border border-border bg-muted/50 px-2 py-0.5 font-medium text-foreground'>
                                    Looking for:{' '}
                                    {formatWishlistSpecLabel({
                                        desiredVariant: item.variant,
                                        desiredCondition: item.condition,
                                        desiredGradingCompany: item.gradingCompany,
                                        desiredGrade: item.grade
                                    })}
                                </span>
                            </>
                        ) : (
                            <>
                                {item.variant && (
                                    <span className='rounded border border-border bg-muted/60 px-2 py-0.5 font-medium text-foreground'>
                                        {VARIANT_DISPLAY_LABELS[item.variant]}
                                    </span>
                                )}
                                {isGraded ? (
                                    <span
                                        className={`rounded border px-2 py-0.5 font-bold ${getGradePillClassName(item.gradingCompany!, item.grade!)}`}
                                    >
                                        {formatGradeBadge(item.gradingCompany!, item.grade!)}
                                    </span>
                                ) : (
                                    <span className='rounded border border-border bg-muted/40 px-2 py-0.5 text-muted-foreground'>
                                        Raw (NM)
                                    </span>
                                )}
                                {isTradeOrSale && (
                                    <span
                                        className={`rounded border px-2 py-0.5 font-semibold ${getTradeStatusPillClasses(item.tradeStatus)}`}
                                    >
                                        {TRADE_STATUS_BADGE_LABELS[item.tradeStatus]}
                                    </span>
                                )}
                            </>
                        )}
                    </div>

                    {/* Valuation & Asking Price box (respects hideMarketPrice) */}
                    {(showMarketPrice || showAskingPrice || acquiredLabel) && (
                        <div className='space-y-2 rounded-lg border border-border/70 bg-muted/20 p-2.5'>
                            {(showMarketPrice || showAskingPrice) && (
                                <div className='grid grid-cols-2 gap-2'>
                                    {showAskingPrice && (
                                        <div>
                                            <span className='block text-[10px] text-muted-foreground'>
                                                Asking / TV
                                            </span>
                                            <span className='text-sm font-semibold tabular-nums text-foreground'>
                                                {formatPrice(item.askingPrice!)}
                                            </span>
                                        </div>
                                    )}
                                    {showMarketPrice && (
                                        <div>
                                            <span className='block text-[10px] text-muted-foreground'>
                                                Market value
                                            </span>
                                            <span className='text-sm font-semibold tabular-nums text-foreground'>
                                                {item.marketPrice !== null
                                                    ? formatPrice(item.marketPrice)
                                                    : item.condition === CardCondition.graded
                                                      ? 'Unpriced slab'
                                                      : '—'}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            )}

                            {acquiredLabel && (
                                <div
                                    className={`flex items-center gap-1.5 text-[11px] text-muted-foreground ${
                                        showMarketPrice || showAskingPrice
                                            ? 'border-t border-border/60 pt-1.5'
                                            : ''
                                    }`}
                                >
                                    <Calendar className='h-3 w-3 shrink-0' aria-hidden='true' />
                                    <span>
                                        Acquired{' '}
                                        <strong className='font-medium text-foreground'>
                                            {acquiredLabel}
                                        </strong>
                                    </span>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Trade note */}
                    {isTradeOrSale && item.tradeNote && (
                        <div className='rounded-lg border border-border/70 bg-muted/20 p-2.5'>
                            <div className='mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground'>
                                <Tag className='h-3 w-3' aria-hidden='true' />
                                <span>Trade note</span>
                            </div>
                            <p className='whitespace-pre-wrap text-xs leading-relaxed text-foreground'>
                                {item.tradeNote}
                            </p>
                        </div>
                    )}

                    {/* Binder slot note */}
                    {item.slotNote && (
                        <div className='rounded-lg border border-border/70 bg-muted/20 p-2.5'>
                            <div className='mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground'>
                                <StickyNote className='h-3 w-3' aria-hidden='true' />
                                <span>Binder note</span>
                            </div>
                            <p className='whitespace-pre-wrap text-xs leading-relaxed text-foreground'>
                                {item.slotNote}
                            </p>
                        </div>
                    )}

                    {/* Owner social quick-contact on FT/FS or Chase items */}
                    {activeSocials.length > 0 && owner && (
                        <div className='space-y-1.5 pt-0.5'>
                            <span className='block text-[11px] font-medium text-muted-foreground'>
                                Reach @{owner.displayUsername} off-site
                            </span>
                            <div className='flex flex-wrap items-center gap-1.5'>
                                {activeSocials.map((platform) => {
                                    const handle = owner.socialHandles![platform.key]!;
                                    const href = platform.buildUrl?.(handle) ?? null;

                                    if (!href) {
                                        return (
                                            <button
                                                key={platform.key}
                                                type='button'
                                                onClick={() => void handleCopyDiscord(handle)}
                                                className='inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/40 px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-muted'
                                            >
                                                <span className='text-muted-foreground'>
                                                    {platform.label}:
                                                </span>
                                                <span>{handle}</span>
                                                <Copy className='h-3 w-3 text-muted-foreground' />
                                            </button>
                                        );
                                    }

                                    return (
                                        <a
                                            key={platform.key}
                                            href={href}
                                            target='_blank'
                                            rel='noopener noreferrer nofollow'
                                            className='inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/40 px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-muted'
                                        >
                                            <span className='text-muted-foreground'>
                                                {platform.label}:
                                            </span>
                                            <span>
                                                {platform.prefix}
                                                {handle}
                                            </span>
                                            <ExternalLink className='h-3 w-3 text-muted-foreground' />
                                        </a>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );

    const footerActions = (
        <div className='flex w-full flex-wrap items-center justify-between gap-2'>
            <Link
                href={`/cards/${encodeURIComponent(item.cardId)}`}
                prefetch={false}
                className='inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline'
            >
                <span>View full card &amp; price history</span>
                <ExternalLink className='h-3.5 w-3.5' aria-hidden='true' />
            </Link>
            <div className='flex items-center gap-2'>
                {ownerAction}
                <Button type='button' variant='outline' size='sm' onClick={onClose}>
                    Close
                </Button>
            </div>
        </div>
    );

    if (isDesktop) {
        return (
            <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
                <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-lg'>
                    <DialogHeader>
                        <DialogTitle className='flex items-center gap-2 pr-6'>
                            <span className='truncate'>{item.cardName}</span>
                        </DialogTitle>
                        <DialogDescription>{subtitle}</DialogDescription>
                    </DialogHeader>
                    {bodyContent}
                    <DialogFooter className='border-t border-border/60 pt-3 sm:justify-between'>
                        {footerActions}
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        );
    }

    return (
        <Drawer open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DrawerContent className='max-h-[88dvh]'>
                <DrawerHeader className='text-left'>
                    <DrawerTitle className='truncate'>{item.cardName}</DrawerTitle>
                    <DrawerDescription>{subtitle}</DrawerDescription>
                </DrawerHeader>
                <div className='overflow-y-auto px-4 pb-2'>{bodyContent}</div>
                <DrawerFooter className='border-t border-border/60 pt-3'>
                    {footerActions}
                </DrawerFooter>
            </DrawerContent>
        </Drawer>
    );
}

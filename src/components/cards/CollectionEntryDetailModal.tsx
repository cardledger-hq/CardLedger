'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
    Calendar,
    ChevronLeft,
    ChevronRight,
    Clock,
    Copy,
    ExternalLink,
    Pencil,
    Sparkles,
    Star,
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
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import { CollectionEntryEditPanel } from '@/src/components/cards/CollectionEntryEditPanel';
import r2ImageLoader from '@/src/lib/loader';
import { useIsSmUp } from '@/hooks/useMediaQuery';
import { toast } from 'sonner';

export interface CollectionEntryDetailItem {
    id: string;
    cardId: string;
    cardName: string;
    setName: string;
    cardNumber: string;
    printedTotal?: number;
    imageKey: string | null;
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
    /** Last edit timestamp — surfaced as listing recency for FT/FS copies. */
    updatedAt?: string | null;
    /** Owner-curated FT/FS highlight rank; non-null = pinned to top of the trade list. */
    highlightRank?: number | null;
    /** Card variants this copy may be set to (owner edit panel). */
    availableVariants?: CardVariant[];
    /** UI section this copy was opened from (e.g. "Showcase", "For Trade / Sale"). */
    section?: string;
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
    /** Owner of the profile/binder viewing their own copy — enables star + inline edit. */
    isOwner?: boolean;
    /** Propagates inline-edit results so parent lists can patch their rows. */
    onItemPatched?: (id: string, patch: Partial<CollectionEntryDetailItem>) => void;
    /** Fired on close when the owner made an edit (e.g. `router.refresh()` to re-sort). */
    onEdited?: () => void;
    /** Scan-flow navigation across the parent's visible list. */
    onPrev?: () => void;
    onNext?: () => void;
    canPrev?: boolean;
    canNext?: boolean;
    /** 1-based position of `item` in the parent list (for "3 / 12"). */
    position?: number | null;
    count?: number;
}

/** "3d ago" listing-recency label; falls back to an absolute date past ~90 days. */
function formatRelativeTime(iso: string | null | undefined): string | null {
    if (!iso) return null;
    const then = new Date(iso).getTime();
    if (!Number.isFinite(then)) return null;
    const diffMs = Date.now() - then;
    if (diffMs < 0) return 'just now';
    const minutes = Math.floor(diffMs / 60_000);
    if (minutes < 60) return minutes <= 1 ? 'just now' : `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d ago`;
    const months = Math.floor(days / 30);
    if (months < 3) return `${months}mo ago`;
    return formatBinderDate(iso);
}

/**
 * Shared privacy-safe card copy detail modal/drawer designed for reuse across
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
    ownerAction,
    isOwner = false,
    onItemPatched,
    onEdited,
    onPrev,
    onNext,
    canPrev = false,
    canNext = false,
    position = null,
    count = 0
}: CollectionEntryDetailModalProps) {
    const isDesktop = useIsSmUp();
    const formatPrice = useFormatPrice();
    const [isEditing, setIsEditing] = useState(false);
    // Tracks whether the owner opened the inline editor so a refresh
    // (`onEdited`) is triggered exactly once, on exit, if anything changed.
    const enteredEditModeRef = useRef(false);

    const leaveEditContext = () => {
        if (isEditing) setIsEditing(false);
        if (enteredEditModeRef.current) {
            enteredEditModeRef.current = false;
            onEdited?.();
        }
    };

    const goPrevWrapped = () => {
        leaveEditContext();
        onPrev?.();
    };
    const goNextWrapped = () => {
        leaveEditContext();
        onNext?.();
    };

    const requestClose = () => {
        leaveEditContext();
        onClose();
    };

    // Arrow-key scanning while the modal is open (never while typing in a field).
    useEffect(() => {
        if (!isOpen || !item) return;
        const onKeyDown = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement | null;
            if (
                target &&
                (target.tagName === 'INPUT' ||
                    target.tagName === 'TEXTAREA' ||
                    target.tagName === 'SELECT' ||
                    target.isContentEditable)
            ) {
                return;
            }
            if (event.key === 'ArrowRight') {
                event.preventDefault();
                goNextWrapped();
            } else if (event.key === 'ArrowLeft') {
                event.preventDefault();
                goPrevWrapped();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    });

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

    // Asking-vs-market delta chip (traders judge the ask against comps first).
    const deltaPercent =
        showAskingPrice && showMarketPrice && item.marketPrice !== null && item.marketPrice > 0
            ? ((item.askingPrice! - item.marketPrice) / item.marketPrice) * 100
            : null;

    const updatedLabel =
        isTradeOrSale && item.updatedAt ? formatRelativeTime(item.updatedAt) : null;

    const isHighlighted = item.highlightRank != null;
    const showHighlightStar = isOwner && isTradeOrSale;

    const activeSocials =
        owner?.socialHandles && (isTradeOrSale || isChase)
            ? SOCIAL_PLATFORMS.filter((p) => Boolean(owner.socialHandles?.[p.key]))
            : [];

    const subtitle = [
        item.section,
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

    const handleToggleHighlight = async () => {
        if (!isOwner) return;
        try {
            await useCollectionStore.getState().setTradeHighlight(item.id, !isHighlighted);
            const updated = useCollectionStore
                .getState()
                .entries.find((e) => e.id === item.id);
            onItemPatched?.(item.id, {
                highlightRank: updated?.tradeHighlightRank ?? null
            });
            onEdited?.();
        } catch {
            // Store displays its own error toast and rolls back.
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
                        sizes='192px'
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
                                                Asking / Trade value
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
                                                      : 'No market data'}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            )}

                            {deltaPercent !== null && (
                                <div
                                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                        Math.abs(deltaPercent) < 1
                                            ? 'border-border bg-muted/50 text-muted-foreground'
                                            : deltaPercent < 0
                                              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                              : 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                    }`}
                                >
                                    {Math.abs(deltaPercent) < 1
                                        ? 'Asking at market'
                                        : `Asking ${Math.abs(deltaPercent).toFixed(0)}% ${deltaPercent < 0 ? 'under' : 'over'} market`}
                                </div>
                            )}

                            {(acquiredLabel || updatedLabel) && (
                                <div
                                    className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground ${
                                        showMarketPrice || showAskingPrice || deltaPercent !== null
                                            ? 'border-t border-border/60 pt-1.5'
                                            : ''
                                    }`}
                                >
                                    {acquiredLabel && (
                                        <span className='inline-flex items-center gap-1.5'>
                                            <Calendar className='h-3 w-3 shrink-0' aria-hidden='true' />
                                            <span>
                                                Acquired{' '}
                                                <strong className='font-medium text-foreground'>
                                                    {acquiredLabel}
                                                </strong>
                                            </span>
                                        </span>
                                    )}
                                    {updatedLabel && (
                                        <span className='inline-flex items-center gap-1.5'>
                                            <Clock className='h-3 w-3 shrink-0' aria-hidden='true' />
                                            <span>
                                                Updated{' '}
                                                <strong className='font-medium text-foreground'>
                                                    {updatedLabel}
                                                </strong>
                                            </span>
                                        </span>
                                    )}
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
                {count > 1 && (onPrev || onNext) && (
                    <div className='flex items-center gap-1'>
                        <Button
                            type='button'
                            variant='ghost'
                            size='icon'
                            className='h-7 w-7'
                            onClick={goPrevWrapped}
                            disabled={!canPrev}
                            aria-label='Previous card'
                        >
                            <ChevronLeft className='h-4 w-4' aria-hidden='true' />
                        </Button>
                        <span className='min-w-[3.5rem] text-center text-[11px] tabular-nums text-muted-foreground'>
                            {position ?? '—'} / {count}
                        </span>
                        <Button
                            type='button'
                            variant='ghost'
                            size='icon'
                            className='h-7 w-7'
                            onClick={goNextWrapped}
                            disabled={!canNext}
                            aria-label='Next card'
                        >
                            <ChevronRight className='h-4 w-4' aria-hidden='true' />
                        </Button>
                    </div>
                )}
                {ownerAction}
                {isOwner && !isChase && !isEditing && (
                    <Button
                        type='button'
                        variant='outline'
                        size='sm'
                        onClick={() => {
                            enteredEditModeRef.current = true;
                            setIsEditing(true);
                        }}
                    >
                        <Pencil className='mr-1 h-3.5 w-3.5' aria-hidden='true' />
                        Edit listing
                    </Button>
                )}
                {isOwner && isEditing && (
                    <Button type='button' variant='outline' size='sm' onClick={leaveEditContext}>
                        Done
                    </Button>
                )}
                <Button type='button' variant='outline' size='sm' onClick={requestClose}>
                    Close
                </Button>
            </div>
        </div>
    );

    const displayBody = isEditing ? (
        <CollectionEntryEditPanel key={item.id} item={item} />
    ) : (
        bodyContent
    );

    const headerStar = showHighlightStar ? (
        <button
            type='button'
            onClick={() => void handleToggleHighlight()}
            aria-pressed={isHighlighted}
            aria-label={
                isHighlighted
                    ? 'Remove from highlighted Trade cards'
                    : 'Highlight to top of Trade list'
            }
            title={
                isHighlighted
                    ? 'Highlighted — shows first on your Trade list'
                    : 'Highlight to show first on your Trade list'
            }
            className='shrink-0 rounded-md p-1 transition-colors hover:bg-muted'
        >
            <Star
                className={`h-4 w-4 ${isHighlighted ? 'fill-amber-400 text-amber-500' : 'text-muted-foreground'}`}
                aria-hidden='true'
            />
        </button>
    ) : null;

    if (isDesktop) {
        return (
            <Dialog open={isOpen} onOpenChange={(open) => !open && requestClose()}>
                <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-lg'>
                    <DialogHeader>
                        <DialogTitle className='flex items-center gap-2 pr-6'>
                            <span className='truncate'>{item.cardName}</span>
                            {headerStar}
                        </DialogTitle>
                        <DialogDescription>{subtitle}</DialogDescription>
                    </DialogHeader>
                    {displayBody}
                    <DialogFooter className='border-t border-border/60 pt-3 sm:justify-between'>
                        {footerActions}
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        );
    }

    return (
        <Drawer open={isOpen} onOpenChange={(open) => !open && requestClose()}>
            <DrawerContent className='max-h-[88dvh]'>
                <DrawerHeader className='text-left'>
                    <DrawerTitle className='flex items-center gap-2'>
                        <span className='truncate'>{item.cardName}</span>
                        {headerStar}
                    </DrawerTitle>
                    <DrawerDescription>{subtitle}</DrawerDescription>
                </DrawerHeader>
                <div className='overflow-y-auto px-4 pb-2'>{displayBody}</div>
                <DrawerFooter className='border-t border-border/60 pt-3'>
                    {footerActions}
                </DrawerFooter>
            </DrawerContent>
        </Drawer>
    );
}

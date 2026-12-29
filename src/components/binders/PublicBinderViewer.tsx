'use client';

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    ArrowLeft,
    BookmarkPlus,
    BookOpen,
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    Copy,
    Globe,
    LayoutGrid,
    List,
    Loader2,
    Lock,
    Pencil,
    RectangleVertical,
    Share2,
    Sparkles,
    SquareLibrary
} from 'lucide-react';
import { BinderVisibility, CardCondition, TradeStatus } from '@/prisma/generated/enums';
import type { PublicBinderFull, PublicBinderSlot } from '@/src/services/publicBinderService';
import { buildWishlistSpecDedupKey, getSlotCoordinates } from '@/src/shared-types/binder';
import { buildSignInHref } from '@/src/lib/authRedirect';
import {
    buildBinderPageSlots,
    formatBinderDate,
    getBinderPageCount,
    resolveBinderColorStyle,
    type ResolvedBinderSlot
} from '@/src/shared-types/binderView';
import { formatGradeBadge, getGradePillClassName } from '@/src/shared-types/grading';
import {
    computeBinderTradeMatches,
    type TradeCardMatch,
    type WishlistCardMatch
} from '@/src/shared-types/tradeMatch';
import {
    formatWishlistSpecLabel,
    getTradeStatusOverlayClasses,
    getTradeStatusPillClasses,
    matchesAvailabilityFilter,
    TRADE_STATUS_BADGE_LABELS,
    VARIANT_SHORT_LABELS
} from '@/src/shared-types/wishlist';
import { useAuthSession } from '@/src/providers/SessionProvider';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { useWishlistStore } from '@/src/lib/store/wishlistStore';
import { useBinderStore } from '@/src/lib/store/binderStore';
import { useProfileStore } from '@/src/lib/store/profileStore';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { trpcClient } from '@/src/utils/trpc';
import { BinderCard } from '@/src/components/binders/BinderCard';
import { PublicBinderCoverCard } from '@/src/components/binders/PublicBinderCoverCard';
import { ClaimUsernameModal } from '@/src/components/profile/ClaimUsernameModal';
import {
    CollectionEntryDetailModal,
    type CollectionEntryDetailItem,
    type CollectionEntryDetailTradeMatch
} from '@/src/components/cards/CollectionEntryDetailModal';
import {
    TradeMatchBadge,
    TradeMatchBanner
} from '@/src/components/profile/TradeMatchBanner';
import { UserAvatar } from '@/src/components/profile/UserAvatar';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/src/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger
} from '@/src/components/ui/dropdown-menu';
import { toast } from 'sonner';

function useIsDesktopLg() {
    const subscribe = useCallback((cb: () => void) => {
        if (typeof window === 'undefined' || !window.matchMedia) return () => {};
        const mq = window.matchMedia('(min-width: 1024px)');
        mq.addEventListener('change', cb);
        return () => mq.removeEventListener('change', cb);
    }, []);
    const getSnapshot = useCallback(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return true;
        return window.matchMedia('(min-width: 1024px)').matches;
    }, []);
    return useSyncExternalStore(subscribe, getSnapshot, () => true);
}

type PublicBinderViewMode = 'cover' | 'spread' | 'single' | 'grid' | 'list';
type AvailabilityFilter = 'ALL' | 'FOR_TRADE' | 'FOR_SALE';

function toResolvedBinderSlot(
    slot: PublicBinderSlot,
    binderId: string
): ResolvedBinderSlot {
    return {
        id: slot.id,
        binderId,
        slotIndex: slot.slotIndex,
        isChase: slot.isChase,
        collectionEntryId: slot.collectionEntryId,
        cardId: slot.cardId,
        cardName: slot.cardName,
        setId: slot.setId,
        setName: slot.setName,
        cardNumber: slot.cardNumber,
        printedTotal: slot.printedTotal,
        imageKey: slot.imageKey,
        variant: slot.variant,
        condition: slot.condition,
        gradingCompany: slot.gradingCompany,
        grade: slot.grade,
        tradeStatus: slot.tradeStatus,
        askingPrice: slot.askingPrice,
        tradeNote: slot.tradeNote,
        purchasePrice: null,
        marketPrice: slot.marketPrice,
        acquiredAt: slot.acquiredAt ? new Date(slot.acquiredAt) : null,
        note: slot.note
    };
}

function toDetailItem(
    slot: PublicBinderSlot,
    cols: number,
    rows: number
): CollectionEntryDetailItem {
    const coords = getSlotCoordinates(slot.slotIndex, cols, rows);
    return {
        id: slot.id,
        cardId: slot.cardId,
        cardName: slot.cardName,
        setName: slot.setName,
        cardNumber: slot.cardNumber,
        printedTotal: slot.printedTotal,
        imageKey: slot.imageKey,
        isChase: slot.isChase,
        variant: slot.variant,
        condition: slot.condition,
        gradingCompany: slot.gradingCompany,
        grade: slot.grade,
        tradeStatus: slot.tradeStatus,
        askingPrice: slot.askingPrice,
        tradeNote: slot.tradeNote,
        marketPrice: slot.marketPrice,
        acquiredAt: slot.acquiredAt,
        slotNote: slot.note,
        slotLocationLabel: `Page ${coords.page + 1} · Row ${coords.row + 1}, Col ${coords.col + 1}`
    };
}

function PublicBinderPageGrid({
    pageIndex,
    cols,
    rows,
    slots,
    activeFilter,
    matchingSlotIds,
    wantMatches,
    haveMatches,
    onSelectSlot
}: {
    pageIndex: number;
    cols: number;
    rows: number;
    slots: readonly ResolvedBinderSlot[];
    activeFilter: boolean;
    matchingSlotIds: ReadonlySet<string>;
    wantMatches: ReadonlyMap<string, TradeCardMatch>;
    haveMatches: ReadonlyMap<string, WishlistCardMatch>;
    onSelectSlot: (slotId: string) => void;
}) {
    const pockets = useMemo(
        () => buildBinderPageSlots(slots, pageIndex, cols, rows),
        [slots, pageIndex, cols, rows]
    );
    const filledCount = pockets.filter((p) => p.entry !== null).length;

    return (
        <div className='flex min-w-0 flex-1 flex-col rounded-lg border border-border/70 bg-muted/15 p-2 sm:p-2.5'>
            <div className='mb-1.5 flex items-center justify-between px-0.5 text-[11px] font-medium tabular-nums text-muted-foreground'>
                <span>Page {pageIndex + 1}</span>
                <span>
                    {filledCount}/{cols * rows}
                </span>
            </div>

            {/* Strict non-collapsing fixed-pocket grid across all screen sizes */}
            <div
                data-testid={`public-binder-page-grid-${pageIndex}`}
                className='grid gap-1.5 sm:gap-2'
                style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
            >
                {pockets.map((pocket) => {
                    const entry = pocket.entry;
                    if (!entry) {
                        return (
                            <div
                                key={pocket.slotIndex}
                                aria-hidden='true'
                                className='aspect-[2.5/3.5] rounded-[6px] border border-dashed border-border/55 bg-muted/15'
                            />
                        );
                    }

                    const isMatchedByFilter = !activeFilter || matchingSlotIds.has(entry.id);
                    const wantMatch = wantMatches.get(entry.id);
                    const haveMatch = haveMatches.get(entry.id);
                    const hasTradeMatch = Boolean(wantMatch || haveMatch);
                    const showFtBadge =
                        !entry.isChase && entry.tradeStatus !== TradeStatus.NONE && activeFilter;

                    return (
                        <button
                            key={pocket.slotIndex}
                            type='button'
                            data-testid={`public-binder-pocket-${pocket.slotIndex}`}
                            aria-label={`${entry.cardName}${entry.isChase ? ' (Chase)' : ''}, page ${pageIndex + 1} pocket ${pocket.slotIndex + 1}`}
                            onClick={() => onSelectSlot(entry.id)}
                            className={`group relative aspect-[2.5/3.5] w-full rounded-[7px] text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                !isMatchedByFilter
                                    ? 'opacity-25 hover:opacity-75'
                                    : wantMatch
                                      ? 'ring-2 ring-emerald-500 ring-offset-1 ring-offset-card'
                                      : haveMatch
                                        ? 'ring-2 ring-sky-500 ring-offset-1 ring-offset-card'
                                        : ''
                            }`}
                        >
                            <BinderCard slot={entry} />

                            {hasTradeMatch && isMatchedByFilter && (
                                <span
                                    aria-label={
                                        wantMatch
                                            ? 'On your wishlist'
                                            : 'You have this chase card marked For Trade / Sale'
                                    }
                                    className={`pointer-events-none absolute left-1 top-1 z-10 inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold shadow-sm ${
                                        wantMatch
                                            ? 'bg-emerald-600 text-white'
                                            : 'bg-sky-600 text-white'
                                    }`}
                                >
                                    <Sparkles className='h-2.5 w-2.5' aria-hidden='true' />
                                    <span className='hidden sm:inline'>
                                        {wantMatch ? 'Want' : 'FT/FS'}
                                    </span>
                                </span>
                            )}

                            {showFtBadge && isMatchedByFilter && !hasTradeMatch && (
                                <span
                                    className={`pointer-events-none absolute left-1 top-1 z-10 rounded border px-1 py-0.5 text-[9px] font-semibold leading-none backdrop-blur-sm ${getTradeStatusOverlayClasses(entry.tradeStatus)}`}
                                >
                                    {TRADE_STATUS_BADGE_LABELS[entry.tradeStatus]}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

export interface PublicBinderViewerProps {
    data: PublicBinderFull;
}

export function PublicBinderViewer({ data }: PublicBinderViewerProps) {
    const router = useRouter();
    const isDesktop = useIsDesktopLg();
    const formatPrice = useFormatPrice();
    const { data: session } = useAuthSession();

    const viewerUserId = session?.user?.id ?? null;
    const isSignedInVisitor = Boolean(viewerUserId) && !data.isOwner;

    const viewerCollectionEntries = useCollectionStore((s) => s.entries);
    const collectionStatus = useCollectionStore((s) => s.status);
    const viewerWishlistItems = useWishlistStore((s) => s.items);
    const wishlistStatus = useWishlistStore((s) => s.status);
    const viewerProfile = useProfileStore((s) => s.profile);

    const { binder, owner, summary, slots } = data;
    const colorStyle = resolveBinderColorStyle(binder.color);
    const createdLabel = formatBinderDate(binder.createdAt);
    const encodedUsername = encodeURIComponent(owner.username);
    const encodedSlug = encodeURIComponent(binder.slug);
    const profileHref = `/u/${encodedUsername}`;
    const binderHref = `${profileHref}/${encodedSlug}`;

    const defaultForkVisibility =
        viewerProfile !== null && viewerProfile.username === null
            ? BinderVisibility.PRIVATE
            : BinderVisibility.PUBLIC;

    const [viewMode, setViewMode] = useState<PublicBinderViewMode>('spread');
    const [currentPage, setCurrentPage] = useState(0); // 0-based spread/page index
    const [pageInputDraft, setPageInputDraft] = useState<string | null>(null);
    const [availabilityFilter, setAvailabilityFilter] = useState<AvailabilityFilter>('ALL');
    const [matchesOnly, setMatchesOnly] = useState(false);
    const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);

    // Copy / Fork state
    const [forkDialogOpen, setForkDialogOpen] = useState(false);
    const [forkName, setForkName] = useState(binder.name);
    const [forkVisibility, setForkVisibility] = useState<BinderVisibility>(defaultForkVisibility);
    const [claimUsernameOpen, setClaimUsernameOpen] = useState(false);
    const [isForking, setIsForking] = useState(false);
    const [wishlistDialogOpen, setWishlistDialogOpen] = useState(false);
    const [includeOwnedInWishlist, setIncludeOwnedInWishlist] = useState(false);
    const [isImportingWishlist, setIsImportingWishlist] = useState(false);

    const wishlistImportPreview = useMemo(() => {
        const ownedCardIds = new Set(viewerCollectionEntries.map((e) => e.cardId));
        const existingWishlistKeys = new Set(
            viewerWishlistItems.map((item) =>
                buildWishlistSpecDedupKey({
                    cardId: item.cardId,
                    desiredVariant: item.desiredVariant,
                    desiredCondition: item.desiredCondition,
                    desiredGradingCompany: item.desiredGradingCompany,
                    desiredGrade: item.desiredGrade
                })
            )
        );
        const seenBinderKeys = new Set<string>();
        let uniqueSpecCount = 0;
        let toAddCount = 0;
        let skippedOwnedCount = 0;
        let skippedWishlistedCount = 0;

        for (const slot of slots) {
            const key = buildWishlistSpecDedupKey({
                cardId: slot.cardId,
                desiredVariant: slot.variant,
                desiredCondition: slot.condition,
                desiredGradingCompany:
                    slot.condition === CardCondition.graded ? slot.gradingCompany : null,
                desiredGrade: slot.condition === CardCondition.graded ? slot.grade : null
            });
            if (seenBinderKeys.has(key)) continue;
            seenBinderKeys.add(key);
            uniqueSpecCount += 1;

            if (existingWishlistKeys.has(key)) {
                skippedWishlistedCount += 1;
                continue;
            }
            if (!includeOwnedInWishlist && ownedCardIds.has(slot.cardId)) {
                skippedOwnedCount += 1;
                continue;
            }
            toAddCount += 1;
        }

        return {
            uniqueSpecCount,
            toAddCount,
            skippedOwnedCount,
            skippedWishlistedCount
        };
    }, [slots, viewerCollectionEntries, viewerWishlistItems, includeOwnedInWishlist]);

    const resolvedSlots = useMemo(
        () => slots.map((s) => toResolvedBinderSlot(s, binder.id)),
        [slots, binder.id]
    );
    const slotById = useMemo(() => new Map(slots.map((s) => [s.id, s])), [slots]);

    // Zero-query client-side Trade Match (< 1ms against local IndexedDB stores)
    const storesHydrated = collectionStatus !== 'idle' || wishlistStatus !== 'idle';
    const tradeMatchResult = useMemo(() => {
        if (!isSignedInVisitor || !storesHydrated) {
            return computeBinderTradeMatches([], [], []);
        }
        return computeBinderTradeMatches(
            slots,
            viewerCollectionEntries,
            viewerWishlistItems
        );
    }, [isSignedInVisitor, storesHydrated, slots, viewerCollectionEntries, viewerWishlistItems]);

    const tradeMatchMessages = useMemo(() => {
        const lines: string[] = [];
        if (tradeMatchResult.wantMatchCount > 0) {
            lines.push(
                `@${owner.displayUsername} has ${tradeMatchResult.wantMatchCount} ${
                    tradeMatchResult.wantMatchCount === 1 ? 'card' : 'cards'
                } from your Wishlist marked For Trade / Sale.`
            );
        }
        if (tradeMatchResult.haveMatchCount > 0) {
            lines.push(
                tradeMatchResult.haveMatchCount === 1
                    ? 'You have 1 card marked For Trade / Sale for a Chase Slot in this binder.'
                    : `You have ${tradeMatchResult.haveMatchCount} cards marked For Trade / Sale for Chase Slots in this binder.`
            );
        }
        return lines;
    }, [tradeMatchResult, owner.displayUsername]);

    const effectiveMatchesOnly = matchesOnly && tradeMatchResult.totalMatchedSlotCount > 0;
    const hasActiveFilter = availabilityFilter !== 'ALL' || effectiveMatchesOnly;

    const matchingSlots = useMemo(() => {
        return slots.filter((slot) => {
            if (effectiveMatchesOnly) {
                const isMatch =
                    tradeMatchResult.wantMatchesBySlotId.has(slot.id) ||
                    tradeMatchResult.haveMatchesBySlotId.has(slot.id);
                if (!isMatch) return false;
            }
            if (availabilityFilter !== 'ALL') {
                if (slot.isChase) return false;
                const targetStatus =
                    availabilityFilter === 'FOR_TRADE'
                        ? TradeStatus.FOR_TRADE
                        : TradeStatus.FOR_SALE;
                if (!matchesAvailabilityFilter(slot.tradeStatus, targetStatus)) return false;
            }
            return true;
        });
    }, [slots, effectiveMatchesOnly, availabilityFilter, tradeMatchResult]);

    const matchingSlotIds = useMemo(
        () => new Set(matchingSlots.map((s) => s.id)),
        [matchingSlots]
    );

    const effectiveViewMode: PublicBinderViewMode =
        !isDesktop && viewMode === 'spread' ? 'single' : viewMode;
    const isTwoPageSpread = isDesktop && effectiveViewMode === 'spread';
    const isPageView = effectiveViewMode === 'spread' || effectiveViewMode === 'single';

    const minPages = isTwoPageSpread ? 2 : 1;
    const rawPages = getBinderPageCount(slots, binder.cols, binder.rows, 0, minPages);
    const displayTotalPages = isTwoPageSpread ? Math.ceil(rawPages / 2) * 2 : rawPages;
    const pageStep = isTwoPageSpread ? 2 : 1;
    const maxStartPage = isTwoPageSpread
        ? Math.max(0, displayTotalPages - 2)
        : Math.max(0, displayTotalPages - 1);
    const safeStartPage = isTwoPageSpread
        ? Math.min(Math.floor(currentPage / 2) * 2, maxStartPage)
        : Math.min(currentPage, Math.max(0, displayTotalPages - 1));
    const rightPageIndex = safeStartPage + 1;
    const isOnLastPage = safeStartPage >= maxStartPage;

    const matchingPageIndices = useMemo(() => {
        if (!hasActiveFilter) return [];
        const pages = new Set<number>();
        for (const slot of matchingSlots) {
            const { page } = getSlotCoordinates(slot.slotIndex, binder.cols, binder.rows);
            const start = isTwoPageSpread ? Math.floor(page / 2) * 2 : page;
            pages.add(start);
        }
        return Array.from(pages).sort((a, b) => a - b);
    }, [hasActiveFilter, matchingSlots, binder.cols, binder.rows, isTwoPageSpread]);

    const openFromCover = useCallback(() => {
        setViewMode(isDesktop ? 'spread' : 'single');
        setCurrentPage(0);
    }, [isDesktop]);

    const handlePrevFromPage = useCallback(() => {
        if (safeStartPage === 0) {
            setViewMode('cover');
        } else {
            setCurrentPage((p) => Math.max(0, p - pageStep));
        }
    }, [safeStartPage, pageStep]);

    // Keyboard ArrowLeft / ArrowRight navigation (including Page 0 Cover <-> Page 1)
    useEffect(() => {
        if (!isPageView && effectiveViewMode !== 'cover') return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
            if (selectedSlotId || forkDialogOpen || wishlistDialogOpen || claimUsernameOpen) return;
            if (
                document.querySelector(
                    '[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"]'
                )
            ) {
                return;
            }
            const target = e.target;
            if (
                target instanceof HTMLElement &&
                (target.isContentEditable ||
                    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
            ) {
                return;
            }

            if (effectiveViewMode === 'cover') {
                if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    openFromCover();
                }
                return;
            }

            if (e.key === 'ArrowLeft') {
                e.preventDefault();
                handlePrevFromPage();
            } else if (e.key === 'ArrowRight' && safeStartPage < maxStartPage) {
                e.preventDefault();
                setCurrentPage((p) => Math.min(maxStartPage, p + pageStep));
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [
        isPageView,
        effectiveViewMode,
        selectedSlotId,
        forkDialogOpen,
        wishlistDialogOpen,
        claimUsernameOpen,
        openFromCover,
        handlePrevFromPage,
        safeStartPage,
        maxStartPage,
        pageStep
    ]);

    const commitPageInput = () => {
        if (pageInputDraft === null) return;
        const parsed = Number.parseInt(pageInputDraft, 10);
        if (Number.isFinite(parsed)) {
            const clamped = Math.min(displayTotalPages, Math.max(1, parsed));
            const targetStart = isTwoPageSpread
                ? Math.min(Math.floor((clamped - 1) / 2) * 2, maxStartPage)
                : Math.min(clamped - 1, maxStartPage);
            setCurrentPage(targetStart);
        }
        setPageInputDraft(null);
    };

    const handleShare = async () => {
        const shareUrl =
            typeof window !== 'undefined'
                ? `${window.location.origin}/u/${encodedUsername}/${encodedSlug}`
                : `https://www.cardledger.io/u/${encodedUsername}/${encodedSlug}`;

        // Quietly warm the R2-cached OG image if this binder is publicly visible
        if (
            typeof window !== 'undefined' &&
            data.isProfilePublic &&
            binder.visibility === BinderVisibility.PUBLIC
        ) {
            void fetch(`/api/og/binder/${encodeURIComponent(binder.id)}`, {
                method: 'GET',
                cache: 'no-store'
            }).catch(() => {});
        }

        try {
            await navigator.clipboard.writeText(shareUrl);
            toast.success('Binder link copied');
        } catch {
            toast.error('Could not copy link');
        }
    };

    const handleForkToBinder = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!viewerUserId || isForking) return;
        const trimmedName = forkName.trim() || binder.name;
        setIsForking(true);
        try {
            const result = await trpcClient.binder.forkPublicBinder.mutate({
                username: owner.username,
                binderSlug: binder.slug,
                name: trimmedName,
                visibility: forkVisibility
            });
            await useBinderStore.getState().initialize(viewerUserId);
            setForkDialogOpen(false);
            toast.success(
                `Forked "${result.binder.name}" with ${result.entryCount} chase ${
                    result.entryCount === 1 ? 'slot' : 'slots'
                }`
            );
            router.push(`/dashboard/binders/${encodeURIComponent(result.binder.id)}`);
        } catch (error: unknown) {
            const message =
                (error as { message?: string })?.message || 'Could not fork binder.';
            toast.error(message);
        } finally {
            setIsForking(false);
        }
    };

    const handleImportToWishlist = async () => {
        if (!viewerUserId || isImportingWishlist) return;
        setIsImportingWishlist(true);
        try {
            const result = await trpcClient.wishlist.importFromPublicBinder.mutate({
                username: owner.username,
                binderSlug: binder.slug,
                includeOwned: includeOwnedInWishlist
            });
            await useWishlistStore.getState().initialize(viewerUserId);
            setWishlistDialogOpen(false);

            if (result.addedCount === 0) {
                if (result.skippedOwnedCount > 0 && result.skippedWishlistedCount === 0) {
                    toast.info('You already own all cards from this binder.');
                } else if (result.skippedCount > 0) {
                    toast.info(
                        'All eligible cards from this binder are already owned or on your Wishlist.'
                    );
                } else {
                    toast.info('This binder has no cards to import.');
                }
            } else {
                const skipParts: string[] = [];
                if (result.skippedOwnedCount > 0) {
                    skipParts.push(`${result.skippedOwnedCount} owned`);
                }
                if (result.skippedWishlistedCount > 0) {
                    skipParts.push(`${result.skippedWishlistedCount} already wishlisted`);
                }
                const skippedNote =
                    skipParts.length > 0 ? ` (skipped ${skipParts.join(', ')})` : '';
                toast.success(
                    `Added ${result.addedCount} ${result.addedCount === 1 ? 'card' : 'cards'} to your Wishlist${skippedNote}`,
                    {
                        action: {
                            label: 'View Wishlist',
                            onClick: () => router.push('/dashboard/wishlist')
                        }
                    }
                );
            }
        } catch (error: unknown) {
            const message =
                (error as { message?: string })?.message || 'Could not import cards to wishlist.';
            toast.error(message);
        } finally {
            setIsImportingWishlist(false);
        }
    };

    const selectedSlot = selectedSlotId ? (slotById.get(selectedSlotId) ?? null) : null;
    const selectedDetailItem = selectedSlot
        ? toDetailItem(selectedSlot, binder.cols, binder.rows)
        : null;
    const selectedTradeMatch: CollectionEntryDetailTradeMatch | null = useMemo(() => {
        if (!selectedSlot) return null;
        const want = tradeMatchResult.wantMatchesBySlotId.get(selectedSlot.id);
        if (want) {
            return {
                kind: 'want',
                quality: want.quality,
                label:
                    want.quality === 'exact'
                        ? 'On your Wishlist · Exact match'
                        : 'On your Wishlist'
            };
        }
        const have = tradeMatchResult.haveMatchesBySlotId.get(selectedSlot.id);
        if (have) {
            const count = have.forTradeOrSaleCount;
            return {
                kind: 'have',
                quality: have.quality,
                label: `You have ${count} ${count === 1 ? 'copy' : 'copies'} marked For Trade / Sale`
            };
        }
        return null;
    }, [selectedSlot, tradeMatchResult]);

    const isPublicBinder = binder.visibility === BinderVisibility.PUBLIC;
    const hasForTradeOrSaleCards = useMemo(
        () => slots.some((s) => !s.isChase && s.tradeStatus !== TradeStatus.NONE),
        [slots]
    );

    const metadataStrip = (
        <div className='flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground tabular-nums'>
            <Link
                href={profileHref}
                className='inline-flex items-center gap-1.5 font-medium text-foreground hover:underline'
            >
                <UserAvatar
                    name={owner.name}
                    username={owner.displayUsername}
                    image={owner.avatar.oauthImage}
                    avatarCardId={owner.avatar.avatarCardId}
                    avatarImageKey={owner.avatar.avatarImageKey}
                    avatarCrop={owner.avatar.avatarCrop}
                    sizeClass='h-5 w-5'
                    sizes='40px'
                />
                <span>by @{owner.displayUsername}</span>
            </Link>
            {createdLabel && (
                <>
                    <span aria-hidden='true'>·</span>
                    <span>Created {createdLabel}</span>
                </>
            )}
            <span aria-hidden='true'>·</span>
            <span>
                <strong className='text-foreground'>{summary.ownedCount}</strong> owned
            </span>
            {summary.chaseCount > 0 && (
                <span>
                    <strong className='text-foreground'>{summary.chaseCount}</strong> chase (
                    {summary.completionPercent}%)
                </span>
            )}
            {summary.totalMarketValue !== null && (
                <span>
                    Value:{' '}
                    <strong className='text-foreground'>
                        {formatPrice(summary.totalMarketValue)}
                    </strong>
                    {summary.unpricedGradedCount > 0
                        ? ` (+ ${summary.unpricedGradedCount} unpriced)`
                        : ''}
                </span>
            )}
        </div>
    );

    const viewModeToggle = (
        <div
            role='group'
            aria-label='Binder view mode'
            className='inline-flex items-center rounded-lg border border-border bg-background p-0.5'
        >
            <button
                type='button'
                aria-pressed={effectiveViewMode === 'cover'}
                onClick={() => setViewMode('cover')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    effectiveViewMode === 'cover'
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:text-foreground'
                }`}
            >
                <SquareLibrary className='h-3.5 w-3.5' aria-hidden='true' />
                <span>Cover</span>
            </button>
            {isDesktop && (
                <button
                    type='button'
                    aria-pressed={effectiveViewMode === 'spread'}
                    onClick={() => setViewMode('spread')}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        effectiveViewMode === 'spread'
                            ? 'bg-primary text-primary-foreground'
                            : 'text-muted-foreground hover:text-foreground'
                    }`}
                >
                    <BookOpen className='h-3.5 w-3.5' aria-hidden='true' />
                    <span>Spread</span>
                </button>
            )}
            <button
                type='button'
                aria-pressed={effectiveViewMode === 'single'}
                onClick={() => setViewMode('single')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    effectiveViewMode === 'single'
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:text-foreground'
                }`}
            >
                <RectangleVertical className='h-3.5 w-3.5' aria-hidden='true' />
                <span>Page</span>
            </button>
            <button
                type='button'
                aria-pressed={effectiveViewMode === 'grid'}
                onClick={() => setViewMode('grid')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    effectiveViewMode === 'grid'
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:text-foreground'
                }`}
            >
                <LayoutGrid className='h-3.5 w-3.5' aria-hidden='true' />
                <span>Grid</span>
            </button>
            <button
                type='button'
                aria-pressed={effectiveViewMode === 'list'}
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    effectiveViewMode === 'list'
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:text-foreground'
                }`}
            >
                <List className='h-3.5 w-3.5' aria-hidden='true' />
                <span>List</span>
            </button>
        </div>
    );

    const jumpToNextMatchPage = () => {
        if (matchingPageIndices.length === 0) return;
        const next = matchingPageIndices.find((p) => p > safeStartPage) ?? matchingPageIndices[0];
        setCurrentPage(next);
    };

    return (
        <main className='mx-auto max-w-7xl space-y-3 px-4 pb-16 pt-4 lg:px-8'>
            {/* Owner-only private preview notice */}
            {data.isOwner && (!data.isProfilePublic || !isPublicBinder) && (
                <div className='flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-700 dark:text-amber-300'>
                    <div className='flex items-center gap-2'>
                        <Lock className='h-4 w-4 shrink-0' aria-hidden='true' />
                        <span>
                            {!data.isProfilePublic
                                ? 'Your profile is Private — only you can see this binder preview.'
                                : 'This binder is Private — only you can see this preview.'}
                        </span>
                    </div>
                    <Link
                        href={
                            !data.isProfilePublic
                                ? '/settings'
                                : `/dashboard/binders/${encodeURIComponent(binder.id)}`
                        }
                        className='font-semibold hover:underline'
                    >
                        {!data.isProfilePublic ? 'Account privacy' : 'Change visibility'}
                    </Link>
                </div>
            )}

            {/* Standalone Compact Binder Header */}
            <header className='flex flex-col gap-2.5 rounded-xl border border-border bg-card px-3.5 py-3 shadow-sm'>
                <div className='flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between'>
                    <div className='flex min-w-0 items-start gap-2.5'>
                        <Button
                            asChild
                            variant='outline'
                            size='icon'
                            className='mt-0.5 h-8 w-8 shrink-0 bg-background text-muted-foreground hover:text-foreground'
                        >
                            <Link
                                href={`${profileHref}/binders`}
                                aria-label={`Back to @${owner.displayUsername}'s binders`}
                            >
                                <ArrowLeft className='h-4 w-4' aria-hidden='true' />
                            </Link>
                        </Button>

                        <div className='min-w-0 flex-1 space-y-1'>
                            <div className='flex flex-wrap items-center gap-2'>
                                <span
                                    aria-hidden='true'
                                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${colorStyle.dotBg}`}
                                />
                                <h1 className='truncate text-lg font-bold tracking-tight text-foreground sm:text-xl'>
                                    {binder.name}
                                </h1>
                                <span className='rounded border border-border bg-muted/60 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground'>
                                    {binder.cols}×{binder.rows}
                                </span>
                                {data.isOwner && (
                                    <span className='inline-flex items-center gap-1 rounded border border-border bg-muted/50 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground'>
                                        {isPublicBinder ? (
                                            <Globe
                                                className='h-3 w-3 text-emerald-500'
                                                aria-hidden='true'
                                            />
                                        ) : (
                                            <Lock className='h-3 w-3' aria-hidden='true' />
                                        )}
                                        {isPublicBinder ? 'Public' : 'Private'}
                                    </span>
                                )}
                            </div>
                            {metadataStrip}
                            {binder.description && (
                                <p className='max-w-3xl text-xs leading-relaxed text-muted-foreground'>
                                    {binder.description}
                                </p>
                            )}
                        </div>
                    </div>

                    {/* Right actions: Share, Copy/Fork, Owner Edit */}
                    <div className='flex flex-wrap items-center gap-2 lg:shrink-0'>
                        <Button
                            type='button'
                            variant='outline'
                            size='sm'
                            onClick={() => void handleShare()}
                            className='h-8 gap-1.5 text-xs'
                        >
                            <Share2 className='h-3.5 w-3.5' aria-hidden='true' />
                            <span>Share</span>
                        </Button>

                        {viewerUserId ? (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        type='button'
                                        variant='outline'
                                        size='sm'
                                        disabled={isImportingWishlist || isForking}
                                        className='h-8 gap-1.5 text-xs'
                                    >
                                        {isImportingWishlist || isForking ? (
                                            <Loader2
                                                className='h-3.5 w-3.5 animate-spin'
                                                aria-hidden='true'
                                            />
                                        ) : (
                                            <Copy className='h-3.5 w-3.5' aria-hidden='true' />
                                        )}
                                        <span>Copy / Fork</span>
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align='end' className='w-64'>
                                    <DropdownMenuItem
                                        onSelect={() => {
                                            setForkName(binder.name);
                                            setForkVisibility(defaultForkVisibility);
                                            setForkDialogOpen(true);
                                        }}
                                        className='flex cursor-pointer flex-col items-start gap-0.5 py-2'
                                    >
                                        <span className='flex items-center gap-1.5 font-medium'>
                                            <BookOpen className='h-3.5 w-3.5' aria-hidden='true' />
                                            Fork as Chase Binder
                                        </span>
                                        <span className='text-[11px] text-muted-foreground'>
                                            Clone layout &amp; exact card specs into a new binder
                                        </span>
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                        disabled={slots.length === 0 || isImportingWishlist}
                                        onSelect={() => {
                                            setIncludeOwnedInWishlist(false);
                                            setWishlistDialogOpen(true);
                                        }}
                                        className='flex cursor-pointer flex-col items-start gap-0.5 py-2'
                                    >
                                        <span className='flex items-center gap-1.5 font-medium'>
                                            <BookmarkPlus
                                                className='h-3.5 w-3.5'
                                                aria-hidden='true'
                                            />
                                            Add unowned cards to Wishlist
                                        </span>
                                        <span className='text-[11px] text-muted-foreground'>
                                            Review &amp; skip cards you already own
                                        </span>
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        ) : (
                            <Button
                                asChild
                                variant='outline'
                                size='sm'
                                className='h-8 gap-1.5 text-xs'
                            >
                                <Link href={buildSignInHref(binderHref)}>
                                    <Copy className='h-3.5 w-3.5' aria-hidden='true' />
                                    <span>Sign in to fork</span>
                                </Link>
                            </Button>
                        )}

                        {data.isOwner && (
                            <Button asChild size='sm' className='h-8 gap-1.5 text-xs'>
                                <Link href={`/dashboard/binders/${encodeURIComponent(binder.id)}`}>
                                    <Pencil className='h-3.5 w-3.5' aria-hidden='true' />
                                    <span>Edit binder</span>
                                </Link>
                            </Button>
                        )}
                    </div>
                </div>

                {/* Viewer Toolbar: View Modes + FT/FS Filters */}
                <div className='flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5'>
                    {viewModeToggle}

                    <div className='flex flex-wrap items-center gap-1.5'>
                        {hasForTradeOrSaleCards && (
                            <div
                                role='group'
                                aria-label='Filter cards by availability'
                                className='inline-flex items-center rounded-full border border-border bg-muted/40 p-0.5'
                            >
                                {(
                                    [
                                        { label: 'All', value: 'ALL' },
                                        { label: 'For Trade', value: 'FOR_TRADE' },
                                        { label: 'For Sale', value: 'FOR_SALE' }
                                    ] as const
                                ).map((opt) => {
                                    const active = availabilityFilter === opt.value;
                                    return (
                                        <button
                                            key={opt.value}
                                            type='button'
                                            aria-pressed={active}
                                            onClick={() => setAvailabilityFilter(opt.value)}
                                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors ${
                                                active
                                                    ? 'bg-card text-foreground shadow-sm'
                                                    : 'text-muted-foreground hover:text-foreground'
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        {hasActiveFilter && isPageView && matchingPageIndices.length > 0 && (
                            <Button
                                type='button'
                                variant='outline'
                                size='sm'
                                onClick={jumpToNextMatchPage}
                                className='h-7 gap-1 px-2 text-[11px]'
                            >
                                <span>
                                    {matchingSlots.length}{' '}
                                    {matchingSlots.length === 1 ? 'match' : 'matches'} · Jump
                                </span>
                                <ChevronRight className='h-3 w-3' aria-hidden='true' />
                            </Button>
                        )}
                    </div>
                </div>
            </header>

            {/* Zero-Query Client-Side Trade Match Banner */}
            {isSignedInVisitor && tradeMatchResult.totalMatchedSlotCount > 0 && (
                <TradeMatchBanner
                    messages={tradeMatchMessages}
                    matchCount={tradeMatchResult.totalMatchedSlotCount}
                    matchesOnly={effectiveMatchesOnly}
                    onToggleMatchesOnly={() => setMatchesOnly((prev) => !prev)}
                />
            )}

            {/* Main View Body */}
            {effectiveViewMode === 'cover' ? (
                <div className='py-4'>
                    <PublicBinderCoverCard data={data} onOpenBinder={openFromCover} />
                </div>
            ) : isPageView ? (
                <div
                    className={
                        isDesktop && effectiveViewMode === 'single'
                            ? 'mx-auto w-full max-w-[680px] space-y-2.5'
                            : 'space-y-2.5'
                    }
                >
                    <div className='flex items-stretch gap-1.5 lg:gap-2'>
                        {/* Left page-turn rail (flips to Page 0 Cover when on Page 1) */}
                        <button
                            type='button'
                            aria-label={safeStartPage === 0 ? 'View closed cover' : 'Previous page'}
                            onClick={handlePrevFromPage}
                            className='hidden w-8 shrink-0 items-center justify-center self-stretch rounded-xl border border-border bg-card text-muted-foreground transition-colors hover:border-foreground/40 hover:bg-accent/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex lg:w-9'
                        >
                            <ChevronLeft className='h-5 w-5' aria-hidden='true' />
                        </button>

                        {/* Open Binder Spread / Single Page */}
                        <div className='flex min-w-0 flex-1 overflow-hidden rounded-xl border border-border bg-card shadow-sm'>
                            <div
                                aria-hidden='true'
                                className={`w-1 shrink-0 ${colorStyle.spineBg}`}
                            />

                            <div className='flex min-w-0 flex-1 items-stretch gap-2 p-2 sm:p-2.5 lg:gap-3 lg:p-3'>
                                <PublicBinderPageGrid
                                    pageIndex={safeStartPage}
                                    cols={binder.cols}
                                    rows={binder.rows}
                                    slots={resolvedSlots}
                                    activeFilter={hasActiveFilter}
                                    matchingSlotIds={matchingSlotIds}
                                    wantMatches={tradeMatchResult.wantMatchesBySlotId}
                                    haveMatches={tradeMatchResult.haveMatchesBySlotId}
                                    onSelectSlot={setSelectedSlotId}
                                />

                                {isTwoPageSpread && (
                                    <>
                                        <div
                                            aria-hidden='true'
                                            className='hidden w-px shrink-0 bg-gradient-to-b from-transparent via-border to-transparent lg:block'
                                        />
                                        <PublicBinderPageGrid
                                            pageIndex={rightPageIndex}
                                            cols={binder.cols}
                                            rows={binder.rows}
                                            slots={resolvedSlots}
                                            activeFilter={hasActiveFilter}
                                            matchingSlotIds={matchingSlotIds}
                                            wantMatches={tradeMatchResult.wantMatchesBySlotId}
                                            haveMatches={tradeMatchResult.haveMatchesBySlotId}
                                            onSelectSlot={setSelectedSlotId}
                                        />
                                    </>
                                )}
                            </div>

                            <div
                                aria-hidden='true'
                                className={`w-1 shrink-0 ${colorStyle.spineBg}`}
                            />
                        </div>

                        {/* Right page-turn rail */}
                        <button
                            type='button'
                            aria-label='Next page'
                            disabled={isOnLastPage}
                            onClick={() =>
                                setCurrentPage((p) => Math.min(maxStartPage, p + pageStep))
                            }
                            className={`hidden w-8 shrink-0 items-center justify-center self-stretch rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex lg:w-9 ${
                                isOnLastPage
                                    ? 'cursor-not-allowed border-border/60 bg-card/50 text-muted-foreground/35'
                                    : 'border-border bg-card text-muted-foreground hover:border-foreground/40 hover:bg-accent/50 hover:text-foreground'
                            }`}
                        >
                            <ChevronRight className='h-5 w-5' aria-hidden='true' />
                        </button>
                    </div>

                    {/* Pagination Footer */}
                    <nav
                        aria-label='Binder pages'
                        className='flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs shadow-sm'
                    >
                        <Button
                            type='button'
                            variant='outline'
                            size='sm'
                            onClick={() => setViewMode('cover')}
                            className='h-8 gap-1 px-2 text-xs'
                        >
                            <SquareLibrary className='h-3.5 w-3.5' aria-hidden='true' />
                            <span>Cover</span>
                        </Button>

                        <Button
                            type='button'
                            variant='outline'
                            size='icon'
                            aria-label='First page'
                            disabled={safeStartPage === 0}
                            onClick={() => setCurrentPage(0)}
                            className='h-8 w-8 shrink-0'
                        >
                            <ChevronsLeft className='h-3.5 w-3.5' aria-hidden='true' />
                        </Button>

                        <Button
                            type='button'
                            variant='outline'
                            size='icon'
                            aria-label={safeStartPage === 0 ? 'View closed cover' : 'Previous page'}
                            onClick={handlePrevFromPage}
                            className='h-8 w-8 shrink-0'
                        >
                            <ChevronLeft className='h-3.5 w-3.5' aria-hidden='true' />
                        </Button>

                        <div className='flex items-center gap-1.5 px-1'>
                            <span className='text-muted-foreground'>Page</span>
                            <Input
                                type='text'
                                inputMode='numeric'
                                pattern='[0-9]*'
                                aria-label='Go to page'
                                value={pageInputDraft ?? String(safeStartPage + 1)}
                                onFocus={(e) => {
                                    setPageInputDraft(String(safeStartPage + 1));
                                    e.currentTarget.select();
                                }}
                                onChange={(e) =>
                                    setPageInputDraft(e.target.value.replace(/[^0-9]/g, ''))
                                }
                                onBlur={commitPageInput}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        commitPageInput();
                                        e.currentTarget.blur();
                                    } else if (e.key === 'Escape') {
                                        e.preventDefault();
                                        setPageInputDraft(null);
                                        e.currentTarget.blur();
                                    }
                                }}
                                className='h-8 w-11 bg-background px-1.5 text-center text-xs font-medium tabular-nums'
                            />
                            <span className='whitespace-nowrap tabular-nums text-muted-foreground'>
                                of {displayTotalPages}
                            </span>
                        </div>

                        <Button
                            type='button'
                            variant='outline'
                            size='icon'
                            aria-label='Next page'
                            disabled={isOnLastPage}
                            onClick={() =>
                                setCurrentPage((p) => Math.min(maxStartPage, p + pageStep))
                            }
                            className='h-8 w-8 shrink-0'
                        >
                            <ChevronRight className='h-3.5 w-3.5' aria-hidden='true' />
                        </Button>

                        <Button
                            type='button'
                            variant='outline'
                            size='icon'
                            aria-label='Last page'
                            disabled={isOnLastPage}
                            onClick={() => setCurrentPage(maxStartPage)}
                            className='h-8 w-8 shrink-0'
                        >
                            <ChevronsRight className='h-3.5 w-3.5' aria-hidden='true' />
                        </Button>
                    </nav>
                </div>
            ) : effectiveViewMode === 'grid' ? (
                /* Viewer-Only Compact Grid Scanning View */
                matchingSlots.length === 0 ? (
                    <div className='rounded-xl border border-dashed border-border bg-card/40 px-6 py-12 text-center text-sm text-muted-foreground'>
                        {slots.length === 0
                            ? 'This binder is empty.'
                            : 'No cards in this binder match your current filter.'}
                    </div>
                ) : (
                    <div
                        data-testid='public-binder-compact-grid'
                        className='grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5'
                    >
                        {matchingSlots.map((slot) => {
                            const isGraded =
                                !slot.isChase &&
                                slot.condition === CardCondition.graded &&
                                slot.gradingCompany &&
                                slot.grade;
                            const wantMatch = tradeMatchResult.wantMatchesBySlotId.get(slot.id);
                            const haveMatch = tradeMatchResult.haveMatchesBySlotId.get(slot.id);

                            return (
                                <button
                                    key={slot.id}
                                    type='button'
                                    onClick={() => setSelectedSlotId(slot.id)}
                                    className='group flex flex-col overflow-hidden rounded-xl border border-border bg-card text-left shadow-sm transition-colors hover:border-foreground/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                                >
                                    <div className='relative aspect-[2.5/3.5] w-full overflow-hidden bg-muted'>
                                        <ResilientImage
                                            loader={r2ImageLoader}
                                            src={slot.imageKey}
                                            alt={slot.cardName}
                                            fill
                                            sizes='220px'
                                            className={`object-cover ${
                                                slot.isChase ? 'opacity-65 grayscale-[55%]' : ''
                                            }`}
                                        />
                                        {!slot.isChase && slot.tradeStatus !== TradeStatus.NONE && (
                                            <span
                                                className={`absolute left-1.5 top-1.5 rounded border px-1.5 py-0.5 text-[10px] font-semibold leading-none backdrop-blur-sm ${getTradeStatusOverlayClasses(slot.tradeStatus)}`}
                                            >
                                                {TRADE_STATUS_BADGE_LABELS[slot.tradeStatus]}
                                            </span>
                                        )}
                                        {slot.isChase && (
                                            <span className='absolute left-1.5 top-1.5 rounded border border-white/25 bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-100'>
                                                Chase
                                            </span>
                                        )}
                                    </div>

                                    <div className='flex flex-1 flex-col gap-1 p-2.5 text-xs'>
                                        <p className='truncate font-semibold text-foreground group-hover:underline'>
                                            {slot.cardName}
                                        </p>
                                        <p className='truncate text-[11px] text-muted-foreground'>
                                            {slot.setName} #{slot.cardNumber}
                                        </p>
                                        <div className='flex flex-wrap items-center gap-1 pt-0.5'>
                                            {slot.isChase ? (
                                                <span className='rounded border border-border bg-muted/50 px-1.5 py-0.5 text-[10px] text-muted-foreground'>
                                                    {formatWishlistSpecLabel({
                                                        desiredVariant: slot.variant,
                                                        desiredCondition: slot.condition,
                                                        desiredGradingCompany: slot.gradingCompany,
                                                        desiredGrade: slot.grade
                                                    })}
                                                </span>
                                            ) : (
                                                <>
                                                    {slot.variant && (
                                                        <span className='rounded border border-border bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium text-foreground'>
                                                            {VARIANT_SHORT_LABELS[slot.variant]}
                                                        </span>
                                                    )}
                                                    {isGraded && (
                                                        <span
                                                            className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${getGradePillClassName(slot.gradingCompany!, slot.grade!)}`}
                                                        >
                                                            {formatGradeBadge(
                                                                slot.gradingCompany!,
                                                                slot.grade!
                                                            )}
                                                        </span>
                                                    )}
                                                </>
                                            )}
                                        </div>

                                        {(wantMatch || haveMatch) && (
                                            <div className='pt-0.5'>
                                                {wantMatch ? (
                                                    <TradeMatchBadge
                                                        kind='want'
                                                        quality={wantMatch.quality}
                                                        compact
                                                    />
                                                ) : haveMatch ? (
                                                    <TradeMatchBadge
                                                        kind='have'
                                                        quality={haveMatch.quality}
                                                        ownedCount={haveMatch.ownedCount}
                                                        forTradeOrSaleCount={
                                                            haveMatch.forTradeOrSaleCount
                                                        }
                                                        compact
                                                    />
                                                ) : null}
                                            </div>
                                        )}

                                        {(slot.askingPrice !== null ||
                                            (!binder.hidePrices && slot.marketPrice !== null)) && (
                                            <div className='mt-auto flex items-baseline justify-between gap-1 border-t border-border/60 pt-1.5 text-[11px] tabular-nums'>
                                                {slot.askingPrice !== null ? (
                                                    <span className='font-semibold text-foreground'>
                                                        Ask {formatPrice(slot.askingPrice)}
                                                    </span>
                                                ) : (
                                                    <span className='text-muted-foreground'>
                                                        Market
                                                    </span>
                                                )}
                                                {!binder.hidePrices && slot.marketPrice !== null && (
                                                    <span className='font-semibold text-foreground'>
                                                        {formatPrice(slot.marketPrice)}
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                )
            ) : (
                /* Compact List View */
                <div className='overflow-hidden rounded-xl border border-border bg-card shadow-sm'>
                    {matchingSlots.length === 0 ? (
                        <div className='flex h-40 flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground'>
                            <p>
                                {slots.length === 0
                                    ? 'This binder is empty.'
                                    : 'No cards in this binder match your current filter.'}
                            </p>
                        </div>
                    ) : (
                        <div className='divide-y divide-border'>
                            {matchingSlots.map((slot) => {
                                const coords = getSlotCoordinates(
                                    slot.slotIndex,
                                    binder.cols,
                                    binder.rows
                                );
                                const isGraded =
                                    !slot.isChase &&
                                    slot.condition === CardCondition.graded &&
                                    slot.gradingCompany &&
                                    slot.grade;
                                const wantMatch =
                                    tradeMatchResult.wantMatchesBySlotId.get(slot.id);
                                const haveMatch =
                                    tradeMatchResult.haveMatchesBySlotId.get(slot.id);

                                return (
                                    <button
                                        key={slot.id}
                                        type='button'
                                        onClick={() => setSelectedSlotId(slot.id)}
                                        className='flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-accent/50'
                                    >
                                        <div className='relative aspect-[2.5/3.5] w-9 shrink-0 overflow-hidden rounded border border-border bg-muted'>
                                            <ResilientImage
                                                loader={r2ImageLoader}
                                                src={slot.imageKey}
                                                alt={slot.cardName}
                                                fill
                                                sizes='40px'
                                                className={`object-cover ${
                                                    slot.isChase
                                                        ? 'opacity-65 grayscale-[55%]'
                                                        : ''
                                                }`}
                                            />
                                        </div>

                                        <div className='min-w-0 flex-1'>
                                            <p className='truncate text-sm font-medium text-foreground'>
                                                {slot.cardName}
                                            </p>
                                            <p className='truncate text-xs tabular-nums text-muted-foreground'>
                                                Page {coords.page + 1} · #{coords.posInPage + 1} ·{' '}
                                                {slot.setName}
                                            </p>
                                        </div>

                                        <div className='flex shrink-0 flex-wrap items-center justify-end gap-1.5 text-xs'>
                                            {wantMatch && (
                                                <TradeMatchBadge
                                                    kind='want'
                                                    quality={wantMatch.quality}
                                                    compact
                                                />
                                            )}
                                            {haveMatch && (
                                                <TradeMatchBadge
                                                    kind='have'
                                                    quality={haveMatch.quality}
                                                    ownedCount={haveMatch.ownedCount}
                                                    forTradeOrSaleCount={
                                                        haveMatch.forTradeOrSaleCount
                                                    }
                                                    compact
                                                />
                                            )}

                                            {slot.isChase ? (
                                                <span className='rounded border border-border bg-muted px-2 py-0.5 font-medium text-muted-foreground'>
                                                    Chase
                                                </span>
                                            ) : (
                                                <>
                                                    <span className='hidden rounded border border-border bg-muted/40 px-2 py-0.5 text-muted-foreground sm:inline-flex'>
                                                        {isGraded
                                                            ? formatGradeBadge(
                                                                  slot.gradingCompany!,
                                                                  slot.grade!
                                                              )
                                                            : slot.variant
                                                              ? VARIANT_SHORT_LABELS[slot.variant]
                                                              : 'Raw'}
                                                    </span>
                                                    {slot.tradeStatus !== TradeStatus.NONE && (
                                                        <span
                                                            className={`rounded border px-2 py-0.5 font-semibold ${getTradeStatusPillClasses(slot.tradeStatus)}`}
                                                        >
                                                            {
                                                                TRADE_STATUS_BADGE_LABELS[
                                                                    slot.tradeStatus
                                                                ]
                                                            }
                                                        </span>
                                                    )}
                                                    {slot.askingPrice !== null ? (
                                                        <span className='min-w-[68px] text-right font-semibold tabular-nums text-foreground'>
                                                            Ask {formatPrice(slot.askingPrice)}
                                                        </span>
                                                    ) : !binder.hidePrices ? (
                                                        <span className='min-w-[60px] text-right font-semibold tabular-nums text-foreground'>
                                                            {slot.marketPrice !== null
                                                                ? formatPrice(slot.marketPrice)
                                                                : '—'}
                                                        </span>
                                                    ) : null}
                                                </>
                                            )}
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* Shared Read-Only Pocket Detail Modal / Mobile Drawer (aligned with #172) */}
            <CollectionEntryDetailModal
                isOpen={Boolean(selectedDetailItem)}
                onClose={() => setSelectedSlotId(null)}
                item={selectedDetailItem}
                hideMarketPrice={binder.hidePrices}
                owner={{
                    username: owner.username,
                    displayUsername: owner.displayUsername,
                    socialHandles: owner.socialHandles
                }}
                tradeMatch={selectedTradeMatch}
                ownerAction={
                    data.isOwner ? (
                        <Button asChild variant='outline' size='sm'>
                            <Link href={`/dashboard/binders/${encodeURIComponent(binder.id)}`}>
                                Edit in binder
                            </Link>
                        </Button>
                    ) : undefined
                }
            />

            {/* Fork Public Binder Dialog */}
            <Dialog open={forkDialogOpen} onOpenChange={setForkDialogOpen}>
                <DialogContent className='sm:max-w-md'>
                    <DialogHeader>
                        <DialogTitle>Fork binder as Chase template</DialogTitle>
                        <DialogDescription>
                            Creates a {forkVisibility === BinderVisibility.PUBLIC ? 'public' : 'private'}{' '}
                            {binder.cols}×{binder.rows} binder in your account with all{' '}
                            {slots.length} {slots.length === 1 ? 'card' : 'cards'} placed in the
                            exact same pockets as Chase Slots (keeping each card&apos;s variant
                            &amp; grade).
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleForkToBinder} className='space-y-4'>
                        <div className='space-y-1.5'>
                            <Label htmlFor='fork-binder-name'>New binder name</Label>
                            <Input
                                id='fork-binder-name'
                                value={forkName}
                                onChange={(e) => setForkName(e.target.value)}
                                maxLength={80}
                                autoFocus
                                className='bg-background'
                            />
                        </div>
                        <div
                            role='group'
                            aria-labelledby='fork-visibility-group-label'
                            className='space-y-1.5'
                        >
                            <span
                                id='fork-visibility-group-label'
                                className='block text-sm font-medium leading-none'
                            >
                                Visibility
                            </span>
                            <div className='grid grid-cols-2 rounded-md border border-border bg-muted/40 p-0.5'>
                                <button
                                    type='button'
                                    aria-pressed={forkVisibility === BinderVisibility.PUBLIC}
                                    onClick={() => {
                                        if (
                                            viewerProfile !== null &&
                                            viewerProfile.username === null
                                        ) {
                                            setClaimUsernameOpen(true);
                                            return;
                                        }
                                        setForkVisibility(BinderVisibility.PUBLIC);
                                    }}
                                    className={`rounded-sm px-2 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                        forkVisibility === BinderVisibility.PUBLIC
                                            ? 'bg-card text-foreground shadow-sm'
                                            : 'text-muted-foreground hover:text-foreground'
                                    }`}
                                >
                                    Public
                                </button>
                                <button
                                    type='button'
                                    aria-pressed={forkVisibility === BinderVisibility.PRIVATE}
                                    onClick={() => setForkVisibility(BinderVisibility.PRIVATE)}
                                    className={`rounded-sm px-2 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                        forkVisibility === BinderVisibility.PRIVATE
                                            ? 'bg-card text-foreground shadow-sm'
                                            : 'text-muted-foreground hover:text-foreground'
                                    }`}
                                >
                                    Private
                                </button>
                            </div>
                        </div>
                        <DialogFooter>
                            <Button
                                type='button'
                                variant='outline'
                                onClick={() => setForkDialogOpen(false)}
                            >
                                Cancel
                            </Button>
                            <Button type='submit' disabled={isForking}>
                                {isForking && (
                                    <Loader2
                                        className='mr-2 h-4 w-4 animate-spin'
                                        aria-hidden='true'
                                    />
                                )}
                                Fork binder
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Wishlist Import Confirmation Dialog */}
            <Dialog open={wishlistDialogOpen} onOpenChange={setWishlistDialogOpen}>
                <DialogContent className='sm:max-w-md'>
                    <DialogHeader>
                        <DialogTitle>Add cards to Wishlist</DialogTitle>
                        <DialogDescription>
                            Review what will be imported from &ldquo;{binder.name}&rdquo; before
                            adding to your Wishlist.
                        </DialogDescription>
                    </DialogHeader>
                    <div className='space-y-4'>
                        <div className='space-y-1.5 rounded-lg border border-border bg-muted/30 p-3 text-xs'>
                            <div className='flex items-center justify-between text-foreground'>
                                <span>Cards to add</span>
                                <strong className='tabular-nums'>
                                    {wishlistImportPreview.toAddCount}
                                </strong>
                            </div>
                            {wishlistImportPreview.skippedOwnedCount > 0 && (
                                <div className='flex items-center justify-between text-muted-foreground'>
                                    <span>Already in your collection (skipped)</span>
                                    <span className='tabular-nums'>
                                        {wishlistImportPreview.skippedOwnedCount}
                                    </span>
                                </div>
                            )}
                            {wishlistImportPreview.skippedWishlistedCount > 0 && (
                                <div className='flex items-center justify-between text-muted-foreground'>
                                    <span>Already on your Wishlist (skipped)</span>
                                    <span className='tabular-nums'>
                                        {wishlistImportPreview.skippedWishlistedCount}
                                    </span>
                                </div>
                            )}
                            {wishlistImportPreview.toAddCount === 0 && (
                                <p className='pt-1 text-muted-foreground'>
                                    {wishlistImportPreview.skippedOwnedCount > 0
                                        ? 'You already own every remaining card in this binder.'
                                        : 'All cards from this binder are already on your Wishlist.'}
                                </p>
                            )}
                        </div>

                        <label className='flex cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-xs'>
                            <input
                                type='checkbox'
                                checked={includeOwnedInWishlist}
                                onChange={(e) => setIncludeOwnedInWishlist(e.target.checked)}
                                className='h-3.5 w-3.5 accent-primary'
                            />
                            <span>Also include cards I already own</span>
                        </label>
                    </div>
                    <DialogFooter>
                        <Button
                            type='button'
                            variant='outline'
                            onClick={() => setWishlistDialogOpen(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type='button'
                            disabled={
                                isImportingWishlist || wishlistImportPreview.toAddCount === 0
                            }
                            onClick={() => void handleImportToWishlist()}
                        >
                            {isImportingWishlist && (
                                <Loader2
                                    className='mr-2 h-4 w-4 animate-spin'
                                    aria-hidden='true'
                                />
                            )}
                            {wishlistImportPreview.toAddCount > 0
                                ? `Add ${wishlistImportPreview.toAddCount} ${
                                      wishlistImportPreview.toAddCount === 1 ? 'card' : 'cards'
                                  }`
                                : 'Nothing to add'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <ClaimUsernameModal
                isOpen={claimUsernameOpen}
                onClose={() => setClaimUsernameOpen(false)}
                title='Claim a @username to publish'
                description='Set your @username first so your public binder has a personal link under /u/username.'
                onClaimed={() => setForkVisibility(BinderVisibility.PUBLIC)}
            />
        </main>
    );
}

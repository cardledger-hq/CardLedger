import 'server-only';

import { cacheLife, cacheTag, revalidateTag } from 'next/cache';
import { prisma } from '@/src/lib/prisma';
import {
    BinderVisibility,
    CardCondition,
    CardVariant,
    GradingCompany,
    ProfileSectionVisibility,
    TradeStatus,
    WishlistIntent
} from '@/prisma/generated/enums';
import type { Decimal } from '@prisma/client/runtime/client';
import { resolveEntryMarketValue } from '@/src/shared-types/grading';
import { resolveWishlistItemMarketValue } from '@/src/shared-types/wishlist';
import {
    CardArtCrop,
    canViewProfileSection,
    normalizeCardArtCrop,
    parseStoredSocialHandles,
    SocialHandles
} from '@/src/shared-types/profile';
import {
    getPortfolioValue,
    PublicPortfolioChartPoint
} from '@/src/services/portfolioService';
import {
    mapMarketStats,
    toNullableRawPrice,
    toRoundedCurrency as toNum
} from '@/src/services/marketStatsMapper';

export function getProfileUserTag(userId: string): string {
    return `profile:user:${userId}`;
}

export function getProfileUsernameTag(username: string): string {
    return `profile:username:${username.toLowerCase()}`;
}

/**
 * Immediately expires cached public profile entries for a user (and optional
 * previous/new usernames). Wrapped in try/catch so unit tests running outside
 * Next.js request context never throw.
 */
export function revalidateUserProfileCache(
    userId: string,
    usernames?: Array<string | null | undefined>
): void {
    const tags = new Set<string>([getProfileUserTag(userId)]);
    if (usernames) {
        for (const u of usernames) {
            if (u && u.trim()) {
                tags.add(getProfileUsernameTag(u.trim()));
            }
        }
    }
    for (const tag of tags) {
        try {
            revalidateTag(tag, { expire: 0 });
        } catch {
            // Outside Next.js server request context (e.g. Vitest)
        }
    }
}

export interface PublicProfileAvatar {
    oauthImage: string | null;
    avatarCardId: string | null;
    avatarImageKey: string | null;
    avatarCrop: CardArtCrop | null;
}

export interface PublicProfileBinderCard {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    visibility: BinderVisibility;
    cols: number;
    rows: number;
    color: string | null;
    hidePrices: boolean;
    coverCardId: string | null;
    coverImageKey: string | null;
    coverCrop: CardArtCrop | null;
    previewCards: Array<{
        id: string;
        cardId: string;
        cardName: string;
        imageKey: string | null;
        isChase: boolean;
    }>;
    totalSlots: number;
    ownedCount: number;
    chaseCount: number;
    completionPercent: number | null;
    totalMarketValue: number | null;
    createdAt: string;
}

export interface PublicShowcaseCardItem {
    slotIndex: number;
    collectionEntryId: string;
    cardId: string;
    cardName: string;
    cardNumber: string;
    setName: string;
    imageKey: string | null;
    variant: CardVariant;
    condition: CardCondition;
    gradingCompany: GradingCompany | null;
    grade: string | null;
    tradeStatus: TradeStatus;
    askingPrice: number | null;
    tradeNote: string | null;
    acquiredAt: string;
    updatedAt: string;
    highlightRank: number | null;
    availableVariants: CardVariant[];
    marketValue: number | null;
}

export interface PublicTradeEntry {
    id: string;
    cardId: string;
    cardName: string;
    cardNumber: string;
    setName: string;
    imageKey: string | null;
    variant: CardVariant;
    condition: CardCondition;
    gradingCompany: GradingCompany | null;
    grade: string | null;
    tradeStatus: TradeStatus;
    askingPrice: number | null;
    tradeNote: string | null;
    marketValue: number | null;
    /** Owner-curated FT/FS ordering: null = not highlighted; lower shows first. */
    highlightRank: number | null;
    /** Last edit timestamp — surfaced as listing recency in the detail modal. */
    updatedAt: string;
    /** Total owned copies of this card (any trade status). */
    availableVariants: CardVariant[];
}

export interface PublicWishlistItem {
    id: string;
    cardId: string;
    cardName: string;
    cardNumber: string;
    setName: string;
    imageKey: string | null;
    desiredVariant: CardVariant | null;
    desiredCondition: CardCondition | null;
    desiredGradingCompany: GradingCompany | null;
    desiredGrade: string | null;
    intent: WishlistIntent;
    note: string | null;
    marketValue: number | null;
    createdAt: string;
}

export interface PublicPortfolioHolding {
    id: string;
    cardId: string;
    cardName: string;
    cardNumber: string;
    setId: string;
    setName: string;
    imageKey: string | null;
    variant: CardVariant;
    condition: CardCondition;
    gradingCompany: GradingCompany | null;
    grade: string | null;
    tradeStatus: TradeStatus;
    askingPrice: number | null;
    tradeNote: string | null;
    acquiredAt: string;
    updatedAt: string;
    highlightRank: number | null;
    availableVariants: CardVariant[];
    marketValue: number | null;
    purchasePrice?: number;
    gain?: number | null;
    gainPercent?: number | null;
}

export interface PublicPortfolioData {
    showCostBasis: boolean;
    totalMarketValue: number;
    totalCards: number;
    uniqueSetCount: number;
    rawCount: number;
    gradedCount: number;
    unpricedGradedCount: number;
    totalCostBasis?: number;
    totalProfit?: number;
    profitPercent?: number;
    history: PublicPortfolioChartPoint[];
    holdings: PublicPortfolioHolding[];
}

export interface PublicProfileLocked {
    status: 'private';
    userId: string;
    username: string;
    displayUsername: string;
    name: string | null;
    avatar: PublicProfileAvatar;
    createdAt: string;
    isOwner: false;
}

export interface PublicProfileFull {
    status: 'ok';
    userId: string;
    username: string;
    displayUsername: string;
    name: string | null;
    bio: string | null;
    socialHandles: SocialHandles;
    avatar: PublicProfileAvatar;
    createdAt: string;
    isOwner: boolean;
    isProfilePublic: boolean;
    visibility: {
        tradeList: boolean;
        wishlist: boolean;
        portfolio: boolean;
        showPortfolioCostBasis: boolean;
    };
    ownerPrivacy?: {
        wishlistVisibility: ProfileSectionVisibility;
        tradeListVisibility: ProfileSectionVisibility;
        portfolioVisibility: ProfileSectionVisibility;
        showPortfolioCostBasis: boolean;
    };
    stats: {
        publicBinderCount: number;
        tradeItemCount: number | null;
        wishlistItemCount: number | null;
        memberSince: string;
    };
    showcase: {
        featuredBinder: PublicProfileBinderCard | null;
        featuredBinderIsPrivate: boolean;
        ownerPrivateFeaturedBinder?: {
            id: string;
            name: string;
        } | null;
        spotlightCards: PublicShowcaseCardItem[];
    };
    binders: PublicProfileBinderCard[];
    tradeItems: PublicTradeEntry[];
    wishlistItems: PublicWishlistItem[];
    portfolio: PublicPortfolioData | null;
    ogImages?: {
        profileImageKey: string | null;
        wishlistImageKey: string | null;
    };
}

export type PublicProfileData = PublicProfileLocked | PublicProfileFull;

const PROFILE_USER_SELECT = {
    id: true,
    username: true,
    displayUsername: true,
    name: true,
    image: true,
    createdAt: true,
    bio: true,
    socialHandles: true,
    isProfilePublic: true,
    wishlistVisibility: true,
    tradeListVisibility: true,
    portfolioVisibility: true,
    showPortfolioCostBasis: true,
    avatarCardId: true,
    avatarCrop: true,
    avatarCard: {
        select: {
            imageKey: true
        }
    },
    showcaseBinderId: true
} as const;

type SelectedProfileUser = {
    id: string;
    username: string | null;
    displayUsername: string | null;
    name: string | null;
    image: string | null;
    createdAt: Date;
    bio: string | null;
    socialHandles: unknown;
    isProfilePublic: boolean;
    wishlistVisibility: ProfileSectionVisibility;
    tradeListVisibility: ProfileSectionVisibility;
    portfolioVisibility: ProfileSectionVisibility;
    showPortfolioCostBasis: boolean;
    avatarCardId: string | null;
    avatarCrop: unknown;
    avatarCard: { imageKey: string | null } | null;
    showcaseBinderId: string | null;
};

const PUBLIC_CARD_SELECT = {
    id: true,
    name: true,
    number: true,
    imageKey: true,
    hasNormal: true,
    hasHolo: true,
    hasReverse: true,
    hasFirstEdition: true,
    set: {
        select: { id: true, name: true }
    },
    marketStats: {
        select: {
            tcgNearMintLatest: true,
            tcgNormalLatest: true,
            tcgHoloLatest: true,
            tcgReverseLatest: true,
            tcgFirstEditionLatest: true
        }
    }
} as const;

/** Physical variants a card actually exists in (drives the owner edit panel). */
function toAvailableVariants(card: {
    hasNormal: boolean;
    hasHolo: boolean;
    hasReverse: boolean;
    hasFirstEdition: boolean;
}): CardVariant[] {
    const out: CardVariant[] = [];
    if (card.hasNormal) out.push(CardVariant.Normal);
    if (card.hasHolo) out.push(CardVariant.Holo);
    if (card.hasReverse) out.push(CardVariant.Reverse);
    if (card.hasFirstEdition) out.push(CardVariant.FirstEdition);
    return out.length > 0 ? out : [CardVariant.Normal];
}

const BINDER_PUBLIC_SELECT = {
    id: true,
    name: true,
    slug: true,
    description: true,
    visibility: true,
    cols: true,
    rows: true,
    color: true,
    hidePrices: true,
    coverCardId: true,
    coverCrop: true,
    coverCard: {
        select: { imageKey: true }
    },
    createdAt: true,
    entries: {
        where: { deletedAt: null },
        orderBy: { slotIndex: 'asc' as const },
        select: {
            id: true,
            slotIndex: true,
            collectionEntry: {
                select: {
                    id: true,
                    deletedAt: true,
                    cardId: true,
                    variant: true,
                    condition: true,
                    customMarketValue: true,
                    card: {
                        select: {
                            id: true,
                            name: true,
                            imageKey: true,
                            marketStats: {
                                select: {
                                    tcgNearMintLatest: true,
                                    tcgNormalLatest: true,
                                    tcgHoloLatest: true,
                                    tcgReverseLatest: true,
                                    tcgFirstEditionLatest: true
                                }
                            }
                        }
                    }
                }
            },
            card: {
                select: {
                    id: true,
                    name: true,
                    imageKey: true
                }
            }
        }
    }
} as const;

function mapBinderToPublicCard(
    binder: {
        id: string;
        name: string;
        slug: string;
        description: string | null;
        visibility: BinderVisibility;
        cols: number;
        rows: number;
        color: string | null;
        hidePrices: boolean;
        coverCardId: string | null;
        coverCrop: unknown;
        coverCard: { imageKey: string | null } | null;
        createdAt: Date;
        entries: Array<{
            id: string;
            slotIndex: number;
            collectionEntry: {
                id: string;
                deletedAt: Date | null;
                cardId: string;
                variant: CardVariant;
                condition: CardCondition;
                customMarketValue: Decimal | null;
                card: {
                    id: string;
                    name: string;
                    imageKey: string | null;
                    marketStats: {
                        tcgNearMintLatest: Decimal | null;
                        tcgNormalLatest: Decimal | null;
                        tcgHoloLatest: Decimal | null;
                        tcgReverseLatest: Decimal | null;
                        tcgFirstEditionLatest: Decimal | null;
                    } | null;
                };
            } | null;
            card: {
                id: string;
                name: string;
                imageKey: string | null;
            } | null;
        }>;
    }
): PublicProfileBinderCard {
    let ownedCount = 0;
    let chaseCount = 0;
    let marketTotal = 0;
    const previewCards: PublicProfileBinderCard['previewCards'] = [];

    for (const entry of binder.entries) {
        if (entry.collectionEntry && entry.collectionEntry.deletedAt === null) {
            const ce = entry.collectionEntry;
            ownedCount += 1;
            if (!binder.hidePrices) {
                const mv = resolveEntryMarketValue(
                    {
                        condition: ce.condition,
                        variant: ce.variant,
                        customMarketValue: toNullableRawPrice(ce.customMarketValue)
                    },
                    mapMarketStats(ce.card.marketStats)
                );
                if (mv !== null && Number.isFinite(mv)) {
                    marketTotal += mv;
                }
            }
            if (previewCards.length < 4) {
                previewCards.push({
                    id: entry.id,
                    cardId: ce.card.id,
                    cardName: ce.card.name,
                    imageKey: ce.card.imageKey ?? null,
                    isChase: false
                });
            }
        } else if (entry.card) {
            chaseCount += 1;
            if (previewCards.length < 4) {
                previewCards.push({
                    id: entry.id,
                    cardId: entry.card.id,
                    cardName: entry.card.name,
                    imageKey: entry.card.imageKey ?? null,
                    isChase: true
                });
            }
        }
    }

    const totalSlots = ownedCount + chaseCount;
    const completionPercent =
        chaseCount > 0 && totalSlots > 0 ? Math.round((ownedCount / totalSlots) * 100) : null;

    return {
        id: binder.id,
        name: binder.name,
        slug: binder.slug,
        description: binder.description ?? null,
        visibility: binder.visibility,
        cols: binder.cols,
        rows: binder.rows,
        color: binder.color ?? null,
        hidePrices: binder.hidePrices,
        coverCardId: binder.coverCardId ?? null,
        coverImageKey: binder.coverCardId ? (binder.coverCard?.imageKey ?? null) : null,
        coverCrop: normalizeCardArtCrop(binder.coverCrop),
        previewCards,
        totalSlots,
        ownedCount,
        chaseCount,
        completionPercent,
        totalMarketValue: binder.hidePrices ? null : Number(marketTotal.toFixed(2)),
        createdAt: binder.createdAt.toISOString()
    };
}

function buildAvatar(user: SelectedProfileUser): PublicProfileAvatar {
    return {
        oauthImage: user.image ?? null,
        avatarCardId: user.avatarCardId ?? null,
        avatarImageKey: user.avatarCardId ? (user.avatarCard?.imageKey ?? null) : null,
        avatarCrop: normalizeCardArtCrop(user.avatarCrop)
    };
}

async function readUserOgImageKeysSafe(userId: string): Promise<{
    ogProfileImageKey: string | null;
    ogWishlistImageKey: string | null;
}> {
    try {
        const rows = await prisma.ogImageCache.findMany({
            where: {
                entityId: userId,
                entityType: { in: ['profile', 'wishlist'] }
            },
            select: {
                entityType: true,
                imageKey: true
            }
        });
        let ogProfileImageKey: string | null = null;
        let ogWishlistImageKey: string | null = null;
        for (const row of rows) {
            if (row.entityType === 'profile') ogProfileImageKey = row.imageKey;
            else if (row.entityType === 'wishlist') ogWishlistImageKey = row.imageKey;
        }
        return { ogProfileImageKey, ogWishlistImageKey };
    } catch {
        // Tolerates pre-migration preview databases before OgImageCache exists
        return { ogProfileImageKey: null, ogWishlistImageKey: null };
    }
}

async function buildProfilePayload(
    user: SelectedProfileUser,
    options: { isOwnerView: boolean }
): Promise<PublicProfileFull> {
    const { isOwnerView } = options;
    const username = user.username ?? '';
    const displayUsername = user.displayUsername ?? username;

    const showTradeList = canViewProfileSection({
        isProfilePublic: user.isProfilePublic,
        sectionVisibility: user.tradeListVisibility,
        isOwner: isOwnerView
    });
    const showWishlist = canViewProfileSection({
        isProfilePublic: user.isProfilePublic,
        sectionVisibility: user.wishlistVisibility,
        isOwner: isOwnerView
    });
    const showPortfolio = canViewProfileSection({
        isProfilePublic: user.isProfilePublic,
        sectionVisibility: user.portfolioVisibility,
        isOwner: isOwnerView
    });

    const includeCostBasis = showPortfolio && Boolean(user.showPortfolioCostBasis);

    const [
        publicBindersRaw,
        showcaseBinderPrivateRaw,
        showcaseCardsRaw,
        tradeItemsRaw,
        wishlistItemsRaw,
        portfolioHistory,
        portfolioHoldingsRaw,
        userOgKeys
    ] = await Promise.all([
        prisma.binder.findMany({
            where: {
                userId: user.id,
                deletedAt: null,
                visibility: BinderVisibility.PUBLIC
            },
            orderBy: { createdAt: 'asc' },
            select: BINDER_PUBLIC_SELECT
        }),
        isOwnerView && user.showcaseBinderId
            ? prisma.binder.findFirst({
                  where: {
                      id: user.showcaseBinderId,
                      userId: user.id,
                      deletedAt: null,
                      visibility: BinderVisibility.PRIVATE
                  },
                  select: { id: true, name: true }
              })
            : Promise.resolve(null),
        prisma.showcaseCard.findMany({
            where: {
                userId: user.id,
                collectionEntry: { deletedAt: null }
            },
            orderBy: { slotIndex: 'asc' },
            take: 4,
            select: {
                slotIndex: true,
                collectionEntryId: true,
                collectionEntry: {
                    select: {
                        id: true,
                        cardId: true,
                        variant: true,
                        condition: true,
                        gradingCompany: true,
                        grade: true,
                        tradeStatus: true,
                        askingPrice: true,
                        tradeNote: true,
                        customMarketValue: true,
                        tradeHighlightRank: true,
                        createdAt: true,
                        updatedAt: true,
                        card: { select: PUBLIC_CARD_SELECT }
                    }
                }
            }
        }),
        showTradeList
            ? prisma.collectionEntry.findMany({
                  where: {
                      userId: user.id,
                      deletedAt: null,
                      tradeStatus: { not: TradeStatus.NONE }
                  },
                  // Owner-highlighted FT/FS copies first (rank ASC), then newest.
                  orderBy: [
                      { tradeHighlightRank: { sort: 'asc', nulls: 'last' } },
                      { updatedAt: 'desc' }
                  ],
                  select: {
                      id: true,
                      cardId: true,
                      variant: true,
                      condition: true,
                      gradingCompany: true,
                      grade: true,
                      tradeStatus: true,
                      askingPrice: true,
                      tradeNote: true,
                      customMarketValue: true,
                      tradeHighlightRank: true,
                      updatedAt: true,
                      card: { select: PUBLIC_CARD_SELECT }
                  }
              })
            : Promise.resolve([]),
        showWishlist
            ? prisma.wishlistItem.findMany({
                  where: {
                      userId: user.id,
                      deletedAt: null
                  },
                  orderBy: { createdAt: 'desc' },
                  select: {
                      id: true,
                      cardId: true,
                      desiredVariant: true,
                      desiredCondition: true,
                      desiredGradingCompany: true,
                      desiredGrade: true,
                      intent: true,
                      note: true,
                      createdAt: true,
                      card: { select: PUBLIC_CARD_SELECT }
                  }
              })
            : Promise.resolve([]),
        showPortfolio
            ? getPortfolioValue(user.id, { includeCostBasis })
            : Promise.resolve([]),
        showPortfolio
            ? prisma.collectionEntry.findMany({
                  where: {
                      userId: user.id,
                      deletedAt: null
                  },
                  orderBy: { createdAt: 'desc' },
                  select: includeCostBasis
                      ? {
                            id: true,
                            cardId: true,
                            createdAt: true,
                            updatedAt: true,
                            variant: true,
                            condition: true,
                            gradingCompany: true,
                            grade: true,
                            tradeStatus: true,
                            askingPrice: true,
                            tradeNote: true,
                            tradeHighlightRank: true,
                            customMarketValue: true,
                            purchasePrice: true,
                            card: { select: PUBLIC_CARD_SELECT }
                        }
                      : {
                            id: true,
                            cardId: true,
                            createdAt: true,
                            updatedAt: true,
                            variant: true,
                            condition: true,
                            gradingCompany: true,
                            grade: true,
                            tradeStatus: true,
                            askingPrice: true,
                            tradeNote: true,
                            tradeHighlightRank: true,
                            customMarketValue: true,
                            card: { select: PUBLIC_CARD_SELECT }
                        }
              })
            : Promise.resolve([]),
        user.isProfilePublic
            ? readUserOgImageKeysSafe(user.id)
            : Promise.resolve({ ogProfileImageKey: null, ogWishlistImageKey: null })
    ]);

    const binders = publicBindersRaw.map(mapBinderToPublicCard);
    const featuredBinder = user.showcaseBinderId
        ? (binders.find((b) => b.id === user.showcaseBinderId) ?? null)
        : null;

    const spotlightCards: PublicShowcaseCardItem[] = showcaseCardsRaw.map((row) => {
        const ce = row.collectionEntry;
        const marketValue = resolveEntryMarketValue(
            {
                condition: ce.condition,
                variant: ce.variant,
                customMarketValue: toNullableRawPrice(ce.customMarketValue)
            },
            mapMarketStats(ce.card.marketStats)
        );
        return {
            slotIndex: row.slotIndex,
            collectionEntryId: row.collectionEntryId,
            cardId: ce.cardId,
            cardName: ce.card.name,
            cardNumber: ce.card.number,
            setName: ce.card.set.name,
            imageKey: ce.card.imageKey ?? null,
            variant: ce.variant,
            condition: ce.condition,
            gradingCompany: ce.gradingCompany ?? null,
            grade: ce.grade ?? null,
            tradeStatus: ce.tradeStatus,
            askingPrice: toNullableRawPrice(ce.askingPrice),
            tradeNote: ce.tradeNote ?? null,
            acquiredAt: ce.createdAt.toISOString(),
            updatedAt: ce.updatedAt.toISOString(),
            highlightRank: ce.tradeHighlightRank ?? null,
            availableVariants: toAvailableVariants(ce.card),
            marketValue
        };
    });

    const tradeItems: PublicTradeEntry[] = tradeItemsRaw.map((ce) => {
        const marketValue = resolveEntryMarketValue(
            {
                condition: ce.condition,
                variant: ce.variant,
                customMarketValue: toNullableRawPrice(ce.customMarketValue)
            },
            mapMarketStats(ce.card.marketStats)
        );
        return {
            id: ce.id,
            cardId: ce.cardId,
            cardName: ce.card.name,
            cardNumber: ce.card.number,
            setName: ce.card.set.name,
            imageKey: ce.card.imageKey ?? null,
            variant: ce.variant,
            condition: ce.condition,
            gradingCompany: ce.gradingCompany ?? null,
            grade: ce.grade ?? null,
            tradeStatus: ce.tradeStatus,
            askingPrice: toNullableRawPrice(ce.askingPrice),
            tradeNote: ce.tradeNote ?? null,
            marketValue,
            highlightRank: ce.tradeHighlightRank ?? null,
            updatedAt: ce.updatedAt.toISOString(),
            availableVariants: toAvailableVariants(ce.card)
        };
    });

    const wishlistItems: PublicWishlistItem[] = wishlistItemsRaw.map((item) => {
        const marketValue = resolveWishlistItemMarketValue(
            {
                desiredCondition: item.desiredCondition,
                desiredVariant: item.desiredVariant
            },
            mapMarketStats(item.card.marketStats)
        );
        return {
            id: item.id,
            cardId: item.cardId,
            cardName: item.card.name,
            cardNumber: item.card.number,
            setName: item.card.set.name,
            imageKey: item.card.imageKey ?? null,
            desiredVariant: item.desiredVariant ?? null,
            desiredCondition: item.desiredCondition ?? null,
            desiredGradingCompany: item.desiredGradingCompany ?? null,
            desiredGrade: item.desiredGrade ?? null,
            intent: item.intent,
            note: item.note ?? null,
            marketValue,
            createdAt: item.createdAt.toISOString()
        };
    });

    let portfolio: PublicPortfolioData | null = null;
    if (showPortfolio) {
        let totalMarketValue = 0;
        let totalCostBasis = 0;
        let rawCount = 0;
        let gradedCount = 0;
        let unpricedGradedCount = 0;
        const uniqueSetIds = new Set<string>();

        const holdings: PublicPortfolioHolding[] = portfolioHoldingsRaw.map((entry) => {
            const marketValue = resolveEntryMarketValue(
                {
                    condition: entry.condition,
                    variant: entry.variant,
                    customMarketValue: toNullableRawPrice(entry.customMarketValue)
                },
                mapMarketStats(entry.card.marketStats)
            );

            const setId = entry.card.set.id ?? entry.card.set.name;
            uniqueSetIds.add(setId);

            if (entry.condition === CardCondition.graded) {
                gradedCount += 1;
            } else {
                rawCount += 1;
            }
            if (marketValue === null && entry.condition === CardCondition.graded) {
                unpricedGradedCount += 1;
            } else if (marketValue !== null) {
                totalMarketValue += marketValue;
            }

            const baseHolding: PublicPortfolioHolding = {
                id: entry.id,
                cardId: entry.cardId,
                cardName: entry.card.name,
                cardNumber: entry.card.number,
                setId,
                setName: entry.card.set.name,
                imageKey: entry.card.imageKey ?? null,
                variant: entry.variant,
                condition: entry.condition,
                gradingCompany: entry.gradingCompany ?? null,
                grade: entry.grade ?? null,
                tradeStatus: entry.tradeStatus,
                askingPrice: toNullableRawPrice(entry.askingPrice),
                tradeNote: entry.tradeNote ?? null,
                acquiredAt: entry.createdAt.toISOString(),
                updatedAt: entry.updatedAt.toISOString(),
                highlightRank: entry.tradeHighlightRank ?? null,
                availableVariants: toAvailableVariants(entry.card),
                marketValue
            };

            if (includeCostBasis && 'purchasePrice' in entry) {
                const cost = Number(entry.purchasePrice);
                if (marketValue !== null && Number.isFinite(cost)) {
                    totalCostBasis += cost;
                }
                const gain = marketValue !== null ? marketValue - cost : null;
                const gainPercent = gain !== null ? (cost > 0 ? (gain / cost) * 100 : 0) : null;
                return {
                    ...baseHolding,
                    purchasePrice: cost,
                    gain,
                    gainPercent
                };
            }

            return baseHolding;
        });

        const totalProfit = totalMarketValue - totalCostBasis;
        const profitPercent = totalCostBasis > 0 ? (totalProfit / totalCostBasis) * 100 : 0;

        portfolio = {
            showCostBasis: includeCostBasis,
            totalMarketValue: Number(totalMarketValue.toFixed(2)),
            totalCards: holdings.length,
            uniqueSetCount: uniqueSetIds.size,
            rawCount,
            gradedCount,
            unpricedGradedCount,
            ...(includeCostBasis
                ? {
                      totalCostBasis: Number(totalCostBasis.toFixed(2)),
                      totalProfit: Number(totalProfit.toFixed(2)),
                      profitPercent: Number(profitPercent.toFixed(2))
                  }
                : {}),
            history: portfolioHistory,
            holdings
        };
    }

    const memberSince = user.createdAt.toISOString();

    return {
        status: 'ok',
        userId: user.id,
        username,
        displayUsername,
        name: user.name ?? null,
        bio: user.bio ?? null,
        socialHandles: parseStoredSocialHandles(user.socialHandles),
        avatar: buildAvatar(user),
        createdAt: memberSince,
        isOwner: isOwnerView,
        isProfilePublic: user.isProfilePublic,
        visibility: {
            tradeList: showTradeList,
            wishlist: showWishlist,
            portfolio: showPortfolio,
            showPortfolioCostBasis: includeCostBasis
        },
        ...(isOwnerView
            ? {
                  ownerPrivacy: {
                      wishlistVisibility: user.wishlistVisibility,
                      tradeListVisibility: user.tradeListVisibility,
                      portfolioVisibility: user.portfolioVisibility,
                      showPortfolioCostBasis: user.showPortfolioCostBasis
                  }
              }
            : {}),
        stats: {
            publicBinderCount: binders.length,
            tradeItemCount: showTradeList ? tradeItems.length : null,
            wishlistItemCount: showWishlist ? wishlistItems.length : null,
            memberSince
        },
        showcase: {
            featuredBinder,
            featuredBinderIsPrivate: Boolean(showcaseBinderPrivateRaw),
            ...(isOwnerView && showcaseBinderPrivateRaw
                ? { ownerPrivateFeaturedBinder: showcaseBinderPrivateRaw }
                : {}),
            spotlightCards
        },
        binders,
        tradeItems,
        wishlistItems,
        portfolio,
        ogImages: {
            profileImageKey: user.isProfilePublic ? userOgKeys.ogProfileImageKey : null,
            wishlistImageKey:
                user.isProfilePublic &&
                user.wishlistVisibility !== ProfileSectionVisibility.PRIVATE
                    ? userOgKeys.ogWishlistImageKey
                    : null
        }
    };
}

/**
 * Cached public profile read keyed by lowercase username.
 * Never reads request headers/cookies so Next.js 16 `use cache` safely serves
 * crawlers and anonymous visitors without leaking private data.
 */
export async function getCachedPublicProfileByUsername(
    rawUsername: string
): Promise<PublicProfileData | null> {
    'use cache';
    const normalized = rawUsername.trim().toLowerCase();
    if (!normalized) return null;

    cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
    cacheTag(getProfileUsernameTag(normalized));

    const user = await prisma.user.findUnique({
        where: { username: normalized },
        select: PROFILE_USER_SELECT
    });

    if (!user || !user.username) {
        return null;
    }

    cacheTag(getProfileUserTag(user.id));

    if (!user.isProfilePublic) {
        return {
            status: 'private',
            userId: user.id,
            username: user.username,
            displayUsername: user.displayUsername ?? user.username,
            name: user.name ?? null,
            avatar: buildAvatar(user),
            createdAt: user.createdAt.toISOString(),
            isOwner: false
        };
    }

    return buildProfilePayload(user, { isOwnerView: false });
}

/**
 * Uncached owner preview so the signed-in profile owner always sees live
 * private states, drafts, and owner-only management notices.
 */
export async function getOwnerProfilePreview(userId: string): Promise<PublicProfileFull | null> {
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: PROFILE_USER_SELECT
    });
    if (!user || !user.username) return null;
    return buildProfilePayload(user, { isOwnerView: true });
}

/**
 * Shared viewer-aware entrypoint used by `/u/[username]` and `profileRouter.getPublicProfile`.
 */
export async function getPublicProfileForViewer(
    rawUsername: string,
    viewerUserId: string | null
): Promise<PublicProfileData | null> {
    const cached = await getCachedPublicProfileByUsername(rawUsername);
    if (!cached) return null;

    if (viewerUserId && viewerUserId === cached.userId) {
        const ownerView = await getOwnerProfilePreview(cached.userId);
        if (ownerView) return ownerView;
    }

    return cached;
}

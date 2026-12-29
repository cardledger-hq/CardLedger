import 'server-only';

import { cacheLife, cacheTag, revalidateTag } from 'next/cache';
import { prisma } from '@/src/lib/prisma';
import {
    BinderVisibility,
    CardCondition,
    CardVariant,
    GradingCompany,
    TradeStatus
} from '@/prisma/generated/enums';
import type { Decimal } from '@prisma/client/runtime/client';
import { CardPrices } from '@/src/shared-types/price-api';
import { resolveEntryMarketValue } from '@/src/shared-types/grading';
import {
    CardArtCrop,
    normalizeCardArtCrop,
    parseStoredSocialHandles,
    SocialHandles
} from '@/src/shared-types/profile';
import {
    getProfileUsernameTag,
    getProfileUserTag,
    type PublicProfileAvatar
} from '@/src/services/profileService';

export function getBinderIdTag(binderId: string): string {
    return `binder:id:${binderId}`;
}

export function getBinderSlugTag(username: string, slug: string): string {
    return `binder:slug:${username.toLowerCase()}:${slug.toLowerCase()}`;
}

/**
 * Immediately expires cached public binder entries (and associated user profile
 * caches). Wrapped in try/catch so Vitest unit tests never throw outside a
 * Next.js server request context.
 */
export function revalidatePublicBinderCache(params: {
    userId: string;
    binderId?: string | null;
    usernames?: Array<string | null | undefined>;
    slugs?: Array<string | null | undefined>;
}): void {
    const tags = new Set<string>([getProfileUserTag(params.userId)]);
    if (params.binderId) {
        tags.add(getBinderIdTag(params.binderId));
    }

    const cleanUsernames = (params.usernames ?? [])
        .map((u) => u?.trim().toLowerCase())
        .filter((u): u is string => Boolean(u));
    const cleanSlugs = (params.slugs ?? [])
        .map((s) => s?.trim().toLowerCase())
        .filter((s): s is string => Boolean(s));

    for (const username of cleanUsernames) {
        tags.add(getProfileUsernameTag(username));
        for (const slug of cleanSlugs) {
            tags.add(getBinderSlugTag(username, slug));
        }
    }

    for (const tag of tags) {
        try {
            revalidateTag(tag, { expire: 0 });
        } catch {
            // Outside Next.js request context (e.g. Vitest)
        }
    }
}

function toNum(val: Decimal | number | null | undefined): number | null {
    if (val === null || val === undefined) return null;
    const num = Number(val);
    return Number.isFinite(num) ? Math.round(num * 100) / 100 : null;
}

function toNullableRawPrice(val: Decimal | number | null | undefined): number | null {
    if (val === null || val === undefined) return null;
    const num = Number(val);
    return Number.isFinite(num) ? num : null;
}

function mapMarketStats(
    stats:
        | {
              tcgNearMintLatest: Decimal | null;
              tcgNormalLatest: Decimal | null;
              tcgHoloLatest: Decimal | null;
              tcgReverseLatest: Decimal | null;
              tcgFirstEditionLatest: Decimal | null;
          }
        | null
        | undefined
): CardPrices | null {
    if (!stats) return null;
    return {
        tcgNearMint: toNum(stats.tcgNearMintLatest),
        tcgNormal: toNum(stats.tcgNormalLatest),
        tcgHolo: toNum(stats.tcgHoloLatest),
        tcgReverse: toNum(stats.tcgReverseLatest),
        tcgFirstEdition: toNum(stats.tcgFirstEditionLatest)
    };
}

export interface PublicBinderOwner {
    userId: string;
    username: string;
    displayUsername: string;
    name: string | null;
    avatar: PublicProfileAvatar;
    socialHandles: SocialHandles;
}

export interface PublicBinderSlot {
    id: string;
    slotIndex: number;
    isChase: boolean;
    collectionEntryId: string | null;
    cardId: string;
    cardName: string;
    setId: string;
    setName: string;
    cardNumber: string;
    printedTotal: number;
    imageKey: string;
    variant: CardVariant | null;
    condition: CardCondition | null;
    gradingCompany: GradingCompany | null;
    grade: string | null;
    tradeStatus: TradeStatus;
    askingPrice: number | null;
    tradeNote: string | null;
    /** Always `null` for chase slots, unpriced slabs, and whenever `binder.hidePrices === true`. */
    marketPrice: number | null;
    acquiredAt: string | null;
    note: string | null;
}

export interface PublicBinderSummary {
    totalSlots: number;
    ownedCount: number;
    chaseCount: number;
    completionPercent: number | null;
    /** Always `null` when `binder.hidePrices === true`. */
    totalMarketValue: number | null;
    unpricedGradedCount: number;
}

export interface PublicBinderMeta {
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
    ogImageKey: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface PublicBinderLocked {
    status: 'private';
    reason: 'profile_private' | 'binder_private';
    userId: string;
    owner: {
        username: string;
        displayUsername: string;
        name: string | null;
        avatar: PublicProfileAvatar;
    };
    isOwner: false;
}

export interface PublicBinderFull {
    status: 'ok';
    userId: string;
    isOwner: boolean;
    isProfilePublic: boolean;
    owner: PublicBinderOwner;
    binder: PublicBinderMeta;
    summary: PublicBinderSummary;
    previewCards: Array<{
        id: string;
        cardId: string;
        cardName: string;
        imageKey: string;
        isChase: boolean;
    }>;
    slots: PublicBinderSlot[];
}

export type PublicBinderData = PublicBinderLocked | PublicBinderFull;

const BINDER_OWNER_SELECT = {
    id: true,
    username: true,
    displayUsername: true,
    name: true,
    image: true,
    isProfilePublic: true,
    socialHandles: true,
    avatarCardId: true,
    avatarCrop: true,
    avatarCard: {
        select: { imageKey: true }
    }
} as const;

const PUBLIC_CARD_BASE_SELECT = {
    id: true,
    name: true,
    number: true,
    imageKey: true,
    set: {
        select: {
            id: true,
            name: true,
            printedTotal: true
        }
    }
} as const;

const PUBLIC_CARD_WITH_MARKET_SELECT = {
    ...PUBLIC_CARD_BASE_SELECT,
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

// Strictly omits `purchasePrice` and `certNumber` on all public binder queries.
const BINDER_DETAIL_SELECT = {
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
    createdAt: true,
    updatedAt: true,
    coverCard: {
        select: { imageKey: true }
    },
    entries: {
        where: { deletedAt: null },
        orderBy: { slotIndex: 'asc' as const },
        select: {
            id: true,
            slotIndex: true,
            note: true,
            desiredVariant: true,
            desiredCondition: true,
            desiredGradingCompany: true,
            desiredGrade: true,
            collectionEntry: {
                select: {
                    id: true,
                    deletedAt: true,
                    createdAt: true,
                    cardId: true,
                    variant: true,
                    condition: true,
                    gradingCompany: true,
                    grade: true,
                    customMarketValue: true,
                    tradeStatus: true,
                    askingPrice: true,
                    tradeNote: true,
                    card: { select: PUBLIC_CARD_WITH_MARKET_SELECT }
                }
            },
            card: { select: PUBLIC_CARD_BASE_SELECT }
        }
    }
} as const;

type SelectedOwner = {
    id: string;
    username: string | null;
    displayUsername: string | null;
    name: string | null;
    image: string | null;
    isProfilePublic: boolean;
    socialHandles: unknown;
    avatarCardId: string | null;
    avatarCrop: unknown;
    avatarCard: { imageKey: string | null } | null;
};

function buildAvatar(user: SelectedOwner): PublicProfileAvatar {
    return {
        oauthImage: user.image ?? null,
        avatarCardId: user.avatarCardId ?? null,
        avatarImageKey: user.avatarCardId
            ? (user.avatarCard?.imageKey ?? `cards/${user.avatarCardId}`)
            : null,
        avatarCrop: normalizeCardArtCrop(user.avatarCrop)
    };
}

function buildPublicBinderPayload(
    user: SelectedOwner,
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
        createdAt: Date;
        updatedAt: Date;
        coverCard: { imageKey: string | null } | null;
        entries: Array<{
            id: string;
            slotIndex: number;
            note: string | null;
            desiredVariant: CardVariant | null;
            desiredCondition: CardCondition | null;
            desiredGradingCompany: GradingCompany | null;
            desiredGrade: string | null;
            collectionEntry: {
                id: string;
                deletedAt: Date | null;
                createdAt: Date;
                cardId: string;
                variant: CardVariant;
                condition: CardCondition;
                gradingCompany: GradingCompany | null;
                grade: string | null;
                customMarketValue: Decimal | null;
                tradeStatus: TradeStatus;
                askingPrice: Decimal | null;
                tradeNote: string | null;
                card: {
                    id: string;
                    name: string;
                    number: string;
                    imageKey: string | null;
                    set: { id: string; name: string; printedTotal: number };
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
                number: string;
                imageKey: string | null;
                set: { id: string; name: string; printedTotal: number };
            } | null;
        }>;
    },
    options: { isOwnerView: boolean; ogImageKey?: string | null }
): PublicBinderFull {
    const username = user.username ?? '';
    const displayUsername = user.displayUsername ?? username;
    const hidePrices = Boolean(binder.hidePrices);

    let ownedCount = 0;
    let chaseCount = 0;
    let totalMarketValue = 0;
    let unpricedGradedCount = 0;
    const slots: PublicBinderSlot[] = [];
    const previewCards: PublicBinderFull['previewCards'] = [];

    for (const entry of binder.entries) {
        if (entry.collectionEntry && entry.collectionEntry.deletedAt === null) {
            const ce = entry.collectionEntry;
            ownedCount += 1;

            const isTradeOrSale = ce.tradeStatus !== TradeStatus.NONE;
            let marketPrice: number | null = null;
            if (!hidePrices) {
                const mv = resolveEntryMarketValue(
                    {
                        condition: ce.condition,
                        variant: ce.variant,
                        customMarketValue: toNullableRawPrice(ce.customMarketValue)
                    },
                    mapMarketStats(ce.card.marketStats)
                );
                if (mv !== null && Number.isFinite(mv)) {
                    marketPrice = Number(mv.toFixed(2));
                    totalMarketValue += mv;
                } else if (ce.condition === CardCondition.graded) {
                    unpricedGradedCount += 1;
                }
            }

            const imageKey = ce.card.imageKey ?? `cards/${ce.card.id}`;
            slots.push({
                id: entry.id,
                slotIndex: entry.slotIndex,
                isChase: false,
                collectionEntryId: ce.id,
                cardId: ce.card.id,
                cardName: ce.card.name,
                setId: ce.card.set.id,
                setName: ce.card.set.name,
                cardNumber: ce.card.number,
                printedTotal: ce.card.set.printedTotal,
                imageKey,
                variant: ce.variant,
                condition: ce.condition,
                gradingCompany: ce.gradingCompany ?? null,
                grade: ce.grade ?? null,
                tradeStatus: ce.tradeStatus,
                askingPrice: isTradeOrSale ? toNullableRawPrice(ce.askingPrice) : null,
                tradeNote: isTradeOrSale ? (ce.tradeNote ?? null) : null,
                marketPrice,
                acquiredAt: ce.createdAt.toISOString(),
                note: entry.note ?? null
            });

            if (previewCards.length < 4) {
                previewCards.push({
                    id: entry.id,
                    cardId: ce.card.id,
                    cardName: ce.card.name,
                    imageKey,
                    isChase: false
                });
            }
        } else if (entry.card) {
            chaseCount += 1;
            const imageKey = entry.card.imageKey ?? `cards/${entry.card.id}`;
            slots.push({
                id: entry.id,
                slotIndex: entry.slotIndex,
                isChase: true,
                collectionEntryId: null,
                cardId: entry.card.id,
                cardName: entry.card.name,
                setId: entry.card.set.id,
                setName: entry.card.set.name,
                cardNumber: entry.card.number,
                printedTotal: entry.card.set.printedTotal,
                imageKey,
                variant: entry.desiredVariant ?? null,
                condition: entry.desiredCondition ?? null,
                gradingCompany: entry.desiredGradingCompany ?? null,
                grade: entry.desiredGrade ?? null,
                tradeStatus: TradeStatus.NONE,
                askingPrice: null,
                tradeNote: null,
                marketPrice: null,
                acquiredAt: null,
                note: entry.note ?? null
            });

            if (previewCards.length < 4) {
                previewCards.push({
                    id: entry.id,
                    cardId: entry.card.id,
                    cardName: entry.card.name,
                    imageKey,
                    isChase: true
                });
            }
        }
    }

    const totalSlots = ownedCount + chaseCount;
    const completionPercent =
        chaseCount > 0 && totalSlots > 0 ? Math.round((ownedCount / totalSlots) * 100) : null;

    const isPubliclyVisible =
        user.isProfilePublic && binder.visibility === BinderVisibility.PUBLIC;

    return {
        status: 'ok',
        userId: user.id,
        isOwner: options.isOwnerView,
        isProfilePublic: user.isProfilePublic,
        owner: {
            userId: user.id,
            username,
            displayUsername,
            name: user.name ?? null,
            avatar: buildAvatar(user),
            socialHandles: parseStoredSocialHandles(user.socialHandles)
        },
        binder: {
            id: binder.id,
            name: binder.name,
            slug: binder.slug,
            description: binder.description ?? null,
            visibility: binder.visibility,
            cols: binder.cols,
            rows: binder.rows,
            color: binder.color ?? null,
            hidePrices,
            coverCardId: binder.coverCardId ?? null,
            coverImageKey: binder.coverCardId
                ? (binder.coverCard?.imageKey ?? `cards/${binder.coverCardId}`)
                : null,
            coverCrop: normalizeCardArtCrop(binder.coverCrop),
            ogImageKey: isPubliclyVisible ? (options.ogImageKey ?? null) : null,
            createdAt: binder.createdAt.toISOString(),
            updatedAt: binder.updatedAt.toISOString()
        },
        summary: {
            totalSlots,
            ownedCount,
            chaseCount,
            completionPercent,
            totalMarketValue: hidePrices ? null : Number(totalMarketValue.toFixed(2)),
            unpricedGradedCount: hidePrices ? 0 : unpricedGradedCount
        },
        previewCards,
        slots
    };
}

async function readBinderOgImageKeySafe(binderId: string): Promise<string | null> {
    try {
        const row = await prisma.ogImageCache.findUnique({
            where: {
                entityType_entityId: {
                    entityType: 'binder',
                    entityId: binderId
                }
            },
            select: { imageKey: true }
        });
        return row?.imageKey ?? null;
    } catch {
        // Tolerates pre-migration preview databases before OgImageCache exists
        return null;
    }
}

/**
 * Cached public binder loader keyed by `(username, slug)`.
 * Never reads request headers or cookies so Next.js 16 `use cache` safely
 * serves crawlers and anonymous visitors without leaking private data.
 */
export async function getCachedPublicBinderBySlug(
    rawUsername: string,
    rawSlug: string
): Promise<PublicBinderData | null> {
    'use cache';
    const normalizedUsername = rawUsername.trim().toLowerCase();
    const normalizedSlug = rawSlug.trim().toLowerCase();
    if (!normalizedUsername || !normalizedSlug) return null;

    cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
    cacheTag(getProfileUsernameTag(normalizedUsername));
    cacheTag(getBinderSlugTag(normalizedUsername, normalizedSlug));

    const user = await prisma.user.findUnique({
        where: { username: normalizedUsername },
        select: BINDER_OWNER_SELECT
    });
    if (!user || !user.username) {
        return null;
    }

    cacheTag(getProfileUserTag(user.id));

    const binder = await prisma.binder.findFirst({
        where: {
            userId: user.id,
            slug: { equals: normalizedSlug, mode: 'insensitive' },
            deletedAt: null
        },
        select: BINDER_DETAIL_SELECT
    });

    if (!binder) {
        if (!user.isProfilePublic) {
            return {
                status: 'private',
                reason: 'profile_private',
                userId: user.id,
                owner: {
                    username: user.username,
                    displayUsername: user.displayUsername ?? user.username,
                    name: user.name ?? null,
                    avatar: buildAvatar(user)
                },
                isOwner: false
            };
        }
        return null;
    }

    cacheTag(getBinderIdTag(binder.id));

    if (!user.isProfilePublic) {
        return {
            status: 'private',
            reason: 'profile_private',
            userId: user.id,
            owner: {
                username: user.username,
                displayUsername: user.displayUsername ?? user.username,
                name: user.name ?? null,
                avatar: buildAvatar(user)
            },
            isOwner: false
        };
    }

    if (binder.visibility !== BinderVisibility.PUBLIC) {
        return {
            status: 'private',
            reason: 'binder_private',
            userId: user.id,
            owner: {
                username: user.username,
                displayUsername: user.displayUsername ?? user.username,
                name: user.name ?? null,
                avatar: buildAvatar(user)
            },
            isOwner: false
        };
    }

    const ogImageKey = await readBinderOgImageKeySafe(binder.id);
    return buildPublicBinderPayload(user, binder, { isOwnerView: false, ogImageKey });
}

/**
 * Uncached owner preview so the binder owner can inspect live changes and
 * preview private binders before publishing.
 */
export async function getOwnerPublicBinderPreview(
    userId: string,
    rawSlug: string
): Promise<PublicBinderFull | null> {
    const normalizedSlug = rawSlug.trim().toLowerCase();
    if (!normalizedSlug) return null;

    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: BINDER_OWNER_SELECT
    });
    if (!user || !user.username) return null;

    const binder = await prisma.binder.findFirst({
        where: {
            userId: user.id,
            slug: { equals: normalizedSlug, mode: 'insensitive' },
            deletedAt: null
        },
        select: BINDER_DETAIL_SELECT
    });
    if (!binder) return null;

    const ogImageKey =
        user.isProfilePublic && binder.visibility === BinderVisibility.PUBLIC
            ? await readBinderOgImageKeySafe(binder.id)
            : null;
    return buildPublicBinderPayload(user, binder, { isOwnerView: true, ogImageKey });
}

/**
 * Shared viewer-aware entrypoint for `/u/[username]/[binderSlug]`.
 */
export async function getPublicBinderForViewer(
    rawUsername: string,
    rawSlug: string,
    viewerUserId: string | null
): Promise<PublicBinderData | null> {
    const cached = await getCachedPublicBinderBySlug(rawUsername, rawSlug);
    if (!cached) {
        // If the profile is public and the binder doesn't exist in cached lookup,
        // it still won't exist for the owner — avoid extra uncached DB queries.
        return null;
    }

    if (viewerUserId && viewerUserId === cached.userId) {
        const ownerView = await getOwnerPublicBinderPreview(cached.userId, rawSlug);
        if (ownerView) return ownerView;
    }

    return cached;
}

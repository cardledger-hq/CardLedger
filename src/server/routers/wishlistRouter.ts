import { randomUUID } from 'node:crypto';
import { router, protectedProcedure } from '../trpc';
import { z } from 'zod';
import { prisma } from '@/src/lib/prisma';
import { revalidateUserProfileCache } from '@/src/services/profileService';
import { TRPCError } from '@trpc/server';
import {
    BinderVisibility,
    CardCondition,
    CardVariant,
    GradingCompany,
    Prisma,
    WishlistIntent
} from '@/prisma/generated/client';
import { Decimal } from '@prisma/client/runtime/client';
import {
    buildWishlistSpecDedupKey,
    MAX_FORK_BINDER_SLOTS,
    normalizeDesiredGrading,
    normalizeOptionalText
} from '@/src/shared-types/binder';

function toNullablePrice(val: Decimal | number | null | undefined): number | null {
    if (val === null || val === undefined) return null;
    const num = Number(val);
    return Number.isFinite(num) ? num : null;
}

function serializeWishlistItem<
    T extends {
        targetPrice: Decimal | null;
        desiredVariant: CardVariant | null;
        desiredCondition: CardCondition | null;
        desiredGradingCompany: GradingCompany | null;
        desiredGrade: string | null;
        intent: WishlistIntent;
        note: string | null;
        notifyEmail: boolean;
        lastNotifiedAt: Date | null;
    }
>(item: T) {
    return {
        ...item,
        desiredVariant: item.desiredVariant ?? null,
        desiredCondition: item.desiredCondition ?? null,
        desiredGradingCompany: item.desiredGradingCompany ?? null,
        desiredGrade: item.desiredGrade ?? null,
        intent: item.intent || WishlistIntent.NONE,
        note: item.note ?? null,
        targetPrice: toNullablePrice(item.targetPrice),
        notifyEmail: Boolean(item.notifyEmail),
        lastNotifiedAt: item.lastNotifiedAt ?? null
    };
}

export const wishlistRouter = router({
    /**
     * Gets all active wishlist items for the authenticated user.
     * Supports multiple entries per `(userId, cardId)` for variant/grade precision.
     */
    getWishlist: protectedProcedure.query(async ({ ctx }) => {
        const userId = ctx.user.id;

        const [latestItem, items] = await Promise.all([
            prisma.wishlistItem.findFirst({
                where: { userId },
                orderBy: { updatedAt: 'desc' },
                select: { updatedAt: true }
            }),
            prisma.wishlistItem.findMany({
                where: { userId, deletedAt: null },
                orderBy: { createdAt: 'desc' }
            })
        ]);

        const lastModified = latestItem ? latestItem.updatedAt.getTime() : Date.now();

        return {
            items: items.map(serializeWishlistItem),
            lastModified
        };
    }),

    /**
     * Delta sync query returning wishlist items changed after `lastSynced` (including tombstones).
     */
    pullChanges: protectedProcedure
        .input(z.object({ lastSynced: z.number() }))
        .query(async ({ input, ctx }) => {
            const userId = ctx.user.id;

            const changes = await prisma.wishlistItem.findMany({
                where: {
                    userId,
                    updatedAt: { gt: new Date(input.lastSynced) }
                }
            });

            const timestamp =
                changes.length > 0
                    ? Math.max(...changes.map((c) => c.updatedAt.getTime()))
                    : input.lastSynced;

            return {
                changes: changes.map(serializeWishlistItem),
                timestamp
            };
        }),

    /**
     * Adds a new wishlist item (allowing multiple entries per cardId with distinct variants/grades).
     */
    addItem: protectedProcedure
        .input(
            z.object({
                id: z.string().min(1),
                cardId: z.string().min(1),
                desiredVariant: z.nativeEnum(CardVariant).nullable().optional(),
                desiredCondition: z.nativeEnum(CardCondition).nullable().optional(),
                desiredGradingCompany: z.nativeEnum(GradingCompany).nullable().optional(),
                desiredGrade: z.string().max(32).nullable().optional(),
                intent: z.nativeEnum(WishlistIntent).default(WishlistIntent.NONE),
                note: z.string().max(280).nullable().optional(),
                targetPrice: z
                    .number()
                    .min(0, 'Target price cannot be negative')
                    .nullable()
                    .optional(),
                notifyEmail: z.boolean().default(false)
            })
        )
        .mutation(async ({ input, ctx }) => {
            const userId = ctx.user.id;

            // Idempotent retry support for offline outbox
            const existingById = await prisma.wishlistItem.findFirst({
                where: { id: input.id, userId }
            });
            if (existingById) {
                return serializeWishlistItem(existingById);
            }

            const card = await prisma.card.findUnique({
                where: { id: input.cardId },
                select: { id: true }
            });
            if (!card) {
                throw new TRPCError({ code: 'NOT_FOUND', message: 'Card not found.' });
            }

            const validatedGrading = normalizeDesiredGrading({
                desiredVariant: input.desiredVariant,
                desiredCondition: input.desiredCondition,
                desiredGradingCompany: input.desiredGradingCompany,
                desiredGrade: input.desiredGrade
            });
            if (!validatedGrading.ok) {
                throw new TRPCError({ code: 'BAD_REQUEST', message: validatedGrading.error });
            }

            const created = await prisma.wishlistItem.create({
                data: {
                    id: input.id,
                    userId,
                    cardId: input.cardId,
                    ...validatedGrading.value,
                    intent: input.intent,
                    note: normalizeOptionalText(input.note),
                    targetPrice: input.targetPrice ?? null,
                    notifyEmail: input.notifyEmail
                }
            });

            await prisma.$executeRaw`SELECT pg_notify('sync_channel', ${userId})`;
            revalidateUserProfileCache(userId);

            return serializeWishlistItem(created);
        }),

    /**
     * Updates an existing wishlist item with LWW conflict resolution.
     */
    updateItem: protectedProcedure
        .input(
            z.object({
                itemId: z.string().min(1),
                desiredVariant: z.nativeEnum(CardVariant).nullable().optional(),
                desiredCondition: z.nativeEnum(CardCondition).nullable().optional(),
                desiredGradingCompany: z.nativeEnum(GradingCompany).nullable().optional(),
                desiredGrade: z.string().max(32).nullable().optional(),
                intent: z.nativeEnum(WishlistIntent).optional(),
                note: z.string().max(280).nullable().optional(),
                targetPrice: z
                    .number()
                    .min(0, 'Target price cannot be negative')
                    .nullable()
                    .optional(),
                notifyEmail: z.boolean().optional(),
                clientTimestamp: z.number()
            })
        )
        .mutation(async ({ input, ctx }) => {
            const { itemId, clientTimestamp, ...updates } = input;
            const userId = ctx.user.id;

            const item = await prisma.wishlistItem.findFirst({
                where: { id: itemId, userId, deletedAt: null }
            });
            if (!item) {
                throw new TRPCError({ code: 'NOT_FOUND', message: 'Wishlist item not found.' });
            }

            if (item.updatedAt.getTime() > clientTimestamp) {
                return { success: true, ignored: true, item: serializeWishlistItem(item) };
            }

            const data: Prisma.WishlistItemUpdateInput = {};

            const hasDesiredUpdate =
                updates.desiredVariant !== undefined ||
                updates.desiredCondition !== undefined ||
                updates.desiredGradingCompany !== undefined ||
                updates.desiredGrade !== undefined;

            if (hasDesiredUpdate) {
                const nextCondition =
                    updates.desiredCondition !== undefined
                        ? updates.desiredCondition
                        : item.desiredCondition;

                const clearingGrading =
                    updates.desiredCondition !== undefined &&
                    (updates.desiredCondition === null ||
                        updates.desiredCondition === CardCondition.nearMint);

                const validated = normalizeDesiredGrading({
                    desiredVariant:
                        updates.desiredVariant !== undefined
                            ? updates.desiredVariant
                            : item.desiredVariant,
                    desiredCondition: nextCondition,
                    desiredGradingCompany: clearingGrading
                        ? null
                        : updates.desiredGradingCompany !== undefined
                          ? updates.desiredGradingCompany
                          : item.desiredGradingCompany,
                    desiredGrade: clearingGrading
                        ? null
                        : updates.desiredGrade !== undefined
                          ? updates.desiredGrade
                          : item.desiredGrade
                });

                if (!validated.ok) {
                    throw new TRPCError({ code: 'BAD_REQUEST', message: validated.error });
                }

                data.desiredVariant = validated.value.desiredVariant;
                data.desiredCondition = validated.value.desiredCondition;
                data.desiredGradingCompany = validated.value.desiredGradingCompany;
                data.desiredGrade = validated.value.desiredGrade;
            }

            if (updates.intent !== undefined) data.intent = updates.intent;
            if (updates.note !== undefined) data.note = normalizeOptionalText(updates.note);
            if (updates.targetPrice !== undefined) data.targetPrice = updates.targetPrice;
            if (updates.notifyEmail !== undefined) data.notifyEmail = updates.notifyEmail;

            const updated = await prisma.wishlistItem.update({
                where: { id: itemId },
                data
            });

            await prisma.$executeRaw`SELECT pg_notify('sync_channel', ${userId})`;
            revalidateUserProfileCache(userId);

            return { success: true, ignored: false, item: serializeWishlistItem(updated) };
        }),

    /**
     * Soft-deletes a wishlist item with LWW conflict resolution.
     */
    removeItem: protectedProcedure
        .input(
            z.object({
                itemId: z.string().min(1),
                clientTimestamp: z.number()
            })
        )
        .mutation(async ({ input, ctx }) => {
            const { itemId, clientTimestamp } = input;
            const userId = ctx.user.id;

            const item = await prisma.wishlistItem.findFirst({
                where: { id: itemId, userId }
            });
            if (!item) return { success: true, ignored: false };

            if (item.updatedAt.getTime() > clientTimestamp) {
                return { success: true, ignored: true };
            }

            await prisma.wishlistItem.update({
                where: { id: itemId },
                data: { deletedAt: new Date(clientTimestamp) }
            });

            await prisma.$executeRaw`SELECT pg_notify('sync_channel', ${userId})`;
            revalidateUserProfileCache(userId);

            return { success: true, ignored: false };
        }),

    /**
     * Imports cards from a publicly viewable binder into the signed-in caller's
     * Wishlist, preserving exact variant/condition/grade specs, deduplicating
     * against both the source binder and existing wishlist items, and by default
     * skipping cards the caller already owns (`includeOwned: false`).
     */
    importFromPublicBinder: protectedProcedure
        .input(
            z.object({
                username: z.string().trim().min(1).max(40),
                binderSlug: z.string().trim().min(1).max(60),
                includeOwned: z.boolean().default(false)
            })
        )
        .mutation(async ({ input, ctx }) => {
            const viewerUserId = ctx.user.id;
            const normalizedUsername = input.username.toLowerCase();
            const normalizedSlug = input.binderSlug.toLowerCase();

            const sourceOwner = await prisma.user.findUnique({
                where: { username: normalizedUsername },
                select: { id: true, isProfilePublic: true }
            });
            if (!sourceOwner) {
                throw new TRPCError({ code: 'NOT_FOUND', message: 'Binder not found.' });
            }

            const isSelf = sourceOwner.id === viewerUserId;
            if (!isSelf && !sourceOwner.isProfilePublic) {
                throw new TRPCError({ code: 'NOT_FOUND', message: 'Binder not found.' });
            }

            const sourceBinder = await prisma.binder.findFirst({
                where: {
                    userId: sourceOwner.id,
                    slug: { equals: normalizedSlug, mode: 'insensitive' },
                    deletedAt: null
                },
                select: {
                    id: true,
                    visibility: true,
                    entries: {
                        where: { deletedAt: null },
                        orderBy: { slotIndex: 'asc' },
                        select: {
                            cardId: true,
                            desiredVariant: true,
                            desiredCondition: true,
                            desiredGradingCompany: true,
                            desiredGrade: true,
                            collectionEntry: {
                                select: {
                                    deletedAt: true,
                                    cardId: true,
                                    variant: true,
                                    condition: true,
                                    gradingCompany: true,
                                    grade: true
                                }
                            }
                        }
                    }
                }
            });

            if (
                !sourceBinder ||
                (!isSelf && sourceBinder.visibility !== BinderVisibility.PUBLIC)
            ) {
                throw new TRPCError({ code: 'NOT_FOUND', message: 'Binder not found.' });
            }

            const candidateSpecs: Array<{
                cardId: string;
                desiredVariant: CardVariant | null;
                desiredCondition: CardCondition | null;
                desiredGradingCompany: GradingCompany | null;
                desiredGrade: string | null;
            }> = [];

            for (const entry of sourceBinder.entries) {
                if (entry.collectionEntry && entry.collectionEntry.deletedAt === null) {
                    const ce = entry.collectionEntry;
                    const normalized = normalizeDesiredGrading({
                        desiredVariant: ce.variant,
                        desiredCondition: ce.condition,
                        desiredGradingCompany:
                            ce.condition === CardCondition.graded ? ce.gradingCompany : null,
                        desiredGrade: ce.condition === CardCondition.graded ? ce.grade : null
                    });
                    const spec = normalized.ok
                        ? normalized.value
                        : {
                              desiredVariant: ce.variant,
                              desiredCondition: CardCondition.nearMint,
                              desiredGradingCompany: null,
                              desiredGrade: null
                          };
                    candidateSpecs.push({ cardId: ce.cardId, ...spec });
                } else if (entry.cardId) {
                    const normalized = normalizeDesiredGrading({
                        desiredVariant: entry.desiredVariant,
                        desiredCondition: entry.desiredCondition,
                        desiredGradingCompany: entry.desiredGradingCompany,
                        desiredGrade: entry.desiredGrade
                    });
                    const spec = normalized.ok
                        ? normalized.value
                        : {
                              desiredVariant: null,
                              desiredCondition: null,
                              desiredGradingCompany: null,
                              desiredGrade: null
                          };
                    candidateSpecs.push({ cardId: entry.cardId, ...spec });
                }
            }

            if (candidateSpecs.length > MAX_FORK_BINDER_SLOTS) {
                throw new TRPCError({
                    code: 'BAD_REQUEST',
                    message: `Binders with more than ${MAX_FORK_BINDER_SLOTS} slots cannot be imported at once.`
                });
            }

            const [existingItems, ownedEntries] = await Promise.all([
                prisma.wishlistItem.findMany({
                    where: { userId: viewerUserId, deletedAt: null },
                    select: {
                        cardId: true,
                        desiredVariant: true,
                        desiredCondition: true,
                        desiredGradingCompany: true,
                        desiredGrade: true
                    }
                }),
                input.includeOwned
                    ? Promise.resolve([] as Array<{ cardId: string }>)
                    : prisma.collectionEntry.findMany({
                          where: { userId: viewerUserId, deletedAt: null },
                          select: { cardId: true },
                          distinct: ['cardId']
                      })
            ]);

            const ownedCardIds = new Set(ownedEntries.map((e) => e.cardId));
            const existingWishlistKeys = new Set(existingItems.map(buildWishlistSpecDedupKey));
            const seenBinderKeys = new Set<string>();
            const rowsToCreate: Array<{
                id: string;
                userId: string;
                cardId: string;
                desiredVariant: CardVariant | null;
                desiredCondition: CardCondition | null;
                desiredGradingCompany: GradingCompany | null;
                desiredGrade: string | null;
                intent: WishlistIntent;
                note: null;
                targetPrice: null;
                notifyEmail: false;
            }> = [];

            let skippedOwnedCount = 0;
            let skippedWishlistedCount = 0;
            let skippedDuplicateInBinderCount = 0;

            for (const spec of candidateSpecs) {
                const key = buildWishlistSpecDedupKey(spec);
                if (seenBinderKeys.has(key)) {
                    skippedDuplicateInBinderCount += 1;
                    continue;
                }
                seenBinderKeys.add(key);

                if (existingWishlistKeys.has(key)) {
                    skippedWishlistedCount += 1;
                    continue;
                }
                if (!input.includeOwned && ownedCardIds.has(spec.cardId)) {
                    skippedOwnedCount += 1;
                    continue;
                }
                rowsToCreate.push({
                    id: randomUUID(),
                    userId: viewerUserId,
                    cardId: spec.cardId,
                    desiredVariant: spec.desiredVariant,
                    desiredCondition: spec.desiredCondition,
                    desiredGradingCompany: spec.desiredGradingCompany,
                    desiredGrade: spec.desiredGrade,
                    intent: WishlistIntent.NONE,
                    note: null,
                    targetPrice: null,
                    notifyEmail: false
                });
            }

            if (rowsToCreate.length > 0) {
                await prisma.wishlistItem.createMany({ data: rowsToCreate });
                await prisma.$executeRaw`SELECT pg_notify('sync_channel', ${viewerUserId})`;
                revalidateUserProfileCache(viewerUserId);
            }

            return {
                addedCount: rowsToCreate.length,
                skippedOwnedCount,
                skippedWishlistedCount,
                skippedCount:
                    skippedOwnedCount + skippedWishlistedCount + skippedDuplicateInBinderCount
            };
        })
});

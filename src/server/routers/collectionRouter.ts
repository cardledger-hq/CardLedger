import { router, protectedProcedure } from '../trpc';
import { z } from 'zod';
import { prisma } from '@/src/lib/prisma';
import { getPortfolioValue } from '@/src/services/portfolioService';
import { revalidateUserProfileCache } from '@/src/services/profileService';
import { getSseTokenSecret, signSseToken } from '@/src/lib/sseToken';
import { TRPCError } from '@trpc/server';
import {
    Card,
    CardCondition,
    CardVariant,
    GradingCompany,
    Prisma,
    TradeStatus
} from '@/prisma/generated/client';
import { isValidGrade, normalizeCertNumber } from '@/src/shared-types/grading';
import { round6dp } from '@/src/shared-types/money';
import { normalizeOptionalText } from '@/src/shared-types/binder';
import { MAX_TRADE_HIGHLIGHTS } from '@/src/shared-types/wishlist';
import {
    mapMarketStats as mapMarketStatsToVariants,
    toNullableRawPrice as toNullablePrice
} from '@/src/services/marketStatsMapper';

// Shared include + serializer for "entry with full card payload" responses so
// idempotent retries return the exact shape of a fresh create (audit B7).
const entryWithCardInclude = {
    card: {
        include: {
            set: true,
            rarity: true,
            marketStats: true,
            artist: true,
            types: { include: { type: true } },
            subtypes: { include: { subtype: true } },
            weaknesses: { include: { type: true } },
            resistances: { include: { type: true } }
        }
    }
} satisfies Prisma.CollectionEntryInclude;

type EntryWithCard = Prisma.CollectionEntryGetPayload<{ include: typeof entryWithCardInclude }>;

function serializeEntryWithCard(entry: EntryWithCard) {
    return {
        ...entry,
        purchasePrice: Number(entry.purchasePrice),
        customMarketValue: toNullablePrice(entry.customMarketValue),
        tradeStatus: entry.tradeStatus || TradeStatus.NONE,
        askingPrice: toNullablePrice(entry.askingPrice),
        tradeNote: entry.tradeNote ?? null,
        card: {
            ...entry.card,
            variants: mapMarketStatsToVariants(entry.card.marketStats)
        }
    };
}

// Helper to check if a variant physically exists on a card
function validateVariant(
    card: Pick<Card, 'hasNormal' | 'hasHolo' | 'hasReverse' | 'hasFirstEdition'>,
    requestedVariant: CardVariant
): CardVariant {
    let isValid = false;

    switch (requestedVariant) {
        case CardVariant.Normal:
            isValid = card.hasNormal;
            break;
        case CardVariant.Holo:
            isValid = card.hasHolo;
            break;
        case CardVariant.Reverse:
            isValid = card.hasReverse;
            break;
        case CardVariant.FirstEdition:
            isValid = card.hasFirstEdition;
            break;
    }

    if (isValid) return requestedVariant;

    // Fallback logic
    if (card.hasNormal) return CardVariant.Normal;
    if (card.hasHolo) return CardVariant.Holo;
    if (card.hasReverse) return CardVariant.Reverse;
    if (card.hasFirstEdition) return CardVariant.FirstEdition;

    return CardVariant.Normal;
}

interface ConditionGradingFields {
    condition: CardCondition;
    gradingCompany: GradingCompany | null;
    grade: string | null;
    certNumber: string | null;
    customMarketValue: number | null;
}

function validateNewConditionGrading(input: {
    condition: CardCondition;
    gradingCompany?: GradingCompany | null;
    grade?: string | null;
    certNumber?: string | null;
    customMarketValue?: number | null;
}): ConditionGradingFields {
    const certNumber = normalizeCertNumber(input.certNumber);
    const customMarketValue =
        input.customMarketValue === undefined ? null : input.customMarketValue;

    if (input.condition === CardCondition.nearMint) {
        if (
            input.gradingCompany != null ||
            input.grade != null ||
            certNumber !== null ||
            customMarketValue !== null
        ) {
            throw new TRPCError({
                code: 'BAD_REQUEST',
                message: 'Raw (nearMint) entries cannot include grading, cert, or custom market value fields.'
            });
        }
        return {
            condition: CardCondition.nearMint,
            gradingCompany: null,
            grade: null,
            certNumber: null,
            customMarketValue: null
        };
    }

    if (!input.gradingCompany || !isValidGrade(input.gradingCompany, input.grade)) {
        throw new TRPCError({
            code: 'BAD_REQUEST',
            message: `Invalid grade "${input.grade ?? ''}" for grading company "${input.gradingCompany ?? ''}".`
        });
    }

    if (customMarketValue !== null && (!Number.isFinite(customMarketValue) || customMarketValue < 0)) {
        throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Estimated value cannot be negative.'
        });
    }

    return {
        condition: CardCondition.graded,
        gradingCompany: input.gradingCompany,
        grade: input.grade!,
        certNumber,
        customMarketValue
    };
}

interface TradeFields {
    tradeStatus: TradeStatus;
    askingPrice: number | null;
    tradeNote: string | null;
}

function validateNewTradeFields(input: {
    tradeStatus: TradeStatus;
    askingPrice?: number | null;
    tradeNote?: string | null;
}): TradeFields {
    const askingPrice = input.askingPrice === undefined ? null : input.askingPrice;
    const tradeNote = normalizeOptionalText(input.tradeNote);

    if (askingPrice !== null && (!Number.isFinite(askingPrice) || askingPrice < 0)) {
        throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Asking price cannot be negative.'
        });
    }

    if (input.tradeStatus === TradeStatus.NONE && askingPrice !== null) {
        throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Asking price can only be set when the card is marked For Trade or For Sale.'
        });
    }

    return {
        tradeStatus: input.tradeStatus,
        askingPrice,
        tradeNote
    };
}

export const collectionRouter = router({
    /**
     * Gets all collection entries for the authenticated user.
     * Strictly owner-only so private cost basis (`purchasePrice`) and cert
     * numbers are never exposed to other callers.
     */
    getCollection: protectedProcedure.query(async ({ ctx }) => {
        const targetUserId = ctx.user.id;

        // Get the TRUE last modified date (including tombstones)
        const latestEntry = await prisma.collectionEntry.findFirst({
            where: { userId: targetUserId },
            orderBy: { updatedAt: 'desc' },
            select: { updatedAt: true }
        });
        const lastModified = latestEntry ? latestEntry.updatedAt.getTime() : Date.now();

        const entries = await prisma.collectionEntry.findMany({
            where: {
                userId: targetUserId,
                deletedAt: null
            },
            include: {
                card: {
                    include: {
                        set: true,
                        rarity: true,
                        marketStats: {
                            select: {
                                tcgNearMintLatest: true,
                                tcgNormalLatest: true,
                                tcgHoloLatest: true,
                                tcgReverseLatest: true,
                                tcgFirstEditionLatest: true,
                                tcgPlayerUpdatedAt: true
                            }
                        },
                        artist: true,
                        types: { include: { type: true } },
                        subtypes: { include: { subtype: true } },
                        weaknesses: { include: { type: true } },
                        resistances: { include: { type: true } }
                    }
                }
            },
            orderBy: { createdAt: 'desc' }
        });

        return {
            entries: entries.map((entry) => {
                const variants = mapMarketStatsToVariants(entry.card.marketStats);

                const defaultPrice = variants
                    ? (variants.tcgNearMint ??
                      variants.tcgNormal ??
                      variants.tcgHolo ??
                      variants.tcgReverse ??
                      variants.tcgFirstEdition ??
                      0)
                    : 0;

                return {
                    ...entry,
                    purchasePrice: Number(entry.purchasePrice),
                    variant: entry.variant || CardVariant.Normal,
                    condition: entry.condition || CardCondition.nearMint,
                    gradingCompany: entry.gradingCompany ?? null,
                    grade: entry.grade ?? null,
                    certNumber: entry.certNumber ?? null,
                    customMarketValue: toNullablePrice(entry.customMarketValue),
                    tradeStatus: entry.tradeStatus || TradeStatus.NONE,
                    askingPrice: toNullablePrice(entry.askingPrice),
                    tradeNote: entry.tradeNote ?? null,
                    card: {
                        ...entry.card,
                        price: defaultPrice,
                        variants: variants,
                        hasNormal: entry.card.hasNormal,
                        hasHolo: entry.card.hasHolo,
                        hasReverse: entry.card.hasReverse,
                        hasFirstEdition: entry.card.hasFirstEdition
                    }
                };
            }),
            lastModified
        };
    }),
    /**
     * Mints a short-lived HMAC-signed stream token for authenticating with the
     * standalone SSE sync server without sharing cookies across origins.
     */
    getSyncToken: protectedProcedure.query(({ ctx }) => {
        try {
            const secret = getSseTokenSecret();
            return signSseToken(ctx.user.id, secret);
        } catch (error) {
            console.error('[CollectionRouter] Failed to sign SSE token:', error);
            throw new TRPCError({
                code: 'INTERNAL_SERVER_ERROR',
                message: 'Real-time sync service is not configured.'
            });
        }
    }),
    /**
     * Adds a new card to a *logged-in* user's collection.
     * This is a protected procedure; it will fail if the user is not authenticated.
     */
    addToCollection: protectedProcedure
        .input(
            z.object({
                id: z.string(),
                cardId: z.string(),
                purchasePrice: z.number().finite().min(0, 'Price cannot be negative').transform(round6dp),
                variant: z.nativeEnum(CardVariant),
                condition: z.nativeEnum(CardCondition).default(CardCondition.nearMint),
                gradingCompany: z.nativeEnum(GradingCompany).nullable().optional(),
                grade: z.string().max(32).nullable().optional(),
                certNumber: z.string().max(64).nullable().optional(),
                customMarketValue: z
                    .number()
                    .finite()
                    .min(0, 'Estimated value cannot be negative')
                    .transform(round6dp)
                    .nullable()
                    .optional(),
                tradeStatus: z.nativeEnum(TradeStatus).default(TradeStatus.NONE),
                askingPrice: z
                    .number()
                    .finite()
                    .min(0, 'Asking price cannot be negative')
                    .transform(round6dp)
                    .nullable()
                    .optional(),
                tradeNote: z.string().max(280).nullable().optional(),
                // Outbox replays pass their capture time so causally-ordered
                // mutations (add → edit → delete) keep LWW ordering.
                clientTimestamp: z.number().optional()
            })
        )
        .mutation(async ({ input, ctx }) => {
            const {
                id,
                cardId,
                purchasePrice,
                variant,
                condition,
                gradingCompany,
                grade,
                certNumber,
                customMarketValue,
                tradeStatus,
                askingPrice,
                tradeNote
            } = input;
            const userId = ctx.user.id;

            // Idempotent retry support for offline outbox: a replayed ADD whose
            // original response was lost must not hit P2002 and drop the row
            // client-side (audit B7). Same pattern as wishlistRouter.
            const existingById = await prisma.collectionEntry.findFirst({
                where: { id, userId },
                include: entryWithCardInclude
            });
            if (existingById) {
                return serializeEntryWithCard(existingById);
            }

            // Fetch the Card first to validate capabilities
            const card = await prisma.card.findUnique({
                where: { id: cardId }
            });

            if (!card) {
                throw new TRPCError({
                    code: 'NOT_FOUND',
                    message: 'Card not found.'
                });
            }
            // Validate/Auto-correct the variant
            const validVariant = validateVariant(card, variant);
            const validatedGrading = validateNewConditionGrading({
                condition,
                gradingCompany,
                grade,
                certNumber,
                customMarketValue
            });
            const validatedTrade = validateNewTradeFields({
                tradeStatus,
                askingPrice,
                tradeNote
            });

            const newEntry = await prisma.collectionEntry.create({
                data: {
                    id,
                    userId,
                    cardId,
                    purchasePrice,
                    variant: validVariant,
                    ...validatedGrading,
                    ...validatedTrade,
                    // Stamp the capture-time LWW timestamp (syncedAt still
                    // auto-bumps for cross-device propagation).
                    updatedAt:
                        input.clientTimestamp !== undefined
                            ? new Date(input.clientTimestamp)
                            : undefined
                },
                include: entryWithCardInclude
            });
            // SSE:
            // Tells Postgres to broadcast a message to anyone listening
            await prisma.$executeRaw`SELECT pg_notify('sync_channel', ${ctx.user.id})`
            revalidateUserProfileCache(ctx.user.id);
            return serializeEntryWithCard(newEntry);
        }),
    /**
     * Updates an existing entry in the logged-in user's collection.
     * Protected to ensure only the owner can update it.
     */
    updateEntry: protectedProcedure
        .input(
            z.object({
                entryId: z.string(), // The ID of the CollectionEntry
                purchasePrice: z.number().finite().min(0, 'Price cannot be negative').transform(round6dp).optional(),
                variant: z.nativeEnum(CardVariant).optional(),
                createdAt: z.date().optional(),
                condition: z.nativeEnum(CardCondition).optional(),
                gradingCompany: z.nativeEnum(GradingCompany).nullable().optional(),
                grade: z.string().max(32).nullable().optional(),
                certNumber: z.string().max(64).nullable().optional(),
                customMarketValue: z
                    .number()
                    .finite()
                    .min(0, 'Estimated value cannot be negative')
                    .transform(round6dp)
                    .nullable()
                    .optional(),
                tradeStatus: z.nativeEnum(TradeStatus).optional(),
                askingPrice: z
                    .number()
                    .finite()
                    .min(0, 'Asking price cannot be negative')
                    .transform(round6dp)
                    .nullable()
                    .optional(),
                tradeNote: z.string().max(280).nullable().optional(),
                tradeHighlightRank: z.number().int().min(0).nullable().optional(),
                clientTimestamp: z.number()
            })
        )
        .mutation(async ({ input, ctx }) => {
            const { entryId, clientTimestamp, ...dataToUpdate } = input;

            const entry = await prisma.collectionEntry.findFirst({
                where: { id: entryId, userId: ctx.user.id },
                include: { card: true }
            });
            if (!entry) throw new TRPCError({ code: 'NOT_FOUND', message: 'Entry not found' });

            // LWW check:
            // If the database has a newer timestamp than the client's offline action, ignore the client
            if (entry.updatedAt.getTime() > clientTimestamp) {
                return { success: true, ignored: true, message: 'Stale write ignored' };
            }

            const updateData: Prisma.CollectionEntryUpdateInput = {};
            if (dataToUpdate.purchasePrice !== undefined) {
                updateData.purchasePrice = dataToUpdate.purchasePrice;
            }
            if (dataToUpdate.createdAt !== undefined) {
                updateData.createdAt = dataToUpdate.createdAt;
            }

            // If updating variant, validate it against the Card
            let validatedVariant: CardVariant | undefined;
            if (dataToUpdate.variant !== undefined) {
                validatedVariant = validateVariant(entry.card, dataToUpdate.variant);
                updateData.variant = validatedVariant;
            }

            const hasGradingUpdate =
                dataToUpdate.condition !== undefined ||
                dataToUpdate.gradingCompany !== undefined ||
                dataToUpdate.grade !== undefined ||
                dataToUpdate.certNumber !== undefined ||
                dataToUpdate.customMarketValue !== undefined;

            if (hasGradingUpdate) {
                const nextCondition = dataToUpdate.condition ?? entry.condition;

                if (nextCondition === CardCondition.nearMint) {
                    if (dataToUpdate.condition === CardCondition.nearMint) {
                        // Switching back to raw clears all slab-only fields atomically
                        updateData.condition = CardCondition.nearMint;
                        updateData.gradingCompany = null;
                        updateData.grade = null;
                        updateData.certNumber = null;
                        updateData.customMarketValue = null;
                    } else {
                        throw new TRPCError({
                            code: 'BAD_REQUEST',
                            message: 'Cannot update grading fields on a raw (nearMint) entry.'
                        });
                    }
                } else {
                    const nextCompany =
                        dataToUpdate.gradingCompany !== undefined
                            ? dataToUpdate.gradingCompany
                            : entry.gradingCompany;
                    const nextGrade =
                        dataToUpdate.grade !== undefined ? dataToUpdate.grade : entry.grade;

                    if (!nextCompany || !isValidGrade(nextCompany, nextGrade)) {
                        throw new TRPCError({
                            code: 'BAD_REQUEST',
                            message: `Invalid grade "${nextGrade ?? ''}" for grading company "${nextCompany ?? ''}".`
                        });
                    }

                    updateData.condition = CardCondition.graded;
                    updateData.gradingCompany = nextCompany;
                    updateData.grade = nextGrade;

                    if (dataToUpdate.certNumber !== undefined) {
                        updateData.certNumber = normalizeCertNumber(dataToUpdate.certNumber);
                    }
                    if (dataToUpdate.customMarketValue !== undefined) {
                        updateData.customMarketValue = dataToUpdate.customMarketValue;
                    }
                }
            }

            const hasTradeUpdate =
                dataToUpdate.tradeStatus !== undefined ||
                dataToUpdate.askingPrice !== undefined ||
                dataToUpdate.tradeNote !== undefined ||
                dataToUpdate.tradeHighlightRank !== undefined;

            if (hasTradeUpdate) {
                const nextTradeStatus = dataToUpdate.tradeStatus ?? entry.tradeStatus;
                if (dataToUpdate.tradeStatus !== undefined) {
                    updateData.tradeStatus = dataToUpdate.tradeStatus;
                }

                if (nextTradeStatus === TradeStatus.NONE) {
                    if (dataToUpdate.tradeStatus === TradeStatus.NONE) {
                        // Switching back to NONE clears askingPrice + highlight atomically
                        updateData.askingPrice = null;
                        updateData.tradeHighlightRank = null;
                    } else if (
                        dataToUpdate.askingPrice !== undefined &&
                        dataToUpdate.askingPrice !== null
                    ) {
                        throw new TRPCError({
                            code: 'BAD_REQUEST',
                            message:
                                'Asking price can only be set when the card is marked For Trade or For Sale.'
                        });
                    }
                } else if (dataToUpdate.askingPrice !== undefined) {
                    updateData.askingPrice = dataToUpdate.askingPrice;
                }

                if (dataToUpdate.tradeNote !== undefined) {
                    updateData.tradeNote = normalizeOptionalText(dataToUpdate.tradeNote);
                }

                if (dataToUpdate.tradeHighlightRank !== undefined) {
                    if (nextTradeStatus === TradeStatus.NONE && dataToUpdate.tradeHighlightRank !== null) {
                        throw new TRPCError({
                            code: 'BAD_REQUEST',
                            message:
                                'Highlight is only available when the card is marked For Trade or For Sale.'
                        });
                    }
                    updateData.tradeHighlightRank = dataToUpdate.tradeHighlightRank;
                }
            }

            // `updatedAt` doubles as the listing-recency signal ("Updated 3d ago"),
            // so only listing-surface edits may advance it. Curation (highlight
            // rank) and private fields (cert, cost basis, custom slab value) keep
            // the previous timestamp.
            const isListingSurfaceUpdate =
                dataToUpdate.tradeStatus !== undefined ||
                dataToUpdate.askingPrice !== undefined ||
                dataToUpdate.tradeNote !== undefined ||
                dataToUpdate.variant !== undefined ||
                dataToUpdate.condition !== undefined ||
                dataToUpdate.gradingCompany !== undefined ||
                dataToUpdate.grade !== undefined;
            if (!isListingSurfaceUpdate) {
                updateData.updatedAt = entry.updatedAt;
            } else {
                // Stamp the capture-time LWW timestamp so causally-ordered
                // outbox replays (add → edit → delete) preserve ordering;
                // syncedAt still auto-bumps for delta sync.
                updateData.updatedAt = new Date(clientTimestamp);
            }

            await prisma.collectionEntry.update({
                where: {
                    id: entryId
                },
                data: updateData
            });

            // SSE:
            // Tells Postgres to broadcast a message to anyone listening
            await prisma.$executeRaw`SELECT pg_notify('sync_channel', ${ctx.user.id})`         
            revalidateUserProfileCache(ctx.user.id);
            return {
                success: true,
                variant: validatedVariant ?? dataToUpdate.variant
            };
        }),
    /**
     * Toggles owner-curated FT/FS highlight (pin-to-top) for a copy.
     * Highlighted entries sort by `tradeHighlightRank` ASC ahead of the rest.
     */
    setTradeHighlight: protectedProcedure
        .input(
            z.object({
                entryId: z.string(),
                highlighted: z.boolean()
            })
        )
        .mutation(async ({ input, ctx }) => {
            const entry = await prisma.collectionEntry.findFirst({
                where: { id: input.entryId, userId: ctx.user.id, deletedAt: null }
            });
            if (!entry) throw new TRPCError({ code: 'NOT_FOUND', message: 'Entry not found' });

            if (!input.highlighted) {
                await prisma.collectionEntry.update({
                    where: { id: input.entryId },
                    // Pinning is curation, not a listing change — keep `updatedAt`
                    // (the listing-recency signal) untouched.
                    data: { tradeHighlightRank: null, updatedAt: entry.updatedAt }
                });
                await prisma.$executeRaw`SELECT pg_notify('sync_channel', ${ctx.user.id})`;
                revalidateUserProfileCache(ctx.user.id);
                return { success: true, tradeHighlightRank: null };
            }

            if (entry.tradeStatus === TradeStatus.NONE) {
                throw new TRPCError({
                    code: 'BAD_REQUEST',
                    message:
                        'Highlight is only available when the card is marked For Trade or For Sale.'
                });
            }

            const highlightedCount = await prisma.collectionEntry.count({
                where: {
                    userId: ctx.user.id,
                    deletedAt: null,
                    tradeHighlightRank: { not: null },
                    tradeStatus: { not: TradeStatus.NONE },
                    id: { not: input.entryId }
                }
            });
            if (highlightedCount >= MAX_TRADE_HIGHLIGHTS) {
                throw new TRPCError({
                    code: 'BAD_REQUEST',
                    message: `You can highlight up to ${MAX_TRADE_HIGHLIGHTS} Trade cards. Unhighlight one first.`
                });
            }

            // Append to the end of the existing highlight order.
            const top = await prisma.collectionEntry.findFirst({
                where: {
                    userId: ctx.user.id,
                    deletedAt: null,
                    tradeHighlightRank: { not: null },
                    tradeStatus: { not: TradeStatus.NONE }
                },
                orderBy: { tradeHighlightRank: 'desc' },
                select: { tradeHighlightRank: true }
            });
            const nextRank = (top?.tradeHighlightRank ?? -1) + 1;

            await prisma.collectionEntry.update({
                where: { id: input.entryId },
                data: { tradeHighlightRank: nextRank, updatedAt: entry.updatedAt }
            });
            await prisma.$executeRaw`SELECT pg_notify('sync_channel', ${ctx.user.id})`;
            revalidateUserProfileCache(ctx.user.id);
            return { success: true, tradeHighlightRank: nextRank };
        }),
    /**
     * Swaps the highlight positions of two pinned FT/FS copies (drag reorder).
     * Both must currently be highlighted; `updatedAt` stays untouched because
     * reordering is curation, not a listing change.
     */
    swapTradeHighlights: protectedProcedure
        .input(
            z.object({
                entryId: z.string(),
                otherEntryId: z.string()
            })
        )
        .mutation(async ({ input, ctx }) => {
            if (input.entryId === input.otherEntryId) {
                return { success: true };
            }
            const [a, b] = await Promise.all([
                prisma.collectionEntry.findFirst({
                    where: {
                        id: input.entryId,
                        userId: ctx.user.id,
                        deletedAt: null,
                        tradeHighlightRank: { not: null }
                    },
                    select: { id: true, updatedAt: true, tradeHighlightRank: true }
                }),
                prisma.collectionEntry.findFirst({
                    where: {
                        id: input.otherEntryId,
                        userId: ctx.user.id,
                        deletedAt: null,
                        tradeHighlightRank: { not: null }
                    },
                    select: { id: true, updatedAt: true, tradeHighlightRank: true }
                })
            ]);
            if (!a || !b) {
                throw new TRPCError({
                    code: 'NOT_FOUND',
                    message: 'Both cards must be highlighted Trade listings to reorder them.'
                });
            }
            await prisma.$transaction([
                prisma.collectionEntry.update({
                    where: { id: a.id },
                    data: { tradeHighlightRank: b.tradeHighlightRank, updatedAt: a.updatedAt }
                }),
                prisma.collectionEntry.update({
                    where: { id: b.id },
                    data: { tradeHighlightRank: a.tradeHighlightRank, updatedAt: b.updatedAt }
                })
            ]);
            await prisma.$executeRaw`SELECT pg_notify('sync_channel', ${ctx.user.id})`;
            revalidateUserProfileCache(ctx.user.id);
            return { success: true };
        }),
    /**
     * Removes an entry from the logged-in user's collection.
     * Protected to ensure only the owner can delete it.
     */
    removeFromCollection: protectedProcedure
        .input(z.object({ 
            entryId: z.string(),
            clientTimestamp: z.number() 
        }))
        .mutation(async ({ input, ctx }) => {
            const { entryId, clientTimestamp } = input;

            const entry = await prisma.collectionEntry.findFirst({
                where: { id: entryId, userId: ctx.user.id }
            });

            if (!entry) return { success: true };

            // LWW conflict referee
            // If a card was updated AFTER deletion, exit
            if (entry.updatedAt.getTime() > clientTimestamp) {
                return { success: true, ignored: true, message: 'Card was updated more recently' };
            }

            // Create tombstones atomically: because CollectionEntry uses soft deletes
            // (`deletedAt`), Postgres ON DELETE CASCADE does not run. Soft-delete any
            // referencing BinderEntry rows in the same transaction so binder pockets
            // vacate cleanly across devices.
            const deletedAt = new Date(clientTimestamp);
            await prisma.$transaction(async (tx) => {
                await tx.collectionEntry.update({
                    where: { id: entryId },
                    data: { deletedAt }
                });
                await tx.binderEntry.updateMany({
                    where: {
                        collectionEntryId: entryId,
                        deletedAt: null
                    },
                    data: { deletedAt }
                });
                const deletedShowcase = await tx.showcaseCard.deleteMany({
                    where: {
                        collectionEntryId: entryId
                    }
                });
                if ((deletedShowcase?.count ?? 0) > 0) {
                    await tx.user.update({
                        where: { id: ctx.user.id },
                        data: { updatedAt: new Date() }
                    });
                }
            });

            // SSE:
            // Tells Postgres to broadcast a message to anyone listening
            await prisma.$executeRaw`SELECT pg_notify('sync_channel', ${ctx.user.id})`         
            revalidateUserProfileCache(ctx.user.id);
            return { success: true };
        }),
    getPortfolioHistory: protectedProcedure
        // timeZone buckets chart days on the requester's local calendar
        // (audit G12/bucketing).
        .input(z.object({ timeZone: z.string().max(64).optional() }).optional())
        .query(async ({ input, ctx }) => {
            return await getPortfolioValue(ctx.user.id, {
                timeZone: input?.timeZone
            });
        }),
    pullChanges: protectedProcedure
        .input(z.object({ lastSynced: z.number() }))
        .query(async ({ input, ctx }) => {
            // `syncedAt` (not `updatedAt`) is the delta-sync cursor: `updatedAt`
            // is frozen for curation/private edits because it doubles as the
            // public listing-recency signal, so it cannot key incremental pulls. (A3)
            const changes = await prisma.collectionEntry.findMany({
                where: {
                    userId: ctx.user.id,
                    syncedAt: { gt: new Date(input.lastSynced) }
                },
                include: {
                    card: {
                        include: {
                            set: true,
                            rarity: true,
                            marketStats: true,
                            artist: true,
                            types: { include: { type: true } },
                            subtypes: { include: { subtype: true } },
                            weaknesses: { include: { type: true } },
                            resistances: { include: { type: true } }
                        }
                    }
                }
            });

            // Find the exact highest DB timestamp in the returned rows
            // We strictly use the DB's timestamps instead of Date.now() to prevent
            // clock-drift issues between the Node server and Postgres.
            const newTimestamp = changes.length > 0
                ? Math.max(...changes.map(c => c.syncedAt.getTime()))
                : input.lastSynced; // If no changes, keep the cursor where it is

            return {
                changes: changes.map((entry) => {
                    const variants = mapMarketStatsToVariants(entry.card.marketStats);
                    const defaultPrice = variants ? (variants.tcgNearMint ?? variants.tcgNormal ?? 0) : 0;

                    return {
                        ...entry,
                        // Prisma returns Decimal objects; convert to standard JS Number for JSON serialization
                        purchasePrice: Number(entry.purchasePrice),
                        variant: entry.variant || CardVariant.Normal,
                        condition: entry.condition || CardCondition.nearMint,
                        gradingCompany: entry.gradingCompany ?? null,
                        grade: entry.grade ?? null,
                        certNumber: entry.certNumber ?? null,
                        customMarketValue: toNullablePrice(entry.customMarketValue),
                        tradeStatus: entry.tradeStatus || TradeStatus.NONE,
                        askingPrice: toNullablePrice(entry.askingPrice),
                        tradeNote: entry.tradeNote ?? null,
                        card: {
                            ...entry.card,
                            price: defaultPrice,
                            variants: variants,
                            hasNormal: entry.card.hasNormal,
                            hasHolo: entry.card.hasHolo,
                            hasReverse: entry.card.hasReverse,
                            hasFirstEdition: entry.card.hasFirstEdition
                        }
                    };
                }),
                timestamp: newTimestamp
            };
        }),
});

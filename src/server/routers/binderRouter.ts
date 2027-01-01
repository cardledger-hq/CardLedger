import { router, protectedProcedure } from '../trpc';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { prisma } from '@/src/lib/prisma';
import { revalidateUserProfileCache } from '@/src/services/profileService';
import { revalidatePublicBinderCache } from '@/src/services/publicBinderService';
import { purgeBinderOgImage } from '@/src/services/ogImageService';
import { loadPublicBinderSpecsForViewer } from '@/src/server/lib/publicBinderAccess';
import { TRPCError } from '@trpc/server';
import {
    BinderVisibility,
    CardCondition,
    CardVariant,
    GradingCompany,
    Prisma
} from '@/prisma/generated/client';
import { normalizeCardArtCrop } from '@/src/shared-types/profile';
import {
    BINDER_COLORS,
    BinderResizeMode,
    computeBinderResizeMoves,
    DEFAULT_BINDER_COLS,
    DEFAULT_BINDER_ROWS,
    findNextAvailableSlotIndex,
    isValidBinderDimensions,
    isValidCustomSlug,
    MAX_BINDER_SLOT_INDEX,
    MAX_FORK_BINDER_SLOTS,
    normalizeDesiredGrading,
    normalizeOptionalText,
    RESIZE_TEMP_SLOT_OFFSET,
    resolveUniqueBinderSlug
} from '@/src/shared-types/binder';

const coverCropSchema = z
    .object({
        x: z.number().min(0).max(100),
        y: z.number().min(0).max(100),
        zoom: z.number().min(1).max(4),
        rotate: z.number().min(-180).max(180).optional()
    })
    .nullable()
    .optional();

const colorSchema = z.enum(BINDER_COLORS).nullable().optional();

/** Postlude for binder mutations: sync notify + profile/public binder cache busts (audit C9). */
async function notifyBinderChanged(userId: string, binderId?: string): Promise<void> {
    await prisma.$executeRaw`SELECT pg_notify('sync_channel', ${userId})`;
    revalidateUserProfileCache(userId);
    if (binderId) {
        revalidatePublicBinderCache({ userId, binderId });
    }
}

/**
 * LWW contested-pocket resolution shared by addEntry/moveEntry (audit C10):
 * the newer write wins `requestedSlot`; the older one shifts losslessly to the
 * next free pocket. `incomingEntryId` is null when the incoming row is created
 * by the caller at the returned slot.
 */
async function applyLwwDisplacement(
    tx: Prisma.TransactionClient,
    params: {
        occupant: { id: string; updatedAt: Date };
        incomingEntryId: string | null;
        requestedSlot: number;
        clientTimestamp: number;
        occupiedSlots: ReadonlySet<number>;
    }
): Promise<{ finalSlotForIncoming: number }> {
    const { occupant, incomingEntryId, requestedSlot, clientTimestamp, occupiedSlots } = params;
    const nextFreeSlot = findNextAvailableSlotIndex(occupiedSlots);

    if (clientTimestamp >= occupant.updatedAt.getTime()) {
        // Incoming write is newer (LWW): incoming wins requestedSlot;
        // displaced older occupant shifts losslessly to nextFreeSlot.
        await tx.binderEntry.update({
            where: { id: occupant.id },
            data: { slotIndex: nextFreeSlot, updatedAt: new Date(clientTimestamp) }
        });
        if (incomingEntryId !== null) {
            await tx.binderEntry.update({
                where: { id: incomingEntryId },
                data: { slotIndex: requestedSlot, updatedAt: new Date(clientTimestamp) }
            });
        }
        return { finalSlotForIncoming: requestedSlot };
    }

    // Existing occupant is strictly newer: occupant keeps requestedSlot;
    // incoming write shifts losslessly to nextFreeSlot.
    if (incomingEntryId !== null) {
        await tx.binderEntry.update({
            where: { id: incomingEntryId },
            data: { slotIndex: nextFreeSlot, updatedAt: new Date(clientTimestamp) }
        });
    }
    return { finalSlotForIncoming: nextFreeSlot };
}

function serializeBinder<
    T extends {
        coverCrop: Prisma.JsonValue | null;
        description: string | null;
        color: string | null;
        coverCardId: string | null;
    }
>(binder: T) {
    return {
        ...binder,
        description: binder.description ?? null,
        color: binder.color ?? null,
        coverCardId: binder.coverCardId ?? null,
        coverCrop: normalizeCardArtCrop(binder.coverCrop)
    };
}

const BINDER_CLIENT_SELECT = {
    id: true,
    createdAt: true,
    updatedAt: true,
    syncedAt: true,
    deletedAt: true,
    userId: true,
    name: true,
    slug: true,
    description: true,
    visibility: true,
    cols: true,
    rows: true,
    hidePrices: true,
    color: true,
    coverCardId: true,
    coverCrop: true
} as const;

export const binderRouter = router({
    /**
     * Fetches all active binders and active binder entries for the signed-in user.
     */
    getBinders: protectedProcedure.query(async ({ ctx }) => {
        const userId = ctx.user.id;

        const [latestBinder, latestEntry, binders, entries] = await Promise.all([
            prisma.binder.findFirst({
                where: { userId },
                orderBy: { updatedAt: 'desc' },
                select: { updatedAt: true }
            }),
            prisma.binderEntry.findFirst({
                where: { binder: { userId } },
                orderBy: { updatedAt: 'desc' },
                select: { updatedAt: true }
            }),
            prisma.binder.findMany({
                where: { userId, deletedAt: null },
                orderBy: { createdAt: 'asc' },
                select: BINDER_CLIENT_SELECT
            }),
            prisma.binderEntry.findMany({
                where: {
                    binder: { userId, deletedAt: null },
                    deletedAt: null
                },
                orderBy: [{ binderId: 'asc' }, { slotIndex: 'asc' }]
            })
        ]);

        const timestamps = [
            latestBinder?.updatedAt.getTime(),
            latestEntry?.updatedAt.getTime()
        ].filter((t): t is number => typeof t === 'number');

        const lastModified = timestamps.length > 0 ? Math.max(...timestamps) : Date.now();

        return {
            binders: binders.map(serializeBinder),
            entries,
            lastModified
        };
    }),

    /**
     * Delta sync query returning binders and binder entries modified after `lastSynced`
     * (including soft-delete tombstones).
     */
    pullChanges: protectedProcedure
        .input(z.object({ lastSynced: z.number() }))
        .query(async ({ input, ctx }) => {
            const userId = ctx.user.id;
            const since = new Date(input.lastSynced);

            const [binders, entries] = await Promise.all([
                prisma.binder.findMany({
                    where: {
                        userId,
                        syncedAt: { gt: since }
                    },
                    select: BINDER_CLIENT_SELECT
                }),
                prisma.binderEntry.findMany({
                    where: {
                        binder: { userId },
                        syncedAt: { gt: since }
                    }
                })
            ]);

            const allTimestamps = [
                ...binders.map((b) => b.syncedAt.getTime()),
                ...entries.map((e) => e.syncedAt.getTime())
            ];

            const timestamp =
                allTimestamps.length > 0 ? Math.max(...allTimestamps) : input.lastSynced;

            return {
                binders: binders.map(serializeBinder),
                entries,
                timestamp
            };
        }),

    /**
     * Creates a new custom binder with validated grid dimensions and a unique active slug.
     */
    createBinder: protectedProcedure
        .input(
            z.object({
                id: z.string().min(1),
                name: z.string().trim().min(1, 'Binder name is required').max(80),
                slug: z.string().trim().max(60).optional(),
                description: z.string().max(500).nullable().optional(),
                visibility: z.nativeEnum(BinderVisibility).default(BinderVisibility.PUBLIC),
                cols: z.number().int().default(DEFAULT_BINDER_COLS),
                rows: z.number().int().default(DEFAULT_BINDER_ROWS),
                hidePrices: z.boolean().default(false),
                color: colorSchema,
                coverCardId: z.string().nullable().optional(),
                coverCrop: coverCropSchema,
                // Outbox replays pass their capture time so causally-ordered
                // mutations keep LWW ordering (G25).
                clientTimestamp: z.number().optional()
            })
        )
        .mutation(async ({ input, ctx }) => {
            const userId = ctx.user.id;

            // Idempotent retry support for offline outbox (e.g. response dropped after commit)
            const existingById = await prisma.binder.findFirst({
                where: { id: input.id, userId },
                select: BINDER_CLIENT_SELECT
            });
            if (existingById) {
                return serializeBinder(existingById);
            }

            if (!isValidBinderDimensions(input.cols, input.rows)) {
                throw new TRPCError({
                    code: 'BAD_REQUEST',
                    message: `Invalid binder layout "${input.cols}x${input.rows}". Allowed presets: 2x2, 3x3, 4x3.`
                });
            }

            if (input.coverCardId) {
                const coverCard = await prisma.card.findUnique({
                    where: { id: input.coverCardId },
                    select: { id: true }
                });
                if (!coverCard) {
                    throw new TRPCError({
                        code: 'NOT_FOUND',
                        message: 'Cover card not found.'
                    });
                }
            }

            const existingBinders = await prisma.binder.findMany({
                where: { userId, deletedAt: null },
                select: { slug: true }
            });
            const existingSlugs = existingBinders.map((b) => b.slug);

            let resolvedSlug: string;
            if (input.slug) {
                const normalized = input.slug.toLowerCase();
                if (!isValidCustomSlug(normalized)) {
                    throw new TRPCError({
                        code: 'BAD_REQUEST',
                        message:
                            'Slug must use lowercase letters, numbers, and hyphens, and cannot be a reserved route name.'
                    });
                }
                if (existingSlugs.some((s) => s.toLowerCase() === normalized)) {
                    throw new TRPCError({
                        code: 'CONFLICT',
                        message: `You already have a binder with slug "${normalized}".`
                    });
                }
                resolvedSlug = normalized;
            } else {
                resolvedSlug = resolveUniqueBinderSlug(input.name, existingSlugs);
            }

            const binder = await prisma.binder.create({
                data: {
                    id: input.id,
                    userId,
                    name: input.name,
                    slug: resolvedSlug,
                    updatedAt:
                        input.clientTimestamp !== undefined
                            ? new Date(input.clientTimestamp)
                            : undefined,
                    description: normalizeOptionalText(input.description),
                    visibility: input.visibility,
                    cols: input.cols,
                    rows: input.rows,
                    hidePrices: input.hidePrices,
                    color: input.color ?? null,
                    coverCardId: input.coverCardId ?? null,
                    coverCrop: input.coverCrop ?? Prisma.DbNull
                },
                select: BINDER_CLIENT_SELECT
            });

            await notifyBinderChanged(userId, binder.id);

            return serializeBinder(binder);
        }),

    /**
     * Updates binder metadata (name, optional explicit slug, description, visibility, styling).
     * Renaming `name` keeps `slug` stable unless `slug` is explicitly provided.
     */
    updateBinder: protectedProcedure
        .input(
            z.object({
                binderId: z.string().min(1),
                name: z.string().trim().min(1).max(80).optional(),
                slug: z.string().trim().max(60).optional(),
                description: z.string().max(500).nullable().optional(),
                visibility: z.nativeEnum(BinderVisibility).optional(),
                hidePrices: z.boolean().optional(),
                color: colorSchema,
                coverCardId: z.string().nullable().optional(),
                coverCrop: coverCropSchema,
                clientTimestamp: z.number()
            })
        )
        .mutation(async ({ input, ctx }) => {
            const { binderId, clientTimestamp, ...updates } = input;
            const userId = ctx.user.id;

            const binder = await prisma.binder.findFirst({
                where: { id: binderId, userId, deletedAt: null },
                select: BINDER_CLIENT_SELECT
            });
            if (!binder) {
                throw new TRPCError({ code: 'NOT_FOUND', message: 'Binder not found.' });
            }

            if (binder.updatedAt.getTime() > clientTimestamp) {
                return { success: true, ignored: true, binder: serializeBinder(binder) };
            }

            const data: Prisma.BinderUpdateInput = {};

            if (updates.name !== undefined) data.name = updates.name;
            if (updates.description !== undefined) {
                data.description = normalizeOptionalText(updates.description);
            }
            if (updates.visibility !== undefined) data.visibility = updates.visibility;
            if (updates.hidePrices !== undefined) data.hidePrices = updates.hidePrices;
            if (updates.color !== undefined) data.color = updates.color;
            if (updates.coverCrop !== undefined) {
                data.coverCrop = updates.coverCrop === null ? Prisma.DbNull : updates.coverCrop;
            }

            if (updates.coverCardId !== undefined) {
                if (updates.coverCardId === null) {
                    data.coverCard = { disconnect: true };
                    data.coverCrop = Prisma.DbNull;
                } else {
                    const card = await prisma.card.findUnique({
                        where: { id: updates.coverCardId },
                        select: { id: true }
                    });
                    if (!card) {
                        throw new TRPCError({ code: 'NOT_FOUND', message: 'Cover card not found.' });
                    }
                    data.coverCard = { connect: { id: updates.coverCardId } };
                }
            }

            if (updates.slug !== undefined) {
                const normalized = updates.slug.toLowerCase();
                if (!isValidCustomSlug(normalized)) {
                    throw new TRPCError({
                        code: 'BAD_REQUEST',
                        message:
                            'Slug must use lowercase letters, numbers, and hyphens, and cannot be a reserved route name.'
                    });
                }
                if (normalized !== binder.slug.toLowerCase()) {
                    const conflict = await prisma.binder.findFirst({
                        where: {
                            userId,
                            slug: normalized,
                            deletedAt: null,
                            id: { not: binderId }
                        },
                        select: { id: true }
                    });
                    if (conflict) {
                        throw new TRPCError({
                            code: 'CONFLICT',
                            message: `You already have a binder with slug "${normalized}".`
                        });
                    }
                    data.slug = normalized;
                }
            }

            data.updatedAt = new Date(clientTimestamp);
            const updated = await prisma.binder.update({
                where: { id: binderId },
                data,
                select: BINDER_CLIENT_SELECT
            });

            if (updated.visibility === BinderVisibility.PRIVATE) {
                await purgeBinderOgImage(binderId).catch(() => {});
            }

            await notifyBinderChanged(userId, binderId);

            return { success: true, ignored: false, binder: serializeBinder(updated) };
        }),

    /**
     * Soft-deletes a binder and all active entries inside it atomically.
     */
    deleteBinder: protectedProcedure
        .input(
            z.object({
                binderId: z.string().min(1),
                clientTimestamp: z.number()
            })
        )
        .mutation(async ({ input, ctx }) => {
            const { binderId, clientTimestamp } = input;
            const userId = ctx.user.id;

            const binder = await prisma.binder.findFirst({
                where: { id: binderId, userId },
                select: { id: true, updatedAt: true }
            });
            if (!binder) return { success: true, ignored: false };

            if (binder.updatedAt.getTime() > clientTimestamp) {
                return { success: true, ignored: true };
            }

            await purgeBinderOgImage(binderId).catch(() => {});

            const deletedAt = new Date(clientTimestamp);
            await prisma.$transaction(async (tx) => {
                await tx.binder.update({
                    where: { id: binderId },
                    data: { deletedAt, updatedAt: new Date(clientTimestamp) },
                    select: { id: true }
                });
                await tx.binderEntry.updateMany({
                    where: { binderId, deletedAt: null },
                    data: { deletedAt, updatedAt: new Date(clientTimestamp) }
                });
                await tx.user.updateMany({
                    where: { id: userId, showcaseBinderId: binderId },
                    data: { showcaseBinderId: null }
                });
            });

            await notifyBinderChanged(userId, binderId);

            return { success: true, ignored: false };
        }),

    /**
     * Safely resizes a binder (`2x2`, `3x3`, `4x3`) inside a single transaction.
     * Uses a positive temporary offset (`+1_000_000`) to avoid partial unique-index
     * collisions while preserving `CHECK ("slotIndex" >= 0)`.
     */
    resizeBinder: protectedProcedure
        .input(
            z.object({
                binderId: z.string().min(1),
                cols: z.number().int(),
                rows: z.number().int(),
                mode: z.enum(['keep_pages', 'reflow', 'compact']).optional(),
                clientTimestamp: z.number()
            })
        )
        .mutation(async ({ input, ctx }) => {
            const { binderId, cols, rows, mode, clientTimestamp } = input;
            const userId = ctx.user.id;

            if (!isValidBinderDimensions(cols, rows)) {
                throw new TRPCError({
                    code: 'BAD_REQUEST',
                    message: `Invalid binder layout "${cols}x${rows}". Allowed presets: 2x2, 3x3, 4x3.`
                });
            }

            const binder = await prisma.binder.findFirst({
                where: { id: binderId, userId, deletedAt: null },
                select: { id: true, cols: true, rows: true, updatedAt: true }
            });
            if (!binder) {
                throw new TRPCError({ code: 'NOT_FOUND', message: 'Binder not found.' });
            }

            if (binder.updatedAt.getTime() > clientTimestamp) {
                return {
                    success: true,
                    ignored: true,
                    appliedMode: 'keep_pages' as BinderResizeMode,
                    movedCount: 0
                };
            }

            const result = await prisma.$transaction(async (tx) => {
                const activeEntries = await tx.binderEntry.findMany({
                    where: { binderId, deletedAt: null },
                    select: { id: true, slotIndex: true },
                    orderBy: { slotIndex: 'asc' }
                });

                let plan;
                try {
                    plan = computeBinderResizeMoves(
                        activeEntries,
                        binder.cols,
                        binder.rows,
                        cols,
                        rows,
                        mode
                    );
                } catch (err) {
                    throw new TRPCError({
                        code: 'BAD_REQUEST',
                        message: err instanceof Error ? err.message : 'Invalid resize mode.'
                    });
                }

                if (plan.moves.length > 0) {
                    // Pass 1: shift all moving entries into a disjoint temporary slot band (>= 1_000_000)
                    for (const move of plan.moves) {
                        await tx.binderEntry.update({
                            where: { id: move.id },
                            data: {
                                slotIndex: move.oldSlotIndex + RESIZE_TEMP_SLOT_OFFSET,
                                updatedAt: new Date(clientTimestamp)
                            }
                        });
                    }
                    // Pass 2: assign final remapped slot indices (also bumps updatedAt)
                    for (const move of plan.moves) {
                        await tx.binderEntry.update({
                            where: { id: move.id },
                            data: {
                                slotIndex: move.newSlotIndex,
                                updatedAt: new Date(clientTimestamp)
                            }
                        });
                    }
                }

                const updatedBinder = await tx.binder.update({
                    where: { id: binderId },
                    data: { cols, rows, updatedAt: new Date(clientTimestamp) },
                    select: BINDER_CLIENT_SELECT
                });

                const updatedEntries = await tx.binderEntry.findMany({
                    where: { binderId, deletedAt: null },
                    orderBy: { slotIndex: 'asc' }
                });

                return {
                    binder: serializeBinder(updatedBinder),
                    entries: updatedEntries,
                    appliedMode: plan.appliedMode,
                    movedCount: plan.moves.length
                };
            });

            await notifyBinderChanged(userId, binderId);

            return {
                success: true,
                ignored: false,
                ...result
            };
        }),

    /**
     * Adds an owned CollectionEntry OR an unowned Chase Slot into a binder.
     * On offline `slotIndex` collisions, the latest write wins the contested pocket
     * and the older entry shifts deterministically to the next available empty slot.
     */
    addEntry: protectedProcedure
        .input(
            z.object({
                id: z.string().min(1),
                binderId: z.string().min(1),
                slotIndex: z.number().int().min(0).max(MAX_BINDER_SLOT_INDEX).optional(),
                collectionEntryId: z.string().min(1).nullable().optional(),
                cardId: z.string().min(1).nullable().optional(),
                desiredVariant: z.nativeEnum(CardVariant).nullable().optional(),
                desiredCondition: z.nativeEnum(CardCondition).nullable().optional(),
                desiredGradingCompany: z.nativeEnum(GradingCompany).nullable().optional(),
                desiredGrade: z.string().max(32).nullable().optional(),
                note: z.string().max(280).nullable().optional(),
                replaceOccupant: z.boolean().default(false),
                clientTimestamp: z.number()
            })
        )
        .mutation(async ({ input, ctx }) => {
            const userId = ctx.user.id;

            // Idempotent retry support for offline outbox
            const existingById = await prisma.binderEntry.findFirst({
                where: { id: input.id, binder: { userId } }
            });
            if (existingById) {
                return { entry: existingById, needsPull: false };
            }

            const isOwned = Boolean(input.collectionEntryId);
            const isChase = Boolean(input.cardId);

            if (isOwned === isChase) {
                throw new TRPCError({
                    code: 'BAD_REQUEST',
                    message:
                        'A binder slot must reference either an owned collectionEntryId or a chase cardId (not both).'
                });
            }

            const binder = await prisma.binder.findFirst({
                where: { id: input.binderId, userId, deletedAt: null },
                select: { id: true }
            });
            if (!binder) {
                throw new TRPCError({ code: 'NOT_FOUND', message: 'Binder not found.' });
            }

            let desiredFields = {
                desiredVariant: null as CardVariant | null,
                desiredCondition: null as CardCondition | null,
                desiredGradingCompany: null as GradingCompany | null,
                desiredGrade: null as string | null
            };

            if (isOwned) {
                if (
                    input.desiredVariant != null ||
                    input.desiredCondition != null ||
                    input.desiredGradingCompany != null ||
                    normalizeOptionalText(input.desiredGrade) !== null
                ) {
                    throw new TRPCError({
                        code: 'BAD_REQUEST',
                        message: 'Owned binder slots cannot include chase desired-* fields.'
                    });
                }

                const ownedCopy = await prisma.collectionEntry.findFirst({
                    where: {
                        id: input.collectionEntryId!,
                        userId,
                        deletedAt: null
                    },
                    select: { id: true }
                });
                if (!ownedCopy) {
                    throw new TRPCError({
                        code: 'NOT_FOUND',
                        message: 'Collection entry not found.'
                    });
                }
            } else {
                const card = await prisma.card.findUnique({
                    where: { id: input.cardId! },
                    select: { id: true }
                });
                if (!card) {
                    throw new TRPCError({ code: 'NOT_FOUND', message: 'Card not found.' });
                }

                const validated = normalizeDesiredGrading({
                    desiredVariant: input.desiredVariant,
                    desiredCondition: input.desiredCondition,
                    desiredGradingCompany: input.desiredGradingCompany,
                    desiredGrade: input.desiredGrade
                });
                if (!validated.ok) {
                    throw new TRPCError({ code: 'BAD_REQUEST', message: validated.error });
                }
                desiredFields = validated.value;
            }

            const cleanNote = normalizeOptionalText(input.note);

            const { entry, needsPull } = await prisma.$transaction(async (tx) => {
                const activeEntries = await tx.binderEntry.findMany({
                    where: { binderId: input.binderId, deletedAt: null },
                    select: {
                        id: true,
                        slotIndex: true,
                        collectionEntryId: true,
                        updatedAt: true
                    }
                });

                if (
                    isOwned &&
                    activeEntries.some((e) => e.collectionEntryId === input.collectionEntryId)
                ) {
                    throw new TRPCError({
                        code: 'CONFLICT',
                        message: 'This collection copy is already in this binder.'
                    });
                }

                const occupiedSet = new Set(activeEntries.map((e) => e.slotIndex));
                const requestedSlot =
                    input.slotIndex !== undefined
                        ? input.slotIndex
                        : findNextAvailableSlotIndex(occupiedSet);

                let finalSlot = requestedSlot;
                let collisionOccurred = false;

                const occupant = activeEntries.find((e) => e.slotIndex === requestedSlot);
                if (occupant) {
                    if (input.replaceOccupant) {
                        // Explicit swap-out drop from sidebar onto an occupied pocket
                        await tx.binderEntry.update({
                            where: { id: occupant.id },
                            data: {
                                deletedAt: new Date(input.clientTimestamp),
                                updatedAt: new Date(input.clientTimestamp)
                            }
                        });
                        finalSlot = requestedSlot;
                    } else {
                        collisionOccurred = true;
                        const { finalSlotForIncoming } = await applyLwwDisplacement(tx, {
                            occupant,
                            incomingEntryId: null,
                            requestedSlot,
                            clientTimestamp: input.clientTimestamp,
                            occupiedSlots: occupiedSet
                        });
                        finalSlot = finalSlotForIncoming;
                    }
                }

                const created = await tx.binderEntry.create({
                    data: {
                        id: input.id,
                        binderId: input.binderId,
                        slotIndex: finalSlot,
                        collectionEntryId: isOwned ? input.collectionEntryId! : null,
                        cardId: isChase ? input.cardId! : null,
                        ...desiredFields,
                        note: cleanNote,
                        updatedAt: new Date(input.clientTimestamp)
                    }
                });

                return { entry: created, needsPull: collisionOccurred };
            });

            await notifyBinderChanged(userId, input.binderId);

            return { entry, needsPull };
        }),

    /**
     * Bulk-adds owned collection entries sequentially into the next available empty pockets.
     */
    bulkAddEntries: protectedProcedure
        .input(
            z.object({
                binderId: z.string().min(1),
                items: z
                    .array(
                        z.object({
                            id: z.string().min(1),
                            collectionEntryId: z.string().min(1),
                            note: z.string().max(280).nullable().optional()
                        })
                    )
                    .min(1)
                    .max(200),
                clientTimestamp: z.number().optional()
            })
        )
        .mutation(async ({ input, ctx }) => {
            const userId = ctx.user.id;

            const binder = await prisma.binder.findFirst({
                where: { id: input.binderId, userId, deletedAt: null },
                select: { id: true }
            });
            if (!binder) {
                throw new TRPCError({ code: 'NOT_FOUND', message: 'Binder not found.' });
            }

            const requestedEntryIds = Array.from(
                new Set(input.items.map((item) => item.collectionEntryId))
            );
            const validOwned = await prisma.collectionEntry.findMany({
                where: {
                    id: { in: requestedEntryIds },
                    userId,
                    deletedAt: null
                },
                select: { id: true }
            });
            const validOwnedSet = new Set(validOwned.map((c) => c.id));

            const { entries, skippedIds } = await prisma.$transaction(async (tx) => {
                const existing = await tx.binderEntry.findMany({
                    where: { binderId: input.binderId, deletedAt: null },
                    select: { id: true, slotIndex: true, collectionEntryId: true }
                });

                const existingEntryIds = new Set(existing.map((e) => e.id));
                const occupiedSlots = new Set(existing.map((e) => e.slotIndex));
                const existingCopyIds = new Set(
                    existing
                        .map((e) => e.collectionEntryId)
                        .filter((id): id is string => id !== null)
                );

                const createdEntries = [];
                const skipped: string[] = [];

                for (const item of input.items) {
                    if (
                        existingEntryIds.has(item.id) ||
                        !validOwnedSet.has(item.collectionEntryId) ||
                        existingCopyIds.has(item.collectionEntryId)
                    ) {
                        skipped.push(item.collectionEntryId);
                        continue;
                    }

                    const slotIndex = findNextAvailableSlotIndex(occupiedSlots);
                    occupiedSlots.add(slotIndex);
                    existingEntryIds.add(item.id);
                    existingCopyIds.add(item.collectionEntryId);

                    const created = await tx.binderEntry.create({
                        data: {
                            id: item.id,
                            binderId: input.binderId,
                            slotIndex,
                            collectionEntryId: item.collectionEntryId,
                            note: normalizeOptionalText(item.note),
                            updatedAt:
                                input.clientTimestamp !== undefined
                                    ? new Date(input.clientTimestamp)
                                    : undefined
                        }
                    });
                    createdEntries.push(created);
                }

                return { entries: createdEntries, skippedIds: skipped };
            });

            if (entries.length > 0) {
                await notifyBinderChanged(userId, input.binderId);
            }

            return { entries, skippedIds };
        }),

    /**
     * Moves or swaps a binder entry to a target `slotIndex` with LWW collision handling.
     */
    moveEntry: protectedProcedure
        .input(
            z.object({
                entryId: z.string().min(1),
                targetSlotIndex: z.number().int().min(0).max(MAX_BINDER_SLOT_INDEX),
                swap: z.boolean().default(true),
                clientTimestamp: z.number()
            })
        )
        .mutation(async ({ input, ctx }) => {
            const { entryId, targetSlotIndex, swap, clientTimestamp } = input;
            const userId = ctx.user.id;

            const entry = await prisma.binderEntry.findFirst({
                where: {
                    id: entryId,
                    deletedAt: null,
                    binder: { userId, deletedAt: null }
                }
            });
            if (!entry) {
                throw new TRPCError({ code: 'NOT_FOUND', message: 'Binder entry not found.' });
            }

            if (entry.updatedAt.getTime() > clientTimestamp) {
                return { success: true, ignored: true, needsPull: true };
            }

            if (entry.slotIndex === targetSlotIndex) {
                return { success: true, ignored: false, needsPull: false };
            }

            const { needsPull } = await prisma.$transaction(async (tx) => {
                const activeEntries = await tx.binderEntry.findMany({
                    where: { binderId: entry.binderId, deletedAt: null },
                    select: { id: true, slotIndex: true, updatedAt: true }
                });

                const occupant = activeEntries.find(
                    (e) => e.slotIndex === targetSlotIndex && e.id !== entry.id
                );

                if (!occupant) {
                    await tx.binderEntry.update({
                        where: { id: entry.id },
                        data: { slotIndex: targetSlotIndex, updatedAt: new Date(clientTimestamp) }
                    });
                    return { needsPull: false };
                }

                if (swap) {
                    // Safe 3-step swap using positive temp offset
                    await tx.binderEntry.update({
                        where: { id: entry.id },
                        data: {
                            slotIndex: entry.slotIndex + RESIZE_TEMP_SLOT_OFFSET,
                            updatedAt: new Date(clientTimestamp)
                        }
                    });
                    await tx.binderEntry.update({
                        where: { id: occupant.id },
                        data: { slotIndex: entry.slotIndex, updatedAt: new Date(clientTimestamp) }
                    });
                    await tx.binderEntry.update({
                        where: { id: entry.id },
                        data: { slotIndex: targetSlotIndex, updatedAt: new Date(clientTimestamp) }
                    });
                    return { needsPull: false };
                }

                // Collision without swap or against a newer occupant: LWW + lossless displacement
                await applyLwwDisplacement(tx, {
                    occupant,
                    incomingEntryId: entry.id,
                    requestedSlot: targetSlotIndex,
                    clientTimestamp,
                    occupiedSlots: new Set(activeEntries.map((e) => e.slotIndex))
                });

                return { needsPull: true };
            });

            await notifyBinderChanged(userId, entry.binderId);

            return { success: true, ignored: false, needsPull };
        }),

    /**
     * Updates a binder entry's note, chase slot desired fields, or fulfills a chase
     * slot with an owned CollectionEntry atomically.
     */
    updateEntry: protectedProcedure
        .input(
            z.object({
                entryId: z.string().min(1),
                note: z.string().max(280).nullable().optional(),
                desiredVariant: z.nativeEnum(CardVariant).nullable().optional(),
                desiredCondition: z.nativeEnum(CardCondition).nullable().optional(),
                desiredGradingCompany: z.nativeEnum(GradingCompany).nullable().optional(),
                desiredGrade: z.string().max(32).nullable().optional(),
                fulfillWithCollectionEntryId: z.string().min(1).optional(),
                clientTimestamp: z.number()
            })
        )
        .mutation(async ({ input, ctx }) => {
            const { entryId, clientTimestamp, fulfillWithCollectionEntryId, ...updates } = input;
            const userId = ctx.user.id;

            const entry = await prisma.binderEntry.findFirst({
                where: {
                    id: entryId,
                    deletedAt: null,
                    binder: { userId, deletedAt: null }
                }
            });
            if (!entry) {
                throw new TRPCError({ code: 'NOT_FOUND', message: 'Binder entry not found.' });
            }

            if (entry.updatedAt.getTime() > clientTimestamp) {
                return { success: true, ignored: true, entry };
            }

            const data: Prisma.BinderEntryUncheckedUpdateInput = {};
            if (updates.note !== undefined) {
                data.note = normalizeOptionalText(updates.note);
            }

            if (fulfillWithCollectionEntryId) {
                if (entry.collectionEntryId !== null) {
                    throw new TRPCError({
                        code: 'BAD_REQUEST',
                        message: 'Only chase slots can be fulfilled with an owned collection copy.'
                    });
                }

                const ownedCopy = await prisma.collectionEntry.findFirst({
                    where: {
                        id: fulfillWithCollectionEntryId,
                        userId,
                        deletedAt: null
                    },
                    select: { id: true }
                });
                if (!ownedCopy) {
                    throw new TRPCError({
                        code: 'NOT_FOUND',
                        message: 'Collection entry not found.'
                    });
                }

                const duplicateInBinder = await prisma.binderEntry.findFirst({
                    where: {
                        binderId: entry.binderId,
                        collectionEntryId: fulfillWithCollectionEntryId,
                        deletedAt: null,
                        id: { not: entry.id }
                    },
                    select: { id: true }
                });
                if (duplicateInBinder) {
                    throw new TRPCError({
                        code: 'CONFLICT',
                        message: 'This collection copy is already in this binder.'
                    });
                }

                // Use direct scalar columns so Postgres updates collectionEntryId and clears cardId
                // in a single atomic UPDATE (satisfying BinderEntry_slot_kind_check).
                data.collectionEntryId = fulfillWithCollectionEntryId;
                data.cardId = null;
                data.desiredVariant = null;
                data.desiredCondition = null;
                data.desiredGradingCompany = null;
                data.desiredGrade = null;
            } else {
                const hasDesiredUpdate =
                    updates.desiredVariant !== undefined ||
                    updates.desiredCondition !== undefined ||
                    updates.desiredGradingCompany !== undefined ||
                    updates.desiredGrade !== undefined;

                if (hasDesiredUpdate) {
                    if (entry.collectionEntryId !== null) {
                        throw new TRPCError({
                            code: 'BAD_REQUEST',
                            message: 'Cannot edit desired chase fields on an owned binder slot.'
                        });
                    }

                    const nextCondition =
                        updates.desiredCondition !== undefined
                            ? updates.desiredCondition
                            : entry.desiredCondition;

                    // Clearing desiredCondition or switching to nearMint clears grading fields atomically
                    const clearingGrading =
                        updates.desiredCondition !== undefined &&
                        (updates.desiredCondition === null ||
                            updates.desiredCondition === CardCondition.nearMint);

                    const validated = normalizeDesiredGrading({
                        desiredVariant:
                            updates.desiredVariant !== undefined
                                ? updates.desiredVariant
                                : entry.desiredVariant,
                        desiredCondition: nextCondition,
                        desiredGradingCompany: clearingGrading
                            ? null
                            : updates.desiredGradingCompany !== undefined
                              ? updates.desiredGradingCompany
                              : entry.desiredGradingCompany,
                        desiredGrade: clearingGrading
                            ? null
                            : updates.desiredGrade !== undefined
                              ? updates.desiredGrade
                              : entry.desiredGrade
                    });

                    if (!validated.ok) {
                        throw new TRPCError({ code: 'BAD_REQUEST', message: validated.error });
                    }

                    data.desiredVariant = validated.value.desiredVariant;
                    data.desiredCondition = validated.value.desiredCondition;
                    data.desiredGradingCompany = validated.value.desiredGradingCompany;
                    data.desiredGrade = validated.value.desiredGrade;
                }
            }

            data.updatedAt = new Date(clientTimestamp);
            const updated = await prisma.binderEntry.update({
                where: { id: entryId },
                data
            });

            await notifyBinderChanged(userId, entry.binderId);

            return { success: true, ignored: false, entry: updated };
        }),

    /**
     * Soft-deletes a binder entry, immediately vacating its pocket for reuse.
     */
    removeEntry: protectedProcedure
        .input(
            z.object({
                entryId: z.string().min(1),
                clientTimestamp: z.number()
            })
        )
        .mutation(async ({ input, ctx }) => {
            const { entryId, clientTimestamp } = input;
            const userId = ctx.user.id;

            const entry = await prisma.binderEntry.findFirst({
                where: {
                    id: entryId,
                    binder: { userId }
                }
            });
            if (!entry) return { success: true, ignored: false };

            if (entry.updatedAt.getTime() > clientTimestamp) {
                return { success: true, ignored: true };
            }

            await prisma.binderEntry.update({
                where: { id: entryId },
                data: {
                    deletedAt: new Date(clientTimestamp),
                    updatedAt: new Date(clientTimestamp)
                }
            });

            await notifyBinderChanged(userId, entry.binderId);

            return { success: true, ignored: false };
        }),

    /**
     * Clones a publicly viewable binder into a brand-new binder owned by the
     * signed-in caller (defaulting to PUBLIC, or PRIVATE when specified),
     * preserving exact grid dimensions, slot positions, spine color, cover
     * artwork, and exact variant/condition/grade specs as unowned Chase Slots
     * (stripping original owner notes).
     */
    forkPublicBinder: protectedProcedure
        .input(
            z.object({
                username: z.string().trim().min(1).max(40),
                binderSlug: z.string().trim().min(1).max(60),
                name: z.string().trim().min(1).max(80).optional(),
                visibility: z.nativeEnum(BinderVisibility).default(BinderVisibility.PUBLIC)
            })
        )
        .mutation(async ({ input, ctx }) => {
            const viewerUserId = ctx.user.id;
            const { binder: sourceBinder, specs: preparedSpecs } =
                await loadPublicBinderSpecsForViewer({
                    viewerUserId,
                    username: input.username,
                    binderSlug: input.binderSlug,
                    tooManySlotsMessage: `Binders with more than ${MAX_FORK_BINDER_SLOTS} slots cannot be forked at once.`
                });

            const preparedSlots = preparedSpecs.map((slot) => ({
                id: randomUUID(),
                ...slot
            }));

            const finalName = (input.name?.trim() || sourceBinder.name).slice(0, 80);
            const newBinderId = randomUUID();

            const createdBinder = await prisma.$transaction(async (tx) => {
                const viewerExisting = await tx.binder.findMany({
                    where: { userId: viewerUserId, deletedAt: null },
                    select: { slug: true }
                });
                const resolvedSlug = resolveUniqueBinderSlug(
                    finalName,
                    viewerExisting.map((b) => b.slug)
                );

                const binder = await tx.binder.create({
                    data: {
                        id: newBinderId,
                        userId: viewerUserId,
                        name: finalName,
                        slug: resolvedSlug,
                        description: null,
                        visibility: input.visibility,
                        cols: sourceBinder.cols,
                        rows: sourceBinder.rows,
                        hidePrices: false,
                        color: sourceBinder.color ?? null,
                        coverCardId: sourceBinder.coverCardId ?? null,
                        coverCrop: sourceBinder.coverCrop ?? Prisma.DbNull
                    },
                    select: BINDER_CLIENT_SELECT
                });

                if (preparedSlots.length > 0) {
                    await tx.binderEntry.createMany({
                        data: preparedSlots.map((slot) => ({
                            id: slot.id,
                            binderId: binder.id,
                            slotIndex: slot.slotIndex,
                            collectionEntryId: null,
                            cardId: slot.cardId,
                            desiredVariant: slot.desiredVariant,
                            desiredCondition: slot.desiredCondition,
                            desiredGradingCompany: slot.desiredGradingCompany,
                            desiredGrade: slot.desiredGrade,
                            note: null
                        }))
                    });
                }

                return binder;
            });

            await notifyBinderChanged(viewerUserId);

            return {
                binder: serializeBinder(createdBinder),
                entryCount: preparedSlots.length
            };
        })
});

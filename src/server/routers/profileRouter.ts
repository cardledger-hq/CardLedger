import { router, protectedProcedure, publicProcedure } from '../trpc';
import { z } from 'zod';
import { prisma } from '@/src/lib/prisma';
import { TRPCError } from '@trpc/server';
import { Prisma, ProfileSectionVisibility } from '@/prisma/generated/client';
import {
    getUsernameCooldownStatus,
    MAX_BIO_LENGTH,
    MAX_SHOWCASE_SLOTS,
    normalizeAndValidateSocialHandles,
    normalizeBio,
    normalizeCardArtCrop,
    parseStoredSocialHandles,
    validateUsername
} from '@/src/shared-types/profile';
import {
    getPublicProfileForViewer,
    revalidateUserProfileCache
} from '@/src/services/profileService';
import { purgeUserOgImages } from '@/src/services/ogImageService';

const avatarCropSchema = z
    .object({
        x: z.number().min(0).max(100),
        y: z.number().min(0).max(100),
        zoom: z.number().min(1).max(4),
        rotate: z.number().min(-180).max(180).optional()
    })
    .nullable()
    .optional();

const socialHandlesSchema = z
    .object({
        reddit: z.string().max(120).nullable().optional(),
        discord: z.string().max(120).nullable().optional(),
        instagram: z.string().max(120).nullable().optional(),
        x: z.string().max(120).nullable().optional()
    })
    .nullable()
    .optional();

const MY_PROFILE_SELECT = {
    id: true,
    name: true,
    image: true,
    username: true,
    displayUsername: true,
    usernameUpdatedAt: true,
    bio: true,
    socialHandles: true,
    isProfilePublic: true,
    wishlistVisibility: true,
    tradeListVisibility: true,
    portfolioVisibility: true,
    showPortfolioCostBasis: true,
    avatarCardId: true,
    avatarCrop: true,
    showcaseBinderId: true,
    updatedAt: true,
    syncedAt: true,
    createdAt: true
} as const;

type SelectedMyProfile = {
    id: string;
    name: string | null;
    image: string | null;
    username: string | null;
    displayUsername: string | null;
    usernameUpdatedAt: Date | null;
    bio: string | null;
    socialHandles: Prisma.JsonValue | null;
    isProfilePublic: boolean;
    wishlistVisibility: ProfileSectionVisibility;
    tradeListVisibility: ProfileSectionVisibility;
    portfolioVisibility: ProfileSectionVisibility;
    showPortfolioCostBasis: boolean;
    avatarCardId: string | null;
    avatarCrop: Prisma.JsonValue | null;
    showcaseBinderId: string | null;
    updatedAt: Date;
    syncedAt: Date;
    createdAt: Date;
};

function serializeMyProfile(user: SelectedMyProfile) {
    return {
        id: user.id,
        name: user.name ?? null,
        image: user.image ?? null,
        username: user.username ?? null,
        displayUsername: user.displayUsername ?? null,
        usernameUpdatedAt: user.usernameUpdatedAt ?? null,
        bio: user.bio ?? null,
        socialHandles: parseStoredSocialHandles(user.socialHandles),
        isProfilePublic: Boolean(user.isProfilePublic),
        wishlistVisibility: user.wishlistVisibility,
        tradeListVisibility: user.tradeListVisibility,
        portfolioVisibility: user.portfolioVisibility,
        showPortfolioCostBasis: Boolean(user.showPortfolioCostBasis),
        avatarCardId: user.avatarCardId ?? null,
        avatarCrop: normalizeCardArtCrop(user.avatarCrop),
        showcaseBinderId: user.showcaseBinderId ?? null,
        updatedAt: user.updatedAt,
        createdAt: user.createdAt
    };
}

function isUniqueConstraintError(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false;
    const e = err as { code?: unknown; message?: unknown };
    if (e.code === 'P2002') return true;
    return typeof e.message === 'string' && e.message.includes('Unique constraint');
}

export const profileRouter = router({
    /**
     * Fetches the authenticated user's profile settings and pinned Showcase cards.
     */
    getMyProfile: protectedProcedure.query(async ({ ctx }) => {
        const userId = ctx.user.id;

        const [user, showcaseCards] = await Promise.all([
            prisma.user.findUnique({
                where: { id: userId },
                select: MY_PROFILE_SELECT
            }),
            prisma.showcaseCard.findMany({
                where: {
                    userId,
                    collectionEntry: { deletedAt: null }
                },
                orderBy: { slotIndex: 'asc' },
                select: {
                    id: true,
                    slotIndex: true,
                    collectionEntryId: true,
                    updatedAt: true,
                    syncedAt: true
                }
            })
        ]);

        if (!user) {
            throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found.' });
        }

        const timestamps = [
            user.updatedAt.getTime(),
            ...showcaseCards.map((c) => c.updatedAt.getTime())
        ];
        const lastModified = Math.max(...timestamps);

        return {
            profile: serializeMyProfile(user),
            showcaseCards,
            lastModified
        };
    }),

    /**
     * Delta sync endpoint returning profile & showcase changes after `lastSynced`.
     */
    pullChanges: protectedProcedure
        .input(z.object({ lastSynced: z.number() }))
        .query(async ({ input, ctx }) => {
            const userId = ctx.user.id;
            const since = new Date(input.lastSynced);

            const [user, latestShowcase] = await Promise.all([
                prisma.user.findUnique({
                    where: { id: userId },
                    select: MY_PROFILE_SELECT
                }),
                prisma.showcaseCard.findFirst({
                    where: { userId },
                    orderBy: { syncedAt: 'desc' },
                    select: { syncedAt: true }
                })
            ]);

            if (!user) {
                return {
                    changed: false,
                    profile: null,
                    showcaseCards: [],
                    timestamp: input.lastSynced
                };
            }

            // syncedAt is the delta-sync cursor (updatedAt carries LWW stamps). (G25)
            const profileChanged = user.syncedAt.getTime() > since.getTime();
            const showcaseChanged =
                latestShowcase !== null && latestShowcase.syncedAt.getTime() > since.getTime();

            if (!profileChanged && !showcaseChanged) {
                return {
                    changed: false,
                    profile: null,
                    showcaseCards: [],
                    timestamp: input.lastSynced
                };
            }

            const showcaseCards = await prisma.showcaseCard.findMany({
                where: {
                    userId,
                    collectionEntry: { deletedAt: null }
                },
                orderBy: { slotIndex: 'asc' },
                select: {
                    id: true,
                    slotIndex: true,
                    collectionEntryId: true,
                    updatedAt: true,
                    syncedAt: true
                }
            });

            const timestamps = [
                user.syncedAt.getTime(),
                ...showcaseCards.map((c) => c.syncedAt.getTime())
            ];
            if (latestShowcase) {
                timestamps.push(latestShowcase.syncedAt.getTime());
            }

            return {
                changed: true,
                profile: serializeMyProfile(user),
                showcaseCards,
                timestamp: Math.max(...timestamps)
            };
        }),

    /**
     * Live `@username` validation + case-insensitive availability check.
     */
    checkUsername: protectedProcedure
        .input(z.object({ username: z.string().max(40) }))
        .query(async ({ input, ctx }) => {
            const validation = validateUsername(input.username);
            if (!validation.ok) {
                return {
                    available: false,
                    error: validation.error,
                    normalized: null
                };
            }

            const existing = await prisma.user.findFirst({
                where: {
                    username: validation.normalized,
                    id: { not: ctx.user.id }
                },
                select: { id: true }
            });

            if (existing) {
                return {
                    available: false,
                    error: 'That username is already taken.',
                    normalized: validation.normalized
                };
            }

            return {
                available: true,
                error: null,
                normalized: validation.normalized
            };
        }),

    /**
     * Claims a first-time OAuth `@username` immediately, or updates an existing
     * `@username` subject to the 30-day cooldown. Online-only & server-authoritative.
     */
    claimOrUpdateUsername: protectedProcedure
        .input(z.object({ username: z.string().max(40) }))
        .mutation(async ({ input, ctx }) => {
            const userId = ctx.user.id;
            const validation = validateUsername(input.username);
            if (!validation.ok) {
                throw new TRPCError({
                    code: 'BAD_REQUEST',
                    message: validation.error
                });
            }

            const current = await prisma.user.findUnique({
                where: { id: userId },
                select: {
                    id: true,
                    username: true,
                    displayUsername: true,
                    usernameUpdatedAt: true
                }
            });
            if (!current) {
                throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found.' });
            }

            const isSameLowercase =
                current.username !== null &&
                current.username.toLowerCase() === validation.normalized;

            const isFirstClaim = current.username === null;

            if (!isFirstClaim && !isSameLowercase) {
                const cooldown = getUsernameCooldownStatus(
                    current.username,
                    current.usernameUpdatedAt
                );
                if (!cooldown.canChange) {
                    const nextDateLabel = cooldown.nextAvailableAt
                        ? cooldown.nextAvailableAt.toISOString().split('T')[0]
                        : 'later';
                    throw new TRPCError({
                        code: 'TOO_MANY_REQUESTS',
                        message: `You can change your username again in ${cooldown.daysRemaining} ${
                            cooldown.daysRemaining === 1 ? 'day' : 'days'
                        } (${nextDateLabel}).`
                    });
                }
            }

            const conflict = await prisma.user.findFirst({
                where: {
                    username: validation.normalized,
                    id: { not: userId }
                },
                select: { id: true }
            });
            if (conflict) {
                throw new TRPCError({
                    code: 'CONFLICT',
                    message: 'That username is already taken.'
                });
            }

            try {
                const updated = await prisma.user.update({
                    where: { id: userId },
                    data: {
                        username: validation.normalized,
                        displayUsername: validation.display,
                        ...(isFirstClaim || isSameLowercase
                            ? {}
                            : { usernameUpdatedAt: new Date() })
                    },
                    select: MY_PROFILE_SELECT
                });

                await prisma.$executeRaw`SELECT pg_notify('sync_channel', ${userId})`;
                revalidateUserProfileCache(userId, [current.username, validation.normalized]);

                return {
                    success: true,
                    profile: serializeMyProfile(updated)
                };
            } catch (err) {
                if (isUniqueConstraintError(err)) {
                    throw new TRPCError({
                        code: 'CONFLICT',
                        message: 'That username is already taken.'
                    });
                }
                throw err;
            }
        }),

    /**
     * Offline-syncable profile display & showcase binder mutation with LWW semantics.
     */
    updateProfileDisplay: protectedProcedure
        .input(
            z.object({
                bio: z.string().max(MAX_BIO_LENGTH + 50).nullable().optional(),
                socialHandles: socialHandlesSchema,
                avatarCardId: z.string().min(1).nullable().optional(),
                avatarCrop: avatarCropSchema,
                showcaseBinderId: z.string().min(1).nullable().optional(),
                clientTimestamp: z.number()
            })
        )
        .mutation(async ({ input, ctx }) => {
            const userId = ctx.user.id;
            const current = await prisma.user.findUnique({
                where: { id: userId },
                select: MY_PROFILE_SELECT
            });
            if (!current) {
                throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found.' });
            }

            if (current.updatedAt.getTime() > input.clientTimestamp) {
                return {
                    success: true,
                    ignored: true,
                    profile: serializeMyProfile(current)
                };
            }

            const data: Prisma.UserUpdateInput = {};

            if (input.bio !== undefined) {
                const bioCheck = normalizeBio(input.bio);
                if (!bioCheck.ok) {
                    throw new TRPCError({ code: 'BAD_REQUEST', message: bioCheck.error });
                }
                data.bio = bioCheck.value;
            }

            if (input.socialHandles !== undefined) {
                const socialCheck = normalizeAndValidateSocialHandles(input.socialHandles);
                if (!socialCheck.ok) {
                    throw new TRPCError({ code: 'BAD_REQUEST', message: socialCheck.error });
                }
                data.socialHandles =
                    socialCheck.value === null
                        ? Prisma.DbNull
                        : (socialCheck.value as Prisma.InputJsonValue);
            }

            if (input.avatarCardId !== undefined) {
                if (input.avatarCardId === null) {
                    data.avatarCard = { disconnect: true };
                    data.avatarCrop = Prisma.DbNull;
                } else {
                    const card = await prisma.card.findUnique({
                        where: { id: input.avatarCardId },
                        select: { id: true }
                    });
                    if (!card) {
                        throw new TRPCError({
                            code: 'NOT_FOUND',
                            message: 'Avatar card not found.'
                        });
                    }
                    data.avatarCard = { connect: { id: input.avatarCardId } };
                }
            }

            if (input.avatarCrop !== undefined && input.avatarCardId !== null) {
                const normalizedCrop = normalizeCardArtCrop(input.avatarCrop);
                data.avatarCrop =
                    normalizedCrop === null
                        ? Prisma.DbNull
                        : (normalizedCrop as unknown as Prisma.InputJsonValue);
            }

            if (input.showcaseBinderId !== undefined) {
                if (input.showcaseBinderId === null) {
                    data.showcaseBinder = { disconnect: true };
                } else {
                    const binder = await prisma.binder.findFirst({
                        where: {
                            id: input.showcaseBinderId,
                            userId,
                            deletedAt: null
                        },
                        select: { id: true }
                    });
                    if (!binder) {
                        throw new TRPCError({
                            code: 'NOT_FOUND',
                            message: 'Showcase binder not found.'
                        });
                    }
                    data.showcaseBinder = { connect: { id: input.showcaseBinderId } };
                }
            }

            // A payload with only `clientTimestamp` must not bump @updatedAt —
            // an empty `user.update` would pollute LWW with a no-op write.
            if (Object.keys(data).length === 0) {
                return {
                    success: true,
                    ignored: true,
                    profile: serializeMyProfile(current)
                };
            }

            // Stamp the capture-time LWW timestamp (syncedAt auto-bumps for
            // cross-device propagation). (G25)
            data.updatedAt = new Date(input.clientTimestamp);
            const updated = await prisma.user.update({
                where: { id: userId },
                data,
                select: MY_PROFILE_SELECT
            });

            await prisma.$executeRaw`SELECT pg_notify('sync_channel', ${userId})`;
            revalidateUserProfileCache(userId, [updated.username]);

            return {
                success: true,
                ignored: false,
                profile: serializeMyProfile(updated)
            };
        }),

    /**
     * Online-only, server-authoritative privacy mutation. Immediately expires
     * public profile caches so toggling Public -> Private never serves stale data.
     */
    updatePrivacySettings: protectedProcedure
        .input(
            z.object({
                isProfilePublic: z.boolean().optional(),
                wishlistVisibility: z.nativeEnum(ProfileSectionVisibility).optional(),
                tradeListVisibility: z.nativeEnum(ProfileSectionVisibility).optional(),
                portfolioVisibility: z.nativeEnum(ProfileSectionVisibility).optional(),
                showPortfolioCostBasis: z.boolean().optional()
            })
        )
        .mutation(async ({ input, ctx }) => {
            const userId = ctx.user.id;
            const data: Prisma.UserUpdateInput = {};

            if (input.isProfilePublic !== undefined) data.isProfilePublic = input.isProfilePublic;
            if (input.wishlistVisibility !== undefined) {
                data.wishlistVisibility = input.wishlistVisibility;
            }
            if (input.tradeListVisibility !== undefined) {
                data.tradeListVisibility = input.tradeListVisibility;
            }
            if (input.portfolioVisibility !== undefined) {
                data.portfolioVisibility = input.portfolioVisibility;
            }
            if (input.showPortfolioCostBasis !== undefined) {
                data.showPortfolioCostBasis = input.showPortfolioCostBasis;
            }

            const updated = await prisma.user.update({
                where: { id: userId },
                data,
                select: MY_PROFILE_SELECT
            });

            await prisma.$executeRaw`SELECT pg_notify('sync_channel', ${userId})`;
            if (!updated.isProfilePublic) {
                await purgeUserOgImages(userId, {
                    profile: true,
                    wishlist: true,
                    binders: true
                }).catch(() => {});
            } else if (updated.wishlistVisibility === ProfileSectionVisibility.PRIVATE) {
                await purgeUserOgImages(userId, { wishlist: true }).catch(() => {});
            }
            revalidateUserProfileCache(userId, [updated.username]);

            return {
                success: true,
                profile: serializeMyProfile(updated)
            };
        }),

    /**
     * Atomically replaces the user's 0..3 Spotlight showcase cards with LWW protection.
     */
    setShowcaseSlots: protectedProcedure
        .input(
            z.object({
                slots: z
                    .array(
                        z.object({
                            slotIndex: z.number().int().min(0).max(MAX_SHOWCASE_SLOTS - 1),
                            collectionEntryId: z.string().min(1)
                        })
                    )
                    .max(MAX_SHOWCASE_SLOTS),
                clientTimestamp: z.number()
            })
        )
        .mutation(async ({ input, ctx }) => {
            const userId = ctx.user.id;
            const seenSlots = new Set<number>();
            const seenEntries = new Set<string>();

            for (const slot of input.slots) {
                if (seenSlots.has(slot.slotIndex)) {
                    throw new TRPCError({
                        code: 'BAD_REQUEST',
                        message: `Duplicate showcase slot index: ${slot.slotIndex}.`
                    });
                }
                if (seenEntries.has(slot.collectionEntryId)) {
                    throw new TRPCError({
                        code: 'BAD_REQUEST',
                        message: 'Each collection copy can only appear once in your showcase.'
                    });
                }
                seenSlots.add(slot.slotIndex);
                seenEntries.add(slot.collectionEntryId);
            }

            // LWW + entry-ownership checks run INSIDE the same transaction as the
            // destructive full-replace, and a transaction-scoped advisory lock
            // serializes concurrent replaces so the checks can't be raced.
            const result = await prisma.$transaction(async (tx) => {
                await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;

                const existingSlots = await tx.showcaseCard.findMany({
                    where: { userId },
                    orderBy: { slotIndex: 'asc' },
                    select: {
                        id: true,
                        slotIndex: true,
                        collectionEntryId: true,
                        updatedAt: true
                    }
                });

                const maxUpdatedAt = existingSlots.reduce(
                    (max, s) => Math.max(max, s.updatedAt.getTime()),
                    0
                );
                if (maxUpdatedAt > input.clientTimestamp) {
                    return {
                        ignored: true as const,
                        showcaseCards: existingSlots,
                        lastModified: maxUpdatedAt
                    };
                }

                if (input.slots.length > 0) {
                    const entryIds = input.slots.map((s) => s.collectionEntryId);
                    const validEntries = await tx.collectionEntry.findMany({
                        where: {
                            id: { in: entryIds },
                            userId,
                            deletedAt: null
                        },
                        select: { id: true }
                    });
                    if (validEntries.length !== entryIds.length) {
                        throw new TRPCError({
                            code: 'NOT_FOUND',
                            message: 'One or more selected cards are no longer in your collection.'
                        });
                    }
                }

                const user = await tx.user.findUnique({
                    where: { id: userId },
                    select: { username: true, updatedAt: true }
                });
                const updatedAt = new Date(input.clientTimestamp);
                const nextUserUpdatedAt = new Date(
                    Math.max((user?.updatedAt?.getTime() ?? 0) + 1, input.clientTimestamp)
                );

                await tx.showcaseCard.deleteMany({ where: { userId } });

                const created = [];
                for (const slot of input.slots) {
                    const row = await tx.showcaseCard.create({
                        data: {
                            userId,
                            slotIndex: slot.slotIndex,
                            collectionEntryId: slot.collectionEntryId,
                            updatedAt
                        },
                        select: {
                            id: true,
                            slotIndex: true,
                            collectionEntryId: true,
                            updatedAt: true
                        }
                    });
                    created.push(row);
                }

                // Bump user.updatedAt so multi-device pullChanges detects full clears (0 rows) too.
                await tx.user.update({
                    where: { id: userId },
                    data: { updatedAt: nextUserUpdatedAt }
                });

                return {
                    ignored: false as const,
                    showcaseCards: created.sort((a, b) => a.slotIndex - b.slotIndex),
                    lastModified: nextUserUpdatedAt.getTime(),
                    username: user?.username
                };
            });

            if (result.ignored) {
                return {
                    success: true,
                    ignored: true,
                    showcaseCards: result.showcaseCards,
                    lastModified: result.lastModified
                };
            }

            await prisma.$executeRaw`SELECT pg_notify('sync_channel', ${userId})`;
            revalidateUserProfileCache(userId, [result.username]);

            return {
                success: true,
                ignored: false,
                showcaseCards: result.showcaseCards,
                lastModified: result.lastModified
            };
        }),

    /**
     * Permanently deletes the authenticated user's account and all cascaded data.
     * Online-only and requires explicit `DELETE <username|email>` confirmation.
     */
    deleteAccount: protectedProcedure
        .input(z.object({ confirmation: z.string().min(1) }))
        .mutation(async ({ input, ctx }) => {
            const userId = ctx.user.id;
            const current = await prisma.user.findUnique({
                where: { id: userId },
                select: { id: true, username: true, email: true }
            });
            if (!current) {
                throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found.' });
            }

            const expectedConfirmation = `DELETE ${current.username ?? current.email}`;
            if (input.confirmation.trim() !== expectedConfirmation) {
                throw new TRPCError({
                    code: 'BAD_REQUEST',
                    message: `Confirmation must match "${expectedConfirmation}".`
                });
            }

            await purgeUserOgImages(userId, {
                profile: true,
                wishlist: true,
                binders: true
            }).catch(() => {});

            await prisma.user.delete({
                where: { id: userId }
            });

            revalidateUserProfileCache(userId, [current.username]);

            return { success: true };
        }),

    /**
     * Public profile read procedure delegating to the shared privacy-enforcing service.
     */
    getPublicProfile: publicProcedure
        .input(z.object({ username: z.string().min(1).max(40) }))
        .query(async ({ input, ctx }) => {
            return getPublicProfileForViewer(input.username, ctx.user?.id ?? null);
        })
});

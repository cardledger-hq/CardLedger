import { TRPCError } from '@trpc/server';
import { prisma } from '@/src/lib/prisma';
import {
    BinderVisibility,
    CardCondition,
    CardVariant,
    GradingCompany
} from '@/prisma/generated/enums';
import { MAX_FORK_BINDER_SLOTS, normalizeDesiredGrading } from '@/src/shared-types/binder';

export interface NormalizedBinderSlotSpec {
    slotIndex: number;
    cardId: string;
    desiredVariant: CardVariant | null;
    desiredCondition: CardCondition | null;
    desiredGradingCompany: GradingCompany | null;
    desiredGrade: string | null;
}

export interface ResolvedPublicBinderForImport {
    binder: {
        id: string;
        name: string;
        cols: number;
        rows: number;
        color: string | null;
        coverCardId: string | null;
        coverCrop: unknown;
    };
    specs: NormalizedBinderSlotSpec[];
}

/**
 * Shared server guard + spec normalizer used by both `binder.forkPublicBinder`
 * and `wishlist.importFromPublicBinder`. Enforces identical public-profile /
 * public-binder visibility rules and normalizes each owned copy or chase slot
 * into exact desired variant/condition/grade specs (stripping private notes).
 */
export async function loadPublicBinderSpecsForViewer(params: {
    viewerUserId: string;
    username: string;
    binderSlug: string;
    tooManySlotsMessage: string;
}): Promise<ResolvedPublicBinderForImport> {
    const normalizedUsername = params.username.toLowerCase();
    const normalizedSlug = params.binderSlug.toLowerCase();

    const sourceOwner = await prisma.user.findUnique({
        where: { username: normalizedUsername },
        select: { id: true, isProfilePublic: true }
    });
    if (!sourceOwner) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Binder not found.' });
    }

    const isSelf = sourceOwner.id === params.viewerUserId;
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
            name: true,
            visibility: true,
            cols: true,
            rows: true,
            color: true,
            coverCardId: true,
            coverCrop: true,
            entries: {
                where: { deletedAt: null },
                orderBy: { slotIndex: 'asc' },
                select: {
                    slotIndex: true,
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

    if (!sourceBinder || (!isSelf && sourceBinder.visibility !== BinderVisibility.PUBLIC)) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Binder not found.' });
    }

    const specs: NormalizedBinderSlotSpec[] = [];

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
            specs.push({
                slotIndex: entry.slotIndex,
                cardId: ce.cardId,
                ...spec
            });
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
            specs.push({
                slotIndex: entry.slotIndex,
                cardId: entry.cardId,
                ...spec
            });
        }
    }

    if (specs.length > MAX_FORK_BINDER_SLOTS) {
        throw new TRPCError({
            code: 'BAD_REQUEST',
            message: params.tooManySlotsMessage
        });
    }

    return {
        binder: {
            id: sourceBinder.id,
            name: sourceBinder.name,
            cols: sourceBinder.cols,
            rows: sourceBinder.rows,
            color: sourceBinder.color,
            coverCardId: sourceBinder.coverCardId,
            coverCrop: sourceBinder.coverCrop
        },
        specs
    };
}

import { z } from 'zod';
import { router, adminProcedure } from '../trpc';
import {
    getAdminAnalyticsOverview,
    getAdminUserActivityList
} from '@/src/services/adminAnalyticsService';

const rangeDaysSchema = z.union([z.literal(14), z.literal(30), z.literal(90)]).default(30);

const userFilterSchema = z
    .enum([
        'all',
        'engaging_7d',
        'browsing_7d',
        'active_7d',
        'active_30d',
        'dormant_30d',
        'never_returned'
    ])
    .default('all');

export const adminRouter = router({
    getAnalyticsOverview: adminProcedure
        .input(
            z
                .object({
                    rangeDays: rangeDaysSchema
                })
                .optional()
        )
        .query(async ({ ctx, input }) => {
            return getAdminAnalyticsOverview(ctx.prisma, input?.rangeDays ?? 30);
        }),

    getUserActivityList: adminProcedure
        .input(
            z
                .object({
                    filter: userFilterSchema,
                    search: z.string().max(120).optional(),
                    limit: z.number().int().min(1).max(100).default(50),
                    offset: z.number().int().min(0).default(0)
                })
                .optional()
        )
        .query(async ({ ctx, input }) => {
            return getAdminUserActivityList(ctx.prisma, {
                filter: input?.filter ?? 'all',
                search: input?.search,
                limit: input?.limit ?? 50,
                offset: input?.offset ?? 0
            });
        })
});

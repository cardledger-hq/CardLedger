import { router, protectedProcedure } from '../trpc';
import { recordUserActivity } from '@/src/services/activityService';
import { isAdminUser } from '@/src/lib/adminAuth';

export const activityRouter = router({
    ping: protectedProcedure.mutation(async ({ ctx }) => {
        const result = await recordUserActivity(ctx.prisma, ctx.user.id, {
            mutated: false
        });
        return {
            ok: true as const,
            day: result.dayKey,
            recorded: result.recorded
        };
    }),

    getViewerFlags: protectedProcedure.query(({ ctx }) => {
        return {
            isAdmin: isAdminUser(ctx.user)
        };
    })
});

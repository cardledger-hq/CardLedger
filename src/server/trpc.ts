import { initTRPC, TRPCError } from '@trpc/server';
import { Context } from './context';
import superjson from 'superjson';
import { isAdminUser } from '@/src/lib/adminAuth';
import { recordUserActivitySafe } from '@/src/services/activityService';

const t = initTRPC.context<Context>().create({
    transformer: superjson
});

const SKIP_MUTATION_ACTIVITY_PATHS = new Set(['activity.ping', 'profile.deleteAccount']);

export const router = t.router;
export const publicProcedure = t.procedure;

export const protectedProcedure = t.procedure.use(async function isAuthed(opts) {
    const { ctx } = opts;
    if (!ctx.user?.id) {
        throw new TRPCError({ code: 'UNAUTHORIZED' });
    }
    const result = await opts.next({
        ctx: {
            ...ctx,
            user: ctx.user
        }
    });

    if (
        result.ok &&
        opts.type === 'mutation' &&
        !SKIP_MUTATION_ACTIVITY_PATHS.has(opts.path)
    ) {
        await recordUserActivitySafe(ctx.prisma, ctx.user.id, { mutated: true });
    }

    return result;
});

export const adminProcedure = protectedProcedure.use(async function isAdmin(opts) {
    if (!isAdminUser(opts.ctx.user)) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Admin access required.' });
    }
    return opts.next();
});

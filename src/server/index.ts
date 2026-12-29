import { router } from './trpc';
import { collectionRouter } from './routers/collectionRouter';
import { binderRouter } from './routers/binderRouter';
import { wishlistRouter } from './routers/wishlistRouter';
import { profileRouter } from './routers/profileRouter';
import { activityRouter } from './routers/activityRouter';
import { adminRouter } from './routers/adminRouter';

// combines all routers into one
export const appRouter = router({
    collection: collectionRouter,
    binder: binderRouter,
    wishlist: wishlistRouter,
    profile: profileRouter,
    activity: activityRouter,
    admin: adminRouter
});

export type AppRouter = typeof appRouter;

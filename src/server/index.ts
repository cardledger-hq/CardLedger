import { router } from './trpc';
import { collectionRouter } from './routers/collectionRouter';
import { binderRouter } from './routers/binderRouter';
import { wishlistRouter } from './routers/wishlistRouter';
import { profileRouter } from './routers/profileRouter';

// combines all routers into one
export const appRouter = router({
    collection: collectionRouter,
    binder: binderRouter,
    wishlist: wishlistRouter,
    profile: profileRouter
});

export type AppRouter = typeof appRouter;

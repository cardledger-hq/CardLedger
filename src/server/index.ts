import { router } from './trpc';
import { collectionRouter } from './routers/collectionRouter';
import { binderRouter } from './routers/binderRouter';
import { wishlistRouter } from './routers/wishlistRouter';

// combines all routers into one
export const appRouter = router({
    collection: collectionRouter,
    binder: binderRouter,
    wishlist: wishlistRouter
});

export type AppRouter = typeof appRouter;

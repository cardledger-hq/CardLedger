export default function WishlistLoading() {
    // Prevent Next.js from inheriting /dashboard/loading.tsx (Collection grid skeleton);
    // WishlistPageView renders immediately from local IndexedDB cache.
    return null;
}

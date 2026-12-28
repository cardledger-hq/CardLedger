export default function PortfolioLoading() {
    // Prevent Next.js from inheriting /dashboard/loading.tsx (Collection grid skeleton);
    // PortfolioPageClient renders immediately from local IndexedDB cache.
    return null;
}

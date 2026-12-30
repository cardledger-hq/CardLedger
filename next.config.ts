import type { NextConfig } from 'next';
import { cardRedirects, setRedirects } from './src/lib/cardRedirects';

const nextConfig: NextConfig = {
    cacheComponents: true,
    partialPrefetching: false,
    outputFileTracingIncludes: {
        '/api/og/[kind]/[id]': ['./src/lib/og/fonts/*.ttf', './public/images/card-placeholder.avif']
    },
    cacheLife: {
        // Catalog pages (cards/sets) are essentially immutable on the server.
        // Visible prices already stream client-side from R2/IndexedDB; only
        // JSON-LD sees MarketStats. The stock `weeks` profile revalidates in
        // the background every 7 days, which at ~22k pages is thousands of
        // Fluid CPU re-renders per day. Stretch revalidate to 30 days.
        catalog: {
            stale: 60 * 60 * 24 * 7, // client router may keep for 7 days
            revalidate: 60 * 60 * 24 * 30, // background refresh monthly
            expire: 60 * 60 * 24 * 90 // hard expire after 90 days
        }
    },
    async headers() {
        return [
            {
                source: '/sw.js',
                headers: [
                    {
                        key: 'Content-Type',
                        value: 'application/javascript; charset=utf-8'
                    },
                    {
                        key: 'Cache-Control',
                        value: 'no-cache, no-store, must-revalidate'
                    },
                    {
                        key: 'Service-Worker-Allowed',
                        value: '/'
                    }
                ]
            }
        ];
    },
    async redirects() {
        return [
            // Issue #163 URL promotion: /dashboard/* -> top-level workspace paths
            { source: '/dashboard', destination: '/collection', permanent: true },
            { source: '/dashboard/portfolio', destination: '/portfolio', permanent: true },
            { source: '/dashboard/wishlist', destination: '/wishlist', permanent: true },
            { source: '/dashboard/binders', destination: '/binders', permanent: true },
            {
                source: '/dashboard/binders/:path*',
                destination: '/binders/:path*',
                permanent: true
            },
            // Dedupe + set-consolidation pipelines: 301s for merged card URLs and
            // absorbed set shells (see src/lib/cardRedirects.ts)
            ...[...cardRedirects, ...setRedirects].map(({ source, destination }) => ({
                source,
                destination,
                permanent: true
            }))
        ];
    },
    images: {
        loader: 'custom',
        loaderFile: './src/lib/loader.ts'
        // remotePatterns: [
        //     {
        //         protocol: 'https',
        //         hostname: 'assets.cardledger.io',
        //         port: '',
        //         pathname: '/**'
        //     }
        // ],
        // // Use Next.js image optimization
        // unoptimized: false,
    }
};
export default nextConfig;

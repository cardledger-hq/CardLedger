export type RoadmapStatus = 'shipped' | 'in_progress' | 'planned';

export interface LandingRoadmapItem {
    id: string;
    title: string;
    summary: string;
    status: RoadmapStatus;
    /** Primary GitHub issue number in cardledger-hq/CardLedger. */
    issueNumber: number;
    relatedIssueNumbers?: readonly number[];
    /** Landing page refresh wave tracking this item under parent issue #168. */
    wave: 1 | 2 | 3;
    /** Optional landing page section anchor for shipped items. */
    href?: string;
}

export const GITHUB_REPO_ISSUES_URL = 'https://github.com/cardledger-hq/CardLedger/issues';

export function getIssueUrl(issueNumber: number): string {
    return `${GITHUB_REPO_ISSUES_URL}/${issueNumber}`;
}

/**
 * Single source of truth for what is marked Shipped vs. Upcoming on the landing page.
 * When a milestone ships (see parent issue #168 and wave sub-issues #183/#184/#185),
 * flip its status here so the landing page stays aligned with production.
 */
export const LANDING_ROADMAP_ITEMS: readonly LandingRoadmapItem[] = [
    // Wave 1 — Shipped & live today
    {
        id: 'unlimited-binders',
        title: 'Unlimited free binders',
        summary: 'Fixed-pocket 2×2, 3×3, and 4×3 spreads, custom covers, and chase slots with zero folder caps.',
        status: 'shipped',
        issueNumber: 150,
        relatedIssueNumbers: [148],
        wave: 1,
        href: '#binders-sharing'
    },
    {
        id: 'public-profiles-sharing',
        title: 'Public profiles & shareable binders',
        summary: 'Personal /u/username profiles, social link previews, 1-click Copy/Fork, and Trade Match.',
        status: 'shipped',
        issueNumber: 152,
        relatedIssueNumbers: [151],
        wave: 1,
        href: '#binders-sharing'
    },
    {
        id: 'wishlists-trade-status',
        title: 'Wishlists & FT/FS badges',
        summary: 'Separate WTB/WTT wishlists with "Got It!" conversion and asking prices on tradeable copies.',
        status: 'shipped',
        issueNumber: 149,
        wave: 1,
        href: '#slabs-wishlist'
    },
    {
        id: 'graded-slabs',
        title: 'Graded slab tracking',
        summary: 'Raw Near Mint plus PSA, BGS, CGC, SGC, and TAG slabs with cert # and custom market comps.',
        status: 'shipped',
        issueNumber: 131,
        wave: 1,
        href: '#slabs-wishlist'
    },

    // Wave 2 — Upcoming social, alert & migration milestones (#184)
    {
        id: 'follows-privacy',
        title: 'Follows & Followers-Only privacy',
        summary: 'Public or approval-gated private accounts, plus Followers Only binder and wishlist visibility.',
        status: 'planned',
        issueNumber: 153,
        wave: 2
    },
    {
        id: 'watchlist-alerts',
        title: 'Watchlist price-target email alerts',
        summary: 'Daily email digests whenever a wishlisted card drops to or below your target price.',
        status: 'planned',
        issueNumber: 154,
        wave: 2
    },
    {
        id: 'csv-import-export',
        title: 'CSV import & collection export',
        summary: 'Migrate collections from Collectr, TCGplayer, or PriceCharting and export your full ledger anytime.',
        status: 'planned',
        issueNumber: 130,
        wave: 2
    },
    {
        id: 'guest-mode',
        title: 'Guest Mode local onboarding',
        summary: 'Start building binders and tracking cards locally in your browser before creating an account.',
        status: 'planned',
        issueNumber: 146,
        wave: 2
    },

    // Wave 3 — Mobile & power collector wave (#185)
    {
        id: 'ios-camera-scanner',
        title: 'iOS app with on-device card scanner',
        summary: 'Free local camera scanning synced straight into your CardLedger binders and portfolio.',
        status: 'planned',
        issueNumber: 132,
        wave: 3
    }
];

export function getShippedLandingItems(): readonly LandingRoadmapItem[] {
    return LANDING_ROADMAP_ITEMS.filter((item) => item.status === 'shipped');
}

export function getUpcomingRoadmapItems(): readonly LandingRoadmapItem[] {
    return LANDING_ROADMAP_ITEMS.filter((item) => item.status !== 'shipped');
}

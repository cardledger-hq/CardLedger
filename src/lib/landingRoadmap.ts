export type RoadmapStage = 'in_review' | 'in_progress' | 'ready' | 'up_next';

export const ROADMAP_STAGE_ORDER: readonly RoadmapStage[] = [
    'in_review',
    'in_progress',
    'ready',
    'up_next'
];

export const ROADMAP_STAGE_LABELS: Record<RoadmapStage, string> = {
    in_review: 'In review',
    in_progress: 'In progress',
    ready: 'Ready',
    up_next: 'Up next'
};

export interface LatestUpdateItem {
    id: string;
    title: string;
    /** Human-readable release date shown in the Latest updates list. */
    shippedAt: string;
    issueNumber: number | null;
    url: string;
    /** Optional landing page section anchor for highlighted features. */
    href?: string;
}

export interface RoadmapBoardItem {
    id: string;
    title: string;
    summary?: string;
    stage: RoadmapStage;
    issueNumber: number | null;
    url: string;
}

export const GITHUB_ORG = 'cardledger-hq';
export const GITHUB_REPO = 'CardLedger';
export const PUBLIC_ROADMAP_ISSUE_NUMBER = 188;
export const GITHUB_REPO_ISSUES_URL = `https://github.com/${GITHUB_ORG}/${GITHUB_REPO}/issues`;
export const PUBLIC_ROADMAP_URL = `${GITHUB_REPO_ISSUES_URL}/${PUBLIC_ROADMAP_ISSUE_NUMBER}`;

export function getIssueUrl(issueNumber: number): string {
    return `${GITHUB_REPO_ISSUES_URL}/${issueNumber}`;
}

/**
 * Optional in-page jump anchors for shipped issues referenced in Latest updates.
 */
export const LANDING_SECTION_ANCHORS: Readonly<Record<number, string>> = {
    149: '#wishlist-trade',
    150: '#binders-sharing',
    151: '#binders-sharing',
    152: '#binders-sharing'
};

/**
 * Fallback releases used whenever the public roadmap issue (#188) cannot be
 * reached (offline builds, CI without network, or transient GitHub errors).
 */
export const FALLBACK_LATEST_UPDATES: readonly LatestUpdateItem[] = [
    {
        id: 'update-152',
        title: 'Shareable binder links & social previews',
        shippedAt: 'Dec 29, 2026',
        issueNumber: 152,
        url: getIssueUrl(152),
        href: '#binders-sharing'
    },
    {
        id: 'update-150',
        title: 'Unlimited custom 2×2, 3×3 & 4×3 binders',
        shippedAt: 'Dec 28, 2026',
        issueNumber: 150,
        url: getIssueUrl(150),
        href: '#binders-sharing'
    },
    {
        id: 'update-151',
        title: 'Collector profiles & @username handles',
        shippedAt: 'Dec 28, 2026',
        issueNumber: 151,
        url: getIssueUrl(151),
        href: '#binders-sharing'
    },
    {
        id: 'update-149',
        title: 'Wishlists & FT/FS availability tags',
        shippedAt: 'Dec 27, 2026',
        issueNumber: 149,
        url: getIssueUrl(149),
        href: '#wishlist-trade'
    }
];

/**
 * Fallback upcoming roadmap items mirroring pinned issue #188.
 */
export const FALLBACK_UPCOMING_ROADMAP: readonly RoadmapBoardItem[] = [
    {
        id: 'roadmap-153',
        title: 'Follows & Followers-Only privacy',
        summary:
            'Public or approval-gated accounts plus Followers Only binder and wishlist visibility.',
        stage: 'up_next',
        issueNumber: 153,
        url: getIssueUrl(153)
    },
    {
        id: 'roadmap-154',
        title: 'Watchlist price-target alerts',
        summary:
            'Daily email digests whenever a hunted card drops to or below your target price.',
        stage: 'up_next',
        issueNumber: 154,
        url: getIssueUrl(154)
    },
    {
        id: 'roadmap-172',
        title: 'Richer public card details & FT/FS sorting',
        summary: 'Enhanced card modals on public profiles and prioritized trade listings.',
        stage: 'up_next',
        issueNumber: 172,
        url: getIssueUrl(172)
    },
    {
        id: 'roadmap-173',
        title: 'Offline-first own profile (/u/username)',
        summary: 'Instant IndexedDB loading and PWA navigation for your own public profile.',
        stage: 'up_next',
        issueNumber: 173,
        url: getIssueUrl(173)
    },
    {
        id: 'roadmap-163',
        title: 'Streamlined navigation & collection gallery',
        summary: 'Cleaner top navigation bar, flattened gallery view, and social profile split.',
        stage: 'up_next',
        issueNumber: 163,
        url: getIssueUrl(163)
    },
    {
        id: 'roadmap-155',
        title: 'Reddit trade binder table exporter',
        summary: 'One-click r/pkmntcgtrades Markdown tables from your For Trade / For Sale cards.',
        stage: 'up_next',
        issueNumber: 155,
        url: getIssueUrl(155)
    },
    {
        id: 'roadmap-130',
        title: 'CSV import & collection export',
        summary:
            'Migrate collections from Collectr, TCGplayer, or PriceCharting and export your full ledger anytime.',
        stage: 'up_next',
        issueNumber: 130,
        url: getIssueUrl(130)
    },
    {
        id: 'roadmap-146',
        title: 'Guest Mode local onboarding',
        summary:
            'Start building binders and tracking cards locally in your browser before creating an account.',
        stage: 'up_next',
        issueNumber: 146,
        url: getIssueUrl(146)
    },
    {
        id: 'roadmap-132',
        title: 'iOS app with on-device card scanner',
        summary:
            'Free local camera scanning synced straight into your CardLedger binders and portfolio.',
        stage: 'up_next',
        issueNumber: 132,
        url: getIssueUrl(132)
    },
    {
        id: 'roadmap-140',
        title: 'Automated graded slab pricing & pop data',
        summary: 'Live PSA, BGS, and CGC market pricing alongside raw near-mint comps.',
        stage: 'up_next',
        issueNumber: 140,
        url: getIssueUrl(140)
    }
];

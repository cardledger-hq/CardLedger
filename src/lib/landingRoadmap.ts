export type KanbanColumn = 'in_review' | 'in_progress' | 'ready' | 'backlog';

export const ROADMAP_COLUMN_ORDER: readonly KanbanColumn[] = [
    'in_review',
    'in_progress',
    'ready',
    'backlog'
];

export const KANBAN_COLUMN_LABELS: Record<KanbanColumn, string> = {
    in_review: 'In review',
    in_progress: 'In progress',
    ready: 'Ready',
    backlog: 'Backlog'
};

export interface LatestUpdateItem {
    id: string;
    title: string;
    /** Human-readable merge/release date shown in the Latest updates list. */
    shippedAt: string;
    issueNumber: number;
    /** Optional landing page section anchor. */
    href?: string;
}

export interface RoadmapBoardItem {
    id: string;
    title: string;
    summary?: string;
    column: KanbanColumn;
    issueNumber: number;
    url: string;
}

export const GITHUB_ORG = 'cardledger-hq';
export const GITHUB_PROJECT_NUMBER = 2;
export const GITHUB_PROJECT_URL = `https://github.com/orgs/${GITHUB_ORG}/projects/${GITHUB_PROJECT_NUMBER}`;
export const GITHUB_REPO_ISSUES_URL = `https://github.com/${GITHUB_ORG}/CardLedger/issues`;

export function getIssueUrl(issueNumber: number): string {
    return `${GITHUB_REPO_ISSUES_URL}/${issueNumber}`;
}

/**
 * Curated collector-facing releases shown under "Latest updates" with dates.
 * Kept separate from raw closed GitHub issues so internal chores/bugfixes do
 * not clutter the changelog, while still linking directly to each feature issue.
 */
export const LATEST_UPDATES: readonly LatestUpdateItem[] = [
    {
        id: 'public-binder-sharing',
        title: 'Shareable binder links & social previews',
        shippedAt: 'Dec 29, 2026',
        issueNumber: 152,
        href: '#binders-sharing'
    },
    {
        id: 'unlimited-binders',
        title: 'Unlimited custom 2×2, 3×3 & 4×3 binders',
        shippedAt: 'Dec 28, 2026',
        issueNumber: 150,
        href: '#binders-sharing'
    },
    {
        id: 'public-profiles',
        title: 'Collector profiles & @username handles',
        shippedAt: 'Dec 28, 2026',
        issueNumber: 151,
        href: '#binders-sharing'
    },
    {
        id: 'wishlists-trade-status',
        title: 'Wishlists & FT/FS availability tags',
        shippedAt: 'Dec 27, 2026',
        issueNumber: 149,
        href: '#wishlist-trade'
    }
];

/**
 * Optional concise collector-friendly summaries keyed by GitHub issue number.
 * Any new issue pulled live from Project #2 renders cleanly even without an entry here.
 */
export const ROADMAP_ISSUE_SUMMARIES: Readonly<Record<number, string>> = {
    153: 'Public or approval-gated private accounts, plus Followers Only binder and wishlist visibility.',
    154: 'Daily email digests whenever a wishlisted card drops to or below your target price.',
    155: 'Export For Trade and For Sale binder pages as formatted r/pkmntcgtrades Reddit tables.',
    163: 'Streamlined top navigation, flattened collection gallery, and cleaner public profile layout.',
    164: 'Instant client-side portfolio history charting with background caching and server fallback.',
    172: 'Richer public card detail modals with owner quick actions and FT/FS sorting.',
    173: 'Instant offline-first navigation for your own public /u/username profile from IndexedDB.'
};

/**
 * Static fallback list used whenever GITHUB_ROADMAP_TOKEN is unset (local dev,
 * CI, offline builds) or the GitHub GraphQL API is unreachable.
 * Mirrors the active collector-facing open issues in Project #2 Backlog.
 */
export const FALLBACK_UPCOMING_ROADMAP: readonly RoadmapBoardItem[] = [
    {
        id: 'gh-153',
        title: 'Follows & Followers-Only privacy',
        summary: ROADMAP_ISSUE_SUMMARIES[153],
        column: 'backlog',
        issueNumber: 153,
        url: getIssueUrl(153)
    },
    {
        id: 'gh-154',
        title: 'Watchlist price-target email digest alerts',
        summary: ROADMAP_ISSUE_SUMMARIES[154],
        column: 'backlog',
        issueNumber: 154,
        url: getIssueUrl(154)
    },
    {
        id: 'gh-172',
        title: 'Public card detail modal & FT/FS prioritization',
        summary: ROADMAP_ISSUE_SUMMARIES[172],
        column: 'backlog',
        issueNumber: 172,
        url: getIssueUrl(172)
    },
    {
        id: 'gh-173',
        title: 'Offline-first own profile (/u/username) & PWA nav',
        summary: ROADMAP_ISSUE_SUMMARIES[173],
        column: 'backlog',
        issueNumber: 173,
        url: getIssueUrl(173)
    },
    {
        id: 'gh-163',
        title: 'Streamlined navigation & flattened collection gallery',
        summary: ROADMAP_ISSUE_SUMMARIES[163],
        column: 'backlog',
        issueNumber: 163,
        url: getIssueUrl(163)
    },
    {
        id: 'gh-155',
        title: 'Trade binder Reddit (r/pkmntcgtrades) Markdown exporter',
        summary: ROADMAP_ISSUE_SUMMARIES[155],
        column: 'backlog',
        issueNumber: 155,
        url: getIssueUrl(155)
    }
];

import {
    FALLBACK_LATEST_UPDATES,
    FALLBACK_UPCOMING_ROADMAP,
    GITHUB_ORG,
    GITHUB_REPO,
    LANDING_SECTION_ANCHORS,
    PUBLIC_ROADMAP_ISSUE_NUMBER,
    PUBLIC_ROADMAP_URL,
    ROADMAP_STAGE_ORDER,
    getIssueUrl,
    type LatestUpdateItem,
    type RoadmapBoardItem,
    type RoadmapStage
} from './landingRoadmap';

const PUBLIC_ROADMAP_API_URL = `https://api.github.com/repos/${GITHUB_ORG}/${GITHUB_REPO}/issues/${PUBLIC_ROADMAP_ISSUE_NUMBER}`;
const DEFAULT_MAX_UPCOMING_ITEMS = 6;
const DEFAULT_MAX_LATEST_UPDATES = 5;
const DEFAULT_FETCH_TIMEOUT_MS = 3000;

type MarkdownSection = RoadmapStage | 'latest_updates';

const HEADING_MAP: Readonly<Record<string, MarkdownSection>> = {
    'in review': 'in_review',
    'in progress': 'in_progress',
    ready: 'ready',
    'up next': 'up_next',
    backlog: 'up_next',
    planned: 'up_next',
    'latest updates': 'latest_updates',
    'recently shipped': 'latest_updates',
    shipped: 'latest_updates'
};

export interface ParsedPublicRoadmap {
    latestUpdates: readonly LatestUpdateItem[];
    upcomingItems: readonly RoadmapBoardItem[];
    totalUpcomingCount: number;
}

export interface PublicRoadmapPayload extends ParsedPublicRoadmap {
    source: 'github' | 'fallback';
}

function stripHtmlComments(markdown: string): string {
    return markdown.replace(/<!--[\s\S]*?-->/g, '');
}

function normalizeSectionHeading(rawHeading: string): MarkdownSection | null {
    const cleaned = rawHeading.trim().replace(/:$/, '').toLowerCase();
    return HEADING_MAP[cleaned] ?? null;
}

function extractTrailingIssueNumber(text: string): {
    cleaned: string;
    issueNumber: number | null;
} {
    const match = text.match(/\s*\(#(\d+)\)\s*$/);
    if (!match) {
        return { cleaned: text.trim(), issueNumber: null };
    }
    const issueNumber = Number.parseInt(match[1], 10);
    return {
        cleaned: text.slice(0, match.index).trim(),
        issueNumber: Number.isFinite(issueNumber) ? issueNumber : null
    };
}

function splitFirstSeparator(text: string): [string, string | undefined] {
    // Supports em dash, en dash, pipe, or spaced hyphen separators
    const match = text.match(/\s+(?:—|–|\||-)\s+/);
    if (!match || match.index === undefined) {
        return [text.trim(), undefined];
    }
    const left = text.slice(0, match.index).trim();
    const right = text.slice(match.index + match[0].length).trim();
    return [left, right.length > 0 ? right : undefined];
}

/**
 * Parses the pinned Master Roadmap GitHub issue (#188) markdown body into:
 * - `upcomingItems`: ordered right-to-left (`In review` -> `In progress` -> `Ready` -> `Up next`),
 *   skipping checked-off (`- [x]`) checkboxes, capped to `maxUpcomingItems`
 * - `latestUpdates`: dated recent releases under `## Latest updates`
 */
export function parsePublicRoadmapMarkdown(
    body: string,
    options: { maxUpcomingItems?: number; maxLatestUpdates?: number } = {}
): ParsedPublicRoadmap {
    const maxUpcomingItems = options.maxUpcomingItems ?? DEFAULT_MAX_UPCOMING_ITEMS;
    const maxLatestUpdates = options.maxLatestUpdates ?? DEFAULT_MAX_LATEST_UPDATES;

    const cleanedBody = stripHtmlComments(body);
    const lines = cleanedBody.split(/\r?\n/);

    let currentSection: MarkdownSection | null = null;
    const rawUpcoming: { item: RoadmapBoardItem; stageRank: number; order: number }[] = [];
    const latestUpdates: LatestUpdateItem[] = [];
    let itemCounter = 0;

    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;

        const headingMatch = line.match(/^#{2,3}\s+(.+)$/);
        if (headingMatch) {
            currentSection = normalizeSectionHeading(headingMatch[1]);
            continue;
        }

        if (!currentSection) continue;

        const bulletMatch = line.match(/^[-*]\s+(?:\[([ xX])\]\s+)?(.+)$/);
        if (!bulletMatch) continue;

        const checkboxState = bulletMatch[1];
        const rawText = bulletMatch[2].trim();
        if (!rawText) continue;

        // Checked-off items under upcoming headings are skipped automatically
        if (
            currentSection !== 'latest_updates' &&
            checkboxState &&
            checkboxState.toLowerCase() === 'x'
        ) {
            continue;
        }

        const { cleaned, issueNumber } = extractTrailingIssueNumber(rawText);
        if (!cleaned) continue;

        const url = issueNumber !== null ? getIssueUrl(issueNumber) : PUBLIC_ROADMAP_URL;
        itemCounter += 1;

        if (currentSection === 'latest_updates') {
            const [firstPart, secondPart] = splitFirstSeparator(cleaned);
            const shippedAt = secondPart ? firstPart : '';
            const title = secondPart ?? firstPart;
            if (!title) continue;

            latestUpdates.push({
                id: issueNumber !== null ? `update-${issueNumber}` : `update-line-${itemCounter}`,
                title,
                shippedAt,
                issueNumber,
                url,
                href: issueNumber !== null ? LANDING_SECTION_ANCHORS[issueNumber] : undefined
            });
            continue;
        }

        const [title, summary] = splitFirstSeparator(cleaned);
        if (!title) continue;

        rawUpcoming.push({
            item: {
                id: issueNumber !== null ? `roadmap-${issueNumber}` : `roadmap-line-${itemCounter}`,
                title,
                summary,
                stage: currentSection,
                issueNumber,
                url
            },
            stageRank: ROADMAP_STAGE_ORDER.indexOf(currentSection),
            order: itemCounter
        });
    }

    rawUpcoming.sort((a, b) => a.stageRank - b.stageRank || a.order - b.order);

    return {
        latestUpdates: latestUpdates.slice(0, maxLatestUpdates),
        upcomingItems: rawUpcoming.slice(0, maxUpcomingItems).map((entry) => entry.item),
        totalUpcomingCount: rawUpcoming.length
    };
}

export function buildFallbackPublicRoadmap(
    maxUpcomingItems = DEFAULT_MAX_UPCOMING_ITEMS
): PublicRoadmapPayload {
    return {
        latestUpdates: FALLBACK_LATEST_UPDATES,
        upcomingItems: FALLBACK_UPCOMING_ROADMAP.slice(0, maxUpcomingItems),
        totalUpcomingCount: FALLBACK_UPCOMING_ROADMAP.length,
        source: 'fallback'
    };
}

interface GitHubIssueRestResponse {
    body?: string | null;
    state?: string;
}

/**
 * Fetches the pinned public Master Roadmap issue (#188) from GitHub's public
 * REST API (zero token required; optionally uses GITHUB_ROADMAP_TOKEN / GITHUB_TOKEN
 * when configured for higher rate limits). Falls back seamlessly when offline.
 */
export async function fetchPublicRoadmap(options?: {
    token?: string;
    fetchImpl?: typeof fetch;
    maxUpcomingItems?: number;
    timeoutMs?: number;
}): Promise<PublicRoadmapPayload> {
    const maxUpcomingItems = options?.maxUpcomingItems ?? DEFAULT_MAX_UPCOMING_ITEMS;
    const token =
        options?.token ?? process.env.GITHUB_ROADMAP_TOKEN ?? process.env.GITHUB_TOKEN ?? '';
    const fetchFn = options?.fetchImpl ?? fetch;
    const timeoutMs = options?.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;

    const headers: Record<string, string> = {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'CardLedger-Landing-Roadmap'
    };
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    try {
        const response = await fetchFn(PUBLIC_ROADMAP_API_URL, {
            method: 'GET',
            headers,
            signal: AbortSignal.timeout(timeoutMs)
        });

        if (!response.ok) {
            return buildFallbackPublicRoadmap(maxUpcomingItems);
        }

        const issue = (await response.json()) as GitHubIssueRestResponse;
        if (!issue?.body || typeof issue.body !== 'string') {
            return buildFallbackPublicRoadmap(maxUpcomingItems);
        }

        const parsed = parsePublicRoadmapMarkdown(issue.body, { maxUpcomingItems });
        if (parsed.upcomingItems.length === 0) {
            return buildFallbackPublicRoadmap(maxUpcomingItems);
        }

        return {
            latestUpdates:
                parsed.latestUpdates.length > 0 ? parsed.latestUpdates : FALLBACK_LATEST_UPDATES,
            upcomingItems: parsed.upcomingItems,
            totalUpcomingCount: parsed.totalUpcomingCount,
            source: 'github'
        };
    } catch {
        return buildFallbackPublicRoadmap(maxUpcomingItems);
    }
}

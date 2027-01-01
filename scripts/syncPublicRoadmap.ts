import { pathToFileURL } from 'node:url';

export type SyncRoadmapStage = 'in_review' | 'in_progress' | 'ready' | 'up_next';

interface ParsedUpcomingLine {
    section: SyncRoadmapStage;
    title: string;
    summary: string | undefined;
    issueNumber: number | null;
    rawContent: string;
}

interface ParsedUpdateLine {
    shippedAt: string;
    title: string;
    issueNumber: number | null;
    rawContent: string;
}

export interface LiveIssueState {
    state: 'open' | 'closed';
    closedAt?: string | null;
}

export interface RoadmapSyncSignals {
    /** Issue numbers referenced by open non-draft PRs. */
    openPrIssueNumbers: ReadonlySet<number>;
    /** Current open/closed state + closedAt ISO date for tracked issues. */
    issueStates: ReadonlyMap<number, LiveIssueState>;
    /** Optional Project #2 Kanban column overrides when PROJECT_SYNC_TOKEN is available. */
    projectStages?: ReadonlyMap<number, SyncRoadmapStage>;
    /** Override current date for deterministic testing. */
    now?: Date;
}

const SECTION_HEADINGS: Record<SyncRoadmapStage, string> = {
    in_review: '## In review',
    in_progress: '## In progress',
    ready: '## Ready',
    up_next: '## Up next'
};

const EMPTY_COMMENT = '<!-- Format: - Title — Short collector-friendly description (#123) -->';

const HEADING_TO_SECTION: Readonly<Record<string, SyncRoadmapStage | 'latest_updates'>> = {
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

const PROJECT_STATUS_TO_STAGE: Readonly<Record<string, SyncRoadmapStage>> = {
    'in review': 'in_review',
    'in progress': 'in_progress',
    ready: 'ready',
    backlog: 'up_next'
};

export function formatReleaseDate(isoOrDate: string | Date): string {
    const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
    if (Number.isNaN(date.getTime())) {
        return new Intl.DateTimeFormat('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            timeZone: 'UTC'
        }).format(new Date());
    }
    return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC'
    }).format(date);
}

export function extractReferencedIssues(text: string): number[] {
    const matches = text.matchAll(/(?:^|[^\w])#(\d+)\b/g);
    const ids = new Set<number>();
    for (const match of matches) {
        const parsed = Number.parseInt(match[1], 10);
        if (Number.isFinite(parsed) && parsed > 0) {
            ids.add(parsed);
        }
    }
    return Array.from(ids);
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
    const match = text.match(/\s+(?:—|–|\||-)\s+/);
    if (!match || match.index === undefined) {
        return [text.trim(), undefined];
    }
    const left = text.slice(0, match.index).trim();
    const right = text.slice(match.index + match[0].length).trim();
    return [left, right.length > 0 ? right : undefined];
}

function formatUpcomingBullet(item: ParsedUpcomingLine): string {
    if (item.issueNumber === null) {
        return `- ${item.rawContent}`;
    }
    return item.summary
        ? `- ${item.title} — ${item.summary} (#${item.issueNumber})`
        : `- ${item.title} (#${item.issueNumber})`;
}

function formatUpdateBullet(item: ParsedUpdateLine): string {
    if (item.issueNumber === null) {
        return `- ${item.rawContent}`;
    }
    return item.shippedAt
        ? `- ${item.shippedAt} — ${item.title} (#${item.issueNumber})`
        : `- ${item.title} (#${item.issueNumber})`;
}

/**
 * Reconciles the pinned Master Roadmap issue (#188) markdown body against live
 * GitHub PRs, issue closed states, and optional Project #2 Kanban columns while
 * preserving every collector-friendly title and description line verbatim.
 */
export function reconcileRoadmapMarkdown(
    currentBody: string,
    signals: RoadmapSyncSignals
): { changed: boolean; body: string; trackedIssueNumbers: number[] } {
    const lines = currentBody.split(/\r?\n/);
    const preambleLines: string[] = [];
    let seenFirstHeading = false;
    let currentSection: SyncRoadmapStage | 'latest_updates' | null = null;

    const upcomingItems: ParsedUpcomingLine[] = [];
    const latestUpdates: ParsedUpdateLine[] = [];

    for (const rawLine of lines) {
        const trimmed = rawLine.trim();
        const headingMatch = trimmed.match(/^#{2,3}\s+(.+)$/);
        if (headingMatch) {
            const normalized = HEADING_TO_SECTION[headingMatch[1].trim().replace(/:$/, '').toLowerCase()];
            if (normalized) {
                seenFirstHeading = true;
                currentSection = normalized;
                continue;
            }
        }

        if (!seenFirstHeading) {
            preambleLines.push(rawLine);
            continue;
        }

        if (!currentSection) continue;
        if (!trimmed || trimmed.startsWith('<!--')) continue;

        const bulletMatch = trimmed.match(/^[-*]\s+(?:\[([ xX])\]\s+)?(.+)$/);
        if (!bulletMatch) continue;

        const checkboxState = bulletMatch[1];
        const rawContent = bulletMatch[2].trim();
        if (!rawContent) continue;

        const { cleaned, issueNumber } = extractTrailingIssueNumber(rawContent);
        if (!cleaned) continue;

        if (currentSection === 'latest_updates') {
            const [firstPart, secondPart] = splitFirstSeparator(cleaned);
            latestUpdates.push({
                shippedAt: secondPart ? firstPart : '',
                title: secondPart ?? firstPart,
                issueNumber,
                rawContent
            });
            continue;
        }

        // Skip explicitly checked-off items under upcoming sections
        if (checkboxState && checkboxState.toLowerCase() === 'x') {
            continue;
        }

        const [title, summary] = splitFirstSeparator(cleaned);
        upcomingItems.push({
            section: currentSection,
            title,
            summary,
            issueNumber,
            rawContent
        });
    }

    const trackedIssueNumbers = upcomingItems
        .map((item) => item.issueNumber)
        .filter((num): num is number => num !== null);

    const hasProjectStages = Boolean(signals.projectStages && signals.projectStages.size > 0);
    const existingUpdateNumbers = new Set(
        latestUpdates.map((u) => u.issueNumber).filter((n): n is number => n !== null)
    );

    const buckets: Record<SyncRoadmapStage, ParsedUpcomingLine[]> = {
        in_review: [],
        in_progress: [],
        ready: [],
        up_next: []
    };

    const newlyShipped: ParsedUpdateLine[] = [];

    for (const item of upcomingItems) {
        if (item.issueNumber === null) {
            buckets[item.section].push(item);
            continue;
        }

        const num = item.issueNumber;
        const issueState = signals.issueStates.get(num);

        if (issueState?.state === 'closed') {
            if (!existingUpdateNumbers.has(num)) {
                existingUpdateNumbers.add(num);
                const shippedAt = formatReleaseDate(
                    issueState.closedAt ?? signals.now ?? new Date()
                );
                newlyShipped.push({
                    shippedAt,
                    title: item.title,
                    issueNumber: num,
                    rawContent: `${shippedAt} — ${item.title} (#${num})`
                });
            }
            continue;
        }

        const projectStage = signals.projectStages?.get(num);
        let nextStage: SyncRoadmapStage;

        if (signals.openPrIssueNumbers.has(num) || projectStage === 'in_review') {
            nextStage = 'in_review';
        } else if (projectStage) {
            nextStage = projectStage;
        } else if (!hasProjectStages && item.section === 'in_review') {
            // PR was closed without merging; move back out of In review
            nextStage = 'up_next';
        } else {
            nextStage = item.section;
        }

        buckets[nextStage].push({ ...item, section: nextStage });
    }

    const mergedUpdates = [...newlyShipped, ...latestUpdates].slice(0, 8);

    const preamble = preambleLines.join('\n').trimEnd();
    const sections: string[] = [];
    if (preamble) {
        sections.push(preamble);
    }

    for (const stage of ['in_review', 'in_progress', 'ready', 'up_next'] as const) {
        const heading = SECTION_HEADINGS[stage];
        const items = buckets[stage];
        const bodyBlock =
            items.length > 0 ? items.map(formatUpcomingBullet).join('\n') : EMPTY_COMMENT;
        sections.push(`${heading}\n${bodyBlock}`);
    }

    const updatesBlock =
        mergedUpdates.length > 0
            ? mergedUpdates.map(formatUpdateBullet).join('\n')
            : '<!-- Format: - Dec 29, 2026 — Feature title (#123) -->';
    sections.push(`## Latest updates\n${updatesBlock}`);

    const nextBody = `${sections.join('\n\n')}\n`;
    const changed = nextBody.trim() !== currentBody.trim();

    return { changed, body: nextBody, trackedIssueNumbers };
}

async function fetchJson<T>(url: string, token: string, init?: RequestInit): Promise<T> {
    const res = await fetch(url, {
        ...init,
        headers: {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${token}`,
            'User-Agent': 'CardLedger-Roadmap-Sync',
            ...(init?.headers ?? {})
        }
    });
    if (!res.ok) {
        throw new Error(`GitHub API ${res.status} for ${url}: ${await res.text()}`);
    }
    return (await res.json()) as T;
}

async function fetchProjectStages(
    org: string,
    projectNumber: number,
    projectToken: string
): Promise<Map<number, SyncRoadmapStage>> {
    const stages = new Map<number, SyncRoadmapStage>();
    // Cursor pagination: a single items(first: 100) silently truncated large
    // projects (audit G10).
    const query = `
        query($org: String!, $projectNumber: Int!, $after: String) {
            organization(login: $org) {
                projectV2(number: $projectNumber) {
                    items(first: 100, after: $after) {
                        pageInfo { hasNextPage endCursor }
                        nodes {
                            status: fieldValueByName(name: "Status") {
                                ... on ProjectV2ItemFieldSingleSelectValue { name }
                            }
                            content {
                                ... on Issue { number state }
                            }
                        }
                    }
                }
            }
        }
    `;

    type ProjectItemsResponse = {
        data?: {
            organization?: {
                projectV2?: {
                    items?: {
                        pageInfo?: { hasNextPage?: boolean; endCursor?: string | null } | null;
                        nodes?: {
                            status?: { name?: string | null } | null;
                            content?: { number?: number; state?: string } | null;
                        }[];
                    };
                };
            };
        };
    };

    try {
        let after: string | null = null;
        const seenCursors = new Set<string>();
        do {
            const res: ProjectItemsResponse = await fetchJson<ProjectItemsResponse>(
                'https://api.github.com/graphql',
                projectToken,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ query, variables: { org, projectNumber, after } })
                }
            );

            const items = res.data?.organization?.projectV2?.items;
            for (const node of items?.nodes ?? []) {
                const num = node.content?.number;
                const rawStatus = node.status?.name?.trim().toLowerCase();
                if (typeof num !== 'number' || !rawStatus) continue;
                const stage = PROJECT_STATUS_TO_STAGE[rawStatus];
                if (stage) {
                    stages.set(num, stage);
                }
            }
            after = items?.pageInfo?.hasNextPage ? (items.pageInfo.endCursor ?? null) : null;
            // Defensive: a stuck cursor with hasNextPage must not loop forever.
            if (after && seenCursors.has(after)) {
                console.warn('Project #2 sync: repeated cursor, stopping pagination.');
                after = null;
            }
            if (after) seenCursors.add(after);
        } while (after);
    } catch (error) {
        console.warn('Skipping Project #2 sync (optional PROJECT_SYNC_TOKEN error):', error);
    }

    return stages;
}

async function main() {
    const dryRun = process.argv.includes('--dry-run');
    const token = process.env.GITHUB_TOKEN;
    if (!token) {
        throw new Error('GITHUB_TOKEN is required to run syncPublicRoadmap.ts');
    }

    const org = process.env.ROADMAP_ORG ?? 'cardledger-hq';
    const repo = process.env.ROADMAP_REPO ?? 'CardLedger';
    const roadmapIssueNumber = Number.parseInt(process.env.ROADMAP_ISSUE_NUMBER ?? '188', 10);
    const projectNumber = Number.parseInt(process.env.ROADMAP_PROJECT_NUMBER ?? '2', 10);
    const projectToken = process.env.PROJECT_SYNC_TOKEN ?? '';

    const apiBase = `https://api.github.com/repos/${org}/${repo}`;

    // 1. Read pinned Master Roadmap issue (#188)
    const masterIssue = await fetchJson<{ body?: string | null }>(
        `${apiBase}/issues/${roadmapIssueNumber}`,
        token
    );
    const currentBody = masterIssue.body ?? '';

    // Initial dry parse to find which issue numbers #188 tracks
    const initial = reconcileRoadmapMarkdown(currentBody, {
        openPrIssueNumbers: new Set(),
        issueStates: new Map()
    });

    // 2. Collect open non-draft PRs referencing tracked issues
    const openPrs = await fetchJson<
        { title?: string; body?: string | null; draft?: boolean }[]
    >(`${apiBase}/pulls?state=open&per_page=100`, token);

    const openPrIssueNumbers = new Set<number>();
    for (const pr of openPrs) {
        if (pr.draft) continue;
        const refs = extractReferencedIssues(`${pr.title ?? ''}\n${pr.body ?? ''}`);
        for (const ref of refs) {
            openPrIssueNumbers.add(ref);
        }
    }

    // 3. Check live open/closed state + close date of every tracked issue
    const issueStates = new Map<number, LiveIssueState>();
    for (const issueNum of initial.trackedIssueNumbers) {
        try {
            const issue = await fetchJson<{ state: 'open' | 'closed'; closed_at?: string | null }>(
                `${apiBase}/issues/${issueNum}`,
                token
            );
            issueStates.set(issueNum, { state: issue.state, closedAt: issue.closed_at });
        } catch (error) {
            console.warn(`Could not fetch status for issue #${issueNum}:`, error);
        }
    }

    // 4. Optional Project #2 Kanban column check (when PROJECT_SYNC_TOKEN is configured)
    const projectStages = projectToken
        ? await fetchProjectStages(org, projectNumber, projectToken)
        : undefined;

    const reconciled = reconcileRoadmapMarkdown(currentBody, {
        openPrIssueNumbers,
        issueStates,
        projectStages
    });

    if (!reconciled.changed) {
        console.log(`Roadmap issue #${roadmapIssueNumber} is already up to date.`);
        return;
    }

    if (dryRun) {
        console.log('--- DRY RUN: Proposed #188 body ---\n');
        console.log(reconciled.body);
        return;
    }

    await fetchJson(`${apiBase}/issues/${roadmapIssueNumber}`, token, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: reconciled.body })
    });

    console.log(`Updated public roadmap issue #${roadmapIssueNumber}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main().catch((error) => {
        console.error(error);
        process.exit(1);
    });
}

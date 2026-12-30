import {
    FALLBACK_UPCOMING_ROADMAP,
    GITHUB_ORG,
    GITHUB_PROJECT_NUMBER,
    ROADMAP_COLUMN_ORDER,
    ROADMAP_ISSUE_SUMMARIES,
    type KanbanColumn,
    type RoadmapBoardItem
} from './landingRoadmap';

const GITHUB_GRAPHQL_URL = 'https://api.github.com/graphql';
const DEFAULT_MAX_ROADMAP_ITEMS = 6;
const DEFAULT_FETCH_TIMEOUT_MS = 3000;

/**
 * Parent issues whose sub-issues are internal/meta tracking tasks (e.g. #168
 * Landing Page Refresh waves) that should not appear on the public roadmap.
 */
const EXCLUDED_PARENT_ISSUE_NUMBERS: ReadonlySet<number> = new Set([168]);

const EXCLUDED_LABEL_NAMES: ReadonlySet<string> = new Set(['internal', 'roadmap:hide']);

const META_TITLE_PATTERNS: readonly RegExp[] = [/^Landing Page Wave \d+/i];

const COLUMN_NAME_MAP: Readonly<Record<string, KanbanColumn>> = {
    'in review': 'in_review',
    'in progress': 'in_progress',
    ready: 'ready',
    backlog: 'backlog'
};

export interface ProjectV2IssueNode {
    status?: { name?: string | null } | null;
    priority?: { name?: string | null } | null;
    content?: {
        __typename?: string;
        number?: number;
        title?: string;
        state?: string;
        url?: string;
        parent?: { number?: number | null } | null;
        labels?: { nodes?: readonly ({ name?: string | null } | null)[] | null } | null;
        subIssuesSummary?: { total?: number | null } | null;
    } | null;
}

export interface RoadmapSelectionResult {
    items: readonly RoadmapBoardItem[];
    totalCount: number;
}

export interface KanbanRoadmapPayload extends RoadmapSelectionResult {
    source: 'github' | 'fallback';
}

function normalizeKanbanColumn(rawStatus: string | null | undefined): KanbanColumn | null {
    if (!rawStatus) return null;
    return COLUMN_NAME_MAP[rawStatus.trim().toLowerCase()] ?? null;
}

function resolvePriorityRank(
    projectPriority: string | null | undefined,
    labelNames: readonly string[]
): number {
    const candidates = [projectPriority ?? '', ...labelNames].map((s) => s.toLowerCase());
    if (candidates.some((c) => c.includes('p0') || c.includes('priority: high'))) return 0;
    if (candidates.some((c) => c.includes('p1') || c.includes('priority: medium'))) return 1;
    if (candidates.some((c) => c.includes('p2') || c.includes('priority: low'))) return 2;
    return 3;
}

/**
 * Pure selector that filters and orders raw GitHub Project v2 items for the
 * public landing page roadmap:
 * - Keeps only OPEN repository Issues in In review / In progress / Ready / Backlog
 * - Excludes parent issues (`subIssuesSummary.total > 0`)
 * - Excludes meta/internal issues (sub-issues of #168, `internal` / `roadmap:hide` labels)
 * - Sweeps right-to-left: In review → In progress → Ready → Backlog
 * - Breaks ties within a column by priority (High → Medium → Low) while keeping board order
 */
export function selectRoadmapIssuesFromProject(
    nodes: readonly (ProjectV2IssueNode | null | undefined)[],
    options: { maxItems?: number } = {}
): RoadmapSelectionResult {
    const maxItems = options.maxItems ?? DEFAULT_MAX_ROADMAP_ITEMS;

    interface RankedCandidate {
        item: RoadmapBoardItem;
        columnRank: number;
        priorityRank: number;
        boardIndex: number;
    }

    const candidates: RankedCandidate[] = [];
    const seenIssueNumbers = new Set<number>();

    nodes.forEach((node, boardIndex) => {
        if (!node?.content) return;
        const content = node.content;

        if (content.__typename && content.__typename !== 'Issue') return;
        if (content.state !== 'OPEN') return;
        if (typeof content.number !== 'number' || !content.title || !content.url) return;
        if (seenIssueNumbers.has(content.number)) return;

        const column = normalizeKanbanColumn(node.status?.name);
        if (!column) return;

        // Exclude parent epic/tracking issues (e.g. #129, #168)
        if ((content.subIssuesSummary?.total ?? 0) > 0) return;

        // Exclude meta sub-issues (e.g. Landing Page Refresh waves under #168)
        const parentNumber = content.parent?.number ?? null;
        if (parentNumber !== null && EXCLUDED_PARENT_ISSUE_NUMBERS.has(parentNumber)) return;
        if (META_TITLE_PATTERNS.some((pattern) => pattern.test(content.title!))) return;

        const labelNames = (content.labels?.nodes ?? [])
            .map((l) => l?.name ?? '')
            .filter((name): name is string => name.length > 0);
        if (labelNames.some((label) => EXCLUDED_LABEL_NAMES.has(label.toLowerCase()))) return;

        seenIssueNumbers.add(content.number);

        candidates.push({
            item: {
                id: `gh-${content.number}`,
                title: content.title,
                summary: ROADMAP_ISSUE_SUMMARIES[content.number],
                column,
                issueNumber: content.number,
                url: content.url
            },
            columnRank: ROADMAP_COLUMN_ORDER.indexOf(column),
            priorityRank: resolvePriorityRank(node.priority?.name, labelNames),
            boardIndex
        });
    });

    candidates.sort(
        (a, b) =>
            a.columnRank - b.columnRank ||
            a.priorityRank - b.priorityRank ||
            a.boardIndex - b.boardIndex
    );

    return {
        items: candidates.slice(0, maxItems).map((c) => c.item),
        totalCount: candidates.length
    };
}

const ROADMAP_GRAPHQL_QUERY = `
query CardLedgerPublicRoadmap($org: String!, $projectNumber: Int!) {
  organization(login: $org) {
    projectV2(number: $projectNumber) {
      items(first: 100) {
        nodes {
          status: fieldValueByName(name: "Status") {
            ... on ProjectV2ItemFieldSingleSelectValue {
              name
            }
          }
          priority: fieldValueByName(name: "Priority") {
            ... on ProjectV2ItemFieldSingleSelectValue {
              name
            }
          }
          content {
            __typename
            ... on Issue {
              number
              title
              state
              url
              parent {
                number
              }
              labels(first: 15) {
                nodes {
                  name
                }
              }
              subIssuesSummary {
                total
              }
            }
          }
        }
      }
    }
  }
}
`;

interface GraphQLRoadmapResponse {
    data?: {
        organization?: {
            projectV2?: {
                items?: {
                    nodes?: readonly (ProjectV2IssueNode | null)[];
                } | null;
            } | null;
        } | null;
    };
    errors?: readonly { message?: string }[];
}

export function buildFallbackRoadmapPayload(
    maxItems = DEFAULT_MAX_ROADMAP_ITEMS
): KanbanRoadmapPayload {
    return {
        items: FALLBACK_UPCOMING_ROADMAP.slice(0, maxItems),
        totalCount: FALLBACK_UPCOMING_ROADMAP.length,
        source: 'fallback'
    };
}

/**
 * Fetches live open non-parent issues from GitHub Project #2 in right-to-left
 * Kanban column order, falling back gracefully to `FALLBACK_UPCOMING_ROADMAP`
 * whenever `GITHUB_ROADMAP_TOKEN` is absent or the API is unavailable.
 */
export async function fetchKanbanRoadmapItems(options?: {
    token?: string;
    fetchImpl?: typeof fetch;
    maxItems?: number;
    timeoutMs?: number;
}): Promise<KanbanRoadmapPayload> {
    const token = options?.token ?? process.env.GITHUB_ROADMAP_TOKEN;
    const maxItems = options?.maxItems ?? DEFAULT_MAX_ROADMAP_ITEMS;

    if (!token) {
        return buildFallbackRoadmapPayload(maxItems);
    }

    const fetchFn = options?.fetchImpl ?? fetch;
    const timeoutMs = options?.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;

    try {
        const response = await fetchFn(GITHUB_GRAPHQL_URL, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
                'User-Agent': 'CardLedger-Landing-Roadmap'
            },
            body: JSON.stringify({
                query: ROADMAP_GRAPHQL_QUERY,
                variables: {
                    org: GITHUB_ORG,
                    projectNumber: GITHUB_PROJECT_NUMBER
                }
            }),
            signal: AbortSignal.timeout(timeoutMs)
        });

        if (!response.ok) {
            return buildFallbackRoadmapPayload(maxItems);
        }

        const payload = (await response.json()) as GraphQLRoadmapResponse;
        const nodes = payload.data?.organization?.projectV2?.items?.nodes;
        if (!Array.isArray(nodes) || payload.errors?.length) {
            return buildFallbackRoadmapPayload(maxItems);
        }

        const selected = selectRoadmapIssuesFromProject(nodes, { maxItems });
        if (selected.items.length === 0) {
            return buildFallbackRoadmapPayload(maxItems);
        }

        return {
            items: selected.items,
            totalCount: selected.totalCount,
            source: 'github'
        };
    } catch {
        return buildFallbackRoadmapPayload(maxItems);
    }
}

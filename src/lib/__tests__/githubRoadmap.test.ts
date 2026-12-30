import { describe, it, expect, vi } from 'vitest';
import {
    fetchKanbanRoadmapItems,
    selectRoadmapIssuesFromProject,
    type ProjectV2IssueNode
} from '../githubRoadmap';
import { FALLBACK_UPCOMING_ROADMAP } from '../landingRoadmap';

function makeIssueNode(overrides: {
    status?: string | null;
    priority?: string | null;
    typename?: string;
    number?: number;
    title?: string;
    state?: string;
    parentNumber?: number | null;
    labels?: string[];
    subIssuesTotal?: number;
}): ProjectV2IssueNode {
    const num = overrides.number ?? 100;
    return {
        status: overrides.status === null ? null : { name: overrides.status ?? 'Backlog' },
        priority: overrides.priority ? { name: overrides.priority } : null,
        content: {
            __typename: overrides.typename ?? 'Issue',
            number: num,
            title: overrides.title ?? `Issue ${num}`,
            state: overrides.state ?? 'OPEN',
            url: `https://github.com/cardledger-hq/CardLedger/issues/${num}`,
            parent: overrides.parentNumber ? { number: overrides.parentNumber } : null,
            labels: {
                nodes: (overrides.labels ?? ['enhancement']).map((name) => ({ name }))
            },
            subIssuesSummary: { total: overrides.subIssuesTotal ?? 0 }
        }
    };
}

describe('selectRoadmapIssuesFromProject', () => {
    it('sweeps right-to-left (In review -> In progress -> Ready -> Backlog) and tie-breaks by priority', () => {
        const nodes: ProjectV2IssueNode[] = [
            makeIssueNode({ number: 155, status: 'Backlog', labels: ['priority: low'] }),
            makeIssueNode({ number: 153, status: 'Backlog', labels: ['priority: high'] }),
            makeIssueNode({ number: 154, status: 'Ready', labels: ['priority: medium'] }),
            makeIssueNode({ number: 172, status: 'In progress', labels: ['priority: medium'] }),
            makeIssueNode({ number: 173, status: 'In review', labels: ['priority: low'] }),
            makeIssueNode({ number: 163, status: 'Backlog', priority: 'P1 - Medium' })
        ];

        const result = selectRoadmapIssuesFromProject(nodes);

        expect(result.totalCount).toBe(6);
        expect(result.items.map((i) => [i.issueNumber, i.column])).toEqual([
            [173, 'in_review'],
            [172, 'in_progress'],
            [154, 'ready'],
            [153, 'backlog'],
            [163, 'backlog'],
            [155, 'backlog']
        ]);
    });

    it('excludes closed issues, drafts, Concepts/Done columns, parent epics, #168 landing waves, and internal labels', () => {
        const nodes: ProjectV2IssueNode[] = [
            makeIssueNode({ number: 150, status: 'Done', state: 'CLOSED' }),
            makeIssueNode({ number: 199, status: 'In review', state: 'CLOSED' }),
            makeIssueNode({ number: 130, status: 'Concepts / Ideas' }),
            makeIssueNode({ number: 187, status: null }),
            makeIssueNode({ number: 129, status: 'In progress', subIssuesTotal: 8 }),
            makeIssueNode({ number: 168, status: 'In progress', subIssuesTotal: 4 }),
            makeIssueNode({
                number: 183,
                status: 'In review',
                title: 'Landing Page Wave 1: Interactive Binders',
                parentNumber: 168
            }),
            makeIssueNode({
                number: 184,
                status: 'Backlog',
                title: 'Landing Page Wave 2: Follows',
                parentNumber: 168
            }),
            makeIssueNode({
                number: 201,
                status: 'Ready',
                labels: ['enhancement', 'internal']
            }),
            makeIssueNode({
                number: 202,
                status: 'Ready',
                typename: 'DraftIssue'
            }),
            // Only legitimate collector-facing open non-parent issue
            makeIssueNode({
                number: 153,
                status: 'Backlog',
                title: 'Follows & Followers-Only privacy',
                parentNumber: 129
            })
        ];

        const result = selectRoadmapIssuesFromProject(nodes);

        expect(result.totalCount).toBe(1);
        expect(result.items.map((i) => i.issueNumber)).toEqual([153]);
        // Enriches known issue with concise summary
        expect(result.items[0].summary).toContain('Followers Only');
    });

    it('caps returned items while preserving totalCount', () => {
        const nodes = Array.from({ length: 9 }, (_, i) =>
            makeIssueNode({ number: 300 + i, status: 'Backlog' })
        );

        const result = selectRoadmapIssuesFromProject(nodes, { maxItems: 6 });

        expect(result.items).toHaveLength(6);
        expect(result.totalCount).toBe(9);
    });
});

describe('fetchKanbanRoadmapItems', () => {
    it('falls back cleanly to static roadmap items when token is missing', async () => {
        const fetchSpy = vi.fn();
        const result = await fetchKanbanRoadmapItems({
            token: '',
            fetchImpl: fetchSpy as unknown as typeof fetch
        });

        expect(fetchSpy).not.toHaveBeenCalled();
        expect(result.source).toBe('fallback');
        expect(result.items).toEqual(FALLBACK_UPCOMING_ROADMAP);
    });

    it('returns live GitHub board items when GraphQL succeeds and falls back on network errors', async () => {
        const liveFetch = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({
                data: {
                    organization: {
                        projectV2: {
                            items: {
                                nodes: [
                                    makeIssueNode({ number: 153, status: 'In review' }),
                                    makeIssueNode({ number: 154, status: 'In progress' })
                                ]
                            }
                        }
                    }
                }
            })
        });

        const liveResult = await fetchKanbanRoadmapItems({
            token: 'ghp_test_token',
            fetchImpl: liveFetch as unknown as typeof fetch
        });

        expect(liveResult.source).toBe('github');
        expect(liveResult.items.map((i) => [i.issueNumber, i.column])).toEqual([
            [153, 'in_review'],
            [154, 'in_progress']
        ]);

        const failingFetch = vi.fn().mockRejectedValue(new Error('offline'));
        const fallbackResult = await fetchKanbanRoadmapItems({
            token: 'ghp_test_token',
            fetchImpl: failingFetch as unknown as typeof fetch
        });

        expect(fallbackResult.source).toBe('fallback');
        expect(fallbackResult.items.length).toBeGreaterThan(0);
    });
});

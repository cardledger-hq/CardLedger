import { describe, it, expect } from 'vitest';
import {
    extractReferencedIssues,
    reconcileRoadmapMarkdown,
    type LiveIssueState,
    type SyncRoadmapStage
} from '../syncPublicRoadmap';

const BASE_ROADMAP = `Welcome to the CardLedger public roadmap!

## In review
<!-- Format: - Title — Short collector-friendly description (#123) -->

## In progress
<!-- Format: - Title — Short collector-friendly description (#123) -->

## Ready
<!-- Format: - Title — Short collector-friendly description (#123) -->

## Up next
- Follows & Followers-Only privacy — Public or approval-gated accounts (#153)
- Watchlist price-target alerts — Daily digests on target drops (#154)
- Offline-first own profile — Instant IndexedDB loading (#173)

## Latest updates
- Dec 29, 2026 — Shareable binder links & social previews (#152)
`;

describe('extractReferencedIssues', () => {
    it('finds unique GitHub issue references in PR titles and bodies', () => {
        expect(
            extractReferencedIssues('feat: follows (#153)\n\nCloses #153, part of #129 and #154.')
        ).toEqual([153, 129, 154]);
    });
});

describe('reconcileRoadmapMarkdown', () => {
    it('promotes open PRs to In review, moves closed issues to Latest updates with date, and preserves collector-friendly copy', () => {
        const result = reconcileRoadmapMarkdown(BASE_ROADMAP, {
            openPrIssueNumbers: new Set([153]),
            issueStates: new Map<number, LiveIssueState>([
                [153, { state: 'open' }],
                [154, { state: 'closed', closedAt: '2026-12-30T15:00:00Z' }],
                [173, { state: 'open' }]
            ])
        });

        expect(result.changed).toBe(true);
        expect(result.body).toContain(
            '## In review\n- Follows & Followers-Only privacy — Public or approval-gated accounts (#153)'
        );
        expect(result.body).toContain(
            '## Up next\n- Offline-first own profile — Instant IndexedDB loading (#173)'
        );
        expect(result.body).toContain(
            '## Latest updates\n- Dec 30, 2026 — Watchlist price-target alerts (#154)\n- Dec 29, 2026 — Shareable binder links & social previews (#152)'
        );
    });

    it('respects optional Project #2 Kanban columns (In progress, Ready, Backlog) while keeping PRs in In review', () => {
        const result = reconcileRoadmapMarkdown(BASE_ROADMAP, {
            openPrIssueNumbers: new Set([153]),
            issueStates: new Map<number, LiveIssueState>([
                [153, { state: 'open' }],
                [154, { state: 'open' }],
                [173, { state: 'open' }]
            ]),
            projectStages: new Map<number, SyncRoadmapStage>([
                [153, 'in_progress'], // Open PR takes priority -> In review
                [154, 'in_progress'],
                [173, 'ready']
            ])
        });

        expect(result.changed).toBe(true);
        expect(result.body).toContain(
            '## In review\n- Follows & Followers-Only privacy — Public or approval-gated accounts (#153)'
        );
        expect(result.body).toContain(
            '## In progress\n- Watchlist price-target alerts — Daily digests on target drops (#154)'
        );
        expect(result.body).toContain(
            '## Ready\n- Offline-first own profile — Instant IndexedDB loading (#173)'
        );
    });

    it('reports changed=false when nothing moved and demotes closed-unmerged PRs back to Up next', () => {
        const stable = reconcileRoadmapMarkdown(BASE_ROADMAP, {
            openPrIssueNumbers: new Set(),
            issueStates: new Map<number, LiveIssueState>([
                [153, { state: 'open' }],
                [154, { state: 'open' }],
                [173, { state: 'open' }]
            ])
        });
        expect(stable.changed).toBe(false);

        const withInReview = BASE_ROADMAP.replace(
            '## In review\n<!-- Format: - Title — Short collector-friendly description (#123) -->',
            '## In review\n- Follows & Followers-Only privacy — Public or approval-gated accounts (#153)'
        ).replace('- Follows & Followers-Only privacy — Public or approval-gated accounts (#153)\n', '');

        const demoted = reconcileRoadmapMarkdown(withInReview, {
            openPrIssueNumbers: new Set(),
            issueStates: new Map<number, LiveIssueState>([[153, { state: 'open' }]])
        });
        expect(demoted.changed).toBe(true);
        expect(demoted.body).toContain(
            '## Up next\n- Follows & Followers-Only privacy — Public or approval-gated accounts (#153)'
        );
    });
});

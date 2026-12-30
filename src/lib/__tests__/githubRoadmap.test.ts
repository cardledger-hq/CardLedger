import { describe, it, expect, vi } from 'vitest';
import {
    fetchPublicRoadmap,
    parsePublicRoadmapMarkdown
} from '../githubRoadmap';
import {
    FALLBACK_LATEST_UPDATES,
    FALLBACK_UPCOMING_ROADMAP,
    PUBLIC_ROADMAP_URL
} from '../landingRoadmap';

const SAMPLE_ISSUE_BODY = `
Welcome to the CardLedger public roadmap!

## In review
<!-- comment placeholder -->
- [ ] Follows & Followers-Only privacy — Public or approval-gated accounts (#153)

## In progress
- Watchlist price-target alerts — Daily digests on target drops (#154)

## Ready
- CSV import & collection export — Migrate from Collectr or TCGplayer (#130)

## Up next
- [x] Already shipped item should be skipped (#152)
- Guest Mode local onboarding — Build binders locally before signing up (#146)
- iOS app with on-device card scanner (#132)
- Unlinked future idea — Custom card notes without an issue number

## Latest updates
- Dec 29, 2026 — Shareable binder links & social previews (#152)
- Dec 27, 2026 | Wishlists & FT/FS availability tags (#149)
`;

describe('parsePublicRoadmapMarkdown', () => {
    it('parses right-to-left stages, skips checked items & comments, and extracts dated Latest updates', () => {
        const parsed = parsePublicRoadmapMarkdown(SAMPLE_ISSUE_BODY, { maxUpcomingItems: 6 });

        expect(parsed.totalUpcomingCount).toBe(6);
        expect(parsed.upcomingItems.map((i) => [i.title, i.stage, i.issueNumber])).toEqual([
            ['Follows & Followers-Only privacy', 'in_review', 153],
            ['Watchlist price-target alerts', 'in_progress', 154],
            ['CSV import & collection export', 'ready', 130],
            ['Guest Mode local onboarding', 'up_next', 146],
            ['iOS app with on-device card scanner', 'up_next', 132],
            ['Unlinked future idea', 'up_next', null]
        ]);
        expect(parsed.upcomingItems[0].summary).toBe('Public or approval-gated accounts');
        expect(parsed.upcomingItems[5].url).toBe(PUBLIC_ROADMAP_URL);

        // Default cap is 4 items so the landing page roadmap card stays compact
        const defaultCapped = parsePublicRoadmapMarkdown(SAMPLE_ISSUE_BODY);
        expect(defaultCapped.upcomingItems).toHaveLength(4);
        expect(defaultCapped.totalUpcomingCount).toBe(6);

        expect(parsed.latestUpdates).toEqual([
            {
                id: 'update-152',
                title: 'Shareable binder links & social previews',
                shippedAt: 'Dec 29, 2026',
                issueNumber: 152,
                url: 'https://github.com/cardledger-hq/CardLedger/issues/152'
            },
            {
                id: 'update-149',
                title: 'Wishlists & FT/FS availability tags',
                shippedAt: 'Dec 27, 2026',
                issueNumber: 149,
                url: 'https://github.com/cardledger-hq/CardLedger/issues/149'
            }
        ]);
    });

    it('sorts headings right-to-left even if written out of order and respects maxUpcomingItems cap', () => {
        const outOfOrder = `
## Up next
- Item A (#101)
- Item B (#102)
## In review
- Item C (#103)
## In progress
- Item D (#104)
`;
        const parsed = parsePublicRoadmapMarkdown(outOfOrder, { maxUpcomingItems: 3 });

        expect(parsed.totalUpcomingCount).toBe(4);
        expect(parsed.upcomingItems.map((i) => [i.issueNumber, i.stage])).toEqual([
            [103, 'in_review'],
            [104, 'in_progress'],
            [101, 'up_next']
        ]);
    });
});

describe('fetchPublicRoadmap', () => {
    it('fetches public issue #188 without requiring an auth token', async () => {
        const fetchSpy = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({ body: SAMPLE_ISSUE_BODY, state: 'open' })
        });

        const result = await fetchPublicRoadmap({
            token: '',
            fetchImpl: fetchSpy as unknown as typeof fetch
        });

        expect(fetchSpy).toHaveBeenCalledTimes(1);
        const [, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
        expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
        expect(result.source).toBe('github');
        expect(result.upcomingItems[0].issueNumber).toBe(153);
        expect(result.latestUpdates[0].shippedAt).toBe('Dec 29, 2026');
    });

    it('falls back gracefully to static roadmap items on network failure or empty body', async () => {
        const failingFetch = vi.fn().mockRejectedValue(new Error('offline'));
        const offlineResult = await fetchPublicRoadmap({
            token: '',
            fetchImpl: failingFetch as unknown as typeof fetch
        });

        expect(offlineResult.source).toBe('fallback');
        expect(offlineResult.latestUpdates).toEqual(FALLBACK_LATEST_UPDATES);
        expect(offlineResult.upcomingItems).toEqual(FALLBACK_UPCOMING_ROADMAP.slice(0, 4));
        expect(offlineResult.totalUpcomingCount).toBe(FALLBACK_UPCOMING_ROADMAP.length);
    });
});

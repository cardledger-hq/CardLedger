import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import type { ImageProps } from 'next/image';

vi.mock('next/image', () => ({
    default: ({ src, alt, className, style }: ImageProps) => (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={String(src)} alt={alt} className={className} style={style} />
    )
}));

import {
    FALLBACK_LATEST_UPDATES,
    FALLBACK_UPCOMING_ROADMAP,
    PUBLIC_ROADMAP_URL,
    getIssueUrl
} from '@/src/lib/landingRoadmap';
import {
    BinderSharingShowcase,
    LIVE_DEMO_BINDER_HREF,
    LIVE_DEMO_BINDER_URL
} from '../BinderSharingShowcase';
import { WishlistTradeShowcase } from '../WishlistTradeShowcase';
import { RoadmapSectionView } from '../RoadmapSectionView';

afterEach(() => {
    cleanup();
});

describe('landingRoadmap config', () => {
    it('maintains unique dated Latest updates and valid public roadmap issue #188 URL', () => {
        expect(new Set(FALLBACK_LATEST_UPDATES.map((i) => i.id)).size).toBe(
            FALLBACK_LATEST_UPDATES.length
        );
        for (const item of FALLBACK_LATEST_UPDATES) {
            expect(item.shippedAt.length).toBeGreaterThan(0);
        }

        expect(new Set(FALLBACK_UPCOMING_ROADMAP.map((i) => i.id)).size).toBe(
            FALLBACK_UPCOMING_ROADMAP.length
        );
        expect(PUBLIC_ROADMAP_URL).toBe('https://github.com/cardledger-hq/CardLedger/issues/188');
        expect(getIssueUrl(153)).toBe('https://github.com/cardledger-hq/CardLedger/issues/153');
    });
});

describe('BinderSharingShowcase', () => {
    it('renders open 2-page binder shell with Water default, empty Page 2 pockets, chase fulfillment, List & Share tabs, and no dead Spread tab', () => {
        render(<BinderSharingShowcase />);

        // No dead Spread link/tab — strictly 3 clean tabs: Binder, List, Share
        expect(screen.queryByRole('link', { name: /Open full binder to view 2-page spread/i })).toBeNull();
        expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
            'Binder',
            'List',
            'Share'
        ]);

        // Default cover color is Water (not Slate gray)
        const waterBtn = screen.getByRole('button', { name: /Water binder cover/i });
        expect(waterBtn.getAttribute('aria-pressed')).toBe('true');

        // Default 4x3 renders Page 1 (12 cards) + Page 2 (5 cards + 7 empty dashed pockets) = 17 cards (5 owned, 12 chase -> 29%)
        expect(screen.getByTestId('demo-binder-grid-4x3-p1').children).toHaveLength(12);
        expect(screen.getByTestId('demo-binder-grid-4x3-p2').children).toHaveLength(12);
        expect(screen.getAllByTestId('demo-binder-empty-pocket')).toHaveLength(7);
        expect(screen.getByText(/chase \(29%\)/)).toBeTruthy();

        // Clicking Rayquaza VMAX chase slot fulfills it -> 6 owned, 11 chase (35%)
        fireEvent.click(screen.getByRole('button', { name: /Fulfill Rayquaza VMAX chase slot/i }));
        expect(screen.getByText(/chase \(35%\)/)).toBeTruthy();

        // Toggle to 3x3 (9 pockets/page) and 2x2 (4 pockets/page)
        fireEvent.click(screen.getByRole('button', { name: '3×3' }));
        expect(screen.getByTestId('demo-binder-grid-3x3-p1').children).toHaveLength(9);
        expect(screen.getByTestId('demo-binder-grid-3x3-p2').children).toHaveLength(9);

        fireEvent.click(screen.getByRole('button', { name: '2×2' }));
        expect(screen.getByTestId('demo-binder-grid-2x2-p1').children).toHaveLength(4);
        expect(screen.getByTestId('demo-binder-grid-2x2-p2').children).toHaveLength(4);

        // Mobile page flipper toggles between 1/2 and 2/2
        const nextPageBtns = screen.getAllByRole('button', { name: /Next binder page/i });
        fireEvent.click(nextPageBtns[0]);
        expect(screen.getAllByText('2/2').length).toBeGreaterThan(0);

        // List view shows all 17 cards with interactive Fulfill button
        fireEvent.click(screen.getByRole('tab', { name: /List/i }));
        expect(screen.getByText('Darkrai-EX')).toBeTruthy();
        const fulfillButtons = screen.getAllByRole('button', { name: 'Fulfill' });
        expect(fulfillButtons.length).toBe(11);
        fireEvent.click(fulfillButtons[0]);
        expect(screen.getAllByRole('button', { name: 'Fulfill' }).length).toBe(10);

        // Share tab displays clickable URL and clickable OG preview linking to /u/misty/grail-master-set
        fireEvent.click(screen.getByRole('tab', { name: /Share/i }));
        const urlLink = screen.getByRole('link', { name: LIVE_DEMO_BINDER_URL });
        expect(urlLink.getAttribute('href')).toBe(LIVE_DEMO_BINDER_HREF);

        const ogLink = screen.getByRole('link', {
            name: /Open live Grail Master Set binder by @misty/i
        });
        expect(ogLink.getAttribute('href')).toBe(LIVE_DEMO_BINDER_HREF);

        fireEvent.click(screen.getByRole('button', { name: /Copy/i }));
        expect(screen.getByText('Copied')).toBeTruthy();
    });
});

describe('WishlistTradeShowcase', () => {
    it('supports interactive Got it! wishlist conversion and FT/FS status cycling', () => {
        render(<WishlistTradeShowcase />);

        // Default Wishlist tab keeps $0 added until acquired
        expect(screen.getByText('Wishlist (4)')).toBeTruthy();
        expect(screen.getByText('+$0.00')).toBeTruthy();

        const gotItButtons = screen.getAllByRole('button', { name: 'Got it!' });
        fireEvent.click(gotItButtons[0]);
        expect(screen.getByText('Wishlist (3)')).toBeTruthy();
        expect(screen.getByText('+$642.50')).toBeTruthy();

        // Switch to For Trade / Sale tab and cycle a copy's trade status
        fireEvent.click(screen.getByRole('tab', { name: /For Trade \/ Sale/i }));
        expect(screen.getByText('Owned duplicates')).toBeTruthy();
        const lugiaBtn = screen.getByRole('button', { name: /Change trade status for Lugia/i });
        expect(lugiaBtn.textContent).toBe('For Trade');
        fireEvent.click(lugiaBtn);
        expect(lugiaBtn.textContent).toBe('For Sale');
    });
});

describe('RoadmapSectionView', () => {
    it('renders dated Latest updates, links Track on GitHub to pinned issue #188, and displays stage pills', () => {
        render(
            <RoadmapSectionView
                latestUpdates={FALLBACK_LATEST_UPDATES}
                upcomingItems={[
                    {
                        id: 'roadmap-172',
                        title: 'Public card detail modal',
                        stage: 'in_review',
                        issueNumber: 172,
                        url: getIssueUrl(172)
                    },
                    ...FALLBACK_UPCOMING_ROADMAP.slice(0, 2)
                ]}
                totalUpcomingCount={10}
            />
        );

        expect(screen.getByRole('heading', { name: 'Built in the open.' })).toBeTruthy();
        expect(screen.getByText('Latest updates')).toBeTruthy();
        expect(screen.getByText('Dec 29, 2026')).toBeTruthy();
        expect(screen.getByText('In review')).toBeTruthy();

        // Latest updates titles are plain text (only #issue numbers are clickable)
        const latestTitleEl = screen.getByText('Shareable binder links & social previews');
        expect(latestTitleEl.closest('a')).toBeNull();
        expect(
            screen
                .getByRole('link', {
                    name: /View GitHub issue #152 for Shareable binder links/i
                })
                .getAttribute('href')
        ).toBe('https://github.com/cardledger-hq/CardLedger/issues/152');

        const trackLink = screen.getByRole('link', { name: /Track on GitHub/i });
        expect(trackLink.getAttribute('href')).toBe(PUBLIC_ROADMAP_URL);

        expect(screen.getByText(/Showing 3 of 10 roadmap items/i)).toBeTruthy();
    });
});

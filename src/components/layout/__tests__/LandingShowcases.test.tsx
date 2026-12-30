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
    getIssueUrl,
    getShippedLandingItems,
    getUpcomingRoadmapItems,
    LANDING_ROADMAP_ITEMS
} from '@/src/lib/landingRoadmap';
import {
    BinderSharingShowcase,
    LIVE_DEMO_BINDER_HREF,
    LIVE_DEMO_BINDER_URL
} from '../BinderSharingShowcase';
import { WishlistTradeShowcase } from '../WishlistTradeShowcase';
import { RoadmapSection } from '../RoadmapSection';

afterEach(() => {
    cleanup();
});

describe('landingRoadmap config', () => {
    it('keeps shipped and upcoming items cleanly partitioned with unique IDs and issue links', () => {
        const shipped = getShippedLandingItems();
        const upcoming = getUpcomingRoadmapItems();

        expect(shipped.length + upcoming.length).toBe(LANDING_ROADMAP_ITEMS.length);
        expect(new Set(LANDING_ROADMAP_ITEMS.map((i) => i.id)).size).toBe(
            LANDING_ROADMAP_ITEMS.length
        );

        // Wave 1 shipped highlights (#149, #150, #152)
        expect(shipped.map((i) => i.issueNumber).sort((a, b) => a - b)).toEqual([149, 150, 152]);

        // Upcoming roadmap highlights including Wave 4 graded pricing (#140)
        expect(upcoming.map((i) => i.issueNumber).sort((a, b) => a - b)).toEqual([
            130, 132, 140, 146, 153, 154
        ]);

        expect(getIssueUrl(168)).toBe('https://github.com/cardledger-hq/CardLedger/issues/168');
    });
});

describe('BinderSharingShowcase', () => {
    it('mirrors live /u/misty/grail-master-set (4x3, 3x3, 2x2), fulfills chase slots, switches to List & Share, and links to the live binder', () => {
        render(<BinderSharingShowcase />);

        // Default 4x3 matches live Misty binder: 12 slots -> 3 owned, 9 chase (25%)
        expect(screen.getByTestId('demo-binder-grid-4x3').children).toHaveLength(12);
        expect(screen.getByText(/chase \(25%\)/)).toBeTruthy();

        // Clicking Rayquaza VMAX chase slot fulfills it -> 4 owned, 8 chase (33%)
        fireEvent.click(screen.getByRole('button', { name: /Fulfill Rayquaza VMAX chase slot/i }));
        expect(screen.getByText(/chase \(33%\)/)).toBeTruthy();

        // Toggle to 3x3 (9 pockets) and 2x2 (4 pockets)
        fireEvent.click(screen.getByRole('button', { name: '3×3' }));
        expect(screen.getByTestId('demo-binder-grid-3x3').children).toHaveLength(9);

        fireEvent.click(screen.getByRole('button', { name: '2×2' }));
        expect(screen.getByTestId('demo-binder-grid-2x2').children).toHaveLength(4);
        expect(screen.getByText(/chase \(100%\)/)).toBeTruthy();

        // Muted Spread control links directly to the live full binder
        const spreadLink = screen.getByRole('link', {
            name: /Open full binder to view 2-page spread/i
        });
        expect(spreadLink.getAttribute('href')).toBe(LIVE_DEMO_BINDER_HREF);

        // List view shows all 12 cards with interactive Fulfill button
        fireEvent.click(screen.getByRole('tab', { name: /List/i }));
        expect(screen.getByText('Darkrai-EX')).toBeTruthy();
        const fulfillButtons = screen.getAllByRole('button', { name: 'Fulfill' });
        expect(fulfillButtons.length).toBe(8);
        fireEvent.click(fulfillButtons[0]);
        expect(screen.getAllByRole('button', { name: 'Fulfill' }).length).toBe(7);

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

describe('RoadmapSection', () => {
    it('renders live shipped highlights alongside planned roadmap milestones including #140 graded pricing', () => {
        render(<RoadmapSection />);

        expect(screen.getByRole('heading', { name: 'Built in the open.' })).toBeTruthy();
        expect(screen.getByText('Unlimited free binders')).toBeTruthy();
        expect(screen.getByText('Follows & Followers-Only privacy')).toBeTruthy();
        expect(screen.getByText('Automated graded slab pricing & pop data')).toBeTruthy();

        const gradedLink = screen.getByRole('link', {
            name: /View GitHub issue #140/i
        });
        expect(gradedLink.getAttribute('href')).toBe(
            'https://github.com/cardledger-hq/CardLedger/issues/140'
        );
    });
});

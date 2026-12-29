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
import { BinderSharingShowcase } from '../BinderSharingShowcase';
import { SlabsWishlistShowcase } from '../SlabsWishlistShowcase';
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

        // Wave 1 shipped highlights (#131, #149, #150, #152)
        expect(shipped.map((i) => i.issueNumber).sort((a, b) => a - b)).toEqual([
            131, 149, 150, 152
        ]);

        // Upcoming roadmap highlights (#130, #132, #146, #153, #154)
        expect(upcoming.map((i) => i.issueNumber).sort((a, b) => a - b)).toEqual([
            130, 132, 146, 153, 154
        ]);

        expect(getIssueUrl(168)).toBe('https://github.com/cardledger-hq/CardLedger/issues/168');
    });
});

describe('BinderSharingShowcase', () => {
    it('lets visitors fulfill chase slots, toggle grid presets, and inspect the shared link & Trade Match view', () => {
        render(<BinderSharingShowcase />);

        // Default 3x3 preview shows 6 slots: 4 owned, 2 chase (67%)
        expect(screen.getByText(/4 owned · 2 chase · 67% complete/)).toBeTruthy();

        // Clicking a chase slot fulfills it and updates completion
        fireEvent.click(screen.getByRole('button', { name: /Fulfill Umbreon VMAX chase slot/i }));
        expect(screen.getByText(/5 owned · 1 chase · 83% complete/)).toBeTruthy();

        // Switching to 2x2 shows 4 slots (all 4 owned now -> 100%)
        fireEvent.click(screen.getByRole('button', { name: '2×2' }));
        expect(screen.getByText(/4 owned · 0 chase · 100% complete/)).toBeTruthy();

        // Switching to Shared link & Trade Match tab displays public URL, Trade Match & Share feedback
        fireEvent.click(screen.getByRole('tab', { name: /Shared link & Trade Match/i }));
        expect(screen.getByText('cardledger.io/u/misty/grails')).toBeTruthy();
        expect(screen.getByText(/2 trade matches with your collection/i)).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: /Share/i }));
        expect(screen.getByText('Copied')).toBeTruthy();
    });
});

describe('SlabsWishlistShowcase', () => {
    it('switches grader presets and supports interactive Got It! wishlist conversion', () => {
        render(<SlabsWishlistShowcase />);

        // Default PSA 10 preset
        expect(screen.getByText('#84920144')).toBeTruthy();
        expect(screen.getByText('$1,650.00')).toBeTruthy();

        // Switch to BGS 9.5 and then Raw NM
        fireEvent.click(screen.getByRole('button', { name: 'BGS 9.5' }));
        expect(screen.getByText('#0015938271')).toBeTruthy();
        expect(screen.getByText('TV $1,150')).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'Raw NM' }));
        expect(screen.getByText('Live raw market')).toBeTruthy();
        expect(screen.queryByText('#0015938271')).toBeNull();

        // Switch to Wishlist & Got It! tab
        fireEvent.click(screen.getByRole('tab', { name: /Wishlist & Got It!/i }));
        expect(screen.getByText('Wishlist (3)')).toBeTruthy();
        expect(screen.getByText('+$0.00')).toBeTruthy();

        // Convert first wishlist card to owned collection copy
        const gotItButtons = screen.getAllByRole('button', { name: 'Got it!' });
        fireEvent.click(gotItButtons[0]);
        expect(screen.getByText('Wishlist (2)')).toBeTruthy();
        expect(screen.getByText('+$1,771.37')).toBeTruthy();
    });
});

describe('RoadmapSection', () => {
    it('renders live shipped highlights alongside planned roadmap milestones with GitHub links', () => {
        render(<RoadmapSection />);

        expect(screen.getByRole('heading', { name: 'Built in the open.' })).toBeTruthy();
        expect(screen.getByText('Unlimited free binders')).toBeTruthy();
        expect(screen.getByText('Follows & Followers-Only privacy')).toBeTruthy();
        expect(screen.getByText('iOS app with on-device card scanner')).toBeTruthy();

        const followsLink = screen.getByRole('link', {
            name: /View GitHub issue #153/i
        });
        expect(followsLink.getAttribute('href')).toBe(
            'https://github.com/cardledger-hq/CardLedger/issues/153'
        );
    });
});

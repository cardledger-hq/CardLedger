import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import {
    BinderVisibility,
    CardCondition,
    CardVariant,
    GradingCompany,
    ProfileSectionVisibility,
    TradeStatus,
    WishlistIntent
} from '@/prisma/generated/enums';
import { UserAvatar } from '../UserAvatar';
import { PublicProfileView } from '@/src/app/u/[username]/_components/PublicProfileView';
import type { PublicProfileFull } from '@/src/services/profileService';

vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh: vi.fn(), push: vi.fn() })
}));

vi.mock('idb-keyval', () => ({
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue(undefined),
    del: vi.fn().mockResolvedValue(undefined)
}));

vi.mock('@/src/components/portfolio/PortfolioChart', () => ({
    PortfolioChart: ({ showCostBasis }: { showCostBasis?: boolean }) => (
        <div data-testid='portfolio-chart'>costBasis={String(showCostBasis)}</div>
    )
}));

vi.mock('@/src/lib/store/currencyStore', () => ({
    useFormatPrice: () => (amount: number) => `$${amount.toFixed(2)}`
}));

function makePublicProfile(overrides: Partial<PublicProfileFull> = {}): PublicProfileFull {
    return {
        status: 'ok',
        userId: 'user_1',
        username: 'misty',
        displayUsername: 'Misty',
        name: 'Misty Waterflower',
        bio: 'Collecting Water holos',
        socialHandles: { reddit: 'misty_tcg', discord: 'misty.water' },
        avatar: {
            oauthImage: null,
            avatarCardId: 'sv3-223',
            avatarImageKey: 'cards/sv3-223',
            avatarCrop: { x: 40, y: 25, zoom: 2, rotate: -15 }
        },
        createdAt: '2026-01-01T00:00:00Z',
        isOwner: false,
        isProfilePublic: true,
        visibility: {
            tradeList: true,
            wishlist: true,
            portfolio: true,
            showPortfolioCostBasis: false
        },
        stats: {
            publicBinderCount: 1,
            tradeItemCount: 2,
            wishlistItemCount: 1,
            memberSince: '2026-01-01T00:00:00Z'
        },
        showcase: {
            featuredBinder: null,
            featuredBinderIsPrivate: false,
            spotlightCards: [
                {
                    slotIndex: 0,
                    collectionEntryId: 'ce_1',
                    cardId: 'sv3-223',
                    cardName: 'Charizard ex',
                    cardNumber: '223',
                    setName: 'Obsidian Flames',
                    imageKey: 'cards/sv3-223',
                    variant: CardVariant.Holo,
                    condition: CardCondition.graded,
                    gradingCompany: GradingCompany.PSA,
                    grade: '10',
                    tradeStatus: TradeStatus.FOR_TRADE,
                    askingPrice: 150,
                    marketValue: 180
                }
            ]
        },
        binders: [
            {
                id: 'b_1',
                name: 'Trade Binder',
                slug: 'trade-binder',
                description: 'All spares',
                visibility: BinderVisibility.PUBLIC,
                cols: 3,
                rows: 3,
                color: 'water',
                hidePrices: false,
                coverCardId: null,
                coverImageKey: null,
                coverCrop: null,
                previewCards: [],
                totalSlots: 4,
                ownedCount: 4,
                chaseCount: 0,
                completionPercent: null,
                totalMarketValue: 250,
                createdAt: '2026-02-01T00:00:00Z'
            }
        ],
        tradeItems: [
            {
                id: 't_1',
                cardId: 'base1-2',
                cardName: 'Blastoise',
                cardNumber: '2',
                setName: 'Base Set',
                imageKey: 'cards/base1-2',
                variant: CardVariant.Holo,
                condition: CardCondition.nearMint,
                gradingCompany: null,
                grade: null,
                tradeStatus: TradeStatus.FOR_TRADE,
                askingPrice: null,
                tradeNote: 'LP-NM',
                marketValue: 85
            },
            {
                id: 't_2',
                cardId: 'base1-4',
                cardName: 'Charizard',
                cardNumber: '4',
                setName: 'Base Set',
                imageKey: 'cards/base1-4',
                variant: CardVariant.Holo,
                condition: CardCondition.nearMint,
                gradingCompany: null,
                grade: null,
                tradeStatus: TradeStatus.FOR_SALE,
                askingPrice: 300,
                tradeNote: null,
                marketValue: 320
            }
        ],
        wishlistItems: [
            {
                id: 'w_1',
                cardId: 'base1-15',
                cardName: 'Venusaur',
                cardNumber: '15',
                setName: 'Base Set',
                imageKey: 'cards/base1-15',
                desiredVariant: CardVariant.Holo,
                desiredCondition: CardCondition.nearMint,
                desiredGradingCompany: null,
                desiredGrade: null,
                intent: WishlistIntent.WANT_TO_BUY,
                note: null,
                marketValue: 75,
                createdAt: '2026-02-01T00:00:00Z'
            }
        ],
        portfolio: {
            showCostBasis: false,
            totalMarketValue: 500,
            totalCards: 2,
            uniqueSetCount: 2,
            rawCount: 1,
            gradedCount: 1,
            unpricedGradedCount: 0,
            history: [{ date: '2026-01-01', price: 500 }],
            holdings: [
                {
                    id: 'ce_1',
                    cardId: 'sv3-223',
                    cardName: 'Charizard ex',
                    cardNumber: '223',
                    setId: 'sv3',
                    setName: 'Obsidian Flames',
                    imageKey: 'cards/sv3-223',
                    variant: CardVariant.Holo,
                    condition: CardCondition.graded,
                    gradingCompany: GradingCompany.PSA,
                    grade: '10',
                    tradeStatus: TradeStatus.NONE,
                    askingPrice: null,
                    acquiredAt: '2026-01-01T00:00:00Z',
                    marketValue: 500
                }
            ]
        },
        ...overrides
    };
}

describe('UserAvatar & PublicProfileView', () => {
    afterEach(() => {
        cleanup();
    });

    it('renders card-art avatar with pan, zoom, and rotate transforms', () => {
        render(
            <UserAvatar
                name='Misty'
                avatarCardId='sv3-223'
                avatarImageKey='cards/sv3-223'
                avatarCrop={{ x: 30, y: 20, zoom: 2.5, rotate: -10 }}
            />
        );
        const img = screen.getByRole('img', { name: /Misty avatar/i });
        expect(img.style.objectPosition).toBe('30% 20%');
        expect(img.style.transform).toContain('scale(2.5)');
        expect(img.style.transform).toContain('rotate(-10deg)');
    });

    it('renders non-navigable binder previews for visitors and owner links for the owner', () => {
        const { rerender } = render(<PublicProfileView data={makePublicProfile({ isOwner: false })} />);
        expect(screen.getByText(/Full binder view coming soon/i)).toBeTruthy();
        expect(screen.queryByRole('link', { name: /Trade Binder/i })).toBeNull();

        rerender(<PublicProfileView data={makePublicProfile({ isOwner: true })} />);
        const ownerLink = screen.getByRole('link', { name: /Trade Binder/i });
        expect(ownerLink.getAttribute('href')).toBe('/dashboard/binders/b_1');
    });

    it('renders Letterboxd-style 2-column Overview with shelves, Collection breakdown card, and tab navigation', () => {
        render(<PublicProfileView data={makePublicProfile({ isOwner: true })} />);

        expect(screen.getByRole('tab', { name: /^Overview$/i }).getAttribute('aria-selected')).toBe(
            'true'
        );
        expect(screen.getByLabelText(/Collector showcase/i)).toBeTruthy();
        expect(screen.getByLabelText(/Public binders preview/i)).toBeTruthy();
        expect(screen.getByLabelText(/For trade or sale preview/i)).toBeTruthy();
        expect(screen.getByLabelText(/Wishlist preview/i)).toBeTruthy();
        expect(screen.getByLabelText(/Collection breakdown/i)).toBeTruthy();
        expect(screen.getByRole('link', { name: /Manage binders/i }).getAttribute('href')).toBe(
            '/dashboard/binders'
        );

        // Browse switches to Collection gallery
        fireEvent.click(screen.getByRole('button', { name: /^Browse$/i }));
        expect(
            screen.getByRole('tab', { name: /Collection/i }).getAttribute('aria-selected')
        ).toBe('true');
        expect(screen.getByLabelText(/Search public collection/i)).toBeTruthy();

        // Go back to Overview and click View Portfolio
        fireEvent.mouseDown(screen.getByRole('tab', { name: /^Overview$/i }));
        fireEvent.click(screen.getByRole('tab', { name: /^Overview$/i }));
        fireEvent.click(screen.getByRole('button', { name: /View Portfolio/i }));
        expect(screen.getByRole('tab', { name: /^Portfolio$/i }).getAttribute('aria-selected')).toBe(
            'true'
        );
        expect(screen.getByTestId('portfolio-chart').textContent).toBe('costBasis=false');
        expect(screen.getByRole('link', { name: /^Settings$/i }).getAttribute('href')).toBe(
            '/settings'
        );
    });

    it('filters For Trade / Sale tab and hides Cost / Gain columns when spending toggle is OFF', () => {
        render(<PublicProfileView data={makePublicProfile()} />);

        // Switch to For Trade / Sale tab (Radix Tabs responds to pointerDown/mouseDown or click)
        const tradeTab = screen.getByRole('tab', { name: /For Trade \/ Sale/i });
        fireEvent.mouseDown(tradeTab);
        fireEvent.click(tradeTab);

        expect(screen.getByText('Blastoise')).toBeTruthy();
        expect(screen.getByText('Charizard')).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: /^For Sale$/i }));
        expect(screen.queryByText('Blastoise')).toBeNull();
        expect(screen.getByText('Charizard')).toBeTruthy();

        // Switch to Portfolio tab with showPortfolioCostBasis: false
        const portfolioTab = screen.getByRole('tab', { name: /^Portfolio$/i });
        fireEvent.mouseDown(portfolioTab);
        fireEvent.click(portfolioTab);

        expect(screen.getByTestId('portfolio-chart').textContent).toBe('costBasis=false');
        expect(screen.queryByText(/All-Time Return/i)).toBeNull();
        expect(screen.queryByRole('button', { name: /^Cost$/i })).toBeNull();
        expect(screen.queryByRole('button', { name: /Gain\/Loss/i })).toBeNull();
    });

    it('shows Cost and Gain/Loss columns when showPortfolioCostBasis is ON', () => {
        const profile = makePublicProfile({
            portfolio: {
                showCostBasis: true,
                totalMarketValue: 500,
                totalCostBasis: 300,
                totalProfit: 200,
                profitPercent: 66.67,
                totalCards: 1,
                uniqueSetCount: 1,
                rawCount: 0,
                gradedCount: 1,
                unpricedGradedCount: 0,
                history: [{ date: '2026-01-01', price: 500, costBasis: 300 }],
                holdings: [
                    {
                        id: 'ce_1',
                        cardId: 'sv3-223',
                        cardName: 'Charizard ex',
                        cardNumber: '223',
                        setId: 'sv3',
                        setName: 'Obsidian Flames',
                        imageKey: 'cards/sv3-223',
                        variant: CardVariant.Holo,
                        condition: CardCondition.graded,
                        gradingCompany: GradingCompany.PSA,
                        grade: '10',
                        tradeStatus: TradeStatus.NONE,
                        askingPrice: null,
                        acquiredAt: '2026-01-01T00:00:00Z',
                        marketValue: 500,
                        purchasePrice: 300,
                        gain: 200,
                        gainPercent: 66.67
                    }
                ]
            }
        });

        render(<PublicProfileView data={profile} />);
        const portfolioTab = screen.getByRole('tab', { name: /^Portfolio$/i });
        fireEvent.mouseDown(portfolioTab);
        fireEvent.click(portfolioTab);

        expect(screen.getByTestId('portfolio-chart').textContent).toBe('costBasis=true');
        expect(screen.getByText(/All-Time Return/i)).toBeTruthy();
        expect(screen.getByRole('button', { name: /^Cost$/i })).toBeTruthy();
        expect(screen.getByRole('button', { name: /Gain\/Loss/i })).toBeTruthy();
    });

    it('shows owner-only notice on a Private tab when viewing own public profile', () => {
        const profile = makePublicProfile({
            isOwner: true,
            isProfilePublic: true,
            ownerPrivacy: {
                wishlistVisibility: ProfileSectionVisibility.PRIVATE,
                tradeListVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
                portfolioVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
                showPortfolioCostBasis: false
            }
        });

        render(<PublicProfileView data={profile} />);
        const wishlistTab = screen.getByRole('tab', { name: /Wishlist/i });
        fireEvent.mouseDown(wishlistTab);
        fireEvent.click(wishlistTab);

        expect(
            screen.getByText(/Your Wishlist is set to Private — only you can see this tab\./i)
        ).toBeTruthy();
    });

    it('renders Letterboxd-style header stats without duplicating trade/wishlist tab counts and exposes Edit showcase for owner', () => {
        render(<PublicProfileView data={makePublicProfile({ isOwner: true })} />);

        expect(screen.getByText(/Joined (Dec 2025|Jan 2026)/i)).toBeTruthy();
        expect(screen.getByRole('button', { name: /Edit showcase/i })).toBeTruthy();
        expect(screen.getByText(/Manage:/i)).toBeTruthy();
        const headerSection = screen.getByRole('heading', { name: /Misty Waterflower/i }).closest('section');
        expect(headerSection?.textContent).toMatch(/graded slab/i);
        // Trade / Wishlist counts live on the tabs/shelves, not duplicated in the header stats row
        expect(headerSection?.textContent).not.toMatch(/for trade\/sale/i);
        expect(headerSection?.textContent).not.toMatch(/\d+\s*wishlist/i);
    });
});

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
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
import { ProfileHeaderShell } from '@/src/app/u/[username]/_components/ProfileHeaderShell';
import { ProfileOverviewView } from '@/src/app/u/[username]/_components/ProfileOverviewView';
import { PublicCollectionTab } from '@/src/app/u/[username]/_components/PublicCollectionTab';
import { PublicTradeListTab } from '@/src/app/u/[username]/_components/PublicTradeListTab';
import { PublicPortfolioTab } from '@/src/app/u/[username]/_components/PublicPortfolioTab';
import { OwnerPrivateSectionBanner } from '@/src/app/u/[username]/_components/ProfileSectionNotice';
import type { PublicProfileFull } from '@/src/services/profileService';

let mockPathname = '/u/misty';

vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
    usePathname: () => mockPathname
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

describe('UserAvatar & Profile Subpage Components', () => {
    beforeEach(() => {
        mockPathname = '/u/misty';
    });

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

    it('renders Twitter-style ProfileHeaderShell with integrated URL sub-nav inside the header card', () => {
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

        mockPathname = '/u/Misty/wishlist';
        render(<ProfileHeaderShell data={profile} />);

        const headerSection = screen
            .getByRole('heading', { name: /Misty Waterflower/i })
            .closest('section');
        expect(headerSection).toBeTruthy();

        const nav = within(headerSection!).getByRole('navigation', { name: /Profile sections/i });
        expect(nav).toBeTruthy();

        expect(within(nav).getByRole('link', { name: /^Overview$/i }).getAttribute('href')).toBe(
            '/u/misty'
        );
        expect(within(nav).getByRole('link', { name: /Collection/i }).getAttribute('href')).toBe(
            '/u/misty/collection'
        );
        expect(
            within(nav).getByRole('link', { name: /Public Binders/i }).getAttribute('href')
        ).toBe('/u/misty/binders');
        expect(
            within(nav).getByRole('link', { name: /For Trade \/ Sale/i }).getAttribute('href')
        ).toBe('/u/misty/trade');

        const wishlistLink = within(nav).getByRole('link', { name: /Wishlist/i });
        expect(wishlistLink.getAttribute('href')).toBe('/u/misty/wishlist');
        // Case-insensitive match on /u/Misty/wishlist highlights active link
        expect(wishlistLink.getAttribute('aria-current')).toBe('page');
        expect(wishlistLink.querySelector('svg')).toBeTruthy();

        expect(within(nav).getByRole('link', { name: /^Portfolio$/i }).getAttribute('href')).toBe(
            '/u/misty/portfolio'
        );

        expect(screen.getByText(/Joined (Dec 2025|Jan 2026)/i)).toBeTruthy();
        expect(screen.getByText(/Manage:/i)).toBeTruthy();
        // Stats row does not duplicate trade/wishlist counts inside the header stats block
        const statsRow = screen.getByText(/graded slab/i).closest('div');
        expect(statsRow?.textContent).not.toMatch(/for trade\/sale/i);
        expect(statsRow?.textContent).not.toMatch(/\d+\s*wishlist/i);
    });

    it('renders non-navigable binder previews for visitors and owner links for the owner', () => {
        const { rerender } = render(
            <ProfileOverviewView data={makePublicProfile({ isOwner: false })} />
        );
        expect(screen.getByText(/Full binder view coming soon/i)).toBeTruthy();
        expect(screen.queryByRole('link', { name: /Trade Binder/i })).toBeNull();

        rerender(<ProfileOverviewView data={makePublicProfile({ isOwner: true })} />);
        const ownerLink = screen.getByRole('link', { name: /Trade Binder/i });
        expect(ownerLink.getAttribute('href')).toBe('/dashboard/binders/b_1');
    });

    it('renders Letterboxd-style 2-column Overview with real Link navigation and larger clean Featured Binder', () => {
        const base = makePublicProfile({ isOwner: true });
        const profile = makePublicProfile({
            isOwner: true,
            showcase: {
                ...base.showcase,
                featuredBinder: {
                    ...base.binders[0],
                    id: 'b_featured',
                    name: 'Pikachu Showcase',
                    coverCardId: 'swsh-p-295',
                    coverImageKey: 'cards/swsh-p-295'
                }
            }
        });

        render(<ProfileOverviewView data={profile} />);

        expect(screen.getByLabelText(/Collector showcase/i)).toBeTruthy();
        expect(screen.getByRole('button', { name: /Edit showcase/i })).toBeTruthy();

        const bindersSection = screen.getByLabelText(/Public binders preview/i);
        expect(
            within(bindersSection).getByRole('link', { name: /Manage binders/i }).getAttribute('href')
        ).toBe('/dashboard/binders');
        expect(
            within(bindersSection).getByRole('link', { name: /See all/i }).getAttribute('href')
        ).toBe('/u/misty/binders');

        const tradeSection = screen.getByLabelText(/For trade or sale preview/i);
        expect(
            within(tradeSection).getByRole('link', { name: /See all/i }).getAttribute('href')
        ).toBe('/u/misty/trade');

        const wishlistSection = screen.getByLabelText(/Wishlist preview/i);
        expect(
            within(wishlistSection).getByRole('link', { name: /See all/i }).getAttribute('href')
        ).toBe('/u/misty/wishlist');

        const breakdown = screen.getByLabelText(/Collection breakdown/i);
        expect(
            within(breakdown).getByRole('link', { name: /^Browse$/i }).getAttribute('href')
        ).toBe('/u/misty/collection');
        expect(
            within(breakdown).getByRole('link', { name: /View Portfolio/i }).getAttribute('href')
        ).toBe('/u/misty/portfolio');

        // Featured Binder uses wider cover container and omits redundant "Featured" overlay badge
        const featuredHeading = screen.getByRole('heading', { name: /^Featured Binder$/i });
        const featuredWrapper = featuredHeading.parentElement!;
        expect(within(featuredWrapper).queryByText(/^Featured$/)).toBeNull();
        expect(featuredWrapper.innerHTML).toContain('w-[46%]');
    });

    it('filters PublicTradeListTab and PublicCollectionTab using shared ProfileCardTile', () => {
        const profile = makePublicProfile();
        const { unmount } = render(<PublicTradeListTab items={profile.tradeItems} />);

        expect(screen.getByText('Blastoise')).toBeTruthy();
        expect(screen.getByText('Charizard')).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: /^For Sale$/i }));
        expect(screen.queryByText('Blastoise')).toBeNull();
        expect(screen.getByText('Charizard')).toBeTruthy();
        unmount();

        render(<PublicCollectionTab holdings={profile.portfolio!.holdings} />);
        const searchInput = screen.getByLabelText(/Search public collection/i);
        expect(screen.getByRole('link', { name: /Charizard ex/i }).getAttribute('href')).toBe(
            '/cards/sv3-223'
        );
        fireEvent.change(searchInput, { target: { value: 'nonexistent-card' } });
        expect(screen.getByText(/No cards match your current filters/i)).toBeTruthy();
    });

    it('hides Cost / Gain columns in PublicPortfolioTab when spending toggle is OFF and shows them when ON', () => {
        const profileOff = makePublicProfile({ isOwner: true });
        const { rerender } = render(
            <PublicPortfolioTab portfolio={profileOff.portfolio!} isOwner={true} />
        );

        expect(screen.getByTestId('portfolio-chart').textContent).toBe('costBasis=false');
        expect(screen.getByRole('link', { name: /^Settings$/i }).getAttribute('href')).toBe(
            '/settings'
        );
        expect(screen.queryByText(/All-Time Return/i)).toBeNull();
        expect(screen.queryByRole('button', { name: /^Cost$/i })).toBeNull();
        expect(screen.queryByRole('button', { name: /Gain\/Loss/i })).toBeNull();

        const portfolioOn = {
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
        };

        rerender(<PublicPortfolioTab portfolio={portfolioOn} isOwner={true} />);
        expect(screen.getByTestId('portfolio-chart').textContent).toBe('costBasis=true');
        expect(screen.getByText(/All-Time Return/i)).toBeTruthy();
        expect(screen.getByRole('button', { name: /^Cost$/i })).toBeTruthy();
        expect(screen.getByRole('button', { name: /Gain\/Loss/i })).toBeTruthy();
    });

    it('renders OwnerPrivateSectionBanner linking to Settings', () => {
        render(<OwnerPrivateSectionBanner sectionLabel='Wishlist' />);
        expect(
            screen.getByText(/Your Wishlist is set to Private — only you can see this page\./i)
        ).toBeTruthy();
        expect(screen.getByRole('link', { name: /Change privacy/i }).getAttribute('href')).toBe(
            '/settings'
        );
    });
});

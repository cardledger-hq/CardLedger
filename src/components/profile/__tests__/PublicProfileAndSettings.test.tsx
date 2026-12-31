import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react';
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
import { ShowcaseEditor } from '../ShowcaseEditor';
import { PortfolioSparkline } from '@/src/components/portfolio/PortfolioSparkline';
import { TooltipProvider } from '@/src/components/ui/tooltip';
import { useProfileStore } from '@/src/lib/store/profileStore';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { useBinderStore } from '@/src/lib/store/binderStore';
import { useWishlistStore } from '@/src/lib/store/wishlistStore';
import { useCardStore } from '@/src/lib/store/cardStore';
import { ProfileHeaderShell } from '@/src/app/u/[username]/_components/ProfileHeaderShell';
import { ProfileOverviewView } from '@/src/app/u/[username]/_components/ProfileOverviewView';
import { ProfileDataProvider } from '@/src/app/u/[username]/_components/ProfileDataContext';
import { ProfileCollectionRoute } from '@/src/app/u/[username]/_components/ProfileCollectionRoute';
import { CollectionBreakdownCard } from '@/src/app/u/[username]/_components/CollectionBreakdownCard';
import { PublicCollectionTab } from '@/src/app/u/[username]/_components/PublicCollectionTab';
import { PublicTradeListTab } from '@/src/app/u/[username]/_components/PublicTradeListTab';
import { PublicWishlistTab } from '@/src/app/u/[username]/_components/PublicWishlistTab';
import { PublicPortfolioTab } from '@/src/app/u/[username]/_components/PublicPortfolioTab';
import { OwnerPrivateSectionBanner } from '@/src/app/u/[username]/_components/ProfileSectionNotice';
import type { PublicProfileFull } from '@/src/services/profileService';

let mockPathname = '/u/misty';
let mockAuthUserId: string | null = null;

vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
    usePathname: () => mockPathname,
    useSearchParams: () => new URLSearchParams()
}));

vi.mock('idb-keyval', () => ({
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue(undefined),
    del: vi.fn().mockResolvedValue(undefined)
}));

vi.mock('@/src/providers/OfflineProvider', () => ({
    useIsOffline: () => false
}));

vi.mock('@/src/providers/SessionProvider', () => ({
    useAuthSession: () => ({
        data: mockAuthUserId ? { user: { id: mockAuthUserId } } : null
    })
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
                    tradeNote: null,
                    acquiredAt: '2026-01-01T00:00:00Z',
                    updatedAt: '2026-01-01T00:00:00Z',
                    highlightRank: null,

                    availableVariants: [CardVariant.Holo],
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
                marketValue: 85,
                highlightRank: null,
                updatedAt: '2026-02-01T00:00:00Z',

                availableVariants: [CardVariant.Holo]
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
                marketValue: 320,
                highlightRank: 0,
                updatedAt: '2026-02-02T00:00:00Z',

                availableVariants: [CardVariant.Holo]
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
            history: [
                { date: '2026-01-01', price: 420 },
                { date: '2026-02-01', price: 500 }
            ],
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
                    tradeNote: null,
                    acquiredAt: '2026-01-01T00:00:00Z',
                    updatedAt: '2026-01-01T00:00:00Z',
                    highlightRank: null,

                    availableVariants: [CardVariant.Holo],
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

    it('renders compact Twitter-style ProfileHeaderShell without redundant middle stats bar', () => {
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
        expect(within(nav).getByRole('link', { name: /^Binders\s*1$/i }).getAttribute('href')).toBe(
            '/u/misty/binders'
        );
        expect(
            within(nav).getByRole('link', { name: /^Trade \/ Sale\s*2$/i }).getAttribute('href')
        ).toBe('/u/misty/trade');

        const wishlistLink = within(nav).getByRole('link', { name: /Wishlist/i });
        expect(wishlistLink.getAttribute('href')).toBe('/u/misty/wishlist');
        // Case-insensitive match on /u/Misty/wishlist highlights active link
        expect(wishlistLink.getAttribute('aria-current')).toBe('page');
        expect(wishlistLink.className).toContain('text-xs');
        expect(wishlistLink.querySelector('svg')).toBeTruthy();

        expect(within(nav).getByRole('link', { name: /^Portfolio$/i }).getAttribute('href')).toBe(
            '/u/misty/portfolio'
        );

        expect(screen.getByText(/Joined (Dec 2025|Jan 2026)/i)).toBeTruthy();
        expect(screen.getByText(/Manage:/i)).toBeTruthy();
        // Redundant middle stats row removed from header card
        expect(headerSection!.textContent).not.toMatch(/graded slab/i);
        expect(headerSection!.textContent).not.toMatch(/public binder/i);
    });

    it('links public binder previews directly to /u/[username]/[binderSlug] for both visitors and owners', () => {
        const { rerender } = render(
            <ProfileOverviewView data={makePublicProfile({ isOwner: false })} />
        );
        expect(screen.queryByText(/Full binder view coming soon/i)).toBeNull();
        const visitorLink = screen.getByRole('link', { name: /Trade Binder/i });
        expect(visitorLink.getAttribute('href')).toBe('/u/misty/trade-binder');

        rerender(<ProfileOverviewView data={makePublicProfile({ isOwner: true })} />);
        const ownerLink = screen.getByRole('link', { name: /Trade Binder/i });
        expect(ownerLink.getAttribute('href')).toBe('/u/misty/trade-binder');
    });

    it('renders zero-query Trade Match banners and match filters on PublicTradeListTab and PublicWishlistTab for signed-in visitors', () => {
        mockAuthUserId = 'visitor_brock';
        useWishlistStore.setState({
            userId: 'visitor_brock',
            status: 'ready_from_cache',
            items: [
                {
                    id: 'vw_1',
                    userId: 'visitor_brock',
                    cardId: 'base1-2',
                    desiredVariant: CardVariant.Holo,
                    desiredCondition: CardCondition.nearMint,
                    desiredGradingCompany: null,
                    desiredGrade: null,
                    intent: WishlistIntent.WANT_TO_TRADE,
                    note: null,
                    targetPrice: null,
                    notifyEmail: false,
                    lastNotifiedAt: null,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                    deletedAt: null
                }
            ]
        });
        useCollectionStore.setState({
            userId: 'visitor_brock',
            status: 'ready_from_cache',
            entries: [
                {
                    id: 'vc_1',
                    userId: 'visitor_brock',
                    cardId: 'base1-15',
                    purchasePrice: 60,
                    variant: CardVariant.Holo,
                    condition: CardCondition.nearMint,
                    gradingCompany: null,
                    grade: null,
                    certNumber: null,
                    customMarketValue: null,
                    tradeStatus: TradeStatus.FOR_TRADE,
                    askingPrice: 80,
                    tradeNote: null,
                    tradeHighlightRank: null,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                    deletedAt: null
                }
            ]
        });

        const profile = makePublicProfile({ isOwner: false });
        const { unmount } = render(
            <PublicTradeListTab
                items={profile.tradeItems}
                ownerDisplayUsername={profile.displayUsername}
                isOwner={false}
            />
        );
        expect(
            screen.getByText(/@Misty has 1 card from your Wishlist marked For Trade \/ Sale\./i)
        ).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: /Highlight matches/i }));
        expect(screen.getByText('Blastoise')).toBeTruthy();
        expect(screen.queryByText('Charizard')).toBeNull();
        unmount();

        render(
            <PublicWishlistTab
                items={profile.wishlistItems}
                ownerUserId={profile.userId}
                ownerUsername={profile.username}
                ownerDisplayUsername={profile.displayUsername}
                isOwner={false}
                isPubliclyShareable
            />
        );
        expect(
            screen.getByText(
                /You have 1 card marked For Trade \/ Sale on @Misty's Wishlist\./i
            )
        ).toBeTruthy();

        mockAuthUserId = null;
    });

    it('renders FT/FS above Public Binders, drops redundant Manage binders beside See all, and includes SVG sparkline', () => {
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

        const tradeSection = screen.getByLabelText(/For trade or sale preview/i);
        const bindersSection = screen.getByLabelText(/Public binders preview/i);
        const wishlistSection = screen.getByLabelText(/Wishlist preview/i);

        // For Trade / Sale appears before Public Binders in DOM order
        expect(
            tradeSection.compareDocumentPosition(bindersSection) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();

        // Public Binders shelf header omits redundant "Manage binders" link when binders exist
        expect(
            within(bindersSection).queryByRole('link', { name: /Manage binders/i })
        ).toBeNull();
        expect(
            within(bindersSection).getByRole('link', { name: /See all/i }).getAttribute('href')
        ).toBe('/u/misty/binders');
        expect(
            within(tradeSection).getByRole('link', { name: /See all/i }).getAttribute('href')
        ).toBe('/u/misty/trade');
        expect(
            within(wishlistSection).getByRole('link', { name: /See all/i }).getAttribute('href')
        ).toBe('/u/misty/wishlist');

        const showcaseSection = screen.getByLabelText(/Collector showcase/i);
        const showcaseLink = within(showcaseSection).getByRole('link', { name: /Charizard ex/i });
        expect(showcaseLink.className).toContain('aspect-[2.5/3.5]');
        expect(showcaseLink.innerHTML).toContain('group-hover:opacity-100');
        expect(showcaseLink.innerHTML).toContain('z-10');
        expect(showcaseLink.innerHTML).toContain('from-black/95');

        // Right-rail card renders real SVG sparkline + Browse / View Portfolio links
        const breakdown = screen.getByLabelText(/Collection breakdown/i);
        expect(
            within(breakdown).getByRole('link', { name: /^Browse$/i }).getAttribute('href')
        ).toBe('/u/misty/collection');
        expect(
            within(breakdown).getByRole('link', { name: /View Portfolio/i }).getAttribute('href')
        ).toBe('/u/misty/portfolio');
        const sparkline = within(breakdown).getByRole('img', { name: /Portfolio market value/i });
        expect(sparkline.querySelector('svg path')).toBeTruthy();

        // Featured Binder uses wider cover container and omits redundant "Featured" overlay badge
        const featuredHeading = screen.getByRole('heading', { name: /^Featured Binder$/i });
        const featuredWrapper = featuredHeading.parentElement!;
        expect(within(featuredWrapper).queryByText(/^Featured$/)).toBeNull();
        expect(featuredWrapper.innerHTML).toContain('w-[46%]');
    });

    it('keeps empty-state Manage binders CTA on owner profile with no public binders', () => {
        render(
            <ProfileOverviewView
                data={makePublicProfile({ isOwner: true, binders: [] })}
            />
        );
        const bindersSection = screen.getByLabelText(/Public binders preview/i);
        expect(
            within(bindersSection).getByRole('link', { name: /Manage binders/i }).getAttribute('href')
        ).toBe('/binders');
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

    it('opens the copy-detail modal from a trade row instead of navigating to /cards', () => {
        const profile = makePublicProfile();
        render(<PublicTradeListTab items={profile.tradeItems} />);

        fireEvent.click(screen.getByText('Blastoise'));
        expect(screen.getByRole('dialog')).toBeTruthy();
        // Copy-specific context that /cards/[cardId] would lose:
        expect(screen.getByText('Trade note')).toBeTruthy();
        expect(screen.getAllByText('LP-NM').length).toBeGreaterThanOrEqual(2);
        // Scan counter follows visual order — Charizard (highlighted) is row 1:
        expect(screen.getByText('2 / 2')).toBeTruthy();
    });

    it('surfaces the owner highlight star on trade rows (pinned state from data)', () => {
        const profile = makePublicProfile({ isOwner: true });
        render(<PublicTradeListTab items={profile.tradeItems} isOwner={true} />);

        expect(
            screen.getByRole('button', { name: 'Remove from highlighted Trade cards' })
        ).toBeTruthy();
        expect(
            screen.getByRole('button', { name: 'Highlight to top of Trade list' })
        ).toBeTruthy();
    });

    it('splits the trade list into a Highlights row and More listings with explicit sort control', () => {
        const profile = makePublicProfile();
        render(<PublicTradeListTab items={profile.tradeItems} />);

        // t_2 (Charizard) is highlighted in the fixture → own row above the separator.
        expect(screen.getByRole('heading', { name: /Highlights/i })).toBeTruthy();
        expect(screen.getByRole('heading', { name: /More listings/i })).toBeTruthy();
        expect(screen.getByRole('combobox', { name: /Sort trade list/i })).toBeTruthy();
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
                    tradeNote: null,
                    acquiredAt: '2026-01-01T00:00:00Z',
                    updatedAt: '2026-01-01T00:00:00Z',
                    highlightRank: null,

                    availableVariants: [CardVariant.Holo],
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

    it('renders + Add social links pill only for owners with no social handles', () => {
        const emptySocialsOwner = makePublicProfile({ isOwner: true, socialHandles: {} });
        const { rerender } = render(<ProfileHeaderShell data={emptySocialsOwner} />);
        const cta = screen.getByRole('link', { name: /Add social links/i });
        expect(cta.getAttribute('href')).toBe('/settings');

        rerender(
            <ProfileHeaderShell data={makePublicProfile({ isOwner: false, socialHandles: {} })} />
        );
        expect(screen.queryByRole('link', { name: /Add social links/i })).toBeNull();
    });

    it('slices CollectionBreakdownCard sparkline to 6M when history exceeds 6 months and shows ALL otherwise', () => {
        const basePortfolio = makePublicProfile().portfolio!;
        const longHistory = [
            { date: '2025-01-01', price: 100 },
            { date: '2025-06-01', price: 200 },
            { date: '2025-12-01', price: 250 }
        ];
        const { rerender } = render(
            <CollectionBreakdownCard
                portfolio={{ ...basePortfolio, totalMarketValue: 250, history: longHistory }}
                collectionHref='/u/misty/collection'
                portfolioHref='/u/misty/portfolio'
            />
        );
        expect(screen.getByText('Market Value · 6M')).toBeTruthy();
        // Delta on 6M slice (200 -> 250 = +25.0%), NOT full history (100 -> 250 = +150.0%)
        expect(screen.getByText('+25.0%')).toBeTruthy();

        const shortHistory = [
            { date: '2025-10-01', price: 200 },
            { date: '2025-12-01', price: 220 }
        ];
        rerender(
            <CollectionBreakdownCard
                portfolio={{ ...basePortfolio, totalMarketValue: 220, history: shortHistory }}
                collectionHref='/u/misty/collection'
                portfolioHref='/u/misty/portfolio'
            />
        );
        expect(screen.getByText('Market Value · ALL')).toBeTruthy();
        expect(screen.getByText('+10.0%')).toBeTruthy();
    });

    it('reads shared profile payload from ProfileDataProvider across overview and sub-routes', () => {
        const profile = makePublicProfile({ isOwner: false });
        render(
            <ProfileDataProvider data={profile}>
                <ProfileOverviewView />
                <ProfileCollectionRoute />
            </ProfileDataProvider>
        );
        expect(screen.getByLabelText(/Collector showcase/i)).toBeTruthy();
        expect(screen.getByLabelText(/Search public collection/i)).toBeTruthy();
    });
});

describe('PortfolioSparkline', () => {
    afterEach(() => {
        cleanup();
    });

    it('renders empty placeholder when history has no points', () => {
        render(<PortfolioSparkline history={[]} />);
        expect(screen.getByText(/Not enough price history yet/i)).toBeTruthy();
    });

    it('omits dashed cost basis line when showCostBasis is false and renders it when true', () => {
        const history = [
            { date: '2026-01-01', price: 100, costBasis: 90 },
            { date: '2026-01-15', price: 140, costBasis: 90 }
        ];
        const { rerender, container } = render(
            <PortfolioSparkline history={history} showCostBasis={false} />
        );
        expect(container.querySelector('path[stroke-dasharray="4 3"]')).toBeNull();
        expect(screen.getByText('Jan 1')).toBeTruthy();
        expect(screen.getByText('Jan 15')).toBeTruthy();

        rerender(<PortfolioSparkline history={history} showCostBasis={true} />);
        expect(container.querySelector('path[stroke-dasharray="4 3"]')).toBeTruthy();
    });
});

describe('ShowcaseEditor (DnD, Tooltips, A11y & Dark-Mode Contrast)', () => {
    afterEach(() => {
        cleanup();
        vi.restoreAllMocks();
    });

    it('renders accessible draggable card button, high-contrast dark-mode remove button, and supports arrow reorder & unpin', async () => {
        const setShowcaseSlotsMock = vi.fn().mockResolvedValue(true);

        useProfileStore.setState({
            profile: null,
            showcaseCards: [
                {
                    id: 'sc_1',
                    slotIndex: 0,
                    collectionEntryId: 'ce_1',
                    updatedAt: new Date('2026-01-01T00:00:00Z')
                },
                {
                    id: 'sc_2',
                    slotIndex: 1,
                    collectionEntryId: 'ce_2',
                    updatedAt: new Date('2026-01-01T00:00:00Z')
                }
            ],
            setShowcaseSlots: setShowcaseSlotsMock
        });

        useBinderStore.setState({ binders: [] });

        useCollectionStore.setState({
            status: 'ready_from_network',
            entries: [
                {
                    id: 'ce_1',
                    userId: 'user_1',
                    cardId: 'sv3-223',
                    variant: CardVariant.Holo,
                    condition: CardCondition.nearMint,
                    gradingCompany: null,
                    grade: null,
                    certNumber: null,
                    purchasePrice: 100,
                    customMarketValue: null,
                    tradeStatus: TradeStatus.NONE,
                    askingPrice: null,
                    tradeNote: null,
                    tradeHighlightRank: null,
                    createdAt: new Date('2026-01-01T00:00:00Z'),
                    updatedAt: new Date('2026-01-01T00:00:00Z'),
                    deletedAt: null
                },
                {
                    id: 'ce_2',
                    userId: 'user_1',
                    cardId: 'base1-2',
                    variant: CardVariant.Holo,
                    condition: CardCondition.nearMint,
                    gradingCompany: null,
                    grade: null,
                    certNumber: null,
                    purchasePrice: 80,
                    customMarketValue: null,
                    tradeStatus: TradeStatus.NONE,
                    askingPrice: null,
                    tradeNote: null,
                    tradeHighlightRank: null,
                    createdAt: new Date('2026-01-01T00:00:00Z'),
                    updatedAt: new Date('2026-01-01T00:00:00Z'),
                    deletedAt: null
                }
            ]
        });

        render(
            <TooltipProvider>
                <ShowcaseEditor />
            </TooltipProvider>
        );

        // Empty slot stretches to match filled row height
        const emptySlot3 = screen.getByTestId('showcase-slot-2');
        expect(emptySlot3.className).toContain('h-full');
        expect(within(emptySlot3).getByRole('button').className).toContain('h-full');

        // Accessible draggable card trigger mentions both replace and drag/reorder
        const slot1Trigger = screen.getByRole('button', {
            name: /Slot 1:.*Press Enter to replace or Space to drag and reorder/i
        });
        expect(slot1Trigger).toBeTruthy();

        // High-contrast dark-mode remove button
        const removeBtn = screen.getByRole('button', { name: /Remove .* from slot 1/i });
        expect(removeBtn.className).toContain('dark:hover:text-red-400');

        // Arrow reorder swaps slots 0 and 1 and updates aria-live announcement
        fireEvent.click(screen.getByRole('button', { name: /Move slot 1 right/i }));
        await waitFor(() => {
            expect(setShowcaseSlotsMock).toHaveBeenCalledWith([
                { slotIndex: 0, collectionEntryId: 'ce_2' },
                { slotIndex: 1, collectionEntryId: 'ce_1' }
            ]);
        });
        expect(
            screen.getAllByRole('status').some((el) => /Swapped/i.test(el.textContent ?? ''))
        ).toBe(true);

        // Unpin clears slot 1
        setShowcaseSlotsMock.mockClear();
        fireEvent.click(removeBtn);
        await waitFor(() => {
            expect(setShowcaseSlotsMock).toHaveBeenCalledWith([
                { slotIndex: 1, collectionEntryId: 'ce_2' }
            ]);
        });
    });

    it('reflects newly saved owner socials immediately from useProfileStore on Back navigation without reload', () => {
        const serverData = makePublicProfile({
            isOwner: true,
            bio: 'Old server bio',
            socialHandles: {}
        });

        useProfileStore.setState({
            userId: 'user_1',
            status: 'ready_from_network',
            offline_mutations: [],
            profile: {
                id: 'user_1',
                name: 'Misty Waterflower',
                image: null,
                username: 'misty',
                displayUsername: 'Misty',
                usernameUpdatedAt: null,
                bio: 'Updated bio from settings',
                socialHandles: { x: 'misty_tcg' },
                isProfilePublic: true,
                wishlistVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
                tradeListVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
                portfolioVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
                showPortfolioCostBasis: false,
                avatarCardId: 'sv3-223',
                avatarCrop: { x: 40, y: 25, zoom: 2, rotate: -15 },
                showcaseBinderId: null,
                updatedAt: new Date('2026-06-02T00:00:00Z'),
                createdAt: new Date('2026-01-01T00:00:00Z')
            }
        });

        render(
            <ProfileDataProvider data={serverData}>
                <ProfileHeaderShell data={serverData} />
            </ProfileDataProvider>
        );

        expect(screen.getByText('Updated bio from settings')).toBeTruthy();
        expect(screen.getByText('@misty_tcg')).toBeTruthy();
        expect(screen.queryByRole('link', { name: /Add social links/i })).toBeNull();
    });

    it('does not clobber fresh server data with unverified IndexedDB cache or for visitors', () => {
        const ownerServerData = makePublicProfile({
            isOwner: true,
            socialHandles: { x: 'fresh_on_server' }
        });

        useProfileStore.setState({
            userId: 'user_1',
            status: 'ready_from_cache',
            offline_mutations: [],
            profile: {
                id: 'user_1',
                name: 'Misty Waterflower',
                image: null,
                username: 'misty',
                displayUsername: 'Misty',
                usernameUpdatedAt: null,
                bio: 'Stale cached bio',
                socialHandles: {},
                isProfilePublic: true,
                wishlistVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
                tradeListVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
                portfolioVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
                showPortfolioCostBasis: false,
                avatarCardId: null,
                avatarCrop: null,
                showcaseBinderId: null,
                updatedAt: new Date('2026-01-02T00:00:00Z'),
                createdAt: new Date('2026-01-01T00:00:00Z')
            }
        });

        const { unmount } = render(
            <ProfileDataProvider data={ownerServerData}>
                <ProfileHeaderShell data={ownerServerData} />
            </ProfileDataProvider>
        );
        expect(screen.getByText('@fresh_on_server')).toBeTruthy();
        unmount();

        // Visitors never overlay their own profileStore onto another user's profile
        useProfileStore.setState({ status: 'ready_from_network' });
        const visitorData = makePublicProfile({
            isOwner: false,
            socialHandles: { x: 'other_collector' }
        });
        render(
            <ProfileDataProvider data={visitorData}>
                <ProfileHeaderShell data={visitorData} />
            </ProfileDataProvider>
        );
        expect(screen.getByText('@other_collector')).toBeTruthy();
    });

    it('uses consistent sizes="192px" across Showcase overview cards and the spotlight picker modal for cache reuse', () => {
        const profileData = makePublicProfile({ isOwner: true });
        const { container, unmount } = render(
            <ProfileDataProvider data={profileData}>
                <ProfileOverviewView />
            </ProfileDataProvider>
        );

        const overviewImg = container.querySelector('img[alt="Charizard ex"]');
        expect(overviewImg?.getAttribute('sizes')).toBe('192px');
        unmount();

        useProfileStore.setState({
            userId: 'user_1',
            profile: {
                id: 'user_1',
                name: 'Misty',
                image: null,
                username: 'misty',
                displayUsername: 'Misty',
                usernameUpdatedAt: null,
                bio: null,
                socialHandles: {},
                isProfilePublic: true,
                wishlistVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
                tradeListVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
                portfolioVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
                showPortfolioCostBasis: false,
                avatarCardId: null,
                avatarCrop: null,
                showcaseBinderId: null,
                updatedAt: new Date('2026-06-01T00:00:00Z'),
                createdAt: new Date('2026-01-01T00:00:00Z')
            },
            showcaseCards: []
        });
        useCollectionStore.setState({
            status: 'ready_from_network',
            entries: [
                {
                    id: 'ce_1',
                    userId: 'user_1',
                    cardId: 'sv3-223',
                    variant: CardVariant.Holo,
                    condition: CardCondition.graded,
                    gradingCompany: GradingCompany.PSA,
                    grade: '10',
                    certNumber: null,
                    purchasePrice: 100,
                    customMarketValue: null,
                    tradeStatus: TradeStatus.NONE,
                    askingPrice: null,
                    tradeNote: null,
                    tradeHighlightRank: null,
                    createdAt: new Date('2026-01-01T00:00:00Z'),
                    updatedAt: new Date('2026-01-01T00:00:00Z'),
                    deletedAt: null
                }
            ]
        });

        useCardStore.setState({
            names: ['Charizard ex'],
            sets: [
                {
                    id: 'sv3',
                    name: 'Obsidian Flames',
                    total: 230,
                    printedTotal: 197,
                    logoImageKey: null,
                    symbolImageKey: null,
                    series: 'Scarlet & Violet',
                    ptcgoCode: 'OBF',
                    releaseDate: '2023-08-11'
                }
            ],
            cardMap: new Map([
                [
                    'sv3-223',
                    {
                        id: 'sv3-223',
                        _index: 0,
                        n: 0,
                        hp: 330,
                        num: '223',
                        img: 'cards/sv3-223',
                        pS: 6,
                        cRC: 2,
                        st: 0,
                        a: null,
                        r: null,
                        s: 0,
                        t: [],
                        sb: [],
                        w: [],
                        rs: [],
                        ab: [],
                        hasNormal: false,
                        hasHolo: true,
                        hasReverse: false,
                        hasFirstEdition: false,
                        d: null,
                        ru: [],
                        ak: [],
                        eF: null,
                        eT: [],
                        leg: {},
                        pdx: [6],
                        aT: null,
                        tcgPlayerId: null
                    }
                ]
            ])
        });

        try {
            render(
                <TooltipProvider>
                    <ShowcaseEditor initialPickerSlotIndex={0} />
                </TooltipProvider>
            );

            const pickerImg = document.body.querySelector('img[alt="Charizard ex"]');
            expect(pickerImg?.getAttribute('sizes')).toBe('192px');
        } finally {
            useCardStore.setState({ names: [], sets: [], cardMap: new Map() });
        }
    });
});

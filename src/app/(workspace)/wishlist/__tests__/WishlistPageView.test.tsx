import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import {
    CardCondition,
    CardVariant,
    GradingCompany,
    WishlistIntent
} from '@/prisma/generated/enums';
import { WishlistPageView } from '../_components/WishlistPageView';

const mockInitializeWishlist = vi.fn();
const mockAddCollectionEntry = vi.fn();
const mockUpdateWishlistItem = vi.fn();
const mockRemoveWishlistItem = vi.fn();
const mockRouterPush = vi.fn();

let mockSession: { user: { id: string } } | null = { user: { id: 'user_1' } };
let mockWishlistItems: Array<Record<string, unknown>> = [];
let mockWishlistStatus = 'ready_from_network';

vi.mock('@/src/providers/SessionProvider', () => ({
    useAuthSession: () => ({ data: mockSession, isPending: false })
}));

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: mockRouterPush })
}));

vi.mock('@/src/lib/store/wishlistStore', () => ({
    useWishlistStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            items: mockWishlistItems,
            status: mockWishlistStatus,
            initialize: mockInitializeWishlist,
            addItem: vi.fn(),
            updateItem: mockUpdateWishlistItem,
            removeItem: mockRemoveWishlistItem
        })
}));

vi.mock('@/src/lib/store/collectionStore', () => ({
    useCollectionStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            entries: [],
            addEntry: mockAddCollectionEntry
        })
}));

vi.mock('@/src/lib/store/cardStore', () => ({
    useCardStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            cardMap: new Map([
                [
                    'sv8pt5-161',
                    {
                        id: 'sv8pt5-161',
                        n: 0,
                        s: 0,
                        num: '161',
                        img: 'cards/sv8pt5-161',
                        hasNormal: false,
                        hasHolo: true,
                        hasReverse: false,
                        hasFirstEdition: false
                    }
                ],
                [
                    'sv3-223',
                    {
                        id: 'sv3-223',
                        n: 1,
                        s: 1,
                        num: '223',
                        img: 'cards/sv3-223',
                        hasNormal: true,
                        hasHolo: true,
                        hasReverse: true,
                        hasFirstEdition: false
                    }
                ]
            ]),
            names: ['Umbreon ex', 'Charizard ex'],
            sets: [
                {
                    id: 'sv8pt5',
                    name: 'Prismatic Evolutions',
                    printedTotal: 131,
                    releaseDate: '2025-01-17'
                },
                {
                    id: 'sv3',
                    name: 'Obsidian Flames',
                    printedTotal: 197,
                    releaseDate: '2023-08-11'
                }
            ]
        })
}));

vi.mock('@/src/lib/store/marketStore', () => ({
    useMarketStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            prices: {
                'sv8pt5-161': { tcgHolo: 140 },
                'sv3-223': { tcgNormal: 50, tcgHolo: 55, tcgReverse: 60 }
            }
        })
}));

vi.mock('@/src/lib/store/currencyStore', () => ({
    CURRENCIES: {
        USD: { code: 'USD', symbol: '$', locale: 'en-US', name: 'US Dollar' }
    },
    useCurrencyStore: Object.assign(
        (selector: (s: Record<string, unknown>) => unknown) =>
            selector({ currency: 'USD', rates: { USD: 1 } }),
        { getState: () => ({ currency: 'USD', rates: { USD: 1 } }) }
    ),
    useFormatPrice: () => (usd: number) => `$${usd.toFixed(2)}`,
    useConvertToUsd: () => (val: number) => val
}));

vi.mock('@/src/utils/trpc', () => ({
    trpc: {
        useUtils: () => ({
            collection: { getPortfolioHistory: { invalidate: vi.fn() } }
        })
    }
}));

vi.mock('@/src/components/cards/ResilientImage', () => ({
    ResilientImage: ({ alt }: { alt: string }) => <span role='img' aria-label={alt} />
}));

vi.mock('sonner', () => ({
    toast: {
        success: vi.fn(),
        error: vi.fn(),
        info: vi.fn()
    }
}));

function makeSampleWishlist() {
    return [
        {
            id: 'w_umb_raw',
            userId: 'user_1',
            cardId: 'sv8pt5-161',
            desiredVariant: CardVariant.Holo,
            desiredCondition: CardCondition.nearMint,
            desiredGradingCompany: null,
            desiredGrade: null,
            intent: WishlistIntent.WANT_TO_BUY,
            targetPrice: 150, // market is 140 -> AT TARGET (-$10)
            note: 'Clean centering',
            notifyEmail: false,
            lastNotifiedAt: null,
            createdAt: new Date('2026-04-02T00:00:00Z'),
            updatedAt: new Date('2026-04-02T00:00:00Z'),
            deletedAt: null
        },
        {
            id: 'w_umb_psa10',
            userId: 'user_1',
            cardId: 'sv8pt5-161',
            desiredVariant: CardVariant.Holo,
            desiredCondition: CardCondition.graded,
            desiredGradingCompany: GradingCompany.PSA,
            desiredGrade: '10',
            intent: WishlistIntent.WANT_TO_TRADE,
            targetPrice: 400, // graded -> excluded from raw total and raw deal check
            note: 'Looking to trade slabs',
            notifyEmail: false,
            lastNotifiedAt: null,
            createdAt: new Date('2026-04-03T00:00:00Z'),
            updatedAt: new Date('2026-04-03T00:00:00Z'),
            deletedAt: null
        },
        {
            id: 'w_zard_rev',
            userId: 'user_1',
            cardId: 'sv3-223',
            desiredVariant: CardVariant.Reverse,
            desiredCondition: CardCondition.nearMint,
            desiredGradingCompany: null,
            desiredGrade: null,
            intent: WishlistIntent.NONE,
            targetPrice: 45, // market is 60 -> NOT at target
            note: null,
            notifyEmail: false,
            lastNotifiedAt: null,
            createdAt: new Date('2026-04-01T00:00:00Z'),
            updatedAt: new Date('2026-04-01T00:00:00Z'),
            deletedAt: null
        }
    ];
}

describe('WishlistPageView', () => {
    afterEach(() => {
        cleanup();
    });

    beforeEach(() => {
        vi.clearAllMocks();
        mockSession = { user: { id: 'user_1' } };
        mockWishlistStatus = 'ready_from_network';
        mockWishlistItems = makeSampleWishlist();
        mockAddCollectionEntry.mockResolvedValue({ id: 'ce_1' });
        mockUpdateWishlistItem.mockResolvedValue(undefined);
        mockRemoveWishlistItem.mockResolvedValue(undefined);
    });

    it('renders summary metrics with honest raw total, +N graded suffix, and at-target count', () => {
        render(<WishlistPageView />);

        const summarySection = screen.getByLabelText(/Wishlist summary/i);
        // 3 entries across 2 unique cards
        expect(within(summarySection).getByText(/3 entries/i)).toBeTruthy();
        expect(within(summarySection).getByText(/2 cards/i)).toBeTruthy();

        // Raw total: 140 (Umbreon Holo) + 60 (Charizard Reverse) = $200.00; graded PSA 10 excluded
        expect(within(summarySection).getByText('$200.00')).toBeTruthy();
        expect(within(summarySection).getByText(/\+ 1 graded/i)).toBeTruthy();

        // 1 item at/below target
        expect(
            within(summarySection).getByRole('button', { name: /At \/ below target/i }).textContent
        ).toContain('1');
    });

    it('filters by clickable At/Below Target toggle, intent pills, and search text', () => {
        render(<WishlistPageView />);

        // Toggle deals only via summary metric button
        const dealsBtn = screen.getByRole('button', { name: /At \/ below target/i });
        fireEvent.click(dealsBtn);

        expect(screen.getByText('Clean centering')).toBeTruthy();
        expect(screen.queryByText('Charizard ex')).toBeNull();
        expect(screen.queryByText('Looking to trade slabs')).toBeNull();

        // Un-toggle deals
        fireEvent.click(dealsBtn);
        expect(screen.getByText('Charizard ex')).toBeTruthy();

        // Filter by WTT intent
        fireEvent.click(screen.getByRole('button', { name: /^WTT$/i }));
        expect(screen.getByText('Looking to trade slabs')).toBeTruthy();
        expect(screen.queryByText('Clean centering')).toBeNull();

        // Reset to All and search by note
        fireEvent.click(screen.getByRole('button', { name: /^All$/i }));
        const searchInput = screen.getByPlaceholderText(/Search/i);
        fireEvent.change(searchInput, { target: { value: 'centering' } });
        expect(screen.getByText('Clean centering')).toBeTruthy();
        expect(screen.queryByText('Charizard ex')).toBeNull();
    });

    it('launches pre-filled "Got it!" conversion modal and moves entry to collection', async () => {
        render(<WishlistPageView />);

        const gotItButtons = screen.getAllByRole('button', { name: /Got it!/i });
        // Default sort is recently added desc: w_umb_psa10 (Apr 3), w_umb_raw (Apr 2), w_zard_rev (Apr 1)
        // Click "Got it!" on the second row (w_umb_raw: Umbreon ex Holo Raw NM, market $140)
        fireEvent.click(gotItButtons[1]);

        expect(await screen.findByText(/Got it — Umbreon ex/i)).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: /Add to collection/i }));

        await waitFor(() => {
            expect(mockAddCollectionEntry).toHaveBeenCalledWith(
                expect.objectContaining({
                    cardId: 'sv8pt5-161',
                    variant: CardVariant.Holo,
                    condition: CardCondition.nearMint,
                    purchasePrice: 140
                })
            );
            expect(mockRemoveWishlistItem).toHaveBeenCalledWith('w_umb_raw');
        });
    });

    it('supports editing and removing wishlist entries directly from rows', async () => {
        render(<WishlistPageView />);

        const editButtons = screen.getAllByRole('button', { name: /Edit wishlist entry/i });
        fireEvent.click(editButtons[1]); // w_umb_raw

        expect(await screen.findByText(/Edit wishlist entry — Umbreon ex/i)).toBeTruthy();

        const targetInput = screen.getByLabelText(/Target price/i);
        fireEvent.change(targetInput, { target: { value: '135' } });
        fireEvent.click(screen.getByRole('button', { name: /Save changes/i }));

        await waitFor(() => {
            expect(mockUpdateWishlistItem).toHaveBeenCalledWith(
                'w_umb_raw',
                expect.objectContaining({ targetPrice: 135 })
            );
        });

        const removeButtons = screen.getAllByRole('button', { name: /Remove wishlist entry/i });
        fireEvent.click(removeButtons[0]);

        await waitFor(() => {
            expect(mockRemoveWishlistItem).toHaveBeenCalledWith('w_umb_psa10');
        });
    });

    it('renders empty state with a Browse cards CTA when wishlist is empty', () => {
        mockWishlistItems = [];
        render(<WishlistPageView />);

        expect(screen.getByText(/Your wishlist is empty/i)).toBeTruthy();
        const browseLink = screen.getByRole('link', { name: /Browse cards/i });
        expect(browseLink.getAttribute('href')).toBe('/cards');
    });
});

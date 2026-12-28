import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { TooltipProvider } from '@/src/components/ui/tooltip';
import {
    BinderVisibility,
    CardCondition,
    CardVariant,
    GradingCompany,
    TradeStatus,
    WishlistIntent
} from '@/prisma/generated/enums';
import { BinderSpreadEditor } from '../BinderSpreadEditor';

const mockAddEntry = vi.fn();
const mockBulkAddEntries = vi.fn();
const mockMoveEntry = vi.fn();
const mockUpdateEntry = vi.fn();
const mockRemoveEntry = vi.fn();
const mockResizeBinder = vi.fn();
const mockUpdateBinder = vi.fn();
const mockDeleteBinder = vi.fn();
const mockSetLastOpenedBinderId = vi.fn();

let mockBinders: Array<Record<string, unknown>> = [];
let mockBinderEntries: Array<Record<string, unknown>> = [];
let mockCollectionEntries: Array<Record<string, unknown>> = [];
let mockWishlistItems: Array<Record<string, unknown>> = [];

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: vi.fn() })
}));

vi.mock('@/src/lib/store/binderStore', () => ({
    useBinderStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            binders: mockBinders,
            entries: mockBinderEntries,
            status: 'ready_from_network',
            lastOpenedBinderId: 'b_1',
            setLastOpenedBinderId: mockSetLastOpenedBinderId,
            addEntry: mockAddEntry,
            bulkAddEntries: mockBulkAddEntries,
            moveEntry: mockMoveEntry,
            updateEntry: mockUpdateEntry,
            removeEntry: mockRemoveEntry,
            resizeBinder: mockResizeBinder,
            updateBinder: mockUpdateBinder,
            deleteBinder: mockDeleteBinder
        })
}));

vi.mock('@/src/lib/store/collectionStore', () => ({
    useCollectionStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            entries: mockCollectionEntries,
            addEntry: vi.fn()
        })
}));

vi.mock('@/src/lib/store/wishlistStore', () => ({
    useWishlistStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            items: mockWishlistItems,
            removeItem: vi.fn()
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
                        hasNormal: false,
                        hasHolo: true,
                        hasReverse: false,
                        hasFirstEdition: false
                    }
                ],
                [
                    'base1-4',
                    {
                        id: 'base1-4',
                        n: 2,
                        s: 2,
                        num: '4',
                        img: 'cards/base1-4',
                        hasNormal: false,
                        hasHolo: true,
                        hasReverse: false,
                        hasFirstEdition: true
                    }
                ]
            ]),
            names: ['Umbreon ex', 'Charizard ex', 'Charizard'],
            sets: [
                {
                    id: 'sv8pt5',
                    name: 'Prismatic Evolutions',
                    printedTotal: 131,
                    releaseDate: '2025-01-17'
                },
                { id: 'sv3', name: 'Obsidian Flames', printedTotal: 197, releaseDate: '2023-08-11' },
                { id: 'base1', name: 'Base Set', printedTotal: 102, releaseDate: '1999-01-09' }
            ]
        })
}));

vi.mock('@/src/lib/store/marketStore', () => ({
    useMarketStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            prices: {
                'sv8pt5-161': { tcgHolo: 140 },
                'sv3-223': { tcgHolo: 60 },
                'base1-4': { tcgHolo: 350 }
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
    ResilientImage: ({ alt, className }: { alt: string; className?: string }) => (
        <span role='img' aria-label={alt} className={className} />
    )
}));

vi.mock('sonner', () => ({
    toast: {
        success: vi.fn(),
        error: vi.fn(),
        info: vi.fn()
    }
}));

function makeBaseBinder() {
    return {
        id: 'b_1',
        userId: 'user_1',
        name: 'Trade Spread',
        slug: 'trade-spread',
        description: null,
        visibility: BinderVisibility.PUBLIC,
        cols: 4,
        rows: 3,
        hidePrices: false,
        color: 'water',
        coverCardId: null,
        coverCrop: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null
    };
}

describe('BinderSpreadEditor (BDD)', () => {
    afterEach(() => {
        cleanup();
    });

    beforeEach(() => {
        if (typeof globalThis.ResizeObserver === 'undefined') {
            globalThis.ResizeObserver = class {
                observe() {}
                unobserve() {}
                disconnect() {}
            };
        }
        Element.prototype.scrollIntoView = vi.fn();
        Element.prototype.hasPointerCapture = vi.fn(() => false);
        Element.prototype.releasePointerCapture = vi.fn();

        // Force desktop matchMedia so 2-page spread & side panel render deterministically
        Object.defineProperty(window, 'matchMedia', {
            writable: true,
            value: vi.fn().mockImplementation((query: string) => ({
                matches: query.includes('min-width: 1024px'),
                media: query,
                onchange: null,
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
                addListener: vi.fn(),
                removeListener: vi.fn(),
                dispatchEvent: vi.fn()
            }))
        });

        vi.clearAllMocks();
        mockAddEntry.mockResolvedValue({ id: 'be_new' });
        mockBulkAddEntries.mockResolvedValue(undefined);
        mockMoveEntry.mockResolvedValue(undefined);
        mockUpdateEntry.mockResolvedValue(undefined);
        mockRemoveEntry.mockResolvedValue(undefined);

        mockBinders = [makeBaseBinder()];
        mockCollectionEntries = [
            {
                id: 'col_umb_psa10',
                cardId: 'sv8pt5-161',
                variant: CardVariant.Holo,
                condition: CardCondition.graded,
                gradingCompany: GradingCompany.PSA,
                grade: '10',
                customMarketValue: 500,
                purchasePrice: 400,
                tradeStatus: TradeStatus.FOR_SALE,
                askingPrice: 550,
                tradeNote: null,
                createdAt: new Date('2026-12-27T12:00:00Z')
            },
            {
                id: 'col_zard_ex',
                cardId: 'sv3-223',
                variant: CardVariant.Holo,
                condition: CardCondition.nearMint,
                gradingCompany: null,
                grade: null,
                customMarketValue: null,
                purchasePrice: 40,
                tradeStatus: TradeStatus.NONE,
                askingPrice: null,
                tradeNote: null,
                createdAt: new Date('2026-12-26T12:00:00Z')
            },
            {
                id: 'col_base_zard',
                cardId: 'base1-4',
                variant: CardVariant.Holo,
                condition: CardCondition.nearMint,
                gradingCompany: null,
                grade: null,
                customMarketValue: null,
                purchasePrice: 280,
                tradeStatus: TradeStatus.NONE,
                askingPrice: null,
                tradeNote: null,
                createdAt: new Date('2026-12-20T12:00:00Z')
            }
        ];
        mockWishlistItems = [
            {
                id: 'wish_1',
                userId: 'user_1',
                cardId: 'sv3-223',
                desiredVariant: CardVariant.Holo,
                desiredCondition: CardCondition.nearMint,
                desiredGradingCompany: null,
                desiredGrade: null,
                intent: WishlistIntent.WANT_TO_BUY,
                note: 'Clean centering',
                targetPrice: 50,
                notifyEmail: false
            }
        ];
        mockBinderEntries = [
            {
                id: 'be_0',
                binderId: 'b_1',
                slotIndex: 0,
                collectionEntryId: 'col_umb_psa10',
                cardId: null,
                desiredVariant: null,
                desiredCondition: null,
                desiredGradingCompany: null,
                desiredGrade: null,
                note: null
            },
            {
                id: 'be_2',
                binderId: 'b_1',
                slotIndex: 2,
                collectionEntryId: null,
                cardId: 'base1-4',
                desiredVariant: CardVariant.Holo,
                desiredCondition: null,
                desiredGradingCompany: null,
                desiredGrade: null,
                note: 'Dream card'
            }
        ];
    });

    it('renders an unobstructed 4x3 fixed grid without corner pills, highlights targeted empty pockets, and supports adding/removing pages', () => {
        render(
            <TooltipProvider>
                <BinderSpreadEditor binderId='b_1' />
            </TooltipProvider>
        );

        const page1Grid = screen.getByTestId('binder-page-grid-0');
        expect(page1Grid.style.gridTemplateColumns).toBe('repeat(4, minmax(0, 1fr))');
        expect(within(page1Grid).getAllByTestId(/^binder-pocket-/).length).toBe(12);

        // BinderCard stays pure artwork: no PSA 10, For Sale, price, or Chase badge pills over card faces
        expect(within(page1Grid).queryByText('PSA 10')).toBeNull();
        expect(within(page1Grid).queryByText('For Sale')).toBeNull();
        expect(within(page1Grid).queryByText('Chase')).toBeNull();
        expect(within(page1Grid).queryByText('$500.00')).toBeNull();

        // Chase pocket is still clearly marked via aria-label and standardized dimmed/dashed treatment
        const chasePocket = screen.getByRole('button', { name: /Charizard \(Chase\), pocket 3/i });
        expect(chasePocket).toBeTruthy();
        const chaseImg = within(chasePocket).getByRole('img', { name: 'Charizard' });
        expect(chaseImg.className).toContain('opacity-65');
        expect(chaseImg.className).toContain('grayscale-[55%]');

        // Back to binders button uses outlined border styling
        const backLink = screen.getByRole('link', { name: /Back to binders/i });
        expect(backLink.className).toContain('border');

        // Tall thin side Prev/Next rails are present and flip pages on click
        const prevRail = screen.getByTestId('page-turn-prev');
        const nextRail = screen.getByTestId('page-turn-next');
        expect(prevRail.hasAttribute('disabled')).toBe(true);
        expect(nextRail.hasAttribute('disabled')).toBe(true);

        // Clicking an empty pocket targets & highlights it
        const emptyPocket = screen.getByTestId('binder-pocket-1');
        expect(emptyPocket.getAttribute('data-targeted')).toBeNull();
        fireEvent.click(emptyPocket);
        expect(emptyPocket.getAttribute('data-targeted')).toBe('true');

        // Remove page starts disabled, then enables after Add page and removes trailing extra pages
        const removePageBtn = screen.getByRole('button', { name: /Remove page/i });
        expect(removePageBtn.hasAttribute('disabled')).toBe(true);

        fireEvent.click(screen.getByRole('button', { name: /Add page/i }));
        expect(screen.getByText('of 4')).toBeTruthy();
        expect(removePageBtn.hasAttribute('disabled')).toBe(false);
        expect(prevRail.hasAttribute('disabled')).toBe(false);
        fireEvent.click(prevRail);
        expect(screen.getByText('Pages 1–2')).toBeTruthy();
        expect(nextRail.hasAttribute('disabled')).toBe(false);
        fireEvent.click(nextRail);
        expect(screen.getByText('Pages 3–4')).toBeTruthy();

        fireEvent.click(removePageBtn);
        expect(screen.getByText('of 2')).toBeTruthy();
        expect(removePageBtn.hasAttribute('disabled')).toBe(true);
    });

    it('supports 1-click add from Collection (with no multi-select checkboxes), placing chase slots from Wishlist, and searching Catalog', async () => {
        render(
            <TooltipProvider>
                <BinderSpreadEditor binderId='b_1' />
            </TooltipProvider>
        );

        fireEvent.click(screen.getByRole('button', { name: /Add cards/i }));

        // Already-placed copy is badged In binder
        expect(screen.getByText(/In binder/i)).toBeTruthy();

        // Multi-select checkboxes are removed on desktop too
        expect(screen.queryAllByRole('checkbox')).toHaveLength(0);

        // 1-click add Charizard ex copy from Collection
        fireEvent.click(screen.getByRole('button', { name: /Add Charizard ex copy to binder/i }));

        await waitFor(() => {
            expect(mockAddEntry).toHaveBeenCalledWith(
                expect.objectContaining({
                    binderId: 'b_1',
                    collectionEntryId: 'col_zard_ex'
                })
            );
        });

        // Switch to Wishlist tab and place wishlist item as chase slot carrying desired specs
        const wishlistTab = screen.getByRole('tab', { name: /Wishlist/i });
        fireEvent.mouseDown(wishlistTab, { button: 0, ctrlKey: false });
        fireEvent.click(wishlistTab);

        fireEvent.click(
            await screen.findByRole('button', { name: /Add Charizard ex from wishlist as chase/i })
        );

        await waitFor(() => {
            expect(mockAddEntry).toHaveBeenCalledWith(
                expect.objectContaining({
                    binderId: 'b_1',
                    cardId: 'sv3-223',
                    desiredVariant: CardVariant.Holo,
                    desiredCondition: CardCondition.nearMint,
                    note: 'Clean centering'
                })
            );
        });

        // Switch to Catalog tab and add a chase slot
        const catalogTab = screen.getByRole('tab', { name: /^Catalog$/i });
        fireEvent.mouseDown(catalogTab, { button: 0, ctrlKey: false });
        fireEvent.click(catalogTab);
        fireEvent.change(await screen.findByPlaceholderText(/Search catalog/i), {
            target: { value: 'Umbreon' }
        });

        fireEvent.click(await screen.findByRole('button', { name: /Add Umbreon ex as chase/i }));

        await waitFor(() => {
            expect(mockAddEntry).toHaveBeenCalledWith(
                expect.objectContaining({
                    binderId: 'b_1',
                    cardId: 'sv8pt5-161'
                })
            );
        });
    });

    it('opens BinderSlotModal showing acquisition date, note edit, remove, and chase fulfillment (including disabled preview when unowned)', async () => {
        render(
            <TooltipProvider>
                <BinderSpreadEditor binderId='b_1' />
            </TooltipProvider>
        );

        // Click owned slot 0 (Umbreon ex) — shows acquisition date below prices
        fireEvent.click(screen.getByTestId('binder-pocket-0'));
        expect(await screen.findByText(/Page 1 · Row 1, Col 1/i)).toBeTruthy();
        expect(screen.getByText(/Dec 27, 2026/i)).toBeTruthy();

        // Save slot note
        fireEvent.change(screen.getByLabelText(/Slot note/i), {
            target: { value: 'NFS unless grail' }
        });
        fireEvent.click(screen.getByRole('button', { name: /Save note/i }));
        await waitFor(() => {
            expect(mockUpdateEntry).toHaveBeenCalledWith('be_0', { note: 'NFS unless grail' });
        });

        // Remove from binder
        fireEvent.click(screen.getByRole('button', { name: /Remove from binder/i }));
        await waitFor(() => {
            expect(mockRemoveEntry).toHaveBeenCalledWith('be_0');
        });

        // Click chase slot 2 (Base Set Charizard) — displays copy with acquired date & fulfills
        fireEvent.click(screen.getByTestId('binder-pocket-2'));
        expect(await screen.findByText(/Fulfill chase slot/i)).toBeTruthy();
        expect(screen.getByText(/Acquired Dec 20, 2026/i)).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: /Use this copy/i }));
        await waitFor(() => {
            expect(mockUpdateEntry).toHaveBeenCalledWith('be_2', {
                fulfillWithCollectionEntryId: 'col_base_zard'
            });
        });

        // When no matching owned copies exist, disabled preview rows communicate fulfillment affordance
        cleanup();
        mockCollectionEntries = [];
        render(
            <TooltipProvider>
                <BinderSpreadEditor binderId='b_1' />
            </TooltipProvider>
        );
        fireEvent.click(screen.getByTestId('binder-pocket-2'));
        expect(await screen.findByText(/Raw \(Near Mint\)/i)).toBeTruthy();
        const disabledUseButtons = screen.getAllByRole('button', { name: /^Use copy$/i });
        expect(disabledUseButtons).toHaveLength(2);
        disabledUseButtons.forEach((btn) => {
            expect(btn.hasAttribute('disabled')).toBe(true);
        });
    });

    it('toggles cleanly into compact List view showing filled slots and coordinates', () => {
        render(
            <TooltipProvider>
                <BinderSpreadEditor binderId='b_1' />
            </TooltipProvider>
        );

        fireEvent.click(screen.getByRole('button', { name: /^List$/i }));

        expect(screen.getByText('Umbreon ex')).toBeTruthy();
        expect(screen.getByText('Charizard')).toBeTruthy();
        expect(screen.getByText(/Page 1 · #1/i)).toBeTruthy();
        expect(screen.getByText(/Page 1 · #3/i)).toBeTruthy();
    });

    it('hides multi-select bulk checkboxes in the mobile bottom drawer picker', async () => {
        Object.defineProperty(window, 'matchMedia', {
            writable: true,
            value: vi.fn().mockImplementation((query: string) => ({
                matches: false,
                media: query,
                onchange: null,
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
                addListener: vi.fn(),
                removeListener: vi.fn(),
                dispatchEvent: vi.fn()
            }))
        });

        render(
            <TooltipProvider>
                <BinderSpreadEditor binderId='b_1' />
            </TooltipProvider>
        );

        fireEvent.click(screen.getByRole('button', { name: /Add cards/i }));
        expect(await screen.findByText('Charizard ex')).toBeTruthy();
        expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    });
});

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { TooltipProvider } from '@/src/components/ui/tooltip';
import {
    BinderVisibility,
    CardCondition,
    CardVariant,
    GradingCompany,
    TradeStatus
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

let mockBinders: Array<Record<string, unknown>> = [];
let mockBinderEntries: Array<Record<string, unknown>> = [];
let mockCollectionEntries: Array<Record<string, unknown>> = [];

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: vi.fn() })
}));

vi.mock('@/src/lib/store/binderStore', () => ({
    useBinderStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            binders: mockBinders,
            entries: mockBinderEntries,
            status: 'ready_from_network',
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
            items: [],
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
                createdAt: new Date()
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
                createdAt: new Date()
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
                createdAt: new Date()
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

    it('renders a non-collapsing 4x3 fixed grid with image-only BinderCard pills and Chase badge', () => {
        render(
            <TooltipProvider>
                <BinderSpreadEditor binderId='b_1' />
            </TooltipProvider>
        );

        const page1Grid = screen.getByTestId('binder-page-grid-0');
        expect(page1Grid.style.gridTemplateColumns).toBe('repeat(4, minmax(0, 1fr))');
        expect(within(page1Grid).getAllByTestId(/^binder-pocket-/).length).toBe(12);

        // Owned PSA 10 For Sale pocket shows grade + FT/FS badges without price footer text
        expect(within(page1Grid).getByText('PSA 10')).toBeTruthy();
        expect(within(page1Grid).getByText('For Sale')).toBeTruthy();
        expect(within(page1Grid).queryByText('$500.00')).toBeNull();

        // Chase pocket shows Chase pill & grayed-out art
        expect(within(page1Grid).getByText('Chase')).toBeTruthy();
    });

    it('supports adding owned copies (bulk add) and searching Catalog for Chase slots via Add Cards picker', async () => {
        render(
            <TooltipProvider>
                <BinderSpreadEditor binderId='b_1' />
            </TooltipProvider>
        );

        fireEvent.click(screen.getByRole('button', { name: /Add cards/i }));

        // Already-placed copy is badged In binder
        expect(screen.getByText(/In binder/i)).toBeTruthy();

        // Select Charizard ex for bulk add
        fireEvent.click(screen.getByRole('checkbox', { name: /Select Charizard ex/i }));
        fireEvent.click(screen.getByRole('button', { name: /Add 1 to binder/i }));

        await waitFor(() => {
            expect(mockBulkAddEntries).toHaveBeenCalledWith('b_1', [
                { collectionEntryId: 'col_zard_ex' }
            ]);
        });

        // Switch to Catalog (Chase) tab and add a chase slot (Radix Tabs listens to mouseDown)
        const catalogTab = screen.getByRole('tab', { name: /Catalog \(Chase\)/i });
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

    it('opens BinderSlotModal on pocket click for note edit, cross-page move, remove, and chase fulfillment', async () => {
        render(
            <TooltipProvider>
                <BinderSpreadEditor binderId='b_1' />
            </TooltipProvider>
        );

        // Click owned slot 0 (Umbreon ex)
        fireEvent.click(screen.getByTestId('binder-pocket-0'));
        expect(await screen.findByText(/Page 1 · Row 1, Col 1/i)).toBeTruthy();

        // Save slot note
        fireEvent.change(screen.getByLabelText(/Slot note/i), {
            target: { value: 'NFS unless grail' }
        });
        fireEvent.click(screen.getByRole('button', { name: /Save note/i }));
        await waitFor(() => {
            expect(mockUpdateEntry).toHaveBeenCalledWith('be_0', { note: 'NFS unless grail' });
        });

        // Cross-page move to Page 2, Row 1, Col 1 -> slotIndex 12 (closes modal)
        fireEvent.change(screen.getByLabelText(/Target page/i), { target: { value: '2' } });
        fireEvent.click(screen.getByRole('button', { name: /Move card/i }));
        await waitFor(() => {
            expect(mockMoveEntry).toHaveBeenCalledWith('be_0', 12, true);
        });

        // Re-open pocket 0 and remove from binder
        fireEvent.click(screen.getByTestId('binder-pocket-0'));
        fireEvent.click(await screen.findByRole('button', { name: /Remove from binder/i }));
        await waitFor(() => {
            expect(mockRemoveEntry).toHaveBeenCalledWith('be_0');
        });

        // Close modal and click chase slot 2 (Base Set Charizard)
        fireEvent.click(screen.getByTestId('binder-pocket-2'));
        expect(await screen.findByText(/Fulfill chase slot/i)).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: /Use this copy/i }));
        await waitFor(() => {
            expect(mockUpdateEntry).toHaveBeenCalledWith('be_2', {
                fulfillWithCollectionEntryId: 'col_base_zard'
            });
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
});

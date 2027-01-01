import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { VirtuosoGridMockContext } from 'react-virtuoso';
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
import { useProfileStore } from '@/src/lib/store/profileStore';

vi.mock('idb-keyval', () => ({
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue(undefined),
    del: vi.fn().mockResolvedValue(undefined)
}));

const mockAddEntry = vi.fn();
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
let mockExtraCatalogCards: Array<{
    id: string;
    n: number;
    s: number;
    num: string;
    img: string;
    hasNormal: boolean;
    hasHolo: boolean;
    hasReverse: boolean;
    hasFirstEdition: boolean;
}> = [];
let mockExtraNames: string[] = [];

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
            addEntry: vi.fn(),
            updateEntry: vi.fn(),
            removeEntry: vi.fn()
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
    useCardStore: (selector: (s: Record<string, unknown>) => unknown) => {
        const cardMap = new Map([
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
        ]);
        for (const extra of mockExtraCatalogCards) {
            cardMap.set(extra.id, extra);
        }
        return selector({
            cardMap,
            names: ['Umbreon ex', 'Charizard ex', 'Charizard', ...mockExtraNames],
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
        });
    }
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
        createdAt: new Date('2026-12-27T12:00:00Z'),
        updatedAt: new Date('2026-12-27T12:00:00Z'),
        deletedAt: null
    };
}

const mockVirtuosoGridValue = {
    viewportHeight: 1000,
    viewportWidth: 300,
    itemHeight: 160,
    itemWidth: 130
};

function renderWithProviders(
    ui: React.ReactElement,
    virtuosoOverrides?: Partial<typeof mockVirtuosoGridValue>
) {
    const mockValue = { ...mockVirtuosoGridValue, ...virtuosoOverrides };
    return render(
        <VirtuosoGridMockContext.Provider value={mockValue}>
            <TooltipProvider>{ui}</TooltipProvider>
        </VirtuosoGridMockContext.Provider>
    );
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
        mockExtraCatalogCards = [];
        mockExtraNames = [];
        mockAddEntry.mockResolvedValue({ id: 'be_new' });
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

        // Back to binders button uses outlined border styling and header shows creation date
        const backLink = screen.getByRole('link', { name: /Back to binders/i });
        expect(backLink.className).toContain('border');
        expect(screen.getByText(/Created Dec 27, 2026/i)).toBeTruthy();

        // Tall thin side Prev/Next rails are present; on last page right rail turns into Add pages
        const prevRail = screen.getByTestId('page-turn-prev');
        const nextRail = screen.getByTestId('page-turn-next');
        expect(prevRail.hasAttribute('disabled')).toBe(true);
        expect(nextRail.hasAttribute('disabled')).toBe(false);
        expect(nextRail.getAttribute('aria-label')).toBe('Add 2-page spread');

        // Live region announces initial spread (DndContext also mounts an assertive status region)
        const liveStatus = screen
            .getAllByRole('status')
            .find((el) => el.getAttribute('aria-live') === 'polite');
        expect(liveStatus).toBeTruthy();
        expect(liveStatus?.textContent).toContain('Showing pages 1 to 2 of 2.');

        // Clicking an empty pocket button targets & highlights it
        const emptyPocket = screen.getByTestId('binder-pocket-1');
        expect(emptyPocket.getAttribute('data-targeted')).toBeNull();
        fireEvent.click(within(emptyPocket).getByRole('button', { name: /Add card to pocket 2/i }));
        expect(emptyPocket.getAttribute('data-targeted')).toBe('true');
        expect(liveStatus?.textContent).toContain('Targeting pocket 2 (page 1)');

        // Remove page starts disabled, then enables after Add pages via right rail
        const removePageBtn = screen.getByRole('button', { name: /Remove page/i });
        expect(removePageBtn.hasAttribute('disabled')).toBe(true);

        fireEvent.click(nextRail);
        expect(screen.getByText('of 4')).toBeTruthy();
        const pageInput = screen.getByLabelText('Go to page') as HTMLInputElement;
        expect(pageInput.value).toBe('3');
        expect(liveStatus?.textContent).toContain('Showing pages 3 to 4 of 4.');
        expect(removePageBtn.hasAttribute('disabled')).toBe(false);
        expect(prevRail.hasAttribute('disabled')).toBe(false);

        fireEvent.click(prevRail);
        expect(pageInput.value).toBe('1');
        expect(nextRail.getAttribute('aria-label')).toBe('Next page');
        expect(nextRail.hasAttribute('disabled')).toBe(false);

        fireEvent.click(nextRail);
        expect(pageInput.value).toBe('3');
        expect(nextRail.getAttribute('aria-label')).toBe('Add 2-page spread');

        fireEvent.click(removePageBtn);
        expect(screen.getByText('of 2')).toBeTruthy();
        expect(removePageBtn.hasAttribute('disabled')).toBe(true);
    });

    it('supports numeric page jump, First/Last buttons, footer last-page Add pages, and guarded Arrow key navigation', () => {
        render(
            <TooltipProvider>
                <BinderSpreadEditor binderId='b_1' />
            </TooltipProvider>
        );

        const nav = screen.getByRole('navigation', { name: 'Binder pages' });
        const pageInput = within(nav).getByLabelText('Go to page') as HTMLInputElement;
        const firstBtn = within(nav).getByRole('button', { name: 'First page' });
        const lastBtn = within(nav).getByRole('button', { name: 'Last page' });
        const footerAddBtn = within(nav).getByRole('button', { name: 'Add pages' });

        // Add two spreads so we have 6 pages (1-2, 3-4, 5-6)
        fireEvent.click(footerAddBtn);
        expect(within(nav).getByText('of 4')).toBeTruthy();
        fireEvent.click(within(nav).getByRole('button', { name: 'Add pages' }));
        expect(within(nav).getByText('of 6')).toBeTruthy();
        expect(pageInput.value).toBe('5');

        // ArrowRight on last page does NOT auto-add pages
        fireEvent.keyDown(window, { key: 'ArrowRight' });
        expect(within(nav).getByText('of 6')).toBeTruthy();
        expect(pageInput.value).toBe('5');

        // ArrowLeft flips backward
        fireEvent.keyDown(window, { key: 'ArrowLeft' });
        expect(pageInput.value).toBe('3');

        // Arrow keys inside the page input do NOT turn pages
        fireEvent.focus(pageInput);
        fireEvent.keyDown(pageInput, { key: 'ArrowLeft' });
        expect(pageInput.value).toBe('3');

        // Typing a page number and pressing Enter jumps & clamps out-of-range values
        fireEvent.change(pageInput, { target: { value: '1' } });
        fireEvent.keyDown(pageInput, { key: 'Enter' });
        expect(pageInput.value).toBe('1');
        expect(firstBtn.hasAttribute('disabled')).toBe(true);

        fireEvent.focus(pageInput);
        fireEvent.change(pageInput, { target: { value: '99' } });
        fireEvent.keyDown(pageInput, { key: 'Enter' });
        expect(pageInput.value).toBe('5');
        expect(lastBtn.hasAttribute('disabled')).toBe(true);

        // First / Last buttons jump to ends
        fireEvent.click(firstBtn);
        expect(pageInput.value).toBe('1');
        fireEvent.click(lastBtn);
        expect(pageInput.value).toBe('5');

        // Arrow keys do NOT flip pages while a dialog is open
        fireEvent.click(firstBtn);
        expect(pageInput.value).toBe('1');
        fireEvent.click(screen.getByRole('button', { name: /Umbreon ex, pocket 1/i }));
        expect(screen.getByRole('dialog')).toBeTruthy();
        fireEvent.keyDown(window, { key: 'ArrowRight' });
        expect(pageInput.value).toBe('1');
    });

    it('opens BinderSlotModal on Enter for filled pockets without hijacking Space for keyboard dragging', async () => {
        render(
            <TooltipProvider>
                <BinderSpreadEditor binderId='b_1' />
            </TooltipProvider>
        );

        const filledPocketBtn = screen.getByRole('button', { name: /Umbreon ex, pocket 1/i });
        fireEvent.keyDown(filledPocketBtn, { key: ' ' });
        expect(screen.queryByRole('dialog')).toBeNull();

        fireEvent.keyDown(filledPocketBtn, { key: 'Enter' });
        fireEvent.keyUp(filledPocketBtn, { key: 'Enter' });
        const dialog = await screen.findByRole('dialog');
        expect(dialog).toBeTruthy();

        fireEvent.keyDown(dialog, { key: 'Escape' });
        await waitFor(() => {
            expect(screen.queryByRole('dialog')).toBeNull();
        });
    });

    it('supports 1-click add from Collection (with no multi-select checkboxes), placing chase slots from Wishlist, and searching Catalog', async () => {
        renderWithProviders(<BinderSpreadEditor binderId='b_1' />);

        fireEvent.click(screen.getByRole('button', { name: /Add cards/i }));

        // Already-placed copy is badged In binder
        expect(screen.getByText(/In binder/i)).toBeTruthy();

        // Multi-select checkboxes are removed on desktop too, and no nested interactive button roles exist
        expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
        const pickerPanel = screen.getByTestId('binder-picker-panel');
        expect(pickerPanel.querySelectorAll('[role="button"] button')).toHaveLength(0);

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

        // Click owned slot 0 (Umbreon ex) — shows acquisition date below prices & Manage collection entry action
        fireEvent.click(screen.getByRole('button', { name: /Umbreon ex, pocket 1/i }));
        expect(await screen.findByText(/Page 1 · Row 1, Col 1/i)).toBeTruthy();
        expect(within(screen.getByRole('dialog')).getByText(/Dec 27, 2026/i)).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: /Manage collection entry/i }));
        expect(await screen.findByText('Manage Umbreon ex')).toBeTruthy();
        expect(screen.getByText('Edit details for this copy.')).toBeTruthy();
        expect(screen.getAllByRole('dialog')).toHaveLength(1);
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
        expect(await screen.findByText(/Page 1 · Row 1, Col 1/i)).toBeTruthy();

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

        // Click chase slot 2 (Base Set Charizard) — displays copy with acquired date & fulfills (no manage entry button)
        fireEvent.click(screen.getByRole('button', { name: /Charizard \(Chase\), pocket 3/i }));
        expect(await screen.findByText(/Fulfill chase slot/i)).toBeTruthy();
        expect(screen.getByText(/Acquired Dec 20, 2026/i)).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Manage collection entry/i })).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: /Use this copy/i }));
        await waitFor(() => {
            expect(mockUpdateEntry).toHaveBeenCalledWith('be_2', {
                fulfillWithCollectionEntryId: 'col_base_zard'
            });
        });

        // When no matching owned copies exist, unowned preview rows stay crisp with focusable tooltip triggers
        cleanup();
        mockCollectionEntries = [];
        render(
            <TooltipProvider>
                <BinderSpreadEditor binderId='b_1' />
            </TooltipProvider>
        );
        fireEvent.click(screen.getByRole('button', { name: /Charizard \(Chase\), pocket 3/i }));
        const rawLabel = await screen.findByText(/Raw \(Near Mint\)/i);
        const previewRow = rawLabel.closest('div')?.parentElement;
        expect(previewRow?.className ?? '').not.toContain('opacity-65');
        const disabledUseButtons = screen.getAllByRole('button', { name: /^Use copy$/i });
        expect(disabledUseButtons).toHaveLength(2);
        disabledUseButtons.forEach((btn) => {
            expect(btn.hasAttribute('disabled')).toBe(true);
            expect(btn.parentElement?.getAttribute('tabindex')).toBe('0');
        });
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
        await waitFor(() => {
            expect(screen.queryByRole('dialog')).toBeNull();
        });
    });

    it('moves grid resize out of the editor toolbar and supports Spread, Page, and List modes on desktop', () => {
        render(
            <TooltipProvider>
                <BinderSpreadEditor binderId='b_1' />
            </TooltipProvider>
        );

        // Resize preset buttons live in Binder settings, not in the editor toolbar
        expect(screen.queryByRole('group', { name: 'Binder grid size' })).toBeNull();

        // Desktop shows Spread | Page | List
        const viewGroup = screen.getByRole('group', { name: 'View mode' });
        expect(within(viewGroup).getByRole('button', { name: /^Spread$/i })).toBeTruthy();
        const pageBtn = within(viewGroup).getByRole('button', { name: /^Page$/i });
        expect(within(viewGroup).getByRole('button', { name: /^List$/i })).toBeTruthy();

        // Default Spread shows 2 pages
        expect(screen.getByTestId('binder-page-grid-0')).toBeTruthy();
        expect(screen.getByTestId('binder-page-grid-1')).toBeTruthy();

        // Switching to Page renders 1 page, updates pagination to single-page stepping, and keeps Arrow nav
        fireEvent.click(pageBtn);
        expect(screen.getByTestId('binder-page-grid-0')).toBeTruthy();
        expect(screen.queryByTestId('binder-page-grid-1')).toBeNull();

        const nav = screen.getByRole('navigation', { name: 'Binder pages' });
        expect(within(nav).getByText('of 1')).toBeTruthy();
        fireEvent.click(within(nav).getByRole('button', { name: 'Add page' }));
        expect(within(nav).getByText('of 2')).toBeTruthy();
        const pageInput = within(nav).getByLabelText('Go to page') as HTMLInputElement;
        expect(pageInput.value).toBe('2');

        fireEvent.keyDown(window, { key: 'ArrowLeft' });
        expect(pageInput.value).toBe('1');
        fireEvent.keyDown(window, { key: 'ArrowRight' });
        expect(pageInput.value).toBe('2');

        fireEvent.click(within(viewGroup).getByRole('button', { name: /^List$/i }));

        expect(screen.getByText('Umbreon ex')).toBeTruthy();
        expect(screen.getByText('Charizard')).toBeTruthy();
        expect(screen.getByText(/Page 1 · #1/i)).toBeTruthy();
        expect(screen.getByText(/Page 1 · #3/i)).toBeTruthy();
    });

    it('shows only Page and List view modes on mobile and uses a constant-height Add cards drawer without bulk checkboxes', async () => {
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

        renderWithProviders(<BinderSpreadEditor binderId='b_1' />);

        const viewGroup = screen.getByRole('group', { name: 'View mode' });
        expect(within(viewGroup).queryByRole('button', { name: /^Spread$/i })).toBeNull();
        expect(within(viewGroup).getByRole('button', { name: /^Page$/i })).toBeTruthy();
        expect(within(viewGroup).getByRole('button', { name: /^List$/i })).toBeTruthy();
        expect(screen.queryByRole('group', { name: 'Binder grid size' })).toBeNull();
        expect(screen.getAllByRole('button', { name: 'Binder settings' })).toHaveLength(1);
        expect(screen.getByText(/Created Dec 27, 2026/i)).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: /Add cards/i }));
        expect(await screen.findByText('Charizard ex')).toBeTruthy();
        const dialog = screen.getByRole('dialog');
        expect(dialog.className).toContain('h-[82dvh]');
        expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    });

    it('does not spawn phantom pages when placing a card onto a newly added spread', () => {
        const { rerender } = render(
            <TooltipProvider>
                <BinderSpreadEditor binderId='b_1' />
            </TooltipProvider>
        );

        const nav = screen.getByRole('navigation', { name: 'Binder pages' });
        const removePageBtn = within(nav).getByRole('button', { name: /Remove page/i });

        // Add a 2-page spread (Pages 3-4)
        fireEvent.click(within(nav).getByRole('button', { name: 'Add pages' }));
        expect(within(nav).getByText('of 4')).toBeTruthy();
        expect(removePageBtn.hasAttribute('disabled')).toBe(false);

        // Place a card onto Page 3 (slotIndex 24 on 4x3) and re-render
        mockBinderEntries = [
            ...mockBinderEntries,
            {
                id: 'be_page3',
                binderId: 'b_1',
                slotIndex: 24,
                collectionEntryId: 'col_zard_ex',
                cardId: null,
                desiredVariant: null,
                desiredCondition: null,
                desiredGradingCompany: null,
                desiredGrade: null,
                note: null
            }
        ];

        rerender(
            <TooltipProvider>
                <BinderSpreadEditor binderId='b_1' />
            </TooltipProvider>
        );

        // Stays at 4 pages (no phantom Pages 5-6) and Remove page disables since Pages 3-4 are now occupied
        expect(within(nav).getByText('of 4')).toBeTruthy();
        expect(removePageBtn.hasAttribute('disabled')).toBe(true);
    });

    it('keeps Arrow navigation working when an open slot disappears and does not re-open on stray Enter keyUp', async () => {
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        try {
            const { rerender } = render(
                <TooltipProvider>
                    <BinderSpreadEditor binderId='b_1' />
                </TooltipProvider>
            );

            const nav = screen.getByRole('navigation', { name: 'Binder pages' });
            fireEvent.click(within(nav).getByRole('button', { name: 'Add pages' }));
            fireEvent.click(within(nav).getByRole('button', { name: 'First page' }));
            const pageInput = within(nav).getByLabelText('Go to page') as HTMLInputElement;
            expect(pageInput.value).toBe('1');

            // 1. Open pocket 1 via Enter down+up, close it, then simulate stray Enter keyUp returning to pocket
            const filledPocketBtn = screen.getByRole('button', { name: /Umbreon ex, pocket 1/i });
            fireEvent.keyDown(filledPocketBtn, { key: 'Enter' });
            fireEvent.keyUp(filledPocketBtn, { key: 'Enter' });
            expect(await screen.findByRole('dialog')).toBeTruthy();

            fireEvent.click(screen.getByRole('button', { name: /^Done$/i }));
            await waitFor(() => {
                expect(screen.queryByRole('dialog')).toBeNull();
            });

            // Stray keyUp('Enter') without keyDown on the pocket must NOT re-open the dialog
            fireEvent.keyUp(filledPocketBtn, { key: 'Enter' });
            expect(screen.queryByRole('dialog')).toBeNull();

            // 2. Open pocket 1 again, then simulate its linked collection entry being deleted
            fireEvent.click(filledPocketBtn);
            expect(await screen.findByRole('dialog')).toBeTruthy();

            mockBinderEntries = mockBinderEntries.filter((e) => e.id !== 'be_0');
            rerender(
                <TooltipProvider>
                    <BinderSpreadEditor binderId='b_1' />
                </TooltipProvider>
            );

            await waitFor(() => {
                expect(screen.queryByRole('dialog')).toBeNull();
            });

            // ArrowRight must still navigate to Pages 3-4 (hasModalOpen was not left stuck true)
            fireEvent.keyDown(window, { key: 'ArrowRight' });
            expect(pageInput.value).toBe('3');

            // Zero Radix uncontrolled->controlled Tooltip warnings emitted
            const tooltipWarnings = errorSpy.mock.calls.filter((args) =>
                args.some((a) => String(a).includes('uncontrolled'))
            );
            expect(tooltipWarnings).toHaveLength(0);
        } finally {
            errorSpy.mockRestore();
        }
    });

    it('filters Catalog by set using uFuzzy and virtualizes beyond the old 60-card cap via VirtuosoGrid', async () => {
        // Add 75 Pikachu cards across sets so total matching > 60
        mockExtraNames = Array.from({ length: 75 }, (_, i) => `Pikachu #${i + 1}`);
        mockExtraCatalogCards = Array.from({ length: 75 }, (_, i) => ({
            id: `pika-${i + 1}`,
            n: 3 + i,
            s: i % 2 === 0 ? 0 : 1,
            num: String(i + 1),
            img: `cards/pika-${i + 1}`,
            hasNormal: true,
            hasHolo: false,
            hasReverse: false,
            hasFirstEdition: false
        }));

        renderWithProviders(<BinderSpreadEditor binderId='b_1' />, {
            viewportHeight: 8000,
            viewportWidth: 300,
            itemHeight: 160,
            itemWidth: 130
        });

        fireEvent.click(screen.getByRole('button', { name: /Add cards/i }));
        const catalogTab = screen.getByRole('tab', { name: /^Catalog$/i });
        fireEvent.mouseDown(catalogTab, { button: 0, ctrlKey: false });
        fireEvent.click(catalogTab);

        // Search "Pikachu" -> VirtuosoGrid shows all 75 cards (uncapped past old 60 limit), zero Load more button
        fireEvent.change(await screen.findByPlaceholderText(/Search catalog/i), {
            target: { value: 'Pikachu' }
        });
        expect(screen.getByText('75 cards')).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Load more/i })).toBeNull();
        expect(screen.getByRole('button', { name: /Add Pikachu #1 as chase/i })).toBeTruthy();
        expect(screen.getByRole('button', { name: /Add Pikachu #75 as chase/i })).toBeTruthy();

        // Filter Catalog by Set using uFuzzy typo ("obsidan" -> "Obsidian Flames") and "Base"
        fireEvent.change(screen.getByPlaceholderText(/Search catalog/i), {
            target: { value: '' }
        });
        fireEvent.click(screen.getByRole('combobox', { name: /Filter catalog by set/i }));
        const setSearchInput = await screen.findByLabelText(/Search sets/i);
        fireEvent.change(setSearchInput, { target: { value: 'obsidan' } });
        expect(await screen.findByRole('option', { name: /Obsidian Flames/i })).toBeTruthy();

        fireEvent.change(setSearchInput, { target: { value: 'Base' } });
        fireEvent.click(await screen.findByRole('option', { name: /Base Set/i }));

        expect(screen.getByText('1 card')).toBeTruthy();
        expect(screen.getByRole('button', { name: /Add Charizard as chase/i })).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Add Umbreon ex as chase/i })).toBeNull();

        // Clear set filter restores all 78 catalog cards
        fireEvent.click(screen.getByRole('button', { name: /Clear set filter/i }));
        expect(screen.getByText('78 cards')).toBeTruthy();
    });

    it('renders a labeled Share button for public binders with a @username and hides it for private binders', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText }
        });
        const fetchSpy = vi
            .spyOn(globalThis, 'fetch')
            .mockResolvedValue(new Response(null, { status: 200 }));

        useProfileStore.setState({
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
                wishlistVisibility: 'INHERIT_PROFILE' as never,
                tradeListVisibility: 'INHERIT_PROFILE' as never,
                portfolioVisibility: 'INHERIT_PROFILE' as never,
                showPortfolioCostBasis: false,
                avatarCardId: null,
                avatarCrop: null,
                showcaseBinderId: null,
                updatedAt: new Date(),
                createdAt: new Date()
            }
        });

        try {
            const { rerender } = render(
                <TooltipProvider>
                    <BinderSpreadEditor binderId='b_1' />
                </TooltipProvider>
            );

            const viewLink = screen.getByRole('link', { name: /View public binder/i });
            expect(viewLink.getAttribute('href')).toBe('/u/misty/trade-spread');

            const shareBtn = screen.getByRole('button', { name: /^Share$/i });
            expect(shareBtn.textContent?.trim()).toBe('Share');

            fireEvent.click(shareBtn);
            await waitFor(() => {
                expect(writeText).toHaveBeenCalledWith(
                    expect.stringContaining('/u/misty/trade-spread')
                );
            });

            // Switching binder to PRIVATE hides Share & View links, and description renders in editor header
            mockBinders = [
                {
                    ...makeBaseBinder(),
                    description: 'Vintage holos & SIR trades',
                    visibility: BinderVisibility.PRIVATE
                }
            ];
            rerender(
                <TooltipProvider>
                    <BinderSpreadEditor binderId='b_1' />
                </TooltipProvider>
            );
            expect(screen.queryByRole('button', { name: /^Share$/i })).toBeNull();
            expect(screen.queryByRole('link', { name: /View public binder/i })).toBeNull();
            expect(screen.getByText('Vintage holos & SIR trades')).toBeTruthy();
        } finally {
            useProfileStore.setState({ profile: null });
            fetchSpy.mockRestore();
        }
    });
});

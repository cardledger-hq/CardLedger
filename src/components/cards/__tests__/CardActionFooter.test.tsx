import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { TooltipProvider } from '@/src/components/ui/tooltip';
import { CardCondition, CardVariant, TradeStatus, WishlistIntent } from '@/prisma/generated/enums';
import { CardPrices } from '@/src/shared-types/price-api';
import { CardActionFooter } from '../CardActionFooter';

const makePrices = (overrides: Partial<CardPrices> = {}): CardPrices => ({
    tcgNearMint: null,
    tcgNormal: null,
    tcgHolo: null,
    tcgReverse: null,
    tcgFirstEdition: null,
    ...overrides
});

const mockAddEntry = vi.fn();
const mockRemoveEntry = vi.fn();
const mockAddWishlistItem = vi.fn();
const mockRouterPush = vi.fn();

let mockSession: { user: { id: string } } | null = { user: { id: 'user_1' } };
let mockCollectionEntries: Array<Record<string, unknown>> = [];
let mockWishlistItems: Array<Record<string, unknown>> = [];

vi.mock('@/src/providers/SessionProvider', () => ({
    useAuthSession: () => ({ data: mockSession })
}));

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: mockRouterPush })
}));

vi.mock('@/src/lib/store/collectionStore', () => ({
    useCollectionStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            entries: mockCollectionEntries,
            status: 'ready_from_network',
            addEntry: mockAddEntry,
            removeEntry: mockRemoveEntry
        })
}));

vi.mock('@/src/lib/store/wishlistStore', () => ({
    useWishlistStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            items: mockWishlistItems,
            addItem: mockAddWishlistItem,
            updateItem: vi.fn(),
            removeItem: vi.fn()
        })
}));

vi.mock('@/src/lib/store/cardStore', () => ({
    useCardStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            cardMap: new Map([
                [
                    'sir-1',
                    {
                        id: 'sir-1',
                        hasNormal: false,
                        hasHolo: true,
                        hasReverse: false,
                        hasFirstEdition: false
                    }
                ],
                [
                    'multi-1',
                    {
                        id: 'multi-1',
                        hasNormal: true,
                        hasHolo: false,
                        hasReverse: true,
                        hasFirstEdition: false
                    }
                ]
            ]),
            sets: []
        })
}));

vi.mock('@/src/lib/store/marketStore', () => ({
    useMarketStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            prices: {
                'sir-1': { tcgHolo: 45 },
                'multi-1': { tcgNormal: 0.14, tcgReverse: 0.45 }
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

vi.mock('sonner', () => ({
    toast: {
        success: vi.fn(),
        error: vi.fn(),
        info: vi.fn()
    }
}));

describe('CardActionFooter (Smart Hybrid Collection + Lists)', () => {
    afterEach(() => {
        cleanup();
    });

    beforeEach(() => {
        vi.clearAllMocks();
        mockSession = { user: { id: 'user_1' } };
        mockCollectionEntries = [];
        mockWishlistItems = [];
        mockAddEntry.mockResolvedValue(undefined);
        mockRemoveEntry.mockResolvedValue(undefined);
        mockAddWishlistItem.mockResolvedValue({ id: 'w_1' });
    });

    it('performs instant 1-tap add on single-variant cards without opening a dropdown or showing a spinner', async () => {
        // Keep the network promise pending to confirm optimistic UI never blocks or flashes a spinner
        let resolveAdd!: () => void;
        mockAddEntry.mockImplementationOnce(
            () =>
                new Promise<void>((resolve) => {
                    resolveAdd = resolve;
                })
        );

        render(
            <TooltipProvider>
                <CardActionFooter
                    cardId='sir-1'
                    cardName='Umbreon ex'
                    price={45}
                    variants={makePrices({ tcgHolo: 45 })}
                    capabilities={{
                        hasNormal: false,
                        hasHolo: true,
                        hasReverse: false,
                        hasFirstEdition: false
                    }}
                />
            </TooltipProvider>
        );

        const addBtn = screen.getByRole('button', { name: /Add Umbreon ex to collection/i });
        fireEvent.click(addBtn);

        expect(mockAddEntry).toHaveBeenCalledWith(
            expect.objectContaining({
                cardId: 'sir-1',
                variant: CardVariant.Holo,
                purchasePrice: 45
            })
        );
        // Count text stays visible (no spinner) and add button remains interactive
        expect(screen.getByRole('button', { name: /0 copies of Umbreon ex/i }).textContent).toBe(
            '0'
        );
        expect((addBtn as HTMLButtonElement).disabled).toBe(false);

        resolveAdd();
        await waitFor(() => expect(mockAddEntry).toHaveBeenCalledTimes(1));
    });

    it('opens variant dropdown on multi-variant cards and adds selected variant with its price', async () => {
        mockCollectionEntries = [
            {
                id: 'e_norm',
                cardId: 'multi-1',
                variant: CardVariant.Normal,
                condition: CardCondition.nearMint,
                purchasePrice: 0.14,
                createdAt: new Date()
            }
        ];

        render(
            <TooltipProvider>
                <CardActionFooter
                    cardId='multi-1'
                    cardName='Surskit'
                    price={0.14}
                    variants={makePrices({ tcgNormal: 0.14, tcgReverse: 0.45 })}
                    capabilities={{
                        hasNormal: true,
                        hasHolo: false,
                        hasReverse: true,
                        hasFirstEdition: false
                    }}
                />
            </TooltipProvider>
        );

        // Radix DropdownMenuTrigger opens on pointerDown / click
        const plusBtn = screen.getByRole('button', { name: /Add Surskit variant/i });
        fireEvent.pointerDown(plusBtn, { button: 0, ctrlKey: false });
        fireEvent.click(plusBtn);

        const reverseItem = await screen.findByText('Reverse Holo');
        fireEvent.click(reverseItem);

        await waitFor(() => {
            expect(mockAddEntry).toHaveBeenCalledWith(
                expect.objectContaining({
                    cardId: 'multi-1',
                    variant: CardVariant.Reverse,
                    purchasePrice: 0.45
                })
            );
        });
    });

    it('instant-removes on minus when single variant raw, but opens manager modal when multiple variants owned', async () => {
        // Case 1: single raw variant -> instant remove
        mockCollectionEntries = [
            {
                id: 'e_norm',
                cardId: 'multi-1',
                variant: CardVariant.Normal,
                condition: CardCondition.nearMint,
                purchasePrice: 0.14,
                createdAt: new Date()
            }
        ];

        const { unmount } = render(
            <TooltipProvider>
                <CardActionFooter
                    cardId='multi-1'
                    cardName='Surskit'
                    price={0.14}
                    variants={makePrices({ tcgNormal: 0.14, tcgReverse: 0.45 })}
                    capabilities={{
                        hasNormal: true,
                        hasHolo: false,
                        hasReverse: true,
                        hasFirstEdition: false
                    }}
                />
            </TooltipProvider>
        );

        fireEvent.click(screen.getByRole('button', { name: /Remove Surskit from collection/i }));

        await waitFor(() => {
            expect(mockRemoveEntry).toHaveBeenCalledWith('e_norm');
        });
        unmount();

        // Case 2: multiple variants owned -> opens CollectionManagerModal instead of blind delete
        vi.clearAllMocks();
        mockCollectionEntries = [
            {
                id: 'e_norm',
                cardId: 'multi-1',
                variant: CardVariant.Normal,
                condition: CardCondition.nearMint,
                purchasePrice: 0.14,
                createdAt: new Date()
            },
            {
                id: 'e_rev',
                cardId: 'multi-1',
                variant: CardVariant.Reverse,
                condition: CardCondition.nearMint,
                purchasePrice: 0.45,
                createdAt: new Date()
            }
        ];

        render(
            <TooltipProvider>
                <CardActionFooter
                    cardId='multi-1'
                    cardName='Surskit'
                    price={0.14}
                    variants={makePrices({ tcgNormal: 0.14, tcgReverse: 0.45 })}
                    capabilities={{
                        hasNormal: true,
                        hasHolo: false,
                        hasReverse: true,
                        hasFirstEdition: false
                    }}
                />
            </TooltipProvider>
        );

        fireEvent.click(screen.getByRole('button', { name: /Remove Surskit from collection/i }));

        expect(mockRemoveEntry).not.toHaveBeenCalled();
        expect(await screen.findByText(/Manage Surskit/i)).toBeTruthy();
    });

    it('adds a Want to Buy wishlist item cleanly via the ListPlus menu', async () => {
        render(
            <TooltipProvider>
                <CardActionFooter
                    cardId='sir-1'
                    cardName='Umbreon ex'
                    price={45}
                    variants={makePrices({ tcgHolo: 45 })}
                    capabilities={{
                        hasNormal: false,
                        hasHolo: true,
                        hasReverse: false,
                        hasFirstEdition: false
                    }}
                />
            </TooltipProvider>
        );

        const listBtn = screen.getByRole('button', { name: /Wishlist and lists for Umbreon ex/i });
        fireEvent.pointerDown(listBtn, { button: 0, ctrlKey: false });
        fireEvent.click(listBtn);

        const wtbItem = await screen.findByText(/Want to Buy \(WTB\)/i);
        fireEvent.click(wtbItem);

        await waitFor(() => {
            expect(mockAddWishlistItem).toHaveBeenCalledWith({
                cardId: 'sir-1',
                intent: WishlistIntent.WANT_TO_BUY
            });
        });
    });

    it('surfaces subtle trade/sale availability count on browse card counter when mixed copies are owned', () => {
        mockCollectionEntries = [
            {
                id: 'e_1',
                cardId: 'multi-1',
                variant: CardVariant.Normal,
                condition: CardCondition.nearMint,
                tradeStatus: TradeStatus.NONE,
                purchasePrice: 0.14,
                createdAt: new Date()
            },
            {
                id: 'e_2',
                cardId: 'multi-1',
                variant: CardVariant.Reverse,
                condition: CardCondition.nearMint,
                tradeStatus: TradeStatus.FOR_SALE,
                purchasePrice: 0.45,
                createdAt: new Date()
            }
        ];

        render(
            <TooltipProvider>
                <CardActionFooter
                    cardId='multi-1'
                    cardName='Snivy'
                    price={0.14}
                    variants={makePrices({ tcgNormal: 0.14, tcgReverse: 0.45 })}
                    capabilities={{
                        hasNormal: true,
                        hasHolo: false,
                        hasReverse: true,
                        hasFirstEdition: false
                    }}
                />
            </TooltipProvider>
        );

        expect(
            screen.getByRole('button', {
                name: /2 copies of Snivy in collection \(1 for sale\)/i
            })
        ).toBeTruthy();
    });
});

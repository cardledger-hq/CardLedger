import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { TooltipProvider } from '@/src/components/ui/tooltip';
import {
    CardCondition,
    CardVariant,
    GradingCompany,
    TradeStatus,
    WishlistIntent
} from '@/prisma/generated/enums';
import { AddToCollectionModal } from '@/src/components/portfolio/AddToCollectionModal';
import { WishlistItemModal } from '@/src/components/wishlist/WishlistItemModal';

const mockAddCollectionEntry = vi.fn();
const mockAddWishlistItem = vi.fn();
const mockUpdateWishlistItem = vi.fn();
const mockRemoveWishlistItem = vi.fn();
const mockInvalidateHistory = vi.fn();

let mockWishlistItems: Array<Record<string, unknown>> = [];

vi.mock('@/src/lib/store/collectionStore', () => ({
    useCollectionStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            addEntry: mockAddCollectionEntry,
            entries: []
        })
}));

vi.mock('@/src/lib/store/wishlistStore', () => ({
    useWishlistStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            items: mockWishlistItems,
            addItem: mockAddWishlistItem,
            updateItem: mockUpdateWishlistItem,
            removeItem: mockRemoveWishlistItem
        })
}));

vi.mock('@/src/lib/store/cardStore', () => ({
    useCardStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            cardMap: new Map([
                [
                    'sv3-1',
                    {
                        id: 'sv3-1',
                        hasNormal: true,
                        hasHolo: false,
                        hasReverse: true,
                        hasFirstEdition: false
                    }
                ]
            ])
        })
}));

vi.mock('@/src/lib/store/marketStore', () => ({
    useMarketStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            prices: {
                'sv3-1': {
                    tcgNearMint: 12,
                    tcgNormal: 10,
                    tcgHolo: null,
                    tcgReverse: 8,
                    tcgFirstEdition: null
                }
            }
        })
}));

vi.mock('@/src/lib/store/currencyStore', () => ({
    CURRENCIES: {
        USD: { code: 'USD', symbol: '$', locale: 'en-US', name: 'US Dollar' }
    },
    useCurrencyStore: Object.assign(
        (selector: (s: Record<string, unknown>) => unknown) =>
            selector({
                currency: 'USD',
                rates: { USD: 1 }
            }),
        {
            getState: () => ({ currency: 'USD', rates: { USD: 1 } })
        }
    ),
    useFormatPrice: () => (usd: number) => `$${usd.toFixed(2)}`,
    useConvertToUsd: () => (val: number) => val
}));

vi.mock('@/src/utils/trpc', () => ({
    trpc: {
        useUtils: () => ({
            collection: {
                getPortfolioHistory: { invalidate: mockInvalidateHistory }
            }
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

const { mockBarrierWaitFor } = vi.hoisted(() => ({ mockBarrierWaitFor: vi.fn() }));

vi.mock('@/src/lib/store/storeUtils', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/src/lib/store/storeUtils')>()),
    collectionCreateBarrier: {
        register: vi.fn(),
        hasPending: vi.fn(),
        waitFor: mockBarrierWaitFor
    }
}));

describe('AddToCollectionModal', () => {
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
        vi.clearAllMocks();
        // addEntry resolves optimistically with the created entry (real contract:
        // Promise<FrontendCollectionEntry | null>).
        mockAddCollectionEntry.mockResolvedValue({ id: 'ce_1' });
        mockRemoveWishlistItem.mockResolvedValue(undefined);
        mockBarrierWaitFor.mockResolvedValue('ready');
    });

    it('adds a custom collection copy and removes the source wishlist item on "Got It!"', async () => {
        const onClose = vi.fn();
        render(
            <AddToCollectionModal
                isOpen
                onClose={onClose}
                cardId='sv3-1'
                cardName='Charmander'
                initialVariant={CardVariant.Reverse}
                initialPurchasePrice={8}
                sourceWishlistItemId='wish_1'
            />
        );

        expect(screen.getByText(/Remove from wishlist after adding/i)).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: /Add to collection/i }));

        await waitFor(() => {
            expect(mockAddCollectionEntry).toHaveBeenCalledWith(
                expect.objectContaining({
                    cardId: 'sv3-1',
                    variant: CardVariant.Reverse,
                    condition: CardCondition.nearMint,
                    purchasePrice: 8,
                    tradeStatus: TradeStatus.NONE
                })
            );
            expect(mockRemoveWishlistItem).toHaveBeenCalledWith('wish_1');
            expect(onClose).toHaveBeenCalled();
        });
    });

    it('restores the wishlist item when the background collection add is rejected (A1)', async () => {
        const onClose = vi.fn();
        mockWishlistItems = [
            {
                id: 'wish_1',
                cardId: 'sv3-1',
                desiredVariant: null,
                desiredCondition: null,
                desiredGradingCompany: null,
                desiredGrade: null,
                intent: 'NONE',
                note: null,
                targetPrice: null,
                notifyEmail: false
            }
        ];
        // addEntry still resolves optimistically at 0ms, but the background
        // create is rejected by the server → barrier reports 'aborted'.
        mockBarrierWaitFor.mockResolvedValue('aborted');

        render(
            <AddToCollectionModal
                isOpen
                onClose={onClose}
                cardId='sv3-1'
                cardName='Charmander'
                initialVariant={CardVariant.Reverse}
                initialPurchasePrice={8}
                sourceWishlistItemId='wish_1'
            />
        );

        fireEvent.click(screen.getByRole('button', { name: /Add to collection/i }));

        await waitFor(() => {
            expect(mockAddCollectionEntry).toHaveBeenCalled();
            expect(mockRemoveWishlistItem).toHaveBeenCalledWith('wish_1');
        });
        // Compensation: the consumed item is restored once the create aborts.
        await waitFor(() => {
            expect(mockAddWishlistItem).toHaveBeenCalledWith(
                expect.objectContaining({ cardId: 'sv3-1', intent: 'NONE' })
            );
        });
        // Offline-first: the modal never blocks on the background create.
        expect(onClose).toHaveBeenCalled();
    });

    it('opens in graded mode when initialCondition is graded and saves slab details', async () => {
        const onClose = vi.fn();
        render(
            <AddToCollectionModal
                isOpen
                onClose={onClose}
                cardId='sv3-1'
                cardName='Charmander'
                initialCondition={CardCondition.graded}
                initialGradingCompany={GradingCompany.PSA}
                initialGrade='10'
                initialPurchasePrice={120}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: /Add to collection/i }));

        await waitFor(() => {
            expect(mockAddCollectionEntry).toHaveBeenCalledWith(
                expect.objectContaining({
                    cardId: 'sv3-1',
                    condition: CardCondition.graded,
                    gradingCompany: GradingCompany.PSA,
                    grade: '10',
                    purchasePrice: 120
                })
            );
        });
    });
});

describe('WishlistItemModal', () => {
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
        vi.clearAllMocks();
        mockWishlistItems = [];
        mockAddWishlistItem.mockResolvedValue({ id: 'wish_new' });
        mockUpdateWishlistItem.mockResolvedValue(undefined);
        mockRemoveWishlistItem.mockResolvedValue(undefined);
    });

    it('creates a new wishlist item with WTB intent and target price', async () => {
        const onClose = vi.fn();
        render(
            <WishlistItemModal
                isOpen
                onClose={onClose}
                cardId='sv3-1'
                cardName='Charmander'
                initialIntent={WishlistIntent.WANT_TO_BUY}
            />
        );

        const targetInput = screen.getByLabelText(/Target price/i);
        fireEvent.change(targetInput, { target: { value: '15' } });

        fireEvent.click(screen.getByRole('button', { name: /Add to wishlist/i }));

        await waitFor(() => {
            expect(mockAddWishlistItem).toHaveBeenCalledWith(
                expect.objectContaining({
                    cardId: 'sv3-1',
                    intent: WishlistIntent.WANT_TO_BUY,
                    targetPrice: 15
                })
            );
            expect(onClose).toHaveBeenCalled();
        });
    });

    it('lists existing wishlist entries in manage mode and supports removing an entry', async () => {
        mockWishlistItems = [
            {
                id: 'wish_existing',
                userId: 'user_1',
                cardId: 'sv3-1',
                desiredVariant: CardVariant.Reverse,
                desiredCondition: CardCondition.nearMint,
                desiredGradingCompany: null,
                desiredGrade: null,
                intent: WishlistIntent.WANT_TO_TRADE,
                targetPrice: 9,
                note: 'Clean back',
                notifyEmail: false,
                lastNotifiedAt: null,
                createdAt: new Date(),
                updatedAt: new Date(),
                deletedAt: null
            }
        ];

        render(
            <TooltipProvider>
                <WishlistItemModal
                    isOpen
                    onClose={vi.fn()}
                    cardId='sv3-1'
                    cardName='Charmander'
                    mode='manage'
                />
            </TooltipProvider>
        );

        expect(screen.getByText(/Clean back/i)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: /Remove wishlist entry/i }));

        await waitFor(() => {
            expect(mockRemoveWishlistItem).toHaveBeenCalledWith('wish_existing');
        });
    });
});

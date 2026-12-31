import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { TooltipProvider } from '@/src/components/ui/tooltip';
import {
    CardCondition,
    CardVariant,
    TradeStatus
} from '@/prisma/generated/enums';
import { CollectionManagerModal } from '../CollectionManagerModal';

const mockUpdateEntry = vi.fn();
const mockRemoveEntry = vi.fn();

let mockEntries: Array<Record<string, unknown>> = [];

vi.mock('@/src/lib/store/collectionStore', () => ({
    useCollectionStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            entries: mockEntries,
            updateEntry: mockUpdateEntry,
            removeEntry: mockRemoveEntry
        })
}));

vi.mock('@/src/lib/store/cardStore', () => ({
    useCardStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            cardMap: new Map([
                [
                    'sv3-223',
                    {
                        id: 'sv3-223',
                        s: 0,
                        num: '223',
                        hasNormal: true,
                        hasHolo: true,
                        hasReverse: false,
                        hasFirstEdition: false
                    }
                ]
            ]),
            sets: [{ id: 'sv3', name: 'Obsidian Flames' }]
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

describe('CollectionManagerModal (Availability / Trade Controls)', () => {
    afterEach(() => {
        cleanup();
    });

    beforeEach(() => {
        Element.prototype.scrollIntoView = vi.fn();
        Element.prototype.hasPointerCapture = vi.fn(() => false);
        Element.prototype.releasePointerCapture = vi.fn();
        vi.clearAllMocks();
        mockUpdateEntry.mockResolvedValue(undefined);
        mockRemoveEntry.mockResolvedValue(undefined);
        mockEntries = [
            {
                id: 'entry_1',
                cardId: 'sv3-223',
                variant: CardVariant.Holo,
                condition: CardCondition.nearMint,
                gradingCompany: null,
                grade: null,
                certNumber: null,
                customMarketValue: null,
                tradeStatus: TradeStatus.NONE,
                askingPrice: null,
                tradeNote: null,
                purchasePrice: 55,
                createdAt: new Date('2026-03-01T00:00:00Z')
            }
        ];
    });

    it('renders availability select for each owned copy and updates tradeStatus', async () => {
        render(
            <TooltipProvider>
                <CollectionManagerModal
                    isOpen
                    onClose={vi.fn()}
                    cardId='sv3-223'
                    cardName='Charizard ex'
                    entryId='entry_1'
                />
            </TooltipProvider>
        );

        const triggers = screen.getAllByRole('combobox', { name: /Availability/i });
        expect(triggers.length).toBeGreaterThan(0);

        fireEvent.click(triggers[0]);
        const forTradeOption = await screen.findByRole('option', { name: /^For Trade$/i });
        fireEvent.click(forTradeOption);

        await waitFor(() => {
            expect(mockUpdateEntry).toHaveBeenCalledWith(
                'entry_1',
                expect.objectContaining({ tradeStatus: TradeStatus.FOR_TRADE })
            );
        });
    });

    it('shows Asking / Trade value and Note inline editors when marked For Trade or For Sale and saves updates', async () => {
        mockEntries = [
            {
                ...mockEntries[0],
                tradeStatus: TradeStatus.FOR_TRADE_OR_SALE,
                askingPrice: 95,
                tradeNote: 'Clean back'
            }
        ];

        render(
            <TooltipProvider>
                <CollectionManagerModal
                    isOpen
                    onClose={vi.fn()}
                    cardId='sv3-223'
                    cardName='Charizard ex'
                    entryId='entry_1'
                />
            </TooltipProvider>
        );

        // Edit Asking / Trade value
        const askingButtons = screen.getAllByRole('button', { name: /Edit asking price/i });
        fireEvent.click(askingButtons[0]);

        const askingInput = screen.getByLabelText(/^Asking price$/i);
        fireEvent.change(askingInput, { target: { value: '120' } });
        fireEvent.click(screen.getByRole('button', { name: /Save asking price/i }));

        await waitFor(() => {
            expect(mockUpdateEntry).toHaveBeenCalledWith('entry_1', { askingPrice: 120 });
        });

        // Edit Trade Note
        const noteButtons = screen.getAllByRole('button', { name: /Edit trade note/i });
        fireEvent.click(noteButtons[0]);

        const noteInput = screen.getByLabelText(/^Trade note$/i);
        fireEvent.change(noteInput, { target: { value: 'Minty swirl' } });
        fireEvent.click(screen.getByRole('button', { name: /Save trade note/i }));

        await waitFor(() => {
            expect(mockUpdateEntry).toHaveBeenCalledWith('entry_1', { tradeNote: 'Minty swirl' });
        });
    });

    it('clears askingPrice when switching availability back to Personal Collection', async () => {
        mockEntries = [
            {
                ...mockEntries[0],
                tradeStatus: TradeStatus.FOR_SALE,
                askingPrice: 110
            }
        ];

        render(
            <TooltipProvider>
                <CollectionManagerModal
                    isOpen
                    onClose={vi.fn()}
                    cardId='sv3-223'
                    cardName='Charizard ex'
                    entryId='entry_1'
                />
            </TooltipProvider>
        );

        const triggers = screen.getAllByRole('combobox', { name: /Availability/i });
        fireEvent.click(triggers[0]);
        const personalOption = await screen.findByRole('option', {
            name: /^Personal Collection$/i
        });
        fireEvent.click(personalOption);

        await waitFor(() => {
            expect(mockUpdateEntry).toHaveBeenCalledWith('entry_1', {
                tradeStatus: TradeStatus.NONE,
                askingPrice: null
            });
        });
    });
});

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import {
    CollectionEntryDetailModal,
    type CollectionEntryDetailItem
} from '../CollectionEntryDetailModal';
import { useCollectionEntryDetail } from '../useCollectionEntryDetail';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import {
    CardCondition,
    CardVariant,
    GradingCompany,
    TradeStatus
} from '@/prisma/generated/enums';

let mockSearchParams = new URLSearchParams();

vi.mock('next/navigation', () => ({
    usePathname: () => '/u/misty/trade',
    useSearchParams: () => mockSearchParams
}));

vi.mock('sonner', () => ({
    toast: { success: vi.fn(), error: vi.fn() }
}));

vi.mock('idb-keyval', () => ({
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue(undefined),
    del: vi.fn().mockResolvedValue(undefined)
}));

function makeItem(overrides: Partial<CollectionEntryDetailItem> = {}): CollectionEntryDetailItem {
    return {
        id: 'ce_1',
        cardId: 'base1-4',
        cardName: 'Charizard',
        setName: 'Base Set',
        cardNumber: '4',
        printedTotal: 102,
        imageKey: 'cards/base1-4',
        variant: CardVariant.Holo,
        condition: CardCondition.nearMint,
        gradingCompany: null,
        grade: null,
        tradeStatus: TradeStatus.FOR_SALE,
        askingPrice: 300,
        tradeNote: 'Will trade for Evolving Skies alts',
        marketPrice: 400,
        acquiredAt: '2026-01-01T00:00:00Z',
        updatedAt: new Date().toISOString(),
        highlightRank: null,
        availableVariants: [CardVariant.Normal, CardVariant.Holo],
        ...overrides
    };
}

function renderModal(
    props: Partial<React.ComponentProps<typeof CollectionEntryDetailModal>> & {
        item?: CollectionEntryDetailItem;
    } = {}
) {
    const { item = makeItem(), ...rest } = props;
    const onClose = vi.fn();
    render(<CollectionEntryDetailModal isOpen onClose={onClose} item={item} {...rest} />);
    return { onClose };
}

describe('CollectionEntryDetailModal (visitor view)', () => {
    afterEach(cleanup);

    it('shows copy-specific facts, asking-vs-market delta, recency, and copy count', () => {
        renderModal();

        // Copy identity (not just the generic card)
        expect(screen.getByText('Holo')).toBeTruthy();
        expect(screen.getByText('Raw (NM)')).toBeTruthy();
        expect(screen.getByText('For Sale')).toBeTruthy();

        // Pricing context
        expect(screen.getByText('Asking / Trade value')).toBeTruthy();
        expect(screen.getByText('Market value')).toBeTruthy();
        expect(screen.getByText('Asking 25% under market')).toBeTruthy();

        // Provenance & recency
        expect(screen.getByText(/Acquired/i)).toBeTruthy();
        expect(screen.getByText(/just now/i)).toBeTruthy();

        // Trade note stays visible
        expect(screen.getByText('Will trade for Evolving Skies alts')).toBeTruthy();
    });

    it('flags asks over market and at-market asks', () => {
        renderModal({ item: makeItem({ askingPrice: 500 }) });
        expect(screen.getByText('Asking 25% over market')).toBeTruthy();
        cleanup();

        renderModal({ item: makeItem({ askingPrice: 400 }) });
        expect(screen.getByText('Asking at market')).toBeTruthy();
    });

    it('hides market value and the delta chip when hideMarketPrice is set', () => {
        renderModal({ hideMarketPrice: true });
        expect(screen.queryByText('Market value')).toBeNull();
        expect(screen.queryByText(/% (under|over) market/)).toBeNull();
        expect(screen.getByText('Asking / Trade value')).toBeTruthy();
    });

    it('shows the graded slab pill for graded copies', () => {
        renderModal({
            item: makeItem({
                condition: CardCondition.graded,
                gradingCompany: GradingCompany.PSA,
                grade: '10'
            })
        });
        expect(screen.getByText(/PSA 10/i)).toBeTruthy();
    });

    it('renders prev/next scan controls and position counter', () => {
        const onPrev = vi.fn();
        const onNext = vi.fn();
        renderModal({ onPrev, onNext, canPrev: true, canNext: true, position: 2, count: 5 });

        expect(screen.getByText('2 / 5')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Next card' }));
        expect(onNext).toHaveBeenCalledTimes(1);
        fireEvent.click(screen.getByRole('button', { name: 'Previous card' }));
        expect(onPrev).toHaveBeenCalledTimes(1);
    });

    it('disables prev/next at list boundaries', () => {
        renderModal({ onPrev: vi.fn(), onNext: vi.fn(), canPrev: false, canNext: true, position: 1, count: 5 });
        expect(
            (screen.getByRole('button', { name: 'Previous card' }) as HTMLButtonElement).disabled
        ).toBe(true);
    });
});

describe('CollectionEntryDetailModal (owner mode)', () => {
    afterEach(cleanup);

    it('toggles the highlight star through collectionStore.setTradeHighlight', async () => {
        const setTradeHighlight = vi.fn().mockResolvedValue({ success: true, tradeHighlightRank: 0 });
        useCollectionStore.setState({ setTradeHighlight });
        const onItemPatched = vi.fn();
        const onEdited = vi.fn();

        renderModal({ isOwner: true, onItemPatched, onEdited });

        const star = screen.getByRole('button', { name: 'Highlight to top of Trade list' });
        fireEvent.click(star);

        await vi.waitFor(() => {
            expect(setTradeHighlight).toHaveBeenCalledWith('ce_1', true);
        });
        expect(onItemPatched).toHaveBeenCalledWith('ce_1', expect.any(Object));
        expect(onEdited).toHaveBeenCalled();
    });

    it('opens the inline trade-field editor and can return to the read view', () => {
        renderModal({ isOwner: true });

        expect(screen.queryByText(/Edit listing — changes save instantly/i)).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /Edit listing/i }));
        expect(screen.getByText(/Edit listing — changes save instantly/i)).toBeTruthy();
        expect(screen.getByText('Availability')).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: /^Done$/i }));
        expect(screen.queryByText(/Edit listing — changes save instantly/i)).toBeNull();
    });
});

function HookHarness({ items }: { items: CollectionEntryDetailItem[] }) {
    const detail = useCollectionEntryDetail(items);
    return (
        <div>
            <button type='button' onClick={() => detail.open(items[0].id)}>
                open-first
            </button>
            <button
                type='button'
                onClick={() => {
                    const trade = items.find((i) => i.section === 'For Trade / Sale');
                    if (trade) detail.open(trade.id, trade.section);
                }}
            >
                open-first-trade
            </button>
            <span data-testid='open-state'>{detail.isOpen ? 'open' : 'closed'}</span>
            <CollectionEntryDetailModal
                isOpen={detail.isOpen}
                onClose={detail.close}
                item={detail.activeItem}
                onPrev={detail.goPrev}
                onNext={detail.goNext}
                canPrev={detail.canPrev}
                canNext={detail.canNext}
                position={detail.position}
                count={detail.count}
            />
        </div>
    );
}

describe('useCollectionEntryDetail deep links', () => {
    beforeEach(() => {
        mockSearchParams = new URLSearchParams();
    });
    afterEach(cleanup);

    it('opens the entry referenced by ?entry= without a click', () => {
        mockSearchParams = new URLSearchParams({ entry: 'ce_2' });
        const items = [
            makeItem({ id: 'ce_1', cardName: 'Charizard' }),
            makeItem({ id: 'ce_2', cardName: 'Blastoise' })
        ];
        render(<HookHarness items={items} />);

        expect(screen.getByTestId('open-state').textContent).toBe('open');
        expect(screen.getByRole('dialog')).toBeTruthy();
        expect(screen.getByText('Blastoise')).toBeTruthy();
    });

    it('ignores an unknown ?entry= id and drops it from the URL', () => {
        const replaceState = vi.spyOn(window.history, 'replaceState');
        mockSearchParams = new URLSearchParams({ entry: 'gone' });
        render(<HookHarness items={[makeItem({ id: 'ce_1' })]} />);

        expect(screen.getByTestId('open-state').textContent).toBe('closed');
        expect(replaceState).toHaveBeenCalled();
        replaceState.mockRestore();
    });

    it('records ?entry= when opening and clears it on close', () => {
        const replaceState = vi.spyOn(window.history, 'replaceState');
        render(<HookHarness items={[makeItem({ id: 'ce_1', cardName: 'Charizard' })]} />);

        fireEvent.click(screen.getByRole('button', { name: 'open-first' }));
        expect(screen.getByTestId('open-state').textContent).toBe('open');
        expect(replaceState.mock.calls.some((c) => String(c[2]).includes('entry=ce_1'))).toBe(true);

        fireEvent.click(screen.getAllByRole('button', { name: /^Close$/i }).at(-1)!);
        expect(screen.getByTestId('open-state').textContent).toBe('closed');
        replaceState.mockRestore();
    });

    it('scopes prev/next and the counter to the section of the opened item', () => {
        const items = [
            makeItem({ id: 's1', cardName: 'Showcase One', section: 'Showcase' }),
            makeItem({ id: 's2', cardName: 'Showcase Two', section: 'Showcase' }),
            makeItem({ id: 't1', cardName: 'Trade One', section: 'For Trade / Sale' })
        ];
        render(<HookHarness items={items} />);
        fireEvent.click(screen.getByRole('button', { name: 'open-first' }));

        // Scoped to the 2 Showcase cards, not all 3 rows on the page.
        expect(screen.getByText('1 / 2')).toBeTruthy();
        expect(screen.getByText(/^Showcase ·/)).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'Next card' }));
        expect(screen.getByText('2 / 2')).toBeTruthy();
        // End of the Showcase section — no jumping into For Trade / Sale.
        expect(
            (screen.getByRole('button', { name: 'Next card' }) as HTMLButtonElement).disabled
        ).toBe(true);
        expect(screen.getByText('Showcase Two')).toBeTruthy();
    });

    it('keeps per-section context for a copy that is both showcased and listed', () => {
        const items = [
            makeItem({ id: 'ce_1', cardName: 'Charizard', section: 'Showcase' }),
            makeItem({ id: 'ce_1', cardName: 'Charizard', section: 'For Trade / Sale' }),
            makeItem({ id: 'ce_2', cardName: 'Surskit', section: 'For Trade / Sale' })
        ];
        render(<HookHarness items={items} />);

        // Opened from the trade shelf — must not flip to the Showcase occurrence.
        fireEvent.click(screen.getByRole('button', { name: 'open-first-trade' }));
        expect(screen.getByText(/^For Trade \/ Sale ·/)).toBeTruthy();
        expect(screen.getByText('1 / 2')).toBeTruthy();

        // Scan continues through trade listings only.
        fireEvent.click(screen.getByRole('button', { name: 'Next card' }));
        expect(screen.getByText('Surskit')).toBeTruthy();
        expect(screen.getByText('2 / 2')).toBeTruthy();
    });
});

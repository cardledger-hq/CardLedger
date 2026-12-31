// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import {
    BinderVisibility,
    CardCondition,
    CardVariant,
    GradingCompany,
    TradeStatus
} from '@/prisma/generated/enums';
import type { PublicBinderFull } from '@/src/services/publicBinderService';
import { PublicBinderViewer } from '@/src/components/binders/PublicBinderViewer';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { useWishlistStore } from '@/src/lib/store/wishlistStore';
import { useBinderStore } from '@/src/lib/store/binderStore';

const mockPush = vi.fn();
vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: mockPush, refresh: vi.fn() }),
    usePathname: () => '/u/ash/trade-binder'
}));

vi.mock('idb-keyval', () => ({
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue(undefined),
    del: vi.fn().mockResolvedValue(undefined)
}));

vi.mock('next/image', () => ({
    default: ({ alt, src }: { alt: string; src: string }) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img alt={alt} src={src} />
    )
}));

const mockSession = vi.fn<() => { data: { user: { id: string } } | null }>(() => ({
    data: null
}));
vi.mock('@/src/providers/SessionProvider', () => ({
    useAuthSession: () => mockSession()
}));

const mockForkMutate = vi.fn();
const mockImportWishlistMutate = vi.fn();
vi.mock('@/src/utils/trpc', () => ({
    trpcClient: {
        binder: {
            forkPublicBinder: { mutate: (...args: unknown[]) => mockForkMutate(...args) }
        },
        wishlist: {
            importFromPublicBinder: {
                mutate: (...args: unknown[]) => mockImportWishlistMutate(...args)
            }
        }
    }
}));

function makePublicBinderData(overrides: Partial<PublicBinderFull> = {}): PublicBinderFull {
    return {
        status: 'ok',
        userId: 'user_ash',
        isOwner: false,
        isProfilePublic: true,
        owner: {
            userId: 'user_ash',
            username: 'ash',
            displayUsername: 'Ash',
            name: 'Ash Ketchum',
            avatar: {
                oauthImage: null,
                avatarCardId: null,
                avatarImageKey: null,
                avatarCrop: null
            },
            socialHandles: {
                discord: 'ash_tcg',
                reddit: 'ash_trades'
            }
        },
        binder: {
            id: 'binder_1',
            name: '151 Trade Binder',
            slug: 'trade-binder',
            description: 'Open to trades and sales',
            visibility: BinderVisibility.PUBLIC,
            cols: 3,
            rows: 3,
            color: 'fire',
            hidePrices: false,
            coverCardId: null,
            coverImageKey: null,
            coverCrop: null,
            ogImageKey: null,
            createdAt: '2026-05-01T00:00:00.000Z',
            updatedAt: '2026-05-02T00:00:00.000Z'
        },
        summary: {
            totalSlots: 2,
            ownedCount: 1,
            chaseCount: 1,
            completionPercent: 50,
            totalMarketValue: 350,
            unpricedGradedCount: 0
        },
        previewCards: [
            {
                id: 'slot_1',
                cardId: 'sv3pt5-199',
                cardName: 'Charizard ex',
                imageKey: 'cards/sv3pt5-199',
                isChase: false
            },
            {
                id: 'slot_2',
                cardId: 'base1-2',
                cardName: 'Blastoise',
                imageKey: 'cards/base1-2',
                isChase: true
            }
        ],
        slots: [
            {
                id: 'slot_1',
                slotIndex: 0,
                isChase: false,
                collectionEntryId: 'ce_1',
                cardId: 'sv3pt5-199',
                cardName: 'Charizard ex',
                setId: 'sv3pt5',
                setName: '151',
                cardNumber: '199',
                printedTotal: 165,
                imageKey: 'cards/sv3pt5-199',
                variant: CardVariant.Holo,
                condition: CardCondition.graded,
                gradingCompany: GradingCompany.PSA,
                grade: '10',
                tradeStatus: TradeStatus.FOR_TRADE_OR_SALE,
                askingPrice: 420,
                tradeNote: 'Prefer raw SIRs',
                marketPrice: 350,
                acquiredAt: '2026-04-01T00:00:00.000Z',
                note: 'Clean case, no scratches'
            },
            {
                id: 'slot_2',
                slotIndex: 1,
                isChase: true,
                collectionEntryId: null,
                cardId: 'base1-2',
                cardName: 'Blastoise',
                setId: 'base1',
                setName: 'Base Set',
                cardNumber: '2',
                printedTotal: 102,
                imageKey: 'cards/base1-2',
                variant: CardVariant.Holo,
                condition: CardCondition.nearMint,
                gradingCompany: null,
                grade: null,
                tradeStatus: TradeStatus.NONE,
                askingPrice: null,
                tradeNote: null,
                marketPrice: null,
                acquiredAt: null,
                note: 'Looking for clean holo'
            }
        ],
        ...overrides
    };
}

describe('PublicBinderViewer', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockSession.mockReturnValue({ data: null });
        useCollectionStore.setState({
            userId: null,
            entries: [],
            status: 'idle'
        });
        useWishlistStore.setState({
            userId: null,
            items: [],
            status: 'idle'
        });
        Object.defineProperty(window, 'matchMedia', {
            writable: true,
            value: vi.fn().mockImplementation((query: string) => ({
                matches: true,
                media: query,
                onchange: null,
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
                addListener: vi.fn(),
                removeListener: vi.fn(),
                dispatchEvent: vi.fn()
            }))
        });
    });

    afterEach(() => {
        cleanup();
    });

    it('opens directly on Page 1 spread with creator attribution (by @Ash) and flips to Page 0 Cover', () => {
        render(<PublicBinderViewer data={makePublicBinderData()} />);

        expect(screen.getByRole('heading', { name: '151 Trade Binder' })).toBeTruthy();
        expect(screen.getByRole('link', { name: /by @Ash/i }).getAttribute('href')).toBe('/u/ash');
        expect(screen.getByTestId('public-binder-page-grid-0')).toBeTruthy();

        // Flip to Page 0 Closed Cover via Cover button
        fireEvent.click(screen.getAllByRole('button', { name: /^Cover$/i })[0]);
        expect(screen.getByRole('button', { name: /Open binder/i })).toBeTruthy();

        // Clicking "Open binder" flips back to Page 1 spread
        fireEvent.click(screen.getByRole('button', { name: /Open binder/i }));
        expect(screen.getByTestId('public-binder-page-grid-0')).toBeTruthy();

        // Signed-out "Sign in to fork" preserves return-to-origin ?next=
        const signInLink = screen.getByRole('link', { name: /Sign in to fork/i });
        expect(signInLink.getAttribute('href')).toBe('/sign-in?next=%2Fu%2Fash%2Ftrade-binder');
    });

    it('opens CollectionEntryDetailModal on pocket tap and respects hidePrices (hides market value, keeps Asking Price)', () => {
        const data = makePublicBinderData();
        data.binder.hidePrices = true;
        data.summary.totalMarketValue = null;
        data.slots[0].marketPrice = null;

        render(<PublicBinderViewer data={data} />);

        fireEvent.click(screen.getByTestId('public-binder-pocket-0'));
        expect(screen.getByRole('dialog')).toBeTruthy();
        expect(screen.getByText(/Asking \/ Trade value/i)).toBeTruthy();
        expect(screen.getByText(/\$420\.00/)).toBeTruthy();
        expect(screen.queryByText(/Market value/i)).toBeNull();
        expect(screen.getByText(/Clean case, no scratches/i)).toBeTruthy();
        expect(screen.getByText(/Prefer raw SIRs/i)).toBeTruthy();
        expect(screen.getByText(/ash_tcg/i)).toBeTruthy();
    });

    it('computes bidirectional zero-query Trade Match for signed-in visitors and supports compact Grid scanning', () => {
        mockSession.mockReturnValue({ data: { user: { id: 'viewer_misty' } } });
        useWishlistStore.setState({
            userId: 'viewer_misty',
            status: 'ready_from_cache',
            items: [
                {
                    id: 'vw_1',
                    userId: 'viewer_misty',
                    cardId: 'sv3pt5-199',
                    desiredVariant: CardVariant.Holo,
                    desiredCondition: CardCondition.graded,
                    desiredGradingCompany: GradingCompany.PSA,
                    desiredGrade: '10',
                    intent: 'WANT_TO_TRADE',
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
            userId: 'viewer_misty',
            status: 'ready_from_cache',
            entries: [
                {
                    id: 'vc_1',
                    userId: 'viewer_misty',
                    cardId: 'base1-2',
                    purchasePrice: 50,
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

        render(<PublicBinderViewer data={makePublicBinderData()} />);

        expect(
            screen.getByText(/@Ash has 1 card from your Wishlist marked For Trade \/ Sale\./i)
        ).toBeTruthy();
        expect(
            screen.getByText(
                /You have 1 card marked For Trade \/ Sale for a Chase Slot in this binder\./i
            )
        ).toBeTruthy();

        // Switch to Compact Grid view
        fireEvent.click(screen.getByRole('button', { name: /^Grid$/i }));
        expect(screen.getByTestId('public-binder-compact-grid')).toBeTruthy();
        expect(screen.getByText('Charizard ex')).toBeTruthy();
        expect(screen.getByText('Blastoise')).toBeTruthy();
    });

    it('does not show Trade Match banner when viewer only owns matching Chase cards in Personal Collection (NONE)', () => {
        mockSession.mockReturnValue({ data: { user: { id: 'viewer_misty' } } });
        useCollectionStore.setState({
            userId: 'viewer_misty',
            status: 'ready_from_cache',
            entries: [
                {
                    id: 'vc_personal',
                    userId: 'viewer_misty',
                    cardId: 'base1-2',
                    purchasePrice: 50,
                    variant: CardVariant.Holo,
                    condition: CardCondition.nearMint,
                    gradingCompany: null,
                    grade: null,
                    certNumber: null,
                    customMarketValue: null,
                    tradeStatus: TradeStatus.NONE,
                    askingPrice: null,
                    tradeNote: null,
                    tradeHighlightRank: null,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                    deletedAt: null
                }
            ]
        });

        render(<PublicBinderViewer data={makePublicBinderData()} />);
        expect(screen.queryByRole('region', { name: /Trade Match/i })).toBeNull();
    });

    it('lets signed-in visitors fork the public binder (Public default with Private toggle)', async () => {
        mockSession.mockReturnValue({ data: { user: { id: 'viewer_misty' } } });
        useBinderStore.setState({ initialize: vi.fn(async () => {}) } as never);
        mockForkMutate.mockResolvedValue({
            binder: { id: 'new_b1', name: 'My 151 Chase' },
            entryCount: 2
        });

        render(<PublicBinderViewer data={makePublicBinderData()} />);

        // Open Fork dialog directly via Copy / Fork menu trigger + item
        const forkTrigger = screen.getByRole('button', { name: /Copy \/ Fork/i });
        fireEvent.pointerDown(forkTrigger);
        fireEvent.click(forkTrigger);

        const forkItem = await screen.findByText(/Fork as Chase Binder/i);
        fireEvent.click(forkItem);

        // Public is selected by default
        expect(screen.getByRole('button', { name: /^Public$/i }).getAttribute('aria-pressed')).toBe(
            'true'
        );

        const nameInput = await screen.findByLabelText(/New binder name/i);
        fireEvent.change(nameInput, { target: { value: 'My 151 Chase' } });
        fireEvent.click(screen.getByRole('button', { name: /^Fork binder$/i }));

        await waitFor(() => {
            expect(mockForkMutate).toHaveBeenCalledWith({
                username: 'ash',
                binderSlug: 'trade-binder',
                name: 'My 151 Chase',
                visibility: BinderVisibility.PUBLIC
            });
        });
        expect(mockPush).toHaveBeenCalledWith('/binders/new_b1');
    });

    it('opens confirmation dialog for Add unowned cards to Wishlist, skips owned by default, and allows including owned', async () => {
        mockSession.mockReturnValue({ data: { user: { id: 'viewer_misty' } } });
        useWishlistStore.setState({
            userId: 'viewer_misty',
            items: [],
            status: 'ready_from_cache',
            initialize: vi.fn(async () => {})
        } as never);
        // Viewer already owns Charizard ex (sv3pt5-199), does NOT own Blastoise (base1-2)
        useCollectionStore.setState({
            userId: 'viewer_misty',
            status: 'ready_from_cache',
            entries: [
                {
                    id: 'vc_owned',
                    userId: 'viewer_misty',
                    cardId: 'sv3pt5-199',
                    purchasePrice: 200,
                    variant: CardVariant.Holo,
                    condition: CardCondition.nearMint,
                    gradingCompany: null,
                    grade: null,
                    certNumber: null,
                    customMarketValue: null,
                    tradeStatus: TradeStatus.NONE,
                    askingPrice: null,
                    tradeNote: null,
                    tradeHighlightRank: null,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                    deletedAt: null
                }
            ]
        });
        mockImportWishlistMutate.mockResolvedValue({
            addedCount: 1,
            skippedOwnedCount: 1,
            skippedWishlistedCount: 0,
            skippedCount: 1
        });

        render(<PublicBinderViewer data={makePublicBinderData()} />);

        const menuTrigger = screen.getByRole('button', { name: /Copy \/ Fork/i });
        fireEvent.pointerDown(menuTrigger);
        fireEvent.click(menuTrigger);

        const wishlistItem = await screen.findByText(/Add unowned cards to Wishlist/i);
        fireEvent.click(wishlistItem);

        // Confirmation dialog opens instead of immediately mutating
        expect(mockImportWishlistMutate).not.toHaveBeenCalled();
        expect(await screen.findByText(/Already in your collection \(skipped\)/i)).toBeTruthy();
        expect(screen.getByRole('button', { name: /^Add 1 card$/i })).toBeTruthy();

        // Toggling "Also include cards I already own" updates button to Add 2 cards
        const includeCheckbox = screen.getByRole('checkbox', {
            name: /Also include cards I already own/i
        });
        fireEvent.click(includeCheckbox);
        expect(screen.getByRole('button', { name: /^Add 2 cards$/i })).toBeTruthy();

        // Uncheck back to default unowned-only and confirm
        fireEvent.click(includeCheckbox);
        fireEvent.click(screen.getByRole('button', { name: /^Add 1 card$/i }));

        await waitFor(() => {
            expect(mockImportWishlistMutate).toHaveBeenCalledWith({
                username: 'ash',
                binderSlug: 'trade-binder',
                includeOwned: false
            });
        });
    });
});

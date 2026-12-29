import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { VirtuosoGridMockContext } from 'react-virtuoso';
import { TooltipProvider } from '@/src/components/ui/tooltip';
import {
    BinderVisibility,
    CardCondition,
    CardVariant,
    TradeStatus
} from '@/prisma/generated/enums';
import { BindersHubView } from '@/src/app/dashboard/binders/_components/BindersHubView';
import { BinderResizeModal } from '../BinderResizeModal';
import { BinderFormModal } from '../BinderFormModal';
import { useProfileStore } from '@/src/lib/store/profileStore';

vi.mock('idb-keyval', () => ({
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue(undefined),
    del: vi.fn().mockResolvedValue(undefined)
}));

const mockInitializeBinders = vi.fn();
const mockCreateBinder = vi.fn();
const mockUpdateBinder = vi.fn();
const mockResizeBinder = vi.fn();
const mockRouterPush = vi.fn();

let mockBinders: Array<Record<string, unknown>> = [];
let mockBinderEntries: Array<Record<string, unknown>> = [];
let mockBinderStatus = 'ready_from_network';
let mockCollectionEntries: Array<Record<string, unknown>> = [];
let mockExtraCoverCards: Array<{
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
let mockExtraCoverNames: string[] = [];

vi.mock('@/src/providers/SessionProvider', () => ({
    useAuthSession: () => ({ data: { user: { id: 'user_1' } }, isPending: false })
}));

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: mockRouterPush })
}));

vi.mock('@/src/lib/store/binderStore', () => ({
    useBinderStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            binders: mockBinders,
            entries: mockBinderEntries,
            status: mockBinderStatus,
            initialize: mockInitializeBinders,
            createBinder: mockCreateBinder,
            updateBinder: mockUpdateBinder,
            deleteBinder: vi.fn(),
            resizeBinder: mockResizeBinder
        })
}));

vi.mock('@/src/lib/store/collectionStore', () => ({
    useCollectionStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            entries: mockCollectionEntries
        })
}));

vi.mock('@/src/lib/store/cardStore', () => ({
    useCardStore: (selector: (s: Record<string, unknown>) => unknown) => {
        const cardMap = new Map([
            [
                'sv3-223',
                {
                    id: 'sv3-223',
                    n: 0,
                    s: 0,
                    num: '223',
                    img: 'cards/sv3-223',
                    hasNormal: false,
                    hasHolo: true,
                    hasReverse: false,
                    hasFirstEdition: false
                }
            ],
            [
                'sv8pt5-161',
                {
                    id: 'sv8pt5-161',
                    n: 1,
                    s: 1,
                    num: '161',
                    img: 'cards/sv8pt5-161',
                    hasNormal: false,
                    hasHolo: true,
                    hasReverse: false,
                    hasFirstEdition: false
                }
            ]
        ]);
        for (const extra of mockExtraCoverCards) {
            cardMap.set(extra.id, extra);
        }
        return selector({
            cardMap,
            names: ['Charizard ex', 'Umbreon ex', ...mockExtraCoverNames],
            sets: [
                { id: 'sv3', name: 'Obsidian Flames', printedTotal: 197, releaseDate: '2023-08-11' },
                {
                    id: 'sv8pt5',
                    name: 'Prismatic Evolutions',
                    printedTotal: 131,
                    releaseDate: '2025-01-17'
                }
            ]
        });
    }
}));

vi.mock('@/src/lib/store/marketStore', () => ({
    useMarketStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            prices: {
                'sv3-223': { tcgHolo: 60 },
                'sv8pt5-161': { tcgHolo: 140 }
            }
        })
}));

vi.mock('@/src/lib/store/currencyStore', () => ({
    useFormatPrice: () => (usd: number) => `$${usd.toFixed(2)}`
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

describe('BindersHubView & BinderFormModal (BDD)', () => {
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

        vi.clearAllMocks();
        mockBinders = [];
        mockBinderEntries = [];
        mockBinderStatus = 'ready_from_network';
        mockCollectionEntries = [];
        mockExtraCoverCards = [];
        mockExtraCoverNames = [];
        mockCreateBinder.mockResolvedValue({
            id: 'b_new',
            name: 'Trade Binder',
            slug: 'trade-binder',
            cols: 4,
            rows: 3
        });
        mockResizeBinder.mockResolvedValue(undefined);
    });

    it('Given 0 binders, When creating a binder, Then 4x3 and Public are defaults and createBinder receives selected fields', async () => {
        render(
            <TooltipProvider>
                <BindersHubView />
            </TooltipProvider>
        );

        expect(screen.getByText(/No binders yet/i)).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: /Create binder/i }));

        // Verify 4x3 preset and Public visibility are active by default
        const fourByThree = await screen.findByRole('button', { name: /4×3/i });
        expect(fourByThree.getAttribute('aria-pressed')).toBe('true');
        expect(screen.getByRole('button', { name: /^Public$/i }).getAttribute('aria-pressed')).toBe(
            'true'
        );

        fireEvent.change(screen.getByLabelText(/Binder name/i), {
            target: { value: 'Trade Binder' }
        });
        fireEvent.click(screen.getByRole('button', { name: /Fire/i }));

        fireEvent.click(screen.getByRole('button', { name: /Create binder$/i }));

        await waitFor(() => {
            expect(mockCreateBinder).toHaveBeenCalledWith(
                expect.objectContaining({
                    name: 'Trade Binder',
                    cols: 4,
                    rows: 3,
                    color: 'fire',
                    visibility: BinderVisibility.PUBLIC
                })
            );
            expect(mockRouterPush).toHaveBeenCalledWith('/dashboard/binders/b_new');
        });
    });

    it('Given a binder with 3 owned cards and 1 chase slot, Then hub cover card shows count, completion %, and market value', () => {
        mockBinders = [
            {
                id: 'b_1',
                userId: 'user_1',
                name: 'Grail Binder',
                slug: 'grail-binder',
                description: 'Favorites',
                visibility: BinderVisibility.PUBLIC,
                cols: 4,
                rows: 3,
                hidePrices: false,
                color: 'fire',
                coverCardId: null,
                coverCrop: null,
                createdAt: new Date('2026-12-27T12:00:00Z'),
                updatedAt: new Date('2026-12-27T12:00:00Z'),
                deletedAt: null
            }
        ];
        mockCollectionEntries = [
            {
                id: 'c1',
                cardId: 'sv3-223',
                variant: CardVariant.Holo,
                condition: CardCondition.nearMint,
                purchasePrice: 40,
                tradeStatus: TradeStatus.NONE
            },
            {
                id: 'c2',
                cardId: 'sv3-223',
                variant: CardVariant.Holo,
                condition: CardCondition.nearMint,
                purchasePrice: 40,
                tradeStatus: TradeStatus.NONE
            },
            {
                id: 'c3',
                cardId: 'sv8pt5-161',
                variant: CardVariant.Holo,
                condition: CardCondition.nearMint,
                purchasePrice: 120,
                tradeStatus: TradeStatus.FOR_SALE
            }
        ];
        mockBinderEntries = [
            {
                id: 'be0',
                binderId: 'b_1',
                slotIndex: 0,
                collectionEntryId: 'c1',
                cardId: null,
                desiredVariant: null,
                desiredCondition: null,
                desiredGradingCompany: null,
                desiredGrade: null,
                note: null
            },
            {
                id: 'be1',
                binderId: 'b_1',
                slotIndex: 1,
                collectionEntryId: 'c2',
                cardId: null,
                desiredVariant: null,
                desiredCondition: null,
                desiredGradingCompany: null,
                desiredGrade: null,
                note: null
            },
            {
                id: 'be2',
                binderId: 'b_1',
                slotIndex: 2,
                collectionEntryId: 'c3',
                cardId: null,
                desiredVariant: null,
                desiredCondition: null,
                desiredGradingCompany: null,
                desiredGrade: null,
                note: null
            },
            {
                id: 'be3',
                binderId: 'b_1',
                slotIndex: 3,
                collectionEntryId: null,
                cardId: 'sv8pt5-161',
                desiredVariant: CardVariant.Holo,
                desiredCondition: null,
                desiredGradingCompany: null,
                desiredGrade: null,
                note: null
            }
        ];

        render(
            <TooltipProvider>
                <BindersHubView />
            </TooltipProvider>
        );

        const link = screen.getByRole('link', { name: /Grail Binder/i });
        expect(link.getAttribute('href')).toBe('/dashboard/binders/b_1');
        expect(screen.getByText(/Created Dec 27, 2026/i)).toBeTruthy();
        expect(screen.getByText(/4 cards/i)).toBeTruthy();
        expect(screen.getByText(/75%/i)).toBeTruthy();
        expect(screen.getByText('$260.00')).toBeTruthy(); // 60 + 60 + 140

        // Matches Cards page 2-up mobile -> 6-up xl grid density
        const article = link.closest('article');
        expect(article?.parentElement?.className ?? '').toContain('grid-cols-2');
        expect(article?.parentElement?.className ?? '').toContain('xl:grid-cols-6');
    });

    it('Given hidePrices is true, Then hub card leaves price area blank without "Prices hidden" text', () => {
        mockBinders = [
            {
                id: 'b_hidden',
                userId: 'user_1',
                name: 'Private Vault',
                slug: 'private-vault',
                description: null,
                visibility: BinderVisibility.PRIVATE,
                cols: 4,
                rows: 3,
                hidePrices: true,
                color: 'slate',
                coverCardId: null,
                coverCrop: null,
                createdAt: new Date(),
                updatedAt: new Date(),
                deletedAt: null
            }
        ];
        mockCollectionEntries = [
            {
                id: 'c1',
                cardId: 'sv3-223',
                variant: CardVariant.Holo,
                condition: CardCondition.nearMint,
                purchasePrice: 40,
                tradeStatus: TradeStatus.NONE
            }
        ];
        mockBinderEntries = [
            {
                id: 'be0',
                binderId: 'b_hidden',
                slotIndex: 0,
                collectionEntryId: 'c1',
                cardId: null,
                desiredVariant: null,
                desiredCondition: null,
                desiredGradingCompany: null,
                desiredGrade: null,
                note: null
            }
        ];

        render(
            <TooltipProvider>
                <BindersHubView />
            </TooltipProvider>
        );

        expect(screen.queryByText(/Prices hidden/i)).toBeNull();
        expect(screen.queryByText('$60.00')).toBeNull();
        expect(screen.getByText(/1 card/i)).toBeTruthy();
    });

    it('Given a custom cover card, When adjusting Rotate/Pan/Zoom via live number inputs, Then createBinder receives coverCrop with rotate', async () => {
        render(
            <VirtuosoGridMockContext.Provider
                value={{ viewportHeight: 400, viewportWidth: 400, itemHeight: 100, itemWidth: 90 }}
            >
                <TooltipProvider>
                    <BindersHubView />
                </TooltipProvider>
            </VirtuosoGridMockContext.Provider>
        );

        fireEvent.click(screen.getByRole('button', { name: /Create binder/i }));
        fireEvent.change(await screen.findByLabelText(/Binder name/i), {
            target: { value: 'Tilted Cover Binder' }
        });

        const coverToggle = screen.getByRole('button', { name: /Custom cover card/i });
        expect(coverToggle.getAttribute('aria-expanded')).toBe('false');
        fireEvent.click(coverToggle);

        fireEvent.change(screen.getByPlaceholderText(/Search card art for cover/i), {
            target: { value: 'Umbreon' }
        });
        fireEvent.click(await screen.findByRole('button', { name: /Umbreon ex/i }));

        fireEvent.change(screen.getByLabelText(/Pan X value/i), { target: { value: '35' } });
        fireEvent.change(screen.getByLabelText(/Pan Y value/i), { target: { value: '65' } });
        fireEvent.change(screen.getByLabelText(/Zoom value/i), { target: { value: '1.8' } });
        fireEvent.change(screen.getByLabelText(/Rotate value/i), { target: { value: '-45' } });

        expect((screen.getByLabelText(/Rotate slider/i) as HTMLInputElement).value).toBe('-45');

        fireEvent.click(screen.getByRole('button', { name: /Create binder$/i }));

        await waitFor(() => {
            expect(mockCreateBinder).toHaveBeenCalledWith(
                expect.objectContaining({
                    name: 'Tilted Cover Binder',
                    coverCardId: 'sv8pt5-161',
                    coverCrop: { x: 35, y: 65, zoom: 1.8, rotate: -45 }
                })
            );
        });
    });

    it('Given edit settings modal, When downsizing losslessly then Save saves and resizes directly without confirmation modal', async () => {
        mockBinders = [
            {
                id: 'b_lossless',
                userId: 'user_1',
                name: 'Lossless Binder',
                slug: 'lossless-binder',
                description: null,
                visibility: BinderVisibility.PRIVATE,
                cols: 4,
                rows: 3,
                hidePrices: false,
                color: 'slate',
                coverCardId: null,
                coverCrop: null,
                createdAt: new Date(),
                updatedAt: new Date(),
                deletedAt: null
            }
        ];
        mockBinderEntries = [
            {
                id: 'be0',
                binderId: 'b_lossless',
                slotIndex: 0,
                collectionEntryId: null,
                cardId: 'sv3-223',
                desiredVariant: null,
                desiredCondition: null,
                desiredGradingCompany: null,
                desiredGrade: null,
                note: null
            }
        ];

        render(
            <TooltipProvider>
                <BindersHubView />
            </TooltipProvider>
        );

        fireEvent.click(screen.getByRole('button', { name: /Edit Lossless Binder settings/i }));
        fireEvent.click(await screen.findByRole('button', { name: /3×3/i }));
        expect(screen.getByText(/Outer pockets are empty/i)).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: /Save changes/i }));

        await waitFor(() => {
            expect(mockUpdateBinder).toHaveBeenCalledWith(
                'b_lossless',
                expect.objectContaining({ name: 'Lossless Binder' })
            );
            expect(mockResizeBinder).toHaveBeenCalledWith('b_lossless', 3, 3, 'keep_pages');
        });
        expect(screen.queryByRole('radiogroup', { name: 'Resize mode' })).toBeNull();
    });

    it('Given edit settings modal with clipped card, When downsizing to 3x3 and saving, Then BinderResizeModal opens after settings close', async () => {
        mockBinders = [
            {
                id: 'b_clip',
                userId: 'user_1',
                name: 'Clipped Binder',
                slug: 'clipped-binder',
                description: null,
                visibility: BinderVisibility.PRIVATE,
                cols: 4,
                rows: 3,
                hidePrices: false,
                color: 'water',
                coverCardId: null,
                coverCrop: null,
                createdAt: new Date(),
                updatedAt: new Date(),
                deletedAt: null
            }
        ];
        mockBinderEntries = [
            {
                id: 'be3',
                binderId: 'b_clip',
                slotIndex: 3, // row 0, col 3 -> clipped in 3x3
                collectionEntryId: null,
                cardId: 'sv3-223',
                desiredVariant: null,
                desiredCondition: null,
                desiredGradingCompany: null,
                desiredGrade: null,
                note: null
            }
        ];

        render(
            <TooltipProvider>
                <BindersHubView />
            </TooltipProvider>
        );

        fireEvent.click(screen.getByRole('button', { name: /Edit Clipped Binder settings/i }));
        fireEvent.click(await screen.findByRole('button', { name: /3×3/i }));
        expect(screen.getByText(/1 card sits in removed/i)).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: /Save changes/i }));

        // Settings dialog hands off to BinderResizeModal without overlapping dialogs
        expect(await screen.findByRole('radiogroup', { name: 'Resize mode' })).toBeTruthy();
        expect(screen.getAllByRole('dialog')).toHaveLength(1);

        fireEvent.click(screen.getByRole('radio', { name: /Compact slots/i }));
        fireEvent.click(screen.getByRole('button', { name: /Resize & reflow/i }));

        await waitFor(() => {
            expect(mockResizeBinder).toHaveBeenCalledWith('b_clip', 3, 3, 'compact');
        });
    });

    it('filters custom cover art by set using uFuzzy without requiring text and virtualizes past 16 via VirtuosoGrid', async () => {
        mockExtraCoverNames = Array.from({ length: 28 }, (_, i) => `Pikachu Cover ${i + 1}`);
        mockExtraCoverCards = Array.from({ length: 28 }, (_, i) => ({
            id: `sv8pt5-pika-${i + 1}`,
            n: 2 + i,
            s: 1,
            num: String(i + 1),
            img: `cards/sv8pt5-pika-${i + 1}`,
            hasNormal: true,
            hasHolo: false,
            hasReverse: false,
            hasFirstEdition: false
        }));

        render(
            <VirtuosoGridMockContext.Provider
                value={{ viewportHeight: 2000, viewportWidth: 400, itemHeight: 100, itemWidth: 90 }}
            >
                <TooltipProvider>
                    <BindersHubView />
                </TooltipProvider>
            </VirtuosoGridMockContext.Provider>
        );

        fireEvent.click(screen.getByRole('button', { name: /Create binder/i }));

        fireEvent.click(await screen.findByRole('button', { name: /Custom cover card/i }));

        // Pick "Prismatic Evolutions" via uFuzzy typo ("prismtic") without needing card text search
        fireEvent.click(
            await screen.findByRole('combobox', { name: /Filter cover cards by set/i })
        );
        fireEvent.change(await screen.findByLabelText(/Search sets/i), {
            target: { value: 'prismtic' }
        });
        fireEvent.click(await screen.findByRole('option', { name: /Prismatic Evolutions/i }));

        // 1 Umbreon ex + 28 Pikachus = 29 cards in Prismatic Evolutions (uncapped past old 16 limit)
        expect(screen.getByText('29 cards')).toBeTruthy();
        expect(
            screen.getByRole('button', {
                name: /Select Umbreon ex \(Prismatic Evolutions\) as cover/i
            })
        ).toBeTruthy();
        expect(screen.getByRole('button', { name: /Select Pikachu Cover 28/i })).toBeTruthy();
    });

    it('shows quick Share button on public hub cards (hiding it on private binders) and copies public link', async () => {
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

        mockBinders = [
            {
                id: 'b_pub',
                userId: 'user_1',
                name: 'Public Trade',
                slug: 'public-trade',
                description: null,
                visibility: BinderVisibility.PUBLIC,
                cols: 4,
                rows: 3,
                hidePrices: false,
                color: 'fire',
                coverCardId: null,
                coverCrop: null,
                createdAt: new Date(),
                updatedAt: new Date(),
                deletedAt: null
            },
            {
                id: 'b_priv',
                userId: 'user_1',
                name: 'Private Vault',
                slug: 'private-vault',
                description: null,
                visibility: BinderVisibility.PRIVATE,
                cols: 4,
                rows: 3,
                hidePrices: false,
                color: 'slate',
                coverCardId: null,
                coverCrop: null,
                createdAt: new Date(),
                updatedAt: new Date(),
                deletedAt: null
            }
        ];

        try {
            render(
                <TooltipProvider>
                    <BindersHubView />
                </TooltipProvider>
            );

            const shareBtn = screen.getByRole('button', { name: /Share Public Trade/i });
            expect(screen.queryByRole('button', { name: /Share Private Vault/i })).toBeNull();

            fireEvent.click(shareBtn);
            await waitFor(() => {
                expect(writeText).toHaveBeenCalledWith(
                    expect.stringContaining('/u/misty/public-trade')
                );
            });
        } finally {
            useProfileStore.setState({ profile: null });
            fetchSpy.mockRestore();
        }
    });
});

describe('BinderResizeModal (BDD)', () => {
    afterEach(() => {
        cleanup();
    });

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('Case 1 (Upsize 3x3 -> 4x3): prompts user with Keep pages intact default and submits keep_pages', async () => {
        const onConfirm = vi.fn();
        render(
            <BinderResizeModal
                isOpen
                onClose={vi.fn()}
                binderName='Trade Binder'
                oldCols={3}
                oldRows={3}
                newCols={4}
                newRows={3}
                entries={[{ id: 'be0', slotIndex: 0 }]}
                onConfirm={onConfirm}
            />
        );

        expect(screen.getByText(/Keep pages intact/i)).toBeTruthy();
        expect(screen.getByText(/Reflow cards/i)).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: /Resize binder/i }));

        await waitFor(() => {
            expect(onConfirm).toHaveBeenCalledWith('keep_pages');
        });
    });

    it('Case 3 (Downsize 4x3 -> 3x3 with clipped card at col 4): warns about reflow and submits compact or reflow', async () => {
        const onConfirm = vi.fn();
        render(
            <BinderResizeModal
                isOpen
                onClose={vi.fn()}
                binderName='Trade Binder'
                oldCols={4}
                oldRows={3}
                newCols={3}
                newRows={3}
                entries={[{ id: 'be3', slotIndex: 3 }]} // row 0, col 3 -> clipped!
                onConfirm={onConfirm}
            />
        );

        expect(screen.getByText(/1 card sits in removed/i)).toBeTruthy();

        fireEvent.click(screen.getByRole('radio', { name: /Compact slots/i }));
        fireEvent.click(screen.getByRole('button', { name: /Resize & reflow/i }));

        await waitFor(() => {
            expect(onConfirm).toHaveBeenCalledWith('compact');
        });
    });

    it('supports ArrowDown and ArrowUp keyboard navigation with roving tabIndex across resize mode radios', () => {
        render(
            <BinderResizeModal
                isOpen
                onClose={vi.fn()}
                binderName='Trade Binder'
                oldCols={3}
                oldRows={3}
                newCols={4}
                newRows={3}
                entries={[{ id: 'be0', slotIndex: 0 }]}
                onConfirm={vi.fn()}
            />
        );

        const keepRadio = screen.getByRole('radio', { name: /Keep pages intact/i });
        const reflowRadio = screen.getByRole('radio', { name: /Reflow cards/i });

        expect(keepRadio.getAttribute('aria-checked')).toBe('true');
        expect(keepRadio.getAttribute('tabindex')).toBe('0');
        expect(reflowRadio.getAttribute('tabindex')).toBe('-1');

        fireEvent.keyDown(keepRadio, { key: 'ArrowDown' });
        expect(reflowRadio.getAttribute('aria-checked')).toBe('true');
        expect(reflowRadio.getAttribute('tabindex')).toBe('0');
        expect(keepRadio.getAttribute('tabindex')).toBe('-1');
        expect(document.activeElement).toBe(reflowRadio);

        fireEvent.keyDown(reflowRadio, { key: 'ArrowUp' });
        expect(keepRadio.getAttribute('aria-checked')).toBe('true');
        expect(document.activeElement).toBe(keepRadio);
    });

    it('opens ClaimUsernameModal when an OAuth user without @username toggles a binder to Public', async () => {
        useProfileStore.setState({
            profile: {
                id: 'user_1',
                name: 'OAuth User',
                image: null,
                username: null,
                displayUsername: null,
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
            render(<BinderFormModal isOpen onClose={vi.fn()} />);
            expect(
                screen.getByRole('button', { name: /^Private$/i }).getAttribute('aria-pressed')
            ).toBe('true');
            fireEvent.click(screen.getByRole('button', { name: /^Public$/i }));
            await waitFor(() => {
                expect(screen.getByText(/Claim a @username to publish/i)).toBeTruthy();
            });
        } finally {
            useProfileStore.setState({ profile: null });
        }
    });
});

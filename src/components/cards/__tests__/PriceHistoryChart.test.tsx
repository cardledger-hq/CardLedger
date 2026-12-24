import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { PriceHistoryChart } from '../PriceHistoryChart';
import { useCardHistory } from '@/hooks/useCardHistory';
import { useCardStore } from '@/src/lib/store/cardStore';
import { useHistoryStore } from '@/src/lib/store/historyStore';
import type { PriceHistoryDataPoint } from '@/src/shared-types/price-api';

vi.mock('idb-keyval', () => ({
    get: vi.fn().mockResolvedValue(undefined),
    set: vi.fn().mockResolvedValue(undefined),
    del: vi.fn().mockResolvedValue(undefined),
    setMany: vi.fn().mockResolvedValue(undefined)
}));

vi.mock('@/hooks/useCardHistory', () => ({
    useCardHistory: vi.fn()
}));

vi.mock('next-themes', () => ({
    useTheme: () => ({ resolvedTheme: 'light' })
}));

vi.mock('chart.js', () => {
    const ChartMock = vi.fn().mockImplementation(() => ({
        data: { labels: [], datasets: [] },
        options: {},
        update: vi.fn(),
        destroy: vi.fn()
    }));
    (ChartMock as unknown as { register: ReturnType<typeof vi.fn> }).register = vi.fn();
    return {
        Chart: ChartMock,
        LineController: {},
        LineElement: {},
        PointElement: {},
        LinearScale: {},
        TimeScale: {},
        Filler: {},
        Tooltip: {},
        Legend: {}
    };
});

vi.mock('chartjs-adapter-date-fns', () => ({}));

const mockedUseCardHistory = vi.mocked(useCardHistory);

function getActiveButtons(container: HTMLElement): string[] {
    return Array.from(container.querySelectorAll('button'))
        .filter((btn) => btn.className.includes('bg-primary'))
        .map((btn) => btn.textContent?.trim() ?? '');
}

function getDisabledButtons(container: HTMLElement): string[] {
    return Array.from(container.querySelectorAll('button'))
        .filter((btn) => btn.disabled)
        .map((btn) => btn.textContent?.trim() ?? '');
}

function makeHistory(startDate: string, endDate: string): PriceHistoryDataPoint[] {
    return [
        {
            timestamp: startDate,
            tcgNearMint: 10,
            tcgNormal: 10,
            tcgHolo: null,
            tcgReverse: null,
            tcgFirstEdition: null
        },
        {
            timestamp: endDate,
            tcgNearMint: 12,
            tcgNormal: 12,
            tcgHolo: null,
            tcgReverse: null,
            tcgFirstEdition: null
        }
    ];
}

describe('PriceHistoryChart default time range', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-24T12:00:00Z'));
        useCardStore.setState({ cardMap: new Map(), sets: [] });
        useHistoryStore.setState({
            index: { version: 'test', dates: ['2025-10-01', '2026-12-24'], offsets: {} }
        });
    });

    afterEach(() => {
        cleanup();
        vi.useRealTimers();
        vi.clearAllMocks();
    });

    it('renders neutral SSR range bar with bounded buttons disabled to avoid ISR hydration mismatch', () => {
        mockedUseCardHistory.mockReturnValue({ data: null, loading: true });

        const html = renderToString(
            <PriceHistoryChart cardId='sv-new-001' releaseDate='2026-11-10' />
        );

        expect(html).not.toContain('bg-primary');
        const wrapper = document.createElement('div');
        wrapper.innerHTML = html;
        expect(getDisabledButtons(wrapper)).toEqual(['1M', '3M', '6M', '1Y', 'YTD']);
    });

    it('matches active and disabled buttons between loading and loaded states on newer cards', () => {
        mockedUseCardHistory.mockReturnValue({ data: null, loading: true });

        const { container, rerender } = render(
            <PriceHistoryChart cardId='sv-new-001' releaseDate='2026-11-10' />
        );
        expect(getActiveButtons(container)).toEqual(['1M']);
        expect(getDisabledButtons(container)).toEqual(['3M', '6M', '1Y', 'YTD']);

        // History finishes loading with ~45 days of data — button bar stays identical
        mockedUseCardHistory.mockReturnValue({
            data: makeHistory('2026-11-10', '2026-12-24'),
            loading: false
        });
        rerender(<PriceHistoryChart cardId='sv-new-001' releaseDate='2026-11-10' />);
        expect(getActiveButtons(container)).toEqual(['1M']);
        expect(getDisabledButtons(container)).toEqual(['3M', '6M', '1Y', 'YTD']);
    });

    it('disables all bounded ranges during load for cards < 1 month old', () => {
        mockedUseCardHistory.mockReturnValue({ data: null, loading: true });

        const { container } = render(
            <PriceHistoryChart cardId='sv-brand-new-001' releaseDate='2026-12-15' />
        );
        expect(getActiveButtons(container)).toEqual(['ALL']);
        expect(getDisabledButtons(container)).toEqual(['1M', '3M', '6M', '1Y', 'YTD']);
    });

    it('disables bounded ranges and keeps active state neutral when releaseDate is unavailable', () => {
        mockedUseCardHistory.mockReturnValue({ data: null, loading: true });

        const { container } = render(<PriceHistoryChart cardId='unknown-card' />);
        expect(getActiveButtons(container)).toEqual([]);
        expect(getDisabledButtons(container)).toEqual(['1M', '3M', '6M', '1Y', 'YTD']);
    });

    it('allows pre-selecting an enabled range while loading on established cards', () => {
        mockedUseCardHistory.mockReturnValue({ data: null, loading: true });

        const { container, getByRole, rerender } = render(
            <PriceHistoryChart cardId='base1-4' releaseDate='1999-01-09' />
        );
        expect(getActiveButtons(container)).toEqual(['3M']);
        expect(getDisabledButtons(container)).toEqual([]);

        fireEvent.click(getByRole('button', { name: '6M' }));
        expect(getActiveButtons(container)).toEqual(['6M']);

        mockedUseCardHistory.mockReturnValue({
            data: makeHistory('2025-10-01', '2026-12-24'),
            loading: false
        });
        rerender(<PriceHistoryChart cardId='base1-4' releaseDate='1999-01-09' />);
        expect(getActiveButtons(container)).toEqual(['6M']);
    });

    it('falls back to cardStore releaseDate when releaseDate prop is omitted', () => {
        useCardStore.setState({
            sets: [
                {
                    id: 'sv-recent',
                    name: 'Recent Set',
                    total: 100,
                    printedTotal: 100,
                    series: 'Scarlet & Violet',
                    releaseDate: '2026-11-10',
                    ptcgoCode: null
                }
            ],
            cardMap: new Map([
                [
                    'sv-recent-001',
                    {
                        id: 'sv-recent-001',
                        s: 0,
                        _index: 0
                    } as never
                ]
            ])
        });
        mockedUseCardHistory.mockReturnValue({ data: null, loading: true });

        const { container } = render(<PriceHistoryChart cardId='sv-recent-001' />);
        expect(getActiveButtons(container)).toEqual(['1M']);
    });

    it('preserves user range selection for the current card and resets when cardId changes', () => {
        mockedUseCardHistory.mockReturnValue({
            data: makeHistory('2025-10-01', '2026-12-24'),
            loading: false
        });

        const { container, getByRole, rerender } = render(
            <PriceHistoryChart cardId='base1-4' releaseDate='1999-01-09' />
        );
        expect(getActiveButtons(container)).toEqual(['3M']);

        fireEvent.click(getByRole('button', { name: '1Y' }));
        expect(getActiveButtons(container)).toEqual(['1Y']);

        // Switching to a newer card resets the range instead of carrying over '1Y'
        mockedUseCardHistory.mockReturnValue({
            data: makeHistory('2026-11-10', '2026-12-24'),
            loading: false
        });
        rerender(<PriceHistoryChart cardId='sv-new-001' releaseDate='2026-11-10' />);
        expect(getActiveButtons(container)).toEqual(['1M']);
        expect((getByRole('button', { name: '1Y' }) as HTMLButtonElement).disabled).toBe(true);
    });
});

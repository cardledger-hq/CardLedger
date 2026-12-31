'use client';

import {
    forwardRef,
    Fragment,
    type Dispatch,
    type ReactNode,
    type SetStateAction,
    useMemo,
    useState
} from 'react';
import {
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    Plus,
    type LucideIcon
} from 'lucide-react';
import type {
    BinderColorStyle,
    BinderPaginationState,
    BinderPocketCell,
    ResolvedBinderSlot
} from '@/src/shared-types/binderView';
import {
    buildBinderPageSlots,
    isGradedSlot
} from '@/src/shared-types/binderView';
import { formatGradeBadge } from '@/src/shared-types/grading';
import {
    getTradeStatusPillClasses,
    TRADE_STATUS_BADGE_LABELS,
    VARIANT_SHORT_LABELS
} from '@/src/shared-types/wishlist';
import { TradeStatus } from '@/prisma/generated/enums';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import r2ImageLoader from '@/src/lib/loader';
import { cn } from '@/src/lib/utils';

export interface BinderSpreadShellProps {
    colorStyle: BinderColorStyle;
    /** Show symmetric right cover edge (set `rightCoverEdgeDesktopOnly` when mobile shows a single page). */
    showRightCoverEdge?: boolean;
    rightCoverEdgeDesktopOnly?: boolean;
    className?: string;
    innerClassName?: string;
    testId?: string;
    children: ReactNode;
}

/**
 * Tactile open-binder cover frame shared across the interactive editor,
 * public binder viewer, and landing page showcase.
 */
export const BinderSpreadShell = forwardRef<HTMLDivElement, BinderSpreadShellProps>(
    function BinderSpreadShell(
        {
            colorStyle,
            showRightCoverEdge = true,
            rightCoverEdgeDesktopOnly = false,
            className,
            innerClassName,
            testId,
            children
        },
        ref
    ) {
        return (
            <div
                ref={ref}
                data-testid={testId}
                className={cn(
                    'flex min-w-0 flex-1 overflow-hidden rounded-xl border-2 shadow-inner transition-colors',
                    colorStyle.coverBorder,
                    colorStyle.coverBg,
                    className
                )}
            >
                <div
                    aria-hidden='true'
                    className={cn('w-1.5 shrink-0 transition-colors', colorStyle.spineBg)}
                />

                <div
                    className={cn(
                        'flex min-w-0 flex-1 items-stretch gap-2 p-2 sm:p-2.5 lg:gap-0 lg:p-3',
                        innerClassName
                    )}
                >
                    {children}
                </div>

                {showRightCoverEdge && (
                    <div
                        aria-hidden='true'
                        className={cn(
                            'w-1.5 shrink-0 transition-colors',
                            rightCoverEdgeDesktopOnly ? 'hidden lg:block' : 'block',
                            colorStyle.spineBg
                        )}
                    />
                )}
            </div>
        );
    }
);

/**
 * Center vertical binder fold shadow & 3-ring spine separator between left
 * and right sleeve sheets in desktop 2-page spread mode.
 */
export function BinderSpineGutter({ className }: { className?: string }) {
    return (
        <div
            aria-hidden='true'
            data-testid='binder-spine-gutter'
            className={cn(
                'relative mx-2 hidden w-3.5 shrink-0 flex-col items-center justify-evenly rounded-full bg-gradient-to-r from-black/[0.06] via-black/[0.14] to-black/[0.06] dark:from-white/[0.03] dark:via-black/55 dark:to-white/[0.03] lg:flex',
                className
            )}
        >
            <div className='absolute inset-y-2 left-1/2 w-px -translate-x-1/2 bg-border/80' />
            <span className='relative z-10 h-1.5 w-3 rounded-full border border-border/80 bg-muted shadow-sm' />
            <span className='relative z-10 h-1.5 w-3 rounded-full border border-border/80 bg-muted shadow-sm' />
            <span className='relative z-10 h-1.5 w-3 rounded-full border border-border/80 bg-muted shadow-sm' />
        </div>
    );
}

export interface BinderPageSheetProps {
    pageNumber: number;
    filledCount: number;
    capacity: number;
    headerExtra?: ReactNode;
    className?: string;
    testId?: string;
    children: ReactNode;
}

/**
 * Recessed translucent binder sleeve sheet with consistent `Page X` + `filled/capacity` header.
 */
export function BinderPageSheet({
    pageNumber,
    filledCount,
    capacity,
    headerExtra,
    className,
    testId,
    children
}: BinderPageSheetProps) {
    return (
        <div
            data-testid={testId}
            className={cn(
                'flex min-w-0 flex-1 flex-col rounded-lg border border-border/80 bg-card/95 p-2 shadow-sm dark:bg-zinc-900/75 sm:p-2.5',
                className
            )}
        >
            <div className='mb-1.5 flex items-center justify-between gap-2 px-0.5 text-[11px] font-medium tabular-nums text-muted-foreground'>
                <span>Page {pageNumber}</span>
                <div className='flex items-center gap-2'>
                    <span>
                        {filledCount}/{capacity}
                    </span>
                    {headerExtra}
                </div>
            </div>
            {children}
        </div>
    );
}

export interface BinderSlotListRowProps {
    imageKey: string | null;
    cardName: string;
    subtitle: string;
    isChase: boolean;
    leadingIndex?: number;
    trailing?: ReactNode;
    onClick?: () => void;
    className?: string;
}

/**
 * Consistent compact list-view card row shared across the binder editor,
 * public viewer, and landing showcase. Renders as a `<button>` when `onClick`
 * is provided, or a `<div>` when interactive controls live inside `trailing`.
 */
export function BinderSlotListRow({
    imageKey,
    cardName,
    subtitle,
    isChase,
    leadingIndex,
    trailing,
    onClick,
    className
}: BinderSlotListRowProps) {
    const content = (
        <>
            {leadingIndex !== undefined && (
                <span className='w-5 shrink-0 font-mono text-[11px] text-muted-foreground'>
                    {leadingIndex}
                </span>
            )}
            <div className='relative aspect-[2.5/3.5] w-9 shrink-0 overflow-hidden rounded border border-border bg-muted'>
                <ResilientImage
                    loader={r2ImageLoader}
                    src={imageKey}
                    alt={cardName}
                    fill
                    sizes='192px'
                    className={cn('object-cover', isChase && 'opacity-65 grayscale-[55%]')}
                />
            </div>

            <div className='min-w-0 flex-1'>
                <p className='truncate text-sm font-medium text-foreground'>{cardName}</p>
                <p className='truncate text-xs tabular-nums text-muted-foreground'>{subtitle}</p>
            </div>

            {trailing}
        </>
    );

    if (onClick) {
        return (
            <button
                type='button'
                onClick={onClick}
                className={cn(
                    'flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-accent/50',
                    className
                )}
            >
                {content}
            </button>
        );
    }

    return (
        <div className={cn('flex items-center gap-3 px-4 py-2.5 text-xs sm:px-5', className)}>
            {content}
        </div>
    );
}

export interface BinderPageGridProps {
    pageIndex: number;
    cols: number;
    rows: number;
    slots: readonly ResolvedBinderSlot[];
    testId?: string;
    /** Renders the pocket cell contents (editor DnD pocket vs read-only viewer pocket). */
    renderCell: (pocket: BinderPocketCell, pageIndex: number) => ReactNode;
}

/**
 * Shared binder page shell: `Page X` sheet + strict fixed-pocket grid.
 * Callers supply the cell renderer so editor & viewer pockets stay local.
 */
export function BinderPageGrid({
    pageIndex,
    cols,
    rows,
    slots,
    testId,
    renderCell
}: BinderPageGridProps) {
    const pockets = useMemo(
        () => buildBinderPageSlots(slots, pageIndex, cols, rows),
        [slots, pageIndex, cols, rows]
    );
    const filledCount = pockets.filter((p) => p.entry !== null).length;

    return (
        <BinderPageSheet
            pageNumber={pageIndex + 1}
            filledCount={filledCount}
            capacity={cols * rows}
        >
            {/* Strict non-collapsing fixed-pocket grid on ALL screen sizes */}
            <div
                data-testid={testId}
                className='grid gap-1.5 sm:gap-2'
                style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
            >
                {pockets.map((pocket) => (
                    <Fragment key={pocket.slotIndex}>{renderCell(pocket, pageIndex)}</Fragment>
                ))}
            </div>
        </BinderPageSheet>
    );
}

export interface SlotBadgesProps {
    slot: Pick<
        ResolvedBinderSlot,
        'isChase' | 'variant' | 'condition' | 'gradingCompany' | 'grade' | 'tradeStatus' | 'marketPrice'
    >;
    formatPrice: (value: number) => string;
    className?: string;
    /** Extra pills rendered before the badges (e.g. trade-match markers). */
    leading?: ReactNode;
    /** Overrides the default market-price pill; `null` renders no price. */
    price?: ReactNode;
}

/**
 * Trailing list-row badge cluster: variant/grade pill, trade pill, price —
 * shared by the binder editor and public viewer list views.
 */
export function SlotBadges({ slot, formatPrice, className, leading, price }: SlotBadgesProps) {
    const graded = isGradedSlot(slot);
    return (
        <div className={className}>
            {leading}
            {slot.isChase ? (
                <span className='rounded border border-border bg-muted px-2 py-0.5 font-medium text-muted-foreground'>
                    Chase
                </span>
            ) : (
                <>
                    <span className='hidden rounded border border-border bg-muted/40 px-2 py-0.5 text-muted-foreground sm:inline-flex'>
                        {graded
                            ? formatGradeBadge(slot.gradingCompany!, slot.grade!)
                            : slot.variant
                              ? VARIANT_SHORT_LABELS[slot.variant]
                              : 'Raw'}
                    </span>
                    {slot.tradeStatus !== TradeStatus.NONE && (
                        <span
                            className={`rounded border px-2 py-0.5 font-semibold ${getTradeStatusPillClasses(slot.tradeStatus)}`}
                        >
                            {TRADE_STATUS_BADGE_LABELS[slot.tradeStatus]}
                        </span>
                    )}
                    {price !== undefined ? (
                        price
                    ) : (
                        <span className='min-w-[60px] text-right font-semibold tabular-nums text-foreground'>
                            {slot.marketPrice !== null ? formatPrice(slot.marketPrice) : '—'}
                        </span>
                    )}
                </>
            )}
        </div>
    );
}

export interface BinderSummaryStatsProps {
    summary: {
        ownedCount: number;
        chaseCount: number;
        completionPercent: number | null;
        totalMarketValue: number | null;
        unpricedGradedCount: number;
    };
    formatPrice: (value: number) => string;
    /** Editor always shows the value line; the viewer hides it when prices are hidden. */
    alwaysShowValue?: boolean;
}

/** Shared owned/chase/value stat spans inside the binder metadata strip. */
export function BinderSummaryStats({
    summary,
    formatPrice,
    alwaysShowValue = false
}: BinderSummaryStatsProps) {
    return (
        <>
            <span>
                <strong className='text-foreground'>{summary.ownedCount}</strong> owned
            </span>
            {summary.chaseCount > 0 && (
                <span>
                    <strong className='text-foreground'>{summary.chaseCount}</strong> chase (
                    {summary.completionPercent}%)
                </span>
            )}
            {(alwaysShowValue || summary.totalMarketValue !== null) && (
                <span>
                    Value:{' '}
                    <strong className='text-foreground'>
                        {formatPrice(summary.totalMarketValue!)}
                    </strong>
                    {summary.unpricedGradedCount > 0
                        ? ` (+ ${summary.unpricedGradedCount} unpriced)`
                        : ''}
                </span>
            )}
        </>
    );
}

export interface BinderViewModeOption<T extends string = string> {
    value: T;
    label: string;
    icon: LucideIcon;
    /** Spread mode only makes sense on desktop two-page layouts. */
    desktopOnly?: boolean;
}

export interface ViewModeToggleProps<T extends string = string> {
    ariaLabel: string;
    options: readonly BinderViewModeOption<T>[];
    value: T;
    onChange: (value: T) => void;
    isDesktop: boolean;
}

/** Segmented view-mode switch shared by the binder editor & public viewer. */
export function ViewModeToggle<T extends string = string>({
    ariaLabel,
    options,
    value,
    onChange,
    isDesktop
}: ViewModeToggleProps<T>) {
    return (
        <div
            role='group'
            aria-label={ariaLabel}
            className='inline-flex items-center rounded-lg border border-border bg-background p-0.5'
        >
            {options.map((option) => {
                if (option.desktopOnly && !isDesktop) return null;
                const active = value === option.value;
                const Icon = option.icon;
                return (
                    <button
                        key={option.value}
                        type='button'
                        aria-pressed={active}
                        onClick={() => onChange(option.value)}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            active
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:text-foreground'
                        }`}
                    >
                        <Icon className='h-3.5 w-3.5' aria-hidden='true' />
                        {option.label}
                    </button>
                );
            })}
        </div>
    );
}

export interface BinderPaginationProps {
    pagination: BinderPaginationState;
    onSetCurrentPage: Dispatch<SetStateAction<number>>;
    /** Prev-button action; defaults to stepping one page window back. */
    onPrev?: () => void;
    prevLabel?: string;
    /** Viewer's prev button stays enabled on page 0 (it opens the cover). */
    prevDisabled?: boolean;
    /** Editor only: render an add-page button instead of Next on the last page. */
    addPage?: { label: string; tooltip: string; onClick: () => void };
    /** Wraps each icon button (editor supplies tooltips). */
    decorate?: (label: string, button: ReactNode) => ReactNode;
    /** Editor/Viewer wrap the page-input cluster differently. */
    inputGroupClassName?: string;
}

/**
 * First / Prev / Page input / Next (or Add) / Last pagination controls shared
 * by the binder editor footer and the public viewer footer. Callers keep their
 * own nav containers, tooltips and extra rows around this fragment.
 */
export function BinderPagination({
    pagination,
    onSetCurrentPage,
    onPrev,
    prevLabel = 'Previous page',
    prevDisabled,
    addPage,
    decorate,
    inputGroupClassName
}: BinderPaginationProps) {
    const {
        isTwoPageSpread,
        pageStep,
        displayTotalPages,
        maxStartPage,
        safeStartPage,
        isOnLastPage
    } = pagination;
    const [pageInputDraft, setPageInputDraft] = useState<string | null>(null);

    const commitPageInput = () => {
        if (pageInputDraft === null) return;
        const parsed = Number.parseInt(pageInputDraft, 10);
        if (Number.isFinite(parsed)) {
            const clamped = Math.min(displayTotalPages, Math.max(1, parsed));
            const targetStart = isTwoPageSpread
                ? Math.min(Math.floor((clamped - 1) / 2) * 2, maxStartPage)
                : Math.min(clamped - 1, maxStartPage);
            onSetCurrentPage(targetStart);
        }
        setPageInputDraft(null);
    };

    const wrap = (label: string, button: ReactNode) =>
        decorate ? decorate(label, button) : button;

    return (
        <>
            {wrap(
                'First page',
                <Button
                    type='button'
                    variant='outline'
                    size='icon'
                    aria-label='First page'
                    disabled={safeStartPage === 0}
                    onClick={() => onSetCurrentPage(0)}
                    className='h-8 w-8 shrink-0'
                >
                    <ChevronsLeft className='h-3.5 w-3.5' aria-hidden='true' />
                </Button>
            )}

            {wrap(
                prevLabel,
                <Button
                    type='button'
                    variant='outline'
                    size='icon'
                    aria-label={prevLabel}
                    disabled={prevDisabled ?? safeStartPage === 0}
                    onClick={onPrev ?? (() => onSetCurrentPage((p) => Math.max(0, p - pageStep)))}
                    className='h-8 w-8 shrink-0'
                >
                    <ChevronLeft className='h-3.5 w-3.5' aria-hidden='true' />
                </Button>
            )}

            <div className={inputGroupClassName ?? 'flex items-center gap-1.5 px-0.5'}>
                <span className='text-muted-foreground'>Page</span>
                <Input
                    type='text'
                    inputMode='numeric'
                    pattern='[0-9]*'
                    aria-label='Go to page'
                    value={pageInputDraft ?? String(safeStartPage + 1)}
                    onFocus={(e) => {
                        setPageInputDraft(String(safeStartPage + 1));
                        e.currentTarget.select();
                    }}
                    onChange={(e) => setPageInputDraft(e.target.value.replace(/[^0-9]/g, ''))}
                    onBlur={commitPageInput}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                            e.preventDefault();
                            commitPageInput();
                            e.currentTarget.blur();
                        } else if (e.key === 'Escape') {
                            e.preventDefault();
                            setPageInputDraft(null);
                            e.currentTarget.blur();
                        }
                    }}
                    className='h-8 w-11 bg-background px-1.5 text-center text-xs font-medium tabular-nums'
                />
                <span className='whitespace-nowrap tabular-nums text-muted-foreground'>
                    of {displayTotalPages}
                </span>
            </div>

            {addPage && isOnLastPage
                ? wrap(
                      addPage.tooltip,
                      <Button
                          type='button'
                          variant='outline'
                          size='icon'
                          aria-label={addPage.label}
                          onClick={addPage.onClick}
                          className='h-8 w-8 shrink-0 border-dashed border-primary/50 text-primary hover:bg-primary/10'
                      >
                          <Plus className='h-3.5 w-3.5' aria-hidden='true' />
                      </Button>
                  )
                : wrap(
                      'Next page',
                      <Button
                          type='button'
                          variant='outline'
                          size='icon'
                          aria-label='Next page'
                          disabled={addPage ? undefined : isOnLastPage}
                          onClick={() => onSetCurrentPage((p) => Math.min(maxStartPage, p + pageStep))}
                          className='h-8 w-8 shrink-0'
                      >
                          <ChevronRight className='h-3.5 w-3.5' aria-hidden='true' />
                      </Button>
                  )}

            {wrap(
                'Last page',
                <Button
                    type='button'
                    variant='outline'
                    size='icon'
                    aria-label='Last page'
                    disabled={isOnLastPage}
                    onClick={() => onSetCurrentPage(maxStartPage)}
                    className='h-8 w-8 shrink-0'
                >
                    <ChevronsRight className='h-3.5 w-3.5' aria-hidden='true' />
                </Button>
            )}
        </>
    );
}

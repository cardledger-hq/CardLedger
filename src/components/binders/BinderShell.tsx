'use client';

import { forwardRef, type ReactNode } from 'react';
import type { BinderColorStyle } from '@/src/shared-types/binderView';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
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

'use client';

import Link from 'next/link';
import { Globe, Lock, Settings2, Share2 } from 'lucide-react';
import { BinderVisibility } from '@/prisma/generated/enums';
import { FrontendBinder } from '@/src/lib/store/binderStore';
import {
    BinderSummary,
    formatBinderDate,
    getBinderCoverPreviewCards,
    resolveBinderColorStyle,
    ResolvedBinderSlot
} from '@/src/shared-types/binderView';
import { BinderCoverArtwork } from '@/src/components/binders/BinderCoverArtwork';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { Button } from '@/src/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/src/components/ui/tooltip';

export interface BinderHubCardProps {
    binder: FrontendBinder;
    slots: readonly ResolvedBinderSlot[];
    summary: BinderSummary;
    coverImageKey?: string | null;
    onEdit?: (binder: FrontendBinder) => void;
    onShare?: (binder: FrontendBinder) => void;
}

export function BinderHubCard({
    binder,
    slots,
    summary,
    coverImageKey,
    onEdit,
    onShare
}: BinderHubCardProps) {
    const formatPrice = useFormatPrice();
    const colorStyle = resolveBinderColorStyle(binder.color);
    const previewSlots = getBinderCoverPreviewCards(slots);
    const isPublic = binder.visibility === BinderVisibility.PUBLIC;
    const createdLabel = formatBinderDate(binder.createdAt);

    const binderHref = `/dashboard/binders/${encodeURIComponent(binder.id)}`;

    return (
        <article className='group relative flex overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-colors hover:border-foreground/30'>
            {/* Modern vinyl-sleeve colored left spine */}
            <div aria-hidden='true' className={`w-1.5 shrink-0 ${colorStyle.spineBg}`} />

            <div className='flex min-w-0 flex-1 flex-col'>
                {/* Clickable cover & metadata link */}
                <Link
                    href={binderHref}
                    prefetch={false}
                    className='flex flex-1 flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'
                >
                    {/* Cover artwork window: custom zoomed card OR 2x2 mosaic of first 4 slots */}
                    <div className='relative border-b border-border/60 bg-muted/30 p-2 sm:p-2.5'>
                        <BinderCoverArtwork
                            binderName={binder.name}
                            coverImageKey={coverImageKey}
                            coverCrop={binder.coverCrop}
                            previewCards={previewSlots}
                            coverSizes='640px'
                            imageClassName='transition-transform duration-300'
                        />
                    </div>

                    {/* Metadata body: title/date + badges/price merged into one row */}
                    <div className='flex flex-1 flex-col gap-1.5 p-2.5 sm:p-3'>
                        <div className='min-w-0'>
                            <h2 className='truncate text-sm font-semibold leading-snug text-foreground group-hover:underline sm:text-base'>
                                {binder.name}
                            </h2>
                            {binder.description && (
                                <p className='mt-0.5 line-clamp-1 text-[11px] text-muted-foreground sm:text-xs'>
                                    {binder.description}
                                </p>
                            )}
                            {createdLabel && (
                                <p className='mt-0.5 truncate text-[10px] tabular-nums text-muted-foreground'>
                                    Created {createdLabel}
                                </p>
                            )}
                        </div>

                        <div className='mt-auto flex items-center justify-between gap-2 pt-0.5'>
                            <div className='flex min-w-0 flex-wrap items-center gap-1 text-[10px] font-medium sm:text-[11px]'>
                                <span className='rounded border border-border bg-muted/60 px-1.5 py-0.5 tabular-nums text-foreground'>
                                    {binder.cols}×{binder.rows}
                                </span>
                                <span
                                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 ${
                                        isPublic
                                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                                            : 'border-border bg-muted/40 text-muted-foreground'
                                    }`}
                                >
                                    {isPublic ? (
                                        <Globe className='h-3 w-3' aria-hidden='true' />
                                    ) : (
                                        <Lock className='h-3 w-3' aria-hidden='true' />
                                    )}
                                    {isPublic ? 'Public' : 'Private'}
                                </span>
                                {summary.completionPercent !== null && (
                                    <span className='rounded border border-border bg-muted/60 px-1.5 py-0.5 tabular-nums text-muted-foreground'>
                                        {summary.completionPercent}%
                                        <span className='hidden sm:inline'> complete</span>
                                    </span>
                                )}
                            </div>

                            {!binder.hidePrices && (
                                <span className='shrink-0 text-xs font-semibold tabular-nums text-foreground sm:text-sm'>
                                    {formatPrice(summary.totalMarketValue)}
                                </span>
                            )}
                        </div>
                    </div>
                </Link>

                {/* Single compact bottom row: card count on left, Share & Settings on right */}
                <div className='flex items-center justify-between gap-1.5 border-t border-border/60 bg-muted/20 px-2.5 py-1.5 sm:px-3'>
                    <Link
                        href={binderHref}
                        prefetch={false}
                        className='min-w-0 truncate text-[11px] tabular-nums text-muted-foreground hover:text-foreground sm:text-xs'
                    >
                        {summary.totalSlots}{' '}
                        {summary.totalSlots === 1 ? 'card' : 'cards'}
                        {summary.chaseCount > 0 ? ` · ${summary.chaseCount} chase` : ''}
                    </Link>

                    {(onEdit || (isPublic && onShare)) && (
                        <div className='flex shrink-0 items-center gap-0.5'>
                            {isPublic && onShare && (
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <Button
                                            type='button'
                                            variant='ghost'
                                            size='sm'
                                            aria-label={`Share ${binder.name}`}
                                            onClick={() => onShare(binder)}
                                            className='h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground'
                                        >
                                            <Share2 className='h-3.5 w-3.5' aria-hidden='true' />
                                            <span>Share</span>
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent side='top' className='px-2 py-1 text-xs'>
                                        Share public binder
                                    </TooltipContent>
                                </Tooltip>
                            )}
                            {onEdit && (
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <Button
                                            type='button'
                                            variant='ghost'
                                            size='icon'
                                            aria-label={`Edit ${binder.name} settings`}
                                            onClick={() => onEdit(binder)}
                                            className='h-7 w-7 text-muted-foreground hover:text-foreground'
                                        >
                                            <Settings2 className='h-3.5 w-3.5' aria-hidden='true' />
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent side='top' className='px-2 py-1 text-xs'>
                                        Binder settings
                                    </TooltipContent>
                                </Tooltip>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </article>
    );
}

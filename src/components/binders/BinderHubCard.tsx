'use client';

import Link from 'next/link';
import { EyeOff, Globe, Lock, Settings2 } from 'lucide-react';
import { BinderVisibility } from '@/prisma/generated/enums';
import { FrontendBinder } from '@/src/lib/store/binderStore';
import {
    BinderSummary,
    getBinderCoverPreviewCards,
    resolveBinderColorStyle,
    ResolvedBinderSlot
} from '@/src/shared-types/binderView';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import { useFormatPrice } from '@/src/lib/store/currencyStore';
import { Button } from '@/src/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/src/components/ui/tooltip';

export interface BinderHubCardProps {
    binder: FrontendBinder;
    slots: readonly ResolvedBinderSlot[];
    summary: BinderSummary;
    coverImageKey?: string | null;
    onEdit?: (binder: FrontendBinder) => void;
}

export function BinderHubCard({
    binder,
    slots,
    summary,
    coverImageKey,
    onEdit
}: BinderHubCardProps) {
    const formatPrice = useFormatPrice();
    const colorStyle = resolveBinderColorStyle(binder.color);
    const previewSlots = getBinderCoverPreviewCards(slots);
    const isPublic = binder.visibility === BinderVisibility.PUBLIC;
    const crop = binder.coverCrop ?? { x: 50, y: 50, zoom: 1 };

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
                    <div className='relative border-b border-border/60 bg-muted/30 p-3'>
                        {coverImageKey ? (
                            <div className='relative mx-auto aspect-[2.5/3.5] w-full max-w-[180px] overflow-hidden rounded-md border border-border/60 bg-muted shadow-sm'>
                                <ResilientImage
                                    loader={r2ImageLoader}
                                    src={coverImageKey}
                                    alt={`${binder.name} cover`}
                                    fill
                                    sizes='180px'
                                    className='object-cover transition-transform duration-300'
                                    style={{
                                        objectPosition: `${crop.x}% ${crop.y}%`,
                                        transform: `scale(${crop.zoom})`,
                                        transformOrigin: `${crop.x}% ${crop.y}%`
                                    }}
                                />
                            </div>
                        ) : (
                            <div className='mx-auto grid max-w-[196px] grid-cols-2 gap-1.5'>
                                {Array.from({ length: 4 }).map((_, idx) => {
                                    const slot = previewSlots[idx];
                                    if (!slot) {
                                        return (
                                            <div
                                                key={idx}
                                                className='aspect-[2.5/3.5] rounded border border-dashed border-border/80 bg-background/40'
                                            />
                                        );
                                    }
                                    return (
                                        <div
                                            key={slot.id}
                                            className={`relative aspect-[2.5/3.5] overflow-hidden rounded border bg-muted ${
                                                slot.isChase
                                                    ? 'border-dashed border-border/80'
                                                    : 'border-border/60'
                                            }`}
                                        >
                                            <ResilientImage
                                                loader={r2ImageLoader}
                                                src={slot.imageKey}
                                                alt={slot.cardName}
                                                fill
                                                sizes='96px'
                                                className={`object-cover ${
                                                    slot.isChase ? 'opacity-50 grayscale-[70%]' : ''
                                                }`}
                                            />
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Metadata footer */}
                    <div className='flex flex-1 flex-col gap-2 p-3.5'>
                        <div className='flex items-start justify-between gap-2'>
                            <div className='min-w-0 pr-6'>
                                <h2 className='truncate text-base font-semibold leading-snug text-foreground group-hover:underline'>
                                    {binder.name}
                                </h2>
                                {binder.description && (
                                    <p className='mt-0.5 line-clamp-1 text-xs text-muted-foreground'>
                                        {binder.description}
                                    </p>
                                )}
                            </div>
                        </div>

                        <div className='mt-auto flex flex-wrap items-center gap-1.5 text-[11px] font-medium'>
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
                                    <Globe className='h-3 w-3' />
                                ) : (
                                    <Lock className='h-3 w-3' />
                                )}
                                {isPublic ? 'Public' : 'Private'}
                            </span>
                            {summary.completionPercent !== null && (
                                <span className='rounded border border-border bg-muted/60 px-1.5 py-0.5 tabular-nums text-muted-foreground'>
                                    {summary.completionPercent}% complete
                                </span>
                            )}
                        </div>

                        <div className='flex items-baseline justify-between gap-2 border-t border-border/60 pt-2 text-xs'>
                            <span className='tabular-nums text-muted-foreground'>
                                {summary.totalSlots}{' '}
                                {summary.totalSlots === 1 ? 'card' : 'cards'}
                                {summary.chaseCount > 0 ? ` · ${summary.chaseCount} chase` : ''}
                            </span>

                            {binder.hidePrices ? (
                                <span className='inline-flex items-center gap-1 text-[11px] text-muted-foreground'>
                                    <EyeOff className='h-3 w-3' />
                                    Prices hidden
                                </span>
                            ) : (
                                <span className='font-semibold tabular-nums text-foreground'>
                                    {formatPrice(summary.totalMarketValue)}
                                </span>
                            )}
                        </div>
                    </div>
                </Link>

                {/* Quick settings button floated neatly over bottom-right corner of title row */}
                {onEdit && (
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button
                                type='button'
                                variant='ghost'
                                size='icon'
                                aria-label={`Edit ${binder.name} settings`}
                                onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    onEdit(binder);
                                }}
                                className='absolute right-2 top-2 z-10 h-7 w-7 rounded-md bg-card/85 text-muted-foreground backdrop-blur-sm hover:bg-accent hover:text-foreground'
                            >
                                <Settings2 className='h-3.5 w-3.5' />
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent side='top' className='px-2 py-1 text-xs'>
                            Binder settings
                        </TooltipContent>
                    </Tooltip>
                )}
            </div>
        </article>
    );
}

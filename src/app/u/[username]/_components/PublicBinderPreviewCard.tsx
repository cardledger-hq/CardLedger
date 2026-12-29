'use client';

import Link from 'next/link';
import { Globe, Lock } from 'lucide-react';
import type { PublicProfileBinderCard } from '@/src/services/profileService';
import {
    formatBinderDate,
    resolveBinderColorStyle
} from '@/src/shared-types/binderView';
import { BinderCoverArtwork } from '@/src/components/binders/BinderCoverArtwork';
import { useFormatPrice } from '@/src/lib/store/currencyStore';

export interface PublicBinderPreviewCardProps {
    binder: PublicProfileBinderCard;
    isOwner: boolean;
    featured?: boolean;
    layout?: 'vertical' | 'horizontal';
}

export function PublicBinderPreviewCard({
    binder,
    isOwner,
    featured = false,
    layout = 'vertical'
}: PublicBinderPreviewCardProps) {
    const formatPrice = useFormatPrice();
    const colorStyle = resolveBinderColorStyle(binder.color);
    const createdLabel = formatBinderDate(binder.createdAt);
    const isHorizontal = layout === 'horizontal';

    const cardBody = isHorizontal ? (
        <>
            <div aria-hidden='true' className={`w-1.5 shrink-0 ${colorStyle.spineBg}`} />
            <div className='flex min-w-0 flex-1 items-stretch gap-3 p-2.5'>
                {/* Left cover artwork */}
                <div className='relative w-[46%] min-w-[128px] max-w-[176px] shrink-0 self-center'>
                    {featured && (
                        <span className='absolute left-1 top-1 z-10 rounded-full border border-border/70 bg-background/90 px-1.5 py-0.5 text-[9px] font-semibold text-foreground backdrop-blur-sm'>
                            Featured
                        </span>
                    )}
                    <BinderCoverArtwork
                        binderName={binder.name}
                        coverImageKey={binder.coverImageKey}
                        coverCrop={binder.coverCrop}
                        previewCards={binder.previewCards}
                        coverSizes='240px'
                        mosaicSizes='96px'
                    />
                </div>

                {/* Right details column */}
                <div className='flex min-w-0 flex-1 flex-col gap-1.5 py-0.5'>
                    <div className='min-w-0'>
                        <h3 className='truncate text-sm font-semibold leading-snug text-foreground'>
                            {binder.name}
                        </h3>
                        {binder.description && (
                            <p className='mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted-foreground'>
                                {binder.description}
                            </p>
                        )}
                        {createdLabel && (
                            <p className='mt-0.5 truncate text-[10px] tabular-nums text-muted-foreground'>
                                Created {createdLabel}
                            </p>
                        )}
                    </div>

                    <div className='mt-auto flex flex-wrap items-center gap-1 text-[10px] font-medium'>
                        <span className='rounded border border-border bg-muted/60 px-1.5 py-0.5 tabular-nums text-foreground'>
                            {binder.cols}×{binder.rows}
                        </span>
                        <span
                            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 ${
                                binder.visibility === 'PUBLIC'
                                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                                    : 'border-border bg-muted/40 text-muted-foreground'
                            }`}
                        >
                            {binder.visibility === 'PUBLIC' ? (
                                <Globe className='h-3 w-3' aria-hidden='true' />
                            ) : (
                                <Lock className='h-3 w-3' aria-hidden='true' />
                            )}
                            {binder.visibility === 'PUBLIC' ? 'Public' : 'Private'}
                        </span>
                        {binder.completionPercent !== null && (
                            <span className='rounded border border-border bg-muted/60 px-1.5 py-0.5 tabular-nums text-muted-foreground'>
                                {binder.completionPercent}%
                            </span>
                        )}
                    </div>

                    <div className='flex items-baseline justify-between gap-2 border-t border-border/60 pt-1.5 text-[11px]'>
                        <span className='min-w-0 truncate tabular-nums text-muted-foreground'>
                            {binder.totalSlots} {binder.totalSlots === 1 ? 'slot' : 'slots'}
                        </span>
                        {binder.totalMarketValue !== null ? (
                            <span className='shrink-0 font-semibold tabular-nums text-foreground'>
                                {formatPrice(binder.totalMarketValue)}
                            </span>
                        ) : (
                            <span className='shrink-0 text-[10px] text-muted-foreground'>
                                Prices hidden
                            </span>
                        )}
                    </div>

                    {!isOwner && (
                        <p className='text-[10px] text-muted-foreground'>
                            Full binder view coming soon
                        </p>
                    )}
                </div>
            </div>
        </>
    ) : (
        <>
            <div aria-hidden='true' className={`w-1.5 shrink-0 ${colorStyle.spineBg}`} />
            <div className='flex min-w-0 flex-1 flex-col'>
                {/* Cover artwork */}
                <div className='relative border-b border-border/60 bg-muted/30 p-2 sm:p-2.5'>
                    {featured && (
                        <span className='absolute left-3 top-3 z-10 rounded-full border border-border/70 bg-background/90 px-2 py-0.5 text-[10px] font-semibold text-foreground backdrop-blur-sm'>
                            Featured
                        </span>
                    )}
                    <BinderCoverArtwork
                        binderName={binder.name}
                        coverImageKey={binder.coverImageKey}
                        coverCrop={binder.coverCrop}
                        previewCards={binder.previewCards}
                        coverSizes='320px'
                    />
                </div>

                {/* Metadata */}
                <div className='flex flex-1 flex-col gap-1.5 p-2.5 sm:p-3'>
                    <div className='min-w-0'>
                        <h3 className='truncate text-sm font-semibold leading-snug text-foreground sm:text-base'>
                            {binder.name}
                        </h3>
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

                    <div className='mt-auto flex flex-wrap items-center gap-1 text-[10px] font-medium sm:text-[11px]'>
                        <span className='rounded border border-border bg-muted/60 px-1.5 py-0.5 tabular-nums text-foreground'>
                            {binder.cols}×{binder.rows}
                        </span>
                        <span
                            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 ${
                                binder.visibility === 'PUBLIC'
                                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                                    : 'border-border bg-muted/40 text-muted-foreground'
                            }`}
                        >
                            {binder.visibility === 'PUBLIC' ? (
                                <Globe className='h-3 w-3' aria-hidden='true' />
                            ) : (
                                <Lock className='h-3 w-3' aria-hidden='true' />
                            )}
                            {binder.visibility === 'PUBLIC' ? 'Public' : 'Private'}
                        </span>
                        {binder.completionPercent !== null && (
                            <span className='rounded border border-border bg-muted/60 px-1.5 py-0.5 tabular-nums text-muted-foreground'>
                                {binder.completionPercent}%
                            </span>
                        )}
                    </div>

                    <div className='flex items-baseline justify-between gap-2 border-t border-border/60 pt-1.5 text-[11px] sm:pt-2 sm:text-xs'>
                        <span className='min-w-0 truncate tabular-nums text-muted-foreground'>
                            {binder.totalSlots} {binder.totalSlots === 1 ? 'slot' : 'slots'}
                        </span>
                        {binder.totalMarketValue !== null ? (
                            <span className='shrink-0 font-semibold tabular-nums text-foreground'>
                                {formatPrice(binder.totalMarketValue)}
                            </span>
                        ) : (
                            <span className='shrink-0 text-[10px] text-muted-foreground'>
                                Prices hidden
                            </span>
                        )}
                    </div>

                    {!isOwner && (
                        <p className='text-[10px] text-muted-foreground'>
                            Full binder view coming soon
                        </p>
                    )}
                </div>
            </div>
        </>
    );

    if (isOwner) {
        return (
            <Link
                href={`/dashboard/binders/${encodeURIComponent(binder.id)}`}
                className='group flex overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-colors hover:border-foreground/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
            >
                {cardBody}
            </Link>
        );
    }

    return (
        <article className='flex overflow-hidden rounded-xl border border-border bg-card shadow-sm'>
            {cardBody}
        </article>
    );
}

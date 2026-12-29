'use client';

import Link from 'next/link';
import { ArrowRight, BookOpen } from 'lucide-react';
import type { PublicBinderFull } from '@/src/services/publicBinderService';
import {
    formatBinderDate,
    resolveBinderColorStyle
} from '@/src/shared-types/binderView';
import { BinderCoverArtwork } from '@/src/components/binders/BinderCoverArtwork';
import { UserAvatar } from '@/src/components/profile/UserAvatar';
import { Button } from '@/src/components/ui/button';
import { useFormatPrice } from '@/src/lib/store/currencyStore';

export interface PublicBinderCoverCardProps {
    data: PublicBinderFull;
    onOpenBinder: () => void;
}

/**
 * Page 0 closed vinyl-sleeve binder cover card.
 * Showcases the owner's spine color accent, cover artwork (custom crop or 2x2 mosaic),
 * creator attribution, completion progress, and an "Open binder" action.
 */
export function PublicBinderCoverCard({
    data,
    onOpenBinder
}: PublicBinderCoverCardProps) {
    const formatPrice = useFormatPrice();
    const { binder, owner, summary, previewCards } = data;
    const colorStyle = resolveBinderColorStyle(binder.color);
    const createdLabel = formatBinderDate(binder.createdAt);
    const profileHref = `/u/${encodeURIComponent(owner.username)}`;

    return (
        <section
            aria-label={`${binder.name} closed cover`}
            className='mx-auto w-full max-w-2xl'
        >
            <div className='flex overflow-hidden rounded-2xl border border-border bg-card shadow-lg'>
                {/* Modern vinyl-sleeve thick spine */}
                <div
                    aria-hidden='true'
                    className={`w-3 shrink-0 sm:w-4 ${colorStyle.spineBg}`}
                />

                <div className='flex min-w-0 flex-1 flex-col gap-5 p-4 sm:flex-row sm:items-center sm:gap-6 sm:p-6'>
                    {/* Left cover artwork window */}
                    <button
                        type='button'
                        onClick={onOpenBinder}
                        aria-label={`Open ${binder.name}`}
                        className='group relative mx-auto w-56 shrink-0 rounded-xl border border-border/70 bg-muted/30 p-2.5 text-left shadow-sm transition-transform hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:mx-0 sm:w-60'
                    >
                        <BinderCoverArtwork
                            binderName={binder.name}
                            hasCustomCover={Boolean(binder.coverCardId)}
                            coverImageKey={binder.coverImageKey}
                            coverCrop={binder.coverCrop}
                            previewCards={previewCards}
                            coverSizes='480px'
                        />
                    </button>

                    {/* Right cover details & Open CTA */}
                    <div className='flex min-w-0 flex-1 flex-col gap-3'>
                        <div className='space-y-1.5'>
                            <div className='flex flex-wrap items-center gap-1.5 text-[11px] font-medium'>
                                <span className='rounded border border-border bg-muted/60 px-2 py-0.5 tabular-nums text-foreground'>
                                    {binder.cols}×{binder.rows} spread
                                </span>
                                {summary.completionPercent !== null && (
                                    <span className='rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 tabular-nums text-emerald-700 dark:text-emerald-400'>
                                        {summary.completionPercent}% complete
                                    </span>
                                )}
                            </div>

                            <h2 className='text-2xl font-bold tracking-tight text-foreground'>
                                {binder.name}
                            </h2>

                            {binder.description && (
                                <p className='text-sm leading-relaxed text-muted-foreground'>
                                    {binder.description}
                                </p>
                            )}
                        </div>

                        {/* Creator attribution alongside creation date */}
                        <div className='flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground'>
                            <Link
                                href={profileHref}
                                className='inline-flex items-center gap-1.5 font-medium text-foreground hover:underline'
                            >
                                <UserAvatar
                                    name={owner.name}
                                    username={owner.displayUsername}
                                    image={owner.avatar.oauthImage}
                                    avatarCardId={owner.avatar.avatarCardId}
                                    avatarImageKey={owner.avatar.avatarImageKey}
                                    avatarCrop={owner.avatar.avatarCrop}
                                    sizeClass='h-5 w-5'
                                    sizes='40px'
                                />
                                <span>by @{owner.displayUsername}</span>
                            </Link>
                            {createdLabel && (
                                <>
                                    <span aria-hidden='true'>·</span>
                                    <span className='tabular-nums'>Created {createdLabel}</span>
                                </>
                            )}
                        </div>

                        {/* Stats & Completion bar */}
                        <div className='space-y-2 rounded-xl border border-border/70 bg-muted/20 p-3 text-xs'>
                            <div className='flex flex-wrap items-baseline justify-between gap-2 tabular-nums'>
                                <span className='text-muted-foreground'>
                                    <strong className='text-foreground'>
                                        {summary.ownedCount}
                                    </strong>{' '}
                                    owned
                                    {summary.chaseCount > 0 ? (
                                        <>
                                            {' '}
                                            ·{' '}
                                            <strong className='text-foreground'>
                                                {summary.chaseCount}
                                            </strong>{' '}
                                            chase
                                        </>
                                    ) : null}
                                </span>
                                {summary.totalMarketValue !== null && (
                                    <span className='font-semibold text-foreground'>
                                        {formatPrice(summary.totalMarketValue)}
                                    </span>
                                )}
                            </div>

                            {summary.completionPercent !== null && (
                                <div className='h-1.5 w-full overflow-hidden rounded-full bg-muted'>
                                    <div
                                        className={`h-full rounded-full transition-all ${colorStyle.spineBg}`}
                                        style={{ width: `${summary.completionPercent}%` }}
                                    />
                                </div>
                            )}
                        </div>

                        <div className='pt-1'>
                            <Button
                                type='button'
                                size='default'
                                onClick={onOpenBinder}
                                className='w-full gap-2 sm:w-auto'
                            >
                                <BookOpen className='h-4 w-4' aria-hidden='true' />
                                <span>Open binder</span>
                                <ArrowRight className='h-4 w-4' aria-hidden='true' />
                            </Button>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}

'use client';

import { Globe, Lock } from 'lucide-react';
import { BinderVisibility } from '@/prisma/generated/enums';

export interface BinderMetadataBadgesProps {
    cols: number;
    rows: number;
    visibility: BinderVisibility | 'PUBLIC' | 'PRIVATE';
    completionPercent: number | null;
    /** When true, appends " complete" on sm+ viewports (used on Dashboard hub cards). */
    showCompleteSuffix?: boolean;
    className?: string;
}

/**
 * Shared `[cols×rows] [Public/Private] [completion%]` badge row used across
 * Dashboard `BinderHubCard` and public `PublicBinderPreviewCard` layouts.
 */
export function BinderMetadataBadges({
    cols,
    rows,
    visibility,
    completionPercent,
    showCompleteSuffix = false,
    className = 'flex min-w-0 flex-wrap items-center gap-1 text-[10px] font-medium sm:text-[11px]'
}: BinderMetadataBadgesProps) {
    const isPublic = visibility === BinderVisibility.PUBLIC;

    return (
        <div className={className}>
            <span className='rounded border border-border bg-muted/60 px-1.5 py-0.5 tabular-nums text-foreground'>
                {cols}×{rows}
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
            {completionPercent !== null && (
                <span className='rounded border border-border bg-muted/60 px-1.5 py-0.5 tabular-nums text-muted-foreground'>
                    {completionPercent}%
                    {showCompleteSuffix && <span className='hidden sm:inline'> complete</span>}
                </span>
            )}
        </div>
    );
}

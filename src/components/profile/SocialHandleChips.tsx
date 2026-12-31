'use client';

import { Copy, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { SOCIAL_PLATFORMS, type SocialHandles } from '@/src/shared-types/profile';
import { cn } from '@/src/lib/utils';

function activePlatforms(socialHandles: SocialHandles) {
    return SOCIAL_PLATFORMS.filter((platform) => Boolean(socialHandles[platform.key]));
}

export function hasActiveSocials(socialHandles: SocialHandles): boolean {
    return activePlatforms(socialHandles).length > 0;
}

/**
 * Row of owner social chips: platforms with a profile URL open externally,
 * the rest (Discord) copy the handle to the clipboard.
 */
export function SocialHandleChips({
    socialHandles,
    className,
    chipClassName
}: {
    socialHandles: SocialHandles;
    /** Row container classes (gap / padding). */
    className?: string;
    /** Per-chip text-size overrides. */
    chipClassName?: string;
}) {
    const platforms = activePlatforms(socialHandles);
    if (platforms.length === 0) return null;

    const handleCopy = async (handle: string) => {
        try {
            await navigator.clipboard.writeText(handle);
            toast.success(`Copied Discord handle: ${handle}`);
        } catch {
            toast.error('Could not copy handle');
        }
    };

    return (
        <div className={cn('flex flex-wrap items-center', className)}>
            {platforms.map((platform) => {
                const handle = socialHandles[platform.key]!;
                const href = platform.buildUrl?.(handle) ?? null;
                const chipCls = cn(
                    'inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/40 px-2.5 py-1 font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-muted',
                    chipClassName
                );

                if (!href) {
                    return (
                        <button
                            key={platform.key}
                            type='button'
                            onClick={() => void handleCopy(handle)}
                            className={chipCls}
                        >
                            <span className='text-muted-foreground'>{platform.label}:</span>
                            <span>{handle}</span>
                            <Copy className='h-3 w-3 text-muted-foreground' />
                        </button>
                    );
                }

                return (
                    <a
                        key={platform.key}
                        href={href}
                        target='_blank'
                        rel='noopener noreferrer nofollow'
                        className={chipCls}
                    >
                        <span className='text-muted-foreground'>{platform.label}:</span>
                        <span>
                            {platform.prefix}
                            {handle}
                        </span>
                        <ExternalLink className='h-3 w-3 text-muted-foreground' />
                    </a>
                );
            })}
        </div>
    );
}

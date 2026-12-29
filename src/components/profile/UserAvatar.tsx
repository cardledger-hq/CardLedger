'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/src/components/ui/avatar';
import { CroppedCardArt } from '@/src/components/cards/CroppedCardArt';
import { CardArtCrop } from '@/src/shared-types/profile';
import { cn } from '@/src/lib/utils';

export interface UserAvatarProps {
    name?: string | null;
    username?: string | null;
    image?: string | null;
    avatarCardId?: string | null;
    avatarImageKey?: string | null;
    avatarCrop?: CardArtCrop | null;
    sizeClass?: string;
    sizes?: string;
    className?: string;
}

export function UserAvatar({
    name,
    username,
    image,
    avatarCardId,
    avatarImageKey,
    avatarCrop,
    sizeClass = 'h-9 w-9',
    sizes = '192px',
    className
}: UserAvatarProps) {
    const label = name || username || 'Collector';
    const fallbackInitial = label.charAt(0).toUpperCase() || 'U';

    if (avatarCardId) {
        const src = avatarImageKey || `cards/${avatarCardId}`;
        return (
            <div
                className={cn(
                    'relative shrink-0 overflow-hidden rounded-full border border-border bg-muted',
                    sizeClass,
                    className
                )}
            >
                <CroppedCardArt
                    src={src}
                    alt={`${label} avatar`}
                    crop={avatarCrop}
                    sizes={sizes}
                />
            </div>
        );
    }

    return (
        <Avatar className={cn('shrink-0 border border-border', sizeClass, className)}>
            <AvatarImage src={image || ''} alt={label} />
            <AvatarFallback>{fallbackInitial}</AvatarFallback>
        </Avatar>
    );
}

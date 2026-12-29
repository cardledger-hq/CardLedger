'use client';

import { BinderVisibility } from '@/prisma/generated/enums';

export interface BinderVisibilityToggleProps {
    labelId: string;
    value: BinderVisibility;
    onChange: (next: BinderVisibility) => void;
    /** When true, selecting Public triggers `onRequireUsername` instead of switching immediately. */
    requiresUsernameForPublic?: boolean;
    onRequireUsername?: () => void;
}

/**
 * Shared Public / Private segmented toggle used by both BinderFormModal and
 * the PublicBinderViewer Fork dialog.
 */
export function BinderVisibilityToggle({
    labelId,
    value,
    onChange,
    requiresUsernameForPublic = false,
    onRequireUsername
}: BinderVisibilityToggleProps) {
    return (
        <div role='group' aria-labelledby={labelId} className='space-y-1.5'>
            <span id={labelId} className='block text-sm font-medium leading-none'>
                Visibility
            </span>
            <div className='grid grid-cols-2 rounded-md border border-border bg-muted/40 p-0.5'>
                <button
                    type='button'
                    aria-pressed={value === BinderVisibility.PUBLIC}
                    onClick={() => {
                        if (requiresUsernameForPublic) {
                            onRequireUsername?.();
                            return;
                        }
                        onChange(BinderVisibility.PUBLIC);
                    }}
                    className={`rounded-sm px-2 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        value === BinderVisibility.PUBLIC
                            ? 'bg-card text-foreground shadow-sm'
                            : 'text-muted-foreground hover:text-foreground'
                    }`}
                >
                    Public
                </button>
                <button
                    type='button'
                    aria-pressed={value === BinderVisibility.PRIVATE}
                    onClick={() => onChange(BinderVisibility.PRIVATE)}
                    className={`rounded-sm px-2 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        value === BinderVisibility.PRIVATE
                            ? 'bg-card text-foreground shadow-sm'
                            : 'text-muted-foreground hover:text-foreground'
                    }`}
                >
                    Private
                </button>
            </div>
        </div>
    );
}

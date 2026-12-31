'use client';

import * as React from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/src/components/ui/dialog';
import {
    Drawer,
    DrawerContent,
    DrawerDescription,
    DrawerFooter,
    DrawerHeader,
    DrawerTitle
} from '@/src/components/ui/drawer';
import { useIsSmUp } from '@/hooks/useMediaQuery';
import { cn } from '@/src/lib/utils';

export interface ResponsiveModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: React.ReactNode;
    description?: React.ReactNode;
    footer?: React.ReactNode;
    children: React.ReactNode;
    /** Dialog content wrapper classes (max width / scroll). */
    contentClassName?: string;
    /** Drawer content wrapper classes (max height). */
    drawerContentClassName?: string;
    footerClassName?: string;
    /** Keep the Dialog on every viewport (no mobile Drawer). */
    dialogOnly?: boolean;
}

/**
 * Shared modal shell: centered Dialog on `sm+`, bottom Drawer below that,
 * with identical header / scrolling body / footer slots.
 */
export function ResponsiveModal({
    open,
    onOpenChange,
    title,
    description,
    footer,
    children,
    contentClassName,
    drawerContentClassName,
    footerClassName,
    dialogOnly = false
}: ResponsiveModalProps) {
    const isDesktop = useIsSmUp();

    if (isDesktop || dialogOnly) {
        return (
            <Dialog open={open} onOpenChange={onOpenChange}>
                <DialogContent className={contentClassName}>
                    <DialogHeader>
                        <DialogTitle className='flex items-center gap-2 pr-6'>
                            {title}
                        </DialogTitle>
                        {description != null && (
                            <DialogDescription>{description}</DialogDescription>
                        )}
                    </DialogHeader>
                    {children}
                    {footer != null && (
                        <DialogFooter className={footerClassName}>{footer}</DialogFooter>
                    )}
                </DialogContent>
            </Dialog>
        );
    }

    return (
        <Drawer open={open} onOpenChange={onOpenChange}>
            <DrawerContent className={cn('max-h-[88dvh]', drawerContentClassName)}>
                <DrawerHeader className='text-left'>
                    <DrawerTitle className='flex items-center gap-2'>{title}</DrawerTitle>
                    {description != null && (
                        <DrawerDescription>{description}</DrawerDescription>
                    )}
                </DrawerHeader>
                <div className='overflow-y-auto px-4 pb-2'>{children}</div>
                {footer != null && (
                    <DrawerFooter className={footerClassName}>{footer}</DrawerFooter>
                )}
            </DrawerContent>
        </Drawer>
    );
}

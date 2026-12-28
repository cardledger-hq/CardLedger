'use client';

import { usePathname } from 'next/navigation';
import { Bookmark, BookOpen, LayoutGrid, LineChart } from 'lucide-react';
import { SectionSubNav, type SectionSubNavItem } from '@/src/components/layout/SectionSubNav';
import { useWishlistStore } from '@/src/lib/store/wishlistStore';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { useBinderStore } from '@/src/lib/store/binderStore';
import { resolveBindersNavState } from '@/src/shared-types/binderView';

export function DashboardSubNav() {
    const pathname = usePathname();
    const collectionCount = useCollectionStore((s) => s.entries.length);
    const binders = useBinderStore((s) => s.binders);
    const lastOpenedBinderId = useBinderStore((s) => s.lastOpenedBinderId);
    const setLastOpenedBinderId = useBinderStore((s) => s.setLastOpenedBinderId);
    const binderCount = binders.length;
    const wishlistCount = useWishlistStore((s) => s.items.length);

    const { href: bindersHref, isInsideSpecificBinder } = resolveBindersNavState(
        pathname,
        binders,
        lastOpenedBinderId
    );

    const tabs: SectionSubNavItem[] = [
        {
            id: 'collection',
            href: '/dashboard',
            label: 'Collection',
            icon: LayoutGrid,
            exact: true,
            count: collectionCount > 0 ? collectionCount : undefined
        },
        {
            id: 'portfolio',
            href: '/dashboard/portfolio',
            label: 'Portfolio',
            icon: LineChart
        },
        {
            id: 'binders',
            href: bindersHref,
            matchPrefix: '/dashboard/binders',
            label: 'Binders',
            icon: BookOpen,
            count: binderCount > 0 ? binderCount : undefined,
            onClick: isInsideSpecificBinder ? () => setLastOpenedBinderId(null) : undefined
        },
        {
            id: 'wishlist',
            href: '/dashboard/wishlist',
            label: 'Wishlist',
            icon: Bookmark,
            count: wishlistCount > 0 ? wishlistCount : undefined
        }
    ];

    return <SectionSubNav ariaLabel='Dashboard sections' items={tabs} variant='standalone' />;
}

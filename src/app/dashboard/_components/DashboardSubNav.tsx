'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bookmark, BookOpen, LayoutGrid, LineChart } from 'lucide-react';
import { useWishlistStore } from '@/src/lib/store/wishlistStore';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { useBinderStore } from '@/src/lib/store/binderStore';

interface SubNavTab {
    href: string;
    matchPrefix?: string;
    label: string;
    icon: React.ElementType;
    exact?: boolean;
    count?: number;
    onClick?: () => void;
}

export function DashboardSubNav() {
    const pathname = usePathname();
    const collectionCount = useCollectionStore((s) => s.entries.length);
    const binders = useBinderStore((s) => s.binders);
    const lastOpenedBinderId = useBinderStore((s) => s.lastOpenedBinderId);
    const setLastOpenedBinderId = useBinderStore((s) => s.setLastOpenedBinderId);
    const binderCount = binders.length;
    const wishlistCount = useWishlistStore((s) => s.items.length);

    const isInsideSpecificBinder =
        pathname.startsWith('/dashboard/binders/') && pathname !== '/dashboard/binders';
    const activeBinderExists =
        lastOpenedBinderId !== null && binders.some((b) => b.id === lastOpenedBinderId);
    const bindersHref =
        !isInsideSpecificBinder && activeBinderExists
            ? `/dashboard/binders/${lastOpenedBinderId}`
            : '/dashboard/binders';

    const tabs: SubNavTab[] = [
        {
            href: '/dashboard',
            label: 'Collection',
            icon: LayoutGrid,
            exact: true,
            count: collectionCount > 0 ? collectionCount : undefined
        },
        {
            href: '/dashboard/portfolio',
            label: 'Portfolio',
            icon: LineChart
        },
        {
            href: bindersHref,
            matchPrefix: '/dashboard/binders',
            label: 'Binders',
            icon: BookOpen,
            count: binderCount > 0 ? binderCount : undefined,
            onClick: isInsideSpecificBinder ? () => setLastOpenedBinderId(null) : undefined
        },
        {
            href: '/dashboard/wishlist',
            label: 'Wishlist',
            icon: Bookmark,
            count: wishlistCount > 0 ? wishlistCount : undefined
        }
    ];

    return (
        <nav
            aria-label='Dashboard sections'
            className='flex items-center gap-0.5 overflow-x-auto border-b border-border pb-px sm:gap-1'
        >
            {tabs.map((tab) => {
                const Icon = tab.icon;
                const matchBase = tab.matchPrefix ?? tab.href;
                const isActive = tab.exact
                    ? pathname === matchBase
                    : pathname === matchBase || pathname.startsWith(`${matchBase}/`);

                return (
                    <Link
                        key={tab.label}
                        href={tab.href}
                        onClick={tab.onClick}
                        aria-current={isActive ? 'page' : undefined}
                        className={`relative inline-flex shrink-0 items-center gap-1.5 border-b-2 px-2 py-2.5 text-[13px] font-medium transition-colors sm:gap-2 sm:px-3.5 sm:text-sm ${
                            isActive
                                ? 'border-primary text-foreground'
                                : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'
                        }`}
                    >
                        <Icon className='hidden h-4 w-4 sm:block' />
                        <span>{tab.label}</span>
                        {tab.count !== undefined && (
                            <span
                                className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none ${
                                    isActive
                                        ? 'bg-primary text-primary-foreground'
                                        : 'bg-muted text-muted-foreground'
                                }`}
                            >
                                {tab.count}
                            </span>
                        )}
                    </Link>
                );
            })}
        </nav>
    );
}

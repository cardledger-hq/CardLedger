'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bookmark, BookOpen, LayoutGrid, LineChart } from 'lucide-react';
import { useWishlistStore } from '@/src/lib/store/wishlistStore';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { useBinderStore } from '@/src/lib/store/binderStore';

interface SubNavTab {
    href: string;
    label: string;
    icon: React.ElementType;
    exact?: boolean;
    count?: number;
}

export function DashboardSubNav() {
    const pathname = usePathname();
    const collectionCount = useCollectionStore((s) => s.entries.length);
    const binderCount = useBinderStore((s) => s.binders.length);
    const wishlistCount = useWishlistStore((s) => s.items.length);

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
            href: '/dashboard/binders',
            label: 'Binders',
            icon: BookOpen,
            count: binderCount > 0 ? binderCount : undefined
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
                const isActive = tab.exact
                    ? pathname === tab.href
                    : pathname === tab.href || pathname.startsWith(`${tab.href}/`);

                return (
                    <Link
                        key={tab.href}
                        href={tab.href}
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

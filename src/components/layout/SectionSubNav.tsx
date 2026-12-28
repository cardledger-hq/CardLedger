'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Lock } from 'lucide-react';

export interface SectionSubNavItem {
    id: string;
    href: string;
    matchPrefix?: string;
    label: string;
    icon?: React.ElementType;
    exact?: boolean;
    count?: number;
    locked?: boolean;
    onClick?: () => void;
}

export interface SectionSubNavProps {
    ariaLabel: string;
    items: readonly SectionSubNavItem[];
    variant?: 'standalone' | 'card-footer';
    caseInsensitive?: boolean;
    className?: string;
}

function normalizePath(path: string, caseInsensitive: boolean): string {
    const trimmed = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
    return caseInsensitive ? trimmed.toLowerCase() : trimmed;
}

export function SectionSubNav({
    ariaLabel,
    items,
    variant = 'standalone',
    caseInsensitive = false,
    className
}: SectionSubNavProps) {
    const pathname = usePathname() ?? '';
    const normPath = normalizePath(pathname, caseInsensitive);

    const navClasses =
        variant === 'card-footer'
            ? `flex items-center gap-0.5 overflow-x-auto border-t border-border/70 px-3 sm:gap-1 sm:px-5 ${className ?? ''}`
            : `flex items-center gap-0.5 overflow-x-auto border-b border-border pb-px sm:gap-1 ${className ?? ''}`;

    const paddingClasses = variant === 'card-footer' ? 'px-2.5 py-3 sm:px-3.5' : 'px-2 py-2.5 sm:px-3.5';

    return (
        <nav aria-label={ariaLabel} className={navClasses}>
            {items.map((item) => {
                const Icon = item.icon;
                const matchBase = normalizePath(item.matchPrefix ?? item.href, caseInsensitive);
                const isActive = item.exact
                    ? normPath === matchBase
                    : normPath === matchBase || normPath.startsWith(`${matchBase}/`);

                return (
                    <Link
                        key={item.id}
                        href={item.href}
                        onClick={item.onClick}
                        aria-current={isActive ? 'page' : undefined}
                        className={`relative inline-flex shrink-0 items-center gap-1.5 border-b-2 text-[13px] font-medium transition-colors sm:gap-2 sm:text-sm ${paddingClasses} ${
                            isActive
                                ? 'border-primary text-foreground'
                                : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'
                        }`}
                    >
                        {item.locked && (
                            <Lock
                                className='h-3 w-3 shrink-0 text-muted-foreground'
                                aria-hidden='true'
                            />
                        )}
                        {Icon && <Icon className='hidden h-4 w-4 sm:block' aria-hidden='true' />}
                        <span>{item.label}</span>
                        {item.count !== undefined && (
                            <span
                                className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none ${
                                    isActive
                                        ? 'bg-primary text-primary-foreground'
                                        : 'bg-muted text-muted-foreground'
                                }`}
                            >
                                {item.count}
                            </span>
                        )}
                    </Link>
                );
            })}
        </nav>
    );
}

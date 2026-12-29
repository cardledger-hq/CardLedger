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

    const isCardFooter = variant === 'card-footer';

    const navClasses = isCardFooter
        ? `flex items-center gap-0.5 overflow-x-auto border-t border-border/70 px-2.5 sm:gap-1 sm:px-4 ${className ?? ''}`
        : `flex items-center gap-0.5 overflow-x-auto border-b border-border pb-px sm:gap-1 ${className ?? ''}`;

    const linkSizeClasses = isCardFooter
        ? 'px-2.5 py-2 text-xs sm:px-3 sm:text-[13px]'
        : 'px-2 py-2.5 text-[13px] sm:gap-2 sm:px-3.5 sm:text-sm';

    const iconSizeClasses = isCardFooter ? 'hidden h-3.5 w-3.5 sm:block' : 'hidden h-4 w-4 sm:block';
    const countTextClasses = isCardFooter ? 'text-[10px]' : 'text-[11px]';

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
                        className={`relative inline-flex shrink-0 items-center gap-1.5 border-b-2 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${linkSizeClasses} ${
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
                        {Icon && <Icon className={iconSizeClasses} aria-hidden='true' />}
                        <span>{item.label}</span>
                        {item.count !== undefined && (
                            <span
                                className={`rounded-full px-1.5 py-0.5 font-semibold tabular-nums leading-none ${countTextClasses} ${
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

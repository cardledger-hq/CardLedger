'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useBinderStore } from '@/src/lib/store/binderStore';
import { resolveBindersNavState } from '@/src/shared-types/binderView';

export interface HeaderNavItem {
    href: string;
    label: string;
    /** Match pathname exactly (used for `/collection` so Portfolio/Binders don't highlight Collection). */
    exact?: boolean;
    /** Extra prefix used for active-state matching (e.g. `/binders`). */
    matchPrefix?: string;
    /** Only render at `lg` and up (Portfolio lives in UserNav below that breakpoint). */
    lgOnly?: boolean;
}

/** Catalog: public card database. */
export const catalogNavItems: HeaderNavItem[] = [
    { href: '/cards', label: 'Cards' },
    { href: '/sets', label: 'Sets' }
];

/** Personal workspace: collection tools (also Guest Mode-ready for #146). */
export const workspaceNavItems: HeaderNavItem[] = [
    { href: '/collection', label: 'Collection', exact: true },
    { href: '/binders', label: 'Binders', matchPrefix: '/binders' },
    {
        href: '/portfolio',
        label: 'Portfolio',
        matchPrefix: '/portfolio',
        lgOnly: true
    },
    { href: '/wishlist', label: 'Wishlist', matchPrefix: '/wishlist' }
];

const DESKTOP_LINK_CLASSNAMES =
    'whitespace-nowrap rounded-md px-1.5 py-1 text-xs font-medium transition-colors hover:text-primary lg:text-[13px]';
const MOBILE_LINK_CLASSNAMES =
    'flex items-center justify-between rounded-md transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground text-xl';

function Badge({ count }: { count: number }) {
    return (
        <span className='rounded-full bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground'>
            {count}
        </span>
    );
}

export interface NavLinkProps {
    href: string;
    label: string;
    /** Match the pathname exactly instead of by prefix (e.g. `/collection`). */
    exact?: boolean;
    /** Prefix used for active-state matching when it differs from `href`. */
    matchPrefix?: string;
    /** Skip pathname matching and use this value (binders link resolves its own href). */
    active?: boolean;
    /** `desktop` renders the header pill, `mobile` the sheet row. */
    variant?: 'desktop' | 'mobile';
    /** Desktop: workspace styling (active pill, accent hover when inactive). */
    workspace?: boolean;
    /** Desktop: keep the accent hover background while active (binders link). */
    hoverAccentOnActive?: boolean;
    /** Mobile: count badge, rendered when > 0. */
    badge?: number;
    /** Extra classes appended to the link (e.g. `hidden lg:inline`). */
    className?: string;
    onClick?: () => void;
}

/** Shared nav link: active-state matching plus header/sheet styling. */
export function NavLink({
    href,
    label,
    exact,
    matchPrefix,
    active,
    variant = 'desktop',
    workspace = false,
    hoverAccentOnActive = false,
    badge,
    className,
    onClick
}: NavLinkProps) {
    const pathname = usePathname();

    let isActive: boolean;
    if (active !== undefined) {
        isActive = active;
    } else {
        const basePath = (matchPrefix ?? href).split('?')[0];
        isActive =
            exact
                ? pathname === basePath
                : pathname === basePath || pathname.startsWith(`${basePath}/`);
    }

    if (variant === 'mobile') {
        return (
            <Link
                href={href}
                className={`${MOBILE_LINK_CLASSNAMES} ${
                    isActive ? 'font-semibold text-accent-foreground' : 'text-muted-foreground'
                } ${className ?? ''}`}
                onClick={onClick}
            >
                <span>{label}</span>
                {badge !== undefined && badge > 0 && <Badge count={badge} />}
            </Link>
        );
    }

    const stateClassNames = isActive
        ? workspace
            ? `bg-primary/10 text-foreground${hoverAccentOnActive ? ' hover:bg-accent/50' : ''}`
            : 'text-foreground'
        : workspace
          ? 'text-foreground/80 hover:bg-accent/50'
          : 'text-muted-foreground';

    return (
        <Link
            href={href}
            aria-current={isActive ? 'page' : undefined}
            className={`${DESKTOP_LINK_CLASSNAMES} ${stateClassNames} ${className ?? ''}`}
            onClick={onClick}
        >
            {label}
        </Link>
    );
}

interface BindersNavLinkProps {
    variant?: 'desktop' | 'mobile';
    /** Mobile: binder count badge. */
    badge?: number;
    /** Extra classes appended to the link (e.g. `hidden lg:inline`). */
    className?: string;
    /** Clear `lastOpenedBinderId` when clicking from inside a specific binder (mobile sheet). */
    clearLastOpened?: boolean;
    onNavigate?: () => void;
}

/** Binders link re-targets to the last opened binder when appropriate. */
export function BindersNavLink({
    variant = 'desktop',
    badge,
    className,
    clearLastOpened,
    onNavigate
}: BindersNavLinkProps) {
    const pathname = usePathname();
    const binders = useBinderStore((s) => s.binders);
    const lastOpenedBinderId = useBinderStore((s) => s.lastOpenedBinderId);
    const setLastOpenedBinderId = useBinderStore((s) => s.setLastOpenedBinderId);

    const { href, isInsideSpecificBinder } = resolveBindersNavState(
        pathname,
        binders,
        lastOpenedBinderId
    );

    return (
        <NavLink
            href={href}
            label='Binders'
            active={isInsideSpecificBinder || pathname === '/binders'}
            variant={variant}
            workspace
            hoverAccentOnActive
            badge={badge}
            className={className}
            onClick={() => {
                if (clearLastOpened && isInsideSpecificBinder) {
                    setLastOpenedBinderId(null);
                }
                onNavigate?.();
            }}
        />
    );
}

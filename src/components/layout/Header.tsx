'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { buildSignInHref } from '@/src/lib/authRedirect';
import { MobileNav } from './MobileNav';
import { HeaderSearchBar } from '../search/HeaderSearchBar';
import { ThemeToggle } from './ThemeToggle';
import { CurrencyToggle } from './CurrencyToggle';
import { Button } from '../ui/button';
import { UserNav } from './UserNav';
import { useAuthSession } from '@/src/providers/SessionProvider';
import { useIsOffline } from '@/src/providers/OfflineProvider';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import {
    BindersNavLink,
    NavLink,
    catalogNavItems,
    workspaceNavItems
} from './NavLink';
import { WifiOff } from 'lucide-react';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger
} from '@/src/components/ui/tooltip';

function HeaderSearchSlot() {
    const pathname = usePathname();
    const isCardsPage = pathname === '/cards';
    const isSetPage = pathname.startsWith('/sets/');

    if (isCardsPage || isSetPage) {
        return null;
    }

    return <HeaderSearchBar />;
}

function HeaderSignInLink() {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const qs = searchParams.toString();
    const currentPath = qs ? `${pathname}?${qs}` : pathname;
    return (
        <Button asChild variant='ghost' size='sm' className='text-sm'>
            <Link href={buildSignInHref(currentPath)}>Sign In</Link>
        </Button>
    );
}

function WorkspaceNavLinks() {
    return (
        <>
            {workspaceNavItems.map((item) =>
                item.href === '/binders' ? (
                    <BindersNavLink
                        key={item.href}
                        className={item.lgOnly ? 'hidden lg:inline' : undefined}
                    />
                ) : (
                    <NavLink
                        key={item.href}
                        href={item.href}
                        label={item.label}
                        exact={item.exact}
                        matchPrefix={item.matchPrefix}
                        workspace
                        className={item.lgOnly ? 'hidden lg:inline' : undefined}
                    />
                )
            )}
        </>
    );
}

export function Header() {
    const { data: session } = useAuthSession();
    const user = session?.user;
    const isOffline = useIsOffline();
    const isAdmin = useIsAdmin();

    return (
        <header className='sticky top-0 z-50 w-full border-b border-border bg-card'>
            <div className='container flex h-14 max-w-screen-2xl items-center justify-between gap-3 px-4 md:px-8'>
                {/* Logo + hybrid nav (Catalog | Workspace) */}
                <div className='flex min-w-0 items-center gap-4 md:gap-6'>
                    <Link href='/' className='flex shrink-0 items-center gap-2 text-xl font-bold'>
                        CardLedger
                    </Link>

                    {/* Desktop navigation: Catalog + Personal Workspace on the main bar */}
                    <nav
                        aria-label='Primary'
                        className='hidden items-center gap-2.5 text-xs font-medium md:flex lg:gap-4'
                    >
                        {catalogNavItems.map((item) => (
                            <Suspense
                                key={item.href}
                                fallback={
                                    <Link
                                        href={item.href}
                                        className='whitespace-nowrap text-xs font-medium text-muted-foreground transition-colors hover:text-primary lg:text-[13px]'
                                    >
                                        {item.label}
                                    </Link>
                                }
                            >
                                <NavLink href={item.href} label={item.label} />
                            </Suspense>
                        ))}

                        {/* Divider between Catalog and Personal Workspace.
                            dark:bg-muted-foreground/40 — dark --border (zinc-800) is too dim here. */}
                        <span
                            aria-hidden='true'
                            className='mx-1 h-4 w-px shrink-0 bg-border dark:bg-muted-foreground/40'
                        />

                        <Suspense
                            fallback={
                                <>
                                    {workspaceNavItems.map((item) => (
                                        <Link
                                            key={item.href}
                                            href={item.href}
                                            className={`whitespace-nowrap text-xs font-medium text-muted-foreground transition-colors hover:text-primary lg:text-[13px] ${
                                                item.lgOnly ? 'hidden lg:inline' : ''
                                            }`}
                                        >
                                            {item.label}
                                        </Link>
                                    ))}
                                </>
                            }
                        >
                            <WorkspaceNavLinks />
                        </Suspense>

                        {isAdmin && (
                            <Suspense
                                fallback={
                                    <Link
                                        href='/admin/analytics'
                                        className='whitespace-nowrap text-xs font-medium text-muted-foreground transition-colors hover:text-primary lg:text-[13px]'
                                    >
                                        Analytics
                                    </Link>
                                }
                            >
                                <NavLink href='/admin/analytics' label='Analytics' />
                            </Suspense>
                        )}
                    </nav>
                </div>

                {/* Desktop actions group */}
                <div className='flex items-center gap-3 md:gap-4'>
                    {/* Global search is xl+ so 768–1279 keeps the workspace links uncrowded;
                        /cards still exposes in-page search at every breakpoint. */}
                    <div className='hidden w-full max-w-xs items-center space-x-2 xl:flex 2xl:max-w-sm'>
                        <Suspense fallback={<HeaderSearchBar />}>
                            <HeaderSearchSlot />
                        </Suspense>
                    </div>

                    <div className='hidden items-center gap-2 md:flex'>
                        {/* Logged out */}
                        {!user && (
                            <Suspense
                                fallback={
                                    <Button asChild variant='ghost' size='sm' className='text-sm'>
                                        <Link href='/sign-in'>Sign In</Link>
                                    </Button>
                                }
                            >
                                <HeaderSignInLink />
                            </Suspense>
                        )}
                        {isOffline && (
                            <TooltipProvider>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <span className='flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-500'>
                                            <WifiOff className='h-3.5 w-3.5' />
                                            <span className='hidden lg:inline'>Offline</span>
                                        </span>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                        <p className='text-xs'>
                                            You&apos;re offline — browsing cached data
                                        </p>
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        )}
                        {/* Logged in */}
                        {user && <UserNav user={user} />}
                        <CurrencyToggle />
                        <ThemeToggle />
                    </div>

                    {/* Mobile navigation toggle */}
                    <div className='flex items-center md:hidden'>
                        {isOffline && (
                            <TooltipProvider>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <WifiOff className='mr-2 h-5 w-5 text-amber-500' />
                                    </TooltipTrigger>
                                    <TooltipContent>
                                        <p>You&apos;re offline — browsing cached data</p>
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        )}
                        <MobileNav />
                    </div>
                </div>
            </div>
        </header>
    );
}

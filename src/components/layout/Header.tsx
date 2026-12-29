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
import { WifiOff } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/src/components/ui/tooltip';

export const navItems = [
    { href: '/', label: 'Home' },
    { href: '/dashboard', label: 'Dashboard' },
    { href: '/cards', label: 'Cards' },
    { href: '/sets', label: 'Sets' }
];

function ActiveNavLink({ href, label }: { href: string; label: string }) {
    const pathname = usePathname();
    const basePath = href.split('?')[0];
    const isActive =
        basePath === '/' ? pathname === '/' : pathname.startsWith(basePath);

    return (
        <Link
            href={href}
            className={`text-base font-medium transition-colors hover:text-primary ${
                isActive ? 'text-foreground' : 'text-muted-foreground'
            }`}
        >
            {label}
        </Link>
    );
}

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

export function Header() {
    const { data: session } = useAuthSession();
    const user = session?.user;
    const isOffline = useIsOffline();
    const isAdmin = useIsAdmin();

    return (
        <header className='sticky top-0 z-50 w-full border-b border-border bg-card'>
            <div className='container flex h-14 max-w-screen-2xl items-center justify-between px-4 md:px-8'>
                {/* Logo + Desktop nav grouped */}
                <div className='flex items-center gap-8'>
                    <Link
                        href='/'
                        className='mr-4 flex items-center gap-2 space-x-2 text-xl font-bold md:mr-2'
                    >
                        CardLedger
                    </Link>

                    {/* Desktop navigation */}
                    <nav className='hidden items-center gap-6 text-sm font-medium md:flex'>
                        {navItems.map((item) => (
                            <Suspense
                                key={item.href}
                                fallback={
                                    <Link
                                        href={item.href}
                                        className='text-base font-medium text-muted-foreground transition-colors hover:text-primary'
                                    >
                                        {item.label}
                                    </Link>
                                }
                            >
                                <ActiveNavLink href={item.href} label={item.label} />
                            </Suspense>
                        ))}
                        {isAdmin && (
                            <Suspense
                                fallback={
                                    <Link
                                        href='/admin/analytics'
                                        className='text-base font-medium text-muted-foreground transition-colors hover:text-primary'
                                    >
                                        Analytics
                                    </Link>
                                }
                            >
                                <ActiveNavLink href='/admin/analytics' label='Analytics' />
                            </Suspense>
                        )}
                    </nav>
                </div>

                {/* Desktop actions group */}
                <div className='flex items-center gap-4'>
                    <div className='hidden w-full max-w-sm items-center space-x-2 md:flex'>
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
                                        <p className='text-xs'>You&apos;re offline — browsing cached data</p>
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

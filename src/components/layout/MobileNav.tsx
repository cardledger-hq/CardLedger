'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { buildSignInHref } from '@/src/lib/authRedirect';
import { HeaderSearchBar } from '../search/HeaderSearchBar';
import { Activity, LogOut, Menu, Settings, User, X } from 'lucide-react';
import { Button } from '../ui/button';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
    SheetClose,
    SheetFooter
} from '@/src/components/ui/sheet';
import { catalogNavItems, workspaceNavItems } from './Header';
import { ThemeToggle } from './ThemeToggle';
import { CurrencyToggle } from './CurrencyToggle';
import { useAuthSession } from '@/src/providers/SessionProvider';
import { useBinderStore } from '@/src/lib/store/binderStore';
import { useWishlistStore } from '@/src/lib/store/wishlistStore';
import { useProfileStore } from '@/src/lib/store/profileStore';
import { useCardStore } from '@/src/lib/store/cardStore';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { UserAvatar } from '@/src/components/profile/UserAvatar';
import { ClaimUsernameModal } from '@/src/components/profile/ClaimUsernameModal';
import { resolveBindersNavState } from '@/src/shared-types/binderView';
import { signOutAndClearLocalData } from '@/src/lib/logoutCleanup';

const NavLinkInner = ({
    href,
    label,
    onClick,
    exact = false,
    badge,
    indented = false
}: {
    href: string;
    label: string;
    onClick: () => void;
    exact?: boolean;
    badge?: number;
    indented?: boolean;
}) => {
    const pathname = usePathname();
    const basePath = href.split('?')[0];
    const isActive =
        exact || basePath === '/'
            ? pathname === basePath
            : pathname === basePath || pathname.startsWith(`${basePath}/`);

    return (
        <Link
            href={href}
            className={`flex items-center justify-between rounded-md transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground ${
                indented ? 'pl-4 text-base' : 'text-xl'
            } ${isActive ? 'font-semibold text-accent-foreground' : 'text-muted-foreground'}`}
            onClick={onClick}
        >
            <span>{label}</span>
            {badge !== undefined && badge > 0 && (
                <span className='rounded-full bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground'>
                    {badge}
                </span>
            )}
        </Link>
    );
};

const NavLink = (props: {
    href: string;
    label: string;
    onClick: () => void;
    exact?: boolean;
    badge?: number;
    indented?: boolean;
}) => (
    <Suspense
        fallback={
            <Link
                href={props.href}
                className={`flex items-center justify-between rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground ${
                    props.indented ? 'pl-4 text-base' : 'text-xl'
                }`}
                onClick={props.onClick}
            >
                <span>{props.label}</span>
                {props.badge !== undefined && props.badge > 0 && (
                    <span className='rounded-full bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground'>
                        {props.badge}
                    </span>
                )}
            </Link>
        }
    >
        <NavLinkInner {...props} />
    </Suspense>
);

function BindersNavLinkInner({ onCloseMenu, badge }: { onCloseMenu: () => void; badge?: number }) {
    const pathname = usePathname();
    const binders = useBinderStore((s) => s.binders);
    const lastOpenedBinderId = useBinderStore((s) => s.lastOpenedBinderId);
    const setLastOpenedBinderId = useBinderStore((s) => s.setLastOpenedBinderId);

    const { href, isInsideSpecificBinder } = resolveBindersNavState(
        pathname,
        binders,
        lastOpenedBinderId
    );
    const isActive =
        pathname === '/dashboard/binders' || pathname.startsWith('/dashboard/binders/');

    return (
        <Link
            href={href}
            className={`flex items-center justify-between rounded-md text-xl transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground ${
                isActive ? 'font-semibold text-accent-foreground' : 'text-muted-foreground'
            }`}
            onClick={() => {
                if (isInsideSpecificBinder) {
                    setLastOpenedBinderId(null);
                }
                onCloseMenu();
            }}
        >
            <span>Binders</span>
            {badge !== undefined && badge > 0 && (
                <span className='rounded-full bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground'>
                    {badge}
                </span>
            )}
        </Link>
    );
}

function MobileSignInButton({ onClose }: { onClose: () => void }) {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const qs = searchParams.toString();
    const currentPath = qs ? `${pathname}?${qs}` : pathname;
    return (
        <Button asChild className='w-full' onClick={onClose}>
            <Link href={buildSignInHref(currentPath)}>Sign In</Link>
        </Button>
    );
}

export function MobileNav() {
    const router = useRouter();
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [claimModalOpen, setClaimModalOpen] = useState(false);
    const { data: session, isPending } = useAuthSession();
    const binderCount = useBinderStore((s) => s.binders.length);
    const wishlistCount = useWishlistStore((s) => s.items.length);
    const profile = useProfileStore((s) => s.profile);
    const cardMap = useCardStore((s) => s.cardMap);
    const isAdmin = useIsAdmin();

    const activeUsername =
        profile?.username ??
        (session?.user as { username?: string | null } | undefined)?.username ??
        null;
    const activeDisplayUsername =
        profile?.displayUsername ??
        (session?.user as { displayUsername?: string | null } | undefined)?.displayUsername ??
        activeUsername;
    const avatarCardId = profile?.avatarCardId ?? null;
    const avatarImageKey = avatarCardId ? (cardMap.get(avatarCardId)?.img ?? null) : null;

    return (
        <div className='md:hidden'>
            <Sheet open={isMenuOpen} onOpenChange={setIsMenuOpen}>
                <SheetTrigger aria-label='Open navigation menu'>
                    <Menu className='h-8 w-8' />
                </SheetTrigger>
                <SheetContent className='flex w-[70%] flex-col border-border bg-card p-0 text-card-foreground'>
                    <SheetHeader className='flex flex-row items-center justify-between p-4'>
                        <SheetTitle className='text-2xl text-primary'>
                            <Link href='/' className='text-3xl'>
                                CardLedger
                            </Link>
                        </SheetTitle>
                        <SheetDescription className='sr-only'>
                            Main navigation menu.
                        </SheetDescription>

                        <SheetClose asChild>
                            <Button
                                variant='secondary'
                                size='icon'
                                className='absolute right-4 top-4 h-8 w-8 rounded-md bg-secondary'
                            >
                                <X className='!h-6 !w-6 text-foreground' />
                                <span className='sr-only'>Close</span>
                            </Button>
                        </SheetClose>
                    </SheetHeader>

                    <div className='p-4'>
                        <HeaderSearchBar
                            onSuggestionClick={() => setIsMenuOpen(false)}
                            className='dark:bg-secondary'
                        />
                    </div>

                    <div className='mt-2 flex flex-grow flex-col gap-5 overflow-y-auto px-6 py-4'>
                        {/* Catalog */}
                        <div className='flex flex-col gap-3'>
                            <p className='text-xs font-semibold uppercase tracking-wide text-muted-foreground/70'>
                                Catalog
                            </p>
                            {catalogNavItems.map((item) => (
                                <NavLink
                                    key={item.href}
                                    href={item.href}
                                    label={item.label}
                                    onClick={() => setIsMenuOpen(false)}
                                />
                            ))}
                        </div>

                        {/* Personal Workspace — same for signed-in & Guest Mode (#146) */}
                        <div className='flex flex-col gap-3'>
                            <p className='text-xs font-semibold uppercase tracking-wide text-muted-foreground/70'>
                                Workspace
                            </p>
                            {workspaceNavItems.map((item) => {
                                if (item.href === '/dashboard/binders') {
                                    return (
                                        <Suspense
                                            key={item.href}
                                            fallback={
                                                <Link
                                                    href='/dashboard/binders'
                                                    className='flex items-center justify-between rounded-md text-xl text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground'
                                                    onClick={() => setIsMenuOpen(false)}
                                                >
                                                    <span>Binders</span>
                                                    {binderCount > 0 && (
                                                        <span className='rounded-full bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground'>
                                                            {binderCount}
                                                        </span>
                                                    )}
                                                </Link>
                                            }
                                        >
                                            <BindersNavLinkInner
                                                badge={binderCount}
                                                onCloseMenu={() => setIsMenuOpen(false)}
                                            />
                                        </Suspense>
                                    );
                                }
                                return (
                                    <NavLink
                                        key={item.href}
                                        href={item.href}
                                        label={item.label}
                                        exact={item.exact}
                                        badge={
                                            item.href === '/dashboard/wishlist'
                                                ? wishlistCount
                                                : undefined
                                        }
                                        onClick={() => setIsMenuOpen(false)}
                                    />
                                );
                            })}
                        </div>

                        {isAdmin && (
                            <NavLink
                                href='/admin/analytics'
                                label='Analytics'
                                onClick={() => setIsMenuOpen(false)}
                            />
                        )}
                    </div>
                    <SheetFooter className='mt-auto flex flex-col gap-4 border-t border-border bg-muted/20 p-6 sm:justify-start'>
                        {!isPending && session?.user ? (
                            // LOGGED IN
                            <div className='flex w-full flex-col gap-4 p-0'>
                                <div className='flex items-center justify-between gap-3'>
                                    <UserAvatar
                                        name={session.user.name}
                                        username={activeDisplayUsername}
                                        image={session.user.image}
                                        avatarCardId={avatarCardId}
                                        avatarImageKey={avatarImageKey}
                                        avatarCrop={profile?.avatarCrop ?? null}
                                        sizeClass='h-10 w-10'
                                        sizes='80px'
                                    />

                                    <div className='flex min-w-0 flex-1 flex-col overflow-hidden text-left'>
                                        <span className='truncate text-sm font-medium'>
                                            {session.user.name}
                                        </span>
                                        <span className='truncate text-xs text-muted-foreground'>
                                            {activeDisplayUsername
                                                ? `@${activeDisplayUsername}`
                                                : session.user.email}
                                        </span>
                                    </div>
                                    <div className='flex items-center gap-1'>
                                        <CurrencyToggle />
                                        <ThemeToggle />
                                        <span className='sr-only'>Toggle</span>
                                    </div>
                                </div>

                                <div className='grid grid-cols-2 gap-2'>
                                    {activeUsername ? (
                                        <Button
                                            asChild
                                            variant='outline'
                                            size='sm'
                                            className='h-9'
                                            onClick={() => setIsMenuOpen(false)}
                                        >
                                            <Link href={`/u/${activeUsername}`}>
                                                <User className='mr-1.5 h-3.5 w-3.5' />
                                                My Profile
                                            </Link>
                                        </Button>
                                    ) : (
                                        <Button
                                            type='button'
                                            variant='outline'
                                            size='sm'
                                            className='h-9'
                                            onClick={() => {
                                                setIsMenuOpen(false);
                                                setClaimModalOpen(true);
                                            }}
                                        >
                                            <User className='mr-1.5 h-3.5 w-3.5' />
                                            My Profile
                                        </Button>
                                    )}
                                    <Button
                                        asChild
                                        variant='outline'
                                        size='sm'
                                        className='h-9'
                                        onClick={() => setIsMenuOpen(false)}
                                    >
                                        <Link href='/settings'>
                                            <Settings className='mr-1.5 h-3.5 w-3.5' />
                                            Settings
                                        </Link>
                                    </Button>
                                </div>

                                {isAdmin && (
                                    <Button
                                        asChild
                                        variant='outline'
                                        size='sm'
                                        className='h-9 w-full'
                                        onClick={() => setIsMenuOpen(false)}
                                    >
                                        <Link href='/admin/analytics'>
                                            <Activity className='mr-1.5 h-3.5 w-3.5' />
                                            Operator Analytics
                                        </Link>
                                    </Button>
                                )}

                                <Button
                                    variant={'secondary'}
                                    size='sm'
                                    className='h-9 flex-grow'
                                    onClick={async () => {
                                        await signOutAndClearLocalData();
                                        setIsMenuOpen(false);
                                        window.location.href = '/';
                                    }}
                                >
                                    <LogOut className='h-4 w-4' />
                                    Sign Out
                                </Button>
                            </div>
                        ) : (
                            // LOGGED OUT
                            <div className='flex flex-col gap-4'>
                                <Suspense
                                    fallback={
                                        <Button
                                            asChild
                                            className='w-full'
                                            onClick={() => setIsMenuOpen(false)}
                                        >
                                            <Link href='/sign-in'>Sign In</Link>
                                        </Button>
                                    }
                                >
                                    <MobileSignInButton onClose={() => setIsMenuOpen(false)} />
                                </Suspense>
                                <div className='flex items-center gap-1'>
                                    <CurrencyToggle />
                                    <ThemeToggle />
                                    <span className='sr-only'>Theme toggle</span>
                                </div>
                            </div>
                        )}

                        <div className='text-center text-xs text-muted-foreground/50'>
                            <a
                                href='https://vietle.me'
                                target='_blank'
                                rel='noopener noreferrer'
                                className='hover:text-primary hover:underline'
                            >
                                Made by Viet Le, 2026
                            </a>
                        </div>
                    </SheetFooter>
                </SheetContent>
            </Sheet>

            <ClaimUsernameModal
                isOpen={claimModalOpen}
                onClose={() => setClaimModalOpen(false)}
                onClaimed={(slug) => router.push(`/u/${slug}`)}
            />
        </div>
    );
}

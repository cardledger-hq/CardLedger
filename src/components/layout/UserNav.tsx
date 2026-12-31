'use client';
import { useState } from 'react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger
} from '@/src/components/ui/dropdown-menu';
import {
    Activity,
    Bookmark,
    BookOpen,
    ChevronDown,
    LayoutGrid,
    LineChart,
    LogOut,
    Settings,
    User
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuthSession } from '@/src/providers/SessionProvider';
import { useBinderStore } from '@/src/lib/store/binderStore';
import { useWishlistStore } from '@/src/lib/store/wishlistStore';
import { useProfileStore } from '@/src/lib/store/profileStore';
import { useCardStore } from '@/src/lib/store/cardStore';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { UserAvatar } from '@/src/components/profile/UserAvatar';
import { ClaimUsernameModal } from '@/src/components/profile/ClaimUsernameModal';
import { signOutAndClearLocalData } from '@/src/lib/logoutCleanup';
import { workspaceNavItems } from './NavLink';

const workspaceMenuIcons: Record<string, typeof LayoutGrid> = {
    '/collection': LayoutGrid,
    '/binders': BookOpen,
    '/portfolio': LineChart,
    '/wishlist': Bookmark
};

interface UserNavProps {
    user: {
        name?: string | null;
        email?: string | null;
        image?: string | null;
    };
}

export function UserNav({ user: _serverUser }: UserNavProps) {
    const router = useRouter();
    const { data: sessionData } = useAuthSession();
    const binderCount = useBinderStore((s) => s.binders.length);
    const setLastOpenedBinderId = useBinderStore((s) => s.setLastOpenedBinderId);
    const wishlistCount = useWishlistStore((s) => s.items.length);
    const profile = useProfileStore((s) => s.profile);
    const cardMap = useCardStore((s) => s.cardMap);
    const isAdmin = useIsAdmin();
    const [claimModalOpen, setClaimModalOpen] = useState(false);

    const activeUser = sessionData?.user;

    if (!activeUser) {
        return null;
    }

    const activeUsername =
        profile?.username ??
        (activeUser as { username?: string | null }).username ??
        null;
    const activeDisplayUsername =
        profile?.displayUsername ??
        (activeUser as { displayUsername?: string | null }).displayUsername ??
        activeUsername;
    const avatarCardId = profile?.avatarCardId ?? null;
    const avatarImageKey = avatarCardId ? (cardMap.get(avatarCardId)?.img ?? null) : null;

    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button
                        type='button'
                        aria-label={
                            activeDisplayUsername
                                ? `Account menu (@${activeDisplayUsername})`
                                : 'Account menu'
                        }
                        className='inline-flex h-9 shrink-0 items-center gap-2 rounded-full p-0.5 text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:border lg:border-border lg:bg-background/80 lg:py-0 lg:pl-1 lg:pr-3'
                    >
                        <UserAvatar
                            name={activeUser.name}
                            username={activeDisplayUsername}
                            image={activeUser.image}
                            avatarCardId={avatarCardId}
                            avatarImageKey={avatarImageKey}
                            avatarCrop={profile?.avatarCrop ?? null}
                            sizeClass='h-8 w-8 lg:h-7 lg:w-7'
                            className='lg:border-0'
                            sizes='64px'
                        />
                        <span className='hidden max-w-[120px] truncate text-xs font-medium text-foreground lg:inline'>
                            {activeDisplayUsername
                                ? `@${activeDisplayUsername}`
                                : activeUser.name || 'Account'}
                        </span>
                        <ChevronDown
                            className='hidden h-3.5 w-3.5 text-muted-foreground lg:inline'
                            aria-hidden='true'
                        />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className='w-56' align='end' forceMount>
                    <DropdownMenuLabel className='font-normal'>
                        <div className='flex flex-col space-y-1'>
                            <p className='text-sm font-medium leading-none'>{activeUser.name}</p>
                            {activeDisplayUsername ? (
                                <p className='text-xs leading-none text-muted-foreground'>
                                    @{activeDisplayUsername}
                                </p>
                            ) : (
                                <p className='text-xs leading-none text-muted-foreground'>
                                    {activeUser.email}
                                </p>
                            )}
                        </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />

                    {activeUsername ? (
                        <DropdownMenuItem asChild>
                            <Link
                                href={`/u/${activeUsername}`}
                                className='flex w-full cursor-pointer items-center'
                            >
                                <User className='mr-2 h-4 w-4' />
                                <span>My Profile</span>
                            </Link>
                        </DropdownMenuItem>
                    ) : (
                        <DropdownMenuItem
                            className='cursor-pointer'
                            onSelect={(e) => {
                                e.preventDefault();
                                setClaimModalOpen(true);
                            }}
                        >
                            <User className='mr-2 h-4 w-4' />
                            <span>My Profile</span>
                        </DropdownMenuItem>
                    )}

                    <DropdownMenuItem asChild>
                        <Link href='/settings' className='flex w-full cursor-pointer items-center'>
                            <Settings className='mr-2 h-4 w-4' />
                            <span>Settings</span>
                        </Link>
                    </DropdownMenuItem>

                    {isAdmin && (
                        <DropdownMenuItem asChild>
                            <Link
                                href='/admin/analytics'
                                className='flex w-full cursor-pointer items-center'
                            >
                                <Activity className='mr-2 h-4 w-4' />
                                <span>Operator Analytics</span>
                            </Link>
                        </DropdownMenuItem>
                    )}

                    <DropdownMenuSeparator />

                    {workspaceNavItems.map((item) => {
                        const Icon = workspaceMenuIcons[item.href];
                        const badge =
                            item.href === '/binders'
                                ? binderCount
                                : item.href === '/wishlist'
                                  ? wishlistCount
                                  : undefined;

                        if (badge === undefined) {
                            return (
                                <DropdownMenuItem asChild key={item.href}>
                                    <Link
                                        href={item.href}
                                        className='flex w-full cursor-pointer items-center'
                                    >
                                        <Icon className='mr-2 h-4 w-4' />
                                        <span>{item.label}</span>
                                    </Link>
                                </DropdownMenuItem>
                            );
                        }

                        return (
                            <DropdownMenuItem asChild key={item.href}>
                                <Link
                                    href={item.href}
                                    onClick={
                                        item.href === '/binders'
                                            ? () => setLastOpenedBinderId(null)
                                            : undefined
                                    }
                                    className='flex w-full cursor-pointer items-center justify-between'
                                >
                                    <span className='flex items-center'>
                                        <Icon className='mr-2 h-4 w-4' />
                                        <span>{item.label}</span>
                                    </span>
                                    {badge > 0 && (
                                        <span className='rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground'>
                                            {badge}
                                        </span>
                                    )}
                                </Link>
                            </DropdownMenuItem>
                        );
                    })}

                    <DropdownMenuSeparator />

                    <DropdownMenuItem
                        className='cursor-pointer text-red-600 focus:text-red-600 dark:text-red-400 dark:focus:text-red-400'
                        onSelect={async (e) => {
                            e.preventDefault();
                            await signOutAndClearLocalData();
                            window.location.href = '/';
                        }}
                    >
                        <LogOut className='mr-2 h-4 w-4' />
                        <span>Sign out</span>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

            <ClaimUsernameModal
                isOpen={claimModalOpen}
                onClose={() => setClaimModalOpen(false)}
                onClaimed={(slug) => router.push(`/u/${slug}`)}
            />
        </>
    );
}

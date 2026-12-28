'use client';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger
} from '@/src/components/ui/dropdown-menu';
import { Avatar, AvatarFallback, AvatarImage } from '@/src/components/ui/avatar';
import { Button } from '@/src/components/ui/button';
import { Bookmark, BookOpen, LayoutGrid, LineChart, LogOut } from 'lucide-react';
import Link from 'next/link';
import { useAuthSession } from '@/src/providers/SessionProvider';
import { useBinderStore } from '@/src/lib/store/binderStore';
import { useWishlistStore } from '@/src/lib/store/wishlistStore';
import { signOutAndClearLocalData } from '@/src/lib/logoutCleanup';

interface UserNavProps {
    user: {
        name?: string | null;
        email?: string | null;
        image?: string | null;
    };
}

export function UserNav({ user: _serverUser }: UserNavProps) {
    const { data: sessionData } = useAuthSession();
    const binderCount = useBinderStore((s) => s.binders.length);
    const setLastOpenedBinderId = useBinderStore((s) => s.setLastOpenedBinderId);
    const wishlistCount = useWishlistStore((s) => s.items.length);
    const activeUser = sessionData?.user;

    if (!activeUser) {
        return null;
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant='ghost' className='relative h-9 w-9 rounded-full'>
                    <Avatar className='h-9 w-9 border border-border'>
                        <AvatarImage src={activeUser.image || ''} alt={activeUser.name || ''} />
                        <AvatarFallback>{activeUser.name?.charAt(0) || 'U'}</AvatarFallback>
                    </Avatar>
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className='w-56' align='end' forceMount>
                <DropdownMenuLabel className='font-normal'>
                    <div className='flex flex-col space-y-1'>
                        <p className='text-sm font-medium leading-none'>{activeUser.name}</p>
                        <p className='text-xs leading-none text-muted-foreground'>
                            {activeUser.email}
                        </p>
                    </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />

                <DropdownMenuItem asChild>
                    <Link href='/dashboard' className='flex w-full cursor-pointer items-center'>
                        <LayoutGrid className='mr-2 h-4 w-4' />
                        <span>Collection</span>
                    </Link>
                </DropdownMenuItem>

                <DropdownMenuItem asChild>
                    <Link
                        href='/dashboard/portfolio'
                        className='flex w-full cursor-pointer items-center'
                    >
                        <LineChart className='mr-2 h-4 w-4' />
                        <span>Portfolio</span>
                    </Link>
                </DropdownMenuItem>

                <DropdownMenuItem asChild>
                    <Link
                        href='/dashboard/binders'
                        onClick={() => setLastOpenedBinderId(null)}
                        className='flex w-full cursor-pointer items-center justify-between'
                    >
                        <span className='flex items-center'>
                            <BookOpen className='mr-2 h-4 w-4' />
                            <span>Binders</span>
                        </span>
                        {binderCount > 0 && (
                            <span className='rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground'>
                                {binderCount}
                            </span>
                        )}
                    </Link>
                </DropdownMenuItem>

                <DropdownMenuItem asChild>
                    <Link
                        href='/dashboard/wishlist'
                        className='flex w-full cursor-pointer items-center justify-between'
                    >
                        <span className='flex items-center'>
                            <Bookmark className='mr-2 h-4 w-4' />
                            <span>Wishlist</span>
                        </span>
                        {wishlistCount > 0 && (
                            <span className='rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground'>
                                {wishlistCount}
                            </span>
                        )}
                    </Link>
                </DropdownMenuItem>

                <DropdownMenuSeparator />

                <DropdownMenuItem
                    className='cursor-pointer text-red-600 focus:text-red-600'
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
    );
}

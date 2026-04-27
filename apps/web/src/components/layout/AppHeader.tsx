'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { User, LogOut } from 'lucide-react';

export function AppHeader() {
    const { user, logout, isLoading } = useAuth();
    const router = useRouter();

    const handleLogout = async () => {
        document.body.classList.add('page-exit');
        const refreshToken = localStorage.getItem('refresh_token');
        if (refreshToken) {
            try {
                await fetch(`${process.env.NEXT_PUBLIC_API_URL || '/api'}/auth/logout`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ refreshToken }),
                });
            } catch (error) {
                console.error('Logout API error:', error);
            }
        }
        logout();
        setTimeout(() => {
            document.body.classList.remove('page-exit');
            router.push('/');
        }, 200);
    };

    const handleNavigate = (href: string) => {
        router.push(href);
    };

    const getAvatarFallback = (username: string) => {
        return username ? username[0].toUpperCase() : 'U';
    };

    const getProxiedImageUrl = (url: string): string => {
        if (!url) return '';
        if (url.startsWith('/api/proxy-image') || url.startsWith('data:')) {
            return url;
        }
        if (url.startsWith('/uploads/')) {
            return `/api/proxy-image?url=${encodeURIComponent(url)}`;
        }
        return url;
    };

    return (
        <header
            className='fixed top-0 z-50 flex h-[80px] w-full items-center justify-between bg-white/80 px-8 backdrop-blur-xl'
            style={{ boxShadow: '0px 40px 40px 0px rgba(212, 228, 250, 0.06)' }}
        >
            <div className='flex items-center gap-8'>
                <Link href="/contest" className='text-2xl font-bold text-[#1e293b]'>
                    HILFS社区
                </Link>
            </div>
            <div className='flex items-center gap-6'>
                {isLoading ? (
                    <div className='h-9 w-20 animate-pulse bg-gray-200 rounded' />
                ) : user ? (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant='ghost' className='relative h-10 w-10 rounded-full'>
                                <Avatar className='h-10 w-10'>
                                    {user.avatar ? (
                                        <AvatarImage 
                                            src={getProxiedImageUrl(user.avatar)} 
                                            alt={user.username}
                                            onError={(e) => {
                                                const target = e.target as HTMLImageElement;
                                                target.style.display = 'none';
                                            }}
                                        />
                                    ) : null}
                                    <AvatarFallback className='bg-[#1e293b] text-white'>
                                        {getAvatarFallback(user.username)}
                                    </AvatarFallback>
                                </Avatar>
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent className='w-56' align='end' forceMount>
                            <DropdownMenuLabel className='font-normal'>
                                <div className='flex flex-col space-y-1'>
                                    <p className='text-sm font-medium leading-none'>{user.username}</p>
                                    <p className='text-xs leading-none text-muted-foreground'>
                                        {user.email}
                                    </p>
                                </div>
                            </DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => handleNavigate('/profile')}>
                                <User className='mr-2 h-4 w-4' />
                                个人主页
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={handleLogout} className='text-red-600'>
                                <LogOut className='mr-2 h-4 w-4' />
                                退出登录
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                ) : (
                    <>
                        <Link href="/login">
                            <Button
                                variant='ghost'
                                size='sm'
                                className='text-[#64748b] transition-all duration-200 hover:bg-muted hover:text-[#1e293b]'
                            >
                                登录
                            </Button>
                        </Link>
                        <Link href="/register">
                            <Button
                                size='sm'
                                className='bg-[#1e293b] text-white hover:bg-[#334155] transition-all duration-200'
                            >
                                注册
                            </Button>
                        </Link>
                    </>
                )}
            </div>
        </header>
    );
}
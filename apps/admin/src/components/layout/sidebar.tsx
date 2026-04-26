'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
    Users,
    Shield,
    LogOut,
    ExternalLink,
    Image,
    Trophy,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth-context';

const navigation = [
    { name: '用户管理', href: '/users', icon: Users },
    { name: '赛道管理', href: '/tracks', icon: Trophy },
    { name: '文生图数据', href: '/text-to-image', icon: Image },
];

const superAdminNavigation = [
    { name: '管理员管理', href: '/admins', icon: Shield },
];

const externalLinks = [
    { name: '中转站管理', href: 'http://newapiyjh.top:3000/', icon: ExternalLink },
];

export function Sidebar() {
    const pathname = usePathname();
    const router = useRouter();
    const { admin, isSuperAdmin, logout, isLoading } = useAuth();

    const handleLogout = () => {
        logout(() => {
            router.push('/login');
        });
    };

    // 等待加载完成后再判断是否显示
    if (isLoading) {
        return (
            <div className="flex h-full flex-col bg-white border-r w-64">
                <div className="flex h-16 items-center border-b px-6">
                    <div className="flex items-center gap-2 font-bold text-xl">
                        <div className="p-1.5 bg-primary rounded">
                            <Shield className="h-5 w-5 text-primary-foreground" />
                        </div>
                        管理后台
                    </div>
                </div>
                <div className="flex-1 p-4">
                    <div className="space-y-2">
                        <div className="h-10 bg-gray-100 rounded animate-pulse" />
                        <div className="h-10 bg-gray-100 rounded animate-pulse" />
                    </div>
                </div>
            </div>
        );
    }

    if (!admin) {
        return (
            <div className="flex h-full flex-col bg-white border-r w-64">
                <div className="flex h-16 items-center border-b px-6">
                    <div className="flex items-center gap-2 font-bold text-xl">
                        <div className="p-1.5 bg-primary rounded">
                            <Shield className="h-5 w-5 text-primary-foreground" />
                        </div>
                        管理后台
                    </div>
                </div>
                <div className="flex-1 flex items-center justify-center p-4">
                    <div className="text-center">
                        <p className="text-gray-500 mb-4">登录已过期</p>
                        <Button 
                            variant="default" 
                            onClick={() => router.push('/login')}
                        >
                            重新登录
                        </Button>
                    </div>
                </div>
            </div>
        );
    }

    const allNavigation = isSuperAdmin
        ? [...navigation, ...superAdminNavigation]
        : navigation;

    return (
        <div className="flex h-full flex-col bg-white border-r w-64">
            <div className="flex h-16 items-center border-b px-6">
                <Link href="/users" className="flex items-center gap-2 font-bold text-xl">
                    <div className="p-1.5 bg-primary rounded">
                        <Shield className="h-5 w-5 text-primary-foreground" />
                    </div>
                    管理后台
                </Link>
            </div>

            <nav className="flex-1 space-y-1 p-4">
                {allNavigation.map((item) => {
                    const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
                    return (
                        <Link
                            key={item.name}
                            href={item.href}
                            className={cn(
                                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                                isActive
                                    ? 'bg-primary text-primary-foreground'
                                    : 'text-gray-700 hover:bg-gray-100'
                            )}
                        >
                            <item.icon className="h-5 w-5" />
                            {item.name}
                        </Link>
                    );
                })}
                <div className="pt-4 mt-4 border-t">
                    <p className="px-3 text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
                        外部链接
                    </p>
                    {externalLinks.map((item) => (
                        <a
                            key={item.name}
                            href={item.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors text-gray-700 hover:bg-gray-100"
                        >
                            <item.icon className="h-5 w-5" />
                            {item.name}
                        </a>
                    ))}
                </div>
            </nav>

            <div className="border-t p-4">
                <Button
                    variant="outline"
                    className="w-full justify-start gap-2"
                    onClick={handleLogout}
                >
                    <LogOut className="h-4 w-4" />
                    退出登录
                </Button>
            </div>
        </div>
    );
}

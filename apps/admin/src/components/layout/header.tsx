'use client';

import { useAuth } from '@/lib/auth-context';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

export function Header() {
    const { admin, isSuperAdmin } = useAuth();

    if (!admin) return null;

    return (
        <header className="flex h-16 items-center justify-between border-b bg-white px-6">
            <div className="flex items-center gap-4" />

            <div className="flex items-center gap-4">
                <Avatar className="h-8 w-8">
                    <AvatarFallback className="bg-primary text-primary-foreground text-sm">
                        {admin.email[0].toUpperCase()}
                    </AvatarFallback>
                </Avatar>
                <div className="flex flex-col">
                    <span className="text-sm font-medium">{admin.email}</span>
                    <span className="text-xs text-muted-foreground">
                        {isSuperAdmin ? '超级管理员' : '管理员'}
                    </span>
                </div>
            </div>
        </header>
    );
}

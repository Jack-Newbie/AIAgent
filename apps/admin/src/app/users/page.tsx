'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { Sidebar } from '@/components/layout/sidebar';
import { Header } from '@/components/layout/header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useDebounce } from '@/lib/useDebounce';
import { ConfirmDialog } from '@/components/confirm-dialog';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Search, Trash2, ChevronLeft, ChevronRight, Key } from 'lucide-react';

interface User {
    id: string;
    email: string;
    username: string;
    avatar: string | null;
    emailVerified: boolean;
    emailType: 'QQ' | 'EDU';
    createdAt: string;
    apiToken: string | null;
    _count: {
        submissions: number;
    };
}

export default function UsersPage() {
    const [users, setUsers] = useState<User[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);
    const [totalPages, setTotalPages] = useState(1);
    const [selectedUser, setSelectedUser] = useState<User | null>(null);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const { isSuperAdmin } = useAuth();
    const abortControllerRef = useRef<AbortController | null>(null);
    const debouncedSearch = useDebounce(search, 300);

    const fetchUsers = useCallback(async () => {
        abortControllerRef.current?.abort();
        abortControllerRef.current = new AbortController();
        setIsLoading(true);
        try {
            const response = await adminApi.getUsers(page, pageSize, debouncedSearch, abortControllerRef.current.signal);
            if (response.users) {
                setUsers(response.users);
            }
            if (response.pagination) {
                setTotalPages(response.pagination.totalPages);
            }
        } catch (error) {
            if (error instanceof Error && error.name !== 'AbortError') {
                console.error('Failed to fetch users:', error);
            }
        } finally {
            setIsLoading(false);
        }
    }, [page, pageSize, debouncedSearch]);

    useEffect(() => {
        fetchUsers();
        return () => {
            abortControllerRef.current?.abort();
        };
    }, [fetchUsers]);

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        setPage(1);
    };

    const handleDeleteUser = async () => {
        if (!selectedUser) return;
        try {
            await adminApi.banUser(selectedUser.id, true);
            setIsDeleteDialogOpen(false);
            setSelectedUser(null);
            fetchUsers();
        } catch (error) {
            console.error('Failed to delete user:', error);
        }
    };

    return (
        <div className="flex h-screen bg-gray-50">
            <Sidebar />
            <div className="flex-1 flex flex-col overflow-hidden">
                <Header />
                <main className="flex-1 overflow-auto p-6">
                    <div className="max-w-7xl mx-auto space-y-6">
                        <div className="flex items-center justify-between">
                            <div>
                                <h1 className="text-2xl font-bold">用户管理</h1>
                                <p className="text-muted-foreground mt-1">管理平台用户账号</p>
                            </div>
                        </div>

                        <Card>
                            <CardHeader>
                                <div className="flex items-center justify-between">
                                    <CardTitle>用户列表</CardTitle>
                                    <form onSubmit={handleSearch} className="flex gap-2">
                                        <div className="relative">
                                            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                                            <Input
                                                type="search"
                                                placeholder="搜索邮箱或用户名..."
                                                className="pl-10 w-64"
                                                value={search}
                                                onChange={(e) => setSearch(e.target.value)}
                                            />
                                        </div>
                                        <Button type="submit">搜索</Button>
                                    </form>
                                </div>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>用户</TableHead>
                                            <TableHead>邮箱类型</TableHead>
                                    <TableHead>中转站Token</TableHead>
                                    <TableHead>注册时间</TableHead>
                                    <TableHead className="text-right">操作</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {isLoading ? (
                                            Array.from({ length: 5 }).map((_, i) => (
                                                <TableRow key={i}>
                                                    <TableCell>
                                                        <div className="flex items-center gap-3">
                                                            <Skeleton className="h-10 w-10 rounded-full" />
                                                            <div>
                                                                <Skeleton className="h-4 w-24" />
                                                                <Skeleton className="h-3 w-32 mt-1" />
                                                            </div>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell><Skeleton className="h-4 w-12" /></TableCell>
                                                    <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                                                    <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                                                    <TableCell><Skeleton className="h-8 w-16" /></TableCell>
                                                </TableRow>
                                            ))
                                        ) : users.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={5} className="text-center py-8">
                                                    暂无用户数据
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            users.map((user) => (
                                                <TableRow key={user.id}>
                                                    <TableCell>
                                                        <div className="flex items-center gap-3">
                                                            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                                                                <span className="text-sm font-medium text-primary">
                                                                    {user.username[0].toUpperCase()}
                                                                </span>
                                                            </div>
                                                            <div>
                                                                <p className="font-medium">{user.username}</p>
                                                                <p className="text-sm text-muted-foreground">{user.email}</p>
                                                            </div>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge variant={user.emailType === 'QQ' ? 'default' : 'secondary'}>
                                                            {user.emailType === 'QQ' ? 'QQ邮箱' : '教育邮箱'}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell>
                                                        {user.apiToken ? (
                                                            <div className="flex items-center gap-1.5">
                                                                <Key className="h-3.5 w-3.5 text-green-500" />
                                                                <span className="text-sm font-mono text-green-600">{user.apiToken}</span>
                                                            </div>
                                                        ) : (
                                                            <span className="text-muted-foreground text-sm">-</span>
                                                        )}
                                                    </TableCell>
                                                    <TableCell>
                                                        {new Date(user.createdAt).toLocaleDateString()}
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        {isSuperAdmin ? (
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                onClick={() => {
                                                                    setSelectedUser(user);
                                                                    setIsDeleteDialogOpen(true);
                                                                }}
                                                            >
                                                                <Trash2 className="h-4 w-4 text-destructive" />
                                                            </Button>
                                                        ) : (
                                                            <span className="text-muted-foreground text-sm">无权限</span>
                                                        )}
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>

                                <div className="flex items-center justify-between mt-4">
                                    <p className="text-sm text-muted-foreground">
                                        第 {page} 页，共 {totalPages} 页
                                    </p>
                                    <div className="flex gap-2">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setPage(p => Math.max(1, p - 1))}
                                            disabled={page === 1 || isLoading}
                                        >
                                            <ChevronLeft className="h-4 w-4" />
                                        </Button>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                                            disabled={page === totalPages || isLoading}
                                        >
                                            <ChevronRight className="h-4 w-4" />
                                        </Button>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                </main>
            </div>

            <ConfirmDialog
                open={isDeleteDialogOpen}
                onOpenChange={setIsDeleteDialogOpen}
                title="确认删除"
                description={`确定要删除用户 ${selectedUser?.username} 吗？此操作不可撤销。`}
                onConfirm={handleDeleteUser}
                confirmText="删除"
                variant="destructive"
            />
        </div>
    );
}

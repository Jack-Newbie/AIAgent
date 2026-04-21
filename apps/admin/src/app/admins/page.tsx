'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/layout/sidebar';
import { Header } from '@/components/layout/header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { createAdminSchema, formatZodError } from '@/lib/validations';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Shield, Plus, Trash2, User, ArrowUp, ArrowDown, AlertCircle, CheckCircle } from 'lucide-react';

interface Admin {
    id: string;
    email: string;
    role: 'SUPER_ADMIN' | 'ADMIN';
    createdAt: string;
}

export default function AdminsPage() {
    const router = useRouter();
    const { isSuperAdmin, admin: currentAdmin } = useAuth();
    const [admins, setAdmins] = useState<Admin[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [isPromoteDialogOpen, setIsPromoteDialogOpen] = useState(false);
    const [isDemoteDialogOpen, setIsDemoteDialogOpen] = useState(false);
    const [isInfoDialogOpen, setIsInfoDialogOpen] = useState(false);
    const [infoDialogContent, setInfoDialogContent] = useState({ title: '', description: '', type: 'info' as 'info' | 'success' | 'error' });
    const [selectedAdmin, setSelectedAdmin] = useState<Admin | null>(null);
    const [selectedAdminForPromote, setSelectedAdminForPromote] = useState<Admin | null>(null);
    const [selectedAdminForDemote, setSelectedAdminForDemote] = useState<Admin | null>(null);
    const [newAdmin, setNewAdmin] = useState({
        email: '',
        password: '',
        role: 'ADMIN' as 'SUPER_ADMIN' | 'ADMIN',
    });
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});
    const [isSubmitting, setIsSubmitting] = useState(false);
    const abortControllerRef = useRef<AbortController | null>(null);

    useEffect(() => {
        if (!isSuperAdmin) {
            router.push('/users');
            return;
        }

        const abortController = new AbortController();
        abortControllerRef.current = abortController;

        const fetchAdmins = async () => {
            try {
                const response = await adminApi.getAdmins(abortController.signal);
                if (response.admins) {
                    setAdmins(response.admins);
                }
            } catch (error) {
                if (error instanceof Error && error.name !== 'AbortError') {
                    console.error('Failed to fetch admins:', error);
                }
            } finally {
                setIsLoading(false);
            }
        };

        fetchAdmins();

        return () => {
            abortController.abort();
        };
    }, [isSuperAdmin, router]);

    const handleCreateAdmin = async () => {
        setFormErrors({});

        const validationResult = createAdminSchema.safeParse(newAdmin);
        if (!validationResult.success) {
            setFormErrors(formatZodError(validationResult.error));
            return;
        }

        setIsSubmitting(true);
        try {
            const response = await adminApi.createAdmin(
                newAdmin.email,
                newAdmin.password,
                newAdmin.role
            );
            if (response.error) {
                setFormErrors({ form: response.error });
            } else {
                setIsCreateDialogOpen(false);
                setNewAdmin({ email: '', password: '', role: 'ADMIN' });
                const adminsResponse = await adminApi.getAdmins();
                if (adminsResponse.admins) {
                    setAdmins(adminsResponse.admins);
                }
            }
        } catch (error) {
            console.error('Failed to create admin:', error);
            setFormErrors({ form: '创建失败，请稍后重试' });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteAdmin = async () => {
        if (!selectedAdmin) return;
        try {
            await adminApi.deleteAdmin(selectedAdmin.id);
            setIsDeleteDialogOpen(false);
            setSelectedAdmin(null);
            const adminsResponse = await adminApi.getAdmins();
            if (adminsResponse.admins) {
                setAdmins(adminsResponse.admins);
            }
        } catch (error) {
            console.error('Failed to delete admin:', error);
        }
    };

    const handlePromoteAdmin = async () => {
        if (!selectedAdminForPromote) return;
        setIsSubmitting(true);
        try {
            const response = await adminApi.promoteAdmin(selectedAdminForPromote.id);
            if (response.error) {
                setInfoDialogContent({ title: '操作失败', description: response.error, type: 'error' });
                setIsInfoDialogOpen(true);
            } else {
                setInfoDialogContent({ title: '操作成功', description: response.message, type: 'success' });
                setIsInfoDialogOpen(true);
                const adminsResponse = await adminApi.getAdmins();
                if (adminsResponse.admins) {
                    setAdmins(adminsResponse.admins);
                }
            }
        } catch (error) {
            console.error('Failed to promote admin:', error);
            setInfoDialogContent({ title: '操作失败', description: '操作失败，请稍后重试', type: 'error' });
            setIsInfoDialogOpen(true);
        } finally {
            setIsSubmitting(false);
            setIsPromoteDialogOpen(false);
            setSelectedAdminForPromote(null);
        }
    };

    const handleDemoteAdmin = async () => {
        if (!selectedAdminForDemote) return;
        setIsSubmitting(true);
        try {
            const response = await adminApi.demoteAdmin(selectedAdminForDemote.id);
            if (response.error) {
                setInfoDialogContent({ title: '操作失败', description: response.error, type: 'error' });
                setIsInfoDialogOpen(true);
            } else {
                setInfoDialogContent({ title: '操作成功', description: response.message, type: 'success' });
                setIsInfoDialogOpen(true);
                const adminsResponse = await adminApi.getAdmins();
                if (adminsResponse.admins) {
                    setAdmins(adminsResponse.admins);
                }
            }
        } catch (error) {
            console.error('Failed to demote admin:', error);
            setInfoDialogContent({ title: '操作失败', description: '操作失败，请稍后重试', type: 'error' });
            setIsInfoDialogOpen(true);
        } finally {
            setIsSubmitting(false);
            setIsDemoteDialogOpen(false);
            setSelectedAdminForDemote(null);
        }
    };

    if (!isSuperAdmin) {
        return null;
    }

    return (
        <div className="flex h-screen bg-gray-50">
            <Sidebar />
            <div className="flex-1 flex flex-col overflow-hidden">
                <Header />
                <main className="flex-1 overflow-auto p-6">
                    <div className="max-w-7xl mx-auto space-y-6">
                        <div className="flex items-center justify-between">
                            <div>
                                <h1 className="text-2xl font-bold">管理员管理</h1>
                                <p className="text-muted-foreground mt-1">管理后台管理员账号</p>
                            </div>
                            <Button onClick={() => setIsCreateDialogOpen(true)}>
                                <Plus className="h-4 w-4 mr-2" />
                                添加管理员
                            </Button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <Card>
                                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                    <CardTitle className="text-sm font-medium">总管理员数</CardTitle>
                                    <Shield className="h-4 w-4 text-muted-foreground" />
                                </CardHeader>
                                <CardContent>
                                    <div className="text-2xl font-bold">
                                        {isLoading ? <Skeleton className="h-8 w-16" /> : admins.length}
                                    </div>
                                </CardContent>
                            </Card>
                            <Card>
                                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                    <CardTitle className="text-sm font-medium">超级管理员</CardTitle>
                                    <Shield className="h-4 w-4 text-yellow-500" />
                                </CardHeader>
                                <CardContent>
                                    <div className="text-2xl font-bold">
                                        {isLoading ? (
                                            <Skeleton className="h-8 w-16" />
                                        ) : (
                                            admins.filter(a => a.role === 'SUPER_ADMIN').length
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                            <Card>
                                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                    <CardTitle className="text-sm font-medium">普通管理员</CardTitle>
                                    <User className="h-4 w-4 text-muted-foreground" />
                                </CardHeader>
                                <CardContent>
                                    <div className="text-2xl font-bold">
                                        {isLoading ? (
                                            <Skeleton className="h-8 w-16" />
                                        ) : (
                                            admins.filter(a => a.role === 'ADMIN').length
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        </div>

                        <Card>
                            <CardHeader>
                                <CardTitle>管理员列表</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>邮箱</TableHead>
                                            <TableHead>角色</TableHead>
                                            <TableHead>创建时间</TableHead>
                                            <TableHead className="text-right">操作</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {isLoading ? (
                                            Array.from({ length: 5 }).map((_, i) => (
                                                <TableRow key={i}>
                                                    <TableCell><Skeleton className="h-4 w-48" /></TableCell>
                                                    <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                                                    <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                                                    <TableCell><Skeleton className="h-8 w-16" /></TableCell>
                                                </TableRow>
                                            ))
                                        ) : admins.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={4} className="text-center py-8">
                                                    暂无管理员数据
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            admins.map((admin) => (
                                                <TableRow key={admin.id}>
                                                    <TableCell className="font-medium">{admin.email}</TableCell>
                                                    <TableCell>
                                                        {admin.role === 'SUPER_ADMIN' ? (
                                                            <Badge className="bg-yellow-500 hover:bg-yellow-600">
                                                                超级管理员
                                                            </Badge>
                                                        ) : (
                                                            <Badge variant="secondary">普通管理员</Badge>
                                                        )}
                                                    </TableCell>
                                                    <TableCell>
                                                        {new Date(admin.createdAt).toLocaleDateString()}
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => {
                                                                setSelectedAdminForPromote(admin);
                                                                setIsPromoteDialogOpen(true);
                                                            }}
                                                            title="提升"
                                                        >
                                                            <ArrowUp className="h-4 w-4 text-green-500" />
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => {
                                                                setSelectedAdminForDemote(admin);
                                                                setIsDemoteDialogOpen(true);
                                                            }}
                                                            title="降级"
                                                        >
                                                            <ArrowDown className="h-4 w-4 text-orange-500" />
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => {
                                                                setSelectedAdmin(admin);
                                                                setIsDeleteDialogOpen(true);
                                                            }}
                                                        >
                                                            <Trash2 className="h-4 w-4 text-destructive" />
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    </div>
                </main>
            </div>

            <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>添加管理员</DialogTitle>
                        <DialogDescription>
                            创建新的管理员账号
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <Label htmlFor="email">邮箱</Label>
                            <Input
                                id="email"
                                type="email"
                                placeholder="admin@example.com"
                                value={newAdmin.email}
                                onChange={(e) => setNewAdmin({ ...newAdmin, email: e.target.value })}
                            />
                            {formErrors.email && (
                                <p className="text-sm text-destructive">{formErrors.email}</p>
                            )}
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="password">密码</Label>
                            <Input
                                id="password"
                                type="password"
                                value={newAdmin.password}
                                onChange={(e) => setNewAdmin({ ...newAdmin, password: e.target.value })}
                            />
                            {formErrors.password && (
                                <p className="text-sm text-destructive">{formErrors.password}</p>
                            )}
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="role">角色</Label>
                            <Select
                                value={newAdmin.role}
                                onValueChange={(value: 'SUPER_ADMIN' | 'ADMIN') =>
                                    setNewAdmin({ ...newAdmin, role: value })
                                }
                            >
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="ADMIN">普通管理员</SelectItem>
                                    <SelectItem value="SUPER_ADMIN">超级管理员</SelectItem>
                                </SelectContent>
                            </Select>
                            {formErrors.role && (
                                <p className="text-sm text-destructive">{formErrors.role}</p>
                            )}
                        </div>
                        {formErrors.form && (
                            <p className="text-sm text-destructive text-center">{formErrors.form}</p>
                        )}
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsCreateDialogOpen(false)}>
                            取消
                        </Button>
                        <Button onClick={handleCreateAdmin} disabled={isSubmitting}>
                            {isSubmitting ? '创建中...' : '创建'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={isDeleteDialogOpen}
                onOpenChange={setIsDeleteDialogOpen}
                title="确认删除"
                description={`确定要删除管理员 ${selectedAdmin?.email} 吗？此操作不可撤销。`}
                onConfirm={handleDeleteAdmin}
                confirmText="删除"
                variant="destructive"
            />

            <ConfirmDialog
                open={isPromoteDialogOpen}
                onOpenChange={setIsPromoteDialogOpen}
                title="确认提升"
                description={`确定要将管理员 ${selectedAdminForPromote?.email} 提升为超级管理员吗？`}
                onConfirm={handlePromoteAdmin}
                confirmText="提升"
                variant="default"
            />

            <ConfirmDialog
                open={isDemoteDialogOpen}
                onOpenChange={setIsDemoteDialogOpen}
                title="确认降级"
                description={`确定要将管理员 ${selectedAdminForDemote?.email} 降级为普通管理员吗？`}
                onConfirm={handleDemoteAdmin}
                confirmText="降级"
                variant="destructive"
            />

            <Dialog open={isInfoDialogOpen} onOpenChange={setIsInfoDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            {infoDialogContent.type === 'success' && (
                                <CheckCircle className="h-5 w-5 text-green-500" />
                            )}
                            {infoDialogContent.type === 'error' && (
                                <AlertCircle className="h-5 w-5 text-destructive" />
                            )}
                            {infoDialogContent.title}
                        </DialogTitle>
                    </DialogHeader>
                    <div className="py-4">
                        <p>{infoDialogContent.description}</p>
                    </div>
                    <DialogFooter>
                        <Button onClick={() => setIsInfoDialogOpen(false)}>确定</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { Sidebar } from '@/components/layout/sidebar';
import { Header } from '@/components/layout/header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/api';
import { useDebounce } from '@/lib/useDebounce';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { textToImageSchema, textToImageUpdateSchema, formatZodError } from '@/lib/validations';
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
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
    Search,
    Trash2,
    ChevronLeft,
    ChevronRight,
    Image as ImageIcon,
    FileText,
    Plus,
    ZoomIn,
    ZoomOut,
    Copy,
    Check,
} from 'lucide-react';

interface User {
    id: string;
    username: string;
    email: string;
    avatar: string | null;
}

interface TextToImageData {
    id: string;
    userId: string;
    user: User;
    prompt: string;
    imageUrl: string;
    createdAt: string;
    updatedAt: string;
}

interface Pagination {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
}

export default function TextToImagePage() {
    const [data, setData] = useState<TextToImageData[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);
    const [pagination, setPagination] = useState<Pagination | null>(null);
    const [sortBy, setSortBy] = useState('createdAt');
    const [sortOrder, setSortOrder] = useState('desc');

    // 模态框状态
    const [selectedItem, setSelectedItem] = useState<TextToImageData | null>(null);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [isBatchDeleteDialogOpen, setIsBatchDeleteDialogOpen] = useState(false);
    const [isImagePreviewOpen, setIsImagePreviewOpen] = useState(false);
    const [isPromptPreviewOpen, setIsPromptPreviewOpen] = useState(false);
    const [isFormDialogOpen, setIsFormDialogOpen] = useState(false);
    const [isEditing, setIsEditing] = useState(false);

    // 批量选择状态
    const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());

    // 图片预览缩放
    const [imageScale, setImageScale] = useState(1);

    // 复制状态
    const [copied, setCopied] = useState(false);

    // 表单数据
    const [formData, setFormData] = useState({
        userId: '',
        prompt: '',
        imageUrl: '',
    });
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});
    const abortControllerRef = useRef<AbortController | null>(null);
    const debouncedSearch = useDebounce(search, 300);

    const fetchData = useCallback(async () => {
        abortControllerRef.current?.abort();
        abortControllerRef.current = new AbortController();
        setIsLoading(true);
        try {
            const response = await adminApi.getTextToImageData(page, pageSize, debouncedSearch, sortBy, sortOrder, abortControllerRef.current.signal);
            if (response.data) {
                setData(response.data);
            }
            if (response.pagination) {
                setPagination(response.pagination);
            }
        } catch (error) {
            if (error instanceof Error && error.name !== 'AbortError') {
                console.error('Failed to fetch text-to-image data:', error);
            }
        } finally {
            setIsLoading(false);
        }
    }, [page, pageSize, debouncedSearch, sortBy, sortOrder]);

    useEffect(() => {
        fetchData();
        return () => {
            abortControllerRef.current?.abort();
        };
    }, [fetchData]);

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        setPage(1);
    };

    const handleDelete = async () => {
        if (!selectedItem) return;
        try {
            await adminApi.deleteTextToImage(selectedItem.id);
            setIsDeleteDialogOpen(false);
            setSelectedItem(null);
            fetchData();
        } catch (error) {
            console.error('Failed to delete:', error);
        }
    };

    const handleBatchDelete = async () => {
        if (selectedItems.size === 0) return;
        try {
            await adminApi.batchDeleteTextToImage(Array.from(selectedItems));
            setIsBatchDeleteDialogOpen(false);
            setSelectedItems(new Set());
            fetchData();
        } catch (error) {
            console.error('Failed to batch delete:', error);
        }
    };

    const handleToggleSelect = (id: string) => {
        setSelectedItems(prev => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    };

    const handleToggleSelectAll = () => {
        if (selectedItems.size === data.length) {
            setSelectedItems(new Set());
        } else {
            setSelectedItems(new Set(data.map(item => item.id)));
        }
    };

    const handleOpenImagePreview = (item: TextToImageData) => {
        setSelectedItem(item);
        setImageScale(1);
        setIsImagePreviewOpen(true);
    };

    const handleOpenPromptPreview = (item: TextToImageData) => {
        setSelectedItem(item);
        setCopied(false);
        setIsPromptPreviewOpen(true);
    };

    const handleZoomIn = () => {
        setImageScale((prev) => Math.min(prev + 0.25, 3));
    };

    const handleZoomOut = () => {
        setImageScale((prev) => Math.max(prev - 0.25, 0.5));
    };

    const handleCopyPrompt = async () => {
        if (!selectedItem) return;
        try {
            await navigator.clipboard.writeText(selectedItem.prompt);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch (error) {
            console.error('Failed to copy:', error);
        }
    };

    const handleOpenCreate = () => {
        setIsEditing(false);
        setFormData({ userId: '', prompt: '', imageUrl: '' });
        setFormErrors({});
        setIsFormDialogOpen(true);
    };

    const handleOpenEdit = (item: TextToImageData) => {
        setIsEditing(true);
        setSelectedItem(item);
        setFormData({
            userId: item.userId,
            prompt: item.prompt,
            imageUrl: item.imageUrl,
        });
        setFormErrors({});
        setIsFormDialogOpen(true);
    };

    const validateForm = () => {
        const schema = isEditing ? textToImageUpdateSchema : textToImageSchema;
        const dataToValidate = isEditing
            ? { prompt: formData.prompt, imageUrl: formData.imageUrl }
            : formData;

        const result = schema.safeParse(dataToValidate);
        if (!result.success) {
            setFormErrors(formatZodError(result.error));
            return false;
        }
        setFormErrors({});
        return true;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!validateForm()) return;

        try {
            if (isEditing && selectedItem) {
                await adminApi.updateTextToImage(selectedItem.id, {
                    prompt: formData.prompt,
                    imageUrl: formData.imageUrl,
                });
            } else {
                await adminApi.createTextToImage(formData);
            }
            setIsFormDialogOpen(false);
            fetchData();
        } catch (error) {
            console.error('Failed to save:', error);
        }
    };

    // 截断提示词显示
    const truncatePrompt = (prompt: string, maxLength = 40) => {
        if (prompt.length <= maxLength) return prompt;
        return prompt.slice(0, maxLength) + '...';
    };

    // 键盘ESC关闭模态框
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setIsImagePreviewOpen(false);
                setIsPromptPreviewOpen(false);
                setIsFormDialogOpen(false);
                setIsDeleteDialogOpen(false);
                setIsBatchDeleteDialogOpen(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    return (
        <div className="flex h-screen bg-gray-50">
            <Sidebar />
            <div className="flex-1 flex flex-col overflow-hidden">
                <Header />
                <main className="flex-1 overflow-auto p-6">
                    <div className="max-w-7xl mx-auto space-y-6">
                        <div className="flex items-center justify-between">
                            <div>
                                <h1 className="text-2xl font-bold">文生图数据</h1>
                                <p className="text-muted-foreground mt-1">管理用户-提示词-图片关联数据</p>
                            </div>
                            <div className="flex items-center gap-2">
                                {selectedItems.size > 0 && (
                                    <Button
                                        variant="destructive"
                                        onClick={() => setIsBatchDeleteDialogOpen(true)}
                                        className="gap-2"
                                    >
                                        <Trash2 className="h-4 w-4" />
                                        批量删除 ({selectedItems.size})
                                    </Button>
                                )}
                            </div>
                        </div>

                        <Card>
                            <CardHeader>
                                <CardTitle>数据列表</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead className="w-12">
                                                <input
                                                    type="checkbox"
                                                    checked={data.length > 0 && selectedItems.size === data.length}
                                                    onChange={handleToggleSelectAll}
                                                    className="h-4 w-4 rounded border-gray-300 cursor-pointer"
                                                />
                                            </TableHead>
                                            <TableHead>用户信息</TableHead>
                                            <TableHead>图片预览</TableHead>
                                            <TableHead>提示词预览</TableHead>
                                            <TableHead className="text-right">操作</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {isLoading ? (
                                            Array.from({ length: 5 }).map((_, i) => (
                                                <TableRow key={i}>
                                                    <TableCell><Skeleton className="h-4 w-4" /></TableCell>
                                                    <TableCell>
                                                        <div className="flex items-center gap-3">
                                                            <Skeleton className="h-10 w-10 rounded-full" />
                                                            <div>
                                                                <Skeleton className="h-4 w-24" />
                                                                <Skeleton className="h-3 w-32 mt-1" />
                                                            </div>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell><Skeleton className="h-8 w-20" /></TableCell>
                                                    <TableCell><Skeleton className="h-8 w-20" /></TableCell>
                                                    <TableCell><Skeleton className="h-8 w-16" /></TableCell>
                                                </TableRow>
                                            ))
                                        ) : data.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={5} className="text-center py-8">
                                                    暂无数据
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            data.map((item) => (
                                                <TableRow key={item.id}>
                                                    <TableCell>
                                                        <input
                                                            type="checkbox"
                                                            checked={selectedItems.has(item.id)}
                                                            onChange={() => handleToggleSelect(item.id)}
                                                            className="h-4 w-4 rounded border-gray-300 cursor-pointer"
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <div className="flex items-center gap-3">
                                                            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                                                                <span className="text-sm font-medium text-primary">
                                                                    {item.user.username[0].toUpperCase()}
                                                                </span>
                                                            </div>
                                                            <div>
                                                                <p className="font-medium">{item.user.username}</p>
                                                                <p className="text-sm text-muted-foreground">{item.user.email}</p>
                                                            </div>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            className="gap-1"
                                                            onClick={() => handleOpenImagePreview(item)}
                                                        >
                                                            <ImageIcon className="h-3.5 w-3.5" />
                                                            预览
                                                        </Button>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            className="gap-1"
                                                            onClick={() => handleOpenPromptPreview(item)}
                                                        >
                                                            <FileText className="h-3.5 w-3.5" />
                                                            查看
                                                        </Button>
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => {
                                                                setSelectedItem(item);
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

                                {pagination && (
                                    <div className="flex items-center justify-between mt-4">
                                        <p className="text-sm text-muted-foreground">
                                            第 {pagination.page} 页，共 {pagination.totalPages} 页，共 {pagination.total} 条记录
                                        </p>
                                        <div className="flex gap-2">
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                                disabled={page === 1 || isLoading}
                                            >
                                                <ChevronLeft className="h-4 w-4" />
                                            </Button>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                                                disabled={page === pagination.totalPages || isLoading}
                                            >
                                                <ChevronRight className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                </main>
            </div>

            {/* 删除确认对话框 */}
            <ConfirmDialog
                open={isDeleteDialogOpen}
                onOpenChange={setIsDeleteDialogOpen}
                title="确认删除"
                description="确定要删除这条文生图数据吗？此操作不可撤销。"
                onConfirm={handleDelete}
                confirmText="删除"
                variant="destructive"
            />

            {/* 批量删除确认对话框 */}
            <ConfirmDialog
                open={isBatchDeleteDialogOpen}
                onOpenChange={setIsBatchDeleteDialogOpen}
                title="确认批量删除"
                description={`确定要删除选中的 ${selectedItems.size} 条文生图数据吗？此操作不可撤销。`}
                onConfirm={handleBatchDelete}
                confirmText="删除"
                variant="destructive"
            />

            {/* 图片预览模态框 */}
            <Dialog open={isImagePreviewOpen} onOpenChange={setIsImagePreviewOpen}>
                <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden">
                    <DialogHeader>
                        <DialogTitle className="flex items-center justify-between">
                            <span>图片预览</span>
                            <div className="flex items-center gap-2">
                                <Button variant="outline" size="sm" onClick={handleZoomOut}>
                                    <ZoomOut className="h-4 w-4" />
                                </Button>
                                <span className="text-sm text-muted-foreground min-w-[60px] text-center">
                                    {Math.round(imageScale * 100)}%
                                </span>
                                <Button variant="outline" size="sm" onClick={handleZoomIn}>
                                    <ZoomIn className="h-4 w-4" />
                                </Button>
                            </div>
                        </DialogTitle>
                    </DialogHeader>
                    <div className="flex items-center justify-center bg-gray-100 rounded-lg overflow-auto max-h-[70vh] p-4">
                        {selectedItem && (
                            <img
                                src={selectedItem.imageUrl}
                                alt="Generated"
                                className="max-w-full transition-transform duration-200"
                                style={{ transform: `scale(${imageScale})` }}
                                loading="lazy"
                            />
                        )}
                    </div>
                </DialogContent>
            </Dialog>

            {/* 提示词预览模态框 */}
            <Dialog open={isPromptPreviewOpen} onOpenChange={setIsPromptPreviewOpen}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center justify-between">
                            <span>完整提示词</span>
                            <Button
                                variant="outline"
                                size="sm"
                                className="gap-1"
                                onClick={handleCopyPrompt}
                            >
                                {copied ? (
                                    <>
                                        <Check className="h-4 w-4 text-green-500" />
                                        已复制
                                    </>
                                ) : (
                                    <>
                                        <Copy className="h-4 w-4" />
                                        复制
                                    </>
                                )}
                            </Button>
                        </DialogTitle>
                    </DialogHeader>
                    <div className="bg-gray-50 p-4 rounded-lg max-h-[60vh] overflow-auto">
                        <p className="text-sm text-gray-700 whitespace-pre-wrap">
                            {selectedItem?.prompt}
                        </p>
                    </div>
                </DialogContent>
            </Dialog>

            {/* 新增/编辑表单对话框 */}
            <Dialog open={isFormDialogOpen} onOpenChange={setIsFormDialogOpen}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>{isEditing ? '编辑文生图数据' : '新增文生图数据'}</DialogTitle>
                        <DialogDescription>
                            {isEditing ? '修改现有数据的信息' : '创建新的文生图数据记录'}
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleSubmit} className="space-y-4">
                        {!isEditing && (
                            <div className="space-y-2">
                                <Label htmlFor="userId">用户ID</Label>
                                <Input
                                    id="userId"
                                    value={formData.userId}
                                    onChange={(e) => setFormData({ ...formData, userId: e.target.value })}
                                    placeholder="输入用户ID"
                                />
                                {formErrors.userId && (
                                    <p className="text-sm text-red-500">{formErrors.userId}</p>
                                )}
                            </div>
                        )}
                        <div className="space-y-2">
                            <Label htmlFor="prompt">提示词</Label>
                            <Textarea
                                id="prompt"
                                value={formData.prompt}
                                onChange={(e) => setFormData({ ...formData, prompt: e.target.value })}
                                placeholder="输入提示词内容"
                                rows={4}
                            />
                            {formErrors.prompt && (
                                <p className="text-sm text-red-500">{formErrors.prompt}</p>
                            )}
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="imageUrl">图片URL</Label>
                            <Input
                                id="imageUrl"
                                value={formData.imageUrl}
                                onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                                placeholder="https://example.com/image.jpg"
                            />
                            {formErrors.imageUrl && (
                                <p className="text-sm text-red-500">{formErrors.imageUrl}</p>
                            )}
                        </div>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setIsFormDialogOpen(false)}>
                                取消
                            </Button>
                            <Button type="submit">
                                {isEditing ? '保存修改' : '创建'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}

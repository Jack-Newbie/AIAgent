'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { Sidebar } from '@/components/layout/sidebar';
import { Header } from '@/components/layout/header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/api';
import { useDebounce } from '@/lib/useDebounce';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { ImagePreviewDialog } from '@/components/image-preview-dialog';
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
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    Search,
    Trash2,
    ChevronLeft,
    ChevronRight,
    Eye,
    MessageSquare,
} from 'lucide-react';

interface User {
    id: string;
    username: string;
    email: string;
    avatar: string | null;
}

interface Conversation {
    id: string;
    title: string;
}

interface Generation {
    prompt: string;
    userImages: string[];
    imageUrl: string;
    createdAt: string;
}

interface TextToImageData {
    id: string;
    userId: string;
    user: User;
    conversationId: string;
    conversation: Conversation;
    generationCount: number;
    createdAt: string;
    updatedAt: string;
}

interface TextToImageDetail extends TextToImageData {
    generations: Generation[];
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
    const [selectedDetail, setSelectedDetail] = useState<TextToImageDetail | null>(null);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [isBatchDeleteDialogOpen, setIsBatchDeleteDialogOpen] = useState(false);
    const [isDetailDialogOpen, setIsDetailDialogOpen] = useState(false);
    const [isDeleteGenerationDialogOpen, setIsDeleteGenerationDialogOpen] = useState(false);
    const [selectedGenerationIndex, setSelectedGenerationIndex] = useState<number | null>(null);

    // 图片预览状态
    const [isImagePreviewOpen, setIsImagePreviewOpen] = useState(false);
    const [previewImageUrl, setPreviewImageUrl] = useState('');

    // 批量选择状态
    const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());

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

    const handleDeleteGeneration = async () => {
        if (!selectedDetail || selectedGenerationIndex === null) return;
        try {
            await adminApi.deleteTextToImageGeneration(selectedDetail.id, selectedGenerationIndex);
            setIsDeleteGenerationDialogOpen(false);
            setSelectedGenerationIndex(null);
            // 刷新详情
            const detail = await adminApi.getTextToImageDetail(selectedDetail.id);
            if (detail.data) {
                setSelectedDetail(detail.data);
            }
            // 刷新列表
            fetchData();
        } catch (error) {
            console.error('Failed to delete generation:', error);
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

    const handleOpenDetail = async (item: TextToImageData) => {
        setSelectedItem(item);
        try {
            const response = await adminApi.getTextToImageDetail(item.id);
            if (response.data) {
                setSelectedDetail(response.data);
                setIsDetailDialogOpen(true);
            }
        } catch (error) {
            console.error('Failed to fetch detail:', error);
        }
    };

    const handleOpenDeleteGeneration = (index: number) => {
        setSelectedGenerationIndex(index);
        setIsDeleteGenerationDialogOpen(true);
    };

    // 打开图片预览
    const handleOpenImagePreview = (imageUrl: string) => {
        setPreviewImageUrl(imageUrl);
        setIsImagePreviewOpen(true);
    };

    // 键盘ESC关闭模态框
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setIsDetailDialogOpen(false);
                setIsDeleteDialogOpen(false);
                setIsBatchDeleteDialogOpen(false);
                setIsDeleteGenerationDialogOpen(false);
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
                                <p className="text-muted-foreground mt-1">管理对话级别的文生图数据</p>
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
                                            <TableHead>对话标题</TableHead>
                                            <TableHead>生成次数</TableHead>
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
                                                    <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                                                    <TableCell><Skeleton className="h-4 w-16" /></TableCell>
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
                                                        <div className="flex items-center gap-2">
                                                            <MessageSquare className="h-4 w-4 text-muted-foreground" />
                                                            <span>{item.conversation?.title || '未命名对话'}</span>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell>
                                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                                                            {item.generationCount} 次
                                                        </span>
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        <div className="flex items-center justify-end gap-2">
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                className="gap-1"
                                                                onClick={() => handleOpenDetail(item)}
                                                            >
                                                                <Eye className="h-3.5 w-3.5" />
                                                                详情
                                                            </Button>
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
                                                        </div>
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
                description="确定要删除这条文生图数据吗？此操作将删除该对话的所有生成记录，不可撤销。"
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

            {/* 删除单条 generation 确认对话框 */}
            <ConfirmDialog
                open={isDeleteGenerationDialogOpen}
                onOpenChange={setIsDeleteGenerationDialogOpen}
                title="确认删除"
                description="确定要删除这条生成记录吗？此操作不可撤销。"
                onConfirm={handleDeleteGeneration}
                confirmText="删除"
                variant="destructive"
            />

            {/* 详情模态框 */}
            <Dialog open={isDetailDialogOpen} onOpenChange={setIsDetailDialogOpen}>
                <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden">
                    <DialogHeader>
                        <DialogTitle>文生图详情</DialogTitle>
                        <DialogDescription>
                            查看该对话的所有生成记录
                        </DialogDescription>
                    </DialogHeader>
                    {selectedDetail && (
                        <div className="space-y-6 overflow-auto max-h-[70vh]">
                            {/* 对话信息 */}
                            <div className="bg-gray-50 p-4 rounded-lg">
                                <h3 className="font-medium mb-3">对话信息</h3>
                                <div className="grid grid-cols-2 gap-4 text-sm">
                                    <div>
                                        <span className="text-muted-foreground">用户：</span>
                                        <span>{selectedDetail.user.username} ({selectedDetail.user.email})</span>
                                    </div>
                                    <div>
                                        <span className="text-muted-foreground">对话标题：</span>
                                        <span>{selectedDetail.conversation?.title || '未命名对话'}</span>
                                    </div>
                                    <div>
                                        <span className="text-muted-foreground">总生成次数：</span>
                                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">
                                            {selectedDetail.generationCount} 次
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-muted-foreground">创建时间：</span>
                                        <span>{new Date(selectedDetail.createdAt).toLocaleString()}</span>
                                    </div>
                                </div>
                            </div>

                            {/* 生成历史列表 */}
                            <div>
                                <h3 className="font-medium mb-3">生成历史 (共 {selectedDetail.generations?.length || 0} 次)</h3>
                                <div className="space-y-4">
                                    {selectedDetail.generations?.map((generation, index) => (
                                        <div key={index} className="border rounded-lg p-4">
                                            <div className="flex items-start justify-between gap-4">
                                                <div className="flex-1 space-y-3">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-xs font-medium text-muted-foreground">#{index + 1}</span>
                                                        <span className="text-xs text-muted-foreground">
                                                            {new Date(generation.createdAt).toLocaleString()}
                                                        </span>
                                                    </div>
                                                    <div>
                                                        <span className="text-sm font-medium">提示词：</span>
                                                        <p className="text-sm text-gray-700 mt-1">{generation.prompt}</p>
                                                    </div>
                                                    {/* 用户上传的图片 */}
                                                    {generation.userImages && generation.userImages.length > 0 && (
                                                        <div>
                                                            <span className="text-sm font-medium">用户参考图片：</span>
                                                            <div className="flex flex-wrap gap-2 mt-1">
                                                                {generation.userImages.map((userImg, imgIndex) => (
                                                                    <img
                                                                        key={imgIndex}
                                                                        src={userImg}
                                                                        alt={`用户上传 ${imgIndex + 1}`}
                                                                        className="w-16 h-16 object-cover rounded cursor-pointer hover:opacity-80 transition-opacity"
                                                                        onClick={() => handleOpenImagePreview(userImg)}
                                                                    />
                                                                ))}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="flex flex-col items-end gap-2">
                                                    <span className="text-xs text-muted-foreground">AI生成</span>
                                                    <img
                                                        src={generation.imageUrl}
                                                        alt={`Generated ${index + 1}`}
                                                        className="w-24 h-24 object-cover rounded-lg cursor-pointer hover:opacity-80 transition-opacity"
                                                        onClick={() => handleOpenImagePreview(generation.imageUrl)}
                                                    />
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        className="text-destructive hover:text-destructive"
                                                        onClick={() => handleOpenDeleteGeneration(index)}
                                                    >
                                                        <Trash2 className="h-3 w-3 mr-1" />
                                                        删除
                                                    </Button>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>

            {/* 图片预览对话框 */}
            <ImagePreviewDialog
                open={isImagePreviewOpen}
                onOpenChange={setIsImagePreviewOpen}
                imageUrl={previewImageUrl}
            />
        </div>
    );
}

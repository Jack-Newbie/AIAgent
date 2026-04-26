'use client';

import { useState, useEffect, useCallback } from 'react';
import { Sidebar } from '@/components/layout/sidebar';
import { Header } from '@/components/layout/header';
import {
    Trophy,
    Settings,
    TestTube,
    Save,
    X,
    CheckCircle,
    AlertCircle,
    Loader2,
    RefreshCw,
    Globe,
    Key,
    Cpu,
    ToggleLeft,
    ToggleRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/hooks/use-toast';
import { API_ENDPOINTS } from '@/lib/api-endpoints';
import { fetchApi } from '@/lib/api';

interface Track {
    id: string;
    title: string;
    description: string;
    contestId: string;
    contest: {
        id: string;
        title: string;
    };
    difyWorkflowId: string;
    channelKey: string | null;
    baseUrl: string | null;
    model: string | null;
    apiToken: string | null;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
    submissionCount: number;
    conversationCount: number;
}

interface TestResult {
    success: boolean;
    message: string;
    config?: {
        trackId: string;
        title: string;
        baseUrl: string;
        model: string | null;
        channelKey: string | null;
        testUrl: string;
    };
    note?: string;
}

export default function TracksPage() {
    const [tracks, setTracks] = useState<Track[]>([]);
    const [loading, setLoading] = useState(true);
    const [editingTrack, setEditingTrack] = useState<Track | null>(null);
    const [saving, setSaving] = useState(false);
    const [testing, setTesting] = useState<string | null>(null);
    const [testResult, setTestResult] = useState<TestResult | null>(null);
    const { toast } = useToast();

    // 表单状态
    const [formData, setFormData] = useState({
        channelKey: '',
        baseUrl: '',
        model: '',
        apiToken: '',
        isActive: true,
    });

    const fetchTracks = useCallback(async () => {
        try {
            setLoading(true);
            const response = await fetchApi(API_ENDPOINTS.TRACKS.LIST);
            if (response.error) {
                throw new Error(response.error);
            }
            setTracks(response.tracks || []);
        } catch (error) {
            toast({
                title: '获取赛道列表失败',
                description: error instanceof Error ? error.message : '未知错误',
                variant: 'destructive',
            });
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        fetchTracks();
    }, [fetchTracks]);

    const handleEdit = (track: Track) => {
        setEditingTrack(track);
        setFormData({
            channelKey: track.channelKey || '',
            baseUrl: track.baseUrl || '',
            model: track.model || '',
            apiToken: track.apiToken || '',
            isActive: track.isActive,
        });
        setTestResult(null);
    };

    const handleCancel = () => {
        setEditingTrack(null);
        setFormData({
            channelKey: '',
            baseUrl: '',
            model: '',
            apiToken: '',
            isActive: true,
        });
        setTestResult(null);
    };

    const handleSave = async () => {
        if (!editingTrack) return;

        try {
            setSaving(true);
            const response = await fetchApi(API_ENDPOINTS.TRACKS.UPDATE_CONFIG(editingTrack.id), {
                method: 'PATCH',
                body: JSON.stringify({
                    channelKey: formData.channelKey || null,
                    baseUrl: formData.baseUrl || null,
                    model: formData.model || null,
                    apiToken: formData.apiToken || null,
                    isActive: formData.isActive,
                }),
            });

            if (response.error) {
                throw new Error(response.error);
            }

            toast({
                title: '保存成功',
                description: `赛道「${editingTrack.title}」的配置已更新`,
            });

            // 更新本地数据
            setTracks(prev =>
                prev.map(track =>
                    track.id === editingTrack.id
                        ? { ...track, ...formData, updatedAt: new Date().toISOString() }
                        : track
                )
            );

            setEditingTrack(null);
        } catch (error) {
            toast({
                title: '保存失败',
                description: error instanceof Error ? error.message : '未知错误',
                variant: 'destructive',
            });
        } finally {
            setSaving(false);
        }
    };

    const handleTest = async (trackId: string, useFormData: boolean = false) => {
        try {
            setTesting(trackId);
            setTestResult(null);

            // 构建请求体
            const requestBody: { baseUrl?: string; model?: string; channelKey?: string } = {};

            // 如果在编辑模式且使用表单数据，传递当前表单值
            if (useFormData && editingTrack && editingTrack.id === trackId) {
                // 传递表单值，空字符串也传递（表示用户清除了该字段）
                requestBody.baseUrl = formData.baseUrl;
                requestBody.model = formData.model;
                requestBody.channelKey = formData.channelKey;

                // 调试日志
                console.log('[Track Test] Sending form data:', {
                    baseUrl: formData.baseUrl,
                    model: formData.model,
                    channelKey: formData.channelKey,
                });
            }

            const response = await fetchApi(API_ENDPOINTS.TRACKS.TEST(trackId), {
                method: 'POST',
                body: JSON.stringify(requestBody),
            });

            if (response.error) {
                throw new Error(response.error);
            }

            setTestResult({
                success: true,
                message: response.message,
                config: response.config,
                note: response.note,
            });

            toast({
                title: '测试成功',
                description: '赛道配置检查通过',
            });
        } catch (error) {
            setTestResult({
                success: false,
                message: error instanceof Error ? error.message : '测试失败',
            });

            toast({
                title: '测试失败',
                description: error instanceof Error ? error.message : '未知错误',
                variant: 'destructive',
            });
        } finally {
            setTesting(null);
        }
    };

    if (loading) {
        return (
            <div className="flex h-screen bg-gray-50">
                <Sidebar />
                <div className="flex-1 flex flex-col overflow-hidden">
                    <Header />
                    <main className="flex-1 overflow-auto p-6">
                        <div className="flex items-center justify-center h-64">
                            <Loader2 className="h-8 w-8 animate-spin text-primary" />
                            <span className="ml-2 text-lg text-gray-600">加载中...</span>
                        </div>
                    </main>
                </div>
            </div>
        );
    }

    return (
        <div className="flex h-screen bg-gray-50">
            <Sidebar />
            <div className="flex-1 flex flex-col overflow-hidden">
                <Header />
                <main className="flex-1 overflow-auto p-6">
                    <div className="max-w-7xl mx-auto">
                        {/* 页面标题 */}
                        <div className="mb-8">
                            <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
                                <Trophy className="h-8 w-8 text-primary" />
                                赛道管理
                            </h1>
                            <p className="mt-2 text-gray-600">
                                管理各赛道的渠道配置，包括 API 地址、模型选择和渠道密钥
                            </p>
                        </div>

                        {/* 编辑模式 */}
                        {editingTrack && (
                            <Card className="mb-8 border-primary/20 shadow-lg">
                                <CardHeader className="bg-primary/5">
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <CardTitle className="text-xl flex items-center gap-2">
                                                <Settings className="h-5 w-5" />
                                                编辑赛道配置
                                            </CardTitle>
                                            <CardDescription className="mt-1">
                                                {editingTrack.title} ({editingTrack.contest.title})
                                            </CardDescription>
                                        </div>
                                        <Button variant="ghost" size="icon" onClick={handleCancel}>
                                            <X className="h-5 w-5" />
                                        </Button>
                                    </div>
                                </CardHeader>
                                <CardContent className="pt-6 space-y-6">
                                    {/* API Base URL */}
                                    <div className="space-y-2">
                                        <Label htmlFor="baseUrl" className="flex items-center gap-2">
                                            <Globe className="h-4 w-4 text-gray-500" />
                                            API Base URL（可选）
                                        </Label>
                                        <Input
                                            id="baseUrl"
                                            placeholder="https://api.example.com/v1"
                                            value={formData.baseUrl}
                                            onChange={(e) => setFormData({ ...formData, baseUrl: e.target.value })}
                                            className="max-w-2xl"
                                        />
                                        <p className="text-sm text-gray-500">
                                            如果不填则使用全局配置的 New API 地址
                                        </p>
                                    </div>

                                    {/* 模型名称 */}
                                    <div className="space-y-2">
                                        <Label htmlFor="model" className="flex items-center gap-2">
                                            <Cpu className="h-4 w-4 text-gray-500" />
                                            模型名称
                                        </Label>
                                        <Input
                                            id="model"
                                            placeholder="gemini-3.1-flash-image-preview"
                                            value={formData.model}
                                            onChange={(e) => setFormData({ ...formData, model: e.target.value })}
                                            className="max-w-2xl"
                                        />
                                        <p className="text-sm text-gray-500">
                                            使用的 AI 模型名称，如果不填则使用全局配置
                                        </p>
                                    </div>

                                    {/* 启用状态 */}
                                    <div className="space-y-2">
                                        <Label className="flex items-center gap-2">
                                            {formData.isActive ? (
                                                <ToggleRight className="h-4 w-4 text-green-500" />
                                            ) : (
                                                <ToggleLeft className="h-4 w-4 text-gray-500" />
                                            )}
                                            启用状态
                                        </Label>
                                        <div className="flex items-center gap-3">
                                            <Button
                                                type="button"
                                                variant={formData.isActive ? 'default' : 'outline'}
                                                onClick={() => setFormData({ ...formData, isActive: true })}
                                                className="flex items-center gap-2"
                                            >
                                                <CheckCircle className="h-4 w-4" />
                                                启用
                                            </Button>
                                            <Button
                                                type="button"
                                                variant={!formData.isActive ? 'default' : 'outline'}
                                                onClick={() => setFormData({ ...formData, isActive: false })}
                                                className="flex items-center gap-2"
                                            >
                                                <X className="h-4 w-4" />
                                                禁用
                                            </Button>
                                        </div>
                                    </div>

                                    {/* 测试结果 */}
                                    {testResult && (
                                        <div className={`p-4 rounded-lg ${testResult.success ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'}`}>
                                            <div className="flex items-start gap-3">
                                                {testResult.success ? (
                                                    <CheckCircle className="h-5 w-5 text-green-500 mt-0.5" />
                                                ) : (
                                                    <AlertCircle className="h-5 w-5 text-red-500 mt-0.5" />
                                                )}
                                                <div className="flex-1">
                                                    <p className={`font-medium ${testResult.success ? 'text-green-800' : 'text-red-800'}`}>
                                                        {testResult.message}
                                                    </p>
                                                    {testResult.config && (
                                                        <div className="mt-3 space-y-1 text-sm text-green-700">
                                                            <p><strong>赛道:</strong> {testResult.config.title}</p>
                                                            <p><strong>Base URL:</strong> {testResult.config.baseUrl}</p>
                                                            <p><strong>模型:</strong> {testResult.config.model || '默认'}</p>
                                                            <p><strong>渠道密钥:</strong> {testResult.config.channelKey || '无'}</p>
                                                            {testResult.note && (
                                                                <p className="mt-2 text-xs text-green-600">{testResult.note}</p>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </CardContent>
                                <CardFooter className="bg-gray-50 flex justify-between">
                                    <Button
                                        variant="outline"
                                        onClick={() => handleTest(editingTrack.id, true)}
                                        disabled={testing === editingTrack.id}
                                        className="flex items-center gap-2"
                                    >
                                        {testing === editingTrack.id ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : (
                                            <TestTube className="h-4 w-4" />
                                        )}
                                        测试配置
                                    </Button>
                                    <div className="flex gap-3">
                                        <Button variant="outline" onClick={handleCancel}>
                                            取消
                                        </Button>
                                        <Button onClick={handleSave} disabled={saving} className="flex items-center gap-2">
                                            {saving ? (
                                                <Loader2 className="h-4 w-4 animate-spin" />
                                            ) : (
                                                <Save className="h-4 w-4" />
                                            )}
                                            保存配置
                                        </Button>
                                    </div>
                                </CardFooter>
                            </Card>
                        )}

                        {/* 赛道列表 */}
                        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                            {tracks.map((track) => (
                                <Card key={track.id} className={`hover:shadow-md transition-shadow ${!track.isActive ? 'opacity-60' : ''}`}>
                                    <CardHeader className="pb-3">
                                        <div className="flex items-start justify-between">
                                            <div>
                                                <CardTitle className="text-lg">{track.title}</CardTitle>
                                                <CardDescription className="mt-1">
                                                    {track.contest.title}
                                                </CardDescription>
                                            </div>
                                            <Badge variant={track.isActive ? 'default' : 'secondary'}>
                                                {track.isActive ? '启用' : '禁用'}
                                            </Badge>
                                        </div>
                                    </CardHeader>
                                    <CardContent className="space-y-3">
                                        <div className="space-y-2 text-sm">
                                            <div className="flex items-center gap-2 text-gray-600">
                                                <Globe className="h-4 w-4" />
                                                <span className="truncate">
                                                    {track.baseUrl || '使用全局配置'}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2 text-gray-600">
                                                <Cpu className="h-4 w-4" />
                                                <span>
                                                    {track.model || '使用全局配置'}
                                                </span>
                                            </div>
                                        </div>

                                        <Separator />

                                        <div className="text-xs text-gray-400">
                                            更新于: {new Date(track.updatedAt).toLocaleString('zh-CN')}
                                        </div>
                                    </CardContent>
                                    <CardFooter className="pt-3">
                                        <Button
                                            variant="outline"
                                            className="w-full"
                                            onClick={() => handleEdit(track)}
                                        >
                                            <Settings className="h-4 w-4 mr-2" />
                                            配置赛道
                                        </Button>
                                    </CardFooter>
                                </Card>
                            ))}
                        </div>

                        {tracks.length === 0 && (
                            <div className="text-center py-16">
                                <Trophy className="h-16 w-16 text-gray-300 mx-auto mb-4" />
                                <h3 className="text-lg font-medium text-gray-900">暂无赛道</h3>
                                <p className="text-gray-500 mt-1">系统中还没有配置任何赛道</p>
                            </div>
                        )}
                    </div>
                </main>
            </div>
        </div>
    );
}

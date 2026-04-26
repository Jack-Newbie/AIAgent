'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { api } from '@/lib/api';
import { AppHeader } from '@/components/layout';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, Image as ImageIcon, Heart, Calendar, Key, Eye, EyeOff, Save, Home } from 'lucide-react';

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

interface Submission {
    id: string;
    prompt: string;
    imageUrl: string;
    trackId: string;
    createdAt: string;
    likes: number;
}

export default function ProfilePage() {
    const { user, isLoading: authLoading, updateUser, refreshUser } = useAuth();
    const router = useRouter();
    const [submissions, setSubmissions] = useState<Submission[]>([]);
    const [loading, setLoading] = useState(true);

    // 个人资料编辑状态
    const [isEditing, setIsEditing] = useState(false);
    const [username, setUsername] = useState('');
    const [avatar, setAvatar] = useState('');
    const [avatarPreview, setAvatarPreview] = useState('');
    const [avatarError, setAvatarError] = useState('');
    const [uploading, setUploading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [profileMessage, setProfileMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    // API Token 状态
    const [apiToken, setApiToken] = useState('');
    const [maskedToken, setMaskedToken] = useState<string | null>(null);
    const [hasToken, setHasToken] = useState(false);
    const [showToken, setShowToken] = useState(false);
    const [savingToken, setSavingToken] = useState(false);
    const [tokenMessage, setTokenMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [loadingToken, setLoadingToken] = useState(true);

    useEffect(() => {
        if (!authLoading && !user) {
            router.push('/login?redirect=/profile');
        }
    }, [user, authLoading, router]);

    useEffect(() => {
        if (user) {
            setUsername(user.username);
            setAvatar(user.avatar || '');
            loadUserToken();

            const storedSubmissions = localStorage.getItem('user_submissions');
            if (storedSubmissions) {
                try {
                    setSubmissions(JSON.parse(storedSubmissions));
                } catch {
                    setSubmissions([]);
                }
            }
            setLoading(false);
        }
    }, [user]);

    const loadUserToken = async () => {
        try {
            setLoadingToken(true);
            const data = await api.user.getToken();
            setMaskedToken(data.token);
            setHasToken(data.hasToken);
        } catch (error) {
            console.error('Failed to load token:', error);
        } finally {
            setLoadingToken(false);
        }
    };

    const getAvatarFallback = (username: string) => {
        return username ? username[0].toUpperCase() : 'U';
    };

    const formatDate = (dateString: string) => {
        return new Date(dateString).toLocaleDateString('zh-CN', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
        });
    };

    const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setAvatarError('');

        const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
        if (!allowedTypes.includes(file.type)) {
            setAvatarError('不支持的文件格式，请选择 JPG、PNG、WebP 或 GIF');
            return;
        }

        const maxSize = 5 * 1024 * 1024;
        if (file.size > maxSize) {
            setAvatarError('文件大小不能超过 5MB');
            return;
        }

        const previewUrl = URL.createObjectURL(file);
        setAvatarPreview(previewUrl);

        setUploading(true);
        try {
            const data = await api.upload.uploadImage(file);
            setAvatar(data.url);
        } catch (error) {
            setAvatarError(error instanceof Error ? error.message : '上传失败，请稍后重试');
            setAvatar('');
            if (avatarPreview) {
                URL.revokeObjectURL(avatarPreview);
                setAvatarPreview('');
            }
        } finally {
            setUploading(false);
        }
    };

    const handleSaveProfile = async () => {
        if (!username || username.length < 3) {
            setProfileMessage({ type: 'error', text: '用户名至少3个字符' });
            return;
        }

        const usernameRegex = /^[a-zA-Z0-9_]+$/;
        if (!usernameRegex.test(username)) {
            setProfileMessage({ type: 'error', text: '用户名只能包含字母、数字和下划线' });
            return;
        }

        setSaving(true);
        setProfileMessage(null);

        try {
            const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || '/api'}/user/profile`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
                body: JSON.stringify({ username, avatar }),
            });

            if (response.ok) {
                updateUser({ username, avatar });
                setProfileMessage({ type: 'success', text: '保存成功' });
                await refreshUser();
            } else {
                const data = await response.json();
                setProfileMessage({ type: 'error', text: data.error || '保存失败' });
            }
        } catch (error) {
            setProfileMessage({ type: 'error', text: '保存失败，请稍后重试' });
        } finally {
            setSaving(false);
        }
    };

    const handleSaveToken = async () => {
        setSavingToken(true);
        setTokenMessage(null);

        try {
            const data = await api.user.saveToken(apiToken);
            setMaskedToken(data.token);
            setHasToken(true);
            setApiToken('');
            setTokenMessage({ type: 'success', text: 'API Token 保存成功' });
        } catch (error) {
            setTokenMessage({ type: 'error', text: error instanceof Error ? error.message : '保存失败' });
        } finally {
            setSavingToken(false);
        }
    };

    const handleClearToken = async () => {
        setSavingToken(true);
        setTokenMessage(null);

        try {
            await api.user.saveToken('');
            setMaskedToken(null);
            setHasToken(false);
            setApiToken('');
            setTokenMessage({ type: 'success', text: 'API Token 已清除' });
        } catch (error) {
            setTokenMessage({ type: 'error', text: error instanceof Error ? error.message : '清除失败' });
        } finally {
            setSavingToken(false);
        }
    };

    if (authLoading || !user) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-[#f8fafc]">
                <Loader2 className="h-8 w-8 animate-spin text-[#1e293b]" />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#f8fafc]">
            <AppHeader />

            <main className="pt-[80px]">
                <div className="max-w-4xl mx-auto px-4 py-8">
                    {/* 个人资料卡片 */}
                    <Card className="mb-8">
                        <CardContent className="pt-6">
                            <div className="flex items-center gap-6">
                                <Avatar className="h-24 w-24">
                                    {user.avatar ? (
                                        <AvatarImage src={getProxiedImageUrl(user.avatar)} alt={user.username} />
                                    ) : null}
                                    <AvatarFallback className="bg-[#1e293b] text-white text-2xl">
                                        {getAvatarFallback(user.username)}
                                    </AvatarFallback>
                                </Avatar>
                                <div className="flex-1">
                                    <h1 className="text-2xl font-bold text-[#1e293b]">{user.username}</h1>
                                    <p className="text-sm text-[#64748b]">{user.email}</p>
                                    <div className="flex items-center gap-4 mt-2 text-sm text-[#94a3b8]">
                                        <div className="flex items-center gap-1">
                                            <Calendar className="h-4 w-4" />
                                            加入于 {formatDate(user.createdAt || new Date().toISOString())}
                                        </div>
                                        {/* API Token 状态显示 */}
                                        <div className="flex items-center gap-1">
                                            <Key className="h-4 w-4" />
                                            API Token:
                                            {loadingToken ? (
                                                <span className="text-gray-400">加载中...</span>
                                            ) : hasToken ? (
                                                <span className="text-green-600 font-mono">{maskedToken}</span>
                                            ) : (
                                                <span className="text-gray-400">未配置</span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Button
                                        variant="outline"
                                        onClick={() => router.push('/')}
                                        className="gap-2"
                                    >
                                        <Home className="h-4 w-4" />
                                        返回主页
                                    </Button>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                        <Card>
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2">
                                        个人资料设置
                                    </CardTitle>
                                    <CardDescription>
                                        修改你的个人信息和头像
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="username">用户名</Label>
                                        <Input
                                            id="username"
                                            value={username}
                                            onChange={(e) => setUsername(e.target.value)}
                                            placeholder="3-20位字母、数字或下划线"
                                            maxLength={20}
                                        />
                                        <p className="text-xs text-[#94a3b8]">
                                            3-20个字符，支持字母、数字和下划线
                                        </p>
                                    </div>

                                    <div className="space-y-2">
                                        <Label>头像</Label>
                                        <div className="flex items-start gap-4">
                                            <div className="relative">
                                                {avatarPreview || avatar ? (
                                                    <img
                                                        src={avatarPreview || getProxiedImageUrl(avatar)}
                                                        alt="头像预览"
                                                        className="h-20 w-20 rounded-full object-cover border-2 border-[#e2e8f0]"
                                                        onError={(e) => {
                                                            const target = e.target as HTMLImageElement;
                                                            target.src = `data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"%3E%3Crect width="80" height="80" fill="%23e2e8f0" rx="40"/%3E%3Ctext x="50%25" y="50%25" text-anchor="middle" dy=".3em" fill="%2394a3b8" font-size="32"%3E${getAvatarFallback(username || 'U')}%3C/text%3E%3C/svg%3E`;
                                                            target.onerror = null;
                                                        }}
                                                    />
                                                ) : (
                                                    <div className="h-20 w-20 rounded-full bg-[#e2e8f0] flex items-center justify-center">
                                                        <ImageIcon className="h-8 w-8 text-[#94a3b8]" />
                                                    </div>
                                                )}
                                                {uploading && (
                                                    <div className="absolute inset-0 bg-black/50 rounded-full flex items-center justify-center">
                                                        <Loader2 className="h-6 w-6 animate-spin text-white" />
                                                    </div>
                                                )}
                                            </div>
                                            <div className="flex-1">
                                                <input
                                                    type="file"
                                                    id="avatar-upload"
                                                    accept="image/jpeg,image/png,image/webp,image/gif"
                                                    className="hidden"
                                                    onChange={handleAvatarChange}
                                                    disabled={uploading}
                                                />
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => document.getElementById('avatar-upload')?.click()}
                                                    disabled={uploading}
                                                    className="gap-2"
                                                >
                                                    <ImageIcon className="h-4 w-4" />
                                                    {avatarPreview || avatar ? '更换头像' : '上传头像'}
                                                </Button>
                                                <p className="text-xs text-[#94a3b8] mt-2">
                                                    支持 JPG、PNG、WebP、GIF，最大 5MB
                                                </p>
                                            </div>
                                        </div>
                                        {avatarError && (
                                            <p className="text-xs text-red-500">{avatarError}</p>
                                        )}
                                        {avatarPreview && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => {
                                                    if (avatarPreview) {
                                                        URL.revokeObjectURL(avatarPreview);
                                                    }
                                                    setAvatarPreview('');
                                                    setAvatar('');
                                                    setAvatarError('');
                                                }}
                                                className="text-[#64748b] hover:text-red-500"
                                            >
                                                移除头像
                                            </Button>
                                        )}
                                    </div>

                                    {profileMessage && (
                                        <div
                                            className={`p-3 rounded-lg text-sm ${
                                                profileMessage.type === 'success'
                                                    ? 'bg-green-50 text-green-600'
                                                    : 'bg-red-50 text-red-600'
                                            }`}
                                        >
                                            {profileMessage.text}
                                        </div>
                                    )}

                                    <Button
                                        className="w-full gap-2 bg-[#1e293b] hover:bg-[#334155]"
                                        onClick={handleSaveProfile}
                                        disabled={saving || uploading || !username.trim()}
                                    >
                                        {saving ? (
                                            <>
                                                <Loader2 className="h-4 w-4 animate-spin" />
                                                保存中...
                                            </>
                                        ) : (
                                            <>
                                                <Save className="h-4 w-4" />
                                                保存更改
                                            </>
                                        )}
                                    </Button>
                                </CardContent>
                            </Card>

                            {/* API Token 设置 */}
                            <Card>
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2">
                                        <Key className="h-5 w-5" />
                                        API Token 设置
                                    </CardTitle>
                                    <CardDescription>
                                        配置你的中转站 API Key，用于 Gemini 多模态功能调用
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    {/* 当前令牌状态 */}
                                    <div className="space-y-2">
                                        <Label>当前状态</Label>
                                        <div className="flex items-center gap-3">
                                            <div className="flex-1 px-3 py-2 bg-gray-50 rounded-md border text-sm font-mono">
                                                {loadingToken ? (
                                                    <span className="text-gray-400">加载中...</span>
                                                ) : hasToken ? (
                                                    <span className="text-[#1e293b]">{maskedToken}</span>
                                                ) : (
                                                    <span className="text-gray-400">未配置</span>
                                                )}
                                            </div>
                                            {hasToken && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={handleClearToken}
                                                    disabled={savingToken}
                                                >
                                                    清除
                                                </Button>
                                            )}
                                        </div>
                                    </div>

                                    {/* 输入新令牌 */}
                                    <div className="space-y-2">
                                        <Label htmlFor="apiToken">{hasToken ? '更新 Token' : '设置 Token'}</Label>
                                        <div className="relative">
                                            <Input
                                                id="apiToken"
                                                type={showToken ? 'text' : 'password'}
                                                value={apiToken}
                                                onChange={(e) => setApiToken(e.target.value)}
                                                placeholder="输入你的中转站 API Key"
                                                className="pr-10"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowToken(!showToken)}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                                            >
                                                {showToken ? (
                                                    <EyeOff className="h-4 w-4" />
                                                ) : (
                                                    <Eye className="h-4 w-4" />
                                                )}
                                            </button>
                                        </div>
                                        <p className="text-xs text-[#94a3b8]">
                                            Token 将被安全存储，仅用于 Gemini 中转服务调用
                                        </p>
                                    </div>

                                    {tokenMessage && (
                                        <div
                                            className={`p-3 rounded-lg text-sm ${
                                                tokenMessage.type === 'success'
                                                    ? 'bg-green-50 text-green-600'
                                                    : 'bg-red-50 text-red-600'
                                            }`}
                                        >
                                            {tokenMessage.text}
                                        </div>
                                    )}

                                    <Button
                                        className="w-full gap-2 bg-[#1e293b] hover:bg-[#334155]"
                                        onClick={handleSaveToken}
                                        disabled={savingToken || !apiToken}
                                    >
                                        {savingToken ? (
                                            <>
                                                <Loader2 className="h-4 w-4 animate-spin" />
                                                保存中...
                                            </>
                                        ) : (
                                            <>
                                                <Key className="h-4 w-4" />
                                                {hasToken ? '更新 Token' : '保存 Token'}
                                            </>
                                        )}
                                    </Button>
                                </CardContent>
                            </Card>
                        </div>
                </div>
            </main>
        </div>
    );
}

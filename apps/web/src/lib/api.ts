const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '/api';

const DEFAULT_TIMEOUT = 120000;

interface ApiError {
    error: string;
    details?: unknown;
    code?: string;
    message?: string;
}

async function fetchWithTimeout(
    url: string,
    options: RequestInit & { timeout?: number } = {}
): Promise<Response> {
    const { timeout = DEFAULT_TIMEOUT, ...fetchOptions } = options;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
        const response = await fetch(url, {
            ...fetchOptions,
            signal: controller.signal,
        });
        clearTimeout(timeoutId);
        return response;
    } catch (error) {
        clearTimeout(timeoutId);
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error(`请求超时（${timeout / 1000}秒），请稍后重试`);
        }
        throw error;
    }
}

async function parseErrorResponse(response: Response): Promise<ApiError> {
    try {
        const text = await response.text();
        try {
            return JSON.parse(text);
        } catch {
            return { error: text || '请求失败' };
        }
    } catch {
        return { error: '无法读取响应内容' };
    }
}

async function handleResponse<T>(response: Response): Promise<T> {
    if (!response.ok) {
        const data = await parseErrorResponse(response);
        if (response.status === 401) {
            throw new Error(data.error || 'Unauthorized: 请先登录');
        }
        const error = new Error(data.error || `API Error (${response.status})`);
        (error as Error & { code?: string }).code = data.code;
        throw error;
    }
    return response.json();
}

export const api = {
    auth: {
        me: async (): Promise<{
            user: { id: string; email: string; username: string; avatar: string | null };
        }> => {
            const response = await fetch(`${API_BASE_URL}/auth/me`, {
                method: 'GET',
                credentials: 'include',
            });
            return handleResponse(response);
        },

        sendCode: async (email: string): Promise<{ message: string }> => {
            const response = await fetch(`${API_BASE_URL}/auth/send-code`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ email }),
            });
            return handleResponse(response);
        },

        register: async (data: {
            email: string;
            code: string;
            password: string;
            username: string;
        }): Promise<{
            message: string;
            user: { id: string; email: string; username: string; avatar: string | null };
        }> => {
            const response = await fetch(`${API_BASE_URL}/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(data),
            });
            return handleResponse(response);
        },

        login: async (data: {
            email: string;
            password: string;
        }): Promise<{
            message: string;
            user: { id: string; email: string; username: string; avatar: string | null };
        }> => {
            const response = await fetch(`${API_BASE_URL}/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(data),
            });
            return handleResponse(response);
        },

        refresh: async (): Promise<{
            user: { id: string; email: string; username: string; avatar: string | null };
        }> => {
            const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
                method: 'POST',
                credentials: 'include',
            });
            return handleResponse(response);
        },

        logout: async (): Promise<{ message: string }> => {
            const response = await fetch(`${API_BASE_URL}/auth/logout`, {
                method: 'POST',
                credentials: 'include',
            });
            return handleResponse(response);
        },
    },

    submissions: {
        create: async (data: {
            trackId: string;
            prompt: string;
            imageUrl: string;
        }): Promise<{
            message: string;
            submission: {
                id: string;
                userId: string;
                trackId: string;
                prompt: string;
                imageUrl: string;
                status: string;
                createdAt: string;
            };
        }> => {
            const response = await fetch(`${API_BASE_URL}/submissions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
                body: JSON.stringify(data),
            });
            return handleResponse(response);
        },

        getByTrack: async (trackId: string): Promise<{
            submissions: any[];
        }> => {
            const response = await fetch(`${API_BASE_URL}/submissions?trackId=${trackId}`, {
                credentials: 'include',
            });
            return handleResponse(response);
        },
    },

    community: {
        publish: async (data: {
            trackId: string;
            prompt: string;
            imageUrl: string;
            content?: string;
        }): Promise<{
            message: string;
            submission: any;
        }> => {
            const response = await fetch(`${API_BASE_URL}/community/publish`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
                body: JSON.stringify(data),
            });
            return handleResponse(response);
        },

        getFeed: async (page = 1, limit = 20): Promise<{
            submissions: any[];
            pagination: {
                page: number;
                limit: number;
                total: number;
                totalPages: number;
            };
        }> => {
            const response = await fetch(`${API_BASE_URL}/community/feed?page=${page}&limit=${limit}`, {
                credentials: 'include',
            });
            return handleResponse(response);
        },

        like: async (submissionId: string): Promise<{ liked: boolean }> => {
            const response = await fetch(`${API_BASE_URL}/community/${submissionId}/like`, {
                method: 'POST',
                credentials: 'include',
            });
            return handleResponse(response);
        },

        getLikes: async (): Promise<{ likedSubmissionIds: string[] }> => {
            const response = await fetch(`${API_BASE_URL}/community/likes`, {
                credentials: 'include',
            });
            return handleResponse(response);
        },

        getComments: async (submissionId: string): Promise<{ comments: any[] }> => {
            const response = await fetch(`${API_BASE_URL}/community/${submissionId}/comments`, {
                credentials: 'include',
            });
            return handleResponse(response);
        },

        addComment: async (submissionId: string, content: string, parentId?: string): Promise<{ comment: any }> => {
            const response = await fetch(`${API_BASE_URL}/community/${submissionId}/comments`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ content, parentId }),
            });
            return handleResponse(response);
        },

        getReplies: async (submissionId: string, commentId: string, page = 1, pageSize = 20): Promise<{
            replies: any[];
            pagination: { page: number; pageSize: number; total: number; totalPages: number };
        }> => {
            const response = await fetch(`${API_BASE_URL}/community/${submissionId}/comments/${commentId}/replies?page=${page}&pageSize=${pageSize}`, {
                credentials: 'include',
            });
            return handleResponse(response);
        },
    },

    // 用户令牌管理
    user: {
        // 获取脱敏令牌
        getToken: async (): Promise<{ token: string | null; hasToken: boolean }> => {
            const response = await fetch(`${API_BASE_URL}/user/token`, {
                method: 'GET',
                credentials: 'include',
            });
            return handleResponse(response);
        },

        // 保存用户令牌
        saveToken: async (apiToken: string): Promise<{ message: string; token: string | null }> => {
            const response = await fetch(`${API_BASE_URL}/user/token`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ apiToken }),
            });
            return handleResponse(response);
        },
    },

    // 文生图数据保存
    textToImage: {
        save: async (data: { prompt: string; imageUrl: string }): Promise<{
            message: string;
            data: {
                id: string;
                userId: string;
                prompt: string;
                imageUrl: string;
                createdAt: string;
            };
        }> => {
            const response = await fetch(`${API_BASE_URL}/text-to-image`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(data),
            });
            return handleResponse(response);
        },
    },

    // 对话历史管理
    conversations: {
        // 获取对话列表（支持分页）
        getList: async (params?: { cursor?: string; limit?: number; search?: string }): Promise<{
            conversations: Array<{
                id: string;
                title: string;
                messageCount: number;
                createdAt: string;
                updatedAt: string;
            }>;
            nextCursor: string | null;
            hasMore: boolean;
        }> => {
            const query = new URLSearchParams();
            if (params?.cursor) query.set('cursor', params.cursor);
            if (params?.limit) query.set('limit', params.limit.toString());
            if (params?.search) query.set('search', params.search);
            const url = `${API_BASE_URL}/conversations${query.toString() ? '?' + query.toString() : ''}`;
            const response = await fetch(url, {
                credentials: 'include',
            });
            return handleResponse(response);
        },

        // 创建新对话
        create: async (): Promise<{
            message: string;
            conversation: {
                id: string;
                title: string;
                createdAt: string;
                updatedAt: string;
            };
        }> => {
            const response = await fetch(`${API_BASE_URL}/conversations`, {
                method: 'POST',
                credentials: 'include',
            });
            return handleResponse(response);
        },

        // 获取对话详情
        getById: async (id: string): Promise<{
            conversation: {
                id: string;
                title: string;
                trackId: string | null;
                messages: Array<{
                    id: string;
                    role: string;
                    content: string;
                    images: string[];
                    duration?: string;
                    timestamp: string;
                }>;
                createdAt: string;
                updatedAt: string;
            };
        }> => {
            const response = await fetch(`${API_BASE_URL}/conversations/${id}`, {
                credentials: 'include',
            });
            return handleResponse(response);
        },

        // 更新对话标题
        update: async (id: string, data: { title: string }): Promise<{
            message: string;
        }> => {
            const response = await fetch(`${API_BASE_URL}/conversations/${id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(data),
            });
            return handleResponse(response);
        },

        // 删除对话
        delete: async (id: string): Promise<{
            message: string;
        }> => {
            const response = await fetch(`${API_BASE_URL}/conversations/${id}`, {
                method: 'DELETE',
                credentials: 'include',
            });
            return handleResponse(response);
        },

        // 添加消息到对话
        addMessage: async (conversationId: string, data: {
            role: 'user' | 'assistant';
            content: string;
            images?: string[];
            duration?: string;
        }): Promise<{
            message: string;
            data: {
                id: string;
                role: string;
                content: string;
                images: string[];
                duration?: string;
                timestamp: string;
            };
        }> => {
            const response = await fetch(`${API_BASE_URL}/conversations/${conversationId}/messages`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(data),
            });
            return handleResponse(response);
        },
    },

    // 通知系统
    notifications: {
        // 获取通知列表
        getList: async (params?: {
            page?: number;
            pageSize?: number;
            type?: string;
            unreadOnly?: boolean;
        }): Promise<{
            notifications: Array<{
                id: string;
                type: string;
                title: string;
                content: string;
                isRead: boolean;
                link?: string;
                createdAt: string;
            }>;
            unreadCount: number;
            pagination: {
                page: number;
                pageSize: number;
                total: number;
                totalPages: number;
            };
        }> => {
            const query = new URLSearchParams();
            if (params?.page) query.set('page', params.page.toString());
            if (params?.pageSize) query.set('pageSize', params.pageSize.toString());
            if (params?.type) query.set('type', params.type);
            if (params?.unreadOnly) query.set('unreadOnly', 'true');

            const response = await fetch(`${API_BASE_URL}/notifications?${query.toString()}`, {
                credentials: 'include',
            });
            return handleResponse(response);
        },

        // 获取未读通知数
        getUnreadCount: async (): Promise<{ unreadCount: number }> => {
            const response = await fetch(`${API_BASE_URL}/notifications/unread-count`, {
                credentials: 'include',
            });
            return handleResponse(response);
        },

        // 标记通知为已读
        markAsRead: async (notificationId: string): Promise<{ message: string }> => {
            const response = await fetch(`${API_BASE_URL}/notifications/${notificationId}/read`, {
                method: 'PATCH',
                credentials: 'include',
            });
            return handleResponse(response);
        },

        // 标记所有通知为已读
        markAllAsRead: async (): Promise<{ message: string }> => {
            const response = await fetch(`${API_BASE_URL}/notifications/read-all`, {
                method: 'PATCH',
                credentials: 'include',
            });
            return handleResponse(response);
        },

        // 删除通知
        delete: async (notificationId: string): Promise<{ message: string }> => {
            const response = await fetch(`${API_BASE_URL}/notifications/${notificationId}`, {
                method: 'DELETE',
                credentials: 'include',
            });
            return handleResponse(response);
        },
    },

    // 竞赛和赛道
    contest: {
        // 获取竞赛列表
        getList: async (): Promise<{
            contests: Array<{
                id: string;
                title: string;
                description: string;
                coverImage: string | null;
                startAt: string;
                endAt: string;
                status: string;
                tracks: Array<{
                    id: string;
                    title: string;
                    description: string;
                }>;
            }>;
        }> => {
            const response = await fetch(`${API_BASE_URL}/contests`, {
                credentials: 'include',
            });
            return handleResponse(response);
        },

        // 获取某个竞赛的赛道
        getTracks: async (contestId: string): Promise<{
            tracks: Array<{
                id: string;
                title: string;
                description: string;
            }>;
        }> => {
            const response = await fetch(`${API_BASE_URL}/contests/${contestId}/tracks`, {
                credentials: 'include',
            });
            return handleResponse(response);
        },
    },

    // 赛道管理
    tracks: {
        // 获取所有可用赛道列表
        getList: async (): Promise<{
            tracks: Array<{
                id: string;
                title: string;
                description: string;
                contestId: string;
                contest: {
                    id: string;
                    title: string;
                };
                channelKey: string | null;
                baseUrl: string | null;
                model: string | null;
                hasDedicatedToken: boolean;
            }>;
        }> => {
            const response = await fetch(`${API_BASE_URL}/tracks`, {
                credentials: 'include',
            });
            return handleResponse(response);
        },
    },

    // 文件上传
    upload: {
        // 获取预签名上传URL
        getPresignedUrl: async (data: {
            fileName: string;
            fileType: string;
            fileSize: number;
        }): Promise<{
            uploadUrl: string;
            publicUrl: string;
            key: string;
            method: string;
        }> => {
            const response = await fetch(`${API_BASE_URL}/upload/presigned-url`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(data),
            });
            return handleResponse(response);
        },

        // 直接上传文件
        uploadImage: async (file: File): Promise<{
            message: string;
            url: string;
            key: string;
        }> => {
            const formData = new FormData();
            formData.append('file', file);

            const response = await fetch(`${API_BASE_URL}/upload/image`, {
                method: 'POST',
                credentials: 'include',
                body: formData,
            });
            return handleResponse(response);
        },

        // 删除文件
        delete: async (key: string): Promise<{ message: string }> => {
            const response = await fetch(`${API_BASE_URL}/upload/${key}`, {
                method: 'DELETE',
                credentials: 'include',
            });
            return handleResponse(response);
        },
    },

    // Gemini 文生图聊天
    gemini: {
        // 发送消息
        sendMessage: async (
            prompt: string,
            conversationId: string | null,
            messages: Array<{
                role: 'user' | 'assistant';
                content: string;
                images?: string[];
            }> = [],
            signal?: AbortSignal,
            timeout: number = DEFAULT_TIMEOUT,
            trackId?: string | null // 赛道 ID
        ): Promise<{
            content: string;
            images: string[];
            conversation_id: string;
            message_id: string;
            track_id?: string | null;
        }> => {
            const response = await fetchWithTimeout(
                `${API_BASE_URL}/gemini/chat`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    credentials: 'include',
                    body: JSON.stringify({
                        conversation_id: conversationId,
                        track_id: trackId,
                        messages,
                        prompt,
                    }),
                    signal,
                    timeout,
                }
            );

            if (!response.ok) {
                const data = await parseErrorResponse(response);
                if (data.code === 'API_TOKEN_REQUIRED' || response.status === 403) {
                    const error = new Error(data.message || data.error || '请先配置 API Token');
                    (error as Error & { code?: string }).code = 'API_TOKEN_REQUIRED';
                    throw error;
                }
                throw new Error(data.error || 'Gemini 请求失败');
            }

            return response.json();
        },

        // 流式发送消息
        sendMessageStream: async (
            prompt: string,
            conversationId: string | null,
            messages: Array<{
                role: 'user' | 'assistant';
                content: string;
                images?: string[];
            }> = [],
            onChunk: (data: { content?: string; image?: string }) => void,
            onComplete: (data: { content: string; images: string[]; conversation_id: string; message_id: string; track_id?: string | null }) => void,
            onError: (error: string) => void,
            signal?: AbortSignal,
            timeout: number = DEFAULT_TIMEOUT,
            trackId?: string | null // 赛道 ID
        ): Promise<void> => {
            const response = await fetchWithTimeout(
                `${API_BASE_URL}/gemini/chat/stream`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    credentials: 'include',
                    body: JSON.stringify({
                        conversation_id: conversationId,
                        track_id: trackId,
                        messages,
                        prompt,
                    }),
                    signal,
                    timeout,
                }
            );

            if (!response.ok) {
                const data = await parseErrorResponse(response);
                if (data.code === 'API_TOKEN_REQUIRED' || response.status === 403) {
                    const error = new Error(data.message || data.error || '请先配置 API Token');
                    (error as Error & { code?: string }).code = 'API_TOKEN_REQUIRED';
                    throw error;
                }
                throw new Error(data.error || 'Gemini 请求失败');
            }

            const reader = response.body?.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            let fullContent = '';
            let generatedImages: string[] = [];
            let finalConversationId = conversationId || '';
            let finalTrackId: string | null = trackId || null;
            let messageId = '';

            if (!reader) {
                throw new Error('No response body');
            }

            try {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;

                    buffer += decoder.decode(value, { stream: true });
                    const lines = buffer.split('\n');
                    buffer = lines.pop() || '';

                    for (const line of lines) {
                        if (line.startsWith('data: ')) {
                            try {
                                const data = JSON.parse(line.slice(6));

                                if (data.event === 'error') {
                                    onError(data.error || 'Stream error occurred');
                                    return;
                                }

                                if (data.conversation_id) {
                                    finalConversationId = data.conversation_id;
                                }

                                if (data.track_id !== undefined) {
                                    finalTrackId = data.track_id;
                                }

                                if (data.message_id) {
                                    messageId = data.message_id;
                                }

                                if (data.content) {
                                    fullContent += data.content;
                                    onChunk({ content: data.content });
                                }

                                if (data.image) {
                                    generatedImages.push(data.image);
                                    onChunk({ image: data.image });
                                }

                                if (data.event === 'message_end') {
                                    onComplete({
                                        content: fullContent,
                                        images: generatedImages,
                                        conversation_id: finalConversationId,
                                        message_id: messageId,
                                        track_id: finalTrackId,
                                    });
                                    return;
                                }
                            } catch (e) {
                                console.warn('Failed to parse SSE data:', e);
                            }
                        }
                    }
                }
            } catch (e) {
                if (e instanceof Error && e.name === 'AbortError') {
                    throw e;
                }
                onError(e instanceof Error ? e.message : 'Unknown error');
            }
        },
    },
};

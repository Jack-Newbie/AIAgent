const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '/api';

interface ApiError {
    error: string;
    details?: unknown;
}

interface GenerateProgress {
    progress: number;
    message: string;
}

interface GenerateResult {
    type: 'result';
    images: string[];
    prompt: string;
    trackId: string;
    submissionId?: string;
}

// Dify Chat Types
interface ChatMessage {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    images?: string[];
    timestamp: Date;
    duration?: string;
}

interface DifyStreamEvent {
    event: 'message' | 'agent_message' | 'agent_thought' | 'tool_call' | 'tool_output' | 'message_end' | 'error';
    message_id?: string;
    conversation_id?: string;
    answer?: string;
    metadata?: {
        usage?: {
            prompt_tokens: number;
            completion_tokens: number;
            total_tokens: number;
        };
    };
    image_urls?: string[];
}

async function handleResponse<T>(response: Response): Promise<T> {
    const data = await response.json();
    if (!response.ok) {
        // 处理 401 未授权错误
        if (response.status === 401) {
            throw new Error((data as ApiError).error || 'Unauthorized: 请先登录');
        }
        throw new Error((data as ApiError).error || 'API Error');
    }
    return data as T;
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

    generate: {
        async start(
            trackId: string,
            prompt: string,
            onProgress: (data: GenerateProgress) => void,
            onResult: (data: GenerateResult) => void,
            signal?: AbortSignal
        ): Promise<void> {
            const response = await fetch(`${API_BASE_URL}/generate`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
                body: JSON.stringify({ trackId, prompt }),
                signal,
            });

            if (!response.ok) {
                const data = await response.json();
                throw new Error(data.error || 'Generation failed');
            }

            const reader = response.body?.getReader();
            const decoder = new TextDecoder();
            let buffer = '';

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
                                if (data.type === 'result') {
                                    onResult(data as GenerateResult);
                                    return;
                                } else {
                                    onProgress(data as GenerateProgress);
                                }
                            } catch (e) {
                            }
                        }
                    }
                }
            } catch (e) {
                if (e instanceof Error && e.name === 'AbortError') {
                    throw e;
                }
            }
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

    chat: {
        async sendMessage(
            message: string,
            conversationId: string | null,
            onChunk: (chunk: { content?: string; images?: string[]; conversationId?: string }) => void,
            onComplete: (result: { content: string; images: string[]; conversationId: string; messageId: string }) => void,
            onError: (error: string) => void,
            signal?: AbortSignal
        ): Promise<void> {
            const response = await fetch(`${API_BASE_URL}/chat`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
                body: JSON.stringify({
                    message,
                    conversation_id: conversationId,
                }),
                signal,
            });

            if (!response.ok) {
                let data: { code?: string; message?: string; error?: string } = {};
                try {
                    const text = await response.text();
                    try {
                        data = JSON.parse(text);
                    } catch {
                    }
                } catch {
                }
                if (data.code === 'API_TOKEN_REQUIRED' || response.status === 403) {
                    const error = new Error(data.message || data.error || '请先配置 API Token');
                    (error as Error & { code: string }).code = 'API_TOKEN_REQUIRED';
                    throw error;
                }
                throw new Error(data.error || 'Chat request failed');
            }

            const reader = response.body?.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            let fullContent = '';
            let finalConversationId = conversationId || '';
            let messageId = '';
            let imageUrls: string[] = [];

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
                                const data: DifyStreamEvent = JSON.parse(line.slice(6));

                                if (data.event === 'error') {
                                    onError('Stream error occurred');
                                    return;
                                }

                                if (data.conversation_id) {
                                    finalConversationId = data.conversation_id;
                                }

                                if (data.message_id) {
                                    messageId = data.message_id;
                                }

                                if (data.image_urls && data.image_urls.length > 0) {
                                    imageUrls = data.image_urls;
                                }

                                if (data.answer) {
                                    fullContent += data.answer;
                                    onChunk({
                                        content: data.answer,
                                        images: imageUrls,
                                        conversationId: finalConversationId,
                                    });
                                }

                                if (data.event === 'message_end') {
                                    onComplete({
                                        content: fullContent,
                                        images: imageUrls,
                                        conversationId: finalConversationId,
                                        messageId,
                                    });
                                    return;
                                }
                            } catch (e) {
                                // 忽略解析错误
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
};

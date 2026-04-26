import { API_ENDPOINTS } from './api-endpoints';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '/api';

async function fetchWithCredentials(url: string, options: RequestInit = {}, signal?: AbortSignal) {
    const response = await fetch(`${API_BASE_URL}${url}`, {
        ...options,
        credentials: 'include',
        headers: {
            'Content-Type': 'application/json',
            ...options.headers,
        },
        signal,
    });

    if (response.status === 401) {
        const refreshed = await refreshAccessToken(signal);
        if (refreshed) {
            return fetch(`${API_BASE_URL}${url}`, {
                ...options,
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json',
                    ...options.headers,
                },
                signal,
            });
        }
    }

    return response;
}

// 通用 API 请求函数
export async function fetchApi(url: string, options: RequestInit = {}) {
    try {
        const response = await fetchWithCredentials(url, options);
        const data = await response.json();
        
        if (!response.ok) {
            return { error: data.error || `请求失败: ${response.status}` };
        }
        
        return data;
    } catch (error) {
        console.error('API request error:', error);
        return { error: '网络请求失败，请检查API服务是否运行' };
    }
}

async function refreshAccessToken(signal?: AbortSignal): Promise<boolean> {
    try {
        const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.AUTH.REFRESH}`, {
            method: 'POST',
            credentials: 'include',
            signal,
        });

        if (response.ok) {
            const data = await response.json();
            if (data.admin) {
                return true;
            }
        }
        return false;
    } catch {
        return false;
    }
}

export const adminApi = {
    login: async (email: string, password: string) => {
        try {
            const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.AUTH.LOGIN}`, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password }),
            });

            if (!response.ok) {
                const contentType = response.headers.get('content-type');
                if (contentType && contentType.includes('application/json')) {
                    const errorData = await response.json();
                    return { error: errorData.error || `登录失败: ${response.status}` };
                } else {
                    const text = await response.text();
                    console.error('Non-JSON response:', text.slice(0, 200));
                    return { error: `服务器错误: ${response.status}` };
                }
            }

            const data = await response.json();
            return data;
        } catch (error) {
            console.error('API login error:', error);
            return { error: '网络请求失败，请检查API服务是否运行' };
        }
    },

    logout: async () => {
        try {
            await fetch(`${API_BASE_URL}${API_ENDPOINTS.AUTH.LOGOUT}`, {
                method: 'POST',
                credentials: 'include',
            });
        } catch (error) {
            console.error('Logout error:', error);
        }
    },

    getUsers: async (page = 1, pageSize = 20, search = '', signal?: AbortSignal) => {
        const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
        if (search) params.append('search', search);
        const response = await fetchWithCredentials(`${API_ENDPOINTS.USERS.LIST}?${params}`, {}, signal);
        return response.json();
    },

    banUser: async (userId: string, banned: boolean) => {
        const response = await fetchWithCredentials(API_ENDPOINTS.USERS.BAN(userId), {
            method: 'PATCH',
            body: JSON.stringify({ banned }),
        });
        return response.json();
    },

    getAdmins: async (signal?: AbortSignal) => {
        const response = await fetchWithCredentials(API_ENDPOINTS.ADMINS.LIST, {}, signal);
        return response.json();
    },

    createAdmin: async (email: string, password: string, role: 'SUPER_ADMIN' | 'ADMIN') => {
        const response = await fetchWithCredentials(API_ENDPOINTS.ADMINS.CREATE, {
            method: 'POST',
            body: JSON.stringify({ email, password, role }),
        });
        return response.json();
    },

    deleteAdmin: async (adminId: string) => {
        const response = await fetchWithCredentials(API_ENDPOINTS.ADMINS.DELETE(adminId), {
            method: 'DELETE',
        });
        return response.json();
    },

    promoteAdmin: async (adminId: string) => {
        const response = await fetchWithCredentials(API_ENDPOINTS.ADMINS.PROMOTE(adminId), {
            method: 'PATCH',
        });
        return response.json();
    },

    demoteAdmin: async (adminId: string) => {
        const response = await fetchWithCredentials(API_ENDPOINTS.ADMINS.DEMOTE(adminId), {
            method: 'PATCH',
        });
        return response.json();
    },

    getTextToImageData: async (page = 1, pageSize = 20, search = '', sortBy = 'createdAt', sortOrder = 'desc', signal?: AbortSignal) => {
        const params = new URLSearchParams({
            page: String(page),
            pageSize: String(pageSize),
            sortBy,
            sortOrder,
        });
        if (search) params.append('search', search);
        const response = await fetchWithCredentials(`${API_ENDPOINTS.TEXT_TO_IMAGE.LIST}?${params}`, {}, signal);
        return response.json();
    },

    getTextToImageDetail: async (id: string) => {
        const response = await fetchWithCredentials(API_ENDPOINTS.TEXT_TO_IMAGE.DETAIL(id));
        return response.json();
    },

    createTextToImage: async (data: { userId: string; prompt: string; imageUrl: string }) => {
        const response = await fetchWithCredentials(API_ENDPOINTS.TEXT_TO_IMAGE.CREATE, {
            method: 'POST',
            body: JSON.stringify(data),
        });
        return response.json();
    },

    updateTextToImage: async (id: string, data: { prompt?: string; imageUrl?: string }) => {
        const response = await fetchWithCredentials(API_ENDPOINTS.TEXT_TO_IMAGE.UPDATE(id), {
            method: 'PATCH',
            body: JSON.stringify(data),
        });
        return response.json();
    },

    deleteTextToImage: async (id: string) => {
        const response = await fetchWithCredentials(API_ENDPOINTS.TEXT_TO_IMAGE.DELETE(id), {
            method: 'DELETE',
        });
        return response.json();
    },

    batchDeleteTextToImage: async (ids: string[]) => {
        const response = await fetchWithCredentials(API_ENDPOINTS.TEXT_TO_IMAGE.BATCH_DELETE, {
            method: 'POST',
            body: JSON.stringify({ ids }),
        });
        return response.json();
    },
};

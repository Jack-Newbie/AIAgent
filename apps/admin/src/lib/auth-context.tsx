'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

interface Admin {
    id: string;
    email: string;
    role: 'SUPER_ADMIN' | 'ADMIN';
}

interface AuthContextType {
    admin: Admin | null;
    isLoading: boolean;
    login: (admin: Admin) => void;
    logout: (onLogoutComplete?: () => void) => Promise<void>;
    refreshAdmin: () => Promise<boolean>;
    isSuperAdmin: boolean;
}

const ADMIN_CACHE_KEY = 'admin_cache';
const CACHE_EXPIRY_MS = 24 * 60 * 60 * 1000; // 24小时

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '/api';

function getCookie(name: string): string | null {
    if (typeof document === 'undefined') return null;
    const value = `; ${document.cookie}`;
    const parts = value.split(`; ${name}=`);
    if (parts.length === 2) return parts.pop()?.split(';').shift() || null;
    return null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [admin, setAdmin] = useState<Admin | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    // 从 localStorage 读取缓存的 admin 信息
    const getCachedAdmin = useCallback((): Admin | null => {
        if (typeof window === 'undefined') return null;
        try {
            const cached = localStorage.getItem(ADMIN_CACHE_KEY);
            if (cached) {
                const { admin: cachedAdmin, timestamp } = JSON.parse(cached);
                if (Date.now() - timestamp < CACHE_EXPIRY_MS) {
                    return cachedAdmin;
                }
                localStorage.removeItem(ADMIN_CACHE_KEY);
            }
        } catch (e) {
            console.error('[Auth] Failed to read cached admin:', e);
        }
        return null;
    }, []);

    // 缓存 admin 信息到 localStorage
    const cacheAdmin = useCallback((adminData: Admin | null) => {
        if (typeof window === 'undefined') return;
        try {
            if (adminData) {
                localStorage.setItem(ADMIN_CACHE_KEY, JSON.stringify({
                    admin: adminData,
                    timestamp: Date.now(),
                }));
            } else {
                localStorage.removeItem(ADMIN_CACHE_KEY);
            }
        } catch (e) {
            console.error('[Auth] Failed to cache admin:', e);
        }
    }, []);

    const refreshAdmin = useCallback(async (): Promise<boolean> => {
        try {
            const response = await fetch(`${API_BASE_URL}/admin/auth/me`, {
                credentials: 'include',
            });

            if (response.ok) {
                const data = await response.json();
                if (data.admin) {
                    setAdmin(data.admin);
                    cacheAdmin(data.admin);
                    return true;
                }
            }
            
            // Token 无效或过期，清除 admin 状态
            setAdmin(null);
            cacheAdmin(null);
            return false;
        } catch (error) {
            console.error('[Auth] Failed to fetch admin:', error);
            setAdmin(null);
            cacheAdmin(null);
            return false;
        }
    }, [cacheAdmin]);

    useEffect(() => {
        // 只在客户端执行
        if (typeof window === 'undefined') {
            setIsLoading(false);
            return;
        }

        const initAuth = async () => {
            // 首先尝试从缓存恢复 admin 信息（避免侧边栏闪烁）
            const cachedAdmin = getCachedAdmin();
            if (cachedAdmin) {
                setAdmin(cachedAdmin);
            }

            const accessToken = getCookie('admin_access_token');
            if (accessToken) {
                const success = await refreshAdmin();
                if (!success) {
                    // Token 无效，尝试刷新 token
                    try {
                        const refreshResponse = await fetch(`${API_BASE_URL}/admin/auth/refresh`, {
                            method: 'POST',
                            credentials: 'include',
                        });
                        
                        if (refreshResponse.ok) {
                            // 刷新成功，重新获取 admin 信息
                            await refreshAdmin();
                        } else {
                            // 刷新失败，清除缓存
                            cacheAdmin(null);
                        }
                    } catch (error) {
                        console.error('[Auth] Token refresh failed:', error);
                        // 网络错误时保留缓存的 admin 信息
                    }
                }
            } else {
                // 没有 access token，清除缓存
                cacheAdmin(null);
            }
            setIsLoading(false);
        };

        initAuth();
    }, [refreshAdmin, getCachedAdmin, cacheAdmin]);

    // 定时自动刷新 token（每 10 分钟刷新一次，因为 access token 15 分钟过期）
    useEffect(() => {
        if (typeof window === 'undefined') return;
        if (!admin) return;

        const refreshInterval = setInterval(async () => {
            const accessToken = getCookie('admin_access_token');
            if (accessToken) {
                const success = await refreshAdmin();
                if (!success) {
                    // 尝试使用 refresh token 刷新
                    try {
                        const refreshResponse = await fetch(`${API_BASE_URL}/admin/auth/refresh`, {
                            method: 'POST',
                            credentials: 'include',
                        });
                        
                        if (refreshResponse.ok) {
                            await refreshAdmin();
                            console.log('[Auth] Token auto-refreshed successfully');
                        } else {
                            console.error('[Auth] Auto-refresh failed, user may need to re-login');
                        }
                    } catch (error) {
                        console.error('[Auth] Auto-refresh error:', error);
                    }
                }
            }
        }, 10 * 60 * 1000); // 10 分钟

        return () => clearInterval(refreshInterval);
    }, [admin, refreshAdmin]);

    const login = (adminData: Admin) => {
        setAdmin(adminData);
        cacheAdmin(adminData);
    };

    const logout = async (onLogoutComplete?: () => void) => {
        try {
            await fetch(`${API_BASE_URL}/admin/auth/logout`, {
                method: 'POST',
                credentials: 'include',
            });
        } catch (error) {
            console.error('Logout error:', error);
        }
        setAdmin(null);
        cacheAdmin(null);
        onLogoutComplete?.();
    };

    return (
        <AuthContext.Provider
            value={{
                admin,
                isLoading,
                login,
                logout,
                refreshAdmin,
                isSuperAdmin: admin?.role === 'SUPER_ADMIN',
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}

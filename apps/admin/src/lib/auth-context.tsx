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
    refreshAdmin: () => Promise<void>;
    isSuperAdmin: boolean;
}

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

    const refreshAdmin = useCallback(async (): Promise<void> => {
        try {
            const response = await fetch(`${API_BASE_URL}/admin/auth/me`, {
                credentials: 'include',
            });

            if (response.ok) {
                const data = await response.json();
                if (data.admin) {
                    setAdmin(data.admin);
                }
            }
        } catch (error) {
            console.error('[Auth] Failed to fetch admin:', error);
        }
    }, []);

    useEffect(() => {
        // 只在客户端执行
        if (typeof window === 'undefined') {
            setIsLoading(false);
            return;
        }

        const accessToken = getCookie('admin_access_token');
        if (accessToken) {
            refreshAdmin().finally(() => setIsLoading(false));
        } else {
            setIsLoading(false);
        }
    }, [refreshAdmin]);

    const login = (adminData: Admin) => {
        setAdmin(adminData);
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

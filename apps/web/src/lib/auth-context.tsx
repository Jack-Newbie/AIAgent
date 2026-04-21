'use client';

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';

interface User {
    id: string;
    email: string;
    username: string;
    avatar: string | null;
    createdAt?: string;
}

interface AuthContextType {
    user: User | null;
    isLoading: boolean;
    login: (user: User) => void;
    logout: () => void;
    refreshUser: () => Promise<void>;
    updateUser: (updates: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '/api';
const TOKEN_REFRESH_THRESHOLD = 60 * 1000;

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isInitialized, setIsInitialized] = useState(false);

    const refreshUser = useCallback(async (): Promise<void> => {
        try {
            const response = await fetch(`${API_BASE_URL}/auth/me`, {
                credentials: 'include',
            });

            if (response.ok) {
                const data = await response.json();
                if (data.user) {
                    setUser(data.user);
                    scheduleTokenRefresh(data.exp);
                }
            } else {
                setUser(null);
                document.cookie = 'access_token=; Max-Age=0; path=/';
                fetch(`${API_BASE_URL}/auth/logout`, { method: 'POST', credentials: 'include' }).catch(() => {});
            }
        } catch (error) {
            console.error('Failed to fetch user:', error);
        }
    }, []);

    const scheduleTokenRefresh = useCallback((exp: number) => {
        const timeUntilRefresh = exp * 1000 - Date.now() - TOKEN_REFRESH_THRESHOLD;

        if (timeUntilRefresh <= 0) {
            fetch(`${API_BASE_URL}/auth/refresh`, { method: 'POST', credentials: 'include' })
                .then(res => { if (res.ok) refreshUser(); })
                .catch(console.error);
            return;
        }

        const timeoutId = setTimeout(() => {
            fetch(`${API_BASE_URL}/auth/refresh`, { method: 'POST', credentials: 'include' })
                .then(res => { if (res.ok) refreshUser(); })
                .catch(console.error);
        }, timeUntilRefresh);

        return () => clearTimeout(timeoutId);
    }, []);

    useEffect(() => {
        if (isInitialized) return;

        const initAuth = async () => {
            await refreshUser();
            setIsInitialized(true);
            setIsLoading(false);
        };

        initAuth();
    }, [refreshUser, isInitialized]);

    const login = (userData: User) => {
        setUser(userData);
        setIsLoading(false);
        setIsInitialized(true);
    };

    const updateUser = (updates: Partial<User>) => {
        if (user) {
            setUser({ ...user, ...updates });
        }
    };

    const logout = async () => {
        try {
            await fetch(`${API_BASE_URL}/auth/logout`, {
                method: 'POST',
                credentials: 'include',
            });
        } catch (error) {
            console.error('Logout error:', error);
        }
        setUser(null);
        setIsLoading(false);
        setIsInitialized(false);
    };

    return (
        <AuthContext.Provider value={{ user, isLoading, login, logout, refreshUser, updateUser }}>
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

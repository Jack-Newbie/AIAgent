import { useState, useCallback } from 'react';

interface Toast {
    id: string;
    title: string;
    description?: string;
    variant?: 'default' | 'destructive';
}

interface ToastOptions {
    title: string;
    description?: string;
    variant?: 'default' | 'destructive';
}

export function useToast() {
    const [toasts, setToasts] = useState<Toast[]>([]);

    const toast = useCallback((options: ToastOptions) => {
        const id = Math.random().toString(36).substring(2, 9);
        const newToast: Toast = {
            id,
            title: options.title,
            description: options.description,
            variant: options.variant || 'default',
        };

        setToasts((prev) => [...prev, newToast]);

        // 自动移除 toast
        setTimeout(() => {
            setToasts((prev) => prev.filter((t) => t.id !== id));
        }, 5000);

        // 同时在控制台输出
        if (options.variant === 'destructive') {
            console.error(`[Toast] ${options.title}: ${options.description}`);
        } else {
            console.log(`[Toast] ${options.title}: ${options.description}`);
        }
    }, []);

    const dismissToast = useCallback((id: string) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    return {
        toast,
        toasts,
        dismissToast,
    };
}

import Redis from 'ioredis';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

// 创建Redis客户端，添加重连配置和错误处理
export const redis = new Redis(REDIS_URL, {
    retryStrategy: (times) => {
        // 重连策略：最多重试5次，每次间隔递增
        if (times > 5) {
            console.log('Redis connection failed after 5 retries, giving up.');
            return null; // 停止重连
        }
        const delay = Math.min(times * 100, 3000);
        return delay;
    },
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    showFriendlyErrorStack: process.env.NODE_ENV !== 'production',
});

// 监听错误事件，避免未处理的错误导致进程退出
redis.on('error', (err) => {
    // 只在第一次连接失败时打印错误，避免重复日志
    if (err.message?.includes('ECONNREFUSED')) {
        // 静默处理连接错误，不打印堆栈
        return;
    }
    console.error('Redis error:', err.message);
});

redis.on('connect', () => {
    console.log('Redis connected successfully');
});

redis.on('reconnecting', () => {
    // 静默处理重连事件
});

export async function setVerificationCode(email: string, code: string): Promise<void> {
    try {
        const key = `verification:${email}`;
        await redis.setex(key, 600, code);
    } catch (error) {
        console.error('Failed to set verification code:', error);
        throw error;
    }
}

export async function getVerificationCode(email: string): Promise<string | null> {
    try {
        const key = `verification:${email}`;
        return redis.get(key);
    } catch (error) {
        console.error('Failed to get verification code:', error);
        return null;
    }
}

export async function deleteVerificationCode(email: string): Promise<void> {
    try {
        const key = `verification:${email}`;
        await redis.del(key);
    } catch (error) {
        console.error('Failed to delete verification code:', error);
    }
}

export async function setRefreshToken(userId: string, token: string): Promise<void> {
    try {
        const key = `refresh:${userId}`;
        await redis.setex(key, 604800, token);
    } catch (error) {
        console.error('Failed to set refresh token:', error);
        throw error;
    }
}

export async function getRefreshToken(userId: string): Promise<string | null> {
    try {
        const key = `refresh:${userId}`;
        return redis.get(key);
    } catch (error) {
        console.error('Failed to get refresh token:', error);
        return null;
    }
}

export async function deleteRefreshToken(userId: string): Promise<void> {
    try {
        const key = `refresh:${userId}`;
        await redis.del(key);
    } catch (error) {
        console.error('Failed to delete refresh token:', error);
    }
}

function requireEnv(key: string, defaultValue?: string): string {
    const value = process.env[key] || defaultValue;
    if (value === undefined) {
        throw new Error(`Missing required environment variable: ${key}`);
    }
    return value;
}

export const config = {
    nodeEnv: process.env.NODE_ENV || 'development',
    isProduction: process.env.NODE_ENV === 'production',
    isDevelopment: process.env.NODE_ENV !== 'production',

    server: {
        port: parseInt(process.env.PORT || '4000', 10),
        hostname: process.env.HOSTNAME || '127.0.0.1',
    },

    database: {
        url: requireEnv('DATABASE_URL'),
    },

    redis: {
        url: process.env.REDIS_URL || 'redis://localhost:6379',
    },

    jwt: {
        secret: requireEnv('JWT_SECRET', 'dev-jwt-secret-key-change-in-production-min-32-chars!!'),
        refreshSecret: requireEnv('REFRESH_SECRET', 'dev-refresh-secret-key-change-in-production-min-32-chars!!'),
    },

    encryption: {
        key: requireEnv('ENCRYPTION_KEY', '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'),
    },

    cors: {
        origins: (process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:3001').split(','),
    },

    storage: {
        provider: process.env.STORAGE_PROVIDER || 'local',
        uploadDir: process.env.UPLOAD_DIR || './uploads',
        publicUrlPrefix: process.env.PUBLIC_URL_PREFIX || '/uploads',
    },

    r2: {
        accountId: process.env.R2_ACCOUNT_ID,
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
        bucketName: process.env.R2_BUCKET_NAME || 'creator-community',
        publicUrl: process.env.R2_PUBLIC_URL,
    },

    oss: {
        region: process.env.OSS_REGION || 'oss-cn-hangzhou',
        accessKeyId: process.env.OSS_ACCESS_KEY_ID,
        accessKeySecret: process.env.OSS_ACCESS_KEY_SECRET,
        bucket: process.env.OSS_BUCKET || 'creator-community',
        publicUrl: process.env.OSS_PUBLIC_URL,
    },

    email: {
        aliyunAccessKeyId: process.env.ALIYUN_ACCESS_KEY_ID || '',
        aliyunAccessKeySecret: process.env.ALIYUN_ACCESS_KEY_SECRET || '',
        region: process.env.ALIYUN_DIRECT_MAIL_REGION || 'cn-hangzhou',
        senderEmail: process.env.SENDER_EMAIL || '',
        senderName: process.env.SENDER_NAME || 'Image Contest',
    },
} as const;

import { Context } from 'hono';
import { getCookie } from 'hono/cookie';
import { SignJWT, jwtVerify, JWTPayload as JoseJWTPayload } from 'jose';

// 强制要求环境变量配置，生产环境不允许使用默认密钥
const JWT_SECRET = process.env.JWT_SECRET;
const REFRESH_SECRET = process.env.REFRESH_SECRET;

// 生产环境强制检查密钥配置
if (process.env.NODE_ENV === 'production') {
    if (!JWT_SECRET || JWT_SECRET.length < 32) {
        throw new Error('FATAL: JWT_SECRET environment variable must be set and at least 32 characters long in production.');
    }
    if (!REFRESH_SECRET || REFRESH_SECRET.length < 32) {
        throw new Error('FATAL: REFRESH_SECRET environment variable must be set and at least 32 characters long in production.');
    }
}

// 开发环境使用默认密钥（仅用于开发）
const DEFAULT_JWT_SECRET = 'dev-jwt-secret-key-change-in-production-min-32-chars!!';
const DEFAULT_REFRESH_SECRET = 'dev-refresh-secret-key-change-in-production-min-32-chars!!';

const ACCESS_TOKEN_EXPIRY = '15m';
const REFRESH_TOKEN_EXPIRY = '7d';

// 使用 TextEncoder 转换密钥
const getJwtSecret = () => new TextEncoder().encode(JWT_SECRET || DEFAULT_JWT_SECRET);
const getRefreshSecret = () => new TextEncoder().encode(REFRESH_SECRET || DEFAULT_REFRESH_SECRET);

export interface JWTPayload extends JoseJWTPayload {
    sub: string;
    email: string;
    type: 'access' | 'refresh';
}

/**
 * 创建访问令牌
 * 使用 jose 库的 SignJWT，符合 JWT 标准
 */
export async function createAccessToken(userId: string, email: string): Promise<string> {
    const secret = getJwtSecret();
    
    const token = await new SignJWT({ 
        sub: userId, 
        email, 
        type: 'access' 
    })
        .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
        .setIssuedAt()
        .setExpirationTime(ACCESS_TOKEN_EXPIRY)
        .sign(secret);
    
    return token;
}

/**
 * 创建刷新令牌
 */
export async function createRefreshToken(userId: string): Promise<string> {
    const secret = getRefreshSecret();
    
    const token = await new SignJWT({ 
        sub: userId, 
        type: 'refresh' 
    })
        .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
        .setIssuedAt()
        .setExpirationTime(REFRESH_TOKEN_EXPIRY)
        .sign(secret);
    
    return token;
}

/**
 * 验证访问令牌
 * 使用 jose 库的 jwtVerify，安全可靠
 */
export async function verifyAccessToken(token: string): Promise<JWTPayload | null> {
    try {
        const secret = getJwtSecret();
        const { payload } = await jwtVerify(token, secret, {
            algorithms: ['HS256'],
        });
        
        // 验证类型
        if (payload.type !== 'access') {
            return null;
        }
        
        return payload as JWTPayload;
    } catch (error) {
        // 验证失败（过期、签名错误等）
        return null;
    }
}

/**
 * 验证刷新令牌
 */
export async function verifyRefreshToken(token: string): Promise<JWTPayload | null> {
    try {
        const secret = getRefreshSecret();
        const { payload } = await jwtVerify(token, secret, {
            algorithms: ['HS256'],
        });
        
        // 验证类型
        if (payload.type !== 'refresh') {
            return null;
        }
        
        return payload as JWTPayload;
    } catch (error) {
        return null;
    }
}

/**
 * 认证中间件
 * 用于保护需要登录的路由
 */
export function authMiddleware() {
    return async (c: Context, next: () => Promise<void>) => {
        let token: string | undefined;
        const authHeader = c.req.header('Authorization');

        if (authHeader?.startsWith('Bearer ')) {
            token = authHeader.slice(7);
        } else {
            token = getCookie(c, 'access_token');
        }

        if (!token) {
            return c.json({ error: 'Unauthorized' }, 401);
        }

        const payload = await verifyAccessToken(token);
        if (!payload) {
            return c.json({ error: 'Invalid or expired token' }, 401);
        }

        c.set('userId', payload.sub);
        c.set('email', payload.email);
        await next();
    };
}

/**
 * 验证认证状态
 * 用于可选认证的场景
 */
export async function verifyAuth(c: Context): Promise<{ success: boolean; userId?: string; email?: string }> {
    let token: string | undefined;
    const authHeader = c.req.header('Authorization');

    if (authHeader?.startsWith('Bearer ')) {
        token = authHeader.slice(7);
    } else {
        token = getCookie(c, 'access_token');
    }

    if (!token) {
        return { success: false };
    }

    const payload = await verifyAccessToken(token);
    if (!payload) {
        return { success: false };
    }

    return { success: true, userId: payload.sub, email: payload.email };
}

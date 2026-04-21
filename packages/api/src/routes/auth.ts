import { Hono, Context } from 'hono';
import { z } from 'zod';
import { getCookie } from 'hono/cookie';
import bcrypt from 'bcryptjs';
import { prisma } from '@repo/db';
import { validateEmailFormat, generateVerificationCode } from '../utils/email-validator';
import { setVerificationCode, getVerificationCode, deleteVerificationCode } from '../utils/redis';
import { sendVerificationEmail } from '../utils/email';
import { createAccessToken, createRefreshToken, verifyRefreshToken } from '../utils/jwt';
import { setRefreshToken, deleteRefreshToken, getRefreshToken } from '../utils/redis';

const auth = new Hono();

const sendCodeSchema = z.object({
    email: z.string().email(),
});

const registerSchema = z.object({
    email: z.string().email(),
    code: z.string().length(6),
    password: z.string().min(8).max(32),
    username: z.string().min(3).max(20).regex(/^[a-zA-Z0-9_]+$/),
});

const loginSchema = z.object({
    email: z.string().email(),
    password: z.string(),
});

const refreshSchema = z.object({
    refreshToken: z.string(),
});

const REFRESH_TOKEN_COOKIE_KEY = 'refresh_token';
const ACCESS_TOKEN_COOKIE_KEY = 'access_token';

function setAuthCookies(c: Context, accessToken: string, refreshToken: string, isProduction: boolean) {
    // 开发环境不使用 Secure，因为本地开发通常是 HTTP
    // 生产环境使用 Secure 确保 Cookie 只在 HTTPS 下传输
    const secure = isProduction ? '; Secure' : '';
    // 开发环境不使用 HttpOnly，允许前端 JavaScript 读取（用于调试）
    // 生产环境使用 HttpOnly 增加安全性
    const httpOnly = isProduction ? 'HttpOnly; ' : '';
    // 开发环境使用 Lax 允许同站请求（localhost:3000 到 localhost:4000 被视为同站）
    const sameSite = 'Lax';
    c.header('Set-Cookie', `${ACCESS_TOKEN_COOKIE_KEY}=${accessToken}; ${httpOnly}SameSite=${sameSite}; Path=/; Max-Age=${15 * 60}${secure}`);
    c.header('Set-Cookie', `${REFRESH_TOKEN_COOKIE_KEY}=${refreshToken}; ${httpOnly}SameSite=${sameSite}; Path=/; Max-Age=${7 * 24 * 60 * 60}${secure}`, { append: true });
}

function clearAuthCookies(c: Context, isProduction: boolean) {
    const secure = isProduction ? '; Secure' : '';
    const httpOnly = isProduction ? 'HttpOnly; ' : '';
    const sameSite = 'Lax';
    c.header('Set-Cookie', `${ACCESS_TOKEN_COOKIE_KEY}=; ${httpOnly}SameSite=${sameSite}; Path=/; Max-Age=0${secure}`);
    c.header('Set-Cookie', `${REFRESH_TOKEN_COOKIE_KEY}=; ${httpOnly}SameSite=${sameSite}; Path=/; Max-Age=0${secure}`, { append: true });
}

auth.post('/send-code', async (c) => {
    try {
        const body = await c.req.json();
        const { email } = sendCodeSchema.parse(body);

        const validation = validateEmailFormat(email);
        if (!validation.valid || !validation.type) {
            return c.json(
                { error: '无效的邮箱格式，只支持 QQ 邮箱（@qq.com）和教育邮箱（@*.edu.cn / @*.edu）' },
                400
            );
        }

        const existingUser = await prisma.user.findUnique({ where: { email } });
        if (existingUser) {
            return c.json({ error: '该邮箱已注册，请直接登录' }, 400);
        }

        const code = generateVerificationCode();
        await setVerificationCode(email, code);

        const result = await sendVerificationEmail(email, code);
        if (!result.success) {
            return c.json({ error: `发送失败：${result.message}` }, 500);
        }

        return c.json({ message: '验证码已发送，请查收邮件' });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return c.json({ error: '参数错误', details: error.errors }, 400);
        }
        console.error('Send code error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

auth.post('/register', async (c) => {
    try {
        const body = await c.req.json();
        const { email, code, password, username } = registerSchema.parse(body);

        const validation = validateEmailFormat(email);
        if (!validation.valid || !validation.type) {
            return c.json(
                { error: '无效的邮箱格式，只支持 QQ 邮箱（@qq.com）和教育邮箱（@*.edu.cn / @*.edu）' },
                400
            );
        }

        const storedCode = await getVerificationCode(email);
        if (!storedCode || storedCode !== code) {
            return c.json({ error: '验证码错误或已过期' }, 400);
        }

        const existingUser = await prisma.user.findUnique({
            where: { email },
        });
        if (existingUser) {
            return c.json({ error: '该邮箱已注册' }, 400);
        }

        const existingUsername = await prisma.user.findUnique({
            where: { username },
        });
        if (existingUsername) {
            return c.json({ error: '用户名已被占用' }, 400);
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const user = await prisma.user.create({
            data: {
                email,
                password: hashedPassword,
                username,
                emailType: validation.type,
                emailVerified: true,
            },
        });

        await deleteVerificationCode(email);

        const accessToken = await createAccessToken(user.id, user.email);
        const refreshToken = await createRefreshToken(user.id);
        await setRefreshToken(user.id, refreshToken);

        const isProduction = process.env.NODE_ENV === 'production';
        setAuthCookies(c, accessToken, refreshToken, isProduction);

        return c.json({
            message: '注册成功',
            user: {
                id: user.id,
                email: user.email,
                username: user.username,
                avatar: user.avatar,
            },
        });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return c.json({ error: '参数错误', details: error.errors }, 400);
        }
        console.error('Register error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

auth.post('/login', async (c) => {
    try {
        const body = await c.req.json();
        const { email, password } = loginSchema.parse(body);

        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) {
            return c.json({ error: '邮箱或密码错误' }, 401);
        }

        // 检查用户是否被封禁
        if ((user as any).status === 'BANNED') {
            return c.json({
                error: '账号已被封禁',
                reason: (user as any).bannedReason || '违反社区规定',
            }, 403);
        }

        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (!isPasswordValid) {
            return c.json({ error: '邮箱或密码错误' }, 401);
        }

        const accessToken = await createAccessToken(user.id, user.email);
        const refreshToken = await createRefreshToken(user.id);
        await setRefreshToken(user.id, refreshToken);

        const isProduction = process.env.NODE_ENV === 'production';
        setAuthCookies(c, accessToken, refreshToken, isProduction);

        return c.json({
            message: '登录成功',
            user: {
                id: user.id,
                email: user.email,
                username: user.username,
                avatar: user.avatar,
            },
        });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return c.json({ error: '参数错误', details: error.errors }, 400);
        }
        console.error('Login error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

auth.post('/refresh', async (c) => {
    try {
        const cookieRefreshToken = getCookie(c, REFRESH_TOKEN_COOKIE_KEY);
        let refreshToken: string | undefined;

        if (cookieRefreshToken) {
            refreshToken = cookieRefreshToken;
        } else {
            // 尝试从请求体获取 refreshToken
            try {
                const body = await c.req.json();
                refreshToken = body.refreshToken;
            } catch {
                // 请求体为空或不是 JSON，忽略错误
                refreshToken = undefined;
            }
        }

        if (!refreshToken) {
            return c.json({ error: '缺少刷新令牌' }, 400);
        }

        const payload = await verifyRefreshToken(refreshToken);

        if (!payload) {
            return c.json({ error: '无效的刷新令牌' }, 401);
        }

        const user = await prisma.user.findUnique({
            where: { id: payload.sub },
        });

        if (!user) {
            return c.json({ error: '用户不存在' }, 401);
        }

        const storedToken = await getRefreshToken(user.id);
        if (storedToken !== refreshToken) {
            return c.json({ error: '刷新令牌已被使用或失效' }, 401);
        }

        const newAccessToken = await createAccessToken(user.id, user.email);
        const newRefreshToken = await createRefreshToken(user.id);
        await setRefreshToken(user.id, newRefreshToken);

        const isProduction = process.env.NODE_ENV === 'production';
        setAuthCookies(c, newAccessToken, newRefreshToken, isProduction);

        return c.json({
            user: {
                id: user.id,
                email: user.email,
                username: user.username,
                avatar: user.avatar,
            },
        });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return c.json({ error: '参数错误', details: error.errors }, 400);
        }
        console.error('Refresh error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

auth.post('/logout', async (c) => {
    try {
        const cookieRefreshToken = getCookie(c, REFRESH_TOKEN_COOKIE_KEY);
        let refreshToken: string | undefined;

        if (cookieRefreshToken) {
            refreshToken = cookieRefreshToken;
        } else {
            // 尝试从请求体获取 refreshToken
            try {
                const body = await c.req.json();
                refreshToken = body.refreshToken;
            } catch {
                // 请求体为空或不是 JSON，忽略错误
                refreshToken = undefined;
            }
        }

        if (refreshToken) {
            const payload = await verifyRefreshToken(refreshToken);
            if (payload) {
                await deleteRefreshToken(payload.sub);
            }
        }

        const isProduction = process.env.NODE_ENV === 'production';
        clearAuthCookies(c, isProduction);

        return c.json({ message: '登出成功' });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return c.json({ error: '参数错误', details: error.errors }, 400);
        }
        console.error('Logout error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

auth.get('/me', async (c) => {
    try {
        let token: string | undefined;
        const authHeader = c.req.header('Authorization');

        if (authHeader && authHeader.startsWith('Bearer ')) {
            token = authHeader.slice(7);
        } else {
            token = getCookie(c, ACCESS_TOKEN_COOKIE_KEY);
        }

        if (!token) {
            return c.json({ error: '未授权，请先登录' }, 401);
        }

        const jwt = await import('../utils/jwt');
        const payload = await jwt.verifyAccessToken(token);

        if (!payload) {
            return c.json({ error: '无效或过期的令牌' }, 401);
        }

        const user = await prisma.user.findUnique({
            where: { id: payload.sub },
            select: {
                id: true,
                email: true,
                username: true,
                avatar: true,
                emailVerified: true,
                emailType: true,
                createdAt: true,
            },
        });

        if (!user) {
            return c.json({ error: '用户不存在' }, 404);
        }

        return c.json({ user, exp: payload.exp });
    } catch (error) {
        console.error('Get me error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

export default auth;
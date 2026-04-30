import { Hono, Context } from 'hono';
import { z } from 'zod';
import { getCookie } from 'hono/cookie';
import bcrypt from 'bcryptjs';
import { prisma, AdminRole, Prisma } from '@repo/db';
import { createAccessToken, createRefreshToken, verifyAccessToken, verifyRefreshToken } from '../utils/jwt';
import { setRefreshToken, getRefreshToken, deleteRefreshToken } from '../utils/redis';

interface AdminUser {
    id: string;
    email: string;
    role: string;
}

interface AdminVariables {
    admin: AdminUser;
}

type AdminContext = Context<{ Variables: AdminVariables }>;

const admin = new Hono<{ Variables: AdminVariables }>();

const ADMIN_REFRESH_TOKEN_COOKIE_KEY = 'admin_refresh_token';
const ADMIN_ACCESS_TOKEN_COOKIE_KEY = 'admin_access_token';

function createAdminAuthCookies(accessToken: string, refreshToken: string, isProduction: boolean) {
    const secureFlag = isProduction ? '; Secure' : '';
    const httpOnlyFlag = 'HttpOnly; ';
    const refreshCookieOptions = `${httpOnlyFlag}SameSite=Lax; Path=/; Max-Age=${7 * 24 * 60 * 60}${secureFlag}`;
    const accessCookieOptions = `${httpOnlyFlag}SameSite=Lax; Path=/; Max-Age=${15 * 60}${secureFlag}`;
    return [
        `${ADMIN_ACCESS_TOKEN_COOKIE_KEY}=${accessToken}; ${accessCookieOptions}`,
        `${ADMIN_REFRESH_TOKEN_COOKIE_KEY}=${refreshToken}; ${refreshCookieOptions}`,
    ];
}

function clearAdminAuthCookies(isProduction: boolean) {
    const secureFlag = isProduction ? '; Secure' : '';
    const httpOnlyFlag = 'HttpOnly; ';
    return [
        `${ADMIN_ACCESS_TOKEN_COOKIE_KEY}=; ${httpOnlyFlag}SameSite=Lax; Path=/; Max-Age=0${secureFlag}`,
        `${ADMIN_REFRESH_TOKEN_COOKIE_KEY}=; ${httpOnlyFlag}SameSite=Lax; Path=/; Max-Age=0${secureFlag}`,
    ];
}

const loginSchema = z.object({
    email: z.string().email(),
    password: z.string(),
});

const refreshSchema = z.object({
    refreshToken: z.string(),
});

const reviewSchema = z.object({
    status: z.enum(['APPROVED', 'REJECTED']),
    reason: z.string().optional(),
});

const createAdminSchema = z.object({
    email: z.string().email(),
    password: z.string().min(8).max(32),
    role: z.enum(['SUPER_ADMIN', 'ADMIN']),
});

const authMiddleware = async (c: AdminContext, next: () => Promise<void>) => {
    let token: string | undefined;
    const authHeader = c.req.header('Authorization');

    if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.slice(7);
    } else {
        token = getCookie(c, ADMIN_ACCESS_TOKEN_COOKIE_KEY);
    }

    if (!token) {
        return c.json({ error: '未授权' }, 401);
    }

    try {
        const payload = await verifyAccessToken(token);
        if (!payload) {
            return c.json({ error: '无效的令牌' }, 401);
        }

        const adminUser = await prisma.admin.findUnique({
            where: { id: payload.sub },
        });

        if (!adminUser) {
            return c.json({ error: '管理员不存在' }, 401);
        }

        c.set('admin', { id: adminUser.id, email: adminUser.email, role: adminUser.role });
        await next();
    } catch (error) {
        return c.json({ error: '无效的令牌' }, 401);
    }
};

const superAdminMiddleware = async (c: AdminContext, next: () => Promise<void>) => {
    const adminUser = c.get('admin');
    if (adminUser.role !== 'SUPER_ADMIN') {
        return c.json({ error: '权限不足，需要超级管理员权限' }, 403);
    }
    await next();
};

admin.post('/auth/login', async (c) => {
    try {
        const body = await c.req.json();
        const { email, password } = loginSchema.parse(body);

        const adminUser = await prisma.admin.findUnique({ where: { email } });
        if (!adminUser) {
            return c.json({ error: '邮箱或密码错误' }, 401);
        }

        const isPasswordValid = await bcrypt.compare(password, adminUser.password);
        if (!isPasswordValid) {
            return c.json({ error: '邮箱或密码错误' }, 401);
        }

        const accessToken = await createAccessToken(adminUser.id, adminUser.email);
        const refreshToken = await createRefreshToken(adminUser.id);
        await setRefreshToken(adminUser.id, refreshToken);

        const isProduction = process.env.NODE_ENV === 'production';
        const cookies = createAdminAuthCookies(accessToken, refreshToken, isProduction);
        // 使用 append 设置多个 cookie
        cookies.forEach((cookie, index) => {
            c.header('Set-Cookie', cookie, { append: index > 0 });
        });

        return c.json({
            message: '登录成功',
            admin: {
                id: adminUser.id,
                email: adminUser.email,
                role: adminUser.role,
            },
        });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return c.json({ error: '参数错误', details: error.errors }, 400);
        }
        console.error('Admin login error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

admin.post('/auth/refresh', async (c) => {
    try {
        const cookieRefreshToken = getCookie(c, ADMIN_REFRESH_TOKEN_COOKIE_KEY);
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

        const adminUser = await prisma.admin.findUnique({
            where: { id: payload.sub },
        });

        if (!adminUser) {
            return c.json({ error: '管理员不存在' }, 401);
        }

        const storedToken = await getRefreshToken(adminUser.id);
        if (storedToken !== refreshToken) {
            return c.json({ error: '刷新令牌已被使用或失效' }, 401);
        }

        const newAccessToken = await createAccessToken(adminUser.id, adminUser.email);
        const newRefreshToken = await createRefreshToken(adminUser.id);
        await setRefreshToken(adminUser.id, newRefreshToken);

        const isProduction = process.env.NODE_ENV === 'production';
        const cookies = createAdminAuthCookies(newAccessToken, newRefreshToken, isProduction);
        // 使用 append 设置多个 cookie
        cookies.forEach((cookie, index) => {
            c.header('Set-Cookie', cookie, { append: index > 0 });
        });

        return c.json({
            admin: {
                id: adminUser.id,
                email: adminUser.email,
                role: adminUser.role,
            },
        });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return c.json({ error: '参数错误', details: error.errors }, 400);
        }
        console.error('Admin refresh error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

admin.post('/auth/logout', async (c) => {
    try {
        const cookieRefreshToken = getCookie(c, ADMIN_REFRESH_TOKEN_COOKIE_KEY);
        let refreshToken: string | undefined;

        if (cookieRefreshToken) {
            refreshToken = cookieRefreshToken;
        } else {
            try {
                const body = await c.req.json();
                refreshToken = body.refreshToken;
            } catch {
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
        const cookies = clearAdminAuthCookies(isProduction);
        cookies.forEach((cookie, index) => {
            c.header('Set-Cookie', cookie, { append: index > 0 });
        });

        return c.json({ message: '登出成功' });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return c.json({ error: '参数错误', details: error.errors }, 400);
        }
        console.error('Admin logout error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

admin.get('/auth/me', async (c) => {
    try {
        let token: string | undefined;
        const authHeader = c.req.header('Authorization');

        if (authHeader && authHeader.startsWith('Bearer ')) {
            token = authHeader.slice(7);
        } else {
            token = getCookie(c, ADMIN_ACCESS_TOKEN_COOKIE_KEY);
        }

        if (!token) {
            return c.json({ error: '未授权，请先登录' }, 401);
        }

        const payload = await verifyAccessToken(token);

        if (!payload) {
            return c.json({ error: '无效或过期的令牌' }, 401);
        }

        const adminUser = await prisma.admin.findUnique({
            where: { id: payload.sub },
            select: {
                id: true,
                email: true,
                role: true,
                createdAt: true,
            },
        });

        if (!adminUser) {
            return c.json({ error: '管理员不存在' }, 404);
        }

        return c.json({ admin: adminUser });
    } catch (error) {
        console.error('Get admin me error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

admin.get('/stats', authMiddleware, async (c) => {
    try {
        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

        const [
            totalUsers,
            newUsersThisMonth,
            pendingSubmissions,
            approvedSubmissions,
            totalSubmissions,
            recentReviews,
        ] = await Promise.all([
            prisma.user.count(),
            prisma.user.count({
                where: { createdAt: { gte: startOfMonth } },
            }),
            prisma.submission.count({
                where: { status: 'PENDING' },
            }),
            prisma.submission.count({
                where: { status: 'APPROVED' },
            }),
            prisma.submission.count(),
            prisma.submission.findMany({
                where: {
                    status: { in: ['APPROVED', 'REJECTED'] },
                },
                orderBy: { createdAt: 'desc' },
                take: 10,
                include: {
                    user: { select: { username: true } },
                },
            }),
        ]);

        const reviewLogs = recentReviews.map((s) => ({
            id: s.id,
            username: s.user.username,
            status: s.status,
            createdAt: s.createdAt,
        }));

        return c.json({
            stats: {
                totalUsers,
                newUsersThisMonth,
                pendingSubmissions,
                approvedSubmissions,
                totalSubmissions,
            },
            reviewLogs,
        });
    } catch (error) {
        console.error('Get stats error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

admin.get('/users', authMiddleware, async (c) => {
    try {
        const page = parseInt(c.req.query('page') || '1');
        const pageSize = parseInt(c.req.query('pageSize') || '20');
        const search = c.req.query('search') || '';

        const where = search
            ? {
                OR: [
                    { email: { contains: search, mode: 'insensitive' as const } },
                    { username: { contains: search, mode: 'insensitive' as const } },
                ],
            }
            : {};

        const [users, total] = await Promise.all([
            prisma.user.findMany({
                where,
                skip: (page - 1) * pageSize,
                take: pageSize,
                orderBy: { createdAt: 'desc' },
                select: {
                    id: true,
                    email: true,
                    username: true,
                    avatar: true,
                    emailVerified: true,
                    emailType: true,
                    createdAt: true,
                    apiToken: true,
                    _count: {
                        select: { submissions: true },
                    },
                },
            }),
            prisma.user.count({ where }),
        ]);

        // 脱敏处理 apiToken
        const maskedUsers = users.map(user => {
            const token = user.apiToken;
            let maskedToken: string | null = null;
            if (token && token.trim() !== '') {
                maskedToken = token.slice(0, 4) + '****';
            }
            return {
                ...user,
                apiToken: maskedToken,
            };
        });

        return c.json({
            users: maskedUsers,
            pagination: {
                page,
                pageSize,
                total,
                totalPages: Math.ceil(total / pageSize),
            },
        });
    } catch (error) {
        console.error('Get users error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

admin.patch('/users/:id/ban', authMiddleware, superAdminMiddleware, async (c) => {
    try {
        const userId = c.req.param('id');
        if (!userId) {
            return c.json({ error: '用户ID不能为空' }, 400);
        }
        const body = await c.req.json();
        const { banned, reason } = z.object({
            banned: z.boolean(),
            reason: z.string().optional(),
        }).parse(body);

        // 检查用户是否存在
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, status: true, username: true },
        });

        if (!user) {
            return c.json({ error: '用户不存在' }, 404);
        }

        // 不能封禁自己
        const currentAdmin = c.get('admin');
        if (userId === currentAdmin.id) {
            return c.json({ error: '不能封禁自己' }, 400);
        }

        // 更新用户状态（软删除/封禁）
        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: {
                status: banned ? 'BANNED' : 'ACTIVE',
                bannedAt: banned ? new Date() : null,
                bannedReason: banned ? reason : null,
            },
            select: {
                id: true,
                username: true,
                status: true,
                bannedAt: true,
                bannedReason: true,
            },
        });

        // 发送封禁/解封通知给用户
        await prisma.notification.create({
            data: {
                userId: userId,
                type: 'SYSTEM',
                title: banned ? '账号已被封禁' : '账号已解封',
                content: banned
                    ? `您的账号已被封禁${reason ? `，原因：${reason}` : ''}。如有疑问请联系客服。`
                    : '您的账号已解封，欢迎回来！',
            },
        });

        return c.json({
            message: banned ? '用户已封禁' : '用户已解封',
            user: updatedUser,
        });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return c.json({ error: '参数错误', details: error.errors }, 400);
        }
        console.error('Ban user error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

admin.get('/submissions', authMiddleware, async (c) => {
    try {
        const page = parseInt(c.req.query('page') || '1');
        const pageSize = parseInt(c.req.query('pageSize') || '20');
        const status = c.req.query('status') as string | undefined;
        const trackId = c.req.query('trackId') as string | undefined;

        const where: Prisma.SubmissionWhereInput = {};
        if (status) where.status = status as Prisma.SubmissionWhereInput['status'];
        if (trackId) where.trackId = trackId;

        const [submissions, total] = await Promise.all([
            prisma.submission.findMany({
                where,
                skip: (page - 1) * pageSize,
                take: pageSize,
                orderBy: { createdAt: 'desc' },
                include: {
                    user: { select: { id: true, username: true, email: true } },
                    track: { select: { id: true, title: true } },
                },
            }),
            prisma.submission.count({ where }),
        ]);

        return c.json({
            submissions,
            pagination: {
                page,
                pageSize,
                total,
                totalPages: Math.ceil(total / pageSize),
            },
        });
    } catch (error) {
        console.error('Get submissions error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

admin.patch('/submissions/:id/review', authMiddleware, async (c) => {
    try {
        const submissionId = c.req.param('id');
        const body = await c.req.json();
        const { status, reason } = reviewSchema.parse(body);
        const reviewingAdmin = c.get('admin');

        const submission = await prisma.submission.findUnique({
            where: { id: submissionId },
            include: { user: true },
        });

        if (!submission) {
            return c.json({ error: '作品不存在' }, 404);
        }

        if (submission.status !== 'PENDING') {
            return c.json({ error: '该作品已经审核过了' }, 400);
        }

        await prisma.submission.update({
            where: { id: submissionId },
            data: { status },
        });

        const notificationContent =
            status === 'APPROVED'
                ? `恭喜！你的作品已通过审核并发布到社区`
                : `很遗憾，你的作品未通过审核${reason ? `，原因：${reason}` : ''}`;

        await prisma.notification.create({
            data: {
                userId: submission.userId,
                type: 'SUBMISSION',
                title: status === 'APPROVED' ? '作品审核通过' : '作品审核未通过',
                content: notificationContent,
            },
        });

        return c.json({
            message: status === 'APPROVED' ? '审核通过' : '审核已拒绝',
            submission: {
                id: submission.id,
                status,
                reviewedBy: reviewingAdmin.email,
                reviewedAt: new Date(),
            },
        });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return c.json({ error: '参数错误', details: error.errors }, 400);
        }
        console.error('Review submission error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

admin.get('/contests', authMiddleware, async (c) => {
    try {
        const contests = await prisma.contest.findMany({
            orderBy: { createdAt: 'desc' },
            include: {
                tracks: true,
                _count: {
                    select: { tracks: true },
                },
            },
        });

        return c.json({ contests });
    } catch (error) {
        console.error('Get contests error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

admin.get('/admins', authMiddleware, superAdminMiddleware, async (c) => {
    try {
        const admins = await prisma.admin.findMany({
            orderBy: { createdAt: 'desc' },
            select: {
                id: true,
                email: true,
                role: true,
                createdAt: true,
            },
        });

        return c.json({ admins });
    } catch (error) {
        console.error('Get admins error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

admin.post('/admins', authMiddleware, superAdminMiddleware, async (c) => {
    try {
        const body = await c.req.json();
        const { email, password, role } = createAdminSchema.parse(body);

        const existingAdmin = await prisma.admin.findUnique({ where: { email } });
        if (existingAdmin) {
            return c.json({ error: '该邮箱已被使用' }, 400);
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const newAdmin = await prisma.admin.create({
            data: {
                email,
                password: hashedPassword,
                role: role as AdminRole,
            },
            select: {
                id: true,
                email: true,
                role: true,
                createdAt: true,
            },
        });

        return c.json({
            message: '管理员创建成功',
            admin: newAdmin,
        });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return c.json({ error: '参数错误', details: error.errors }, 400);
        }
        console.error('Create admin error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

admin.delete('/admins/:id', authMiddleware, superAdminMiddleware, async (c) => {
    try {
        const adminId = c.req.param('id');
        const currentAdmin = c.get('admin');

        if (adminId === currentAdmin.id) {
            return c.json({ error: '不能删除自己' }, 400);
        }

        await prisma.admin.delete({ where: { id: adminId } });

        return c.json({ message: '管理员已删除' });
    } catch (error) {
        console.error('Delete admin error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

admin.patch('/admins/:id/promote', authMiddleware, async (c) => {
    try {
        const adminId = c.req.param('id');

        const targetAdmin = await prisma.admin.findUnique({
            where: { id: adminId },
            select: { id: true, role: true, email: true },
        });

        if (!targetAdmin) {
            return c.json({ error: '管理员不存在' }, 404);
        }

        if (targetAdmin.role === 'SUPER_ADMIN') {
            return c.json({ error: '已是最高等级' }, 400);
        }

        const updatedAdmin = await prisma.admin.update({
            where: { id: adminId },
            data: { role: 'SUPER_ADMIN' },
            select: {
                id: true,
                email: true,
                role: true,
                createdAt: true,
            },
        });

        return c.json({
            message: '管理员已提升为超级管理员',
            admin: updatedAdmin,
        });
    } catch (error) {
        console.error('Promote admin error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

admin.patch('/admins/:id/demote', authMiddleware, async (c) => {
    try {
        const adminId = c.req.param('id');

        const targetAdmin = await prisma.admin.findUnique({
            where: { id: adminId },
            select: { id: true, role: true, email: true },
        });

        if (!targetAdmin) {
            return c.json({ error: '管理员不存在' }, 404);
        }

        if (targetAdmin.role === 'ADMIN') {
            return c.json({ error: '已是最低等级' }, 400);
        }

        const updatedAdmin = await prisma.admin.update({
            where: { id: adminId },
            data: { role: 'ADMIN' },
            select: {
                id: true,
                email: true,
                role: true,
                createdAt: true,
            },
        });

        return c.json({
            message: '管理员已降级为普通管理员',
            admin: updatedAdmin,
        });
    } catch (error) {
        console.error('Demote admin error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

admin.get('/comments', authMiddleware, async (c) => {
    try {
        const page = parseInt(c.req.query('page') || '1');
        const pageSize = parseInt(c.req.query('pageSize') || '20');
        const submissionId = c.req.query('submissionId');

        const where = submissionId ? { submissionId } : {};

        const [comments, total] = await Promise.all([
            prisma.comment.findMany({
                where,
                skip: (page - 1) * pageSize,
                take: pageSize,
                orderBy: { createdAt: 'desc' },
                include: {
                    user: { select: { id: true, username: true } },
                    submission: { select: { id: true, imageUrl: true, prompt: true } },
                },
            }),
            prisma.comment.count({ where }),
        ]);

        return c.json({
            comments,
            pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
        });
    } catch (error) {
        console.error('Get comments error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

admin.delete('/comments/:id', authMiddleware, async (c) => {
    try {
        const commentId = c.req.param('id');
        const comment = await prisma.comment.findUnique({ where: { id: commentId } });
        if (!comment) return c.json({ error: '评论不存在' }, 404);

        await prisma.comment.deleteMany({
            where: { parentId: commentId },
        });
        await prisma.comment.delete({ where: { id: commentId } });

        return c.json({ message: '评论已删除' });
    } catch (error) {
        console.error('Delete comment error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

admin.get('/community-stats', authMiddleware, async (c) => {
    try {
        const [totalComments, totalLikes, totalApprovedSubmissions] = await Promise.all([
            prisma.comment.count(),
            prisma.like.count(),
            prisma.submission.count({ where: { status: 'APPROVED' } }),
        ]);
        return c.json({ totalComments, totalLikes, totalApprovedSubmissions });
    } catch (error) {
        console.error('Get community stats error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

// 文生图数据管理
// 注意：现在一个对话对应一条记录，generations 字段存储所有提示词-图片对

admin.get('/text-to-image', authMiddleware, async (c) => {
    try {
        const page = parseInt(c.req.query('page') || '1');
        const pageSize = parseInt(c.req.query('pageSize') || '20');
        const search = c.req.query('search') || '';
        const sortBy = c.req.query('sortBy') || 'createdAt';
        const sortOrder = c.req.query('sortOrder') || 'desc';

        // 构建查询条件
        const where: Prisma.TextToImageDataWhereInput = {};

        if (search) {
            where.OR = [
                { user: { username: { contains: search, mode: 'insensitive' as const } } },
                { user: { email: { contains: search, mode: 'insensitive' as const } } },
                { conversation: { title: { contains: search, mode: 'insensitive' as const } } },
            ];
        }

        const [data, total] = await Promise.all([
            prisma.textToImageData.findMany({
                where,
                skip: (page - 1) * pageSize,
                take: pageSize,
                orderBy: { [sortBy]: sortOrder },
                include: {
                    user: {
                        select: {
                            id: true,
                            username: true,
                            email: true,
                            avatar: true,
                        },
                    },
                    conversation: {
                        select: {
                            id: true,
                            title: true,
                        },
                    },
                },
            }),
            prisma.textToImageData.count({ where }),
        ]);

        // 格式化返回数据
        const formattedData = data.map(item => ({
            id: item.id,
            userId: item.userId,
            user: item.user,
            conversationId: item.conversationId,
            conversation: item.conversation,
            generationCount: item.generationCount,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt,
        }));

        return c.json({
            data: formattedData,
            pagination: {
                page,
                pageSize,
                total,
                totalPages: Math.ceil(total / pageSize),
            },
        });
    } catch (error) {
        console.error('Get text-to-image data error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

admin.get('/text-to-image/:id', authMiddleware, async (c) => {
    try {
        const id = c.req.param('id');
        const record = await prisma.textToImageData.findUnique({
            where: { id },
            include: {
                user: {
                    select: {
                        id: true,
                        username: true,
                        email: true,
                        avatar: true,
                    },
                },
                conversation: {
                    select: {
                        id: true,
                        title: true,
                        createdAt: true,
                    },
                },
            },
        });

        if (!record) {
            return c.json({ error: '记录不存在' }, 404);
        }

        // 格式化返回数据
        const formattedData = {
            id: record.id,
            userId: record.userId,
            user: record.user,
            conversationId: record.conversationId,
            conversation: record.conversation,
            generations: record.generations as Array<{
                prompt: string;
                imageUrl: string;
                createdAt: string;
            }>,
            generationCount: record.generationCount,
            createdAt: record.createdAt,
            updatedAt: record.updatedAt,
        };

        return c.json({ data: formattedData });
    } catch (error) {
        console.error('Get text-to-image detail error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

// 批量删除文生图记录（删除整个对话的记录）
admin.post('/text-to-image/batch-delete', authMiddleware, async (c) => {
    try {
        const body = await c.req.json();
        const { ids } = z.object({
            ids: z.array(z.string()).min(1),
        }).parse(body);

        await prisma.textToImageData.deleteMany({
            where: {
                id: { in: ids },
            },
        });

        return c.json({ message: `成功删除 ${ids.length} 条记录` });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return c.json({ error: '参数错误', details: error.errors }, 400);
        }
        console.error('Batch delete text-to-image error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

// 删除整个对话的文生图记录
admin.delete('/text-to-image/:id', authMiddleware, async (c) => {
    try {
        const id = c.req.param('id');
        const existing = await prisma.textToImageData.findUnique({ where: { id } });
        if (!existing) {
            return c.json({ error: '记录不存在' }, 404);
        }

        await prisma.textToImageData.delete({ where: { id } });
        return c.json({ message: '删除成功' });
    } catch (error) {
        console.error('Delete text-to-image error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

// 删除单条 generation
admin.delete('/text-to-image/:id/generations/:index', authMiddleware, async (c) => {
    try {
        const id = c.req.param('id');
        const indexParam = c.req.param('index');
        const index = parseInt(indexParam || '0');

        if (isNaN(index) || index < 0) {
            return c.json({ error: '无效的索引' }, 400);
        }

        const existing = await prisma.textToImageData.findUnique({ where: { id } });
        if (!existing) {
            return c.json({ error: '记录不存在' }, 404);
        }

        const generations = (existing.generations as any[]) || [];

        if (index >= generations.length) {
            return c.json({ error: '索引超出范围' }, 400);
        }

        // 删除指定索引的 generation
        generations.splice(index, 1);

        if (generations.length === 0) {
            // 如果删除后没有数据了，删除整个记录
            await prisma.textToImageData.delete({ where: { id } });
            return c.json({ message: '删除成功，该对话已无文生图数据' });
        } else {
            // 更新记录
            const updated = await prisma.textToImageData.update({
                where: { id },
                data: {
                    generations,
                    generationCount: generations.length,
                },
            });
            return c.json({
                message: '删除成功',
                data: {
                    generationCount: updated.generationCount,
                },
            });
        }
    } catch (error) {
        console.error('Delete generation error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

// ==================== 赛道渠道配置管理 ====================

// 获取所有赛道列表（包含渠道配置）
admin.get('/tracks', authMiddleware, async (c) => {
    try {
        const tracks = await prisma.track.findMany({
            orderBy: { createdAt: 'desc' },
            include: {
                contest: {
                    select: {
                        id: true,
                        title: true,
                    },
                },
                _count: {
                    select: {
                        submissions: true,
                        conversations: true,
                    },
                },
            },
        });

        return c.json({
            tracks: tracks.map(track => ({
                id: track.id,
                title: track.title,
                description: track.description,
                contestId: track.contestId,
                contest: track.contest,
                difyWorkflowId: track.difyWorkflowId,
                channelKey: track.channelKey,
                baseUrl: track.baseUrl,
                model: track.model,
                apiToken: track.apiToken ? '***' : null, // 不返回真实 token，只返回是否有配置
                isActive: track.isActive,
                createdAt: track.createdAt,
                updatedAt: track.updatedAt,
                submissionCount: track._count.submissions,
                conversationCount: track._count.conversations,
            })),
        });
    } catch (error) {
        console.error('[Admin API] Get tracks error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

// 获取单个赛道详情
admin.get('/tracks/:id', authMiddleware, async (c) => {
    try {
        const trackId = c.req.param('id');

        const track = await prisma.track.findUnique({
            where: { id: trackId },
            include: {
                contest: {
                    select: {
                        id: true,
                        title: true,
                    },
                },
                _count: {
                    select: {
                        submissions: true,
                        conversations: true,
                    },
                },
            },
        });

        if (!track) {
            return c.json({ error: '赛道不存在' }, 404);
        }

        return c.json({
            track: {
                id: track.id,
                title: track.title,
                description: track.description,
                contestId: track.contestId,
                contest: track.contest,
                difyWorkflowId: track.difyWorkflowId,
                channelKey: track.channelKey,
                baseUrl: track.baseUrl,
                model: track.model,
                isActive: track.isActive,
                createdAt: track.createdAt,
                updatedAt: track.updatedAt,
                submissionCount: track._count.submissions,
                conversationCount: track._count.conversations,
            },
        });
    } catch (error) {
        console.error('[Admin API] Get track error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

// 更新赛道渠道配置
const updateTrackConfigSchema = z.object({
    channelKey: z.string().nullable().optional(),
    baseUrl: z.string().url().nullable().optional(),
    model: z.string().nullable().optional(),
    apiToken: z.string().nullable().optional(),
    isActive: z.boolean().optional(),
});

admin.patch('/tracks/:id/config', authMiddleware, async (c) => {
    try {
        const trackId = c.req.param('id');
        const body = await c.req.json();
        const { channelKey, baseUrl, model, apiToken, isActive } = updateTrackConfigSchema.parse(body);

        // 检查赛道是否存在
        const existingTrack = await prisma.track.findUnique({
            where: { id: trackId },
        });

        if (!existingTrack) {
            return c.json({ error: '赛道不存在' }, 404);
        }

        // 更新赛道配置
        const updatedTrack = await prisma.track.update({
            where: { id: trackId },
            data: {
                ...(channelKey !== undefined && { channelKey }),
                ...(baseUrl !== undefined && { baseUrl }),
                ...(model !== undefined && { model }),
                ...(apiToken !== undefined && { apiToken }),
                ...(isActive !== undefined && { isActive }),
            },
            include: {
                contest: {
                    select: {
                        id: true,
                        title: true,
                    },
                },
            },
        });

        return c.json({
            message: '赛道配置更新成功',
            track: {
                id: updatedTrack.id,
                title: updatedTrack.title,
                channelKey: updatedTrack.channelKey,
                baseUrl: updatedTrack.baseUrl,
                model: updatedTrack.model,
                apiToken: updatedTrack.apiToken ? '***' : null, // 不返回真实 token
                isActive: updatedTrack.isActive,
                updatedAt: updatedTrack.updatedAt,
            },
        });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return c.json({ error: '参数错误', details: error.errors }, 400);
        }
        console.error('[Admin API] Update track config error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

// 批量更新赛道配置
admin.post('/tracks/batch-update', authMiddleware, superAdminMiddleware, async (c) => {
    try {
        const body = await c.req.json();
        const { updates } = z.object({
            updates: z.array(z.object({
                trackId: z.string(),
                channelKey: z.string().nullable().optional(),
                baseUrl: z.string().url().nullable().optional(),
                model: z.string().nullable().optional(),
                isActive: z.boolean().optional(),
            })),
        }).parse(body);

        const results = await Promise.all(
            updates.map(async (update) => {
                const { trackId, ...config } = update;
                try {
                    const updated = await prisma.track.update({
                        where: { id: trackId },
                        data: {
                            ...(config.channelKey !== undefined && { channelKey: config.channelKey }),
                            ...(config.baseUrl !== undefined && { baseUrl: config.baseUrl }),
                            ...(config.model !== undefined && { model: config.model }),
                            ...(config.isActive !== undefined && { isActive: config.isActive }),
                        },
                    });
                    return { trackId, success: true, track: updated };
                } catch (err) {
                    return { trackId, success: false, error: (err as Error).message };
                }
            })
        );

        const successCount = results.filter(r => r.success).length;
        const failCount = results.length - successCount;

        return c.json({
            message: `批量更新完成：成功 ${successCount} 个，失败 ${failCount} 个`,
            results,
        });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return c.json({ error: '参数错误', details: error.errors }, 400);
        }
        console.error('[Admin API] Batch update tracks error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

// 测试赛道渠道配置
const testTrackConfigSchema = z.object({
    baseUrl: z.string().url().optional(),
    model: z.string().optional(),
    channelKey: z.string().optional(),
});

admin.post('/tracks/:id/test', authMiddleware, async (c) => {
    try {
        const trackId = c.req.param('id');

        const track = await prisma.track.findUnique({
            where: { id: trackId },
        });

        if (!track) {
            return c.json({ error: '赛道不存在' }, 404);
        }

        // 获取请求体中的配置（如果有）
        let body;
        try {
            body = await c.req.json();
        } catch {
            body = {};
        }

        const { baseUrl, model, channelKey } = testTrackConfigSchema.parse(body);

        // 优先使用前端传来的配置（包括空字符串），否则使用数据库中的配置
        // 注意：空字符串表示用户清除了该字段，应该使用数据库配置作为后备
        const finalBaseUrl = baseUrl !== undefined && baseUrl !== '' ? baseUrl : track.baseUrl;
        const finalModel = model !== undefined && model !== '' ? model : track.model;
        const finalChannelKey = channelKey !== undefined && channelKey !== '' ? channelKey : track.channelKey;

        // 检查配置是否完整
        if (!finalBaseUrl) {
            return c.json({
                error: '配置不完整',
                details: '缺少 API Base URL'
            }, 400);
        }

        // 尝试构建 URL（不实际调用）
        const cleanBaseUrl = finalBaseUrl.replace(/\/$/, '');
        const testUrl = finalChannelKey
            ? `${cleanBaseUrl}/v1/models?channel=${encodeURIComponent(finalChannelKey)}`
            : `${cleanBaseUrl}/v1/models`;

        return c.json({
            message: '配置检查通过',
            config: {
                trackId: track.id,
                title: track.title,
                baseUrl: finalBaseUrl,
                model: finalModel,
                channelKey: finalChannelKey,
                testUrl,
            },
            note: '这只是配置格式检查，实际调用需要用户的 API Token',
        });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return c.json({ error: '参数错误', details: error.errors }, 400);
        }
        console.error('[Admin API] Test track config error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

export default admin;

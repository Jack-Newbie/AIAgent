import { Hono, Context } from 'hono';
import { prisma } from '@repo/db';
import { authMiddleware } from '../utils/jwt';
import { encryptApiToken, decryptApiToken, maskToken } from '../utils/encryption';

// 扩展 Context 类型以包含自定义变量
type Variables = {
    userId: string;
    email: string;
};

type AppContext = Context<{ Variables: Variables }>;

const user = new Hono<{ Variables: Variables }>();

// GET /user/token - 获取脱敏令牌
user.get('/token', authMiddleware(), async (c: AppContext) => {
    const userId = c.get('userId');

    try {
        const userRecord = await prisma.user.findUnique({
            where: { id: userId },
            select: { apiToken: true, apiTokenIv: true },
        });

        // 解密获取原始token用于脱敏显示
        let originalToken: string | null = null;
        if (userRecord?.apiToken) {
            originalToken = decryptApiToken(userRecord.apiToken);
        }

        return c.json({
            token: maskToken(originalToken),
            hasToken: !!userRecord?.apiToken,
        });
    } catch (error) {
        console.error('Get token error:', error);
        return c.json({ error: 'Failed to get token' }, 500);
    }
});

// GET /user/decrypt-token - 获取解密后的原始token（供内部服务使用）
user.get('/decrypt-token', authMiddleware(), async (c: AppContext) => {
    const userId = c.get('userId');

    try {
        const userRecord = await prisma.user.findUnique({
            where: { id: userId },
            select: { apiToken: true },
        });

        if (!userRecord?.apiToken) {
            return c.json({ error: 'API Token not configured', code: 'API_TOKEN_REQUIRED' }, 403);
        }

        const decryptedToken = decryptApiToken(userRecord.apiToken);
        if (!decryptedToken) {
            console.error('[/user/decrypt-token] Failed to decrypt token for user:', userId);
            return c.json({ error: 'Failed to decrypt token', code: 'DECRYPT_ERROR' }, 500);
        }

        return c.json({ decryptedToken });
    } catch (error) {
        console.error('Get decrypted token error:', error);
        return c.json({ error: 'Failed to get decrypted token' }, 500);
    }
});

// PUT /user/token - 保存用户令牌
user.put('/token', authMiddleware(), async (c: AppContext) => {
    const userId = c.get('userId');

    try {
        const body = await c.req.json() as { apiToken?: string };
        const { apiToken } = body;

        if (apiToken === undefined) {
            return c.json({ error: 'apiToken is required' }, 400);
        }

        // 如果token为空，则清除存储
        if (!apiToken || apiToken.trim() === '') {
            await prisma.user.update({
                where: { id: userId },
                data: { apiToken: null, apiTokenIv: null },
            });

            return c.json({
                message: 'Token cleared successfully',
                token: null,
            });
        }

        // 加密存储token
        const encrypted = encryptApiToken(apiToken);

        // 更新用户令牌
        await prisma.user.update({
            where: { id: userId },
            data: {
                apiToken: encrypted.encrypted,
                apiTokenIv: encrypted.iv,
            },
        });

        return c.json({
            message: 'Token saved successfully',
            token: maskToken(apiToken),
        });
    } catch (error) {
        console.error('Save token error:', error);
        return c.json({ error: 'Failed to save token' }, 500);
    }
});

// GET /user/profile - 获取用户个人资料
user.get('/profile', authMiddleware(), async (c: AppContext) => {
    const userId = c.get('userId');

    try {
        const userRecord = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                id: true,
                email: true,
                username: true,
                avatar: true,
                emailVerified: true,
                emailType: true,
                status: true,
                createdAt: true,
                _count: {
                    select: {
                        submissions: true,
                        likes: true,
                        comments: true,
                    },
                },
            },
        });

        if (!userRecord) {
            return c.json({ error: 'User not found' }, 404);
        }

        // 检查用户状态
        if (userRecord.status === 'BANNED') {
            return c.json({ error: 'Account has been banned' }, 403);
        }

        return c.json({ user: userRecord });
    } catch (error) {
        console.error('Get profile error:', error);
        return c.json({ error: 'Failed to get profile' }, 500);
    }
});

// PATCH /user/profile - 更新用户个人资料
user.patch('/profile', authMiddleware(), async (c: AppContext) => {
    const userId = c.get('userId');

    try {
        const body = await c.req.json() as {
            username?: string;
            avatar?: string;
        };

        const updateData: { username?: string; avatar?: string | null } = {};

        // 验证用户名
        if (body.username !== undefined) {
            if (body.username.length < 3 || body.username.length > 20) {
                return c.json({ error: 'Username must be between 3 and 20 characters' }, 400);
            }
            if (!/^[a-zA-Z0-9_]+$/.test(body.username)) {
                return c.json({ error: 'Username can only contain letters, numbers, and underscores' }, 400);
            }

            // 检查用户名是否已被占用
            const existingUser = await prisma.user.findUnique({
                where: { username: body.username },
            });
            if (existingUser && existingUser.id !== userId) {
                return c.json({ error: 'Username is already taken' }, 400);
            }

            updateData.username = body.username;
        }

        // 更新头像
        if (body.avatar !== undefined) {
            updateData.avatar = body.avatar || null;
        }

        // 执行更新
        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: updateData,
            select: {
                id: true,
                email: true,
                username: true,
                avatar: true,
            },
        });

        return c.json({
            message: 'Profile updated successfully',
            user: updatedUser,
        });
    } catch (error) {
        console.error('Update profile error:', error);
        return c.json({ error: 'Failed to update profile' }, 500);
    }
});

export default user;

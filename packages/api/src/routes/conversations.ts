import { Hono, Context } from 'hono';
import { z } from 'zod';
import { prisma, Prisma } from '@repo/db';
import { authMiddleware } from '../utils/jwt';

type Variables = {
    userId: string;
    email: string;
};

type AppContext = Context<{ Variables: Variables }>;

const conversations = new Hono<{ Variables: Variables }>();

// 获取用户的所有对话列表（支持分页和搜索）
conversations.get('/', authMiddleware(), async (c: AppContext) => {
    try {
        const userId = c.get('userId');
        const cursor = c.req.query('cursor');
        const limit = Math.min(parseInt(c.req.query('limit') || '20', 10), 100);
        const search = c.req.query('search') || '';

        const whereClause: Prisma.ConversationWhereInput = {
            userId,
            isActive: true,
        };

        if (search) {
            whereClause.title = {
                contains: search,
            };
        }

        const conversationList = await prisma.conversation.findMany({
            where: whereClause,
            orderBy: { updatedAt: 'desc' },
            take: limit + 1,
            ...(cursor ? {
                skip: 1,
                cursor: { id: cursor }
            } : {}),
            select: {
                id: true,
                title: true,
                createdAt: true,
                updatedAt: true,
                _count: {
                    select: { messages: true }
                }
            }
        });

        const hasMore = conversationList.length > limit;
        const results = hasMore ? conversationList.slice(0, -1) : conversationList;
        const nextCursor = hasMore ? results[results.length - 1]?.id : null;

        return c.json({
            conversations: results.map(conv => ({
                id: conv.id,
                title: conv.title,
                messageCount: conv._count.messages,
                createdAt: conv.createdAt,
                updatedAt: conv.updatedAt,
            })),
            nextCursor,
            hasMore
        });
    } catch (error) {
        console.error('[Conversations API] Error getting conversations:', error);
        return c.json({ error: '获取对话列表失败' }, 500);
    }
});

// 创建新对话
conversations.post('/', authMiddleware(), async (c: AppContext) => {
    try {
        const userId = c.get('userId');

        const conversation = await prisma.conversation.create({
            data: {
                userId,
                title: '新对话',
            }
        });

        return c.json({
            message: '创建成功',
            conversation: {
                id: conversation.id,
                title: conversation.title,
                createdAt: conversation.createdAt,
                updatedAt: conversation.updatedAt,
            }
        }, 201);
    } catch (error) {
        console.error('[Conversations API] Error creating conversation:', error);
        return c.json({ error: '创建对话失败' }, 500);
    }
});

// 获取单个对话详情（包含消息）
conversations.get('/:id', authMiddleware(), async (c: AppContext) => {
    try {
        const userId = c.get('userId');
        const conversationId = c.req.param('id');

        const conversation = await prisma.conversation.findFirst({
            where: { id: conversationId, userId, isActive: true },
            include: {
                messages: {
                    orderBy: { createdAt: 'asc' },
                    select: {
                        id: true,
                        role: true,
                        content: true,
                        images: true,
                        duration: true,
                        createdAt: true,
                    }
                }
            }
        });

        if (!conversation) {
            return c.json({ error: '对话不存在' }, 404);
        }

        return c.json({
            conversation: {
                id: conversation.id,
                title: conversation.title,
                trackId: conversation.trackId,
                messages: conversation.messages.map(msg => ({
                    id: msg.id,
                    role: msg.role.toLowerCase(),
                    content: msg.content,
                    images: msg.images,
                    duration: msg.duration,
                    timestamp: msg.createdAt,
                })),
                createdAt: conversation.createdAt,
                updatedAt: conversation.updatedAt,
            }
        });
    } catch (error) {
        console.error('[Conversations API] Error getting conversation:', error);
        return c.json({ error: '获取对话详情失败' }, 500);
    }
});

// 更新对话标题
conversations.patch('/:id', authMiddleware(), async (c: AppContext) => {
    try {
        const userId = c.get('userId');
        const conversationId = c.req.param('id');
        const body = await c.req.json();

        const updateSchema = z.object({
            title: z.string().min(1).max(100),
        });

        const parseResult = updateSchema.safeParse(body);
        if (!parseResult.success) {
            return c.json({ error: '参数错误', details: parseResult.error.errors }, 400);
        }

        const { title } = parseResult.data;

        const conversation = await prisma.conversation.findFirst({
            where: { id: conversationId, userId }
        });

        if (!conversation) {
            return c.json({ error: '对话不存在' }, 404);
        }

        await prisma.conversation.update({
            where: { id: conversationId },
            data: { title }
        });

        return c.json({ message: '更新成功' });
    } catch (error) {
        console.error('[Conversations API] Error updating conversation:', error);
        return c.json({ error: '更新对话失败' }, 500);
    }
});

// 删除对话（软删除）
conversations.delete('/:id', authMiddleware(), async (c: AppContext) => {
    try {
        const userId = c.get('userId');
        const conversationId = c.req.param('id');

        const conversation = await prisma.conversation.findFirst({
            where: { id: conversationId, userId }
        });

        if (!conversation) {
            return c.json({ error: '对话不存在' }, 404);
        }

        await prisma.conversation.update({
            where: { id: conversationId },
            data: { isActive: false }
        });

        return c.json({ message: '删除成功' });
    } catch (error) {
        console.error('[Conversations API] Error deleting conversation:', error);
        return c.json({ error: '删除对话失败' }, 500);
    }
});

// 添加消息到对话
conversations.post('/:id/messages', authMiddleware(), async (c: AppContext) => {
    try {
        const userId = c.get('userId');
        const conversationId = c.req.param('id');
        const body = await c.req.json();

        const messageSchema = z.object({
            role: z.enum(['user', 'assistant']),
            content: z.string().min(1),
            images: z.array(z.string()).optional(),
            duration: z.string().optional(),
        });

        const parseResult = messageSchema.safeParse(body);
        if (!parseResult.success) {
            return c.json({ error: '参数错误', details: parseResult.error.errors }, 400);
        }

        const { role, content, images, duration } = parseResult.data;

        // 验证对话存在且属于当前用户
        const conversation = await prisma.conversation.findFirst({
            where: { id: conversationId, userId, isActive: true }
        });

        if (!conversation) {
            return c.json({ error: '对话不存在' }, 404);
        }

        // 创建消息
        const message = await prisma.message.create({
            data: {
                conversationId: conversationId!,
                role: role === 'user' ? 'USER' : 'ASSISTANT',
                content,
                images: images || [],
                duration,
            }
        });

        // 更新对话的 updatedAt
        await prisma.conversation.update({
            where: { id: conversationId },
            data: { updatedAt: new Date() }
        });

        return c.json({
            message: '添加成功',
            data: {
                id: message.id,
                role: role.toLowerCase(),
                content: message.content,
                images: message.images,
                duration: message.duration,
                timestamp: message.createdAt,
            }
        }, 201);
    } catch (error) {
        console.error('[Conversations API] Error adding message:', error);
        return c.json({ error: '添加消息失败' }, 500);
    }
});

export default conversations;

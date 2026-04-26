import { Hono } from 'hono';
import { z } from 'zod';
import { prisma, Prisma } from '@repo/db';
import { authMiddleware } from '../utils/jwt';

const notifications = new Hono();

// 获取用户通知列表
notifications.get('/', authMiddleware(), async (c) => {
    try {
        const userId = c.get('userId') as string;
        const page = parseInt(c.req.query('page') || '1');
        const pageSize = parseInt(c.req.query('pageSize') || '20');
        const type = c.req.query('type') as string | undefined;
        const unreadOnly = c.req.query('unreadOnly') === 'true';

        const where: Prisma.NotificationWhereInput = { userId };
        if (type) where.type = type as Prisma.NotificationWhereInput['type'];
        if (unreadOnly) where.isRead = false;

        const [notificationsList, total, unreadCount] = await Promise.all([
            prisma.notification.findMany({
                where,
                skip: (page - 1) * pageSize,
                take: pageSize,
                orderBy: { createdAt: 'desc' },
                select: {
                    id: true,
                    type: true,
                    title: true,
                    content: true,
                    isRead: true,
                    link: true,
                    createdAt: true,
                },
            }),
            prisma.notification.count({ where }),
            prisma.notification.count({
                where: { userId, isRead: false },
            }),
        ]);

        return c.json({
            notifications: notificationsList,
            unreadCount,
            pagination: {
                page,
                pageSize,
                total,
                totalPages: Math.ceil(total / pageSize),
            },
        });
    } catch (error) {
        console.error('Get notifications error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

// 获取未读通知数
notifications.get('/unread-count', authMiddleware(), async (c) => {
    try {
        const userId = c.get('userId') as string;

        const unreadCount = await prisma.notification.count({
            where: { userId, isRead: false },
        });

        return c.json({ unreadCount });
    } catch (error) {
        console.error('Get unread count error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

// 标记通知为已读
notifications.patch('/:id/read', authMiddleware(), async (c) => {
    try {
        const userId = c.get('userId') as string;
        const notificationId = c.req.param('id');

        // 检查通知是否属于当前用户
        const notification = await prisma.notification.findUnique({
            where: { id: notificationId },
            select: { userId: true },
        });

        if (!notification) {
            return c.json({ error: '通知不存在' }, 404);
        }

        if (notification.userId !== userId) {
            return c.json({ error: '无权操作此通知' }, 403);
        }

        await prisma.notification.update({
            where: { id: notificationId },
            data: { isRead: true },
        });

        return c.json({ message: '已标记为已读' });
    } catch (error) {
        console.error('Mark as read error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

// 标记所有通知为已读
notifications.patch('/read-all', authMiddleware(), async (c) => {
    try {
        const userId = c.get('userId') as string;

        await prisma.notification.updateMany({
            where: { userId, isRead: false },
            data: { isRead: true },
        });

        return c.json({ message: '所有通知已标记为已读' });
    } catch (error) {
        console.error('Mark all as read error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

// 删除通知
notifications.delete('/:id', authMiddleware(), async (c) => {
    try {
        const userId = c.get('userId') as string;
        const notificationId = c.req.param('id');

        // 检查通知是否属于当前用户
        const notification = await prisma.notification.findUnique({
            where: { id: notificationId },
            select: { userId: true },
        });

        if (!notification) {
            return c.json({ error: '通知不存在' }, 404);
        }

        if (notification.userId !== userId) {
            return c.json({ error: '无权操作此通知' }, 403);
        }

        await prisma.notification.delete({
            where: { id: notificationId },
        });

        return c.json({ message: '通知已删除' });
    } catch (error) {
        console.error('Delete notification error:', error);
        return c.json({ error: '服务器错误' }, 500);
    }
});

// 创建通知（内部使用）
export async function createNotification(data: {
    userId: string;
    type: 'SYSTEM' | 'COMMENT' | 'LIKE' | 'FOLLOW' | 'SUBMISSION';
    title: string;
    content: string;
    link?: string;
}) {
    return prisma.notification.create({
        data: {
            userId: data.userId,
            type: data.type,
            title: data.title,
            content: data.content,
            link: data.link,
        },
    });
}

export default notifications;

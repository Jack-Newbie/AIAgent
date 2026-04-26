import { Hono } from 'hono';
import { prisma } from '@repo/db';
import { authMiddleware } from '../utils/jwt';

const analytics = new Hono();

/**
 * 获取创作者数据概览
 */
analytics.get('/overview', authMiddleware(), async (c) => {
    try {
        const userId = c.get('userId') as string;

        const now = new Date();
        const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

        // 总作品数
        const totalSubmissions = await prisma.submission.count({
            where: { userId }
        });

        // 总获赞数 - 通过查询用户的所有作品ID，然后统计点赞
        const userSubmissions = await prisma.submission.findMany({
            where: { userId },
            select: { id: true },
        });
        const submissionIds = userSubmissions.map(s => s.id);

        const totalLikes = await prisma.like.count({
            where: {
                submissionId: { in: submissionIds },
            },
        });

        const totalComments = await prisma.comment.count({
            where: {
                submissionId: { in: submissionIds },
            },
        });

        // 近30天作品数
        const recentSubmissions = await prisma.submission.count({
            where: {
                userId,
                createdAt: { gte: thirtyDaysAgo },
            },
        });

        // 近30天获赞数 (Like模型没有createdAt字段，使用总点赞数)
        const recentLikes = totalLikes;

        // 近30天获评论数
        const recentComments = await prisma.comment.count({
            where: {
                submissionId: { in: submissionIds },
                createdAt: { gte: thirtyDaysAgo },
            },
        });

        // 按状态统计作品
        const pendingCount = await prisma.submission.count({
            where: { userId, status: 'PENDING' },
        });
        const approvedCount = await prisma.submission.count({
            where: { userId, status: 'APPROVED' },
        });
        const rejectedCount = await prisma.submission.count({
            where: { userId, status: 'REJECTED' },
        });

        // 获取最近7天的每日数据
        const dailyStats = [];
        for (let i = 6; i >= 0; i--) {
            const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
            const dayStart = new Date(date);
            dayStart.setHours(0, 0, 0, 0);
            const dayEnd = new Date(date);
            dayEnd.setHours(23, 59, 59, 999);

            const daySubmissions = await prisma.submission.count({
                where: {
                    userId,
                    createdAt: {
                        gte: dayStart,
                        lte: dayEnd,
                    },
                },
            });

            // Like模型没有createdAt字段，使用估算值
            const dayLikes = 0;

            const dayComments = await prisma.comment.count({
                where: {
                    submissionId: { in: submissionIds },
                    createdAt: {
                        gte: dayStart,
                        lte: dayEnd,
                    },
                },
            });

            dailyStats.push({
                date: dayStart.toISOString().split('T')[0],
                submissions: daySubmissions,
                likes: dayLikes,
                comments: dayComments,
            });
        }

        return c.json({
            overview: {
                totalSubmissions,
                totalLikes,
                totalComments,
                recentSubmissions,
                recentLikes,
                recentComments,
            },
            statusDistribution: {
                pending: pendingCount,
                approved: approvedCount,
                rejected: rejectedCount,
            },
            dailyStats,
        });
    } catch (error) {
        console.error('Get analytics overview error:', error);
        return c.json({ error: '获取数据概览失败' }, 500);
    }
});

/**
 * 获取作品表现详情
 */
analytics.get('/submissions', authMiddleware(), async (c) => {
    try {
        const userId = c.get('userId') as string;
        const page = parseInt(c.req.query('page') || '1');
        const pageSize = parseInt(c.req.query('pageSize') || '20');

        const submissions = await prisma.submission.findMany({
            where: { userId },
            include: {
                track: {
                    select: {
                        title: true,
                        contest: {
                            select: {
                                title: true,
                            },
                        },
                    },
                },
                _count: {
                    select: {
                        likes: true,
                        comments: true,
                    },
                },
            },
            orderBy: { createdAt: 'desc' },
            skip: (page - 1) * pageSize,
            take: pageSize,
        });

        const total = await prisma.submission.count({ where: { userId } });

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
        console.error('Get submissions analytics error:', error);
        return c.json({ error: '获取作品数据失败' }, 500);
    }
});

/**
 * 获取互动数据
 */
analytics.get('/engagement', authMiddleware(), async (c) => {
    try {
        const userId = c.get('userId') as string;
        const days = parseInt(c.req.query('days') || '30');

        const startDate = new Date();
        startDate.setDate(startDate.getDate() - days);

        // 获取用户的所有作品ID
        const userSubmissions = await prisma.submission.findMany({
            where: { userId },
            select: { id: true },
        });
        const submissionIds = userSubmissions.map(s => s.id);

        // 获取互动趋势
        const engagementTrend = [];
        for (let i = 0; i < days; i++) {
            const date = new Date(startDate.getTime() + i * 24 * 60 * 60 * 1000);
            const dayStart = new Date(date);
            dayStart.setHours(0, 0, 0, 0);
            const dayEnd = new Date(date);
            dayEnd.setHours(23, 59, 59, 999);

            // Like模型没有createdAt字段
            const likes = 0;

            const comments = await prisma.comment.count({
                where: {
                    submissionId: { in: submissionIds },
                    createdAt: {
                        gte: dayStart,
                        lte: dayEnd,
                    },
                },
            });

            engagementTrend.push({
                date: dayStart.toISOString().split('T')[0],
                likes,
                comments,
                total: likes + comments,
            });
        }

        // 获取互动最多的作品
        const topSubmissions = await prisma.submission.findMany({
            where: { userId },
            include: {
                _count: {
                    select: {
                        likes: true,
                        comments: true,
                    },
                },
            },
            orderBy: [
                { likes: { _count: 'desc' } },
            ],
            take: 5,
        });

        // 计算互动率
        const totalSubmissions = await prisma.submission.count({ where: { userId } });
        const totalLikes = await prisma.like.count({
            where: { submissionId: { in: submissionIds } },
        });
        const totalComments = await prisma.comment.count({
            where: { submissionId: { in: submissionIds } },
        });
        const totalEngagements = totalLikes + totalComments;

        const engagementRate = totalSubmissions > 0
            ? (totalEngagements / totalSubmissions).toFixed(2)
            : '0';

        return c.json({
            engagementTrend,
            topSubmissions,
            engagementRate: parseFloat(engagementRate),
            totalEngagements,
        });
    } catch (error) {
        console.error('Get engagement analytics error:', error);
        return c.json({ error: '获取互动数据失败' }, 500);
    }
});

/**
 * 获取排行榜数据
 */
analytics.get('/leaderboard', async (c) => {
    try {
        const period = c.req.query('period') || 'month'; // week, month, all
        const limit = Math.max(1, Math.min(50, parseInt(c.req.query('limit') || '10')));

        let startDate: Date;
        const now = new Date();

        switch (period) {
            case 'week':
                startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
                break;
            case 'all':
                startDate = new Date(0);
                break;
            case 'month':
            default:
                startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
                break;
        }

        // 使用聚合查询一次性获取所有创作者数据，避免 N+1 查询
        const creatorsWithStats = await prisma.user.findMany({
            where: {
                status: 'ACTIVE',
                submissions: {
                    some: {
                        createdAt: { gte: startDate },
                    },
                },
            },
            select: {
                id: true,
                username: true,
                avatar: true,
                submissions: {
                    where: {
                        createdAt: { gte: startDate },
                    },
                    select: {
                        id: true,
                        _count: {
                            select: { likes: true },
                        },
                    },
                },
            },
            take: 100,
        });

        // 在内存中计算总点赞数并排序
        const rankedCreators = creatorsWithStats
            .map((creator) => {
                const totalLikes = creator.submissions.reduce(
                    (sum, s) => sum + s._count.likes,
                    0
                );
                return {
                    id: creator.id,
                    username: creator.username,
                    avatar: creator.avatar,
                    submissionsCount: creator.submissions.length,
                    totalLikes,
                };
            })
            .sort((a, b) => b.totalLikes - a.totalLikes)
            .slice(0, limit)
            .map((creator, index) => ({
                rank: index + 1,
                ...creator,
            }));

        return c.json({
            period,
            creators: rankedCreators,
        });
    } catch (error) {
        console.error('Get leaderboard error:', error);
        return c.json({ error: '获取排行榜失败' }, 500);
    }
});

export default analytics;

import { Hono } from 'hono';
import { prisma } from '@repo/db';
import { authMiddleware } from '../utils/jwt';

const recommendations = new Hono();

/**
 * 计算内容热度分数
 * 基于点赞数、评论数、时间衰减
 */
function calculateHotScore(likes: number, comments: number, createdAt: Date): number {
    const now = new Date().getTime();
    const age = now - createdAt.getTime();
    const hoursAgo = age / (1000 * 60 * 60);

    // 时间衰减因子（24小时内满分，之后逐渐衰减）
    const timeDecay = Math.max(0.1, 1 - hoursAgo / 168); // 一周后降到0.1

    // 互动权重：点赞1分，评论3分
    const engagementScore = likes * 1 + comments * 3;

    return engagementScore * timeDecay;
}

/**
 * 获取热门内容
 * 优化：使用数据库排序 + 分页，避免全表加载到内存
 */
recommendations.get('/hot', async (c) => {
    try {
        const page = Math.max(1, parseInt(c.req.query('page') || '1'));
        const pageSize = Math.max(1, Math.min(100, parseInt(c.req.query('pageSize') || '20')));
        const period = c.req.query('period') || 'day'; // day, week, month, all

        // 计算时间范围
        const now = new Date();
        let startDate: Date;
        switch (period) {
            case 'week':
                startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
                break;
            case 'month':
                startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
                break;
            case 'all':
                startDate = new Date(0);
                break;
            case 'day':
            default:
                startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
                break;
        }

        // 先获取总数
        const total = await prisma.submission.count({
            where: {
                status: 'APPROVED',
                createdAt: { gte: startDate },
            },
        });

        // 使用数据库排序（按点赞数降序 + 创建时间降序）并分页
        // 这是一种近似热度排序，避免了全表加载到内存
        const submissions = await prisma.submission.findMany({
            where: {
                status: 'APPROVED',
                createdAt: { gte: startDate },
            },
            include: {
                user: {
                    select: {
                        id: true,
                        username: true,
                        avatar: true,
                    },
                },
                track: {
                    select: {
                        id: true,
                        title: true,
                        contest: {
                            select: {
                                id: true,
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
            orderBy: [
                { likes: { _count: 'desc' } },
                { createdAt: 'desc' },
            ],
            skip: (page - 1) * pageSize,
            take: pageSize,
        });

        // 计算热度分数（用于前端展示）
        const scoredSubmissions = submissions.map(s => ({
            ...s,
            hotScore: calculateHotScore(
                s._count.likes,
                s._count.comments,
                s.createdAt
            ),
        }));

        return c.json({
            submissions: scoredSubmissions,
            pagination: {
                page,
                pageSize,
                total,
                totalPages: Math.ceil(total / pageSize),
            },
        });
    } catch (error) {
        console.error('Get hot recommendations error:', error);
        return c.json({ error: '获取热门内容失败' }, 500);
    }
});

/**
 * 获取个性化推荐（基于用户行为）
 */
recommendations.get('/personalized', authMiddleware(), async (c) => {
    try {
        const userId = c.get('userId') as string;
        const page = parseInt(c.req.query('page') || '1');
        const pageSize = parseInt(c.req.query('pageSize') || '20');

        // 获取用户互动过的作品类型
        const userLikes = await prisma.like.findMany({
            where: { userId },
            select: {
                submissionId: true,
            },
            take: 100,
        });

        const userComments = await prisma.comment.findMany({
            where: { userId },
            select: {
                submissionId: true,
            },
            take: 100,
        });

        // 获取互动作品的赛道信息
        const likedSubmissionIds = userLikes.map(l => l.submissionId);
        const commentedSubmissionIds = userComments.map(c => c.submissionId);
        const allInteractedIds = [...likedSubmissionIds, ...commentedSubmissionIds];

        // 获取这些作品的赛道ID
        const interactedSubmissions = await prisma.submission.findMany({
            where: {
                id: { in: allInteractedIds },
            },
            select: {
                trackId: true,
            },
        });

        // 统计用户偏好的赛道
        const trackPreferences: Record<string, number> = {};
        interactedSubmissions.forEach(s => {
            const trackId = s.trackId;
            trackPreferences[trackId] = (trackPreferences[trackId] || 0) + 1;
        });

        // 获取用户已互动过的作品ID
        const interactedSubmissionIds = new Set(allInteractedIds);

        // 根据偏好推荐
        const preferredTrackIds = Object.entries(trackPreferences)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .map(([trackId]) => trackId);

        let recommendationResults;

        if (preferredTrackIds.length > 0) {
            // 有偏好数据，基于偏好推荐
            recommendationResults = await prisma.submission.findMany({
                where: {
                    status: 'APPROVED',
                    trackId: { in: preferredTrackIds },
                    id: { notIn: Array.from(interactedSubmissionIds) },
                    userId: { not: userId }, // 不推荐自己的作品
                },
                take: pageSize,
                skip: (page - 1) * pageSize,
                orderBy: { createdAt: 'desc' },
                include: {
                    user: {
                        select: {
                            id: true,
                            username: true,
                            avatar: true,
                        },
                    },
                    track: {
                        select: {
                            id: true,
                            title: true,
                            contest: {
                                select: {
                                    id: true,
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
            });
        } else {
            // 没有偏好数据，返回热门内容
            recommendationResults = await prisma.submission.findMany({
                where: {
                    status: 'APPROVED',
                    userId: { not: userId },
                },
                take: pageSize,
                skip: (page - 1) * pageSize,
                orderBy: { createdAt: 'desc' },
                include: {
                    user: {
                        select: {
                            id: true,
                            username: true,
                            avatar: true,
                        },
                    },
                    track: {
                        select: {
                            id: true,
                            title: true,
                            contest: {
                                select: {
                                    id: true,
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
            });
        }

        return c.json({
            submissions: recommendationResults,
            basedOn: preferredTrackIds.length > 0 ? 'preferences' : 'trending',
        });
    } catch (error) {
        console.error('Get personalized recommendations error:', error);
        return c.json({ error: '获取推荐内容失败' }, 500);
    }
});

/**
 * 获取相关推荐（基于当前作品）
 */
recommendations.get('/related/:submissionId', async (c) => {
    try {
        const submissionId = c.req.param('submissionId');
        const limit = parseInt(c.req.query('limit') || '6');

        // 获取当前作品信息
        const currentSubmission = await prisma.submission.findUnique({
            where: { id: submissionId },
            select: {
                trackId: true,
                userId: true,
                prompt: true,
            },
        });

        if (!currentSubmission) {
            return c.json({ error: '作品不存在' }, 404);
        }

        // 推荐同赛道的其他作品
        const related = await prisma.submission.findMany({
            where: {
                status: 'APPROVED',
                trackId: currentSubmission.trackId,
                id: { not: submissionId },
            },
            take: limit,
            orderBy: { createdAt: 'desc' },
            include: {
                user: {
                    select: {
                        id: true,
                        username: true,
                        avatar: true,
                    },
                },
                track: {
                    select: {
                        id: true,
                        title: true,
                    },
                },
                _count: {
                    select: {
                        likes: true,
                        comments: true,
                    },
                },
            },
        });

        return c.json({ submissions: related });
    } catch (error) {
        console.error('Get related recommendations error:', error);
        return c.json({ error: '获取相关推荐失败' }, 500);
    }
});

/**
 * 获取发现页内容（混合推荐）
 */
recommendations.get('/discover', async (c) => {
    try {
        const page = parseInt(c.req.query('page') || '1');
        const pageSize = parseInt(c.req.query('pageSize') || '20');

        // 获取最新的精选内容
        const submissions = await prisma.submission.findMany({
            where: { status: 'APPROVED' },
            take: pageSize,
            skip: (page - 1) * pageSize,
            orderBy: [
                { likes: { _count: 'desc' } },
                { createdAt: 'desc' },
            ],
            include: {
                user: {
                    select: {
                        id: true,
                        username: true,
                        avatar: true,
                    },
                },
                track: {
                    select: {
                        id: true,
                        title: true,
                        contest: {
                            select: {
                                id: true,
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
        });

        return c.json({ submissions });
    } catch (error) {
        console.error('Get discover recommendations error:', error);
        return c.json({ error: '获取发现内容失败' }, 500);
    }
});

export default recommendations;

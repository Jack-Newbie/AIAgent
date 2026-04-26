import { Hono } from 'hono';
import { z } from 'zod';
import { prisma } from '@repo/db';
import { verifyAuth } from '../utils/jwt';

const publishSchema = z.object({
    trackId: z.string(),
    prompt: z.string(),
    imageUrl: z.string().url(),
});

// 固定赛道配置（与前端保持一致）
const FIXED_TRACKS: Record<string, { id: string; title: string; description: string }> = {
    'meme': { id: 'meme', title: '表情包', description: '分享有趣的表情包作品' },
    'poster': { id: 'poster', title: '活动海报', description: '展示精美的活动海报设计' },
};

const community = new Hono();

community.get('/feed', async (c) => {
    const page = parseInt(c.req.query('page') || '1');
    const limit = parseInt(c.req.query('limit') || '20');
    const skip = (page - 1) * limit;

    const [submissions, total] = await Promise.all([
        prisma.submission.findMany({
            where: { status: 'APPROVED' },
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
            orderBy: { createdAt: 'desc' },
            skip,
            take: limit,
        }),
        prisma.submission.count({ where: { status: 'APPROVED' } }),
    ]);

    return c.json({
        submissions,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    });
});

community.get('/likes', async (c) => {
    const authResult = await verifyAuth(c);
    if (!authResult.success || !authResult.userId) {
        return c.json({ error: 'Unauthorized' }, 401);
    }

    const userId = authResult.userId;
    const likes = await prisma.like.findMany({
        where: { userId },
        select: {
            submissionId: true,
        },
    });

    return c.json({
        likedSubmissionIds: likes.map(l => l.submissionId),
    });
});

community.post('/publish', async (c) => {
    const authResult = await verifyAuth(c);
    if (!authResult.success || !authResult.userId) {
        return c.json({ error: 'Unauthorized' }, 401);
    }

    const body = await c.req.json();
    const parseResult = publishSchema.safeParse(body);

    if (!parseResult.success) {
        return c.json({ error: 'Invalid request body', details: parseResult.error.errors }, 400);
    }

    const { trackId, prompt, imageUrl } = parseResult.data;

    // 检查是否是固定赛道
    const fixedTrack = FIXED_TRACKS[trackId];
    
    // 如果不是固定赛道，再查询数据库
    if (!fixedTrack) {
        const track = await prisma.track.findUnique({
            where: { id: trackId },
            include: { contest: true },
        });

        if (!track) {
            return c.json({ error: 'Track not found' }, 404);
        }
    }

    const submission = await prisma.submission.create({
        data: {
            userId: authResult.userId,
            trackId,
            prompt,
            imageUrl,
            status: 'APPROVED',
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
        },
    });

    return c.json({
        message: 'Published to community successfully',
        submission,
    }, 201);
});

community.post('/:id/like', async (c) => {
    const authResult = await verifyAuth(c);
    if (!authResult.success || !authResult.userId) {
        return c.json({ error: 'Unauthorized' }, 401);
    }

    const submissionId = c.req.param('id');
    const userId = authResult.userId;

    const submission = await prisma.submission.findUnique({
        where: { id: submissionId },
    });

    if (!submission) {
        return c.json({ error: 'Submission not found' }, 404);
    }

    const existingLike = await prisma.like.findUnique({
        where: {
            userId_submissionId: {
                userId,
                submissionId,
            },
        },
    });

    if (existingLike) {
        await prisma.like.delete({
            where: {
                userId_submissionId: {
                    userId,
                    submissionId,
                },
            },
        });
        return c.json({ message: 'Like removed', liked: false });
    }

    await prisma.like.create({
        data: {
            userId,
            submissionId,
        },
    });

    return c.json({ message: 'Like added', liked: true });
});

community.delete('/:id/like', async (c) => {
    const authResult = await verifyAuth(c);
    if (!authResult.success || !authResult.userId) {
        return c.json({ error: 'Unauthorized' }, 401);
    }

    const submissionId = c.req.param('id');

    await prisma.like.deleteMany({
        where: {
            userId: authResult.userId,
            submissionId,
        },
    });

    return c.json({ message: 'Like removed' });
});

community.get('/:id/comments', async (c) => {
    const submissionId = c.req.param('id');
    const page = parseInt(c.req.query('page') || '1');
    const pageSize = parseInt(c.req.query('pageSize') || '20');

    // 获取顶级评论（parentId为null）
    const [comments, total] = await Promise.all([
        prisma.comment.findMany({
            where: {
                submissionId,
                parentId: null, // 只获取顶级评论
            },
            include: {
                user: {
                    select: {
                        id: true,
                        username: true,
                        avatar: true,
                    },
                },
                // 获取回复（限制数量）
                replies: {
                    take: 5,
                    include: {
                        user: {
                            select: {
                                id: true,
                                username: true,
                                avatar: true,
                            },
                        },
                    },
                    orderBy: { createdAt: 'asc' },
                },
                _count: {
                    select: {
                        replies: true,
                    },
                },
            },
            orderBy: { createdAt: 'desc' },
            skip: (page - 1) * pageSize,
            take: pageSize,
        }),
        prisma.comment.count({
            where: {
                submissionId,
                parentId: null,
            },
        }),
    ]);

    return c.json({
        comments,
        pagination: {
            page,
            pageSize,
            total,
            totalPages: Math.ceil(total / pageSize),
        },
    });
});

community.post('/:id/comments', async (c) => {
    const authResult = await verifyAuth(c);
    if (!authResult.success || !authResult.userId) {
        return c.json({ error: 'Unauthorized' }, 401);
    }

    const submissionId = c.req.param('id');
    const body = await c.req.json();
    const { content, parentId } = body;

    if (!content || typeof content !== 'string' || content.trim().length === 0) {
        return c.json({ error: 'Content is required' }, 400);
    }

    // 内容长度限制
    if (content.length > 500) {
        return c.json({ error: 'Content must be less than 500 characters' }, 400);
    }

    const submission = await prisma.submission.findUnique({
        where: { id: submissionId },
    });

    if (!submission) {
        return c.json({ error: 'Submission not found' }, 404);
    }

    // 如果指定了parentId，验证父评论是否存在
    if (parentId) {
        const parentComment = await prisma.comment.findUnique({
            where: { id: parentId },
        });
        if (!parentComment) {
            return c.json({ error: 'Parent comment not found' }, 404);
        }
        if (parentComment.submissionId !== submissionId) {
            return c.json({ error: 'Parent comment does not belong to this submission' }, 400);
        }
    }

    const comment = await prisma.comment.create({
        data: {
            userId: authResult.userId,
            submissionId,
            parentId: parentId || null,
            content: content.trim(),
        },
        include: {
            user: {
                select: {
                    id: true,
                    username: true,
                    avatar: true,
                },
            },
        },
    });

    // 发送通知给被回复的用户或作品作者
    if (parentId) {
        // 回复评论，通知父评论作者
        const parentComment = await prisma.comment.findUnique({
            where: { id: parentId },
            select: { userId: true },
        });
        if (parentComment && parentComment.userId !== authResult.userId) {
            await prisma.notification.create({
                data: {
                    userId: parentComment.userId,
                    type: 'COMMENT',
                    title: '收到新回复',
                    content: `有人回复了你的评论`,
                    link: `/community?submission=${submissionId}&comment=${comment.id}`,
                },
            });
        }
    } else {
        // 新评论，通知作品作者
        if (submission.userId !== authResult.userId) {
            await prisma.notification.create({
                data: {
                    userId: submission.userId,
                    type: 'COMMENT',
                    title: '收到新评论',
                    content: `有人评论了你的作品`,
                    link: `/community?submission=${submissionId}&comment=${comment.id}`,
                },
            });
        }
    }

    return c.json({ message: 'Comment added', comment }, 201);
});

// 获取评论的回复列表
community.get('/:id/comments/:commentId/replies', async (c) => {
    const submissionId = c.req.param('id');
    const parentId = c.req.param('commentId');
    const page = parseInt(c.req.query('page') || '1');
    const pageSize = parseInt(c.req.query('pageSize') || '20');

    const [replies, total] = await Promise.all([
        prisma.comment.findMany({
            where: {
                submissionId,
                parentId,
            },
            include: {
                user: {
                    select: {
                        id: true,
                        username: true,
                        avatar: true,
                    },
                },
            },
            orderBy: { createdAt: 'asc' },
            skip: (page - 1) * pageSize,
            take: pageSize,
        }),
        prisma.comment.count({
            where: {
                submissionId,
                parentId,
            },
        }),
    ]);

    return c.json({
        replies,
        pagination: {
            page,
            pageSize,
            total,
            totalPages: Math.ceil(total / pageSize),
        },
    });
});

export default community;
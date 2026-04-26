import { Hono } from 'hono';
import { z } from 'zod';
import { prisma } from '@repo/db';
import { authMiddleware } from '../utils/jwt';

interface SearchResults {
    submissions?: {
        data: unknown[];
        pagination: {
            page: number;
            pageSize: number;
            total: number;
            totalPages: number;
        };
    };
    users?: {
        data: unknown[];
        pagination: {
            page: number;
            pageSize: number;
            total: number;
            totalPages: number;
        };
    };
}

const search = new Hono();

// 搜索内容
search.get('/', async (c) => {
    try {
        const query = c.req.query('q') || '';
        const type = c.req.query('type') || 'all'; // all, submissions, users
        const page = Math.max(1, parseInt(c.req.query('page') || '1'));
        const pageSize = Math.max(1, Math.min(100, parseInt(c.req.query('pageSize') || '20')));

        if (!query.trim() || query.length < 2) {
            return c.json({ error: '搜索关键词至少需要2个字符' }, 400);
        }

        const searchTerm = query.trim();
        const skip = (page - 1) * pageSize;

        const results: SearchResults = {};

        // 搜索作品
        if (type === 'all' || type === 'submissions') {
            const [submissions, total] = await Promise.all([
                prisma.submission.findMany({
                    where: {
                        status: 'APPROVED',
                        OR: [
                            { prompt: { contains: searchTerm, mode: 'insensitive' } },
                            { user: { username: { contains: searchTerm, mode: 'insensitive' } } },
                        ],
                    },
                    skip,
                    take: pageSize,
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
                }),
                prisma.submission.count({
                    where: {
                        status: 'APPROVED',
                        OR: [
                            { prompt: { contains: searchTerm, mode: 'insensitive' } },
                            { user: { username: { contains: searchTerm, mode: 'insensitive' } } },
                        ],
                    },
                }),
            ]);

            results.submissions = {
                data: submissions,
                pagination: {
                    page,
                    pageSize,
                    total,
                    totalPages: Math.ceil(total / pageSize),
                },
            };
        }

        // 搜索用户
        if (type === 'all' || type === 'users') {
            const [users, total] = await Promise.all([
                prisma.user.findMany({
                    where: {
                        status: 'ACTIVE',
                        username: { contains: searchTerm, mode: 'insensitive' },
                    },
                    skip: type === 'users' ? skip : 0,
                    take: type === 'users' ? pageSize : 5, // all 类型只返回前5个用户
                    orderBy: { createdAt: 'desc' },
                    select: {
                        id: true,
                        username: true,
                        avatar: true,
                        createdAt: true,
                        _count: {
                            select: {
                                submissions: true,
                            },
                        },
                    },
                }),
                prisma.user.count({
                    where: {
                        status: 'ACTIVE',
                        username: { contains: searchTerm, mode: 'insensitive' },
                    },
                }),
            ]);

            results.users = {
                data: users,
                pagination: {
                    page: type === 'users' ? page : 1,
                    pageSize: type === 'users' ? pageSize : 5,
                    total,
                    totalPages: Math.ceil(total / (type === 'users' ? pageSize : 5)),
                },
            };
        }

        return c.json({
            query: searchTerm,
            type,
            results,
        });
    } catch (error) {
        console.error('Search error:', error);
        return c.json({ error: '搜索失败' }, 500);
    }
});

// 获取搜索建议（自动补全）
search.get('/suggestions', async (c) => {
    try {
        const query = c.req.query('q') || '';

        if (!query.trim() || query.length < 2) {
            return c.json({ suggestions: [] });
        }

        const searchTerm = query.trim();

        // 并行获取用户和作品建议
        const [userSuggestions, submissionSuggestions] = await Promise.all([
            // 用户建议
            prisma.user.findMany({
                where: {
                    status: 'ACTIVE',
                    username: { contains: searchTerm, mode: 'insensitive' },
                },
                take: 5,
                select: {
                    id: true,
                    username: true,
                    avatar: true,
                },
            }),
            // 作品提示词建议
            prisma.submission.findMany({
                where: {
                    status: 'APPROVED',
                    prompt: { contains: searchTerm, mode: 'insensitive' },
                },
                take: 5,
                select: {
                    id: true,
                    prompt: true,
                    imageUrl: true,
                },
            }),
        ]);

        const suggestions = [
            ...userSuggestions.map(u => ({
                type: 'user' as const,
                id: u.id,
                text: u.username,
                avatar: u.avatar,
            })),
            ...submissionSuggestions.map(s => ({
                type: 'submission' as const,
                id: s.id,
                text: s.prompt.slice(0, 50) + (s.prompt.length > 50 ? '...' : ''),
                imageUrl: s.imageUrl,
            })),
        ];

        return c.json({ suggestions });
    } catch (error) {
        console.error('Search suggestions error:', error);
        return c.json({ suggestions: [] });
    }
});

// 获取热门搜索词
search.get('/trending', async (c) => {
    try {
        // 这里可以从Redis或数据库获取真实的搜索趋势
        // 目前返回一些示例数据
        const trending = [
            { term: 'AI绘画', count: 1234 },
            { term: '赛博朋克', count: 987 },
            { term: '二次元', count: 856 },
            { term: '风景', count: 654 },
            { term: '头像', count: 543 },
        ];

        return c.json({ trending });
    } catch (error) {
        console.error('Trending search error:', error);
        return c.json({ trending: [] });
    }
});

export default search;

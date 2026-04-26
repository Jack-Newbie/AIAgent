import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { serve } from '@hono/node-server';
import authRoute from './routes/auth';
import submissionsRoute from './routes/submissions';
import communityRoute from './routes/community';
import adminRoute from './routes/admin';
import userRoute from './routes/user';
import textToImageRoute from './routes/text-to-image';
import notificationsRoute from './routes/notifications';
import uploadRoute from './routes/upload';
import searchRoute from './routes/search';
import recommendationsRoute from './routes/recommendations';
import analyticsRoute from './routes/analytics';
import conversationsRoute from './routes/conversations';

const app = new Hono();

app.use('*', logger());
app.use('*', cors({
    origin: ['http://localhost:3000', 'http://localhost:3001'],
    credentials: true,
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'Cookie'],
    exposeHeaders: ['Set-Cookie'],
}));

app.get('/', (c) => c.json({ message: 'Image Contest API', status: 'ok' }));

app.get('/health', (c) => c.json({ status: 'healthy' }));

app.route('/auth', authRoute);
app.route('/submissions', submissionsRoute);
app.route('/community', communityRoute);

const contests = new Hono();
contests.get('/', async (c) => {
    const { prisma } = await import('@repo/db');
    const contestList = await prisma.contest.findMany({
        where: { status: 'ACTIVE' },
        include: { tracks: true },
        orderBy: { createdAt: 'desc' },
    });
    return c.json({ contests: contestList });
});
contests.get('/:id/tracks', async (c) => {
    const { prisma } = await import('@repo/db');
    const contestId = c.req.param('id');
    const tracks = await prisma.track.findMany({
        where: { contestId },
        select: { id: true, title: true, description: true },
    });
    return c.json({ tracks });
});
contests.get('/:id', (c) => c.json({ message: 'contest detail endpoint' }));
app.route('/contests', contests);

// 公开赛道列表接口 - 获取所有启用的赛道（用于前端赛道选择）
app.get('/tracks', async (c) => {
    const { prisma } = await import('@repo/db');
    try {
        const tracks = await prisma.track.findMany({
            where: { isActive: true },
            include: {
                contest: {
                    select: {
                        id: true,
                        title: true,
                    },
                },
            },
            orderBy: { createdAt: 'desc' },
        });

        return c.json({
            tracks: tracks.map(track => ({
                id: track.id,
                title: track.title,
                description: track.description,
                contestId: track.contestId,
                contest: track.contest,
                // 包含渠道配置信息（不含敏感信息如apiToken）
                channelKey: track.channelKey,
                baseUrl: track.baseUrl,
                model: track.model,
                hasDedicatedToken: !!track.apiToken,
            })),
        });
    } catch (error) {
        console.error('[API] Get tracks error:', error);
        return c.json({ error: '获取赛道列表失败' }, 500);
    }
});

app.route('/admin', adminRoute);
app.route('/user', userRoute);
app.route('/text-to-image', textToImageRoute);
app.route('/notifications', notificationsRoute);
app.route('/upload', uploadRoute);
app.route('/search', searchRoute);
app.route('/recommendations', recommendationsRoute);
app.route('/analytics', analyticsRoute);
app.route('/conversations', conversationsRoute);

const port = 4000;
console.log(`Server is running on http://localhost:${port}`);

serve({
    fetch: app.fetch,
    port,
    hostname: '127.0.0.1',
});

export default app;
import { Hono } from 'hono';
import { z } from 'zod';
import { prisma } from '@repo/db';
import { verifyAuth } from '../utils/jwt';

const createSubmissionSchema = z.object({
    trackId: z.string(),
    prompt: z.string(),
    imageUrl: z.string().url(),
});

const submissions = new Hono();

submissions.post('/', async (c) => {
    const authResult = await verifyAuth(c);
    if (!authResult.success || !authResult.userId) {
        return c.json({ error: 'Unauthorized' }, 401);
    }

    const body = await c.req.json();
    const parseResult = createSubmissionSchema.safeParse(body);

    if (!parseResult.success) {
        return c.json({ error: 'Invalid request body', details: parseResult.error.errors }, 400);
    }

    const { trackId, prompt, imageUrl } = parseResult.data;

    const track = await prisma.track.findUnique({
        where: { id: trackId },
        include: { contest: true },
    });

    if (!track) {
        return c.json({ error: 'Track not found' }, 404);
    }

    const submission = await prisma.submission.create({
        data: {
            userId: authResult.userId,
            trackId,
            prompt,
            imageUrl,
            status: 'PENDING',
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
        message: 'Submission created successfully',
        submission,
    }, 201);
});

submissions.get('/', async (c) => {
    const trackId = c.req.query('trackId');
    const userId = c.req.query('userId');
    const status = c.req.query('status');

    const where: any = {};
    if (trackId) where.trackId = trackId;
    if (userId) where.userId = userId;
    if (status) where.status = status;

    const submissions = await prisma.submission.findMany({
        where,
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
        orderBy: { createdAt: 'desc' },
    });

    return c.json({ submissions });
});

submissions.get('/:id', async (c) => {
    const id = c.req.param('id');

    const submission = await prisma.submission.findUnique({
        where: { id },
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
            likes: true,
            comments: {
                include: {
                    user: {
                        select: {
                            id: true,
                            username: true,
                            avatar: true,
                        },
                    },
                },
                orderBy: { createdAt: 'desc' },
            },
        },
    });

    if (!submission) {
        return c.json({ error: 'Submission not found' }, 404);
    }

    return c.json({ submission });
});

export default submissions;
import { Hono, Context } from 'hono';
import { z } from 'zod';
import { prisma } from '@repo/db';
import { authMiddleware } from '../utils/jwt';

// 扩展 Context 类型以包含自定义变量
type Variables = {
    userId: string;
    email: string;
};

type AppContext = Context<{ Variables: Variables }>;

const textToImage = new Hono<{ Variables: Variables }>();

const saveSchema = z.object({
    prompt: z.string().min(1),
    imageUrl: z.string().url(),
});

// POST /text-to-image - 保存文生图数据
textToImage.post('/', authMiddleware(), async (c: AppContext) => {
    try {
        const userId = c.get('userId');

        if (!userId) {
            return c.json({ error: '请先登录', code: 'UNAUTHORIZED' }, 401);
        }

        const body = await c.req.json();

        const parseResult = saveSchema.safeParse(body);
        if (!parseResult.success) {
            return c.json({
                error: '参数错误',
                details: parseResult.error.errors
            }, 400);
        }

        const { prompt, imageUrl } = parseResult.data;

        if (!imageUrl.startsWith('http://') && !imageUrl.startsWith('https://')) {
            return c.json(
                { error: 'imageUrl must be a valid HTTP/HTTPS URL' },
                400
            );
        }

        const data = await prisma.textToImageData.create({
            data: {
                userId,
                prompt,
                imageUrl,
            },
        });

        return c.json({
            message: '保存成功',
            data,
        }, 201);
    } catch (error) {
        console.error('[TextToImage API] Error:', error);
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        return c.json(
            { error: 'Internal Server Error', details: errorMessage },
            500
        );
    }
});

export default textToImage;

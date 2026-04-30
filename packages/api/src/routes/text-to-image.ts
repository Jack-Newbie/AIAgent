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
    userImages: z.array(z.string().url()).optional().default([]),
    imageUrl: z.string().url(),
    conversationId: z.string().min(1),
});

// POST /text-to-image - 保存文生图数据
// 支持 upsert：如果 conversationId 已存在，则追加到 generations 数组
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

        const { prompt, userImages, imageUrl, conversationId } = parseResult.data;

        if (!imageUrl.startsWith('http://') && !imageUrl.startsWith('https://')) {
            return c.json(
                { error: 'imageUrl must be a valid HTTP/HTTPS URL' },
                400
            );
        }

        // 验证对话存在且属于当前用户
        const conversation = await prisma.conversation.findFirst({
            where: { id: conversationId, userId }
        });

        if (!conversation) {
            return c.json({ error: '对话不存在' }, 404);
        }

        // 查找是否已存在该对话的文生图记录
        const existingRecord = await prisma.textToImageData.findUnique({
            where: { conversationId }
        });

        let data;
        const newGeneration = {
            prompt,
            userImages: userImages || [],
            imageUrl,
            createdAt: new Date().toISOString()
        };

        if (existingRecord) {
            // 已存在，追加到 generations 数组
            const generations = (existingRecord.generations as any[]) || [];
            generations.push(newGeneration);

            data = await prisma.textToImageData.update({
                where: { conversationId },
                data: {
                    generations,
                    generationCount: generations.length
                }
            });
        } else {
            // 不存在，创建新记录
            data = await prisma.textToImageData.create({
                data: {
                    userId,
                    conversationId,
                    generations: [newGeneration],
                    generationCount: 1
                }
            });
        }

        return c.json({
            message: '保存成功',
            data: {
                id: data.id,
                conversationId: data.conversationId,
                generationCount: data.generationCount,
                createdAt: data.createdAt
            }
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

import { Hono } from 'hono';
import { prisma } from '@repo/db';
import { verifyAuth } from '../utils/jwt';

const chat = new Hono();

chat.post('/', async (c) => {
    const authResult = await verifyAuth(c);
    if (!authResult.success || !authResult.userId) {
        return c.json({ error: '请先登录', code: 'UNAUTHORIZED' }, 401);
    }

    const body = await c.req.json();
    const { message } = body;

    if (!message || typeof message !== 'string' || !message.trim()) {
        return c.json({ error: 'message is required' }, 400);
    }

    const difyBaseUrl = process.env.DIFY_BASE_URL || 'http://localhost';
    const difyApiKey = process.env.DIFY_API_KEY || '';
    const mockMode = process.env.DIFY_MOCK === 'true';

    c.header('Content-Type', 'text/event-stream');
    c.header('Cache-Control', 'no-cache');
    c.header('Connection', 'keep-alive');

    if (mockMode) {
        const mockImages = [`https://picsum.photos/seed/${Date.now()}/512/512`];
        const steps = [
            { progress: 30, message: '正在处理提示词...' },
            { progress: 60, message: '正在生成图像...' },
            { progress: 90, message: '正在优化图像...' },
        ];
        for (const step of steps) {
            await new Promise(r => setTimeout(r, 400));
            c.write(`data: ${JSON.stringify({ answer: step.message })}\n\n`);
        }
        await prisma.textToImageData.create({
            data: { userId: authResult.userId, prompt: message, imageUrl: mockImages[0] },
        }).catch(() => { });
        c.end(`data: ${JSON.stringify({ event: 'message_end', image_urls: mockImages, message_id: Date.now().toString(), conversation_id: '' })}\n\n`);
        return c.body('', 200);
    }

    try {
        const response = await fetch(`${difyBaseUrl}/v1/workflows/run`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${difyApiKey}`,
            },
            body: JSON.stringify({
                inputs: { prompt: message },
                response_mode: 'streaming',
            }),
        });

        if (!response.ok) {
            const errorText = await response.text();
            return c.json({
                error: 'Dify API request failed',
                status: response.status,
                details: errorText
            }, 500);
        }

        const reader = response.body?.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let generatedImages: string[] = [];

        if (!reader) return c.json({ error: 'No response body' }, 500);

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';
            for (const line of lines) {
                if (line.startsWith('data: ')) {
                    try {
                        const data = JSON.parse(line.slice(6));
                        if (data.event === 'workflow_finished' && data.data?.outputs) {
                            generatedImages = data.data.outputs.images || [];
                        } else if (data.event === 'message') {
                            c.write(`data: ${JSON.stringify({ answer: data.data?.message || '生成中...' })}\n\n`);
                        }
                    } catch { }
                }
            }
        }

        if (generatedImages.length > 0) {
            await prisma.textToImageData.create({

                data: { userId: authResult.userId, prompt: message, imageUrl: generatedImages[0] },
            }).catch(() => { });
        }

        c.end(`data: ${JSON.stringify({ event: 'message_end', image_urls: generatedImages, message_id: Date.now().toString(), conversation_id: '' })})\n\n`);
        return c.body('', 200);
    } catch (error) {
        return c.json({
            error: 'Failed to call Dify workflow',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, 500);
    }
});

export default chat;

import { Hono } from 'hono';
import { z } from 'zod';
import { prisma } from '@repo/db';
import { verifyAuth } from '../utils/jwt';

const MAX_PROMPT_LENGTH = 2000;

const generate = new Hono();

generate.post('/', async (c) => {
    const authResult = await verifyAuth(c);
    if (!authResult.success || !authResult.userId) {
        return c.json({ error: 'Unauthorized' }, 401);
    }

    const body = await c.req.json();
    const { trackId, prompt } = body;

    if (!trackId || !prompt) {
        return c.json({ error: 'trackId and prompt are required' }, 400);
    }

    if (typeof prompt !== 'string' || prompt.trim().length === 0) {
        return c.json({ error: 'prompt must be a non-empty string' }, 400);
    }

    if (prompt.length > MAX_PROMPT_LENGTH) {
        return c.json({ error: `prompt exceeds maximum length of ${MAX_PROMPT_LENGTH} characters` }, 400);
    }

    const track = await prisma.track.findUnique({
        where: { id: trackId },
        include: { contest: true },
    });

    if (!track) {
        return c.json({ error: 'Track not found' }, 404);
    }

    if (track.contest.status !== 'ACTIVE') {
        return c.json({ error: 'Contest is not active' }, 400);
    }

    const difyWorkflowId = track.difyWorkflowId;
    const mockMode = process.env.DIFY_MOCK === 'true';

    if (mockMode) {
        return mockGenerate(c, prompt, trackId, authResult.userId);
    }

    return callDifyWorkflow(c, prompt, difyWorkflowId, trackId, authResult.userId);
});

generate.get('/', async (c) => {
    const authHeader = c.req.header('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return c.json({ error: 'Unauthorized' }, 401);
    }

    const authResult = await verifyAuth(c);
    if (!authResult.success || !authResult.userId) {
        return c.json({ error: 'Unauthorized' }, 401);
    }

    const trackId = c.req.query('trackId');
    const prompt = c.req.query('prompt');

    if (!trackId || !prompt) {
        return c.json({ error: 'trackId and prompt are required' }, 400);
    }

    if (prompt.length > MAX_PROMPT_LENGTH) {
        return c.json({ error: `prompt exceeds maximum length of ${MAX_PROMPT_LENGTH} characters` }, 400);
    }

    const track = await prisma.track.findUnique({
        where: { id: trackId },
        include: { contest: true },
    });

    if (!track) {
        return c.json({ error: 'Track not found' }, 404);
    }

    if (track.contest.status !== 'ACTIVE') {
        return c.json({ error: 'Contest is not active' }, 400);
    }

    const mockMode = process.env.DIFY_MOCK === 'true';

    if (mockMode) {
        return mockGenerate(c, prompt, trackId, authResult.userId);
    }

    return c.json({ error: 'Dify not configured' }, 500);
});

async function mockGenerate(c: any, prompt: string, trackId: string, userId: string) {
    const mockImages = [
        `https://picsum.photos/seed/${Date.now()}/512/512`,
        `https://picsum.photos/seed/${Date.now() + 1}/512/512`,
        `https://picsum.photos/seed/${Date.now() + 2}/512/512`,
    ];

    c.header('Content-Type', 'text/event-stream');
    c.header('Cache-Control', 'no-cache');
    c.header('Connection', 'keep-alive');

    const steps = [
        { progress: 10, message: '正在初始化生成模型...' },
        { progress: 30, message: '正在处理提示词...' },
        { progress: 50, message: '正在进行图像生成...' },
        { progress: 70, message: '正在进行图像优化...' },
        { progress: 90, message: '正在保存生成的图片...' },
        { progress: 100, message: '生成完成！' },
    ];

    for (const step of steps) {
        await new Promise(resolve => setTimeout(resolve, 500));
        const sseData = `data: ${JSON.stringify(step)}\n\n`;
        c.write(sseData);
    }

    const submission = await createSubmission(userId, trackId, prompt, mockImages[0]);

    // 保存到文生图数据表
    await saveTextToImageData(userId, prompt, mockImages[0]);

    const result = {
        images: mockImages,
        prompt: prompt,
        trackId: trackId,
        submissionId: submission.id,
    };
    c.end(`data: ${JSON.stringify({ type: 'result', ...result })}\n\n`);

    return c.body('', 200);
}

interface DifyStreamResponse {
    data: string;
    event: string;
}

async function callDifyWorkflow(c: any, prompt: string, workflowId: string, trackId: string, userId: string) {
    const difyBaseUrl = process.env.DIFY_BASE_URL || 'http://localhost';
    const difyApiKey = process.env.DIFY_API_KEY || '';

    c.header('Content-Type', 'text/event-stream');
    c.header('Cache-Control', 'no-cache');
    c.header('Connection', 'keep-alive');

    try {
        const response = await fetch(`${difyBaseUrl}/v1/workflows/run`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${difyApiKey}`,
            },
            body: JSON.stringify({
                workflow_id: workflowId,
                inputs: {
                    prompt: prompt,
                },
                response_mode: 'streaming',
            }),
        });

        if (!response.ok) {
            return c.json({ error: 'Dify API request failed' }, 500);
        }

        const reader = response.body?.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let generatedImages: string[] = [];

        if (!reader) {
            return c.json({ error: 'No response body' }, 500);
        }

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
                            const progress = Math.round((data.data?.progress || 0) * 100);
                            c.write(`data: ${JSON.stringify({ progress, message: data.data?.message || '生成中...' })}\n\n`);
                        }
                    } catch (e) {
                    }
                }
            }
        }

        if (generatedImages.length > 0) {
            await createSubmission(userId, trackId, prompt, generatedImages[0]);
            // 保存到文生图数据表
            await saveTextToImageData(userId, prompt, generatedImages[0]);
        }

        c.end(`data: ${JSON.stringify({ type: 'result', images: generatedImages, prompt, trackId })}

`);
        return c.body('', 200);
    } catch (error) {
        return c.json({ error: 'Failed to call Dify workflow' }, 500);
    }
}

async function createSubmission(userId: string, trackId: string, prompt: string, imageUrl: string) {
    return await prisma.submission.create({
        data: {
            userId,
            trackId,
            prompt,
            imageUrl,
            status: 'PENDING',
        },
    });
}

async function saveTextToImageData(userId: string, prompt: string, imageUrl: string) {
    try {
        await prisma.textToImageData.create({
            data: {
                userId,
                prompt,
                imageUrl,
            },
        });
        console.log('[TextToImage] Data saved successfully for user:', userId);
    } catch (error) {
        console.error('[TextToImage] Failed to save data:', error);
        // 不影响主流程，仅记录错误
    }
}

export default generate;
import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@repo/db';
import crypto from 'crypto';

const prisma = new PrismaClient();

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:4000';
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY;

if (!ENCRYPTION_KEY) {
    throw new Error('ENCRYPTION_KEY environment variable is required');
}

async function getUserIdFromBackend(request: NextRequest): Promise<string | null> {
    try {
        const response = await fetch(`${BACKEND_URL}/auth/me`, {
            method: 'GET',
            headers: {
                'Cookie': request.headers.get('cookie') || '',
            },
            credentials: 'include',
        });

        if (response.ok) {
            const data = await response.json();
            return data.user?.id || null;
        }
        return null;
    } catch {
        return null;
    }
}

async function getDecryptedToken(request: NextRequest): Promise<{ token: string | null; error: string | null }> {
    try {
        const response = await fetch(`${BACKEND_URL}/user/decrypt-token`, {
            method: 'GET',
            headers: {
                'Cookie': request.headers.get('cookie') || '',
            },
            credentials: 'include',
        });

        if (response.ok) {
            const data = await response.json();
            return { token: data.decryptedToken, error: null };
        } else {
            const data = await response.json();
            return { token: null, error: data.error || 'Failed to decrypt token' };
        }
    } catch (error) {
        return { token: null, error: error instanceof Error ? error.message : 'Network error' };
    }
}

function decryptApiToken(encryptedData: string, encryptionKey: string): string | null {
    try {
        const parts = encryptedData.split(':');
        if (parts.length !== 3) {
            return null;
        }

        const [encrypted, iv, tag] = parts;
        const key = Buffer.from(encryptionKey, 'hex');
        const ivBuffer = Buffer.from(iv, 'hex');
        const tagBuffer = Buffer.from(tag, 'hex');

        const decipher = crypto.createDecipheriv('aes-256-gcm', key, ivBuffer);
        decipher.setAuthTag(tagBuffer);

        let decrypted = decipher.update(encrypted, 'hex', 'utf8');
        decrypted += decipher.final('utf8');

        return decrypted;
    } catch {
        return null;
    }
}

interface GeminiMessage {
    role: 'user' | 'assistant';
    content: string;
    images?: string[];
}

interface GeminiRequestBody {
    conversation_id?: string | null;
    track_id?: string | null;
    messages?: GeminiMessage[];
    prompt: string;
}

export async function POST(request: NextRequest) {
    try {
        const userIdResult = await getUserIdFromBackend(request);

        if (!userIdResult) {
            return NextResponse.json(
                { error: '请先登录', code: 'UNAUTHORIZED' },
                { status: 401 }
            );
        }

        const userId = userIdResult;

        const tokenResult = await getDecryptedToken(request);
        if (!tokenResult.token) {
            if (tokenResult.error?.includes('not configured') || tokenResult.error?.includes('API Token')) {
                return NextResponse.json(
                    {
                        error: '请先配置 API Token',
                        code: 'API_TOKEN_REQUIRED',
                        message: '您需要先在设置中配置中转站 API Token 才能使用 AI 功能'
                    },
                    { status: 403 }
                );
            }
            return NextResponse.json(
                { error: tokenResult.error || '获取 Token 失败', code: 'TOKEN_ERROR' },
                { status: 500 }
            );
        }

        const body: GeminiRequestBody = await request.json();
        const { conversation_id, track_id, messages, prompt } = body;
        console.log('[Gemini Route] track_id:', track_id, 'prompt:', prompt?.slice(0, 20));

        // 查询赛道配置
        let relayToken = tokenResult.token;
        let newApiBaseUrl = process.env.NEWAPI_BASE_URL || 'http://42.193.99.50:3000';
        let model = process.env.NEWAPI_MODEL || 'gemini-2.5-flash-image';

        if (track_id) {
            const track = await prisma.track.findUnique({
                where: { id: track_id },
                select: { baseUrl: true, model: true, apiToken: true, isActive: true },
            });
            if (track?.isActive) {
                if (track.apiToken) relayToken = track.apiToken;
                if (track.baseUrl) newApiBaseUrl = track.baseUrl;
                if (track.model) model = track.model;
            }
        }

        if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
            return NextResponse.json(
                { error: 'prompt is required and must be a non-empty string' },
                { status: 400 }
            );
        }

        let conversation = conversation_id
            ? await prisma.conversation.findFirst({
                where: { id: conversation_id, userId },
            })
            : null;

        if (!conversation) {
            const title = prompt.slice(0, 50) + (prompt.length > 50 ? '...' : '');
            conversation = await prisma.conversation.create({
                data: {
                    userId,
                    title,
                },
            });
        }

        const conversationIdForClosure = conversation.id;

        // 获取当前用户消息的图片（从最后一个消息）
        const lastMessage = messages?.[messages.length - 1];
        const currentImages = (lastMessage?.role === 'user' && lastMessage?.images) ? lastMessage.images : [];

        await prisma.message.create({
            data: {
                conversationId: conversation.id,
                userId,
                role: 'USER',
                content: prompt,
                images: currentImages,
            },
        });

        const contents: { parts: ({ text: string } | { inlineData: { mimeType: string; data: string } })[] }[] = [];

        if (messages && messages.length > 0) {
            for (const msg of messages) {
                const parts: ({ text: string } | { inlineData: { mimeType: string; data: string } })[] = [];

                if (msg.content) {
                    parts.push({ text: msg.content });
                }

                if (msg.images && msg.images.length > 0) {
                    for (const base64Image of msg.images) {
                        const base64Data = base64Image.includes(',')
                            ? base64Image.split(',')[1]
                            : base64Image;
                        parts.push({
                            inlineData: {
                                mimeType: 'image/png',
                                data: base64Data,
                            },
                        });
                    }
                }

                if (parts.length > 0) {
                    contents.push({ parts });
                }
            }
        }

        // 添加当前用户消息（包含图片）
        const currentParts: ({ text: string } | { inlineData: { mimeType: string; data: string } })[] = [];
        
        // 使用之前获取的 currentImages（从最后一个历史消息提取的图片）
        if (currentImages.length > 0) {
            for (const base64Image of currentImages) {
                const base64Data = base64Image.includes(',')
                    ? base64Image.split(',')[1]
                    : base64Image;
                currentParts.push({
                    inlineData: {
                        mimeType: 'image/png',
                        data: base64Data,
                    },
                });
            }
        }
        
        currentParts.push({ text: prompt });
        contents.push({ parts: currentParts });

        const response = await fetch(
            `${newApiBaseUrl.replace(/\/$/, '')}/v1beta/models/${model}:generateContent`,
            {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${relayToken}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    contents,
                    generationConfig: {
                        responseModalities: ['TEXT', 'IMAGE'],
                    },
                }),
            }
        );

        if (!response.ok) {
            const errorText = await response.text();
            console.error('[Gemini API Error]', {
                status: response.status,
                statusText: response.statusText,
                url: `${newApiBaseUrl.replace(/\/$/, '')}/v1beta/models/${model}:generateContent`,
                errorText: errorText.slice(0, 500),
            });
            return NextResponse.json(
                { error: 'Gemini API 请求失败', details: errorText },
                { status: response.status }
            );
        }

        const fullData = await response.json();

        console.log('[Gemini API Response]', JSON.stringify(fullData, null, 2).slice(0, 2000));

        let assistantContent = '';
        let generatedImages: string[] = [];

        if (fullData.candidates && fullData.candidates.length > 0) {
            const candidate = fullData.candidates[0];
            console.log('[Gemini Candidate]', JSON.stringify(candidate, null, 2).slice(0, 1000));
            if (candidate.content && candidate.content.parts) {
                for (const part of candidate.content.parts) {
                    console.log('[Gemini Part]', part);
                    if (part.text) {
                        assistantContent += part.text;
                    }
                    if (part.inlineData) {
                        console.log('[Gemini Image]', part.inlineData.mimeType, 'data length:', part.inlineData.data?.length);
                        generatedImages.push(`data:${part.inlineData.mimeType};base64,${part.inlineData.data}`);
                    }
                }
            }
        }

        console.log('[Gemini Result]', { assistantContent: assistantContent.slice(0, 100), generatedImagesCount: generatedImages.length });

        const messageId = `gemini_${Date.now()}`;

        if (assistantContent || generatedImages.length > 0) {
            await prisma.message.create({
                data: {
                    conversationId: conversationIdForClosure,
                    userId,
                    role: 'ASSISTANT',
                    content: assistantContent,
                    images: generatedImages,
                },
            });
        }

        // 保存文生图数据（如果生成了图片）
        if (generatedImages.length > 0) {
            // 查找是否已存在该对话的文生图记录
            const existingRecord = await prisma.textToImageData.findUnique({
                where: { conversationId: conversationIdForClosure }
            });

            // 获取当前用户消息的图片作为 userImages
            const userImages = currentImages || [];

            const newGeneration = {
                prompt,
                userImages,
                imageUrl: generatedImages[0],
                createdAt: new Date().toISOString()
            };

            if (existingRecord) {
                // 已存在，追加到 generations 数组
                const generations = (existingRecord.generations as any[]) || [];
                generations.push(newGeneration);

                await prisma.textToImageData.update({
                    where: { conversationId: conversationIdForClosure },
                    data: {
                        generations,
                        generationCount: generations.length
                    }
                });
            } else {
                // 不存在，创建新记录
                await prisma.textToImageData.create({
                    data: {
                        userId,
                        conversationId: conversationIdForClosure,
                        generations: [newGeneration],
                        generationCount: 1
                    }
                });
            }
        }

        return NextResponse.json({
            event: 'message_end',
            content: assistantContent,
            images: generatedImages,
            conversation_id: conversationIdForClosure,
            message_id: messageId,
        });

    } catch (error) {
        console.error('Gemini Chat API Error:', error);
        return NextResponse.json(
            { error: 'Internal Server Error', details: error instanceof Error ? error.message : 'Unknown error' },
            { status: 500 }
        );
    }
}
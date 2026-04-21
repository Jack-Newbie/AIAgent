import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@repo/db';
import crypto from 'crypto';

const prisma = new PrismaClient();

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:4000';
const DIFY_API_KEY = process.env.DIFY_API_KEY;
const DIFY_BASE_URL = process.env.DIFY_BASE_URL || 'https://api.dify.ai/v1';
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY;

if (!DIFY_API_KEY) {
    throw new Error('DIFY_API_KEY environment variable is required');
}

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

// 解密 API Token (本地备用解密函数，与后端保持一致)
function decryptApiToken(encryptedData: string, encryptionKey: string): string | null {
    try {
        const parts = encryptedData.split(':');
        if (parts.length !== 3) {
            console.log('[Decrypt] Invalid format, expected 3 parts, got:', parts.length);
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
    } catch (error) {
        console.error('[Decrypt] Decryption failed:', error);
        return null;
    }
}

export async function POST(request: NextRequest) {
    try {
        const userId = await getUserIdFromBackend(request);

        if (!userId) {
            return NextResponse.json(
                { error: '请先登录', code: 'UNAUTHORIZED' },
                { status: 401 }
            );
        }

        // 通过后端API获取解密后的token
        const tokenResult = await getDecryptedToken(request);
        if (!tokenResult.token) {
            if (tokenResult.error?.includes('not configured')) {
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

        const decryptedToken = tokenResult.token;
        console.log('[Chat Route] Token decrypted successfully');

        const body = await request.json();
        const { message, conversation_id, inputs = {} } = body;

        let conversation = await prisma.conversation.findFirst({
            where: conversation_id ? { id: conversation_id, userId } : undefined,
        });

        if (!conversation) {
            const title = message.slice(0, 50) + (message.length > 50 ? '...' : '');
            conversation = await prisma.conversation.create({
                data: {
                    userId,
                    title,
                },
            });
            console.log('[Chat] Created new conversation:', conversation.id);
        }

        const conversationIdForClosure = conversation.id;

        await prisma.message.create({
            data: {
                conversationId: conversation.id,
                role: 'USER',
                content: message,
                images: [],
            },
        });
        console.log('[Chat] Saved user message to conversation:', conversation.id);

        const difyInputs = {
            ...inputs,
            relay_token: decryptedToken,
        };

        console.log('[Chat Route] Dify inputs:', { ...difyInputs, relay_token: '***' });

        const response = await fetch(`${DIFY_BASE_URL}/chat-messages`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${DIFY_API_KEY}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                inputs: difyInputs,
                query: message,
                user: userId,
                response_mode: 'streaming',
                conversation_id: conversation_id || undefined,
            }),
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            return NextResponse.json(
                { error: errorData.message || 'Dify API Error' },
                { status: response.status }
            );
        }

        // 解析流，提取图片并保存，同时转发给前端
        const { readable, writable } = new TransformStream();
        const writer = writable.getWriter();
        const encoder = new TextEncoder();
        const decoder = new TextDecoder();

        (async () => {
            const reader = response.body!.getReader();
            let buffer = '';
            let imageUrls: string[] = [];
            let assistantContent = '';
            let messageSaved = false; // 标记消息是否已保存
            let textToImageSaved = false; // 标记是否已调用 text-to-image API

            try {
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
                                console.log('[Chat] SSE event:', data.event, JSON.stringify(data).slice(0, 200));

                                // 捕获助手的回复内容
                                if (data.answer) {
                                    assistantContent += data.answer;
                                }

                                // 处理 workflow_finished 事件（Dify 工作流完成）
                                if (data.event === 'workflow_finished') {
                                    console.log('[Chat] workflow_finished full:', JSON.stringify(data));
                                    const outputs = data.data?.outputs || {};
                                    // 从 outputs 中提取图片 URL（去重），只在还没有图片时提取
                                    if (imageUrls.length === 0) {
                                        const foundSet = new Set<string>();
                                        for (const key in outputs) {
                                            const value = outputs[key];
                                            if (typeof value === 'string' && (value.startsWith('http://') || value.startsWith('https://'))) {
                                                foundSet.add(value);
                                            } else if (Array.isArray(value)) {
                                                value.forEach((item: any) => {
                                                    if (typeof item === 'string' && (item.startsWith('http://') || item.startsWith('https://'))) {
                                                        foundSet.add(item);
                                                    } else if (item?.url) {
                                                        foundSet.add(item.url);
                                                    }
                                                });
                                            }
                                        }
                                        if (foundSet.size > 0) imageUrls = Array.from(foundSet);
                                    }

                                    const enriched = { ...data, image_urls: imageUrls, conversation_id: conversationIdForClosure };
                                    await writer.write(encoder.encode(`data: ${JSON.stringify(enriched)}\n\n`));

                                    // 调用后端 API 保存图片（只在未保存时保存）
                                    if (imageUrls.length > 0 && !textToImageSaved) {
                                        textToImageSaved = true;
                                        const backendUrl = process.env.BACKEND_URL || 'http://localhost:4000';
                                        fetch(`${backendUrl}/text-to-image`, {
                                            method: 'POST',
                                            headers: {
                                                'Content-Type': 'application/json',
                                                'cookie': request.headers.get('cookie') || '',
                                            },
                                            body: JSON.stringify({ prompt: message, imageUrl: imageUrls[0] }),
                                        }).catch((e) => console.error('[Chat] Save error:', e));
                                    }

                                    // 立即保存助手消息，不等待流结束（只在尚未保存时）
                                    if (!messageSaved && (assistantContent || imageUrls.length > 0)) {
                                        messageSaved = true;
                                        try {
                                            await prisma.message.create({
                                                data: {
                                                    conversationId: conversationIdForClosure,
                                                    role: 'ASSISTANT',
                                                    content: assistantContent || '',
                                                    images: imageUrls,
                                                },
                                            });
                                            console.log('[Chat] Saved assistant message on workflow_finished:', conversationIdForClosure);
                                        } catch (dbError) {
                                            console.error('[Chat] Failed to save assistant message on workflow_finished:', dbError);
                                        }
                                    }
                                    continue;
                                }

                                // 处理 message_end 事件（兼容旧版 Dify）
                                if (data.event === 'message_end') {
                                    console.log('[Chat] message_end full:', JSON.stringify(data));
                                    const files = data.files || data.message_files || [];
                                    const foundSet = new Set<string>();
                                    files
                                        .filter((f: any) => f.type === 'image')
                                        .forEach((f: any) => {
                                            const url = f.url || f.remote_url;
                                            if (url) foundSet.add(url);
                                        });
                                    if (foundSet.size > 0) imageUrls = Array.from(foundSet);
                                    const enriched = { ...data, image_urls: imageUrls, conversation_id: conversationIdForClosure };
                                    await writer.write(encoder.encode(`data: ${JSON.stringify(enriched)}\n\n`));

                                    // 调用后端 API 保存图片（只在未保存时保存）
                                    if (imageUrls.length > 0 && !textToImageSaved) {
                                        textToImageSaved = true;
                                        const backendUrl = process.env.BACKEND_URL || 'http://localhost:4000';
                                        fetch(`${backendUrl}/text-to-image`, {
                                            method: 'POST',
                                            headers: {
                                                'Content-Type': 'application/json',
                                                'cookie': request.headers.get('cookie') || '',
                                            },
                                            body: JSON.stringify({ prompt: message, imageUrl: imageUrls[0] }),
                                        }).catch((e) => console.error('[Chat] Save error:', e));
                                    }

                                    // 立即保存助手消息，不等待流结束
                                    if (!messageSaved && (assistantContent || imageUrls.length > 0)) {
                                        messageSaved = true;
                                        try {
                                            await prisma.message.create({
                                                data: {
                                                    conversationId: conversationIdForClosure,
                                                    role: 'ASSISTANT',
                                                    content: assistantContent || '',
                                                    images: imageUrls,
                                                },
                                            });
                                            console.log('[Chat] Saved assistant message on message_end:', conversationIdForClosure);
                                        } catch (dbError) {
                                            console.error('[Chat] Failed to save assistant message on message_end:', dbError);
                                        }
                                    }
                                    continue;
                                }
                            } catch { }
                        }
                        await writer.write(encoder.encode(line + '\n'));
                    }
                }
                // 流结束后保存 AI 助手消息（兜底，防止 message_end 未触发）
                console.log('[Chat] Stream ended, imageUrls:', imageUrls, 'messageSaved:', messageSaved);
                if (!messageSaved) {
                    messageSaved = true;
                    try {
                        await prisma.message.create({
                            data: {
                                conversationId: conversationIdForClosure,
                                role: 'ASSISTANT',
                                content: assistantContent,
                                images: imageUrls,
                            },
                        });
                        console.log('[Chat] Saved assistant message to conversation:', conversationIdForClosure);
                    } catch (dbError) {
                        console.error('[Chat] Failed to save assistant message:', dbError);
                    }
                }
            } finally {
                writer.close();
            }
        })();

        return new NextResponse(readable, {
            status: 200,
            headers: {
                'Content-Type': 'text/event-stream',
                'Cache-Control': 'no-cache',
                'Connection': 'keep-alive',
            },
        });
    } catch (error) {
        console.error('Chat API Error:', error);
        return NextResponse.json(
            { error: 'Internal Server Error' },
            { status: 500 }
        );
    }
}

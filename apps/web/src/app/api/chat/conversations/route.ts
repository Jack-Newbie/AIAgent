import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:4000';
const DIFY_API_KEY = process.env.DIFY_API_KEY || 'app-7RRITwsCJsx8c6cD0RfO0Enf';
const DIFY_BASE_URL = process.env.DIFY_BASE_URL || 'https://api.dify.ai/v1';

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

// 获取对话列表
export async function GET(request: NextRequest) {
    try {
        const userId = await getUserIdFromBackend(request);
        if (!userId) {
            return NextResponse.json(
                { error: '请先登录', code: 'UNAUTHORIZED' },
                { status: 401 }
            );
        }

        const { searchParams } = new URL(request.url);
        const last_id = searchParams.get('last_id') || '';
        const limit = searchParams.get('limit') || '20';

        const url = new URL(`${DIFY_BASE_URL}/conversations`);
        url.searchParams.set('user', userId);
        url.searchParams.set('limit', limit);
        if (last_id) {
            url.searchParams.set('last_id', last_id);
        }

        const response = await fetch(url.toString(), {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${DIFY_API_KEY}`,
            },
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            return NextResponse.json(
                { error: errorData.message || 'Dify API Error' },
                { status: response.status }
            );
        }

        const data = await response.json();
        return NextResponse.json(data);
    } catch (error) {
        console.error('Get Conversations Error:', error);
        return NextResponse.json(
            { error: 'Internal Server Error' },
            { status: 500 }
        );
    }
}

// 删除对话
export async function DELETE(request: NextRequest) {
    try {
        const userId = await getUserIdFromBackend(request);
        if (!userId) {
            return NextResponse.json(
                { error: '请先登录', code: 'UNAUTHORIZED' },
                { status: 401 }
            );
        }

        const body = await request.json();
        const { conversation_id } = body;

        if (!conversation_id) {
            return NextResponse.json(
                { error: 'conversation_id is required' },
                { status: 400 }
            );
        }

        const response = await fetch(`${DIFY_BASE_URL}/conversations/${conversation_id}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${DIFY_API_KEY}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                user: userId,
            }),
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            return NextResponse.json(
                { error: errorData.message || 'Dify API Error' },
                { status: response.status }
            );
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Delete Conversation Error:', error);
        return NextResponse.json(
            { error: 'Internal Server Error' },
            { status: 500 }
        );
    }
}

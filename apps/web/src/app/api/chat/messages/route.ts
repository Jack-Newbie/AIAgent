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

// 获取对话消息历史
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
        const conversation_id = searchParams.get('conversation_id');
        const first_id = searchParams.get('first_id') || '';
        const limit = searchParams.get('limit') || '20';

        if (!conversation_id) {
            return NextResponse.json(
                { error: 'conversation_id is required' },
                { status: 400 }
            );
        }

        const url = new URL(`${DIFY_BASE_URL}/messages`);
        url.searchParams.set('user', userId);
        url.searchParams.set('conversation_id', conversation_id);
        url.searchParams.set('limit', limit);
        if (first_id) {
            url.searchParams.set('first_id', first_id);
        }

        const response = await fetch(url.toString(), {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${DIFY_API_KEY}`,
            },
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error('Dify API Error:', errorText);
            return NextResponse.json(
                { error: 'Dify API Error', details: errorText },
                { status: response.status }
            );
        }

        const data = await response.json();
        return NextResponse.json(data);
    } catch (error) {
        console.error('Get Messages Error:', error);
        return NextResponse.json(
            { error: 'Internal Server Error' },
            { status: 500 }
        );
    }
}

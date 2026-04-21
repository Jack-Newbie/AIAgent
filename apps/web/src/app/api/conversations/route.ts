import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:4000';

// 获取用户的所有对话列表
export async function GET(request: NextRequest) {
    try {
        const response = await fetch(`${BACKEND_URL}/conversations`, {
            method: 'GET',
            headers: {
                'Cookie': request.headers.get('cookie') || '',
            },
            credentials: 'include',
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            console.error('[Conversations API] Error:', errorData);
            return NextResponse.json(
                { error: errorData.error || '获取对话列表失败' },
                { status: response.status }
            );
        }

        const data = await response.json();
        return NextResponse.json(data);
    } catch (error) {
        console.error('[Conversations API] Exception:', error);
        return NextResponse.json(
            { error: 'Internal Server Error' },
            { status: 500 }
        );
    }
}

// 创建新对话
export async function POST(request: NextRequest) {
    try {
        const response = await fetch(`${BACKEND_URL}/conversations`, {
            method: 'POST',
            headers: {
                'Cookie': request.headers.get('cookie') || '',
            },
            credentials: 'include',
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            console.error('[Conversations API] Error creating:', errorData);
            return NextResponse.json(
                { error: errorData.error || '创建对话失败' },
                { status: response.status }
            );
        }

        const data = await response.json();
        return NextResponse.json(data, { status: 201 });
    } catch (error) {
        console.error('[Conversations API] Exception:', error);
        return NextResponse.json(
            { error: 'Internal Server Error' },
            { status: 500 }
        );
    }
}

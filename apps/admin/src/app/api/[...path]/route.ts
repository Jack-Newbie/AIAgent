import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:4000';

async function proxy(request: NextRequest) {
    const path = request.nextUrl.pathname.replace('/api', '');
    const url = `${BACKEND_URL}${path}${request.nextUrl.search}`;

    const headers = new Headers(request.headers);
    headers.delete('host');

    const cookie = request.headers.get('cookie');
    if (cookie) {
        headers.set('cookie', cookie);
    }

    let body: string | undefined;
    if (!['GET', 'HEAD'].includes(request.method)) {
        body = await request.text();
    }

    const response = await fetch(url, {
        method: request.method,
        headers,
        body,
        credentials: 'include',
    });

    const nextResponse = new NextResponse(response.body, {
        status: response.status,
        statusText: response.statusText,
    });

    response.headers.forEach((value, key) => {
        if (key.toLowerCase() === 'set-cookie') {
            nextResponse.headers.append(key, value);
        } else {
            nextResponse.headers.set(key, value);
        }
    });

    return nextResponse;
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const DELETE = proxy;
export const PATCH = proxy;

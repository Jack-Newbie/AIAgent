import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const publicPaths = ['/login', '/register', '/', '/community'];
const protectedPaths = ['/contest', '/profile'];

export function middleware(request: NextRequest) {
    const { pathname } = request.nextUrl;
    const token = request.cookies.get('access_token')?.value;

    let response: NextResponse;

    if (pathname === '/login' || pathname === '/register') {
        if (token) {
            response = NextResponse.redirect(new URL('/contest', request.url));
        } else {
            response = NextResponse.next();
        }
    } else {
        const isProtectedPath = protectedPaths.some(path => pathname.startsWith(path));
        if (isProtectedPath && !token) {
            const loginUrl = new URL('/login', request.url);
            loginUrl.searchParams.set('redirect', pathname);
            response = NextResponse.redirect(loginUrl);
        } else {
            response = NextResponse.next();
        }
    }

    // 添加缓存控制头，防止浏览器缓存旧版本
    response.headers.set('Cache-Control', 'no-store, max-age=0');
    response.headers.set('Pragma', 'no-cache');
    response.headers.set('Expires', '0');

    return response;
}

export const config = {
    matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
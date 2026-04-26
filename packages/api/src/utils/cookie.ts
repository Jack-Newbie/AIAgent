import { Context } from 'hono';

interface CookieOptions {
    httpOnly?: boolean;
    secure?: boolean;
    sameSite?: 'Strict' | 'Lax' | 'None';
    path?: string;
    maxAge?: number;
}

function buildCookieString(
    name: string,
    value: string,
    options: CookieOptions = {}
): string {
    const {
        httpOnly = true,
        secure = false,
        sameSite = 'Lax',
        path = '/',
        maxAge,
    } = options;

    let cookie = `${name}=${value}`;
    if (httpOnly) cookie += '; HttpOnly';
    cookie += `; SameSite=${sameSite}`;
    cookie += `; Path=${path}`;
    if (maxAge !== undefined) cookie += `; Max-Age=${maxAge}`;
    if (secure) cookie += '; Secure';

    return cookie;
}

export function setCookie(
    c: Context,
    name: string,
    value: string,
    options?: CookieOptions
): void {
    const cookieString = buildCookieString(name, value, options);
    c.header('Set-Cookie', cookieString);
}

export function appendCookie(
    c: Context,
    name: string,
    value: string,
    options?: CookieOptions
): void {
    const cookieString = buildCookieString(name, value, options);
    c.header('Set-Cookie', cookieString, { append: true });
}

export function clearCookie(
    c: Context,
    name: string,
    options?: Pick<CookieOptions, 'secure' | 'sameSite' | 'path'>
): void {
    const cookieString = buildCookieString(name, '', {
        ...options,
        maxAge: 0,
    });
    c.header('Set-Cookie', cookieString, { append: true });
}

// 认证相关的 Cookie 配置
export const AUTH_COOKIE_KEYS = {
    accessToken: 'access_token',
    refreshToken: 'refresh_token',
    adminAccessToken: 'admin_access_token',
    adminRefreshToken: 'admin_refresh_token',
} as const;

export function setAuthCookies(
    c: Context,
    accessToken: string,
    refreshToken: string,
    isProduction: boolean
): void {
    const commonOptions: CookieOptions = {
        httpOnly: true,
        secure: isProduction,
        sameSite: 'Lax',
        path: '/',
    };

    setCookie(c, AUTH_COOKIE_KEYS.accessToken, accessToken, {
        ...commonOptions,
        maxAge: 15 * 60, // 15分钟
    });

    appendCookie(c, AUTH_COOKIE_KEYS.refreshToken, refreshToken, {
        ...commonOptions,
        maxAge: 7 * 24 * 60 * 60, // 7天
    });
}

export function clearAuthCookies(c: Context, isProduction: boolean): void {
    const commonOptions: CookieOptions = {
        httpOnly: true,
        secure: isProduction,
        sameSite: 'Lax',
        path: '/',
    };

    setCookie(c, AUTH_COOKIE_KEYS.accessToken, '', {
        ...commonOptions,
        maxAge: 0,
    });

    appendCookie(c, AUTH_COOKIE_KEYS.refreshToken, '', {
        ...commonOptions,
        maxAge: 0,
    });
}

export function setAdminAuthCookies(
    c: Context,
    accessToken: string,
    refreshToken: string,
    isProduction: boolean
): void {
    const commonOptions: CookieOptions = {
        httpOnly: true,
        secure: isProduction,
        sameSite: 'Lax',
        path: '/',
    };

    setCookie(c, AUTH_COOKIE_KEYS.adminAccessToken, accessToken, {
        ...commonOptions,
        maxAge: 15 * 60, // 15分钟
    });

    appendCookie(c, AUTH_COOKIE_KEYS.adminRefreshToken, refreshToken, {
        ...commonOptions,
        maxAge: 7 * 24 * 60 * 60, // 7天
    });
}

export function clearAdminAuthCookies(c: Context, isProduction: boolean): void {
    const commonOptions: CookieOptions = {
        httpOnly: true,
        secure: isProduction,
        sameSite: 'Lax',
        path: '/',
    };

    setCookie(c, AUTH_COOKIE_KEYS.adminAccessToken, '', {
        ...commonOptions,
        maxAge: 0,
    });

    appendCookie(c, AUTH_COOKIE_KEYS.adminRefreshToken, '', {
        ...commonOptions,
        maxAge: 0,
    });
}

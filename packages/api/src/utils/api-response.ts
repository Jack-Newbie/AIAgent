import { Context } from 'hono';
import { z } from 'zod';

export interface ApiErrorResponse {
    error: string;
    code?: string;
    details?: unknown;
}

export interface ApiSuccessResponse<T = unknown> {
    data?: T;
    message?: string;
    [key: string]: unknown;
}

export function success<T>(c: Context, data: T, status: 200 | 201 = 200): Response {
    return c.json(data, status);
}

export function error(
    c: Context,
    message: string,
    status: 400 | 401 | 403 | 404 | 500 = 500,
    code?: string,
    details?: unknown
): Response {
    const body: ApiErrorResponse = { error: message };
    if (code) body.code = code;
    if (details) body.details = details;
    return c.json(body, status);
}

export function badRequest(
    c: Context,
    message: string = '参数错误',
    details?: unknown
): Response {
    return error(c, message, 400, 'BAD_REQUEST', details);
}

export function unauthorized(
    c: Context,
    message: string = '未授权，请先登录'
): Response {
    return error(c, message, 401, 'UNAUTHORIZED');
}

export function forbidden(
    c: Context,
    message: string = '权限不足'
): Response {
    return error(c, message, 403, 'FORBIDDEN');
}

export function notFound(
    c: Context,
    message: string = '资源不存在'
): Response {
    return error(c, message, 404, 'NOT_FOUND');
}

export function serverError(
    c: Context,
    message: string = '服务器错误',
    logError?: unknown
): Response {
    if (logError) {
        console.error(message, logError);
    }
    return error(c, message, 500, 'INTERNAL_SERVER_ERROR');
}

export function handleZodError(c: Context, err: z.ZodError): Response {
    return badRequest(c, '参数错误', err.errors);
}

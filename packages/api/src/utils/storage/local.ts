import fs from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';

// 本地存储配置
const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';
const PUBLIC_URL_PREFIX = process.env.PUBLIC_URL_PREFIX || '/uploads';

/**
 * 确保上传目录存在
 */
async function ensureDir(dir: string): Promise<void> {
    try {
        await fs.access(dir);
    } catch {
        await fs.mkdir(dir, { recursive: true });
    }
}

/**
 * 获取本地存储路径
 */
function getLocalPath(key: string): string {
    return path.join(UPLOAD_DIR, key);
}

/**
 * 获取本地文件访问URL
 */
function getPublicUrl(key: string): string {
    // key 已经包含 uploads/ 前缀，直接返回
    return `/${key.replace(/\\/g, '/')}`;
}

/**
 * 获取上传URL（用于本地存储的表单上传）
 */
export async function getLocalUploadUrl(
    key: string,
    contentType: string
): Promise<{ url: string; publicUrl: string }> {
    // 本地存储直接返回上传端点
    return {
        url: `/api/upload/local`,
        publicUrl: getPublicUrl(key),
    };
}

/**
 * 上传文件到本地存储
 */
export async function uploadToLocal(key: string, buffer: Buffer): Promise<string> {
    const localPath = getLocalPath(key);
    const dir = path.dirname(localPath);

    await ensureDir(dir);
    await fs.writeFile(localPath, buffer);

    return getPublicUrl(key);
}

/**
 * 从本地存储删除文件
 */
export async function deleteFromLocal(key: string): Promise<void> {
    try {
        const localPath = getLocalPath(key);
        await fs.unlink(localPath);

        // 尝试删除空目录
        const dir = path.dirname(localPath);
        try {
            const files = await fs.readdir(dir);
            if (files.length === 0) {
                await fs.rmdir(dir);
            }
        } catch {
            // 忽略目录删除错误
        }
    } catch (error) {
        // 文件可能不存在，忽略错误
        console.log('File not found for deletion:', key);
    }
}

/**
 * 检查文件是否存在
 */
export async function existsInLocal(key: string): Promise<boolean> {
    try {
        await fs.access(getLocalPath(key));
        return true;
    } catch {
        return false;
    }
}

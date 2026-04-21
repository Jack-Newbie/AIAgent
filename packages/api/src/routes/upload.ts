import { Hono } from 'hono';
import { z } from 'zod';
import { authMiddleware } from '../utils/jwt';

const upload = new Hono();

// 支持的图片类型
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

/**
 * 获取文件扩展名
 */
function getFileExtension(mimeType: string): string {
    const extensions: Record<string, string> = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'image/gif': 'gif',
    };
    return extensions[mimeType] || 'jpg';
}

/**
 * 生成唯一的文件名
 */
function generateFileName(userId: string, extension: string): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 8);
    return `uploads/${userId}/${timestamp}_${random}.${extension}`;
}

/**
 * 获取上传URL（预签名URL）
 * 用于客户端直接上传到对象存储
 */
upload.post('/presigned-url', authMiddleware(), async (c) => {
    try {
        const userId = c.get('userId') as string;
        const body = await c.req.json();

        const schema = z.object({
            fileName: z.string().min(1),
            fileType: z.string().refine(
                (type) => ALLOWED_IMAGE_TYPES.includes(type),
                '不支持的文件类型，仅支持 JPG、PNG、WebP、GIF'
            ),
            fileSize: z.number().max(MAX_FILE_SIZE, '文件大小不能超过10MB'),
        });

        const { fileName, fileType, fileSize } = schema.parse(body);

        // 生成存储路径
        const extension = getFileExtension(fileType);
        const key = generateFileName(userId, extension);

        // 根据配置返回不同的上传方式
        const storageProvider = process.env.STORAGE_PROVIDER || 'local';

        if (storageProvider === 'r2') {
            // Cloudflare R2
            const { getR2PresignedUrl } = await import('../utils/storage/r2');
            const { url, publicUrl } = await getR2PresignedUrl(key, fileType);
            return c.json({
                uploadUrl: url,
                publicUrl,
                key,
                method: 'PUT',
            });
        } else if (storageProvider === 'oss') {
            // 阿里云 OSS
            const { getOssPresignedUrl } = await import('../utils/storage/oss');
            const { url, publicUrl } = await getOssPresignedUrl(key, fileType);
            return c.json({
                uploadUrl: url,
                publicUrl,
                key,
                method: 'PUT',
            });
        } else {
            // 本地存储（开发环境）
            const { getLocalUploadUrl } = await import('../utils/storage/local');
            const { url, publicUrl } = await getLocalUploadUrl(key, fileType);
            return c.json({
                uploadUrl: url,
                publicUrl,
                key,
                method: 'POST',
            });
        }
    } catch (error) {
        if (error instanceof z.ZodError) {
            return c.json({ error: '参数错误', details: error.errors }, 400);
        }
        console.error('Get presigned URL error:', error);
        return c.json({ error: '获取上传地址失败' }, 500);
    }
});

/**
 * 直接上传图片（服务端代理上传）
 * 适用于小文件或不支持预签名URL的场景
 */
upload.post('/image', authMiddleware(), async (c) => {
    try {
        const userId = c.get('userId') as string;
        const formData = await c.req.formData();
        const file = formData.get('file') as File | null;

        if (!file) {
            return c.json({ error: '请选择要上传的文件' }, 400);
        }

        // 验证文件类型
        if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
            return c.json({
                error: '不支持的文件类型',
                allowedTypes: ALLOWED_IMAGE_TYPES,
            }, 400);
        }

        // 验证文件大小
        if (file.size > MAX_FILE_SIZE) {
            return c.json({ error: '文件大小不能超过10MB' }, 400);
        }

        // 生成存储路径
        const extension = getFileExtension(file.type);
        const key = generateFileName(userId, extension);

        // 读取文件内容
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        // 根据配置上传到不同存储
        const storageProvider = process.env.STORAGE_PROVIDER || 'local';
        let publicUrl: string;

        if (storageProvider === 'r2') {
            const { uploadToR2 } = await import('../utils/storage/r2');
            publicUrl = await uploadToR2(key, buffer, file.type);
        } else if (storageProvider === 'oss') {
            const { uploadToOss } = await import('../utils/storage/oss');
            publicUrl = await uploadToOss(key, buffer, file.type);
        } else {
            const { uploadToLocal } = await import('../utils/storage/local');
            publicUrl = await uploadToLocal(key, buffer);
        }

        return c.json({
            message: '上传成功',
            url: publicUrl,
            key,
        });
    } catch (error) {
        console.error('Upload image error:', error);
        return c.json({ error: '上传失败' }, 500);
    }
});

/**
 * 删除上传的文件
 */
upload.delete('/:key', authMiddleware(), async (c) => {
    try {
        const userId = c.get('userId') as string;
        const key = c.req.param('key');

        if (!key) {
            return c.json({ error: '缺少文件key' }, 400);
        }

        // 验证文件所有权（通过路径判断）
        if (!key.startsWith(`uploads/${userId}/`)) {
            return c.json({ error: '无权删除此文件' }, 403);
        }

        const storageProvider = process.env.STORAGE_PROVIDER || 'local';

        if (storageProvider === 'r2') {
            const { deleteFromR2 } = await import('../utils/storage/r2');
            await deleteFromR2(key);
        } else if (storageProvider === 'oss') {
            const { deleteFromOss } = await import('../utils/storage/oss');
            await deleteFromOss(key);
        } else {
            const { deleteFromLocal } = await import('../utils/storage/local');
            await deleteFromLocal(key);
        }

        return c.json({ message: '删除成功' });
    } catch (error) {
        console.error('Delete file error:', error);
        return c.json({ error: '删除失败' }, 500);
    }
});

export default upload;

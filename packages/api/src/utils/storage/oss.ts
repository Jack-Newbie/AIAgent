/**
 * 阿里云 OSS 存储适配器
 * 用于生产环境的对象存储
 */

// @ts-ignore - ali-oss 没有类型声明文件
import OSS from 'ali-oss';

// OSS 配置
const OSS_REGION = process.env.OSS_REGION || 'oss-cn-hangzhou';
const OSS_ACCESS_KEY_ID = process.env.OSS_ACCESS_KEY_ID;
const OSS_ACCESS_KEY_SECRET = process.env.OSS_ACCESS_KEY_SECRET;
const OSS_BUCKET = process.env.OSS_BUCKET || 'creator-community';
const OSS_PUBLIC_URL = process.env.OSS_PUBLIC_URL;

// 创建 OSS 客户端
function getOssClient(): OSS {
    if (!OSS_ACCESS_KEY_ID || !OSS_ACCESS_KEY_SECRET) {
        throw new Error('OSS credentials not configured');
    }

    return new OSS({
        region: OSS_REGION,
        accessKeyId: OSS_ACCESS_KEY_ID,
        accessKeySecret: OSS_ACCESS_KEY_SECRET,
        bucket: OSS_BUCKET,
    });
}

/**
 * 获取 OSS 预签名上传 URL
 */
export async function getOssPresignedUrl(
    key: string,
    contentType: string
): Promise<{ url: string; publicUrl: string }> {
    const client = getOssClient();

    // 生成15分钟内有效的预签名URL
    const url = client.signatureUrl(key, {
        method: 'PUT',
        expires: 900,
        'Content-Type': contentType,
    });

    const publicUrl = OSS_PUBLIC_URL
        ? `${OSS_PUBLIC_URL}/${key}`
        : `https://${OSS_BUCKET}.${OSS_REGION}.aliyuncs.com/${key}`;

    return { url, publicUrl };
}

/**
 * 直接上传文件到 OSS
 */
export async function uploadToOss(
    key: string,
    buffer: Buffer,
    contentType: string
): Promise<string> {
    const client = getOssClient();

    await client.put(key, buffer, {
        headers: {
            'Content-Type': contentType,
        },
    });

    const publicUrl = OSS_PUBLIC_URL
        ? `${OSS_PUBLIC_URL}/${key}`
        : `https://${OSS_BUCKET}.${OSS_REGION}.aliyuncs.com/${key}`;

    return publicUrl;
}

/**
 * 从 OSS 删除文件
 */
export async function deleteFromOss(key: string): Promise<void> {
    const client = getOssClient();
    await client.delete(key);
}

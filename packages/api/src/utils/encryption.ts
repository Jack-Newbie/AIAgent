import crypto from 'crypto';

// 从环境变量获取加密密钥，生产环境必须设置
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY;

// 生产环境强制检查加密密钥
if (process.env.NODE_ENV === 'production') {
    if (!ENCRYPTION_KEY || ENCRYPTION_KEY.length !== 64) {
        throw new Error('FATAL: ENCRYPTION_KEY environment variable must be set and be 64 hex characters (32 bytes) long in production.');
    }
}

// 开发环境使用默认密钥（仅用于开发）
const DEFAULT_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const ALGORITHM = 'aes-256-gcm';

/**
 * 获取加密密钥 Buffer
 */
function getKey(): Buffer {
    const key = (ENCRYPTION_KEY || DEFAULT_ENCRYPTION_KEY);
    return Buffer.from(key, 'hex');
}

export interface EncryptedData {
    encrypted: string;
    iv: string;
    tag: string;
}

/**
 * 加密文本
 * 使用 AES-256-GCM 算法，提供认证加密
 */
export function encrypt(text: string): EncryptedData {
    const key = getKey();
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    const tag = cipher.getAuthTag();
    
    return {
        encrypted,
        iv: iv.toString('hex'),
        tag: tag.toString('hex'),
    };
}

/**
 * 解密文本
 */
export function decrypt(data: EncryptedData): string | null {
    try {
        const key = getKey();
        const iv = Buffer.from(data.iv, 'hex');
        const tag = Buffer.from(data.tag, 'hex');
        
        const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
        decipher.setAuthTag(tag);
        
        let decrypted = decipher.update(data.encrypted, 'hex', 'utf8');
        decrypted += decipher.final('utf8');
        
        return decrypted;
    } catch (error) {
        console.error('Decryption failed:', error);
        return null;
    }
}

/**
 * 加密 API Token
 * 返回格式: encrypted:iv:tag (用冒号分隔)
 */
export function encryptApiToken(token: string): { encrypted: string; iv: string } {
    const data = encrypt(token);
    return {
        encrypted: `${data.encrypted}:${data.iv}:${data.tag}`,
        iv: data.iv,
    };
}

/**
 * 解密 API Token
 */
export function decryptApiToken(encryptedData: string): string | null {
    const parts = encryptedData.split(':');
    if (parts.length !== 3) {
        return null;
    }
    
    const [encrypted, iv, tag] = parts;
    return decrypt({ encrypted, iv, tag });
}

/**
 * 脱敏显示 Token
 * 显示前4位和后4位，中间用 **** 代替
 */
export function maskToken(token: string | null | undefined): string | null {
    if (!token) return null;
    if (token.length <= 8) return '****';
    return token.slice(0, 4) + '****' + token.slice(-4);
}

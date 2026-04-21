import crypto from 'crypto';

const ALIYUN_ACCESS_KEY_ID = process.env.ALIYUN_ACCESS_KEY_ID || '';
const ALIYUN_ACCESS_KEY_SECRET = process.env.ALIYUN_ACCESS_KEY_SECRET || '';
const ALIYUN_DIRECT_MAIL_REGION = process.env.ALIYUN_DIRECT_MAIL_REGION || 'cn-hangzhou';
const SENDER_EMAIL = process.env.SENDER_EMAIL || '';
const SENDER_NAME = process.env.SENDER_NAME || 'Image Contest';

interface DirectMailRequest {
    Action: string;
    RegionId: string;
    AccountName: string;
    FromAlias?: string;
    ToAddress: string;
    Subject: string;
    HtmlBody?: string;
    TextBody?: string;
    Format?: string;
    Version?: string;
    AccessKeyId?: string;
    Signature?: string;
    SignatureMethod?: string;
    Timestamp?: string;
    SignatureVersion?: string;
    SignatureNonce?: string;
}

function generateSignature(params: Record<string, string>, secret: string): string {
    const sortedKeys = Object.keys(params).sort();
    const canonicalizedQueryString = sortedKeys
        .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(params[key])}`)
        .join('&');
    const stringToSign = `GET&${encodeURIComponent('/')}&${encodeURIComponent(canonicalizedQueryString)}`;
    const hmac = crypto.createHmac('sha1', `${secret}&`);
    hmac.update(stringToSign);
    return hmac.digest('base64');
}

function buildQueryString(params: Record<string, string>): string {
    const sortedKeys = Object.keys(params).sort();
    return sortedKeys
        .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(params[key])}`)
        .join('&');
}

export async function sendVerificationEmail(
    toAddress: string,
    verificationCode: string
): Promise<{ success: boolean; message: string }> {
    if (!ALIYUN_ACCESS_KEY_ID || !ALIYUN_ACCESS_KEY_SECRET) {
        console.warn('Aliyun DirectMail credentials not configured, using console log instead');
        console.log(`[DEV] Verification code for ${toAddress}: ${verificationCode}`);
        return { success: true, message: 'Development mode: code logged to console' };
    }

    const timestamp = new Date().toISOString().split('T')[0] + 'T' + new Date().toTimeString().split(' ')[0] + '.000Z';
    const nonce = crypto.randomUUID();

    const params: Record<string, string> = {
        Action: 'SingleSendMail',
        RegionId: ALIYUN_DIRECT_MAIL_REGION,
        AccountName: SENDER_EMAIL,
        FromAlias: SENDER_NAME,
        ToAddress: toAddress,
        Subject: '【图像创作大赛】您的验证码',
        HtmlBody: `
            <div style="font-family: 'Microsoft YaHei', Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
                <h2 style="color: #333;">您好！</h2>
                <p style="color: #666; font-size: 16px; line-height: 1.8;">
                    感谢您注册图像创作大赛平台。您的验证码是：
                </p>
                <div style="background: #f5f5f5; padding: 20px; text-align: center; margin: 20px 0;">
                    <span style="font-size: 32px; font-weight: bold; color: #333; letter-spacing: 8px;">
                        ${verificationCode}
                    </span>
                </div>
                <p style="color: #999; font-size: 14px;">
                    验证码有效期为10分钟，请勿泄露给他人。<br>
                    如果您没有发起这次注册请求，请忽略此邮件。
                </p>
            </div>
        `,
        Format: 'JSON',
        Version: '2015-11-23',
        AccessKeyId: ALIYUN_ACCESS_KEY_ID,
        SignatureMethod: 'HMAC-SHA1',
        Timestamp: timestamp,
        SignatureVersion: '1.0',
        SignatureNonce: nonce,
    };

    params.Signature = generateSignature(params, ALIYUN_ACCESS_KEY_SECRET);

    const queryString = buildQueryString(params);
    const url = `https://dm.${ALIYUN_DIRECT_MAIL_REGION}.aliyuncs.com/?${queryString}`;

    try {
        const response = await fetch(url);
        const data = await response.json() as { Code?: string; Message?: string };
        if (data.Code === 'OK') {
            return { success: true, message: 'Email sent successfully' };
        } else {
            return { success: false, message: data.Message || 'Failed to send email' };
        }
    } catch (error) {
        return { success: false, message: error instanceof Error ? error.message : 'Network error' };
    }
}

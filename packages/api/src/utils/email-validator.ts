export type EmailType = 'QQ' | 'EDU';

const QQ_EMAIL_REGEX = /^[0-9]+@qq\.com$/;
const EDU_EMAIL_REGEX = /^.+@.+\.(edu\.cn|edu)$/;

export function validateEmailFormat(email: string): { valid: boolean; type: EmailType | null } {
    if (QQ_EMAIL_REGEX.test(email)) {
        return { valid: true, type: 'QQ' };
    }
    if (EDU_EMAIL_REGEX.test(email)) {
        return { valid: true, type: 'EDU' };
    }
    return { valid: false, type: null };
}

export function generateVerificationCode(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
}

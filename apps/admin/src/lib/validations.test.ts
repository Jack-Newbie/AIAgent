import { describe, it, expect } from 'vitest';
import {
    loginSchema,
    createAdminSchema,
    textToImageSchema,
    textToImageUpdateSchema,
    formatZodError,
} from './validations';

describe('loginSchema', () => {
    it('should accept valid email and password', () => {
        const result = loginSchema.safeParse({
            email: 'admin@example.com',
            password: 'password123',
        });
        expect(result.success).toBe(true);
    });

    it('should reject empty email', () => {
        const result = loginSchema.safeParse({
            email: '',
            password: 'password123',
        });
        expect(result.success).toBe(false);
    });

    it('should reject invalid email format', () => {
        const result = loginSchema.safeParse({
            email: 'not-an-email',
            password: 'password123',
        });
        expect(result.success).toBe(false);
    });

    it('should reject short password', () => {
        const result = loginSchema.safeParse({
            email: 'admin@example.com',
            password: '12345',
        });
        expect(result.success).toBe(false);
    });

    it('should reject empty password', () => {
        const result = loginSchema.safeParse({
            email: 'admin@example.com',
            password: '',
        });
        expect(result.success).toBe(false);
    });
});

describe('createAdminSchema', () => {
    it('should accept valid admin data', () => {
        const result = createAdminSchema.safeParse({
            email: 'newadmin@example.com',
            password: 'password123',
            role: 'ADMIN',
        });
        expect(result.success).toBe(true);
    });

    it('should accept SUPER_ADMIN role', () => {
        const result = createAdminSchema.safeParse({
            email: 'superadmin@example.com',
            password: 'password123',
            role: 'SUPER_ADMIN',
        });
        expect(result.success).toBe(true);
    });

    it('should reject invalid role', () => {
        const result = createAdminSchema.safeParse({
            email: 'admin@example.com',
            password: 'password123',
            role: 'INVALID_ROLE',
        });
        expect(result.success).toBe(false);
    });

    it('should reject password longer than 32 characters', () => {
        const result = createAdminSchema.safeParse({
            email: 'admin@example.com',
            password: 'a'.repeat(33),
            role: 'ADMIN',
        });
        expect(result.success).toBe(false);
    });

    it('should accept password with exactly 32 characters', () => {
        const result = createAdminSchema.safeParse({
            email: 'admin@example.com',
            password: 'a'.repeat(32),
            role: 'ADMIN',
        });
        expect(result.success).toBe(true);
    });
});

describe('textToImageSchema', () => {
    it('should accept valid text-to-image data', () => {
        const result = textToImageSchema.safeParse({
            userId: 'user123',
            prompt: 'A beautiful sunset',
            imageUrl: 'https://example.com/image.jpg',
        });
        expect(result.success).toBe(true);
    });

    it('should reject empty userId', () => {
        const result = textToImageSchema.safeParse({
            userId: '',
            prompt: 'A beautiful sunset',
            imageUrl: 'https://example.com/image.jpg',
        });
        expect(result.success).toBe(false);
    });

    it('should reject empty prompt', () => {
        const result = textToImageSchema.safeParse({
            userId: 'user123',
            prompt: '',
            imageUrl: 'https://example.com/image.jpg',
        });
        expect(result.success).toBe(false);
    });

    it('should reject invalid URL', () => {
        const result = textToImageSchema.safeParse({
            userId: 'user123',
            prompt: 'A beautiful sunset',
            imageUrl: 'not-a-url',
        });
        expect(result.success).toBe(false);
    });

    it('should reject prompt longer than 2000 characters', () => {
        const result = textToImageSchema.safeParse({
            userId: 'user123',
            prompt: 'a'.repeat(2001),
            imageUrl: 'https://example.com/image.jpg',
        });
        expect(result.success).toBe(false);
    });
});

describe('textToImageUpdateSchema', () => {
    it('should accept valid update data without userId', () => {
        const result = textToImageUpdateSchema.safeParse({
            prompt: 'Updated prompt',
            imageUrl: 'https://example.com/new-image.jpg',
        });
        expect(result.success).toBe(true);
    });

    it('should reject empty prompt', () => {
        const result = textToImageUpdateSchema.safeParse({
            prompt: '',
            imageUrl: 'https://example.com/image.jpg',
        });
        expect(result.success).toBe(false);
    });

    it('should reject invalid URL', () => {
        const result = textToImageUpdateSchema.safeParse({
            prompt: 'Valid prompt',
            imageUrl: 'invalid-url',
        });
        expect(result.success).toBe(false);
    });
});

describe('formatZodError', () => {
    it('should convert ZodError to record object', () => {
        const result = loginSchema.safeParse({
            email: 'invalid',
            password: '123',
        });

        if (!result.success) {
            const formatted = formatZodError(result.error);
            expect(typeof formatted).toBe('object');
            expect(Object.keys(formatted).length).toBeGreaterThan(0);
        } else {
            expect(true).toBe(false);
        }
    });

    it('should handle multiple errors', () => {
        const result = loginSchema.safeParse({
            email: '',
            password: '',
        });

        if (!result.success) {
            const formatted = formatZodError(result.error);
            expect(formatted.email).toBeDefined();
            expect(formatted.password).toBeDefined();
        } else {
            expect(true).toBe(false);
        }
    });
});

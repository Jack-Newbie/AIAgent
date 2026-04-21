import { z } from 'zod';

export const loginSchema = z.object({
    email: z
        .string()
        .min(1, '邮箱不能为空')
        .email('请输入有效的邮箱地址'),
    password: z
        .string()
        .min(1, '密码不能为空')
        .min(6, '密码至少6个字符'),
});

export type LoginFormData = z.infer<typeof loginSchema>;

export const createAdminSchema = z.object({
    email: z
        .string()
        .min(1, '邮箱不能为空')
        .email('请输入有效的邮箱地址'),
    password: z
        .string()
        .min(1, '密码不能为空')
        .min(6, '密码至少6个字符')
        .max(32, '密码最多32个字符'),
    role: z.enum(['SUPER_ADMIN', 'ADMIN'], {
        errorMap: () => ({ message: '请选择有效的角色' }),
    }),
});

export type CreateAdminFormData = z.infer<typeof createAdminSchema>;

export const textToImageSchema = z.object({
    userId: z
        .string()
        .min(1, '用户ID不能为空'),
    prompt: z
        .string()
        .min(1, '提示词不能为空')
        .max(2000, '提示词最多2000个字符'),
    imageUrl: z
        .string()
        .min(1, '图片URL不能为空')
        .url('请输入有效的URL地址'),
});

export const textToImageUpdateSchema = textToImageSchema.omit({ userId: true });

export type TextToImageFormData = z.infer<typeof textToImageSchema>;
export type TextToImageUpdateFormData = z.infer<typeof textToImageUpdateSchema>;

export const userSearchSchema = z.object({
    search: z.string().max(100, '搜索关键词最多100个字符').optional(),
});

export type UserSearchFormData = z.infer<typeof userSearchSchema>;

export function formatZodError(error: z.ZodError): Record<string, string> {
    const errors: Record<string, string> = {};
    error.errors.forEach((err) => {
        const path = err.path.join('.');
        if (!errors[path]) {
            errors[path] = err.message;
        }
    });
    return errors;
}

import { PrismaClient, AdminRole, ContestStatus, SubmissionStatus, UserStatus } from '@prisma/client';
import type { Prisma } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
    prisma: PrismaClient | undefined;
};

export const prisma =
    globalForPrisma.prisma ??
    new PrismaClient({
        log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
    });

if (process.env.NODE_ENV !== 'production') {
    globalForPrisma.prisma = prisma;
}

// 重新导出 PrismaClient 和其他类型
export { PrismaClient, AdminRole, ContestStatus, SubmissionStatus, UserStatus };
export type { Prisma };

// 默认导出 prisma 实例
export default prisma;

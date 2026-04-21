import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
    // 检查是否已存在管理员
    const existingAdmin = await prisma.admin.findFirst({
        where: { email: 'admin@example.com' }
    });

    if (existingAdmin) {
        console.log('管理员账号已存在:', existingAdmin.email);
        return;
    }

    // 创建超级管理员
    const hashedPassword = await bcrypt.hash('admin123456', 12);

    const admin = await prisma.admin.create({
        data: {
            email: 'admin@example.com',
            password: hashedPassword,
            role: 'SUPER_ADMIN',
        },
    });

    console.log('创建管理员成功:');
    console.log('  邮箱:', admin.email);
    console.log('  密码: admin123456');
    console.log('  角色:', admin.role);
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });

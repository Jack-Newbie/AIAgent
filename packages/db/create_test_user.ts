// 创建测试用户的脚本
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
    const email = 'test@qq.com';
    const password = 'testpassword123';
    const username = 'testuser';

    // 检查用户是否已存在
    const existingUser = await prisma.user.findUnique({
        where: { email },
    });

    if (existingUser) {
        console.log('测试用户已存在:', email);
        return;
    }

    // 创建测试用户
    const hashedPassword = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
        data: {
            email,
            password: hashedPassword,
            username,
            emailType: 'QQ',
            emailVerified: true,
        },
    });

    console.log('测试用户创建成功:');
    console.log('  邮箱:', email);
    console.log('  密码:', password);
    console.log('  用户名:', username);
}

main()
    .catch((e) => {
        console.error('创建用户失败:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });

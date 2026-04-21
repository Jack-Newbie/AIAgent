import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
    const hashedPassword = await bcrypt.hash('admin123456', 12);

    const admin = await prisma.admin.update({
        where: { email: 'admin@example.com' },
        data: { password: hashedPassword },
    });

    console.log('管理员密码已更新:');
    console.log('  邮箱:', admin.email);
    console.log('  新密码: admin123456');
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

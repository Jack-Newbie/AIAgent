const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function main() {
    const bcrypt = require('bcryptjs');
    const hashedPassword = await bcrypt.hash('admin123', 12);

    await prisma.admin.deleteMany({
        where: { email: 'admin@example.com' }
    });

    const admin = await prisma.admin.create({
        data: {
            email: 'admin@example.com',
            password: hashedPassword,
            role: 'SUPER_ADMIN',
        },
    });

    console.log('管理员账号创建成功:');
    console.log('  邮箱:', admin.email);
    console.log('  密码: admin123');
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

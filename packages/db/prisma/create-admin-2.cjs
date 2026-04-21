const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function main() {
    const bcrypt = require('bcryptjs');
    const hashedPassword = await bcrypt.hash('yjh20061001', 12);

    const admin = await prisma.admin.create({
        data: {
            email: '2776145429@qq.com',
            password: hashedPassword,
            role: 'ADMIN',
        },
    });

    console.log('管理员账号创建成功:');
    console.log('  邮箱:', admin.email);
    console.log('  密码: yjh20061001');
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

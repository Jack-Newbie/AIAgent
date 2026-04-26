import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const email = 'admin@example.com';
  const password = 'admin123';

  // 检查是否已存在
  const existingAdmin = await prisma.admin.findUnique({
    where: { email },
  });

  if (existingAdmin) {
    console.log(`管理员 ${email} 已存在，更新密码...`);
    const hashedPassword = await bcrypt.hash(password, 12);
    await prisma.admin.update({
      where: { email },
      data: { password: hashedPassword },
    });
    console.log('密码更新成功！');
  } else {
    console.log(`创建超级管理员: ${email}...`);
    const hashedPassword = await bcrypt.hash(password, 12);
    const admin = await prisma.admin.create({
      data: {
        email,
        password: hashedPassword,
        role: 'SUPER_ADMIN',
      },
    });
    console.log('超级管理员创建成功！');
    console.log(`ID: ${admin.id}`);
    console.log(`邮箱: ${admin.email}`);
    console.log(`角色: ${admin.role}`);
  }
}

main()
  .catch((e) => {
    console.error('Error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

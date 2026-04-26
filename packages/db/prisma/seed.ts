import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
    // 1. 创建超级管理员
    const existingAdmin = await prisma.admin.findFirst({
        where: { email: 'admin@example.com' }
    });

    if (!existingAdmin) {
        const hashedPassword = await bcrypt.hash('admin123456', 12);
        const admin = await prisma.admin.create({
            data: {
                email: 'admin@example.com',
                password: hashedPassword,
                role: 'SUPER_ADMIN',
            },
        });
        console.log('✓ 创建管理员成功:', admin.email);
    } else {
        console.log('✓ 管理员账号已存在:', existingAdmin.email);
    }

    // 2. 创建竞赛
    const contest = await prisma.contest.upsert({
        where: { id: 'contest_001' },
        update: {},
        create: {
            id: 'contest_001',
            title: '2026春季创意大赛',
            description: 'AI创意图像生成大赛',
            startAt: new Date('2026-01-01'),
            endAt: new Date('2026-12-31'),
            status: 'ACTIVE',
        },
    });
    console.log('✓ 竞赛已创建:', contest.title);

    // 3. 创建赛道（只保留原有的两个赛道）
    const tracks = [
        {
            id: 'meme',
            title: '表情包',
            description: '创意表情包设计赛道，生成有趣的表情包图片',
            difyWorkflowId: 'workflow_meme_001',
        },
        {
            id: 'poster',
            title: '活动海报',
            description: '活动海报设计赛道，生成各类活动宣传海报',
            difyWorkflowId: 'workflow_poster_001',
        },
    ];

    for (const trackData of tracks) {
        const track = await prisma.track.upsert({
            where: { id: trackData.id },
            update: {},
            create: {
                ...trackData,
                contestId: contest.id,
                isActive: true,
            },
        });
        console.log('✓ 赛道已创建:', track.title, `(${track.id})`);
    }

    console.log('\n========================================');
    console.log('种子数据初始化完成！');
    console.log('========================================');
    console.log('管理员登录信息:');
    console.log('  邮箱: admin@example.com');
    console.log('  密码: admin123456');
    console.log('========================================');
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });

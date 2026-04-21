import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    console.log('开始插入竞赛和赛道数据...\n');

    // 检查是否已存在竞赛
    const existingContest = await prisma.contest.findUnique({
        where: { id: 'contest_001' }
    });

    if (existingContest) {
        console.log('竞赛已存在，跳过创建');
    } else {
        // 创建竞赛
        const contest = await prisma.contest.create({
            data: {
                id: 'contest_001',
                title: '2026春季创意大赛',
                description: '2026年春季创意图像生成大赛',
                startAt: new Date('2026-01-01'),
                endAt: new Date('2026-12-31'),
                status: 'ACTIVE',
            },
        });
        console.log('创建竞赛成功:', contest.title);
    }

    // 创建赛道
    const tracks = [
        { id: 'track_meme', title: '表情包赛道', description: '创意表情包设计' },
        { id: 'track_pet', title: '宠物虚拟赛道', description: '虚拟宠物形象设计' },
        { id: 'track_poster', title: '活动海报赛道', description: '各类活动海报设计' },
    ];

    for (const trackData of tracks) {
        const existingTrack = await prisma.track.findUnique({
            where: { id: trackData.id }
        });

        if (existingTrack) {
            console.log(`赛道已存在: ${existingTrack.title}`);
        } else {
            const track = await prisma.track.create({
                data: {
                    ...trackData,
                    contestId: 'contest_001',
                    difyWorkflowId: `workflow_${trackData.id}`,
                },
            });
            console.log(`创建赛道成功: ${track.title}`);
        }
    }

    console.log('\n数据插入完成！');
    console.log('竞赛: 2026春季创意大赛');
    console.log('赛道: 表情包赛道、宠物虚拟赛道、活动海报赛道');
}

main()
    .catch((e) => {
        console.error('错误:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
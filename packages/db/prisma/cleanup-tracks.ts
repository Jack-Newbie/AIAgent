import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    // 删除不需要的赛道
    const tracksToDelete = ['pet', 'art'];
    
    for (const trackId of tracksToDelete) {
        try {
            await prisma.track.delete({
                where: { id: trackId },
            });
            console.log(`✓ 已删除赛道: ${trackId}`);
        } catch (error) {
            console.log(`✗ 删除赛道 ${trackId} 失败:`, error instanceof Error ? error.message : '未知错误');
        }
    }

    // 显示剩余赛道
    const remainingTracks = await prisma.track.findMany({
        select: { id: true, title: true },
    });
    console.log('\n当前剩余赛道:');
    remainingTracks.forEach(t => console.log(`  - ${t.title} (${t.id})`));
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });

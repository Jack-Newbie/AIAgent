// 共享的社区数据存储（实际项目中应该使用数据库）
export const submissions: any[] = [
    {
        id: 'sub_1',
        prompt: '一只可爱的柴犬在樱花树下玩耍',
        imageUrl: 'https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?w=800',
        content: '这是我用AI生成的柴犬图片，感觉效果很不错！樱花和柴犬的组合特别治愈。',
        createdAt: new Date(Date.now() - 86400000).toISOString(),
        user: {
            id: 'user_1',
            username: 'AI创作者',
            avatar: null
        },
        track: {
            id: 'pet-virtual',
            title: '宠物虚拟',
            contest: {
                id: 'contest_1',
                title: 'AI创作大赛'
            }
        },
        _count: {
            likes: 12,
            comments: 3
        }
    },
    {
        id: 'sub_2',
        prompt: '未来科技风格的音乐节海报',
        imageUrl: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=800',
        content: '尝试用AI设计了一张音乐节海报，用了赛博朋克风格的元素。',
        createdAt: new Date(Date.now() - 172800000).toISOString(),
        user: {
            id: 'user_2',
            username: '设计达人',
            avatar: null
        },
        track: {
            id: 'event-poster',
            title: '活动海报',
            contest: {
                id: 'contest_1',
                title: 'AI创作大赛'
            }
        },
        _count: {
            likes: 8,
            comments: 1
        }
    }
];

// 获取赛道标题
export function getTrackTitle(trackId: string): string {
    const trackMap: Record<string, string> = {
        'meme': '表情包',
        'pet-virtual': '宠物虚拟',
        'event-poster': '活动海报'
    };
    return trackMap[trackId] || '未知赛道';
}

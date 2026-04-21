-- 竞赛和赛道测试数据
-- 竞赛状态: DRAFT, ACTIVE, ENDED

-- 创建竞赛
INSERT INTO "Contest" (id, title, description, "startAt", "endAt", status, "createdAt")
VALUES (
    'contest_001',
    '2026春季创意大赛',
    '2026年春季创意图像生成大赛，鼓励创作者使用AI工具生成富有创意的图像作品',
    '2026-01-01 00:00:00',
    '2026-12-31 23:59:59',
    'ACTIVE',
    NOW()
)
ON CONFLICT (id) DO NOTHING;

-- 创建赛道
INSERT INTO "Track" (id, "contestId", title, description, "difyWorkflowId")
VALUES
    ('track_meme', 'contest_001', '表情包赛道', '创意表情包设计', 'workflow_meme_001'),
    ('track_pet', 'contest_001', '宠物虚拟赛道', '虚拟宠物形象设计', 'workflow_pet_001'),
    ('track_poster', 'contest_001', '活动海报赛道', '各类活动海报设计', 'workflow_poster_001')
ON CONFLICT (id) DO NOTHING;

-- 再创建一个竞赛
INSERT INTO "Contest" (id, title, description, "startAt", "endAt", status, "createdAt")
VALUES (
    'contest_002',
    '2026夏季创作大赛',
    '2026年夏季创意图像创作大赛',
    '2026-06-01 00:00:00',
    '2026-08-31 23:59:59',
    'ACTIVE',
    NOW()
)
ON CONFLICT (id) DO NOTHING;

-- 创建赛道
INSERT INTO "Track" (id, "contestId", title, description, "difyWorkflowId")
VALUES
    ('track_summer_1', 'contest_002', '风景创意赛道', '创意风景图像', 'workflow_summer_1'),
    ('track_summer_2', 'contest_002', '人物创作赛道', '人物形象创意设计', 'workflow_summer_2')
ON CONFLICT (id) DO NOTHING;
-- 更新 TextToImageData 表结构
-- 1. 添加新列
ALTER TABLE "TextToImageData" ADD COLUMN IF NOT EXISTS "generations" JSONB DEFAULT '[]';
ALTER TABLE "TextToImageData" ADD COLUMN IF NOT EXISTS "generationCount" INTEGER DEFAULT 0;

-- 2. 迁移现有数据：将单条记录转换为数组格式
-- 先按 conversationId 分组，将相同 conversationId 的记录合并
DO $$
DECLARE
    rec RECORD;
    existing_generations JSONB;
BEGIN
    -- 对于每个 conversationId，合并所有记录
    FOR rec IN
        SELECT "conversationId", array_agg(jsonb_build_object(
            'prompt', "prompt",
            'imageUrl', "imageUrl",
            'createdAt', "createdAt"
        )) as items
        FROM "TextToImageData"
        WHERE "conversationId" IS NOT NULL
        GROUP BY "conversationId"
    LOOP
        -- 更新第一条记录，合并所有数据
        UPDATE "TextToImageData"
        SET "generations" = to_jsonb(rec.items),
            "generationCount" = array_length(rec.items, 1)
        WHERE "conversationId" = rec."conversationId"
        AND id = (SELECT id FROM "TextToImageData" WHERE "conversationId" = rec."conversationId" LIMIT 1);

        -- 删除该 conversationId 的其他记录（保留第一条）
        DELETE FROM "TextToImageData"
        WHERE "conversationId" = rec."conversationId"
        AND id != (SELECT id FROM "TextToImageData" WHERE "conversationId" = rec."conversationId" LIMIT 1);
    END LOOP;

    -- 处理 conversationId 为 NULL 的记录
    UPDATE "TextToImageData"
    SET "generations" = jsonb_build_array(
        jsonb_build_object(
            'prompt', COALESCE("prompt", ''),
            'imageUrl', COALESCE("imageUrl", ''),
            'createdAt', "createdAt"
        )
    ),
    "generationCount" = 1,
    "conversationId" = 'legacy_' || id
    WHERE "conversationId" IS NULL;
END $$;

-- 3. 删除旧列
ALTER TABLE "TextToImageData" DROP COLUMN IF EXISTS "prompt";
ALTER TABLE "TextToImageData" DROP COLUMN IF EXISTS "imageUrl";
ALTER TABLE "TextToImageData" DROP COLUMN IF EXISTS "firstImageUrl";

-- 4. 添加外键关系（先删除可能存在的旧约束）
ALTER TABLE "TextToImageData" DROP CONSTRAINT IF EXISTS "TextToImageData_conversationId_fkey";

-- 5. 添加唯一约束
ALTER TABLE "TextToImageData" DROP CONSTRAINT IF EXISTS "TextToImageData_conversationId_unique";
ALTER TABLE "TextToImageData" ADD CONSTRAINT "TextToImageData_conversationId_unique" UNIQUE ("conversationId");

-- 6. 设置默认值约束
ALTER TABLE "TextToImageData" ALTER COLUMN "generations" SET DEFAULT '[]';
ALTER TABLE "TextToImageData" ALTER COLUMN "generationCount" SET DEFAULT 0;

-- 7. 添加外键约束（仅对非 legacy_ 开头的 conversationId）
-- 注意：由于 legacy_ 记录可能不对应真实的 Conversation，暂时不添加外键约束
-- 或者可以添加但允许 NULL，然后在应用层处理

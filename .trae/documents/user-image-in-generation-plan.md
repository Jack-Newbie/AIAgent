# 用户上传图片保存功能实施计划

## 需求概述
当前文生图数据只保存了提示词和AI生成的图片。需要扩展功能，保存用户发送给AI的参考图片（用户上传/编辑的图片），形成完整的记录：
**用户图片 + 提示词 → AI生成的图片**

## 当前数据结构
```typescript
// 当前的 Generation 结构
interface Generation {
    prompt: string;      // 提示词
    imageUrl: string;    // AI生成的图片
    createdAt: string;   // 创建时间
}
```

## 目标数据结构
```typescript
// 新的 Generation 结构
interface Generation {
    prompt: string;           // 提示词
    userImages: string[];     // 用户上传/编辑的图片（新增）
    imageUrl: string;         // AI生成的图片
    createdAt: string;        // 创建时间
}
```

## 实施步骤

### 步骤 1: 数据库 Schema 更新
**文件**: `packages/db/prisma/schema.prisma`

修改 `TextToImageData` 模型中的 `generations` 字段注释，明确新的 JSON 结构：
```prisma
model TextToImageData {
  // ... 其他字段保持不变
  
  // 聚合数据：存储该对话中所有的提示词-图片对
  // 新结构: [{prompt: string, userImages: string[], imageUrl: string, createdAt: string}, ...]
  generations    Json
  
  // ... 其他字段保持不变
}
```

**注意**: 由于 JSON 字段的灵活性，不需要数据库迁移，只需更新代码逻辑。

### 步骤 2: 更新 API 保存逻辑
**文件**: `packages/api/src/routes/text-to-image.ts`

1. 修改 `saveSchema`，添加 `userImages` 字段：
```typescript
const saveSchema = z.object({
    prompt: z.string().min(1),
    userImages: z.array(z.string().url()).optional().default([]),  // 新增
    imageUrl: z.string().url(),
    conversationId: z.string().min(1),
});
```

2. 更新保存逻辑，包含 `userImages`：
```typescript
const newGeneration = {
    prompt,
    userImages: userImages || [],  // 新增
    imageUrl,
    createdAt: new Date().toISOString()
};
```

### 步骤 3: 更新 Web 应用保存调用
**文件**: `apps/web/src/app/api/gemini/chat/route.ts`

1. 在保存文生图数据时，提取当前用户消息中的图片：
```typescript
// 保存文生图数据（如果生成了图片）
if (generatedImages.length > 0) {
    // 获取当前用户消息的图片作为 userImages
    const userImages = currentImages || [];  // currentImages 已在前文定义
    
    const newGeneration = {
        prompt,
        userImages,  // 新增：用户上传的图片
        imageUrl: generatedImages[0],
        createdAt: new Date().toISOString()
    };
    
    // ... 保存逻辑
}
```

### 步骤 4: 更新 Admin 前端类型定义
**文件**: `apps/admin/src/app/text-to-image/page.tsx`

1. 更新 `Generation` 接口：
```typescript
interface Generation {
    prompt: string;
    userImages: string[];  // 新增
    imageUrl: string;
    createdAt: string;
}
```

### 步骤 5: 更新 Admin 详情页面展示
**文件**: `apps/admin/src/app/text-to-image/page.tsx`

在详情模态框的生成历史列表中，添加用户图片展示：

```tsx
// 在 generation 展示区域添加用户图片
<div key={index} className="border rounded-lg p-4">
    <div className="flex items-start justify-between gap-4">
        <div className="flex-1 space-y-2">
            {/* 提示词 */}
            <div>
                <span className="text-sm font-medium">提示词：</span>
                <p className="text-sm text-gray-700 mt-1">{generation.prompt}</p>
            </div>
            
            {/* 用户上传的图片（新增） */}
            {generation.userImages && generation.userImages.length > 0 && (
                <div>
                    <span className="text-sm font-medium">用户参考图片：</span>
                    <div className="flex gap-2 mt-1">
                        {generation.userImages.map((userImg, imgIndex) => (
                            <img
                                key={imgIndex}
                                src={userImg}
                                alt={`User uploaded ${imgIndex + 1}`}
                                className="w-16 h-16 object-cover rounded cursor-pointer hover:opacity-80"
                                onClick={() => window.open(userImg, '_blank')}
                            />
                        ))}
                    </div>
                </div>
            )}
        </div>
        
        {/* AI生成的图片 */}
        <div className="flex flex-col items-end gap-2">
            <span className="text-xs text-muted-foreground">AI生成</span>
            <img
                src={generation.imageUrl}
                alt={`Generated ${index + 1}`}
                className="w-24 h-24 object-cover rounded-lg cursor-pointer hover:opacity-80"
                onClick={() => window.open(generation.imageUrl, '_blank')}
            />
        </div>
    </div>
</div>
```

### 步骤 6: 数据兼容性处理

由于现有数据可能没有 `userImages` 字段，需要在代码中做好兼容处理：

1. **API 层**: 保存时确保 `userImages` 默认为空数组
2. **Admin 前端**: 展示时检查 `userImages` 是否存在
3. **类型定义**: 使用可选属性或默认值

## 修改文件清单

| 序号 | 文件路径 | 修改内容 |
|------|----------|----------|
| 1 | `packages/db/prisma/schema.prisma` | 更新 generations 字段注释 |
| 2 | `packages/api/src/routes/text-to-image.ts` | 添加 userImages 字段到 schema 和保存逻辑 |
| 3 | `apps/web/src/app/api/gemini/chat/route.ts` | 提取并传递 userImages |
| 4 | `apps/admin/src/app/text-to-image/page.tsx` | 更新类型定义和详情展示 |

## 数据流图

```
用户上传图片 + 输入提示词
        ↓
Web 应用 (gemini/chat/route.ts)
        ↓
提取 currentImages → 作为 userImages
        ↓
调用 AI 生成图片
        ↓
保存到数据库 (包含 userImages)
        ↓
Admin 后台展示 (提示词 + 用户图片 + AI图片)
```

## 注意事项

1. **向后兼容**: 现有数据没有 `userImages` 字段，展示时需要判断是否存在
2. **图片大小**: 用户上传的图片可能是 base64 格式，确保数据库存储不会超限
3. **图片数量**: 一个 generation 可能包含多张用户图片，使用数组存储
4. **UI 布局**: 详情页面需要合理布局，区分用户图片和AI生成的图片

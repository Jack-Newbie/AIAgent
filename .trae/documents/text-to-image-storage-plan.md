# 文生图功能数据保存方案规划（最终版）

## 1. 需求澄清

根据最新需求，方案调整如下：
- **前端不动**: 保持现有 Chat 页面和交互逻辑不变
- **后台管理改造**: 仅修改 Admin 后台的数据展示和管理方式
- **对话级聚合**: 一个 Conversation 对应一条 TextToImageData 记录
- **多轮数据存储**: 一条记录中包含该对话的所有提示词-图片对
- **过滤无图片对话**: 只保存实际产生了图片的对话数据

**Admin 列表页字段:**
- 用户信息
- 对话标题
- 生成次数
- 操作：查看详情、删除

**Admin 编辑功能:**
- 仅支持删除（单条 generation 或整个对话记录）

---

## 2. 数据模型设计

### 2.1 修订 TextToImageData 模型

```prisma
model TextToImageData {
  id             String   @id @default(cuid())
  userId         String
  user           User     @relation(fields: [userId], references: [id])
  
  // 关联对话（一个对话对应一条记录）
  conversationId String   @unique
  conversation   Conversation @relation(fields: [conversationId], references: [id])
  
  // 聚合数据：存储该对话中所有的提示词-图片对
  generations    Json     // [{prompt: string, imageUrl: string, createdAt: string}, ...]
  
  // 统计信息
  generationCount Int     @default(0)
  
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  @@index([userId])
  @@index([conversationId])
  @@index([createdAt])
}
```

### 2.2 generations 字段 JSON 结构

```typescript
interface GenerationItem {
  prompt: string;        // 提示词
  imageUrl: string;      // 图片URL
  createdAt: string;     // 生成时间 ISO 格式
}

type Generations = GenerationItem[];
```

### 2.3 数据示例

**有图片生成的对话：**

```javascript
// TextToImageData 表（一条记录包含全部）
{
  id: "tti_xxx",
  userId: "user_1",
  conversationId: "conv_abc123",
  generations: [
    {
      prompt: "一只可爱的橘猫，坐在草地上",
      imageUrl: "https://cdn.example.com/cat1.png",
      createdAt: "2025-01-01T10:00:00Z"
    },
    {
      prompt: "一只可爱的橘猫，坐在花丛中",
      imageUrl: "https://cdn.example.com/cat2.png",
      createdAt: "2025-01-01T10:05:00Z"
    }
  ],
  generationCount: 2,
  createdAt: "2025-01-01T10:00:00Z",
  updatedAt: "2025-01-01T10:05:00Z"
}
```

**无图片生成的对话：**
- 不创建 TextToImageData 记录

---

## 3. API 设计

### 3.1 修改保存接口

**POST /text-to-image**

```typescript
// 请求体
{
  prompt: string,
  imageUrl: string,
  conversationId: string  // 必填
}

// 逻辑：
// 1. 根据 conversationId 查找是否已有记录
// 2. 如果有，追加到 generations 数组，generationCount + 1
// 3. 如果没有，创建新记录
```

### 3.2 Admin 后台接口

**GET /admin/text-to-image**（列表查询）

```typescript
{
  data: [{
    id: string,
    userId: string,
    user: { 
      username: string, 
      email: string 
    },
    conversationId: string,
    conversation: {
      title: string
    },
    generationCount: number,
    createdAt: string
  }],
  pagination: { 
    page: number,
    pageSize: number,
    total: number,
    totalPages: number
  }
}
```

**GET /admin/text-to-image/:id**（详情）

```typescript
{
  id: string,
  userId: string,
  user: { 
    username: string, 
    email: string 
  },
  conversationId: string,
  conversation: {
    id: string,
    title: string,
    createdAt: string
  },
  generations: [{
    prompt: string,
    imageUrl: string,
    createdAt: string
  }],
  generationCount: number,
  createdAt: string,
  updatedAt: string
}
```

**DELETE /admin/text-to-image/:id**（删除整个对话记录）

```typescript
// 删除该对话的所有文生图数据
```

**DELETE /admin/text-to-image/:id/generations/:index**（删除单条生成记录）

```typescript
// 删除指定的 generation，保留其他记录
// 如果删除后 generations 为空，则删除整个记录
```

---

## 4. Admin 后台页面设计

### 4.1 列表页

| 列 | 说明 |
|---|---|
| 用户信息 | 用户名 + 邮箱 |
| 对话标题 | conversation.title |
| 生成次数 | generationCount |
| 操作 | 查看详情、删除 |

### 4.2 详情页

**对话信息:**
- 用户信息（用户名、邮箱）
- 对话标题
- 总生成次数

**生成历史列表:**
```
┌─────────────────────────────────────────────────────────┐
│ 生成历史 (共 2 次)                                       │
├─────────────────────────────────────────────────────────┤
│ #1                                                      │
│ 提示词: 一只可爱的橘猫，坐在草地上                       │
│ 图片: [预览]                                            │
│ 时间: 2025-01-01 10:00:00                               │
│ 操作: [删除]                                            │
├─────────────────────────────────────────────────────────┤
│ #2                                                      │
│ 提示词: 一只可爱的橘猫，坐在花丛中                       │
│ 图片: [预览]                                            │
│ 时间: 2025-01-01 10:05:00                               │
│ 操作: [删除]                                            │
└─────────────────────────────────────────────────────────┘
```

---

## 5. 实施步骤

### 5.1 数据库迁移

```sql
-- 1. 备份现有数据
CREATE TABLE "TextToImageData_backup" AS SELECT * FROM "TextToImageData";

-- 2. 添加新列
ALTER TABLE "TextToImageData" ADD COLUMN "generations" JSONB DEFAULT '[]';
ALTER TABLE "TextToImageData" ADD COLUMN "generationCount" INTEGER DEFAULT 0;

-- 3. 迁移数据（将现有单条记录转换为数组格式）
UPDATE "TextToImageData" 
SET 
  "generations" = jsonb_build_array(
    jsonb_build_object(
      'prompt', "prompt",
      'imageUrl', "imageUrl",
      'createdAt', "createdAt"
    )
  ),
  "generationCount" = 1;

-- 4. 添加唯一约束（一个对话一条记录）
ALTER TABLE "TextToImageData" 
ADD CONSTRAINT "TextToImageData_conversationId_unique" 
UNIQUE ("conversationId");
```

### 5.2 API 修改

1. **修改 `POST /text-to-image`**
   - 支持 `conversationId` 参数
   - 实现 upsert 逻辑：有则追加，无则创建

2. **修改 Admin 查询接口**
   - 列表查询：用户信息、对话标题、生成次数
   - 详情查询：完整的 generations 数组

3. **修改 Admin 删除接口**
   - 支持删除整个对话记录
   - 支持删除单条 generation

### 5.3 Admin 前端修改

1. **列表页**
   - 表格列：用户信息、对话标题、生成次数、操作
   - 删除按钮

2. **详情页**
   - 展示对话信息和生成历史列表
   - 每条记录显示：提示词、图片预览、时间、删除按钮
   - 整个对话的删除按钮

---

## 6. 数据流图

```
┌─────────────┐     生成图片      ┌─────────────────────────────────────┐
│   Chat 页面  │ ───────────────> │  POST /text-to-image                │
│  (前端不动)  │  (有图片才调用)   │  - conversationId: "conv_123"       │
└─────────────┘                  │  - prompt: "..."                    │
                                 │  - imageUrl: "..."                  │
                                 └─────────────────────────────────────┘
                                                    │
                                                    ▼
                                 ┌─────────────────────────────────────┐
                                 │  1. 查找 conversationId 是否已存在   │
                                 │  2. 存在 -> 追加到 generations      │
                                 │  3. 不存在 -> 创建新记录             │
                                 └─────────────────────────────────────┘
                                                    │
                                                    ▼
                                 ┌─────────────────────────────────────┐
                                 │  TextToImageData 表                 │
                                 │  {                                  │
                                 │    conversationId: "conv_123",      │
                                 │    generations: [                   │
                                 │      {prompt, imageUrl, createdAt}  │
                                 │    ],                               │
                                 │    generationCount: N               │
                                 │  }                                  │
                                 └─────────────────────────────────────┘
                                                    │
                                                    ▼
┌─────────────┐     查询/管理     ┌─────────────────────────────────────┐
│ Admin 后台   │ <─────────────── │  GET /admin/text-to-image           │
│             │                  │  - 用户信息、对话标题、生成次数      │
└─────────────┘                  │  - 仅包含有图片生成的对话            │
                                 └─────────────────────────────────────┘
```

---

## 7. 关键逻辑说明

### 7.1 何时保存数据？

只在实际生成图片时调用 `POST /text-to-image`：

```typescript
// Chat 页面伪代码
const handleSendMessage = async () => {
  const result = await api.gemini.sendMessage(...);
  
  // 如果返回了图片，才保存到 text-to-image
  if (result.images && result.images.length > 0) {
    for (const imageUrl of result.images) {
      await api.textToImage.save({
        conversationId: currentConversationId,
        prompt: userInput,
        imageUrl: imageUrl
      });
    }
  }
};
```

### 7.2 无图片对话的处理

- 纯文字对话不产生 TextToImageData 记录
- Admin 列表只显示有图片生成的对话

### 7.3 删除逻辑

- **删除单条 generation**: 从 generations 数组中移除，generationCount - 1
- **删除整个记录**: 如果删除后 generations 为空，或用户选择删除整个对话

---

## 8. 总结

本方案的核心是**对话级聚合 + 过滤无图片数据**：

1. **一个对话 = 一条记录**: 通过 `conversationId` 唯一约束实现
2. **JSON 数组存储多轮数据**: `generations` 字段存储所有提示词-图片对
3. **只保存有图片的对话**: 无图片的对话不产生记录
4. **前端零改动**: Chat 页面保持现状
5. **后台管理简化**: 列表页只显示关键信息，仅支持删除操作

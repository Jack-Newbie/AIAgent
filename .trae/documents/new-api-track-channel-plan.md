# New API 赛道渠道路由实现计划

## 背景与目标

当前系统已经实现了：

* 赛道（Track）模型包含 `channelKey`、`baseUrl`、`model`、`apiToken` 字段

* 后端 `gemini.ts` 已支持根据 `track_id` 选择赛道配置和 Token

* 前端 `page.tsx` 已支持选择赛道并传递 `track_id` 到后端

**但存在的问题**：

1. `channelKey` 字段目前没有被实际用于路由到不同渠道
2. `buildApiUrl` 函数注释说明"不再使用 channel 查询参数"，导致 `channelKey` 形同虚设
3. `contest/page.tsx` 调用 `api.gemini.sendMessage()` 时没有传递 `trackId` 参数

**目标**：实现当用户选择不同赛道时，用户的令牌（或赛道专用令牌）能够访问到不同的 New API 渠道。

***

## 实现方案

### 方案选择：渠道密钥查询参数路由（推荐）

利用 New API 的渠道密钥功能，在请求 URL 上附加 `?channel_key=xxx` 查询参数，让 New API 根据密钥路由到对应的渠道。

**优势**：

* 不需要为每个赛道配置独立的 Base URL

* 一个 New API 实例可以管理多个渠道

* 配置简单，维护方便

***

## 实施步骤

### 步骤 1：修改后端 API URL 构建逻辑

**文件**: `packages/api/src/routes/gemini.ts`

**修改内容**:

1. 修改 `buildApiUrl` 函数，将 `_channelKey` 参数实际使用起来
2. 当 `channelKey` 存在时，在 URL 后附加 `?channel_key={channelKey}` 查询参数

**当前代码**:

```typescript
function buildApiUrl(baseUrl: string, model: string, _channelKey: string | null): string {
    const cleanBaseUrl = baseUrl.replace(/\/$/, '');
    // 方案 A：每个赛道使用独立的 Base URL 来锁定渠道
    // 不再使用 channel 查询参数，而是通过赛道的 baseUrl 来路由到不同的渠道
    return `${cleanBaseUrl}/v1beta/models/${model}:generateContent`;
}
```

**修改后代码**:

```typescript
function buildApiUrl(baseUrl: string, model: string, channelKey: string | null): string {
    const cleanBaseUrl = baseUrl.replace(/\/$/, '');
    const baseUrlPath = `${cleanBaseUrl}/v1beta/models/${model}:generateContent`;
    
    // 如果存在渠道密钥，附加到 URL 查询参数中
    // New API 会根据 channel_key 路由到对应的渠道
    if (channelKey) {
        return `${baseUrlPath}?channel_key=${encodeURIComponent(channelKey)}`;
    }
    
    return baseUrlPath;
}
```

***

### 步骤 2：修复 contest/page.tsx 中缺失的 trackId 传递

**文件**: `apps/web/src/app/contest/page.tsx`

**问题**: 在 `handleGenerate` 函数中调用 `api.gemini.sendMessage()` 时没有传递 `trackId` 参数，导致赛道选择不生效。

**修改内容**:

1. 在 `contest/page.tsx` 中引入 `useTrack` hook
2. 获取当前选中的赛道 ID
3. 在调用 `api.gemini.sendMessage()` 时传递 `trackId`

**需要修改的代码位置**（约第 1564 行）:

```typescript
// 当前代码
const result = await api.gemini.sendMessage(
    userMessage.content,
    currentConvId,
    historyMessages
);
```

**修改后**:

```typescript
const result = await api.gemini.sendMessage(
    userMessage.content,
    currentConvId,
    historyMessages,
    undefined,  // signal
    120000,     // timeout
    selectedTrackId  // trackId
);
```

同时需要：

1. 导入 `useTrack`: `import { useTrack } from '@/lib/track-context';`
2. 在组件中获取赛道状态: `const { selectedTrackId } = useTrack();`

***

### 步骤 3：修复 chat/page.tsx 中缺失的 trackId 传递

**文件**: `apps/web/src/app/chat/page.tsx`

**问题**: 在 `handleSendMessage` 和 `handleEditSubmit` 函数中调用 `api.gemini.sendMessage()` 时没有传递 `trackId` 参数。

**修改内容**:

1. 引入 `useTrack` hook
2. 在调用 API 时传递 `trackId`

**需要修改的代码位置**（约第 133 行和第 197 行）。

***

### 步骤 4：验证 admin 后台渠道配置功能

**文件**: `apps/admin/src/app/tracks/page.tsx`

**当前状态**: 后台已经支持配置：

* `apiToken` - 赛道专用 Token

* `baseUrl` - API 基础地址

* `model` - 模型名称

* `channelKey` - 渠道密钥

* `isActive` - 启用状态

**验证项**:

1. 确认 `channelKey` 字段可以正常保存和读取
2. 确认测试功能可以正确验证配置
3. 确认保存后数据正确写入数据库

***

### 步骤 5：测试验证

**测试场景**:

1. 在 admin 后台为赛道 A 配置 `channelKey = "channel-a"`
2. 在 admin 后台为赛道 B 配置 `channelKey = "channel-b"`
3. 在前端选择赛道 A，发送请求，验证 URL 包含 `?channel_key=channel-a`
4. 在前端选择赛道 B，发送请求，验证 URL 包含 `?channel_key=channel-b`
5. 验证后端日志中 `tokenSource` 和 `channelKey` 是否正确

***

## 数据流总结

```
用户选择赛道
    ↓
前端传递 track_id 到后端（/gemini/chat 或 /gemini/chat/stream）
    ↓
后端查询 Track 表获取 channelKey、baseUrl、model、apiToken
    ↓
后端决定使用赛道 Token 还是用户 Token
    ↓
后端构建 API URL：baseUrl + model + ?channel_key=channelKey
    ↓
后端使用对应 Token 调用 New API
    ↓
New API 根据 channel_key 路由到对应渠道
```

***

## 关键文件清单

| 文件                                   | 操作 | 说明                          |
| ------------------------------------ | -- | --------------------------- |
| `packages/api/src/routes/gemini.ts`  | 修改 | buildApiUrl 函数启用 channelKey |
| `apps/web/src/app/contest/page.tsx`  | 修改 | 传递 trackId 参数               |
| `apps/web/src/app/chat/page.tsx`     | 修改 | 传递 trackId 参数               |
| `apps/admin/src/app/tracks/page.tsx` | 验证 | 确认配置功能正常                    |

***

## 注意事项

1. **channelKey 的命名**: 确保 New API 中配置的渠道密钥名称与系统中 `channelKey` 字段值一致
2. **Token 优先级**: 赛道专用 `apiToken` 优先于用户个人 Token，如果赛道配置了专用 Token，则所有该赛道的请求都使用赛道 Token
3. **Base URL 回退**: 如果赛道没有配置 `baseUrl`，则使用全局环境变量 `NEWAPI_BASE_URL`
4. **模型回退**: 如果赛道没有配置 `model`，则使用全局环境变量 `NEWAPI_MODEL`


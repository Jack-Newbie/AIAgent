# Image Contest 项目结构说明文档

## 项目概述

**Image Contest** 是一个基于 **Turborepo** 管理的全栈文生图竞赛平台。项目采用 **Monorepo** 架构，包含前端 Web 应用、管理后台、后端 API 服务以及共享的库包。

---

## 技术栈概览

| 层级 | 技术 |
|------|------|
| **Monorepo 管理** | Turborepo + pnpm workspaces |
| **前端框架** | Next.js 15 + React 18 + TypeScript |
| **后端框架** | Hono (轻量级 Web 框架) |
| **数据库** | PostgreSQL + Prisma ORM |
| **缓存** | Redis |
| **样式** | Tailwind CSS + shadcn/ui |
| **存储** | Cloudflare R2 / 阿里云 OSS / 本地存储 |
| **容器化** | Docker Compose |

---

## 目录结构

```
d:\AIAgent\
├── .claude/                    # Claude IDE 配置
├── .trae/                      # Trae IDE 配置与文档
├── apps/                       # 应用层 (Next.js 应用)
│   ├── admin/                  # 管理后台
│   └── web/                    # 用户端 Web 应用
├── packages/                   # 共享包
│   ├── api/                    # 后端 API 服务
│   ├── db/                     # 数据库 Prisma 客户端
│   └── shared/                 # 共享类型定义
├── docker-compose.yml          # Docker 编排配置
├── package.json                # 根项目配置
├── pnpm-workspace.yaml         # pnpm 工作区配置
├── turbo.json                  # Turborepo 配置
└── .nvmrc                      # Node 版本管理
```

---

## 详细目录说明

### 1. 根目录配置文件

| 文件 | 用途 |
|------|------|
| `package.json` | 根项目配置，定义全局脚本 (dev/build/lint/clean/format) |
| `pnpm-workspace.yaml` | pnpm 工作区配置，包含 `apps/*` 和 `packages/*` |
| `turbo.json` | Turborepo 管道配置，定义任务依赖和缓存策略 |
| `docker-compose.yml` | 开发环境容器编排 (PostgreSQL + Redis) |
| `.nvmrc` | Node.js 版本锁定 |
| `.gitignore` | Git 忽略规则 |

---

### 2. apps/ 应用层

#### 2.1 apps/web/ - 用户端 Web 应用

**技术栈**: Next.js 15 + Tailwind CSS 4 + shadcn/ui

| 目录/文件 | 功能描述 |
|-----------|----------|
| `src/app/` | Next.js App Router 页面 |
| `src/app/page.tsx` | 首页/竞赛页面 |
| `src/app/chat/page.tsx` | AI 聊天/文生图页面 |
| `src/app/community/page.tsx` | 社区动态页 |
| `src/app/community/publish/page.tsx` | 发布作品页 |
| `src/app/contest/page.tsx` | 竞赛详情页 |
| `src/app/login/page.tsx` | 用户登录页 |
| `src/app/register/page.tsx` | 用户注册页 |
| `src/app/profile/page.tsx` | 用户个人中心 |
| `src/app/api/[...path]/route.ts` | API 路由代理 |
| `src/app/api/gemini/chat/route.ts` | Gemini AI 聊天接口 |
| `src/app/api/community/` | 社区相关 API 路由 |
| `src/app/api/conversations/` | 对话历史 API 路由 |
| `src/components/` | React 组件 |
| `src/components/chat/` | 聊天相关组件 |
| `src/components/layout/` | 布局组件 (Header, Sidebar) |
| `src/components/skeletons/` | 骨架屏组件 |
| `src/components/ui/` | shadcn/ui 基础组件 |
| `src/lib/` | 工具库和上下文 |
| `src/lib/api.ts` | 前端 API 调用封装 |
| `src/lib/auth-context.tsx` | 用户认证上下文 |
| `src/lib/track-context.tsx` | 赛道选择上下文 |
| `src/middleware.ts` | Next.js 中间件 (路由保护) |
| `public/images/` | 静态图片资源 |

#### 2.2 apps/admin/ - 管理后台

**技术栈**: Next.js 15 + Tailwind CSS 3 + Recharts

| 目录/文件 | 功能描述 |
|-----------|----------|
| `src/app/page.tsx` | 管理后台首页/仪表盘 |
| `src/app/admins/page.tsx` | 管理员管理页 |
| `src/app/users/page.tsx` | 用户管理页 |
| `src/app/tracks/page.tsx` | 赛道管理页 |
| `src/app/text-to-image/page.tsx` | 文生图数据管理 |
| `src/app/login/page.tsx` | 管理员登录页 |
| `src/components/layout/` | 后台布局组件 |
| `src/components/ui/` | shadcn/ui 组件 |
| `src/lib/api.ts` | 后台 API 调用 |
| `src/lib/api-endpoints.ts` | API 端点定义 |
| `src/lib/auth-context.tsx` | 管理员认证上下文 |
| `src/lib/validations.ts` | 表单验证规则 |
| `src/hooks/use-toast.ts` | Toast 通知 Hook |

---

### 3. packages/ 共享包

#### 3.1 packages/api/ - 后端 API 服务

**技术栈**: Hono + Node.js + TypeScript

| 目录/文件 | 功能描述 |
|-----------|----------|
| `src/index.ts` | 服务入口，路由注册 |
| `src/config/index.ts` | 环境变量配置管理 |
| `src/routes/` | API 路由模块 |
| `src/routes/auth.ts` | 认证相关 (登录/注册/Token 刷新) |
| `src/routes/admin.ts` | 管理员管理 |
| `src/routes/user.ts` | 用户管理 |
| `src/routes/submissions.ts` | 作品提交管理 |
| `src/routes/community.ts` | 社区功能 (点赞/评论/动态) |
| `src/routes/text-to-image.ts` | 文生图服务 |
| `src/routes/conversations.ts` | 对话历史管理 |
| `src/routes/notifications.ts` | 通知系统 |
| `src/routes/upload.ts` | 文件上传 |
| `src/routes/search.ts` | 搜索功能 |
| `src/routes/recommendations.ts` | 推荐系统 |
| `src/routes/analytics.ts` | 数据分析 |
| `src/utils/` | 工具函数 |
| `src/utils/jwt.ts` | JWT Token 处理 |
| `src/utils/encryption.ts` | 加密工具 |
| `src/utils/redis.ts` | Redis 客户端 |
| `src/utils/storage/` | 存储适配器 (R2/OSS/Local) |
| `src/utils/email.ts` | 邮件服务 |
| `src/types/hono.d.ts` | Hono 类型扩展 |

#### 3.2 packages/db/ - 数据库层

**技术栈**: Prisma + PostgreSQL

| 目录/文件 | 功能描述 |
|-----------|----------|
| `prisma/schema.prisma` | 数据库模型定义 |
| `prisma/migrations/` | 数据库迁移文件 |
| `prisma/seed.ts` | 数据库种子数据 |
| `prisma/seed-admin.ts` | 管理员种子数据 |
| `prisma/cleanup-tracks.ts` | 赛道清理脚本 |
| `src/index.ts` | Prisma Client 导出 |

**核心数据模型**:
- `User` - 用户表
- `Admin` - 管理员表
- `Contest` - 竞赛表
- `Track` - 赛道表
- `Submission` - 作品提交表
- `Like` - 点赞表
- `Comment` - 评论表
- `Notification` - 通知表
- `TextToImageData` - 文生图数据表
- `Conversation` - 对话表
- `Message` - 消息表

#### 3.3 packages/shared/ - 共享类型

| 文件 | 功能描述 |
|------|----------|
| `src/index.ts` | 共享 TypeScript 类型定义 |

---

### 4. .trae/documents/ - 项目文档

| 文件 | 描述 |
|------|------|
| `new-api-track-channel-plan.md` | New API 赛道渠道方案 |
| `图片编辑功能实现计划.md` | 图片编辑功能计划 |
| `文生图上下文记忆方案.md` | 文生图上下文记忆方案 |

---

## 组件关系图

```
┌─────────────────────────────────────────────────────────────────────┐
│                         Image Contest 架构                          │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────┐    ┌─────────────────┐
│   apps/web      │    │   apps/admin    │
│   (用户端)       │    │   (管理后台)     │
│   Port: 3000    │    │   Port: 3001    │
└────────┬────────┘    └────────┬────────┘
         │                      │
         └──────────┬───────────┘
                    │
              ┌─────▼─────┐
              │  API 代理  │
              │ [...path] │
              └─────┬─────┘
                    │
         ┌──────────┼──────────┐
         │          │          │
    ┌────▼────┐ ┌───▼───┐ ┌───▼────┐
    │/api/auth│ │/api/  │ │/api/   │
    │/api/gemini community│ │conversations│
    └────┬────┘ └───┬───┘ └───┬────┘
         │          │          │
         └──────────┼──────────┘
                    │
         ┌──────────▼──────────┐
         │   packages/api      │
         │   (Hono Server)     │
         │     Port: 4000      │
         └──────────┬──────────┘
                    │
         ┌──────────┼──────────┐
         │          │          │
    ┌────▼────┐ ┌───▼───┐ ┌───▼────┐
    │packages/│ │Redis  │ │Storage │
    │   db    │ │       │ │(R2/OSS)│
    │(Prisma) │ │       │ │        │
    └────┬────┘ └───┬───┘ └───┬────┘
         │          │          │
         └──────────┼──────────┘
                    │
            ┌───────▼───────┐
            │  PostgreSQL   │
            │   Port: 5432  │
            └───────────────┘
```

---

## 数据流向

```
1. 用户认证流程:
   用户 → web → API代理 → packages/api → packages/db → PostgreSQL
   
2. 文生图流程:
   用户输入 → Gemini API → 生成图片 → 保存到 Storage → 保存记录到 DB
   
3. 社区互动流程:
   用户操作 → web → API代理 → packages/api → Redis(缓存) → PostgreSQL
   
4. 管理后台操作:
   管理员 → admin → API代理 → packages/api → packages/db
```

---

## 开发命令

```bash
# 安装依赖
pnpm install

# 启动开发环境 (所有服务)
pnpm dev

# 构建项目
pnpm build

# 代码检查
pnpm lint

# 数据库迁移
cd packages/db && npx prisma migrate dev

# 启动 Docker 服务
docker-compose up -d
```

---

## 端口分配

| 服务 | 端口 | 描述 |
|------|------|------|
| web | 3000 | 用户端 Web 应用 |
| admin | 3001 | 管理后台 |
| api | 4000 | 后端 API 服务 |
| PostgreSQL | 5432 | 数据库 |
| Redis | 6379 | 缓存服务 |

---

## 关键特性

1. **多租户赛道系统** - 支持多个竞赛和赛道配置
2. **AI 文生图集成** - 集成 Gemini API 实现智能图片生成
3. **对话历史管理** - 支持多轮对话和上下文记忆
4. **社区互动** - 点赞、评论、动态流
5. **通知系统** - 实时通知推送
6. **多渠道存储** - 支持 R2、OSS、本地存储
7. **管理员权限** - 超级管理员和普通管理员分级

---

*文档生成时间: 2026-04-28*

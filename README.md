# Image Contest - AI 文生图竞赛平台

一个基于 Next.js + Hono + Prisma 构建的全栈文生图竞赛平台，支持多赛道竞赛、社区互动、AI 对话生成图片等功能。

## 功能特性

- **多赛道竞赛系统** - 支持创建多个竞赛和赛道，每个赛道可配置不同的 AI 模型
- **AI 文生图** - 集成 Gemini API，支持多轮对话生成图片
- **社区互动** - 点赞、评论、作品发布、动态流
- **对话历史** - 保存和管理用户的 AI 对话记录
- **通知系统** - 实时通知推送
- **管理后台** - 完整的竞赛、用户、内容管理功能
- **多渠道存储** - 支持本地、Cloudflare R2、阿里云 OSS

## 技术栈

| 层级 | 技术 |
|------|------|
| **Monorepo** | Turborepo + pnpm workspaces |
| **前端** | Next.js 15 + React 18 + TypeScript + Tailwind CSS |
| **后端** | Hono (Node.js) |
| **数据库** | PostgreSQL + Prisma ORM |
| **缓存** | Redis |
| **UI 组件** | shadcn/ui + Radix UI |
| **存储** | Cloudflare R2 / 阿里云 OSS / 本地 |

## 前置要求

- **Node.js** >= 20 (推荐使用 [nvm](https://github.com/nvm-sh/nvm) 管理)
- **pnpm** >= 9
- **Docker** & **Docker Compose** (用于运行 PostgreSQL 和 Redis)
- **Git**

## 快速开始

### 1. 克隆项目

```bash
git clone <你的仓库地址>
cd image-contest
```

### 2. 安装依赖

```bash
pnpm install
```

### 3. 配置环境变量

```bash
# 复制环境变量模板
cp .env.example .env

# 编辑 .env 文件，填写必要的配置
```

### 4. 启动数据库服务

```bash
# 使用 Docker 启动 PostgreSQL 和 Redis
pnpm docker:up
```

### 5. 初始化数据库

```bash
# 生成 Prisma Client
pnpm db:generate

# 运行数据库迁移
pnpm db:migrate

# 填充种子数据（创建默认管理员和竞赛数据）
pnpm db:seed
```

### 6. 启动开发服务器

```bash
# 启动所有服务（web, admin, api）
pnpm dev
```

服务启动后：
- **用户端**: http://localhost:3000
- **管理后台**: http://localhost:3001
- **API 服务**: http://localhost:4000

### 7. 登录管理后台

使用种子数据创建的默认管理员账号：
- **邮箱**: admin@example.com
- **密码**: admin123

> ⚠️ 生产环境请务必修改默认密码！

## 详细安装指南

### 环境变量说明

| 变量名 | 必填 | 说明 |
|--------|------|------|
| `DATABASE_URL` | ✅ | PostgreSQL 连接字符串 |
| `REDIS_URL` | ✅ | Redis 连接字符串 |
| `JWT_SECRET` | ✅ | JWT 签名密钥（≥32字符） |
| `REFRESH_SECRET` | ✅ | Token 刷新密钥（≥32字符） |
| `ENCRYPTION_KEY` | ✅ | 数据加密密钥（64字符） |
| `NEXT_PUBLIC_API_URL` | ✅ | API 服务地址 |
| `NEWAPI_BASE_URL` | ✅ | Gemini API 中转地址 |
| `STORAGE_PROVIDER` | ❌ | 存储方式：local/r2/oss |
| `R2_*` | ❌ | Cloudflare R2 配置 |
| `OSS_*` | ❌ | 阿里云 OSS 配置 |

### 常用命令

```bash
# 开发
pnpm dev              # 启动所有服务
pnpm dev --filter web # 只启动用户端
pnpm dev --filter api # 只启动 API 服务

# 数据库
pnpm db:generate      # 生成 Prisma Client
pnpm db:migrate       # 运行数据库迁移
pnpm db:seed          # 填充种子数据
pnpm db:studio        # 打开 Prisma Studio
pnpm db:reset         # 重置数据库（谨慎使用）

# Docker
pnpm docker:up        # 启动数据库容器
pnpm docker:down      # 停止数据库容器
pnpm docker:logs      # 查看容器日志

# 构建
pnpm build            # 构建所有项目
pnpm lint             # 运行代码检查
pnpm clean            # 清理构建产物
```

## 项目结构

```
image-contest/
├── apps/
│   ├── web/           # 用户端 Next.js 应用 (Port: 3000)
│   └── admin/         # 管理后台 Next.js 应用 (Port: 3001)
├── packages/
│   ├── api/           # Hono API 服务 (Port: 4000)
│   ├── db/            # Prisma 数据库配置
│   └── shared/        # 共享类型定义
├── docker-compose.yml # Docker 编排配置
├── package.json       # 根项目配置
├── turbo.json         # Turborepo 配置
└── .env.example       # 环境变量模板
```

## 端口说明

| 服务 | 端口 | 描述 |
|------|------|------|
| web | 3000 | 用户端 Web 应用 |
| admin | 3001 | 管理后台 |
| api | 4000 | 后端 API 服务 |
| postgres | 5432 | PostgreSQL 数据库 |
| redis | 6379 | Redis 缓存 |

## 常见问题

### Q: 启动时提示 "DATABASE_URL" 未设置
确保已创建 `.env` 文件并正确配置了数据库连接字符串。

### Q: 数据库连接失败
检查 Docker 容器是否正常运行：
```bash
docker-compose ps
```

### Q: Prisma Client 未生成
运行：
```bash
pnpm db:generate
```

### Q: 如何修改默认管理员密码
```bash
cd packages/db
npx tsx prisma/update-admin-password.ts
```

### Q: 如何添加新的管理员
```bash
cd packages/db
npx tsx prisma/create-admin.ts
```

## 部署

### 生产环境部署要点

1. **环境变量**: 使用强密码和密钥
2. **数据库**: 使用托管数据库服务
3. **存储**: 配置 R2 或 OSS 存储
4. **SSL**: 启用 HTTPS
5. **监控**: 配置日志和监控

## 贡献指南

1. Fork 本仓库
2. 创建特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 创建 Pull Request

## 许可证

[MIT](LICENSE)

## 支持

如有问题，请提交 [Issue](https://github.com/your-repo/issues) 或联系维护者。

---

**Happy Coding! 🎨**

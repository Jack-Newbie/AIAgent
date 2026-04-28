#!/bin/bash

# Image Contest 快速设置脚本 (Linux/Mac)
# 使用方法: chmod +x scripts/setup.sh && ./scripts/setup.sh

set -e

echo -e "\033[36m🚀 Image Contest 快速设置脚本\033[0m"
echo -e "\033[36m================================\033[0m"
echo ""

# 检查 Node.js 版本
echo -e "\033[33m📦 检查 Node.js 版本...\033[0m"
NODE_VERSION=$(node --version)
REQUIRED_VERSION="v20"

if [ "$(printf '%s\n' "$REQUIRED_VERSION" "$NODE_VERSION" | sort -V | head -n1)" != "$REQUIRED_VERSION" ]; then
    echo -e "\033[31m❌ 错误: Node.js 版本过低 ($NODE_VERSION)，需要 >= 20\033[0m"
    echo -e "\033[31m请安装 Node.js 20+ : https://nodejs.org/\033[0m"
    exit 1
fi
echo -e "\033[32m✅ Node.js 版本: $NODE_VERSION\033[0m"

# 检查 pnpm
echo -e "\033[33m📦 检查 pnpm...\033[0m"
if ! command -v pnpm &> /dev/null; then
    echo -e "\033[33m⚠️ 未检测到 pnpm，正在安装...\033[0m"
    npm install -g pnpm
    echo -e "\033[32m✅ pnpm 安装完成\033[0m"
else
    PNPM_VERSION=$(pnpm --version)
    echo -e "\033[32m✅ pnpm 版本: $PNPM_VERSION\033[0m"
fi

# 检查 Docker
echo -e "\033[33m🐳 检查 Docker...\033[0m"
if command -v docker &> /dev/null; then
    DOCKER_VERSION=$(docker --version)
    echo -e "\033[32m✅ Docker 已安装: $DOCKER_VERSION\033[0m"
else
    echo -e "\033[33m⚠️ 警告: 未检测到 Docker，请手动安装: https://docs.docker.com/get-docker/\033[0m"
fi

# 安装依赖
echo ""
echo -e "\033[33m📥 安装项目依赖...\033[0m"
pnpm install
if [ $? -ne 0 ]; then
    echo -e "\033[31m❌ 依赖安装失败\033[0m"
    exit 1
fi
echo -e "\033[32m✅ 依赖安装完成\033[0m"

# 复制环境变量文件
echo ""
echo -e "\033[33m⚙️ 配置环境变量...\033[0m"
if [ ! -f ".env" ]; then
    cp .env.example .env
    echo -e "\033[32m✅ 已创建 .env 文件，请根据实际需要修改配置\033[0m"
else
    echo -e "\033[32m✅ .env 文件已存在，跳过创建\033[0m"
fi

# 复制 API 环境变量
if [ ! -f "packages/api/.env" ]; then
    cp .env packages/api/.env
    echo -e "\033[32m✅ 已创建 packages/api/.env 文件\033[0m"
fi

# 启动 Docker 服务
echo ""
echo -e "\033[33m🐳 启动 Docker 服务 (PostgreSQL + Redis)...\033[0m"
docker-compose up -d
if [ $? -ne 0 ]; then
    echo -e "\033[31m❌ Docker 启动失败，请检查 Docker 是否正常运行\033[0m"
    exit 1
fi

# 等待数据库就绪
echo -e "\033[33m⏳ 等待数据库就绪...\033[0m"
sleep 5

# 生成 Prisma Client
echo ""
echo -e "\033[33m🔄 生成 Prisma Client...\033[0m"
pnpm db:generate
if [ $? -ne 0 ]; then
    echo -e "\033[31m❌ Prisma Client 生成失败\033[0m"
    exit 1
fi
echo -e "\033[32m✅ Prisma Client 生成完成\033[0m"

# 运行数据库迁移
echo ""
echo -e "\033[33m🔄 运行数据库迁移...\033[0m"
pnpm db:migrate
if [ $? -ne 0 ]; then
    echo -e "\033[31m❌ 数据库迁移失败\033[0m"
    exit 1
fi
echo -e "\033[32m✅ 数据库迁移完成\033[0m"

# 填充种子数据
echo ""
echo -e "\033[33m🌱 填充种子数据...\033[0m"
pnpm db:seed
if [ $? -ne 0 ]; then
    echo -e "\033[33m⚠️ 种子数据填充可能失败，但您可以继续\033[0m"
else
    echo -e "\033[32m✅ 种子数据填充完成\033[0m"
fi

echo ""
echo -e "\033[36m================================\033[0m"
echo -e "\033[32m🎉 设置完成!\033[0m"
echo ""
echo -e "\033[36m现在可以运行以下命令启动开发服务器:\033[0m"
echo -e "  \033[37mpnpm dev\033[0m"
echo ""
echo -e "\033[36m服务地址:\033[0m"
echo -e "  - 用户端: http://localhost:3000"
echo -e "  - 管理后台: http://localhost:3001"
echo -e "  - API: http://localhost:4000"
echo ""
echo -e "\033[36m默认管理员账号:\033[0m"
echo -e "  邮箱: admin@example.com"
echo -e "  密码: admin123"
echo ""
echo -e "\033[31m⚠️  生产环境请务必修改默认密码!\033[0m"

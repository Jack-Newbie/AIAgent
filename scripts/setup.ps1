# Image Contest 快速设置脚本 (Windows)
# 使用方法: .\scripts\setup.ps1

$ErrorActionPreference = "Stop"

Write-Host "🚀 Image Contest 快速设置脚本" -ForegroundColor Cyan
Write-Host "================================" -ForegroundColor Cyan
Write-Host ""

# 检查 Node.js 版本
Write-Host "📦 检查 Node.js 版本..." -ForegroundColor Yellow
$nodeVersion = node --version
$requiredVersion = "v20"

if ($nodeVersion -lt $requiredVersion) {
    Write-Host "❌ 错误: Node.js 版本过低 ($nodeVersion)，需要 >= 20" -ForegroundColor Red
    Write-Host "请安装 Node.js 20+ : https://nodejs.org/" -ForegroundColor Red
    exit 1
}
Write-Host "✅ Node.js 版本: $nodeVersion" -ForegroundColor Green

# 检查 pnpm
Write-Host "📦 检查 pnpm..." -ForegroundColor Yellow
try {
    $pnpmVersion = pnpm --version
    Write-Host "✅ pnpm 版本: $pnpmVersion" -ForegroundColor Green
} catch {
    Write-Host "⚠️ 未检测到 pnpm，正在安装..." -ForegroundColor Yellow
    npm install -g pnpm
    Write-Host "✅ pnpm 安装完成" -ForegroundColor Green
}

# 检查 Docker
Write-Host "🐳 检查 Docker..." -ForegroundColor Yellow
try {
    $dockerVersion = docker --version
    Write-Host "✅ Docker 已安装: $dockerVersion" -ForegroundColor Green
} catch {
    Write-Host "⚠️ 警告: 未检测到 Docker，请手动安装: https://docs.docker.com/get-docker/" -ForegroundColor Yellow
}

# 安装依赖
Write-Host ""
Write-Host "📥 安装项目依赖..." -ForegroundColor Yellow
pnpm install
if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ 依赖安装失败" -ForegroundColor Red
    exit 1
}
Write-Host "✅ 依赖安装完成" -ForegroundColor Green

# 复制环境变量文件
Write-Host ""
Write-Host "⚙️ 配置环境变量..." -ForegroundColor Yellow
if (-not (Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
    Write-Host "✅ 已创建 .env 文件，请根据实际需要修改配置" -ForegroundColor Green
} else {
    Write-Host "✅ .env 文件已存在，跳过创建" -ForegroundColor Green
}

# 复制 API 环境变量
if (-not (Test-Path "packages/api/.env")) {
    Copy-Item ".env" "packages/api/.env"
    Write-Host "✅ 已创建 packages/api/.env 文件" -ForegroundColor Green
}

# 启动 Docker 服务
Write-Host ""
Write-Host "🐳 启动 Docker 服务 (PostgreSQL + Redis)..." -ForegroundColor Yellow
docker-compose up -d
if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Docker 启动失败，请检查 Docker 是否正常运行" -ForegroundColor Red
    exit 1
}

# 等待数据库就绪
Write-Host "⏳ 等待数据库就绪..." -ForegroundColor Yellow
Start-Sleep -Seconds 5

# 生成 Prisma Client
Write-Host ""
Write-Host "🔄 生成 Prisma Client..." -ForegroundColor Yellow
pnpm db:generate
if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Prisma Client 生成失败" -ForegroundColor Red
    exit 1
}
Write-Host "✅ Prisma Client 生成完成" -ForegroundColor Green

# 运行数据库迁移
Write-Host ""
Write-Host "🔄 运行数据库迁移..." -ForegroundColor Yellow
pnpm db:migrate
if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ 数据库迁移失败" -ForegroundColor Red
    exit 1
}
Write-Host "✅ 数据库迁移完成" -ForegroundColor Green

# 填充种子数据
Write-Host ""
Write-Host "🌱 填充种子数据..." -ForegroundColor Yellow
pnpm db:seed
if ($LASTEXITCODE -ne 0) {
    Write-Host "⚠️ 种子数据填充可能失败，但您可以继续" -ForegroundColor Yellow
} else {
    Write-Host "✅ 种子数据填充完成" -ForegroundColor Green
}

Write-Host ""
Write-Host "================================" -ForegroundColor Cyan
Write-Host "🎉 设置完成!" -ForegroundColor Green
Write-Host ""
Write-Host "现在可以运行以下命令启动开发服务器:" -ForegroundColor Cyan
Write-Host "  pnpm dev" -ForegroundColor White
Write-Host ""
Write-Host "服务地址:" -ForegroundColor Cyan
Write-Host "  - 用户端: http://localhost:3000" -ForegroundColor White
Write-Host "  - 管理后台: http://localhost:3001" -ForegroundColor White
Write-Host "  - API: http://localhost:4000" -ForegroundColor White
Write-Host ""
Write-Host "默认管理员账号:" -ForegroundColor Cyan
Write-Host "  邮箱: admin@example.com" -ForegroundColor White
Write-Host "  密码: admin123" -ForegroundColor White
Write-Host ""
Write-Host "⚠️  生产环境请务必修改默认密码!" -ForegroundColor Red

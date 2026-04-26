/*
  Warnings:

  - Added the required column `updatedAt` to the `Track` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Conversation" ADD COLUMN     "trackId" TEXT;

-- AlterTable: 分步添加列，先添加可为空的列
ALTER TABLE "Track" ADD COLUMN     "baseUrl" TEXT,
ADD COLUMN     "channelKey" TEXT,
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "model" TEXT;

-- 先添加 updatedAt 列，允许为空
ALTER TABLE "Track" ADD COLUMN     "updatedAt" TIMESTAMP(3);

-- 为现有数据设置 updatedAt 值
UPDATE "Track" SET "updatedAt" = CURRENT_TIMESTAMP;

-- 修改 updatedAt 列为非空
ALTER TABLE "Track" ALTER COLUMN "updatedAt" SET NOT NULL;

-- CreateIndex
CREATE INDEX "Conversation_trackId_idx" ON "Conversation"("trackId");

-- AddForeignKey
ALTER TABLE "Submission" ADD CONSTRAINT "Submission_trackId_fkey" FOREIGN KEY ("trackId") REFERENCES "Track"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_trackId_fkey" FOREIGN KEY ("trackId") REFERENCES "Track"("id") ON DELETE SET NULL ON UPDATE CASCADE;

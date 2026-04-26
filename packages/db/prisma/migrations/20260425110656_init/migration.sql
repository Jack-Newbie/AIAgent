-- AlterTable
ALTER TABLE "TextToImageData" ADD COLUMN     "conversationId" TEXT,
ADD COLUMN     "firstImageUrl" TEXT;

-- CreateIndex
CREATE INDEX "TextToImageData_conversationId_idx" ON "TextToImageData"("conversationId");

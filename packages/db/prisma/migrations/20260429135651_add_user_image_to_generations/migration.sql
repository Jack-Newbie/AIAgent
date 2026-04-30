/*
  Warnings:

  - Made the column `conversationId` on table `TextToImageData` required. This step will fail if there are existing NULL values in that column.
  - Made the column `generations` on table `TextToImageData` required. This step will fail if there are existing NULL values in that column.
  - Made the column `generationCount` on table `TextToImageData` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "TextToImageData" ALTER COLUMN "conversationId" SET NOT NULL,
ALTER COLUMN "generations" SET NOT NULL,
ALTER COLUMN "generations" DROP DEFAULT,
ALTER COLUMN "generationCount" SET NOT NULL;

-- AddForeignKey
ALTER TABLE "TextToImageData" ADD CONSTRAINT "TextToImageData_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RenameIndex
ALTER INDEX "TextToImageData_conversationId_unique" RENAME TO "TextToImageData_conversationId_key";

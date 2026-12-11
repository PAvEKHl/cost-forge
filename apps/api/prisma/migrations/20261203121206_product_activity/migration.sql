-- AlterTable
ALTER TABLE "expenses" ADD COLUMN     "expiresAt" TIMESTAMP(3),
ADD COLUMN     "hideAfterDays" INTEGER;

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "defaultHideDays" INTEGER,
ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'asset',
ADD COLUMN     "periodDays" INTEGER;

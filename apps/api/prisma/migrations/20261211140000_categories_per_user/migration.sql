-- DropIndex
DROP INDEX "categories_name_key";

-- AlterTable
ALTER TABLE "categories" ADD COLUMN     "userId" INTEGER;

-- Существующие категории, на которые ссылается ровно один посетитель (и никто «системный»), становятся его личными.
-- Демо-категории и всё, чем пользуются несколько человек (или никто), остаются встроенными (userId = NULL).
UPDATE "categories" c SET "userId" = s.uid
FROM (
  SELECT cid, MIN(uid) AS uid FROM (
    SELECT "categoryId" AS cid, "userId" AS uid FROM "products" WHERE "categoryId" IS NOT NULL
    UNION ALL
    SELECT "categoryId" AS cid, "userId" AS uid FROM "expenses" WHERE "categoryId" IS NOT NULL
  ) t
  GROUP BY cid
  HAVING COUNT(DISTINCT uid) = 1 AND COUNT(*) = COUNT(uid)
) s
WHERE c.id = s.cid AND c.name NOT IN ('Электроника', 'Продукты', 'Транспорт', 'Железо', 'Софт и подписки', 'Быт');

-- CreateIndex
CREATE UNIQUE INDEX "categories_userId_name_key" ON "categories"("userId", "name");

-- AddForeignKey
ALTER TABLE "categories" ADD CONSTRAINT "categories_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

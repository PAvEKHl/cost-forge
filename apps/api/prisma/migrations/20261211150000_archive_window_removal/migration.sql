-- AlterTable
ALTER TABLE "products" ADD COLUMN     "hiddenManually" BOOLEAN NOT NULL DEFAULT false;

-- Ручное скрытие раньше = hideAfterDays 0 на последней трате: переносим в флаг
UPDATE "products" p SET "hiddenManually" = true, "archivedAt" = COALESCE(p."archivedAt", le."date")
FROM (
  SELECT DISTINCT ON ("productId") "productId", "date", "hideAfterDays"
  FROM "expenses" WHERE "productId" IS NOT NULL
  ORDER BY "productId", "date" DESC
) le
WHERE le."productId" = p.id AND le."hideAfterDays" = 0;

-- Данные до обязательного «Активно до»: у каждой траты продукта срок = дата покупки + 30 дней...
UPDATE "expenses" SET "expiresAt" = "date" + interval '30 days' WHERE "productId" IS NOT NULL AND "expiresAt" IS NULL;

-- ...а у каждого продукта срок = срок последней траты, иначе сегодня + 30 дней (никаких «активно до: —»)
UPDATE "products" p SET "expiresAt" = COALESCE(
  (SELECT e."expiresAt" FROM "expenses" e WHERE e."productId" = p.id AND e."expiresAt" IS NOT NULL ORDER BY e."date" DESC LIMIT 1),
  now() + interval '30 days'
) WHERE p."expiresAt" IS NULL;

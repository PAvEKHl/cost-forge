-- Курсы валют на момент записи (единиц валюты за 1 ₽): сумма больше не меняется вместе с курсом.
ALTER TABLE "products" ADD COLUMN "rates" JSONB;
ALTER TABLE "expenses" ADD COLUMN "rates" JSONB;

-- Старые записи: закрепляем курс НБ РБ на 2026-12-14 — показанные суммы остаются прежними.
UPDATE "products" SET "rates" = '{"RUB":1,"BYN":0.036687,"USD":0.01213154326907179,"EUR":0.011194958957614964}';
UPDATE "expenses" SET "rates" = '{"RUB":1,"BYN":0.036687,"USD":0.01213154326907179,"EUR":0.011194958957614964}';

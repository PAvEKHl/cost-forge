# COST//FORGE — киберпанк-трекер затрат

Next.js (web) + NestJS (api) + Prisma + PostgreSQL (docker).

> ⚠️ **Про путь.** Раньше проект жил в папке с бэктиком в имени — Next.js (SWC) там не собирался,
> и для запуска использовался виртуальный диск (`subst X: …`). Сейчас проект лежит в
> `O:\пустая\cost-tracker` — бэктиков в пути нет, виртуальный диск не нужен.
> Единственная особенность пути — кириллица: из-за неё NestJS может не прочитать `.env`,
> поэтому для API есть `start-api.ps1`, задающий переменные окружения явно (см. ниже).

## Стек
- **Frontend**: Next.js 14 (App Router), Tailwind, кастомные SVG-графики с неон-glow.
- **Backend**: NestJS, REST `/api/*`, class-validator.
- **DB**: PostgreSQL 16 в docker-compose (порт хоста **5434**), Prisma ORM, сид-данные.
- **Темы**: 4 встроенные + создание своих тем (цвета хранятся в БД, применяются через CSS-переменные).
- **Валюты**: база хранения — ₽; отображение в BYN/USD/EUR по курсу НБ РБ (резерв — er-api, затем встроенные курсы).

## Быстрый старт
```bash
npm run install:all     # зависимости api + web
npm run db:up           # поднять Postgres (порт 5434) + бэкап-контейнер
npm run prisma:generate
npm run prisma:migrate  # создать схему
npm run prisma:seed     # демо-данные: категории, продукты, траты, темы
npm run dev:api         # NestJS на http://localhost:4000
npm run dev:web         # Next на http://localhost:3000
```

Либо готовыми скриптами (они же обходят кириллицу в пути для API):
```powershell
powershell -File start-api.ps1   # API + лог в api-dev.log
powershell -File start-web.ps1   # web + лог в web-dev.log
```

## Структура
```
apps/
  api/    NestJS + Prisma (products, expenses, categories, stats, themes,
          visitors/CRM, rates, errors, admin, demo)
  web/    Next.js (дашборд, продукты, траты, темы + админ-консоль /admin)
scripts/ backup.ps1 / restore.ps1
backups/ дампы БД (авто каждый час + ручные)
```

## Доступ и безопасность
- Пользователи — анонимные посетители: `clientId` из localStorage уходит в заголовке `X-Client-Id`.
- Правка/удаление траты и продукта доступны только владельцу строки (чужие отвечают 404).
- Админ-эндпоинты `/api/admin/*` (CRM, демо-данные, полная очистка) закрыты ключом:
  `ADMIN_KEY` в `apps/api/.env` (по умолчанию `costforge`), клиент отправляет его
  в заголовке `X-Admin-Key`; при первом входе на `/admin` появляется форма ввода ключа.

## Данные и бэкапы
- Данные живут в Docker-томе `costforge_pgdata` — перезапуск контейнера, пересборка и правки кода данные **не затирают**.
- Контейнер `costforge-backup` каждый час делает `pg_dump` в `./backups/auto_*.dump` (хранится 30 последних).
- Ручной бэкап: `npm run db:backup` → `backups/manual_<дата>.dump`
- Восстановление (затирает текущие данные, спросит подтверждение):
  ```bash
  npm run db:restore -- backups/auto_20261203_080000.dump
  ```
- Схема меняется только миграциями Prisma (`npm run prisma:migrate`) — они аддитивные, данные сохраняются.

## API (кратко)
- `GET/POST /api/products`, `GET /api/products/active` (ACTIVE NOW), `PATCH/DELETE /api/products/:id`
- `GET/POST /api/categories`, `PATCH/DELETE /api/categories/:id`
- `GET/POST /api/expenses`, `PATCH/DELETE /api/expenses/:id`, фильтры `?days=&categoryId=&search=&minTotal=&maxTotal=`
- `POST /api/expenses/:id/product` — вынести трату в продукты (создать продукт из траты и привязать её)
- `GET /api/stats/summary?days=30` — итоги, по категориям, по дням, топ продуктов, прогноз месяца
- `GET /api/stats/heatmap?days=112` — тепловая карта
- `GET/POST /api/themes`, `PATCH/DELETE /api/themes/:id`
- `POST /api/visitors` — регистрация посетителя, `GET /api/visitors/crm[...]`
- `GET /api/rates` — курсы валют (НБ РБ → er-api → резерв)
- `GET/POST/DELETE /api/errors` — журнал ошибок клиента
- `POST /api/demo-data`, `DELETE /api/my-data` — демо-данные текущего посетителя
- `/api/admin/*` — обзор, CRM, демо-сид, очистка (требуют `X-Admin-Key`)

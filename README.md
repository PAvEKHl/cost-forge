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
- **Темы**: 5 встроенных + создание своих тем (цвета хранятся в БД, применяются через CSS-переменные).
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
scripts/ backup.ps1 / restore.ps1, probe-adaption.ts, eval-quality.ts, fixtures/ (синтетические чеки)
docs/    GRA-16-spec.md, eval-metrics.json, probe-results.json
backups/ дампы БД (авто каждый час + ручные)
```

## Доступ и безопасность
- Пользователи — анонимные посетители: `clientId` из localStorage уходит в заголовке `X-Client-Id`.
- Правка/удаление траты и продукта доступны только владельцу строки (чужие отвечают 404).
- Админ-эндпоинты `/api/admin/*` (CRM, демо-данные, полная очистка) закрыты ключом:
  `ADMIN_KEY` в `apps/api/.env` (в dev без него действует `kiknog456`; в production ключ обязателен,
  без него админка закрыта), клиент отправляет его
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

## Интеграция Adaption Labs

FORGE//AI ходит в [Adaption Labs](https://adaptionlabs.ai) через OpenAI-совместимый `POST {ADAPTIONLABS_BASE_URL}/chat/completions`
(`Authorization: Bearer <ключ>`). Ключ и параметры задаются **только в окружении API**: `apps/api/.env` локально, Render в проде.
На фронтенд ключ не попадает, это проверено поиском по `.next/static` после сборки.

| Переменная | Значение по умолчанию | Назначение |
|---|---|---|
| `ADAPTIONLABS_API_KEY` | — (обязательна) | ключ `pt_live_…`; без него `/api/ai/chat` отвечает 503 |
| `ADAPTIONLABS_BASE_URL` | `https://api.prod.adaptionlabs.ai/api/v1` | базовый URL API |
| `ADAPTIONLABS_MODEL` | `gemma-4-31b-it` | текстовые команды |
| `ADAPTIONLABS_VISION_MODEL` | = `ADAPTIONLABS_MODEL` | фото чеков (модель должна принимать изображения) |

**Модель:** `gemma-4-31b-it` для текста и для фото чеков. `GET /models` у этого ключа возвращает 9 моделей.
Вызов идёт с `temperature: 0.1`, `max_tokens: 4000`. Ответ — строгий JSON-план `{reply, add, delete}`, все записи и
удаления в БД выполняет бэкенд (см. [docs/GRA-16-spec.md](docs/GRA-16-spec.md#12-adaption-labs-через-строгий-json-план-а-не-через-нативный-tool-calling)).

### Реальные задержки

Источник — `node scripts/probe-adaption.ts`: прямые вызовы апстрима, 11.12.2026, два сохранённых прогона в `docs/probe-results.json`.

| Вызов | n | avg | p50 | p95 / max |
|---|---|---|---|---|
| Текст, короткий JSON-ответ | 10 | 705 мс | 460 мс | 1766 мс |
| Vision, синтетический чек 400×334 PNG (успешные) | 3 | 695 мс | 618 мс | 936 мс |
| Vision, зависшие до клиентского таймаута 90 с | 1 из 4 | — | — | 90 000 мс |

End-to-end через наш API (`scripts/eval-quality.ts`, 45 вызовов, промпт с контекстом последних трат):
текст — avg 1429 / p95 3118 мс, чеки — avg 4039 / p95 5511 мс. Таблица качества — в
[docs/GRA-16-spec.md → Metrics](docs/GRA-16-spec.md#3-metrics--реальные-замеры-шаг-4).

### Формат ошибок апстрима

Тело ответа в стиле OpenAI: `{"error": {"message", "type", "code", "param"}}`. Что наблюдали в пробе:

| Ситуация | HTTP | `type` / `code` |
|---|---|---|
| Неверный ключ | 403 | `permission_error` / `permission_denied` |
| Неизвестная модель | 404 | `not_found_error` / `model_not_found` (`param: "model"`) |
| Битые данные изображения | 400 | `invalid_request_error` / `invalid_request` — **либо** разрыв соединения через ~19 с (`UND_ERR_SOCKET other side closed`), 2 из 3 попыток |

Как наш API отдаёт это клиенту:
- **502** — сетевой сбой, таймаут, не-2xx или пустой/битый ответ апстрима. Сообщение «AI-сервис недоступен…»
  или «AI-сервис ответил <код>»; для 400/404 добавляется подсказка проверить `ADAPTIONLABS_MODEL`.
- **503** — ключ не задан.
- **429** — больше 20 запросов в минуту с одного посетителя.
- **400** — изображение не PNG/JPEG/WEBP.
- **413** — тело больше 15 МБ.

Подробности апстрима пишутся только в лог API, с обрезкой до 500 символов.

### Ограничения

- **Таймаут 90 с** на вызов апстрима. Из-за редких зависаний vision-запроса пользователь может ждать до 90 с, затем увидит 502.
  Повторов на бэкенде нет.
- **Проверка изображения поверхностная:** только префикс data URL. Битые байты с корректным префиксом уходят в апстрим,
  и тот может оборвать соединение примерно через 19 с.
- **Фото внутри JSON в base64:** лимит тела 15 МБ; клиент ужимает фото до 1600 px (JPEG 0.85), изображения в истории чата не хранятся.
- **Rate limit в памяти процесса** (20/мин на `X-Client-Id`) — не переживает рестарт и не делится между инстансами.
- **Контекст модели:** последние 40 трат посетителя и до 16 реплик диалога. Вопросы о более старых тратах ассистент не видит.
- **Без нативного tool-calling:** если модель вернёт не-JSON, ответ показывается как текст, и действия не выполняются.

### Проверка

```powershell
node scripts/probe-adaption.ts                       # проба апстрима (читает apps/api/.env, ключ не печатается)
$env:EVAL_REPEAT=3; node scripts/eval-quality.ts   # 15 сценариев × 3 против http://localhost:4000
```

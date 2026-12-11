# SITE_COPY_AUDIT — COST//FORGE

> ✅ **СТАТУС: ВЫПОЛНЕНО (2026-12-11).** Рекомендации этого аудита внедрены:
> - захардкоженные строки сайдбаров, шапки и диаграмм переведены на `t(...)`; даты/суммы форматируются по языку (`ru-RU` / `en-US`); единицы времени CRM — в `i18n.tsx`;
> - `demoDict.ts` покрывает все 21 демо-продукт;
> - все серверные ошибки локализуются на клиенте (`apps/web/src/lib/apiErrors.ts`), неизвестные RU-сообщения в EN заменяются общим текстом;
> - жаргон убран («ACTIVE NOW» → «СЕЙЧАС В СИЛЕ», «снимок/запись» → «копия»), длинные подсказки сокращены, PartsGuide — 1–2 пункта на тему;
> - удалено 53 неиспользуемых ключа; тур расширен на 5 шагов (17 всего).
>
> Ниже — исходный текст аудита (снимок состояния до правок), оставлен для истории.


_Сгенерировано автоматически (только чтение, исходники не менялись). Дата: 2026-12-11._

## 0. Сводка

| Показатель | Значение |
|---|---|
| Ключей в `lib/i18n.tsx` | **468** (RU 468 / EN 468; без пропусков: да) |
| Шагов тура (Onboarding) | **12** |
| Страниц справочника PartsGuide | **17** (59 пунктов, на каждый язык) |
| Серверных сообщений об ошибках (RU-only), видимых в тостах | **71** |
| Захардкоженных пользовательских строк (после отсева ложных срабатываний) | **11** |
| Ключей, не найденных в коде (кандидаты на удаление) | **54** |

### 0.1. Захардкоженные строки (не зависят от языка)

Главное: страницы `(app)` и `/admin` практически полностью переведены через `t(...)`. Метки из вашего примера (`ПАНЕЛЬ`, `CRM: ЮЗЕРЫ`, `ПОТРАЧЕНО ВСЕГО`, `ПРОДУКТЫ ПОЛЬЗОВАТЕЛЯ`) в коде не захардкожены — они лежат в `i18n.tsx` (ключи `ad.*`). Реальные проблемы — ниже.

**A. Строки в JSX/атрибутах (нашёл сканер):**

| Где | Строка | Область | Комментарий |
|---|---|---|---|
| `components/AdminSidebar.tsx:20` | ROOT ACCESS v1.0 | /admin | Подзаголовок админ-сайдбара — только EN, декоративный |
| `components/AdminSidebar.tsx:60` | graft-soft logo | /admin | alt логотипа — только EN |
| `components/AdminSidebar.tsx:63` | graft-soft | /admin | Название бренда — можно оставить |
| `components/AdminSidebar.tsx:64` | admin console | /admin | Подпись под логотипом админки — только EN |
| `components/charts/Donut.tsx:17` | Прочее | общие компоненты | Подпись сегмента «Прочее» в донате — только RU |
| `components/charts/Donut.tsx:18` | ВСЕГО | общие компоненты | Подпись «ВСЕГО» в центре доната — только RU |
| `components/Header.tsx:80` | Тема | общие компоненты | aria-label кнопки темы — только RU (доступность) |
| `components/Sidebar.tsx:21` | EXPENSE TRACKER v2.0 | общие компоненты | Подзаголовок сайдбара — только EN, декоративный |
| `components/Sidebar.tsx:49` | graft-soft logo | общие компоненты | alt логотипа — только EN |
| `components/Sidebar.tsx:52` | graft-soft | общие компоненты | Название бренда — можно оставить |
| `components/Sidebar.tsx:53` | expense tracker | общие компоненты | Подпись под логотипом — только EN |

**B. Не-JSX места, где язык «зашит» вручную:**

| Где | Что | Проблема |
|---|---|---|
| `app/admin/crm/page.tsx:30` | `locale === 'ru' ? ['м','ч','д'] : ['m','h','d']` | Единицы времени переключаются тернарником, а не ключами `t()` |
| `lib/format.ts:27,40,45` | `toLocaleString('ru-RU')`, `toLocaleDateString('ru-RU')` | Суммы и даты **всегда в русском формате** (разделители, порядок) даже в EN |
| `app/motion/page.tsx:30` | `toLocaleDateString('ru-RU')` | Имя шаблона по умолчанию содержит русскую дату |
| `lib/fictionalNames.ts` | `NAMES_RU` / `NAMES_EN` | Пулы вымышленных имён — выбираются по языку, это нормально, но вне `i18n.tsx` |
| `lib/demoDict.ts` | словарь RU→EN для демо-данных | Покрывает только **старые** демо-названия; новых 21 демо-продукта (Гречка, Картошка, SSD 2TB NVMe …) в нём нет → в EN они остаются русскими |
| `lib/api.ts:77,89` | `API unreachable: …` | Текст ошибки сети — только EN, попадает в тост и в журнал |

**C. Ответы сервера (apps/api) — главная «дыра» локализации.** 71 сообщений об ошибках написаны только по-русски и показываются в тостах как есть (`api.ts` пробрасывает `body.message`). Англоязычный пользователь увидит, например, «Продукт не найден». Плюс стандартные сообщения class-validator (если не заданы вручную) приходят по-английски → смесь языков.

<details><summary>Полный список серверных сообщений</summary>

| Файл:строка | Сообщение (RU) |
|---|---|
| `api/src/admin/admin.controller.ts:56` | Некорректный id пользователя |
| `api/src/admin/admin.guard.ts:16` | Неверный ключ администратора (заголовок X-Admin-Key) |
| `api/src/ai/ai.controller.ts:19` | Посетитель не определён (нет X-Client-Id) |
| `api/src/ai/ai.service.ts:85` | Слишком много запросов к ассистенту — подождите минуту |
| `api/src/ai/ai.service.ts:95` | AI-ассистент не настроен: нет ADAPTIONLABS_API_KEY в apps/api/.env |
| `api/src/ai/ai.service.ts:99` | Последнее сообщение должно быть от пользователя |
| `api/src/ai/ai.service.ts:185` | Траты не найдены |
| `api/src/ai/ai.service.ts:289` | AI-сервис недоступен, попробуйте позже |
| `api/src/ai/ai.service.ts:294` | AI-сервис ответил ${res.status}${res.status === 404 \|\| res.status === 400 ?  |
| `api/src/ai/ai.service.ts:300` | AI-сервис вернул некорректный ответ |
| `api/src/ai/ai.service.ts:307` | AI-сервис вернул пустой ответ |
| `api/src/ai/ai.service.ts:353` | Поддерживаются изображения PNG/JPEG/WEBP |
| `api/src/ai/ai.service.ts:356` | Некорректное изображение |
| `api/src/categories/categories.service.ts:32` | Посетитель не определён (нет X-Client-Id) |
| `api/src/categories/categories.service.ts:34` | Название категории не может быть пустым |
| `api/src/categories/categories.service.ts:37` | Категория «${exists.name}» уже существует |
| `api/src/categories/categories.service.ts:44` | Категория не найдена |
| `api/src/categories/categories.service.ts:45` | Встроенную категорию нельзя изменить или удалить |
| `api/src/categories/categories.service.ts:52` | Название категории не может быть пустым |
| `api/src/categories/categories.service.ts:55` | Категория «${dup.name}» уже существует |
| `api/src/common/categories.ts:33` | Не удалось создать категорию |
| `api/src/common/categories.ts:40` | Категория не найдена |
| `api/src/common/expiry.ts:11` | Укажите «Активно до» — дата обязательна |
| `api/src/common/expiry.ts:14` | «Активно до» должна быть корректной датой |
| `api/src/common/expiry.ts:16` | «Активно до»: год должен быть между 2000 и 2100 |
| `api/src/demo/demo.service.ts:21` | Не передан X-Client-Id |
| `api/src/demo/demo.service.ts:105` | Не передан X-Client-Id |
| `api/src/errors/error-logs.service.ts:107` | Запись не найдена |
| `api/src/expenses/dto/expense.dto.ts:103` | Укажите «Активно до» — дата обязательна |
| `api/src/expenses/dto/expense.dto.ts:104` | «Активно до» должна быть корректной датой |
| `api/src/expenses/expenses.service.ts:110` | Дата траты не может быть в будущем |
| `api/src/expenses/expenses.service.ts:118` | «Активно до» не может быть раньше даты покупки |
| `api/src/expenses/expenses.service.ts:123` | Посетитель не определён (нет X-Client-Id) |
| `api/src/expenses/expenses.service.ts:126` | Укажите название товара или выберите продукт |
| `api/src/expenses/expenses.service.ts:135` | Продукт не найден |
| `api/src/expenses/expenses.service.ts:139` | Продукт принадлежит другому пользователю |
| `api/src/expenses/expenses.service.ts:151` | Не удалось определить сумму траты |
| `api/src/expenses/expenses.service.ts:152` | Сумма траты слишком велика |
| `api/src/expenses/expenses.service.ts:189` | Трата не найдена |
| `api/src/expenses/expenses.service.ts:216` | Не удалось определить сумму траты |
| `api/src/expenses/expenses.service.ts:217` | Сумма траты слишком велика |
| `api/src/expenses/expenses.service.ts:230` | Трата не найдена |
| `api/src/expenses/expenses.service.ts:244` | Трата не найдена |
| `api/src/expenses/expenses.service.ts:246` | Трата уже привязана к продукту |
| `api/src/expenses/expenses.service.ts:249` | Укажите название продукта |
| `api/src/products/dto/product.dto.ts:35` | kind не может быть пустым |
| `api/src/products/dto/product.dto.ts:50` | Укажите «Активно до» — дата обязательна |
| `api/src/products/dto/product.dto.ts:51` | «Активно до» должна быть корректной датой |
| `api/src/products/dto/product.dto.ts:77` | kind не может быть пустым |
| `api/src/products/dto/product.dto.ts:90` | «Активно до» должна быть корректной датой |
| `api/src/products/products.service.ts:275` | Продукт не найден |
| `api/src/products/products.service.ts:331` | Посетитель не определён (нет X-Client-Id) |
| `api/src/products/products.service.ts:333` | Название продукта не может быть пустым |
| `api/src/products/products.service.ts:359` | Продукт не найден |
| `api/src/products/products.service.ts:362` | Название продукта не может быть пустым |
| `api/src/products/products.service.ts:385` | Продукт не найден |
| `api/src/snapshots/snapshots.service.ts:148` | Не передан X-Client-Id |
| `api/src/snapshots/snapshots.service.ts:157` | Лимит: сохранение доступно раз в день — сегодняшняя копия уже есть |
| `api/src/snapshots/snapshots.service.ts:204` | Не передан X-Client-Id |
| `api/src/snapshots/snapshots.service.ts:206` | Запись не найдена |
| `api/src/snapshots/snapshots.service.ts:212` | Снимок повреждён и не может быть восстановлен |
| `api/src/snapshots/snapshots.service.ts:215` | Неизвестный формат снимка |
| `api/src/snapshots/snapshots.service.ts:282` | Не передан X-Client-Id |
| `api/src/snapshots/snapshots.service.ts:284` | Запись не найдена |
| `api/src/snapshots/snapshots.service.ts:285` | Это не ваша запись |
| `api/src/themes/themes.service.ts:29` | Тема «${dto.name}» уже существует |
| `api/src/themes/themes.service.ts:37` | Тема не найдена |
| `api/src/themes/themes.service.ts:38` | Встроенную тему изменять нельзя |
| `api/src/themes/themes.service.ts:41` | Тема «${dto.name}» уже существует |
| `api/src/themes/themes.service.ts:54` | Тема не найдена |
| `api/src/themes/themes.service.ts:55` | Встроенную тему удалить нельзя |

</details>

**Итог по областям:** `(app)` — 0 строк в JSX (+ форматирование дат/сумм); `/admin` — 4 строк в JSX (+ тернарник единиц времени); общие компоненты — 7.

### 0.2. Сложные / слишком технические формулировки

Критерии: длина RU-текста > 200 символов (вне тура и справочника) или внутренний жаргон (`снимок`, `пресет`, `payload`, `ACTIVE NOW`, `каталог`, `медианный интервал`, `таймзона` и т.п.).

**Самые длинные тексты (кандидаты на сокращение):**

| Ключ | Символов (RU) | RU |
|---|---|---|
| `pr.howText` | 343 | Продукт — это то, что вы взяли под контроль срока годности. Создать его можно двумя способами: кнопкой «＋ В ПРОДУКТЫ» у траты на странице «Траты» (трата станет его первой покупкой) или кнопкой «＋ ТОЛЬКО КАК ПРОДУКТ» — без траты. «Активно до» обязательно в обоих случаях. Повторные покупки привязывайте к продукту через выпадашку в форме траты. |
| `heat.what` | 239 | Карта трат — календарь расходов в виде квадратов: каждый квадрат — один день, яркость неона — сумма, потраченная в этот день. Охват — 16 недель (112 дней, примерно 4 месяца). Колонки — недели слева направо, строки — дни недели сверху вниз. |
| `ai.greeting` | 212 | Привет! Я веду ваш журнал трат. ↵ • Пришлите фото чека (или вставьте его текст) — разберу позиции и добавлю. ↵ • «Добавь кофе 12 Br в Продукты» — быстрая трата. ↵ • «Удали последнюю трату» — удалю и покажу, что именно. |
| `demo.howto` | 202 | Как пользоваться: 1) на «Тратах» фиксируйте все покупки; 2) чтобы следить за сроком годности — нажмите у траты «＋ В ПРОДУКТЫ»; 3) на «Продуктах» появятся статусы и архив. Всё остальное посчитается само. |

**Тексты с жаргоном:**

| Ключ | RU | EN |
|---|---|---|
| `common.total` | Итого | Total |
| `dash.total` | ВСЕГО | TOTAL |
| `demo.title` | ДАННЫЕ // ДЕМО И КОПИИ | DATA // DEMO & SNAPSHOTS |
| `demo.short` | // демо · копии · восстановление | // demo · snapshots · restore |
| `demo.done` | Демо загружено: +{products} продуктов, +{expenses} трат, +{snapshots} записей | Demo loaded: +{products} products, +{expenses} expenses, +{snapshots} records |
| `data.saveHint` | Снимок ваших продуктов и трат · не чаще раза в день · хранятся последние 30 · gzip-сжатие | Snapshot of your products & expenses · once per day · last 30 kept · gzip-compressed |
| `data.empty` | // сохранений пока нет | // no snapshots yet |
| `data.saved` | Снимок создан: {p} продуктов, {e} трат, {kb} КБ | Snapshot created: {p} products, {e} expenses, {kb} KB |
| `pr.kindBuiltin` | Шаблоны | Templates |
| `pr.shown` | Показано: {n} / {total} | Shown: {n} / {total} |
| `act.title` | ACTIVE NOW | ACTIVE NOW |
| `act.confirmHide` | Скрыть «{name}» со страницы «ACTIVE NOW»? Продукт останется в журнале трат. | Hide "{name}" from ACTIVE NOW? The product stays in the expense journal. |
| `ex.confirm` | Удалить трату на {total}? | Delete expense of {total}? |
| `ex.sort.total` | Сумма | Total |
| `ai.poweredBy` | POWERED BY ADAPTIONLABS.AI | POWERED BY ADAPTIONLABS.AI |

**Что упростить в первую очередь:** (1) термины `ACTIVE NOW`, `ОКНО`, `СНИМОК` заменить на «Сейчас в силе», «срок», «копия»; (2) `pr.howText`, `demo.hint`, `data.saveHint` — разбить на 2–3 короткие фразы; (3) справочник PartsGuide — вынести «логику системы» в одну страницу «Как это работает», остальным оставить по 1–2 пункта; (4) убрать смешение RU/EN в кнопках (`ACTIVE NOW`, `NEW EXPENSE` в RU-интерфейсе).

**Одинаковые RU и EN (возможно, не переведено):**

| Ключ | Значение |
|---|---|
| `admin.gate.placeholder` | admin key… |
| `ad.crm.card.clientId` | Client ID |

### 0.3. Пробелы в приветственном туре

Сейчас тур — **12 шагов** (дашборд → траты → продукты → темы → динамика → прогноз). Не охвачены недавно добавленные функции:

| Функция | Где живёт | Что рассказать в туре |
|---|---|---|
| **＋ ТОЛЬКО КАК ПРОДУКТ** | `/products` | Продукт можно завести без траты; «активно до» обязательно; форма теперь открывается над фильтром |
| **Поле ТИП (комбобокс)** | форма продукта | Можно ввести свой тип или выбрать шаблон/свой из ▾; типы только ваши |
| **Поле КАТЕГОРИЯ (комбобокс)** | `/products`, `/expenses` | Тот же контрол: ввод новой категории создаёт её, ▾ — выбор существующей; категории личные |
| **Фильтр и сортировка** | `/products`, `/expenses` | Поиск, категория, сортировка, направление ▲/▼ — одна панель для всех вкладок |
| **Вкладки статусов** | `/products` | В СИЛЕ / ИСТЕКАЕТ / ПРОСРОЧЕНО / АРХИВ / ВСЕ — что значит каждая |
| **Архив за 6 месяцев + лимит** | `/products` → АРХИВ | Продукт уходит в архив через 30 дней после срока или по «СКРЫТЬ»; видны последние 180 дней; лимит хранения |
| **СРОК / ПРОДЛИТЬ, СКРЫТЬ** | карточки | Быстро поправить «активно до» или убрать карточку |
| **AI-ассистент** | плавающая кнопка | Распознавание чеков по фото, быстрые команды («добавь молоко 110»), лимит запросов |
| **Копии и демо** | дашборд | Сохранить/восстановить снимок раз в день, демо-данные |

Текущие шаги тура (для сверки): 1. `/` (без цели); 2. `/` [data-tour="parts-guide"]; 3. `/` [data-tour="demo-btn"]; 4. `/expenses` [data-tour="expense-form"]; 5. `/expenses` [data-tour="expense-row-target"]; 6. `/expenses` [data-tour="promote-btn"]; 7. `/expenses` [data-tour="open-product-btn"]; 8. `/products` [data-tour="product-card-first"]; 9. `/themes` [data-tour="theme-builder"]; 10. `/motion` [data-tour="motion-advanced"]; 11. `/` [data-tour="month-forecast"]; 12. `/` [data-tour="replay-tour-btn"].

### 0.4. Прочее

- Ключей без использования в коде (проверьте и удалите): 54 — `app.tabTitle`, `nav.logs`, `motion.intensityHint`, `heat.less`, `heat.more`, `pr.new`, `pr.newCatPlaceholder`, `pr.catAdded`, `pr.sort.createdAt`, `pr.sort.name`, `pr.sort.price`, `pr.sort.operations`, `act.rememberDefault`, `er.records`, `toast.deleted`, `toast.error`, `admin.nav.categories`, `admin.nav.edit`, `ad.ov.themes`, `ad.ov.categories`, `ad.cat.title`, `ad.cat.confirm`, `ad.cat.updated`, `ad.cat.deleted`, `ad.cat.added`, `ad.cat.newPh`, `ad.cat.color`, `ad.ed.title`, `ad.ed.sub`, `ad.ed.categories`, `ad.ed.defdata`, `ad.ed.myDemo`, `ad.ed.myClear`, `ad.ed.myCleared`, `ad.ed.products`, `ad.ed.price`, `ad.ed.kind`, `ad.ed.defHide`, `ad.ed.defHideHint`, `ad.ed.period`, `ad.ed.periodHint`, `ad.ed.productSaved`, `ad.ed.productDeleted`, `ad.ed.productConfirm`, `ad.ed.noProducts`, `ad.ed.productsNote`, `ad.ed.themes`, `ad.ed.themeSaved`, `ad.ed.themeDeleted`, `ad.ed.themeConfirm`, `ad.ed.builtin`, `ad.ed.custom`, `ad.ed.themeReadonly`, `ad.ed.themesNote`.
- Пропущенные переводы: нет, RU и EN симметричны.

---

# Каталог текстов

Формат: `Ключ` | RU | EN. Захардкоженные строки помечены **HARDCODED + путь**.

## 1. Навигация, шапка и глобальные элементы

| Ключ | RU | EN |
|---|---|---|
| `app.tabTitle` | COST//FORGE — учёт затрат | COST//FORGE — expense tracking |
| `nav.dashboard` | Дашборд | Dashboard |
| `nav.products` | Продукты | Products |
| `nav.expenses` | Траты | Expenses |
| `nav.themes` | Темы | Themes |
| `nav.logs` | Логи ошибок | Error logs |
| `header.motion` | Динамика | Motion |
| `header.motionOn` | вкл | on |
| `header.motionOff` | выкл | off |
| `motion.settings` | настроить | configure |
| `motion.title` | ДИНАМИКА | MOTION |
| `motion.master` | Общий выключатель | Master switch |
| `motion.scanline` | Полоса-сканер | Scanner band |
| `motion.scanlineHint` | бегущая неоновая полоса | running neon band |
| `motion.wave` | Волна панелей | Panel wave |
| `motion.waveHint` | панели приподнимаются под полосой | panels rise under the band |
| `motion.glitch` | Глитч логотипа | Logo glitch |
| `motion.glitchHint` | RGB-расслоение логотипа | RGB split on the logo |
| `motion.pulse` | Пульсации | Pulses |
| `motion.pulseHint` | пульсирующие индикаторы | pulsing indicators |
| `motion.speed` | Период полосы | Band period |
| `motion.amp` | Смещение панелей | Panel shift |
| `motion.note` | Настройки видны только вам и сохраняются в этом браузере. | Settings are yours only and stay in this browser. |
| `motion.sec` | с | s |
| `motion.px` | px | px |
| `motion.nav3d` | 3D-волна меню | Menu 3D wave |
| `motion.nav3dHint` | названия разделов качаются волной | section names bob in a wave |
| `motion.grain` | Зерно плёнки | Film grain |
| `motion.grainHint` | шум поверх интерфейса | noise over the interface |
| `motion.trail` | След курсора | Cursor trail |
| `motion.trailHint` | неоновый шлейф за мышью | neon trail behind the mouse |
| `motion.shimmer` | Мерцание панелей | Panel shimmer |
| `motion.shimmerHint` | рамки вспыхивают неоном | borders flash neon |
| `motion.ripple` | Рябь кнопок | Button ripple |
| `motion.rippleHint` | кольцо от клика по кнопке | ring from a button click |
| `motion.rain` | Цифровой дождь | Digital rain |
| `motion.rainHint` | матричный дождь на фоне | matrix rain in the background |
| `motion.intensity` | Интенсивность | Intensity |
| `motion.intensityHint` | сила полосы и волны | band & wave strength |
| `motion.advanced` | Продвинутые параметры | Advanced settings |
| `motion.pageTitle` | ДИНАМИКА // ПРОДВИНУТЫЕ ПАРАМЕТРЫ | MOTION // ADVANCED SETTINGS |
| `motion.back` | ← На сайт | ← Back to site |
| `motion.effects` | ЭФФЕКТЫ | EFFECTS |
| `motion.templates` | ШАБЛОНЫ | TEMPLATES |
| `motion.tplName` | Название шаблона… | Template name… |
| `motion.tplSave` | 💾 Сохранить | 💾 Save |
| `motion.tplApply` | ▶ ON | ▶ ON |
| `motion.tplEmpty` | // шаблонов нет — сохраните текущие настройки | // no templates yet — save the current settings |
| `motion.tplBuiltIn` | встроенный | built-in |
| `motion.tplDefaultName` | Шаблон | Template |
| `motion.tplCount` | Всего | Total |
| `motion.reset` | ↺ Сбросить к стандартным | ↺ Reset to defaults |
| `motion.tplDescOff` | динамика выключена | motion is off |
| `currency.loading` | // СИНХРОНИЗАЦИЯ КУРСА… | // SYNCING RATES… |
| `header.currency` | Валюта отображения | Display currency |
| `header.currencyHint` | Суммы хранятся в ₽ (база) и пересчитываются в выбранную валюту по текущему курсу. | Amounts are stored in ₽ (base) and converted to the selected currency at the current rate. |
| `common.search` | Поиск… | Search… |
| `common.category` | Категория | Category |
| `common.allCategories` | — все категории — | — all categories — |
| `common.add` | Добавить | Add |
| `common.save` | Сохранить | Save |
| `common.cancel` | Отмена | Cancel |
| `common.delete` | Удалить | Delete |
| `common.close` | Закрыть | Close |
| `common.date` | Дата | Date |
| `common.name` | Название | Name |
| `common.price` | Цена | Price |
| `common.product` | Продукт | Product |
| `common.qty` | Кол-во | Qty |
| `common.operations` | Операции | Ops |
| `common.sort` | Сортировка | Sort |
| `common.total` | Итого | Total |
| `common.other` | Прочее | Other |
| `common.perPage` | Строк | Rows |
| `common.page` | Стр. | Page |
| `common.loading` | // ПОДКЛЮЧЕНИЕ К СЕТИ… | // CONNECTING… |
| `common.networkTitle` | СБОЙ СЕТИ | NETWORK FAILURE |
| `common.networkHint` | Проверь: npm run db:up → npm run dev:api → обнови страницу. | Check: npm run db:up → npm run dev:api → refresh the page. |
| `common.prevMonth` | Прошлый месяц | Last month |
| `demo.title` | ДАННЫЕ // ДЕМО И КОПИИ | DATA // DEMO & SNAPSHOTS |
| `demo.short` | // демо · копии · восстановление | // demo · snapshots · restore |
| `demo.hint` | Посмотреть, как выглядит заполненный трекер: демо-категории, продукты и траты за 60 дней создадутся для вашего аккаунта и будут видны только вам. | See how the tracker looks when filled: demo categories, products and 60 days of expenses will be created for your account and visible only to you. |
| `demo.howto` | Как пользоваться: 1) на «Тратах» фиксируйте все покупки; 2) чтобы следить за сроком годности — нажмите у траты «＋ В ПРОДУКТЫ»; 3) на «Продуктах» появятся статусы и архив. Всё остальное посчитается само. | How it works: 1) log every purchase on Expenses; 2) to watch an expiry, press "＋ TO PRODUCTS" on that expense; 3) statuses and the archive appear on Products. Everything else is computed for you. |
| `demo.load` | Демо-данные | Demo data |
| `demo.clear` | Очистить мои данные | Clear my data |
| `demo.confirmClear` | Удалить все ВАШИ траты и продукты? Категории, темы и другие пользователи не пострадают. Действие необратимо. | Delete all YOUR expenses and products? Categories, themes and other users stay. This cannot be undone. |
| `demo.done` | Демо загружено: +{products} продуктов, +{expenses} трат, +{snapshots} записей | Demo loaded: +{products} products, +{expenses} expenses, +{snapshots} records |
| `demo.already` | Демо-данные уже загружены — добавлять нечего | Demo data already loaded — nothing to add |
| `demo.cleared` | Ваши данные очищены | Your data has been cleared |
| `header.tour` | Приветственный тур по сайту | Replay the welcome tour |
| `data.save` | СОХРАНИТЬ ТЕКУЩЕЕ | SAVE CURRENT |
| `data.saveHint` | Снимок ваших продуктов и трат · не чаще раза в день · хранятся последние 30 · gzip-сжатие | Snapshot of your products & expenses · once per day · last 30 kept · gzip-compressed |
| `data.savedToday` | Сегодня уже сохраняли ({time}) — следующий раз завтра | Already saved today ({time}) — next save tomorrow |
| `data.records` | ЗАПИСИ | RECORDS |
| `data.switch` | ⇄ ПЕРЕКЛЮЧИТЬ ЗАПИСЬ | ⇄ SWITCH RECORD |
| `data.switchHint` | переключиться на любую сохранённую запись без прокрутки списка | switch to any saved record without scrolling the list |
| `data.switchTitle` | ЗАПИСИ // ВЫБОР ДЛЯ ПЕРЕКЛЮЧЕНИЯ | RECORDS // PICK ONE TO SWITCH |
| `data.switchEmpty` | // записей нет — сначала сохраните текущее состояние | // no records yet — save the current state first |
| `data.empty` | // сохранений пока нет | // no snapshots yet |
| `data.saved` | Снимок создан: {p} продуктов, {e} трат, {kb} КБ | Snapshot created: {p} products, {e} expenses, {kb} KB |
| `data.restored` | Восстановлено из записи от {date}: {p} продуктов, {e} трат | Restored from the {date} record: {p} products, {e} expenses |
| `data.confirmRestore` | Восстановить запись от {date}? Текущие траты и продукты будут ЗАМЕНЕНЫ содержимым записи. Действие необратимо. | Restore the {date} record? Your current expenses and products will be REPLACED with its contents. This cannot be undone. |
| `data.confirmDelete` | Удалить запись от {date}? | Delete the {date} record? |
| `data.deleted` | Запись удалена | Record deleted |
| `data.kb` | КБ | KB |
| `cf.title` | ПОДТВЕРЖДЕНИЕ | CONFIRM |
| `cf.dontAsk` | Больше не показывать | Don't ask again |
| `toast.saved` | Сохранено | Saved |
| `toast.deleted` | Удалено | Deleted |
| `toast.error` | Ошибка | Error |

## 2. Приветственный тур (Onboarding)

### Шаги тура

| № | Маршрут | Цель (data-tour) | Заголовок (RU / EN) | Текст (RU / EN) | Подсказка при отсутствии цели |
|---|---|---|---|---|---|
| 1 | `/` | — (центр) | **RU:** // ДОБРО ПОЖАЛОВАТЬ<br>**EN:** // WELCOME | **RU:** COST//FORGE — трекер расходов, подписок и сроков годности. Дашборд только показывает статистику: все покупки добавляются в «Тратах», а оттуда переносятся в «Продукты».<br>**EN:** COST//FORGE tracks your expenses, subscriptions, and expiry dates. The Dashboard is view-only: log purchases in Expenses, then move items you want to track into Products. |  |
| 2 | `/` | `[data-tour="parts-guide"]` | **RU:** // ВСТРОЕННАЯ СПРАВКА<br>**EN:** // BUILT-IN GUIDE | **RU:** На каждой странице есть кнопка «Описание частей» — там коротко объяснено, за что отвечает каждый блок. Откройте её, если что-то непонятно.<br>**EN:** Every page has a Parts Guide explaining what each block and button does. Open it anytime if something is unclear. |  |
| 3 | `/` | `[data-tour="demo-btn"]` | **RU:** // ДЕМО-ДАННЫЕ И КОПИИ<br>**EN:** // DEMO DATA & SNAPSHOTS | **RU:** Загрузите демо-данные за 60 дней в один клик — их видите только вы. Хотите начать с нуля? Просто нажмите «Далее».<br>**EN:** Load 60 days of sample data in one click — visible only to you. Prefer starting empty? Just hit NEXT. |  |
| 4 | `/expenses` | `[data-tour="expense-form"]` | **RU:** // ТРАТЫ: ЖУРНАЛ ПОКУПОК<br>**EN:** // EXPENSES: PURCHASE LOG | **RU:** Сюда записываются все ваши покупки. Добавьте первую трату, и обучение само перейдёт к следующему шагу.<br>**EN:** Log every purchase here with its date and price. Add one expense and the tour will automatically move to the next step. |  |
| 5 | `/expenses` | `[data-tour="expense-row-target"]` | **RU:** // ВАША ТРАТА В ЖУРНАЛЕ<br>**EN:** // YOUR EXPENSE IN THE LOG | **RU:** Вот сюда попадает каждая записанная покупка. В этой строке хранятся дата, сумма, категория и кнопки действий.<br>**EN:** Every logged purchase appears right here. This row holds its date, amount, category, and action buttons. | `br.hint.noExpenses`: Пока нет трат — загрузите демо-данные или добавьте первую трату, чтобы увидеть эту кнопку в таблице. / No expenses yet — load demo data or add your first expense to see this button in the table. |
| 6 | `/expenses` | `[data-tour="promote-btn"]` | **RU:** // КАК ПОЯВЛЯЮТСЯ ПРОДУКТЫ<br>**EN:** // HOW PRODUCTS WORK | **RU:** Обычно продукт рождается из траты — кнопкой «＋ В ПРОДУКТЫ», и эта покупка становится первой в его истории. Нужно указать «Активно до». На странице «Продукты» есть и прямое создание — кнопка «＋ ТОЛЬКО КАК ПРОДУКТ».<br>**EN:** Products are usually born from an expense — press "＋ TO PRODUCTS" and that purchase becomes the first record in the product's history. You must set "Active until". The Products page also offers direct creation via "＋ PRODUCT ONLY". | `br.hint.noExpenses`: Пока нет трат — загрузите демо-данные или добавьте первую трату, чтобы увидеть эту кнопку в таблице. / No expenses yet — load demo data or add your first expense to see this button in the table. |
| 7 | `/expenses` | `[data-tour="open-product-btn"]` | **RU:** // БЫСТРЫЙ ПЕРЕХОД К ПРОДУКТУ<br>**EN:** // JUMP TO PRODUCT | **RU:** У трат, добавленных в продукты, появляется значок ⛁. Нажмите на него, чтобы сразу открыть этот товар на странице «Продукты».<br>**EN:** Expenses linked to a product show a ⛁ icon. Click it to jump straight to that item on the Products page. | `br.hint.noExpenses`: Пока нет трат — загрузите демо-данные или добавьте первую трату, чтобы увидеть эту кнопку в таблице. / No expenses yet — load demo data or add your first expense to see this button in the table. |
| 8 | `/products` | `[data-tour="product-card-first"]` | **RU:** // ПРОДУКТЫ И СРОКИ<br>**EN:** // PRODUCTS & EXPIRY | **RU:** Здесь видны сроки годности и статусы. «⏱ Срок» — продлить дату, «⊘ Скрыть» — убрать в архив. Кнопка «＋ Трата» есть только у продуктов, у которых ещё нет трат; повторные покупки пишутся на «Тратах» через выбор продукта.<br>**EN:** Track expiry dates and statuses here. "⏱ DUE" extends the date, "⊘ HIDE" archives it. The "＋ EXPENSE" button appears only on products with no expenses yet; log repeat purchases on Expenses by picking the product. |  |
| 9 | `/themes` | `[data-tour="theme-builder"]` | **RU:** // ТЕМЫ ОФОРМЛЕНИЯ<br>**EN:** // COLOR THEMES | **RU:** Выберите готовую цветовую тему или настройте свою из 10 цветов с живым предпросмотром.<br>**EN:** Pick a built-in color theme or create your own 10-color palette with a live preview. |  |
| 10 | `/motion` | `[data-tour="motion-advanced"]` | **RU:** // ЭФФЕКТЫ И АНИМАЦИИ<br>**EN:** // VISUAL EFFECTS | **RU:** Здесь настраиваются визуальные эффекты интерфейса. Каждый эффект можно настроить под себя или полностью отключить, если он мешает.<br>**EN:** Customize the interface animations and visual effects here. Tweak each effect to your taste, or turn them off completely if they get in the way. |  |
| 11 | `/` | `[data-tour="month-forecast"]` | **RU:** // ГОТОВО<br>**EN:** // ALL SET | **RU:** Вы разобрались со всеми разделами: тратами, продуктами, темами и эффектами. Добро пожаловать в COST//FORGE!<br>**EN:** You have covered expenses, products, themes, and visual settings. Welcome to COST//FORGE! |  |
| 12 | `/` | `[data-tour="replay-tour-btn"]` | **RU:** // ПОВТОРИТЬ ОБУЧЕНИЕ<br>**EN:** // REPLAY ANYTIME | **RU:** Кнопка «?» в верхней панели запускает это обучение заново. Нажмите её в любой момент, если захотите освежить память.<br>**EN:** The "?" button in the top bar restarts this tutorial anytime you need a quick refresher. |  |

### Остальные тексты тура (кнопки, счётчик)

| Ключ | RU | EN |
|---|---|---|
| `br.counter` | ШАГ {n}//{total} | STEP {n}//{total} |
| `br.next` | ДАЛЕЕ // | NEXT // |
| `br.finish` | ФИНИШ // | FINISH // |
| `br.skip` | ПРОПУСК | SKIP |
| `br.lang` | Язык интерфейса | Interface language |
| `br.done` | // ОБУЧЕНИЕ ЗАВЕРШЕНО — ДОБРО ПОЖАЛОВАТЬ | // TUTORIAL COMPLETE — WELCOME |
| `br.targetMissed` | // цель вне кадра — жмите «ДАЛЕЕ», маршрут продолжится | // target off-frame — hit NEXT, the route continues |
| `br.hint.allPromoted` | Все видимые траты уже добавлены в продукты — добавьте новую трату без выбора продукта, чтобы увидеть кнопку «＋ В ПРОДУКТЫ». | All visible expenses are already linked to products — log a new expense without selecting a product to see the "＋ TO PRODUCTS" button. |

## 3. Справочник частей (PartsGuide — общие кнопки)

| Ключ | RU | EN |
|---|---|---|
| `guide.toc` | ☰ Оглавление | ☰ Contents |
| `guide.tocTitle` | ОГЛАВЛЕНИЕ · выберите тему | CONTENTS · pick a topic |
| `guide.tocTopics` | Тем | Topics |
| `guide.back` | ‹ Назад | ‹ Back |
| `guide.next` | Далее › | Next › |
| `guide.hint` | // страницы и оглавление / pages & contents | // pages & contents |

## 4a. Дашборд (/)

### Кнопки справочника

| Ключ | RU | EN |
|---|---|---|
| `dash.spent` | Трата 30д | 30d spend |
| `dash.avgCheck` | Средний чек | Avg check |
| `dash.topCategory` | Топ-категория | Top category |
| `dash.topProduct` | Топ-продукт | Top product |
| `dash.byDay` | Расходы по дням · 30д | Daily spend · 30d |
| `dash.categoryShare` | Доли категорий | Category shares |
| `dash.topProducts` | Топ продуктов | Top products |
| `dash.recent` | Последние операции | Recent operations |
| `dash.all` | Все → | All → |
| `dash.total` | ВСЕГО | TOTAL |
| `fc.title` | ПРОГНОЗ МЕСЯЦА | MONTH FORECAST |
| `fc.desc` | Прогноз по текущему темпу трат | Based on the current spending pace |
| `fc.spentMtd` | Факт с начала месяца | Spent this month |
| `fc.daysLeft` | Осталось дней: {n} | Days left: {n} |
| `fc.dailyAvg` | В среднем за день: {v} | Daily average: {v} |
| `heat.title` | Карта трат · 16 недель | Spend heatmap · 16 weeks |
| `heat.less` | меньше | less |
| `heat.more` | больше | more |
| `heat.helpTitle` | Пояснение к карте трат | Spend heatmap explained |
| `heat.head` | // ПОЯСНЕНИЕ | // EXPLAINED |
| `heat.what` | Карта трат — календарь расходов в виде квадратов: каждый квадрат — один день, яркость неона — сумма, потраченная в этот день. Охват — 16 недель (112 дней, примерно 4 месяца). Колонки — недели слева направо, строки — дни недели сверху вниз. | The heatmap is your spending calendar as squares: each square is one day, the neon intensity is how much was spent that day. The window covers 16 weeks (112 days, about 4 months). Columns are weeks left to right, rows are weekdays top to bottom. |
| `heat.sample` | ПРИМЕР · СИНТЕТИЧЕСКИЕ ДАННЫЕ | SAMPLE · SYNTHETIC DATA |
| `heat.sampleNote` | В примере ниже: провал посередине (неделю не вносили траты) и два всплеска — крупные покупки. | In the sample below: a gap in the middle (a week without logging) and two spikes — big purchases. |
| `heat.howTitle` | КАК ЧИТАТЬ | HOW TO READ IT |
| `heat.how1` | квадрат = один день; чем ярче — тем больше потрачено | a square = one day; the brighter, the more was spent |
| `heat.how2` | тёмная клетка — день без трат; яркая с ореолом — крупная покупка | a dark cell — a day with no spending; a bright glowing one — a big purchase |
| `heat.how3` | цвета распределены по уровням: 25% → 45% → 70% → 100% от максимума периода | colors are split into levels: 25% → 45% → 70% → 100% of the period maximum |
| `heat.whyTitle` | ЧЕМ УДОБНА | WHY IT IS HANDY |
| `heat.why1` | ритм трат виден с одного взгляда: плотные полосы — активные недели, провалы — паузы | the spending rhythm is visible at a glance: dense bands are active weeks, gaps are pauses |
| `heat.why2` | сразу видно дыры в учёте: пустая неделя = не покупали или забыли внести траты | tracking holes stand out: an empty week means you did not buy or forgot to log |
| `heat.why3` | всплески выдают разовые крупные покупки и регулярные списания (подписки) | spikes expose one-off big purchases and recurring charges (subscriptions) |
| `heat.why4` | легко сравнивать недели между собой и замечать, когда расходы «разгоняются» | easy to compare weeks and notice when spending "speeds up" |
| `heat.try` | Наведите курсор на ячейку настоящей карты — покажет дату и сумму за день. | Hover any cell of the real map — it shows the date and the amount for that day. |

### Содержимое справочника (PartsGuide.tsx → `CONTENT`, тексты лежат прямо в компоненте, не в i18n)

#### Страница: dash

- **Кнопка** — RU: ОПИСАНИЕ ЧАСТЕЙ / EN: PARTS GUIDE
- **Вступление** — RU: Дашборд — сводка «только для чтения» поверх журнала трат. Источник всех цифр — траты на странице «Траты» и статусы из «Продуктов». Здесь ничего не редактируется.
  EN: The Dashboard is a read-only summary over the expense journal. Every number comes from Expenses and product statuses from Products. Nothing is edited here.

**1. RU:** Стат-карточки · Трата 30д / Средний чек / Топ-категория / Топ-продукт  
**1. EN:** Stat cards · 30d spend / Avg check / Top category / Top product

- RU: Источник всех цифр — GET /stats/summary?days=30: агрегаты поверх журнала трат.
  - EN: Every number comes from GET /stats/summary?days=30 — aggregates over the expense journal.
- RU: «Трата 30д» — сумма снимков total каждой траты за окно (total = цена за шт × кол-во, фиксируется при записи).
  - EN: "30d spend" sums each expense's total snapshot within the window (total = unit price × qty, fixed at write time).
- RU: Правка цены продукта задним числом эти суммы не меняет: квитанции неизменяемы.
  - EN: Later product price edits never change these sums — receipts are immutable.
- ↔ RU: данные создаются на странице «Траты» — нет трат, нет цифр
  - ↔ EN: data is created on the Expenses page — no expenses, no numbers

**2. RU:** ⏳ Истекает  
**2. EN:** ⏳ Expiring

- RU: Топ-5 продуктов с ближайшим сроком — порядок приходит из /products/active, на клиенте не пересчитывается.
  - EN: Top-5 products with the nearest deadline — the order comes from /products/active, not recomputed on the client.
- RU: Бейджи: ◉ В СИЛЕ — окно открыто; ◔ ИСТЕКАЕТ — осталось ≤7 дней; ⚠ ПРОСРОЧЕНО — срок прошёл, но карточка ещё не в архиве; «без срока» — покупок не было.
  - EN: Badges: ◉ ACTIVE — window open; ◔ EXPIRING — ≤7 days left; ⚠ EXPIRED — deadline passed but not archived yet; "no date" — never purchased.
- RU: Клик по строке ведёт на страницу «Продукты».
  - EN: Clicking a row navigates to the Products page.
- ↔ RU: полный список и все действия — на странице «Продукты»
  - ↔ EN: the full list and all actions live on the Products page

**3. RU:** Прогноз месяца  
**3. EN:** Month forecast

- RU: Факт с начала месяца и «Прошлый месяц» — для сравнения.
  - EN: Spent this month, plus "Last month" for comparison.
- RU: «Осталось дней» и «в среднем за день» — по календарю текущего месяца.
  - EN: "Days left" and the daily average follow the current calendar month.
- RU: Прогноз = средний темп × все дни месяца; растёт с каждой новой тратой, настраивать нечего.
  - EN: Forecast = average pace × all days of the month; it grows with every new expense, nothing to configure.
- ↔ RU: напрямую зависит от дат и сумм трат в журнале
  - ↔ EN: depends directly on dates and amounts in the journal

**4. RU:** Расходы по дням · 30д + Доли категорий  
**4. EN:** Daily spend · 30d + Category shares

- RU: График-область: суммы по дням за окно; ось и группировка — в локальной таймзоне.
  - EN: Area chart: per-day totals within the window; the axis and grouping use local time.
- RU: Кольцо: распределение трат по категориям, топ-5 + «Прочее».
  - EN: Donut: spend distribution by category, top-5 plus "Other".
- RU: Категория траты наследуется от продукта, если в форме не указана другая.
  - EN: An expense inherits the product's category unless another one is set in the form.
- ↔ RU: категориями управляют в админ-консоли (/admin → Категории)
  - ↔ EN: categories are managed in the admin console (/admin → Categories)

**5. RU:** Топ продуктов + Последние операции  
**5. EN:** Top products + Recent operations

- RU: Топ продуктов по сумме за период (до 6 позиций).
  - EN: Top products by amount for the period (up to 6).
- RU: Последние 8 трат — свежие сверху.
  - EN: The latest 8 expenses, newest first.
- RU: Кнопка «Все →» открывает полный журнал.
  - EN: The "All →" button opens the full journal.
- ↔ RU: ссылка ведёт на «Траты» — там же правка и удаление строк
  - ↔ EN: links to Expenses — editing and deletion happen there

**6. RU:** Карта трат · 16 недель  
**6. EN:** Spend heatmap · 16 weeks

- RU: Ячейка = день, яркость цвета = сумма трат за этот день.
  - EN: A cell is a day; color intensity = that day's total.
- RU: Пустые недели — дыры в учёте: не покупали или не зафиксировали.
  - EN: Empty weeks expose tracking gaps: either nothing was bought or nothing was logged.
- RU: Наведите курсор на ячейку — увидите дату и сумму.
  - EN: Hover a cell to see the date and the amount.
- ↔ RU: заполняется тем же журналом трат
  - ↔ EN: fed by the same expense journal

**7. RU:** Кнопки демо-панели  
**7. EN:** Demo panel buttons

- RU: «Демо-данные» — создаёт для вашего аккаунта демо-категории, продукты, траты за 60 дней и 7 витринных записей-снимков для списка «ЗАПИСИ»; всё видите только вы; повторный запуск не дублирует траты и снимки (недостающие демо-продукты добавляются).
  - EN: "Demo data" — creates demo categories, products, 60 days of expenses and 7 showcase snapshot records for the RECORDS list; visible only to you; re-running does not duplicate expenses or snapshots (missing demo products are added).
- RU: «Сохранить текущее» — снимок ваших данных (не чаще раза в день); записи можно восстановить или удалить.
  - EN: "Save current" — a snapshot of your data (once per day); records can be restored or deleted.
- RU: «Очистить мои данные» — после подтверждения удаляет ВСЕ ваши траты и продукты; категории, темы и другие пользователи не затрагиваются.
  - EN: "Clear my data" — after a confirmation, deletes ALL your expenses and products; categories, themes and other users are untouched.
- RU: На время запроса кнопки блокируются — не кликнуть дважды.
  - EN: Buttons are disabled while a request is running, so nothing fires twice.
- ↔ RU: демо можно загрузить заново в любой момент
  - ↔ EN: demo can be reloaded at any time

#### Страница: products

- **Кнопка** — RU: ОПИСАНИЕ ЧАСТЕЙ / EN: PARTS GUIDE
- **Вступление** — RU: Продукты — это траты, которые вы взяли под контроль срока годности. Продукт создаётся двумя способами: кнопка «＋ В ПРОДУКТЫ» у траты на странице «Траты» (трата станет его первой покупкой) или «＋ ТОЛЬКО КАК ПРОДУКТ» — без траты. Поле «Активно до» обязательно в обоих случаях. Повторные покупки привязывайте к продукту через выпадашку в форме траты.
  EN: Products are expenses you put under expiry control. There are two ways to create one: the "＋ TO PRODUCTS" button on an expense (it becomes the first purchase) or "＋ PRODUCT ONLY" — with no expense. "Active until" is required either way. Attach repeat purchases to a product via the dropdown in the expense form.

**1. RU:** Вкладки · В силе / Истекает / Просрочено / Архив / Все  
**1. EN:** Tabs · Active / Expiring / Expired / Archive / All

- RU: Карточные виды читают /products/active; цифра у вкладки — счётчик вида.
  - EN: Card views read /products/active; the number next to a tab is that view's counter.
- RU: «ВСЕ» — таблица-каталог со всеми продуктами и правками.
  - EN: "ALL" is the legacy catalog table with every product.
- RU: АРХИВ — каталог минус ACTIVE NOW (скрытое вручную или с давно истёкшим сроком); показываются последние 6 месяцев; счётчик вкладки = все продукты − карточки ACTIVE NOW.
  - EN: ARCHIVE is the catalog minus ACTIVE NOW (hidden manually or long expired); shows the last 6 months; the tab counter = all products − ACTIVE NOW cards.
- ↔ RU: переключение вида не меняет данные — только фильтр отображения
  - ↔ EN: switching views never changes data — it is a display filter only

**2. RU:** Статусные бейджи  
**2. EN:** Status badges

- RU: ◉ В СИЛЕ — окно открыто, до срока больше 7 дней.
  - EN: ◉ ACTIVE — window open, more than 7 days left.
- RU: ◔ ИСТЕКАЕТ через N дн — до срока ≤7 дней.
  - EN: ◔ EXPIRING IN N d — ≤7 days left.
- RU: ⚠ ПРОСРОЧЕНО N дн назад — срок прошёл, но карточка ещё не в архиве.
  - EN: ⚠ EXPIRED N d ago — the deadline passed but the card is not archived yet.
- RU: «без срока» — только у старых данных без «Активно до»: у новых продуктов срок обязателен. Продукт без трат в архив сам не уходит.
  - EN: "no date" — only legacy data without "Active until": the date is required for new products. A product with no expenses never archives itself.
- ↔ RU: карточка уходит в архив через 30 дней после прошедшего «Активно до»; «СКРЫТЬ» — мгновенно
  - ↔ EN: a card moves to the archive 30 days after "active until" has passed; "HIDE" is instant

**3. RU:** Карточка продукта  
**3. EN:** Product card

- RU: Поля: «активно до: дата ↻ период», последняя покупка (дата · цена снимка), счётчик операций.
  - EN: Fields: "active until: date ↻ period", last purchase (date · price snapshot), operations counter.
- RU: Карточка — это ваша трата, вынесенная под контроль срока годности.
  - EN: The card is your expense, promoted to expiry tracking.
- RU: История целиком живёт в журнале «Траты» — архивация ничего не удаляет.
  - EN: The full history lives in the Expenses journal — archiving deletes nothing.
- ↔ RU: новая покупка с новым «Активно до» возвращает продукт в силу
  - ↔ EN: a new purchase with a new "active until" brings the product back

**4. RU:** Кнопки карточек и каталога  
**4. EN:** Card & catalog buttons

- RU: «＋ ТРАТА» — только у продуктов без трат: уводит на «Траты» с предзаполненной формой. Повторные покупки продукта с историей — на «Тратах» через выбор продукта.
  - EN: "＋ EXPENSE" — only on products with no expenses: jumps to /expenses with the form pre-filled. Repeat purchases of a product with history are logged on Expenses by picking the product; a new purchase with a new date brings it back.
- RU: «⏱ СРОК/ПРОДЛИТЬ» — правит «Активно до» последней траты (или самого продукта, если трат нет); стереть дату нельзя.
  - EN: "⏱ DUE/EXTEND" — edits the last expense's "active until" (or the product's own date if it has no expenses); the date cannot be cleared. A card never disappears before its own deadline.
- RU: «⊘ СКРЫТЬ» — карточка сразу уходит в архив «СКРЫТО ВРУЧНУЮ» (до новой покупки).
  - EN: "⊘ HIDE" — the card immediately moves to the archive as "HIDDEN MANUALLY" (until the next purchase).
- RU: «✎» — правка шаблона (название/цена/категория); цена меняет только будущие предзаполнения.
  - EN: "✎" — edits the template (name/price/category); a price change affects future pre-fills only.
- RU: Каталог «ВСЕ»: «✎» — инлайн-правка строки (Enter — сохранить, Esc — отмена); «✕» — удалить продукт, траты останутся как «удалённый продукт».
  - EN: ALL catalog: "✎" — inline row edit (Enter saves, Esc cancels); "✕" — delete the product, expenses remain as "deleted product".
- ↔ RU: править и удалять можно только свои продукты; подтверждения отключаются галочкой «Больше не показывать» (кроме админских)
  - ↔ EN: only your own products can be edited or deleted; confirmations can be disabled via "Don't ask again" (except admin operations)

**5. RU:** Архив · Срок вышел / Скрыто вручную  
**5. EN:** Archive · Expired / Hidden manually

- RU: Две группы по причине попадания: «СРОК ВЫШЕЛ» — «активно до» прошло более 30 дней назад; «СКРЫТО ВРУЧНУЮ» — вы нажали «⊘ СКРЫТЬ».
  - EN: Two groups by entry reason: "EXPIRED" — "active until" passed more than 30 days ago; "HIDDEN MANUALLY" — you pressed "⊘ HIDE".
- RU: Архивация не трогает историю: счётчик и суммы на карточке показывают всё.
  - EN: Archiving never touches history: the card's counters and amounts show everything.
- RU: Кнопки «разархивировать» нет: продукт возвращает новая покупка с новым сроком.
  - EN: There is no "unarchive" button: a new purchase brings the product back.
- ↔ RU: история целиком живёт в журнале «Траты»
  - ↔ EN: the full history stays in the Expenses journal

**6. RU:** Все · Каталог  
**6. EN:** All · Catalog

- RU: Таблица всех продуктов с инлайн-правкой названия/цены/категории и сортировками.
  - EN: Table of all products with inline editing of name/price/category and sorting.
- RU: Правка цены влияет только на будущие предзаполнения в форме траты — прошлые квитанции неизменяемы.
  - EN: Editing a product's price only affects future pre-fills in the expense form — past receipts are immutable.
- RU: Панель слева подсказывает, откуда берутся продукты: «＋ В ПРОДУКТЫ» у траты или «＋ ТОЛЬКО КАК ПРОДУКТ».
  - EN: The left panel explains where products come from: "＋ TO PRODUCTS" on an expense or "＋ PRODUCT ONLY".
- ↔ RU: шаблоны отсюда подставляются в форму «Новая трата»
  - ↔ EN: templates from here pre-fill the "New expense" form

#### Страница: expenses

- **Кнопка** — RU: ОПИСАНИЕ ЧАСТЕЙ / EN: PARTS GUIDE
- **Вступление** — RU: Траты — финансовые квитанции и главный журнал системы. Каждая строка хранит собственный снимок цены на момент покупки и не меняется задним числом. Продукт выбирать не обязательно: захотите следить за сроком — нажмите «＋ В ПРОДУКТЫ».
  EN: Expenses are financial receipts and the master journal of the system. Every row stores its own price snapshot taken at purchase time and is never rewritten retroactively. Picking a product is optional: to watch an expiry, press "＋ TO PRODUCTS".

**1. RU:** Фильтр · 7Д / 30Д / 90Д / Всё · Категория · Поиск · Сортировка  
**1. EN:** Filter · 7D / 30D / 90D / All · Category · Search · Sorting

- RU: «Итого» в панели — сумма ТОЛЬКО видимых строк текущей страницы, а не общий итог.
  - EN: The "Total" in this panel sums ONLY the visible rows of the current page — not your all-time spend.
- RU: Периоды — календарные дни по локальному времени, включая сегодня.
  - EN: Periods are calendar days in local time, today included.
- RU: Поиск ищет по заметке и названию продукта; сортировка — дата / сумма / кол-во.
  - EN: Search matches notes and product names; sorting by date / total / qty.
- ↔ RU: правки фильтра меняют только отображение — записи не затрагиваются
  - ↔ EN: filter changes affect display only — records are untouched

**2. RU:** Новая трата · Форма  
**2. EN:** New expense · Form

- RU: Продукт выбирать НЕ обязательно: трата — самостоятельная запись.
  - EN: Picking a product is NOT required: an expense stands on its own.
- RU: Выбранный продукт подставляет цену, категорию и даты — это дефолты, их можно менять («цена на кассе важнее шаблона»).
  - EN: A selected product pre-fills price, category and dates — defaults you may override (the register price matters more than the template).
- RU: Сумма = «Цена за шт» × «Кол-во», превью ≈ под кнопкой.
  - EN: Total = unit price × qty, live preview ≈ under the button.
- RU: «Годен до / Активно до» — срок этой партии.
  - EN: "Good until / Active until" — this batch's deadline.
- RU: Подсказка «обычно каждые ~N дн» — медиана интервалов последних ≤10 покупок (для подписок — periodDays, по умолчанию 30).
  - EN: The "usually every ~N d" hint is the median gap of the last ≤10 purchases (subscriptions use periodDays, default 30).
- RU: Трата без продукта требует ручной цены, иначе запрос отклонён.
  - EN: A product-less expense requires a manual price, otherwise the request is rejected.
- ↔ RU: хотите следить за сроком — после сохранения нажмите у строки «＋ В ПРОДУКТЫ»
  - ↔ EN: want to watch the expiry — press "＋ TO PRODUCTS" on the row after saving

**3. RU:** Операции · Журнал  
**3. EN:** Operations · Journal

- RU: Все траты, новые сверху.
  - EN: All expenses, newest first.
- RU: Значок ⛁ — трата на контроле срока (у неё есть продукт); строка «удалённый продукт» — продукт удалён, но сумма остаётся во всех итогах.
  - EN: The ⛁ mark means the expense is tracked (it has a product); a "deleted product" row means the product was removed, but the amount still counts in every total.
- RU: Правка кол-ва/цены пересчитывает сумму на сервере; каталог продуктов не трогается.
  - EN: Editing qty/price recalculates the total server-side; the product catalog is untouched.
- ↔ RU: агрегаты журнала читают Дашборд и счётчики на карточках продуктов
  - ↔ EN: the Dashboard and product card counters read their aggregates from this journal

**4. RU:** Кнопки строки · ＋ В Продукты / ⛁ / ✎ / ✕  
**4. EN:** Row buttons · ＋ To products / ⛁ / ✎ / ✕

- RU: «＋ В ПРОДУКТЫ» (у трат без продукта) — окно «Вынести в продукты»: название предзаполнено из заметки, категория взята из траты; «Добавить» создаёт продукт, трата становится его первой покупкой.
  - EN: "＋ TO PRODUCTS" (on expenses without a product) — opens the "Move to products" dialog: the name is pre-filled from the note, the category is inherited; "Add" creates a product and the expense becomes its first purchase.
- RU: «⛁» — перейти к карточке продукта на странице «Продукты».
  - EN: "⛁" — jump to the product card on the Products page.
- RU: «✎» — правка в левой панели: кол-во/цена, дата, «активно до» (пусто = сбросить), заметка.
  - EN: "✎" — the left-panel editor: qty/price, date, "active until" (empty = clear), note.
- RU: «✕» — удалить трату; если она была последней покупкой, статус продукта пересчитается.
  - EN: "✕" — deletes the expense; if it was the product's last purchase, its status recomputes.
- ↔ RU: правка и удаление — только свои траты; чужие строки отвечают «не найдено»
  - ↔ EN: editing and deletion work only on your own expenses; foreign rows answer "not found"

## 4b. Траты (/expenses)

| Ключ | RU | EN |
|---|---|---|
| `ex.filter` | ФИЛЬТР | FILTER |
| `ex.new` | НОВАЯ ТРАТА | NEW EXPENSE |
| `ex.editing` | ПРАВКА ТРАТЫ | EDIT EXPENSE |
| `ex.promote` | ＋ В ПРОДУКТЫ | ＋ TO PRODUCTS |
| `ex.promoteTitle` | ВЫНЕСТИ В ПРОДУКТЫ | MOVE TO PRODUCTS |
| `ex.tracked` | Эта трата на контроле срока — у неё есть продукт | This expense is under expiry control — it has a product |
| `ex.openProduct` | Открыть на странице «Продукты» | Open on the Products page |
| `ex.promoteHint` | Из этой траты создастся продукт: цена и категория подставятся сами, трата станет его первой покупкой. Укажите «Активно до» — это обязательное поле. | A product will be created from this expense: price and category are carried over, and the expense becomes its first purchase. Set "Active until" — it is a required field. |
| `ex.promoteName` | Название продукта | Product name |
| `ex.promoted` | Трата вынесена в продукты | Expense moved to products |
| `ex.productPlaceholder` | — выберите продукт — | — select product — |
| `ex.unitPlaceholder` | Цена за шт | Unit price |
| `ex.qtyPlaceholder` | Кол-во | Qty |
| `ex.notePlaceholder` | Заметка… | Note… |
| `ex.submit` | ▶ Зафиксировать трату | ▶ Log expense |
| `ex.modePlain` | БЕЗ ПРОДУКТА | NO PRODUCT |
| `ex.modeProduct` | ЗАПИСАТЬ В ПРОДУКТЫ | ADD TO PRODUCTS |
| `ex.labelProduct` | ПРОДУКТ | PRODUCT |
| `ex.productBlock` | // ПАРАМЕТРЫ ПРОДУКТА | // PRODUCT SETTINGS |
| `ex.labelQty` | КОЛИЧЕСТВО | QUANTITY |
| `ex.labelPrice` | ЦЕНА ЗА ШТ. ({cur}) | UNIT PRICE ({cur}) |
| `ex.labelCategory` | КАТЕГОРИЯ | CATEGORY |
| `ex.labelName` | НАЗВАНИЕ | ITEM NAME |
| `ex.namePlaceholder` | Например: Кофе, такси, хлеб... | e.g., Coffee, taxi, bread... |
| `ex.newProductPh` | Новое название... | New name... |
| `ex.categoryNewPh` | Ввести новую категорию... | Type new category... |
| `ex.labelNote` | ЗАМЕТКА (НЕОБЯЗАТЕЛЬНО) | NOTE (OPTIONAL) |
| `ex.noteCol` | Заметка | Note |
| `ex.categoryCreated` | Категория «{name}» создана | Category "{name}" created |
| `ex.errorNoName` | Укажите название товара | Please enter an item name |
| `ex.title` | Операции | Operations |
| `ex.deletedProduct` | удалённый продукт | deleted product |
| `ex.added` | Трата зафиксирована | Expense logged |
| `ex.deleted` | Трата удалена | Expense deleted |
| `ex.confirm` | Удалить трату на {total}? | Delete expense of {total}? |
| `ex.sort.date` | Дата | Date |
| `ex.sort.total` | Сумма | Total |
| `ex.sort.qty` | Кол-во | Qty |
| `ex.period.7` | 7Д | 7D |
| `ex.period.30` | 30Д | 30D |
| `ex.period.90` | 90Д | 90D |
| `ex.period.0` | ВСЁ | ALL |
| `ex.expiresLabel` | Годен до / Активно до | Good until / Active until |
| `ex.hintInterval` | подсказка: обычно каждые ~{n} дн | hint: usually every ~{n}d |
| `ex.errorNoExpiry` | Укажите «Активно до» — поле обязательно | Please set "Active until" — this field is required |
| `ex.errorQty` | Количество — целое число от 1 до 9999 | Quantity must be a whole number from 1 to 9999 |
| `ex.errorPrice` | Укажите цену больше нуля | Enter a price greater than zero |

## 4c. Продукты (/products)

| Ключ | RU | EN |
|---|---|---|
| `pr.new` | НОВЫЙ ПРОДУКТ | NEW PRODUCT |
| `pr.editing` | РЕДАКТИРОВАНИЕ ПРОДУКТА | EDIT PRODUCT |
| `pr.fromExpenses` | ＋ ИЗ ТРАТ | ＋ FROM EXPENSES |
| `pr.howTitle` | ОТКУДА БЕРУТСЯ ПРОДУКТЫ | WHERE PRODUCTS COME FROM |
| `pr.howText` | Продукт — это то, что вы взяли под контроль срока годности. Создать его можно двумя способами: кнопкой «＋ В ПРОДУКТЫ» у траты на странице «Траты» (трата станет его первой покупкой) или кнопкой «＋ ТОЛЬКО КАК ПРОДУКТ» — без траты. «Активно до» обязательно в обоих случаях. Повторные покупки привязывайте к продукту через выпадашку в форме траты. | A product is something you put under expiry control. There are two ways to create one: the "＋ TO PRODUCTS" button on an expense row (the expense becomes its first purchase) or "＋ PRODUCT ONLY" — with no expense. "Active until" is required either way. Attach repeat purchases to a product via the dropdown in the expense form. |
| `pr.howCta` | ＋ ЗАФИКСИРОВАТЬ ТРАТУ | ＋ LOG AN EXPENSE |
| `pr.namePlaceholder` | Название продукта | Product name |
| `pr.pricePlaceholder` | Цена, {cur} | Price, {cur} |
| `pr.archHint` | Показаны записи за последние 6 месяцев (180 дней). | Showing records from the last 6 months (180 days). |
| `pr.cancelEdit` | Отменить правку | Cancel editing |
| `pr.newCatPlaceholder` | Новая категория… | New category… |
| `pr.title` | Продукты | Products |
| `pr.added` | Продукт добавлен | Product added |
| `pr.updated` | Продукт обновлён | Product updated |
| `pr.deleted` | Продукт удалён | Product deleted |
| `pr.catAdded` | Категория добавлена | Category added |
| `pr.confirm` | Удалить продукт «{name}»? | Delete product "{name}"? |
| `pr.sort.createdAt` | Дата добавления | Created at |
| `pr.sort.name` | Название | Name |
| `pr.sort.price` | Цена | Price |
| `pr.sort.operations` | Операции | Ops |
| `pr.productOnly` | ＋ ТОЛЬКО КАК ПРОДУКТ | ＋ PRODUCT ONLY |
| `pr.onlyFormTitle` | ТОЛЬКО КАК ПРОДУКТ | PRODUCT ONLY |
| `pr.onlyHint` | // продукт создаётся напрямую, без записи траты в журнал | // the product is created directly, with no expense logged |
| `pr.labelName` | НАЗВАНИЕ | PRODUCT NAME |
| `pr.labelPrice` | ЦЕНА ({cur}) | PRICE ({cur}) |
| `pr.labelKind` | ТИП | TYPE |
| `pr.kindPlaceholder` | Введите или выберите тип... | Type or select a kind... |
| `pr.kindPick` | Выбрать тип из списка | Pick a kind from the list |
| `pr.kindBuiltin` | Шаблоны | Templates |
| `pr.kindCustom` | Ваши типы | Your kinds |
| `pr.errorKind` | Укажите тип (до 40 символов) | Enter a kind (up to 40 characters) |
| `pr.labelPeriod` | ПЕРИОД ПОДПИСКИ, ДН | SUBSCRIPTION PERIOD, DAYS |
| `pr.periodPh` | Например: 30 | e.g. 30 |
| `pr.errorNoName` | Укажите название продукта | Please enter a product name |
| `pr.errorNoPrice` | Укажите цену продукта | Please enter a product price |
| `pr.submitOnly` | ▶ СОЗДАТЬ ПРОДУКТ | ▶ CREATE PRODUCT |
| `pr.seedHint` | // «активно до» обязательно и хранится в самом продукте — трата в журнал не пишется. Повторные покупки — кнопка «＋ ТРАТА» на карточке. | // "active until" is required and stored on the product itself — no expense is logged. Log purchases with "＋ EXPENSE" on the card. |
| `pr.fsort.name` | По названию | Name |
| `pr.fsort.expiry` | По сроку | Expiry date |
| `pr.fsort.lastBuy` | По последней покупке | Last purchase |
| `pr.fsort.price` | По цене | Price |
| `pr.fsort.operations` | По кол-ву операций | Operations |
| `pr.freset` | СБРОС | RESET |
| `pr.shown` | Показано: {n} / {total} | Shown: {n} / {total} |
| `pr.emptyFiltered` | // под фильтры ничего не попало — сбросьте их | // nothing matches the filters — reset them |
| `pr.archLimitLabel` | ЛИМИТ АРХИВА | ARCHIVE LIMIT |
| `pr.archCustom` | Своё… | Custom… |
| `pr.archUnlimited` | Без лимита | Unlimited |
| `pr.archCount` | В архиве: {n} | Archived: {n} |
| `pr.archTrimConfirm` | В архиве {n} продуктов — больше лимита {m}. Удалить {d} самых старых архивных продуктов? Траты останутся в журнале как «удалённый продукт». | {n} archived products exceed the limit of {m}. Delete the {d} oldest archived products? Their expenses stay in the journal as "deleted product". |
| `pr.archTrimmed` | Лимит архива: удалено {n} самых старых | Archive limit: removed {n} oldest |
| `pr.archLimitInvalid` | Лимит архива — целое число от 1 и выше | Archive limit must be an integer of 1 or more |
| `pr.archSaved` | Лимит архива сохранён | Archive limit saved |
| `pr.errorNoExpiry` | Укажите «Активно до» — поле обязательно | Please set "Active until" — this field is required |
| `pr.errorPeriod` | Период подписки — целое число дней, 1 или больше | Subscription period must be a whole number of days, 1 or more |
| `act.title` | ACTIVE NOW | ACTIVE NOW |
| `act.widgetTitle` | ⏳ ИСТЕКАЕТ | ⏳ EXPIRING |
| `act.widgetEmpty` | // всё под контролем | // all under control |
| `act.filter.active` | В СИЛЕ | ACTIVE |
| `act.filter.expiring` | ИСТЕКАЕТ | EXPIRING |
| `act.filter.expired` | ПРОСРОЧЕНО | EXPIRED |
| `act.filter.archive` | АРХИВ | ARCHIVE |
| `act.filter.all` | ВСЕ | ALL |
| `act.badge.active` | В СИЛЕ | ACTIVE |
| `act.badge.unknown` | без срока | no date |
| `act.expiringIn` | истекает через {n} дн | expires in {n}d |
| `act.expiredAgo` | просрочено {n} дн назад | expired {n}d ago |
| `act.until` | активно до | active until |
| `act.lastBuy` | последняя покупка | last purchase |
| `act.buyAgain` | ТРАТА | EXPENSE |
| `act.extend` | СРОК/ПРОДЛИТЬ | DUE/EXTEND |
| `act.hide` | СКРЫТЬ | HIDE |
| `act.empty` | // в силе пусто — зафиксируйте трату на «Тратах» и нажмите там «＋ В ПРОДУКТЫ» | // nothing in force — log an expense on Expenses and press "＋ TO PRODUCTS" there |
| `act.emptyArchive` | // архив пуст — все карточки ещё в силе | // archive is empty — every card is still in force |
| `act.archWindow` | СРОК ВЫШЕЛ | EXPIRED |
| `act.archHidden` | СКРЫТО ВРУЧНУЮ | HIDDEN MANUALLY |
| `act.deadlineSaved` | Срок обновлён | Deadline updated |
| `act.errorNoDeadline` | Укажите дату «Активно до» — стереть её нельзя | Please set an "Active until" date — it cannot be cleared |
| `act.hidden` | Продукт скрыт — он переехал в архив | Product hidden — moved to archive |
| `act.confirmHide` | Скрыть «{name}» со страницы «ACTIVE NOW»? Продукт останется в журнале трат. | Hide "{name}" from ACTIVE NOW? The product stays in the expense journal. |
| `act.kind.food` | еда | food |
| `act.kind.subscription` | подписка | subscription |
| `act.kind.asset` | имущество | asset |
| `act.rememberDefault` | Запомнить для продукта | Remember for product |

## 4d. Темы (/themes)

| Ключ | RU | EN |
|---|---|---|
| `th.build` | СБОРКА ТЕМЫ | THEME BUILDER |
| `th.namePlaceholder` | Имя темы, напр. VOLTAGE | Theme name, e.g. VOLTAGE |
| `th.submit` | ▶ Записать тему в БД | ▶ Save theme to DB |
| `th.apply` | Применить | Apply |
| `th.active` | ◉ Активна | ◉ Active |
| `th.created` | Тема записана в БД | Theme saved to DB |
| `th.deleted` | Тема удалена | Theme deleted |
| `th.confirm` | Удалить тему «{name}»? | Delete theme "{name}"? |
| `th.color.bg` | Фон | Background |
| `th.color.panel` | Панель | Panel |
| `th.color.panel2` | Панель 2 | Panel 2 |
| `th.color.line` | Линии | Lines |
| `th.color.text` | Текст | Text |
| `th.color.muted` | Приглушённый | Muted |
| `th.color.neon` | Неон | Neon |
| `th.color.acid` | Кислота | Acid |
| `th.color.magenta` | Маджента | Magenta |
| `th.color.danger` | Опасность | Danger |

## 4e. AI-ассистент

| Ключ | RU | EN |
|---|---|---|
| `ai.open` | Открыть AI-ассистента | Open AI assistant |
| `ai.fabLabel` | ассистент | assistant |
| `ai.title` | FORGE//AI | FORGE//AI |
| `ai.subtitle` | агент трат · чеки, добавление, удаление | expense agent · receipts, add, delete |
| `ai.close` | Свернуть | Minimize |
| `ai.clear` | Очистить диалог | Clear chat |
| `ai.greeting` | Привет! Я веду ваш журнал трат. ↵ • Пришлите фото чека (или вставьте его текст) — разберу позиции и добавлю. ↵ • «Добавь кофе 12 Br в Продукты» — быстрая трата. ↵ • «Удали последнюю трату» — удалю и покажу, что именно. | Hi! I keep your expense log. ↵ • Send a receipt photo (or paste its text) — I will parse the items and add them. ↵ • "Add 2x energy drink 5.50 each" — quick add. ↵ • "Delete my last expense" — I will delete it and show exactly what. |
| `ai.placeholder` | Команда или текст чека… (Enter — отправить, Shift+Enter — перенос) | Command or receipt text… (Enter to send, Shift+Enter for new line) |
| `ai.send` | Отправить | Send |
| `ai.attach` | Прикрепить фото чека | Attach receipt photo |
| `ai.removeImage` | Убрать фото | Remove photo |
| `ai.imageReady` | Фото чека прикреплено — добавьте комментарий или отправьте | Receipt photo attached — add a comment or just send |
| `ai.imageAttached` | [фото чека] | [receipt photo] |
| `ai.imageError` | Не удалось прочитать изображение | Could not read the image |
| `ai.thinking` | Обработка… | Processing… |
| `ai.done` | Готово. | Done. |
| `ai.receiptPrompt` | Распознай этот чек и добавь позиции | Parse this receipt and add the items |
| `ai.chip.receipt` | 📷 Загрузить чек | 📷 Upload receipt |
| `ai.chip.add` | ＋ Добавить трату | ＋ Add expense |
| `ai.chip.deleteLast` | ✕ Удалить последнюю | ✕ Delete last |
| `ai.chip.addTemplate` | Добавь кофе 12 Br в Продукты | Add 2x energy drink 5.50 each |
| `ai.chip.deleteLastPrompt` | Удали последнюю трату | Delete my last expense |
| `ai.badge.added` | ✓ Добавлено трат: {n} | ✓ Added {n} expense(s) |
| `ai.badge.deleted` | ✕ Удалено трат: {n} | ✕ Deleted {n} expense(s) |
| `ai.badge.pending` | Удалить траты ({n})? | Delete {n} expenses? |
| `ai.badge.cancelled` | Удаление отменено | Deletion cancelled |
| `ai.badge.newCats` | новые категории: {list} | new categories: {list} |
| `ai.confirmDelete` | Удалить | Delete |
| `ai.poweredBy` | POWERED BY ADAPTIONLABS.AI | POWERED BY ADAPTIONLABS.AI |

## 5. Админ-консоль (/admin, /admin/crm, /admin/crm/[id], /admin/errors)

| Ключ | RU | EN |
|---|---|---|
| `er.title` | Логи ошибок | Error logs |
| `er.clear` | Очистить всё | Clear all |
| `er.searchPh` | Поиск по тексту ошибки… | Search error text… |
| `er.dedup` | ⧉ Дубликаты | ⧉ Duplicates |
| `er.dedupHint` | оставить одну запись на уникальную по сути ошибку | keep one entry per unique error essence |
| `er.dedupConfirm` | Схлопнуть дубликаты? Для одинаковых по сути ошибок (тот же статус/текст — пусть даже с другим путём) останется одна самая свежая запись. | Collapse duplicates? One latest entry will remain per unique error essence (same status/text, even with different paths). |
| `er.dedupDone` | Дубликаты удалены: {n} · осталось записей: {kept} | Duplicates deleted: {n} · entries left: {kept} |
| `er.source` | Источник | Source |
| `er.message` | Сообщение | Message |
| `er.where` | Где | Where |
| `er.records` | Записей: {n} | Records: {n} |
| `er.cleared` | Логи очищены | Logs cleared |
| `er.confirmClear` | Очистить все логи ошибок? | Clear all error logs? |
| `er.empty` | // ошибок не зафиксировано | // no errors captured |
| `er.allSources` | — все источники — | — all sources — |
| `admin.badge` | ADMIN | ADMIN |
| `admin.back` | ← На сайт | ← Back to site |
| `admin.gate.title` | ВХОД В АДМИНКУ | ADMIN SIGN-IN |
| `admin.gate.hint` | Введите ключ администратора (X-Admin-Key). Демо-ключ по умолчанию: costforge | Enter the admin key (X-Admin-Key). Default demo key: costforge |
| `admin.gate.placeholder` | admin key… | admin key… |
| `admin.gate.enter` | ▶ ВОЙТИ | ▶ ENTER |
| `admin.nav.overview` | Панель | Overview |
| `admin.nav.crm` | CRM: юзеры | CRM: users |
| `admin.nav.errors` | Ошибки | Errors |
| `admin.nav.categories` | Категории | Categories |
| `admin.nav.edit` | EDIT: данные | EDIT: data |
| `ad.ov.title` | ОБЗОР СИСТЕМЫ | SYSTEM OVERVIEW |
| `ad.ov.errors24` | Ошибки 24ч | Errors 24h |
| `ad.ov.errorsTotal` | Ошибок всего | Errors total |
| `ad.ov.products` | Продукты | Products |
| `ad.ov.expenses` | Траты | Expenses |
| `ad.ov.users` | Юзеры | Users |
| `ad.ov.themes` | Темы | Themes |
| `ad.ov.categories` | Категории | Categories |
| `ad.ov.dbSize` | Объём БД | DB size |
| `ad.ov.spentAll` | Трат всего на сумму | Total spend |
| `ad.ov.tables` | Таблицы БД | DB tables |
| `ad.ov.quick` | Быстрые действия | Quick actions |
| `ad.ov.clearErrors` | Очистить логи | Clear logs |
| `ad.ov.demo` | Демо-данные | Demo data |
| `ad.ov.clearAll` | Очистить все данные | Clear all data |
| `ad.ov.confirmClearAll` | Удалить ВСЕ траты, продукты и категории? Темы, юзеры и логи ошибок останутся. Действие необратимо. | Delete ALL expenses, products and categories? Themes, users and error logs stay. This cannot be undone. |
| `ad.ov.demoDone` | Демо-данные загружены: +{products} продуктов, +{expenses} трат за 60 дней | Demo data loaded: +{products} products, +{expenses} expenses over 60 days |
| `ad.ov.demoAlready` | Демо-данные уже в базе — добавлять нечего | Demo data already loaded — nothing to add |
| `ad.ov.clearedAll` | Данные очищены: траты, продукты, категории | Data cleared: expenses, products, categories |
| `ad.ov.recentErrors` | Последние ошибки | Latest errors |
| `ad.cat.title` | Категории | Categories |
| `ad.cat.confirm` | Удалить категорию «{name}»? Связанные траты останутся без категории. | Delete category "{name}"? Linked expenses will become uncategorized. |
| `ad.cat.updated` | Категория обновлена | Category updated |
| `ad.cat.deleted` | Категория удалена | Category deleted |
| `ad.cat.added` | Категория добавлена | Category added |
| `ad.cat.newPh` | Новая категория… | New category… |
| `ad.cat.color` | Цвет | Color |
| `ad.cat.openErrors` | Открыть логи → | Open logs → |
| `ad.ed.title` | РЕДАКТОР ДАННЫХ | DATA EDITOR |
| `ad.ed.sub` | // все изменяемые данные сайта в одном месте | // every editable piece of site data in one place |
| `ad.ed.categories` | Категории трат | Expense categories |
| `ad.ed.defdata` | Демо-данные и очистка | Demo data & cleanup |
| `ad.ed.myDemo` | Демо-данные (моя сессия) | Demo data (my session) |
| `ad.ed.myClear` | Очистить мои данные | Clear my data |
| `ad.ed.myCleared` | Мои данные очищены | My data cleared |
| `ad.ed.products` | Продукты: значения по умолчанию | Products: default values |
| `ad.ed.price` | Цена | Price |
| `ad.ed.kind` | Тип | Kind |
| `ad.ed.defHide` | Срок жизни (дней) | Lifetime (days) |
| `ad.ed.defHideHint` | null — не скрывать | null — keep visible |
| `ad.ed.period` | Период (дней) | Period (days) |
| `ad.ed.periodHint` | null — без периода | null — no period |
| `ad.ed.productSaved` | Продукт обновлён | Product updated |
| `ad.ed.productDeleted` | Продукт удалён | Product deleted |
| `ad.ed.productConfirm` | Удалить продукт «{name}»? | Delete product "{name}"? |
| `ad.ed.noProducts` | // продукты не найдены | // no products found |
| `ad.ed.productsNote` | // продукты текущей сессии (посетителя); в демо-данных — общие | // products of the current session (visitor); demo ones are shared |
| `ad.ed.themes` | Темы оформления | Color themes |
| `ad.ed.themeSaved` | Тема обновлена | Theme updated |
| `ad.ed.themeDeleted` | Тема удалена | Theme deleted |
| `ad.ed.themeConfirm` | Удалить тему «{name}»? | Delete theme "{name}"? |
| `ad.ed.builtin` | встроенная | built-in |
| `ad.ed.custom` | своя | custom |
| `ad.ed.themeReadonly` | встроенную тему нельзя изменить | built-in themes are read-only |
| `ad.ed.themesNote` | // цвета правятся на сайте: страница «Темы» | // colors are edited on the site: the "Themes" page |
| `ad.crm.title` | CRM · Пользователи | CRM · Users |
| `ad.crm.searchPh` | Имя или client id… | Name or client id… |
| `ad.crm.user` | Пользователь | User |
| `ad.crm.source` | Источник | Source |
| `ad.crm.registered` | Регистрация | Registered |
| `ad.crm.lastSeen` | Был на сайте | Last seen |
| `ad.crm.spent` | Сумма трат | Total spent |
| `ad.crm.openCard` | Карточка → | Card → |
| `ad.crm.sort.lastSeen` | Активность | Activity |
| `ad.crm.sort.total` | Сумма трат | Total spent |
| `ad.crm.sort.expenses` | Операции | Operations |
| `ad.crm.sort.products` | Продукты | Products |
| `ad.crm.sort.name` | Имя | Name |
| `ad.crm.empty` | // записей не найдено | // no records found |
| `ad.crm.card.back` | ← К списку | ← Back to list |
| `ad.crm.card.notFound` | // пользователь не найден | // user not found |
| `ad.crm.card.totalSpent` | Потрачено всего | Total spent |
| `ad.crm.card.operations` | Операций | Operations |
| `ad.crm.card.productsCount` | Продуктов | Products |
| `ad.crm.card.profile` | Профиль | Profile |
| `ad.crm.card.clientId` | Client ID | Client ID |
| `ad.crm.card.byCategory` | Траты по категориям | Spend by category |
| `ad.crm.card.productsList` | Продукты пользователя | User products |
| `ad.crm.card.recent` | Последние траты | Recent expenses |
| `ad.crm.card.noCategory` | Без категории | Uncategorized |
| `ad.crm.card.systemNote` | // демо-данные: записи без владельца (сид системы) | // demo data: records without owner (system seed) |

## Приложение A. Захардкоженные строки (подробно)

| HARDCODED + файл | Текущий текст | RU | EN |
|---|---|---|---|
| `components/AdminSidebar.tsx:20` (jsx) | ROOT ACCESS v1.0 | — | ROOT ACCESS v1.0 |
| `components/AdminSidebar.tsx:60` (attr:alt) | graft-soft logo | — | graft-soft logo |
| `components/AdminSidebar.tsx:63` (jsx) | graft-soft | — | graft-soft |
| `components/AdminSidebar.tsx:64` (jsx) | admin console | — | admin console |
| `components/charts/Donut.tsx:17` (str) | Прочее | Прочее | — |
| `components/charts/Donut.tsx:18` (str) | ВСЕГО | ВСЕГО | — |
| `components/Header.tsx:80` (attr:aria-label) | Тема | Тема | — |
| `components/Sidebar.tsx:21` (jsx) | EXPENSE TRACKER v2.0 | — | EXPENSE TRACKER v2.0 |
| `components/Sidebar.tsx:49` (attr:alt) | graft-soft logo | — | graft-soft logo |
| `components/Sidebar.tsx:52` (jsx) | graft-soft | — | graft-soft |
| `components/Sidebar.tsx:53` (jsx) | expense tracker | — | expense tracker |
| `app/admin/crm/page.tsx:30` (ternary) | м / ч / д | м, ч, д | m, h, d |
| `lib/api.ts:77` (template) | API unreachable | — | API unreachable |

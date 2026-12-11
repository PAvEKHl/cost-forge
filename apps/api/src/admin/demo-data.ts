import { Prisma } from '@prisma/client';

/** Демо-набор данных: единый источник для `prisma seed`, POST /api/demo-data и POST /api/admin/demo-data. */

export const DEMO_CATEGORIES: Array<{ name: string; color: string }> = [
  { name: 'Электроника', color: '#00f0ff' },
  { name: 'Продукты', color: '#b6ff00' },
  { name: 'Транспорт', color: '#ff2ec4' },
  { name: 'Железо', color: '#8b5cf6' },
  { name: 'Софт и подписки', color: '#f59e0b' },
  { name: 'Быт', color: '#38bdf8' },
];

/**
 * Демо-продукт + сценарий его последней покупки. У КАЖДОГО продукта есть «активно до»
 * (expiresInDays от сегодня) — ни одной карточки «активно до: —».
 */
export interface DemoProductDef {
  name: string;
  price: number;
  category: string;
  kind: 'food' | 'subscription' | 'asset';
  periodDays?: number; // период подписки (30/365)
  /** Срок хранения одной партии, дней — для «активно до» повседневных покупок в ленте. */
  horizonDays: number;
  /** Входит в случайную ленту повседневных покупок (1–3 в день за 60 дней). */
  daily?: boolean;
  /** Сценарий последней покупки: когда куплено и сколько дней до «активно до» (отрицательное — уже истёк). */
  lastBoughtDaysAgo: number;
  expiresInDays: number;
  /** Скрыт вручную («СКРЫТЬ») — в архиве независимо от срока. */
  hidden?: boolean;
}

/**
 * Статусы витрины (считаются от сегодняшней даты):
 *  — истекают ≤ 7 дней: Молоко, Хлеб, Энергетик, Figma → виджет «⏳ ИСТЕКАЕТ» на Дашборде не пуст;
 *  — просрочены (в пределах 30 дней, ещё во вкладке «ПРОСРОЧЕНО»): Яйца, Стейк лосося;
 *  — в архиве (≤ 6 месяцев): Йогурт и Сыр — срок вышел давно (+30 дней ожидания), Батарейки — скрыты вручную;
 *  — остальные в силе.
 */
export const DEMO_PRODUCTS: DemoProductDef[] = [
  // продукты
  { name: 'Гречка 900 г', price: 140, category: 'Продукты', kind: 'food', horizonDays: 365, daily: true, lastBoughtDaysAgo: 12, expiresInDays: 300 },
  { name: 'Картошка 5 кг', price: 380, category: 'Продукты', kind: 'food', horizonDays: 30, daily: true, lastBoughtDaysAgo: 6, expiresInDays: 24 },
  { name: 'Молоко 3,2% 1 л', price: 110, category: 'Продукты', kind: 'food', horizonDays: 7, daily: true, lastBoughtDaysAgo: 4, expiresInDays: 3 },
  { name: 'Хлеб бородинский', price: 70, category: 'Продукты', kind: 'food', horizonDays: 5, daily: true, lastBoughtDaysAgo: 3, expiresInDays: 1 },
  { name: 'Яйца 10 шт', price: 120, category: 'Продукты', kind: 'food', horizonDays: 21, daily: true, lastBoughtDaysAgo: 25, expiresInDays: -4 },
  { name: 'Кофе в зёрнах 1кг', price: 2450, category: 'Продукты', kind: 'food', horizonDays: 180, lastBoughtDaysAgo: 20, expiresInDays: 160 },
  { name: 'Стейк лосося', price: 890, category: 'Продукты', kind: 'food', horizonDays: 4, lastBoughtDaysAgo: 5, expiresInDays: -1 },
  { name: 'Энергетик, упаковка 24шт', price: 1680, category: 'Продукты', kind: 'food', horizonDays: 365, lastBoughtDaysAgo: 3, expiresInDays: 6 },
  { name: 'Йогурт натуральный', price: 95, category: 'Продукты', kind: 'food', horizonDays: 14, lastBoughtDaysAgo: 100, expiresInDays: -75 },
  { name: 'Сыр Российский', price: 520, category: 'Продукты', kind: 'food', horizonDays: 45, lastBoughtDaysAgo: 190, expiresInDays: -150 },
  // быт и транспорт
  { name: 'Фильтр для воды', price: 1250, category: 'Быт', kind: 'asset', horizonDays: 90, lastBoughtDaysAgo: 30, expiresInDays: 60 },
  { name: 'Батарейки AA, 4 шт', price: 380, category: 'Быт', kind: 'asset', horizonDays: 365, lastBoughtDaysAgo: 60, expiresInDays: 300, hidden: true },
  { name: 'Пополнение метро', price: 1000, category: 'Транспорт', kind: 'subscription', periodDays: 30, horizonDays: 30, daily: true, lastBoughtDaysAgo: 8, expiresInDays: 22 },
  // техника и железо (срок = гарантия)
  { name: 'Монитор 27" 4K IPS', price: 38990, category: 'Электроника', kind: 'asset', horizonDays: 1095, lastBoughtDaysAgo: 45, expiresInDays: 1050 },
  { name: 'Клавиатура механическая', price: 8450, category: 'Электроника', kind: 'asset', horizonDays: 730, lastBoughtDaysAgo: 120, expiresInDays: 610 },
  { name: 'SSD 2TB NVMe', price: 11200, category: 'Железо', kind: 'asset', horizonDays: 1095, lastBoughtDaysAgo: 70, expiresInDays: 1025 },
  { name: 'Видеокарта RTX 4070', price: 59990, category: 'Железо', kind: 'asset', horizonDays: 1095, lastBoughtDaysAgo: 150, expiresInDays: 945 },
  { name: 'Блок питания 850W', price: 9900, category: 'Железо', kind: 'asset', horizonDays: 1825, lastBoughtDaysAgo: 150, expiresInDays: 1675 },
  { name: 'СЖО 360мм', price: 7300, category: 'Железо', kind: 'asset', horizonDays: 1095, lastBoughtDaysAgo: 150, expiresInDays: 945 },
  // подписки
  { name: 'Подписка Figma', price: 1080, category: 'Софт и подписки', kind: 'subscription', periodDays: 30, horizonDays: 30, lastBoughtDaysAgo: 24, expiresInDays: 6 },
  { name: 'JetBrains All Products', price: 2490, category: 'Софт и подписки', kind: 'subscription', periodDays: 30, horizonDays: 30, lastBoughtDaysAgo: 8, expiresInDays: 22 },
];

export const DEMO_NOTES: Array<string | null> = [null, null, null, 'по карте *4271', 'кэшбэк 5%', 'закупка на неделю', 'для сборки', 'срочно'];

const DAY = 86400000;

/** Срок хранения партии для случайной покупки: из сценария продукта, иначе по типу (свои продукты пользователя). */
export function demoHorizonDays(p: { name?: string; kind?: string | null; periodDays?: number | null }): number {
  const def = p.name ? DEMO_PRODUCTS.find((d) => d.name === p.name) : undefined;
  if (def) return def.horizonDays;
  if ((p.kind ?? 'asset') === 'subscription') return p.periodDays ?? 30;
  if ((p.kind ?? 'asset') === 'asset') return 365;
  return 14;
}

/** «Активно до» самого продукта в демо: сегодня + expiresInDays сценария (полдень — день не плывёт по таймзонам). */
export function demoProductExpiry(p: Pick<DemoProductDef, 'expiresInDays'>, from: Date = new Date()): Date {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate(), 12, 0, 0);
  d.setDate(d.getDate() + p.expiresInDays);
  return d;
}

/** Поля продукта для create: одинаково для /demo-data, /admin/demo-data и prisma seed. */
export function demoProductData(
  p: DemoProductDef,
  categoryId: number | null | undefined,
  userId: number | null = null,
): Prisma.ProductUncheckedCreateInput {
  return {
    name: p.name,
    price: p.price,
    categoryId: categoryId ?? null,
    userId,
    kind: p.kind,
    periodDays: p.periodDays ?? null,
    expiresAt: demoProductExpiry(p),
    hiddenManually: !!p.hidden,
    archivedAt: p.hidden ? new Date(Date.now() - 40 * DAY) : null,
  };
}

/** Витринная последняя трата продукта. */
export interface DemoShowcaseExpense {
  product: string;
  daysAgo: number;
  expiresInDays: number;
}

export const DEMO_SHOWCASE: DemoShowcaseExpense[] = DEMO_PRODUCTS.map((p) => ({
  product: p.name,
  daysAgo: p.lastBoughtDaysAgo,
  expiresInDays: p.expiresInDays,
}));

/** Генерирует траты за последние `days` дней (1–3 повседневных покупки в день) + витринные последние покупки. */
export function buildDemoExpenseRows(
  products: Array<{
    id: number;
    price: Prisma.Decimal;
    categoryId: number | null;
    name?: string;
    kind?: string | null;
    periodDays?: number | null;
  }>,
  days: number,
  userId: number | null = null,
  showcase: DemoShowcaseExpense[] = [],
): Prisma.ExpenseCreateManyInput[] {
  type DemoExpenseRow = Prisma.ExpenseCreateManyInput & { date: Date };
  const rows: DemoExpenseRow[] = [];
  const now = Date.now();
  // повседневная лента — только «ходовые» продукты (еда, метро); техника покупается один раз (витрина)
  const dailyNames = new Set(DEMO_PRODUCTS.filter((p) => p.daily).map((p) => p.name));
  let pool = products.filter((p) => p.name && dailyNames.has(p.name));
  if (pool.length === 0) pool = products; // продукты пользователя без демо-имён
  if (pool.length === 0) return rows;

  for (let day = days - 1; day >= 0; day--) {
    const perDay = 1 + Math.floor(Math.random() * 3); // 1..3
    for (let i = 0; i < perDay; i++) {
      const product = pool[Math.floor(Math.random() * pool.length)];
      const qty = 1 + Math.floor(Math.random() * 3);
      const unitPrice = Number(product.price);
      const ts = now - day * DAY - Math.floor(Math.random() * 12 * 3600000);
      rows.push({
        userId,
        productId: product.id,
        categoryId: product.categoryId,
        qty,
        unitPrice: new Prisma.Decimal(unitPrice),
        total: new Prisma.Decimal(unitPrice * qty),
        note: DEMO_NOTES[Math.floor(Math.random() * DEMO_NOTES.length)],
        date: new Date(ts),
        // «активно до» обязательно у любой траты продукта: дата покупки + срок хранения партии
        expiresAt: new Date(ts + demoHorizonDays(product) * DAY),
      });
    }
  }

  // 2 самые свежие траты — БЕЗ продукта: у них живая кнопка «＋ В ПРОДУКТЫ» (обучение/тур).
  // Название кладём в name (иначе в журнале такая строка подписана «удалённый продукт»).
  const UNPROMOTED = ['Хлеб свежий', 'Молоко 2,5%'];
  const latest = [...rows].sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, UNPROMOTED.length);
  latest.forEach((row, i) => {
    row.productId = null;
    row.expiresAt = null; // трата без продукта срока не имеет
    row.name = UNPROMOTED[i];
    row.note = null;
    row.date = new Date(now - i * 3600000);
  });

  // Витрина: свежие случайные траты продукта убираем, чтобы сценарная покупка стала последней
  for (const item of showcase) {
    const product = products.find((p) => p.name === item.product);
    if (!product) continue;
    const ts = now - item.daysAgo * DAY - 3 * 3600000;
    for (let i = rows.length - 1; i >= 0; i--) {
      if (rows[i].productId === product.id && rows[i].date.getTime() > ts) rows.splice(i, 1);
    }
    const qty = 1 + Math.floor(Math.random() * 2); // 1..2
    const unitPrice = Number(product.price);
    rows.push({
      userId,
      productId: product.id,
      categoryId: product.categoryId,
      qty,
      unitPrice: new Prisma.Decimal(unitPrice),
      total: new Prisma.Decimal(unitPrice * qty),
      note: DEMO_NOTES[Math.floor(Math.random() * DEMO_NOTES.length)],
      date: new Date(ts),
      expiresAt: new Date(now + item.expiresInDays * DAY),
    });
  }
  return rows;
}

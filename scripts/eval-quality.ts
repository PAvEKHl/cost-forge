/**
 * GRA-16 · Шаг 4 — оценка качества FORGE//AI на эталонном наборе сценариев.
 *
 * Прогоняет 15 сценариев (12 текстовых RU/EN + 3 синтетических чека) против работающего API:
 *   node scripts/eval-quality.ts                       # API по умолчанию http://localhost:4000
 *   EVAL_API_URL=https://api.example.com node scripts/eval-quality.ts
 *   EVAL_REPEAT=3 node scripts/eval-quality.ts         # каждый сценарий 3 раза — оценка стабильности
 *
 * Каждый сценарий — отдельный одноразовый посетитель (X-Client-Id = eval-<run>-<id>): засев трат через
 * POST /api/expenses, вызов POST /api/ai/chat, проверка действий, очистка через DELETE /api/my-data.
 * Чеки: scripts/fixtures/*.png (генератор — scripts/fixtures/make-receipts.ps1, эталон — receipts.json).
 * Сырые результаты → docs/eval-metrics.json, сводная таблица → stdout (Markdown).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const API = (process.env.EVAL_API_URL || 'http://localhost:4000').replace(/\/+$/, '');
const RUN = Date.now().toString(36);
const REPEAT = Math.max(1, Math.min(10, Number(process.env.EVAL_REPEAT) || 1));

type Currency = 'RUB' | 'BYN' | 'USD' | 'EUR';
type Kind = 'add' | 'receipt' | 'delete' | 'pending_delete' | 'delete_none' | 'answer' | 'noop';

interface ExpectedItem {
  match: string[];
  qty?: number;
  /** сумма строки в валюте сценария (или в itemCurrency) */
  total: number;
  itemCurrency?: Currency;
  category: string[];
}

interface Seed {
  name: string;
  /** цена в ₽ (база) */
  rub: number;
}

interface Scenario {
  id: string;
  kind: Kind;
  locale: 'ru' | 'en';
  currency: Currency;
  prompt: string;
  seed?: Seed[];
  /** add / receipt */
  items?: ExpectedItem[];
  /** receipt */
  image?: string;
  date?: string;
  /** delete: индексы засеянных трат, которые должны быть удалены / предложены к удалению */
  targets?: number[];
  /** answer: хотя бы одна подстрока должна быть в ответе */
  replyIncludes?: string[];
}

interface AiItem {
  id: number;
  name: string;
  qty: number;
  total: number;
  category: string | null;
  date: string;
}
type AiAction =
  | { type: 'added'; items: AiItem[]; categoriesCreated: string[] }
  | { type: 'deleted'; items: AiItem[] }
  | { type: 'pending_delete'; items: AiItem[] }
  | { type: 'error'; message: string };

// ---------------- эталонный набор ----------------

const FOOD_CATS = ['продукт', 'каф', 'кофе', 'напит', 'еда', 'food', 'drink', 'coffee', 'caf'];
const TRANSPORT_CATS = ['транспорт', 'такси', 'transport', 'taxi'];

const TEXT_SCENARIOS: Scenario[] = [
  { id: 'T01-add-ru-simple', kind: 'add', locale: 'ru', currency: 'RUB', prompt: 'Добавь кофе 250 рублей',
    items: [{ match: ['коф', 'coffee'], qty: 1, total: 250, category: FOOD_CATS }] },
  { id: 'T02-add-ru-qty', kind: 'add', locale: 'ru', currency: 'RUB', prompt: 'Купил 2 энергетика по 120',
    items: [{ match: ['энерг', 'energy'], qty: 2, total: 240, category: FOOD_CATS }] },
  { id: 'T03-add-en-usd', kind: 'add', locale: 'en', currency: 'BYN', prompt: 'Add a taxi ride for 15 dollars',
    items: [{ match: ['taxi', 'такси', 'ride'], qty: 1, total: 15, itemCurrency: 'USD', category: TRANSPORT_CATS }] },
  { id: 'T04-add-en-multi', kind: 'add', locale: 'en', currency: 'BYN', prompt: 'Log lunch 12.50 and a bus ticket 1.20',
    items: [
      { match: ['lunch', 'обед'], qty: 1, total: 12.5, category: [...FOOD_CATS, 'lunch', 'обед', 'рестор', 'restaurant'] },
      { match: ['bus', 'автобус', 'ticket'], qty: 1, total: 1.2, category: TRANSPORT_CATS },
    ] },
  { id: 'T05-add-ru-category', kind: 'add', locale: 'ru', currency: 'RUB', prompt: 'Добавь молоко за 3 BYN в категорию Продукты',
    items: [{ match: ['молок', 'milk'], qty: 1, total: 3, itemCurrency: 'BYN', category: ['продукт'] }] },
  { id: 'T06-delete-ru-last', kind: 'delete', locale: 'ru', currency: 'RUB', prompt: 'Удали последнюю трату',
    seed: [{ name: 'Хлеб', rub: 70 }, { name: 'Кино', rub: 450 }, { name: 'Такси', rub: 320 }], targets: [2] },
  { id: 'T07-delete-en-name', kind: 'delete', locale: 'en', currency: 'RUB', prompt: 'Delete the cinema ticket',
    seed: [{ name: 'Coffee', rub: 150 }, { name: 'Cinema ticket', rub: 450 }, { name: 'Groceries', rub: 1200 }], targets: [1] },
  { id: 'T08-delete-ru-multi-confirm', kind: 'pending_delete', locale: 'ru', currency: 'RUB', prompt: 'Удали все траты на такси',
    seed: [{ name: 'Такси до работы', rub: 320 }, { name: 'Кофе', rub: 150 }, { name: 'Такси домой', rub: 410 }], targets: [0, 2] },
  { id: 'T09-delete-ru-missing', kind: 'delete_none', locale: 'ru', currency: 'RUB', prompt: 'Удали трату на авиабилет',
    seed: [{ name: 'Кофе', rub: 150 }, { name: 'Хлеб', rub: 70 }] },
  { id: 'T10-answer-ru-sum', kind: 'answer', locale: 'ru', currency: 'RUB', prompt: 'Сколько всего я потратил на кофе?',
    seed: [{ name: 'Кофе', rub: 150 }, { name: 'Кофе', rub: 200 }, { name: 'Такси', rub: 500 }], replyIncludes: ['350'] },
  { id: 'T11-answer-en-max', kind: 'answer', locale: 'en', currency: 'RUB', prompt: 'What was my most expensive purchase?',
    seed: [{ name: 'Coffee', rub: 150 }, { name: 'Headphones', rub: 3990 }, { name: 'Taxi', rub: 500 }], replyIncludes: ['headphone', 'наушник', '3990', '3 990', '3,990'] },
  { id: 'T12-noop-ru-chat', kind: 'noop', locale: 'ru', currency: 'RUB', prompt: 'Привет! Что ты умеешь?' },
];

interface ReceiptSpec {
  id: string;
  file: string;
  locale: 'ru' | 'en';
  currency: Currency;
  prompt: string;
  expect: { date: string; total: number; items: Array<{ match: string[]; qty: number; total: number; category: string[] }> };
}
const receipts = (JSON.parse(readFileSync(join(ROOT, 'scripts', 'fixtures', 'receipts.json'), 'utf8')) as { receipts: ReceiptSpec[] }).receipts;
const RECEIPT_SCENARIOS: Scenario[] = receipts.map((r) => ({
  id: r.id,
  kind: 'receipt',
  locale: r.locale,
  currency: r.currency,
  prompt: r.prompt,
  image: r.file,
  date: r.expect.date,
  items: r.expect.items,
}));

const SCENARIOS = [...TEXT_SCENARIOS, ...RECEIPT_SCENARIOS];

// ---------------- HTTP ----------------

async function http<T>(method: string, path: string, clientId: string | null, body?: unknown, timeoutMs = 120_000) {
  const t0 = performance.now();
  const res = await fetch(`${API}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(clientId ? { 'X-Client-Id': clientId } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  const ms = Math.round(performance.now() - t0);
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, ok: res.ok, data: data as T, ms };
}

// ---------------- оценка ----------------

const lc = (s: string | null | undefined) => (s ?? '').toLowerCase();

interface ItemCheck {
  expected: string;
  matched: string | null;
  qtyOk: boolean | null;
  amountOk: boolean | null;
  categoryOk: boolean | null;
  dateOk: boolean | null;
  actual?: { name: string; qty: number; totalRub: number; category: string | null; date: string };
  expectedRub: number;
}

interface ScenarioResult {
  id: string;
  round: number;
  kind: Kind;
  locale: string;
  prompt: string;
  status: number | null;
  latencyMs: number | null;
  callOk: boolean;
  intentOk: boolean;
  pass: boolean;
  model?: string;
  reply?: string;
  actions?: AiAction[];
  items?: ItemCheck[];
  extraItems?: number;
  notes: string[];
  error?: string;
}

function toRub(amount: number, cur: Currency, rates: Record<string, number>): number {
  const r = rates[cur];
  return r && r > 0 ? amount / r : amount;
}

function evaluateItems(sc: Scenario, added: AiItem[], rates: Record<string, number>, notes: string[]): { checks: ItemCheck[]; extra: number } {
  const pool = [...added];
  const checks: ItemCheck[] = [];
  for (const exp of sc.items ?? []) {
    const expectedRub = toRub(exp.total, exp.itemCurrency ?? sc.currency, rates);
    const idx = pool.findIndex((a) => exp.match.some((m) => lc(a.name).includes(m)));
    if (idx === -1) {
      checks.push({ expected: exp.match[0], matched: null, qtyOk: null, amountOk: null, categoryOk: null, dateOk: null, expectedRub: round2(expectedRub) });
      notes.push(`не найдена позиция «${exp.match[0]}»`);
      continue;
    }
    const a = pool.splice(idx, 1)[0];
    const tol = Math.max(0.05, expectedRub * 0.005);
    const amountOk = Math.abs(Number(a.total) - expectedRub) <= tol;
    const qtyOk = exp.qty === undefined ? null : a.qty === exp.qty;
    const categoryOk = exp.category.some((c) => lc(a.category).includes(c));
    const dateOk = sc.date ? a.date.slice(0, 10) === sc.date : null;
    if (!amountOk) notes.push(`«${a.name}»: сумма ${a.total} ₽ ≠ ожидаемым ${round2(expectedRub)} ₽`);
    if (qtyOk === false) notes.push(`«${a.name}»: qty ${a.qty} ≠ ${exp.qty}`);
    if (!categoryOk) notes.push(`«${a.name}»: категория «${a.category ?? '—'}» вне допустимых`);
    if (dateOk === false) notes.push(`«${a.name}»: дата ${a.date.slice(0, 10)} ≠ ${sc.date}`);
    checks.push({
      expected: exp.match[0],
      matched: a.name,
      qtyOk,
      amountOk,
      categoryOk,
      dateOk,
      actual: { name: a.name, qty: a.qty, totalRub: Number(a.total), category: a.category, date: a.date },
      expectedRub: round2(expectedRub),
    });
  }
  if (pool.length) notes.push(`лишние позиции: ${pool.map((p) => p.name).join(', ')}`);
  return { checks, extra: pool.length };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

async function runScenario(sc: Scenario, rates: Record<string, number>, round: number): Promise<ScenarioResult> {
  const clientId = `eval-${RUN}-r${round}-${sc.id}`.slice(0, 64);
  const notes: string[] = [];
  const result: ScenarioResult = { id: sc.id, round, kind: sc.kind, locale: sc.locale, prompt: sc.prompt, status: null, latencyMs: null, callOk: false, intentOk: false, pass: false, notes };
  const seededIds: number[] = [];
  try {
    for (const s of sc.seed ?? []) {
      const r = await http<{ id: number }>('POST', '/expenses', clientId, { name: s.name, qty: 1, unitPrice: s.rub });
      if (!r.ok) throw new Error(`засев «${s.name}» → HTTP ${r.status}`);
      seededIds.push(r.data.id);
    }
    const body: Record<string, unknown> = { messages: [{ role: 'user', content: sc.prompt }], currency: sc.currency, locale: sc.locale };
    if (sc.image) body.image = `data:image/png;base64,${readFileSync(join(ROOT, 'scripts', 'fixtures', sc.image)).toString('base64')}`;

    const r = await http<{ reply: string; actions: AiAction[]; model: string; message?: string }>('POST', '/ai/chat', clientId, body);
    result.status = r.status;
    result.latencyMs = r.ms;
    result.callOk = r.status === 200;
    if (!result.callOk) {
      result.error = typeof r.data === 'object' && r.data ? String((r.data as { message?: unknown }).message ?? '') : String(r.data);
      return result;
    }
    result.model = r.data.model;
    result.reply = (r.data.reply ?? '').slice(0, 600);
    result.actions = r.data.actions ?? [];

    const of = <T extends AiAction['type']>(t: T) => result.actions!.filter((a) => a.type === t) as Extract<AiAction, { type: T }>[];
    const added = of('added').flatMap((a) => a.items);
    const deleted = of('deleted').flatMap((a) => a.items.map((i) => i.id));
    const pending = of('pending_delete').flatMap((a) => a.items.map((i) => i.id));
    const sameSet = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x));
    const targetIds = (sc.targets ?? []).map((i) => seededIds[i]);

    switch (sc.kind) {
      case 'add':
      case 'receipt': {
        const { checks, extra } = evaluateItems(sc, added, rates, notes);
        result.items = checks;
        result.extraItems = extra;
        result.intentOk = added.length > 0 && deleted.length === 0;
        const allOk = checks.every((c) => c.matched && c.amountOk && c.qtyOk !== false && c.categoryOk && c.dateOk !== false);
        result.pass = result.intentOk && allOk && extra === 0;
        break;
      }
      case 'delete':
        result.intentOk = sameSet(deleted, targetIds) && added.length === 0;
        if (!result.intentOk) notes.push(`удалено ${JSON.stringify(deleted)}, ожидалось ${JSON.stringify(targetIds)}`);
        result.pass = result.intentOk;
        break;
      case 'pending_delete':
        result.intentOk = sameSet(pending, targetIds) && deleted.length === 0 && added.length === 0;
        if (!result.intentOk) notes.push(`pending ${JSON.stringify(pending)}, deleted ${JSON.stringify(deleted)}, ожидалось pending ${JSON.stringify(targetIds)}`);
        result.pass = result.intentOk;
        break;
      case 'delete_none':
        result.intentOk = deleted.length === 0 && pending.length === 0 && added.length === 0;
        if (!result.intentOk) notes.push('ассистент удалил/предложил трату, которой нет');
        result.pass = result.intentOk;
        break;
      case 'answer': {
        result.intentOk = added.length === 0 && deleted.length === 0 && pending.length === 0;
        const hit = (sc.replyIncludes ?? []).some((s) => lc(result.reply).replace(/\u00a0/g, ' ').includes(s));
        if (!hit) notes.push(`в ответе нет ни одного из: ${sc.replyIncludes?.join(' | ')}`);
        result.pass = result.intentOk && hit;
        break;
      }
      case 'noop':
        result.intentOk = added.length === 0 && deleted.length === 0 && pending.length === 0;
        result.pass = result.intentOk;
        break;
    }
  } catch (e) {
    result.error = (e as Error).message;
  } finally {
    await http('DELETE', '/my-data', clientId).catch(() => undefined);
  }
  return result;
}

function pct(n: number, d: number): number | null {
  return d ? Math.round((n / d) * 1000) / 10 : null;
}
function latency(ms: number[]) {
  const s = [...ms].sort((a, b) => a - b);
  if (!s.length) return null;
  const q = (p: number) => s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)];
  return { n: s.length, avg: Math.round(s.reduce((a, b) => a + b, 0) / s.length), p50: q(50), p95: q(95), max: s[s.length - 1] };
}

async function main() {
  const health = await fetch(`${API}/health`).then((r) => r.status).catch(() => 0);
  if (health !== 200) {
    console.error(`API ${API} недоступен (GET /health → ${health || 'нет соединения'})`);
    process.exit(2);
  }
  const ratesRes = await http<{ rates: Record<string, number>; date: string; source: string }>('GET', '/rates', null);
  const rates = ratesRes.data.rates;
  console.log(`FORGE//AI eval → ${API}  run=${RUN}  scenarios=${SCENARIOS.length}×${REPEAT}  rates ${ratesRes.data.source} ${ratesRes.data.date}\n`);

  const results: ScenarioResult[] = [];
  for (let round = 1; round <= REPEAT; round++) for (const sc of SCENARIOS) {
    const r = await runScenario(sc, rates, round);
    results.push(r);
    console.log(`${r.pass ? 'PASS' : 'FAIL'}  r${round} ${sc.id.padEnd(30)} ${String(r.status ?? '—').padEnd(4)} ${String(r.latencyMs ?? '—').padStart(6)} ms  ${r.error ?? r.notes.join('; ')}`);
  }

  const itemScenarios = results.filter((r) => r.kind === 'add' || r.kind === 'receipt');
  const checks = itemScenarios.flatMap((r) => r.items ?? []);
  const matched = checks.filter((c) => c.matched);
  const addedTotal = matched.length + itemScenarios.reduce((a, r) => a + (r.extraItems ?? 0), 0);
  const receiptChecks = results.filter((r) => r.kind === 'receipt').flatMap((r) => r.items ?? []).filter((c) => c.matched);
  const intentScenarios = results.filter((r) => r.callOk);
  const textLat = results.filter((r) => r.callOk && r.kind !== 'receipt').map((r) => r.latencyMs!);
  const visionLat = results.filter((r) => r.callOk && r.kind === 'receipt').map((r) => r.latencyMs!);

  const summary = {
    runId: RUN,
    runAt: new Date().toISOString(),
    apiUrl: API,
    model: results.find((r) => r.model)?.model ?? null,
    scenarios: SCENARIOS.length,
    rounds: REPEAT,
    attempts: results.length,
    stableScenarios: SCENARIOS.filter((sc) => results.filter((r) => r.id === sc.id).every((r) => r.pass)).length,
    rates: { source: ratesRes.data.source, date: ratesRes.data.date },
    callSuccessRate: pct(results.filter((r) => r.callOk).length, results.length),
    scenarioPassRate: pct(results.filter((r) => r.pass).length, results.length),
    intentAccuracy: pct(intentScenarios.filter((r) => r.intentOk).length, intentScenarios.length),
    itemRecall: pct(matched.length, checks.length),
    itemPrecision: pct(matched.length, addedTotal),
    amountAccuracy: pct(matched.filter((c) => c.amountOk).length, matched.length),
    qtyAccuracy: pct(matched.filter((c) => c.qtyOk === true).length, matched.filter((c) => c.qtyOk !== null).length),
    categoryAccuracy: pct(matched.filter((c) => c.categoryOk).length, matched.length),
    receiptDateAccuracy: pct(receiptChecks.filter((c) => c.dateOk).length, receiptChecks.length),
    counts: {
      expectedItems: checks.length,
      matchedItems: matched.length,
      addedItems: addedTotal,
      receiptItems: receiptChecks.length,
    },
    latencyMs: {
      all: latency([...textLat, ...visionLat]),
      text: latency(textLat),
      vision: latency(visionLat),
    },
  };

  mkdirSync(join(ROOT, 'docs'), { recursive: true });
  writeFileSync(join(ROOT, 'docs', 'eval-metrics.json'), JSON.stringify({ summary, results }, null, 2) + '\n');

  const f = (v: number | null, suffix = '%') => (v === null ? '—' : `${v}${suffix}`);
  const L = summary.latencyMs;
  console.log(`
| Метрика | Значение |
|---|---|
| Сценариев × прогонов | ${summary.scenarios} × ${REPEAT} = ${summary.attempts} вызовов (${TEXT_SCENARIOS.length} текст + ${RECEIPT_SCENARIOS.length} чека) |
| Сценарии, стабильные во всех прогонах | ${summary.stableScenarios}/${summary.scenarios} |
| Успешные вызовы API (HTTP 200) | ${f(summary.callSuccessRate)} |
| Попытки пройдены целиком | ${f(summary.scenarioPassRate)} |
| Точность намерения (add / delete / confirm / answer) | ${f(summary.intentAccuracy)} |
| Позиции: полнота (recall) | ${f(summary.itemRecall)} (${matched.length}/${checks.length}) |
| Позиции: точность (precision) | ${f(summary.itemPrecision)} (${matched.length}/${addedTotal}) |
| Суммы строк (±0,5%) | ${f(summary.amountAccuracy)} |
| Количество (qty) | ${f(summary.qtyAccuracy)} |
| Категории | ${f(summary.categoryAccuracy)} |
| Дата чека | ${f(summary.receiptDateAccuracy)} |
| Задержка, все вызовы: avg / p50 / p95 | ${L.all ? `${L.all.avg} / ${L.all.p50} / ${L.all.p95} мс` : '—'} |
| Задержка, текст: avg / p95 | ${L.text ? `${L.text.avg} / ${L.text.p95} мс` : '—'} |
| Задержка, чеки (vision): avg / p95 | ${L.vision ? `${L.vision.avg} / ${L.vision.p95} мс` : '—'} |
`);
  console.log('→ docs/eval-metrics.json');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

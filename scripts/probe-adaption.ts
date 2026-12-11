/**
 * GRA-16 · Шаг 2 — проба внешнего API Adaption Labs (OpenAI-совместимый /chat/completions).
 *
 * Запуск (Node >= 22.18 / 23.6 исполняет .ts напрямую):
 *   node scripts/probe-adaption.ts            # 3 текстовых + 2 vision-вызова + проверки ошибок
 *   PROBE_RUNS=5 node scripts/probe-adaption.ts
 *
 * Читает ADAPTIONLABS_* из apps/api/.env (уже заданные переменные окружения приоритетнее).
 * Ключ никогда не печатается и вычищается из сохраняемых тел ответов.
 * Сырые результаты: docs/probe-results.json
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');

function loadEnv(file: string): void {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || process.env[m[1]] !== undefined) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    process.env[m[1]] = v;
  }
}
loadEnv(join(ROOT, 'apps', 'api', '.env'));

const KEY = process.env.ADAPTIONLABS_API_KEY?.trim() ?? '';
const BASE = (process.env.ADAPTIONLABS_BASE_URL?.trim() || 'https://api.prod.adaptionlabs.ai/api/v1').replace(/\/+$/, '');
const MODEL = process.env.ADAPTIONLABS_MODEL?.trim() || 'gemma-4-31b-it';
const VISION_MODEL = process.env.ADAPTIONLABS_VISION_MODEL?.trim() || MODEL;
const RUNS = Math.max(1, Number(process.env.PROBE_RUNS) || 3);
const VISION_RUNS = Math.max(1, Math.min(RUNS, 2));

if (!KEY) {
  console.error('ADAPTIONLABS_API_KEY не задан (apps/api/.env) — проба невозможна.');
  process.exit(2);
}

/** Убираем ключ из любого текста, который печатаем или сохраняем. */
const redact = (s: string): string => (KEY ? s.split(KEY).join('<redacted>') : s);

interface CallResult {
  name: string;
  ok: boolean;
  status: number | null;
  ms: number;
  error?: string;
  bodySnippet?: string;
  content?: string;
  usage?: unknown;
  expectation: string;
  passed: boolean;
  /** info — исход фиксируется, но не влияет на итог PASS/FAIL */
  info?: boolean;
}

type Msg = { role: 'system' | 'user'; content: unknown };

async function call(
  name: string,
  opts: { model?: string; key?: string; messages: Msg[]; timeoutMs?: number; path?: string; method?: string; info?: boolean },
  expectation: string,
  check: (r: CallResult) => boolean,
): Promise<CallResult> {
  const t0 = performance.now();
  const r: CallResult = { name, ok: false, status: null, ms: 0, expectation, passed: false, info: opts.info };
  try {
    const res = await fetch(`${BASE}${opts.path ?? '/chat/completions'}`, {
      method: opts.method ?? 'POST',
      headers: { Authorization: `Bearer ${opts.key ?? KEY}`, 'Content-Type': 'application/json' },
      body: opts.method === 'GET' ? undefined : JSON.stringify({ model: opts.model ?? MODEL, messages: opts.messages, temperature: 0, max_tokens: 200 }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 90_000),
    });
    const text = await res.text();
    r.status = res.status;
    r.ok = res.ok;
    if (res.ok) {
      try {
        const data = JSON.parse(text) as { choices?: Array<{ message?: { content?: unknown } }>; usage?: unknown; data?: unknown[] };
        const c = data.choices?.[0]?.message?.content;
        r.content = typeof c === 'string' ? c.slice(0, 300) : Array.isArray(data.data) ? `models: ${data.data.length}` : undefined;
        r.usage = data.usage;
      } catch {
        r.bodySnippet = redact(text.slice(0, 300));
      }
    } else {
      r.bodySnippet = redact(text.slice(0, 300));
    }
  } catch (e) {
    const err = e as Error & { cause?: { code?: string; message?: string } };
    const cause = err.cause ? ` (cause: ${err.cause.code ?? ''} ${redact(err.cause.message ?? '')})`.replace(/\s+\)/, ')') : '';
    r.error = `${err.name}: ${redact(err.message)}${cause}`;
  }
  r.ms = Math.round(performance.now() - t0);
  r.passed = check(r);
  const mark = r.info ? 'INFO' : r.passed ? 'PASS' : 'FAIL';
  console.log(`${mark}  ${name.padEnd(28)} status=${String(r.status ?? '—').padEnd(4)} ${String(r.ms).padStart(6)} ms  ${r.error ?? r.content?.replace(/\s+/g, ' ').slice(0, 70) ?? r.bodySnippet?.replace(/\s+/g, ' ').slice(0, 70) ?? ''}`);
  return r;
}

function stats(ms: number[]) {
  const s = [...ms].sort((a, b) => a - b);
  const pct = (p: number) => s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)];
  const avg = Math.round(s.reduce((a, b) => a + b, 0) / (s.length || 1));
  return { n: s.length, min: s[0], avg, p50: pct(50), p95: pct(95), max: s[s.length - 1] };
}

async function main() {
  console.log(`Adaption Labs probe → ${BASE}  model=${MODEL}  vision=${VISION_MODEL}  runs=${RUNS}\n`);
  const results: CallResult[] = [];

  // 1) список моделей (OpenAI-совместимый GET /models) — информативно
  results.push(await call('models.list', { path: '/models', method: 'GET', messages: [] }, '200 и список моделей (если эндпоинт поддерживается)', (r) => r.status !== null));

  // 2) текстовые вызовы
  const textMsgs: Msg[] = [
    { role: 'system', content: 'Reply with exactly one JSON object and nothing else.' },
    { role: 'user', content: 'Return {"ok": true, "sum": <the result of 17 + 25>}' },
  ];
  for (let i = 1; i <= RUNS; i++) {
    results.push(await call(`text #${i}`, { messages: textMsgs }, '200 и JSON с sum=42', (r) => r.ok && /"sum"\s*:\s*42/.test(r.content ?? '')));
  }

  // 3) vision: синтетический чек (scripts/fixtures/receipt-cafe-en.png, TOTAL 14.00)
  const png = readFileSync(join(ROOT, 'scripts', 'fixtures', 'receipt-cafe-en.png')).toString('base64');
  const visionMsgs: Msg[] = [
    {
      role: 'user',
      content: [
        { type: 'text', text: 'What is the TOTAL amount on this receipt? Answer with the number only.' },
        { type: 'image_url', image_url: { url: `data:image/png;base64,${png}` } },
      ],
    },
  ];
  for (let i = 1; i <= VISION_RUNS; i++) {
    results.push(await call(`vision #${i}`, { model: VISION_MODEL, messages: visionMsgs }, '200 и ответ 14 / 14.00', (r) => r.ok && /\b14(?:[.,]00?)?\b/.test(r.content ?? '')));
  }

  // 4) обработка ошибок
  results.push(await call('error: invalid key', { key: 'invalid-key-for-probe', messages: textMsgs }, '401/403, без утечки деталей', (r) => r.status === 401 || r.status === 403));
  results.push(await call('error: unknown model', { model: 'no-such-model-gra16', messages: textMsgs }, '4xx (400/404/422)', (r) => r.status !== null && r.status >= 400 && r.status < 500));
  results.push(
    await call(
      'error: non-image payload',
      { model: VISION_MODEL, timeoutMs: 30_000, info: true, messages: [{ role: 'user', content: [{ type: 'text', text: 'Describe the image.' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,bm90LWFuLWltYWdl' } }] }] },
      'информативно: как апстрим реагирует на битое изображение',
      () => true,
    ),
  );
  results.push(await call('timeout: 300 ms budget', { messages: textMsgs, timeoutMs: 300 }, 'клиентский TimeoutError через ~300 мс', (r) => (r.error ?? '').startsWith('TimeoutError')));

  const text = stats(results.filter((r) => r.name.startsWith('text') && r.ok).map((r) => r.ms));
  const vision = stats(results.filter((r) => r.name.startsWith('vision') && r.ok).map((r) => r.ms));
  const summary = {
    runAt: new Date().toISOString(),
    baseUrl: BASE,
    model: MODEL,
    visionModel: VISION_MODEL,
    nodeVersion: process.versions.node,
    latencyMs: { text, vision },
    passed: results.filter((r) => r.passed && !r.info).length,
    total: results.filter((r) => !r.info).length,
  };
  console.log(`\ntext   latency: n=${text.n} min=${text.min} avg=${text.avg} p50=${text.p50} p95=${text.p95} max=${text.max} ms`);
  console.log(`vision latency: n=${vision.n} min=${vision.min} avg=${vision.avg} p50=${vision.p50} p95=${vision.p95} max=${vision.max} ms`);
  console.log(`checks: ${summary.passed}/${summary.total} passed`);

  mkdirSync(join(ROOT, 'docs'), { recursive: true });
  // история прогонов: каждый запуск дописывается (задержки апстрима заметно гуляют между прогонами)
  const out = join(ROOT, 'docs', 'probe-results.json');
  let runs: unknown[] = [];
  if (existsSync(out)) {
    try {
      const prev = JSON.parse(readFileSync(out, 'utf8')) as { runs?: unknown[]; summary?: unknown; results?: unknown };
      runs = Array.isArray(prev.runs) ? prev.runs : prev.summary ? [{ summary: prev.summary, results: prev.results }] : [];
    } catch {
      runs = [];
    }
  }
  runs.push({ summary, results });
  writeFileSync(out, JSON.stringify({ runs }, null, 2) + '\n');
  console.log(`→ docs/probe-results.json (прогонов в истории: ${runs.length})`);
}

main().catch((e) => {
  console.error(redact(String((e as Error)?.stack ?? e)));
  process.exit(1);
});

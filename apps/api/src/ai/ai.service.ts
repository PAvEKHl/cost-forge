import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ExpensesService } from '../expenses/expenses.service';
import { CurrencyCode, frozenRates, rateOf, Rates } from '../common/money';
import { RatesService } from '../rates/rates.service';
import { AiChatDto } from './dto/ai.dto';
import { resolveCategory, visibleCategories } from '../common/categories';

/** Строка траты в ответе ассистента (суммы — в базе ₽, фронт сам переводит в валюту отображения). */
export interface AiExpenseItem {
  id: number;
  name: string;
  qty: number;
  total: number;
  /** Курсы, закреплённые за тратой. */
  rates: Rates | null;
  category: string | null;
  date: string;
}

export type AiAction =
  | { type: 'added'; items: AiExpenseItem[]; categoriesCreated: string[] }
  | { type: 'deleted'; items: AiExpenseItem[] }
  | { type: 'pending_delete'; items: AiExpenseItem[] }
  | { type: 'error'; message: string };

export interface AiChatResult {
  reply: string;
  actions: AiAction[];
  model: string;
}

/** Что модель обязана вернуть (строгий JSON, без нативного tool-calling — работает с любой chat-моделью). */
interface AiPlan {
  reply?: unknown;
  add?: unknown;
  delete?: unknown;
}

type ChatContent = string | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }>;
interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: ChatContent;
}

const SUPPORTED_CURRENCIES = ['BYN', 'RUB', 'USD', 'EUR'] as const;
const CURRENCY_SYMBOL: Record<string, string> = { BYN: 'Br', RUB: '₽', USD: '$', EUR: '€' };
const CATEGORY_COLORS = ['#00f0ff', '#b6ff00', '#ff2ec4', '#ffb800', '#7c5cff', '#00ff9c', '#ff6b35', '#4da3ff'];
const RECENT_LIMIT = 40;
const MAX_ADD_PER_REQUEST = 60;
/** Простая защита ключа от флуда: не больше N запросов в минуту на посетителя. */
const RATE_LIMIT_PER_MIN = 20;

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly expenses: ExpensesService,
    private readonly rates: RatesService,
  ) {}

  // ---------- конфиг (читается при каждом вызове — можно поменять .env и перезапустить API) ----------

  private config() {
    const apiKey = process.env.ADAPTIONLABS_API_KEY?.trim();
    const baseUrl = (process.env.ADAPTIONLABS_BASE_URL?.trim() || 'https://api.prod.adaptionlabs.ai/api/v1').replace(/\/+$/, '');
    const model = process.env.ADAPTIONLABS_MODEL?.trim() || 'gemma-4-31b-it';
    const visionModel = process.env.ADAPTIONLABS_VISION_MODEL?.trim() || model;
    return { apiKey, baseUrl, model, visionModel };
  }

  private rateLimit(clientId: string) {
    const now = Date.now();
    const list = (this.hits.get(clientId) ?? []).filter((t) => now - t < 60_000);
    if (list.length >= RATE_LIMIT_PER_MIN) {
      throw new HttpException('Слишком много запросов к ассистенту — подождите минуту', HttpStatus.TOO_MANY_REQUESTS);
    }
    list.push(now);
    this.hits.set(clientId, list);
  }

  // ---------- основной сценарий ----------

  async chat(dto: AiChatDto, userId: number, clientId: string): Promise<AiChatResult> {
    const cfg = this.config();
    if (!cfg.apiKey) throw new ServiceUnavailableException('AI-ассистент не настроен: нет ADAPTIONLABS_API_KEY в apps/api/.env');
    this.rateLimit(clientId);

    const last = dto.messages[dto.messages.length - 1];
    if (last.role !== 'user') throw new BadRequestException('Последнее сообщение должно быть от пользователя');

    const currency = this.normCurrency(dto.currency) ?? 'BYN';
    const locale = dto.locale ?? 'ru';
    const image = dto.image ? this.normImage(dto.image) : null;

    const [{ rates }, categories, recent] = await Promise.all([
      this.rates.getRates(),
      this.prisma.category.findMany({ where: visibleCategories(userId), select: { id: true, name: true }, orderBy: { name: 'asc' }, take: 80 }),
      this.prisma.expense.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: RECENT_LIMIT,
        include: { product: { select: { name: true } }, category: { select: { name: true } } },
      }),
    ]);
    const recentLines = recent.map((e) => {
      const name = e.name ?? e.product?.name ?? '—';
      const rate = rateOf(frozenRates(e.rates) ?? rates, currency);
      const unit = (Number(e.unitPrice) * rate).toFixed(2);
      const total = (Number(e.total) * rate).toFixed(2);
      return `#${e.id} | ${e.date.toISOString().slice(0, 10)} | ${name} | ${e.category?.name ?? '—'} | ${e.qty} × ${unit} = ${total}${e.note ? ` | note: ${e.note}` : ''}`;
    });

    const system = this.systemPrompt({
      today: localIsoDate(new Date()),
      currency,
      locale,
      categories: categories.map((c) => c.name),
      recent: recentLines,
    });

    const history: ChatMessage[] = dto.messages.slice(-16).map((m, i, arr) => {
      const isLast = i === arr.length - 1;
      if (isLast && image) {
        const text = m.content.trim() || (locale === 'en' ? 'Parse this receipt and add the items.' : 'Распознай этот чек и добавь позиции.');
        return { role: 'user', content: [{ type: 'text', text }, { type: 'image_url', image_url: { url: image } }] };
      }
      return { role: m.role, content: m.content };
    });

    const model = image ? cfg.visionModel : cfg.model;
    const raw = await this.complete(cfg.baseUrl, cfg.apiKey, model, [{ role: 'system', content: system }, ...history]);
    const plan = parsePlan(raw);

    const actions: AiAction[] = [];
    const reply = typeof plan.reply === 'string' ? plan.reply.trim() : '';

    // --- добавление ---
    if (Array.isArray(plan.add) && plan.add.length) {
      const res = await this.addItems(plan.add.slice(0, MAX_ADD_PER_REQUEST), userId, currency);
      if (res.items.length) actions.push({ type: 'added', items: res.items, categoriesCreated: res.categoriesCreated });
      for (const message of res.errors) actions.push({ type: 'error', message });
    }

    // --- удаление: только id из списка трат ЭТОГО посетителя ---
    if (Array.isArray(plan.delete) && plan.delete.length) {
      const ids = [...new Set(plan.delete.map((x) => Number(String(x).replace('#', ''))).filter((n) => Number.isInteger(n) && n > 0))];
      const owned = ids.length
        ? await this.prisma.expense.findMany({
            where: { id: { in: ids }, userId },
            include: { product: { select: { name: true } }, category: { select: { name: true } } },
          })
        : [];
      if (owned.length === 0) {
        actions.push({ type: 'error', message: locale === 'en' ? 'No matching expense found to delete' : 'Подходящая трата для удаления не найдена' });
      } else if (owned.length === 1) {
        // одна однозначная трата — удаляем сразу и сообщаем, что именно удалено
        await this.expenses.remove(owned[0].id, userId);
        actions.push({ type: 'deleted', items: owned.map(toItem) });
      } else {
        // несколько — только после явного подтверждения пользователем (POST /ai/confirm-delete)
        actions.push({ type: 'pending_delete', items: owned.map(toItem) });
      }
    }

    return { reply, actions, model };
  }

  /** Подтверждённое удаление (после pending_delete). Каждая строка ещё раз проверяется на владельца. */
  async confirmDelete(ids: number[], userId: number): Promise<{ actions: AiAction[] }> {
    const owned = await this.prisma.expense.findMany({
      where: { id: { in: ids }, userId },
      include: { product: { select: { name: true } }, category: { select: { name: true } } },
    });
    if (!owned.length) throw new NotFoundException('Траты не найдены');
    const deleted: AiExpenseItem[] = [];
    for (const e of owned) {
      try {
        await this.expenses.remove(e.id, userId);
        deleted.push(toItem(e));
      } catch {
        // уже удалена параллельно — пропускаем
      }
    }
    return { actions: [{ type: 'deleted', items: deleted }] };
  }

  // ---------- добавление позиций ----------

  private async addItems(rawItems: unknown[], userId: number, defaultCurrency: CurrencyCode) {
    const items: AiExpenseItem[] = [];
    const errors: string[] = [];
    const categoriesCreated: string[] = [];
    const catCache = new Map<string, { id: number; name: string }>();

    for (const raw of rawItems) {
      if (!raw || typeof raw !== 'object') continue;
      const r = raw as Record<string, unknown>;

      const name = String(r.name ?? '').trim().slice(0, 200);
      if (!name) {
        errors.push('Пропущена позиция без названия');
        continue;
      }

      let qty = Number(r.qty ?? 1);
      let unit = Number(r.unitPrice);
      const lineTotal = Number(r.total);
      let note = typeof r.note === 'string' && r.note.trim() ? r.note.trim().slice(0, 200) : undefined;

      if (!Number.isFinite(qty) || qty <= 0) qty = 1;
      if ((!Number.isFinite(unit) || unit <= 0) && Number.isFinite(lineTotal) && lineTotal > 0) unit = lineTotal / qty;
      // дробное количество (вес) — в журнале qty целое: пишем одной строкой на сумму позиции
      if (!Number.isInteger(qty)) {
        const sum = unit * qty;
        note = [note, `${qty}`].filter(Boolean).join(' · ').slice(0, 200);
        qty = 1;
        unit = sum;
      }
      qty = Math.min(Math.round(qty), 9999);
      if (!Number.isFinite(unit) || unit <= 0) {
        errors.push(`«${name}»: не удалось определить цену`);
        continue;
      }

      const cur = this.normCurrency(r.currency) ?? defaultCurrency;

      let categoryId: number | undefined;
      const catName = typeof r.category === 'string' ? r.category.trim().slice(0, 60) : '';
      if (catName) {
        const key = catName.toLowerCase();
        let cat = catCache.get(key);
        if (!cat) {
          // свои + встроенные категории; новая создаётся личной (чужие недоступны)
          const color = CATEGORY_COLORS[(await this.prisma.category.count({ where: { userId } })) % CATEGORY_COLORS.length];
          const res = await resolveCategory(this.prisma, userId, catName, color);
          cat = { id: res.category.id, name: res.category.name };
          if (res.created) categoriesCreated.push(cat.name);
          if (cat) catCache.set(key, cat);
        }
        categoryId = cat?.id;
      }

      try {
        const created = await this.expenses.create(
          { qty, unitPrice: unit, currency: cur, name, categoryId, note, date: this.normDate(r.date) },
          userId,
        );
        items.push({
          id: created.id,
          name,
          qty: created.qty,
          total: created.total,
          rates: frozenRates(created.rates),
          category: created.category?.name ?? null,
          date: created.date.toISOString(),
        });
      } catch (e) {
        errors.push(`«${name}»: ${(e as Error).message}`);
      }
    }
    return { items, errors, categoriesCreated };
  }

  // ---------- вызов adaptionlabs.ai (OpenAI-совместимый /chat/completions) ----------

  private async complete(baseUrl: string, apiKey: string, model: string, messages: ChatMessage[]): Promise<string> {
    let res: Response;
    try {
      res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, messages, temperature: 0.1, max_tokens: 4000 }),
        signal: AbortSignal.timeout(90_000),
      });
    } catch (e) {
      this.logger.warn(`adaptionlabs.ai недоступен: ${(e as Error).message}`);
      throw new BadGatewayException('AI-сервис недоступен, попробуйте позже');
    }
    const text = await res.text();
    if (!res.ok) {
      this.logger.warn(`adaptionlabs.ai ${res.status} (model=${model}): ${text.slice(0, 500)}`);
      throw new BadGatewayException(`AI-сервис ответил ${res.status}${res.status === 404 || res.status === 400 ? ` — проверьте ADAPTIONLABS_MODEL (${model})` : ''}`);
    }
    let data: { choices?: Array<{ message?: { content?: unknown } }> };
    try {
      data = JSON.parse(text);
    } catch {
      throw new BadGatewayException('AI-сервис вернул некорректный ответ');
    }
    const content = data.choices?.[0]?.message?.content;
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) {
      return content.map((p) => (p && typeof p === 'object' && 'text' in p ? String((p as { text: unknown }).text) : '')).join('');
    }
    throw new BadGatewayException('AI-сервис вернул пустой ответ');
  }

  // ---------- промпт ----------

  private systemPrompt(p: { today: string; currency: string; locale: string; categories: string[]; recent: string[] }) {
    return [
      'You are FORGE//AI, the built-in assistant of COST//FORGE — a personal expense tracker with a cyberpunk UI.',
      `Today is ${p.today}. The user's display currency is ${p.currency} (${CURRENCY_SYMBOL[p.currency] ?? p.currency}). UI language: ${p.locale}.`,
      '',
      'APP SECTIONS — always use these names (RU / EN), never call a section «Продукты» / "Products":',
      '- «Траты» / "Expenses": the financial journal — what was bought, price, quantity, category and date. Everything you add goes here.',
      '- «Сроки» / "Expiries": the validity & expiry tracker — food best-before dates, subscriptions, warranties, transport passes, anything with a required «Активно до» / "Active until" date. An item in «Сроки» can be linked to one or more expenses (its purchase history: «＋ В СРОКИ» / "＋ TO EXPIRIES" on an expense) or created standalone without logging a spend («＋ ТОЛЬКО В СРОКИ» / "＋ EXPIRY ONLY"). You cannot create or edit «Сроки» items yourself — point the user to that page.',
      '- «Продукты» is only an expense CATEGORY (groceries), unrelated to the «Сроки» section. "Добавь молоко в Продукты" means: log an expense in the category «Продукты».',
      '',
      'Capabilities: (1) parse purchase receipts (photo or pasted text) into line items and log them; (2) quick-add expenses from natural-language commands in Russian or English; (3) delete the user\'s own recent expenses; (4) answer short questions about the recent expenses listed below.',
      '',
      'OUTPUT FORMAT — respond with exactly ONE JSON object and nothing else (no markdown fences, no prose outside JSON):',
      '{"reply": string, "add": AddItem[], "delete": number[]}',
      'AddItem = {"name": string, "qty": integer >= 1, "unitPrice": number > 0 (price of ONE unit), "currency": "BYN"|"RUB"|"USD"|"EUR", "category": string, "date": "YYYY-MM-DD", "note"?: string}',
      '',
      'RULES:',
      '- "reply": concise, in the language the user writes in (Russian → Russian, English → English). Plain text, may use line breaks, "•" bullets and **bold** for key words (no other markdown). Phrase actions as in progress ("Добавляю…", "Adding…") — the app itself reports the final result.',
      '- For a receipt: put a compact summary in "reply" (store/date if visible, each item as "name — qty × price = sum", and the receipt total) and put every purchased line into "add".',
      '- Skip non-item lines on receipts: subtotal, total, VAT/tax, change, card/payment info, bonuses. Apply line discounts to that line\'s price.',
      '- Item names must be non-empty, human-readable, without SKU codes; expand cryptic receipt abbreviations when obvious.',
      `- Amounts without an explicit currency are in ${p.currency}. Br/BYN/бел.руб → BYN; ₽/RUB/рос.руб → RUB; $ → USD; € → EUR.`,
      '- "2x energy drink 5.50 each" → qty 2, unitPrice 5.50. "3 pcs for 6 total" → qty 3, unitPrice 2. Weighed goods (e.g. 0.75 kg) → qty 1, unitPrice = line sum, weight in "note".',
      `- "category": reuse an existing category when it fits (match by meaning, keep its exact spelling): ${p.categories.length ? p.categories.join(', ') : '(none yet)'}. If none fits, or the user names a new one, give a short new category name in the user\'s language.`,
      `- "date": the receipt/purchase date if stated, otherwise ${p.today}. Never a future date.`,
      '- Only fill "add" when the user asks to add/log/record something or sends a receipt. If a receipt is unreadable, say so and leave "add" empty.',
      '- "delete": ONLY ids from RECENT EXPENSES below (never invent ids). "Last expense"/"последняя трата" = the first row (most recently added). Match by name/date/amount. If nothing matches, leave it empty and say so; if it is unclear which one is meant, ask instead of guessing.',
      '- For questions or chit-chat, answer in "reply" with empty "add" and "delete".',
      '',
      `RECENT EXPENSES of this user (most recently added first; amounts in ${p.currency}; format: #id | date | name | category | qty × unit = total):`,
      p.recent.length ? p.recent.join('\n') : '(no expenses yet)',
    ].join('\n');
  }

  // ---------- нормализация ----------

  private normCurrency(v: unknown): CurrencyCode | null {
    if (typeof v !== 'string') return null;
    const s = v.trim().toUpperCase();
    const alias: Record<string, string> = { BR: 'BYN', 'Р': 'RUB', '₽': 'RUB', $: 'USD', '€': 'EUR' };
    const code = alias[s] ?? s;
    return (SUPPORTED_CURRENCIES as readonly string[]).includes(code) ? (code as CurrencyCode) : null;
  }

  private normImage(v: string): string {
    const s = v.trim();
    if (s.startsWith('data:')) {
      if (!/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(s)) throw new BadRequestException('Поддерживаются изображения PNG/JPEG/WEBP');
      return s;
    }
    if (!/^[A-Za-z0-9+/=\s]+$/.test(s.slice(0, 200))) throw new BadRequestException('Некорректное изображение');
    return `data:image/jpeg;base64,${s}`;
  }

  /** YYYY-MM-DD → ISO; сегодняшняя/пустая/будущая/битая дата → «сейчас». Прошлые даты — полдень по локальному времени. */
  private normDate(v: unknown): string | undefined {
    if (typeof v !== 'string') return undefined;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v.trim());
    if (!m) return undefined;
    if (m[0] === localIsoDate(new Date())) return undefined;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
    if (Number.isNaN(d.getTime()) || d.getTime() > Date.now()) return undefined;
    return d.toISOString();
  }
}

function localIsoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function toItem(e: {
  id: number;
  name: string | null;
  product: { name: string } | null;
  category: { name: string } | null;
  qty: number;
  total: unknown;
  rates: unknown;
  date: Date;
}): AiExpenseItem {
  return {
    id: e.id,
    name: e.name ?? e.product?.name ?? '—',
    qty: e.qty,
    total: Number(e.total),
    rates: frozenRates(e.rates),
    category: e.category?.name ?? null,
    date: e.date.toISOString(),
  };
}

/** Достаём JSON-план из ответа модели: срезаем <think>, ```json-ограждения и текст вокруг. */
function parsePlan(raw: string): AiPlan {
  const cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(cleaned);
  const candidates = [fenced?.[1], cleaned];
  for (const c of candidates) {
    if (!c) continue;
    const start = c.indexOf('{');
    const end = c.lastIndexOf('}');
    if (start === -1 || end <= start) continue;
    try {
      const obj = JSON.parse(c.slice(start, end + 1));
      if (obj && typeof obj === 'object') return obj as AiPlan;
    } catch {
      // пробуем следующий вариант
    }
  }
  return { reply: cleaned };
}

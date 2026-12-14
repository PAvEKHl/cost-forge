import { API } from './config';
import { logError } from './errorLog';
import { DEMO_RU_EN } from './demoDict';
import { localizeApiError } from './apiErrors';

/** Локаль читается напрямую из localStorage: api-клиент вне React-контекста. */
function isEnLocale(): boolean {
  return typeof window !== 'undefined' && localStorage.getItem('costforge-locale') === 'en';
}

/**
 * Отображение демо-данных на выбранном языке: узнаваемые строки сида
 * (продукты, категории, заметки) переводятся RU → EN на лету. Точные
 * совпадения — свои записи пользователя и всё остальное не трогается.
 */
function localizeData<T>(data: T): T {
  if (!isEnLocale()) return data;
  const walk = (x: unknown): unknown => {
    if (typeof x === 'string') return DEMO_RU_EN[x] ?? x;
    if (Array.isArray(x)) return x.map(walk);
    if (x !== null && typeof x === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(x as Record<string, unknown>)) out[k] = walk(v);
      return out;
    }
    return x;
  };
  return walk(data) as T;
}

/** Анонимный id посетителя (localStorage) — отправляется с каждым запросом. */
export function getClientId(): string {
  if (typeof window === 'undefined') return '';
  let id = localStorage.getItem('costforge-client-id');
  if (!id) {
    id =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem('costforge-client-id', id);
  }
  return id;
}

/** Ключ админ-консоли. Хранится только в памяти текущей загрузки страницы:
 *  при каждом новом открытии /admin (в т.ч. после перезагрузки) его вводят заново. */
let adminKeyInMemory: string | null = null;

export function setAdminKey(key: string | null): void {
  adminKeyInMemory = key;
}

export function getAdminKey(): string | null {
  return typeof window !== 'undefined' ? adminKeyInMemory : null;
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const cid = getClientId();
  // ключ админ-эндпоинтов живёт только в памяти текущей загрузки страницы —
  // при каждом новом открытии /admin его нужно ввести заново
  const adminKey = getAdminKey();
  let res: Response;
  try {
    res = await fetch(`${API}/api${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(cid ? { 'X-Client-Id': cid } : {}),
        ...(adminKey ? { 'X-Admin-Key': adminKey } : {}),
        ...(init?.headers ?? {}),
      },
      cache: 'no-store',
    });
  } catch (e) {
    // сеть/API недоступны — пишем в лог ошибок и пробрасываем дальше
    logError({
      source: 'web',
      message: `API unreachable: ${init?.method ?? 'GET'} ${path} — ${(e as Error).message}`,
      path: typeof window !== 'undefined' ? window.location.pathname : undefined,
    });
    throw new Error(localizeApiError('API unreachable', isEnLocale() ? 'en' : 'ru'));
  }

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string | string[] };
    const msg = Array.isArray(body.message) ? body.message.join('; ') : body.message;
    // без JSON-тела (прокси, 413 от парсера и т.п.) — хотя бы код и статус, а не «сервер недоступен»
    const text = msg || `API ${res.status}${res.statusText ? ` ${res.statusText}` : ''}`;
    logError({
      source: 'web',
      message: `${init?.method ?? 'GET'} ${path} → ${res.status}: ${text}`,
      path: typeof window !== 'undefined' ? window.location.pathname : undefined,
      meta: { status: res.status },
    });
    // в журнал — оригинал, пользователю — на языке интерфейса
    throw new Error(localizeApiError(text, isEnLocale() ? 'en' : 'ru', res.status));
  }
  if (res.status === 204) return undefined as T;
  return localizeData<T>((await res.json()) as T);
}

export const api = {
  get: <T>(path: string) => req<T>(path),
  post: <T>(path: string, body: unknown) => req<T>(path, { method: 'POST', body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) => req<T>(path, { method: 'PATCH', body: JSON.stringify(body) }),
  del: <T>(path: string) => req<T>(path, { method: 'DELETE' }),
};

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface Category {
  id: number;
  name: string;
  color: string;
  _count?: { products: number; expenses: number };
}

/** Курсы, закреплённые за записью (единиц валюты за 1 ₽); null — считаем по текущему. */
export type FrozenRates = Record<string, number> | null;

export interface Product {
  id: number;
  name: string;
  price: number;
  /** Курсы, закреплённые за ценой. */
  rates?: FrozenRates;
  kind?: string;
  categoryId: number | null;
  category: { id: number; name: string; color: string } | null;
  _count?: { expenses: number };
  createdAt: string;
  /** Период обновления подписки, дней. */
  periodDays?: number | null;
  /** «Активно до» самого продукта (действует, пока у него нет трат). */
  expiresAt?: string | null;
  /** Когда ушёл в архив (авто: срок + 30 дн, или ручное «СКРЫТЬ»). */
  archivedAt?: string | null;
  /** Скрыт вручную кнопкой «СКРЫТЬ». */
  hiddenManually?: boolean;
  /** Последняя трата — даты для карточек архива. */
  lastExpense?: {
    date: string;
    unitPrice: number;
    /** Курсы, закреплённые за ценой. */
    rates?: FrozenRates;
    expiresAt: string | null;
  } | null;
}

/** Элемент страницы «ACTIVE NOW» (GET /products/active). */
export interface ActiveProduct {
  id: number;
  name: string;
  kind: string;
  price: number;
  /** Курсы, закреплённые за ценой. */
  rates?: FrozenRates;
  category: { id: number; name: string; color: string } | null;
  periodDays: number | null;
  /** Медианный интервал (дней) между последними ≤10 покупками; null — покупок меньше двух. */
  avgIntervalDays: number | null;
  lastExpense: {
    id: number;
    date: string;
    qty: number;
    unitPrice: number;
    /** Курсы, закреплённые за ценой. */
    rates?: FrozenRates;
    expiresAt: string | null;
  } | null;
  operations: number;
  activeUntil: string | null;
  status: 'expired' | 'expiring' | 'active' | 'unknown';
  daysLeft: number | null;
}

export interface Expense {
  id: number;
  productId: number | null;
  product: { id: number; name: string; price: number; rates?: FrozenRates } | null;
  categoryId: number | null;
  category: { id: number; name: string; color: string } | null;
  qty: number;
  unitPrice: number;
  /** Курсы, закреплённые за ценой. */
  rates?: FrozenRates;
  total: number;
  /** Название покупки (для трат без продукта). */
  name?: string | null;
  note: string | null;
  date: string;
  /** «Активно до» этой партии (приходит из списка трат). */
  expiresAt?: string | null;
  /** Окно видимости этой траты, дней. */
}

export interface ThemeColors {
  bg: string;
  panel: string;
  panel2: string;
  line: string;
  text: string;
  muted: string;
  neon: string;
  acid: string;
  magenta: string;
  danger: string;
}

export interface Theme {
  id: number;
  name: string;
  colors: ThemeColors;
  isBuiltin: boolean;
  createdAt: string;
}

export interface MonthForecast {
  spent: number;
  forecast: number;
  dailyAvg: number;
  daysElapsed: number;
  daysInMonth: number;
  daysLeft: number;
  prevMonthTotal: number;
}

export interface Summary {
  days: number;
  totalSpent: number;
  operations: number;
  avgCheck: number;
  topCategory: { id: number | null; name: string; color: string; total: number } | null;
  byCategory: Array<{ id: number | null; name: string; color: string; total: number }>;
  byDay: Array<{ date: string; total: number }>;
  topProducts: Array<{ id: number; name: string; total: number; qty: number }>;
  month: MonthForecast;
}

export interface HeatmapData {
  days: number;
  byDay: Array<{ date: string; total: number }>;
}

export interface ErrorLogRow {
  id: number;
  source: string;
  message: string;
  stack: string | null;
  path: string | null;
  meta: unknown;
  createdAt: string;
}

export interface User {
  id: number;
  clientId: string;
  name: string;
  email: string | null;
  source: string;
  lastSeenAt: string;
  createdAt: string;
}

export interface SnapshotMeta {
  id: number;
  label: string | null;
  productsCount: number;
  expensesCount: number;
  sizeBytes: number;
  createdAt: string;
}

/** Ответ GET /snapshots: записи владельца + суточный лимит сохранения и лимит хранения. */
export interface SnapshotList {
  canSaveToday: boolean;
  lastSavedAt: string | null;
  /** Сколько снимков хранится на пользователя (старые подрезаются автоматически). */
  limit: number;
  items: SnapshotMeta[];
}

export interface CrmUserRow {
  id: number | null;
  system: boolean;
  name: string;
  clientId: string | null;
  /** Цвет посетителя (аватар-чип в CRM). */
  color?: string | null;
  source: string;
  lastSeenAt: string | null;
  createdAt: string | null;
  productsCount: number;
  expensesCount: number;
  totalSpent: number;
}

export interface CrmUserDetail {
  user: {
    id: number | null;
    name: string;
    clientId: string | null;
    source: string;
    lastSeenAt: string | null;
    createdAt: string | null;
  };
  totals: { expenses: number; totalSpent: number };
  /** Продуктов всего (список products ниже обрезан до 100). */
  productsTotal: number;
  products: Array<{
    id: number;
    name: string;
    price: number;
    category: { name: string; color: string } | null;
    operations: number;
    createdAt: string;
  }>;
  byCategory: Array<{ name: string; color: string; total: number }>;
  recentExpenses: Array<{
    id: number;
    date: string;
    product: string | null;
    category: { name: string; color: string } | null;
    qty: number;
    total: number;
    note: string | null;
  }>;
}

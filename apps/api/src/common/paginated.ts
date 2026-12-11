export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export type SortOrder = 'asc' | 'desc';

export function normalizePage(opts: { page?: number; limit?: number }, defaultLimit = 25) {
  const page = Math.max(Math.floor(opts.page ?? 1) || 1, 1);
  const limit = Math.min(Math.max(Math.floor(opts.limit ?? defaultLimit) || defaultLimit, 1), 1000);
  return { page, limit, pages: 1, skip: (page - 1) * limit };
}

/** Число из query-параметра: пустое/нечисловое → undefined (а не NaN, который роняет Prisma в 500). */
export function numParam(v: string | undefined | null): number | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

/** Локальная полночь N календарных дней назад (включая сегодня): окно фильтров «7Д/30Д/90Д». */
export function sinceDaysAgo(days: number): Date {
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - (days - 1));
  return since;
}

/** Ключ дня по локальному времени: YYYY-MM-DD (ось графиков и группировка трат — в одной таймзоне). */
export function localDayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

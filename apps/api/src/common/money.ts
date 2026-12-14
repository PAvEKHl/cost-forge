import { Prisma } from '@prisma/client';

/** Валюты, в которых можно вводить и показывать суммы. */
export const CURRENCY_CODES = ['BYN', 'RUB', 'USD', 'EUR'] as const;
export type CurrencyCode = (typeof CURRENCY_CODES)[number];

/** Сколько единиц валюты стоит 1 ₽ (база хранения). */
export type Rates = Record<string, number>;

/** Курсы, закреплённые за записью. null — записи без курса (сид, старые снимки): считаем по текущему. */
export function frozenRates(value: unknown): Rates | null {
  return value && typeof value === 'object' && Number((value as Rates).BYN) > 0 ? (value as Rates) : null;
}

/** Значение для Json-колонки rates. */
export function ratesJson(rates: Rates | null): Prisma.InputJsonValue | typeof Prisma.DbNull {
  return rates ?? Prisma.DbNull;
}

export function rateOf(rates: Rates, currency: string | undefined): number {
  const r = currency ? rates[currency] : 1;
  return r > 0 ? r : 1;
}

/** Цена в валюте, как её видит пользователь: до копейки, но мелочь не превращаем в ноль. */
export function roundPrice(n: number): number {
  return n >= 0.01 ? Math.round(n * 100) / 100 : n;
}

export function currencyParam(v: string | undefined): CurrencyCode {
  return CURRENCY_CODES.includes(v as CurrencyCode) ? (v as CurrencyCode) : 'RUB';
}

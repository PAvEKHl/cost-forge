/**
 * Активная валюта отображения. База хранения сумм в БД — ₽ (RUB),
 * поэтому до инициализации CurrencyProvider считаем, что курс = 1 ₽.
 */
export interface ActiveCurrency {
  code: string;
  symbol: string;
  /** Единиц валюты за 1 ₽. */
  rate: number;
}

let activeCurrency: ActiveCurrency = { code: 'RUB', symbol: '₽', rate: 1 };

/** Локаль форматирования чисел и дат; выставляет LocaleProvider при каждом рендере. */
let fmtLocale = 'ru-RU';

export function setFormatLocale(locale: 'ru' | 'en') {
  fmtLocale = locale === 'en' ? 'en-US' : 'ru-RU';
}

export function getFormatLocale(): string {
  return fmtLocale;
}

export function setActiveCurrency(c: ActiveCurrency) {
  activeCurrency = c;
}

export function getActiveCurrency(): ActiveCurrency {
  return activeCurrency;
}

/** Курсы, закреплённые за записью; без них считаем по текущему. */
type RowRates = Record<string, number> | null | undefined;

/** ₽ из базы → сумма в активной валюте. С курсом записи сумма не меняется вместе с текущим курсом. */
export function toDisplay(rub: number, rates?: RowRates): number {
  const frozen = rates?.[activeCurrency.code];
  return rub * (frozen && frozen > 0 ? frozen : activeCurrency.rate);
}

/**
 * Цена из базы (₽) → строка для поля ввода в активной валюте.
 * Суммы меньше 0.01 не округляем до нуля, иначе поле не пройдёт проверку «> 0».
 */
export function priceToInput(rub: number, rates?: RowRates): string {
  const v = toDisplay(rub, rates);
  return String(v >= 0.01 ? Math.round(v * 100) / 100 : Number(v.toPrecision(2)));
}

/** Пользователь изменил цену, подставленную из базы? Если нет — её не отправляем, чтобы сумма не «плыла». */
export function priceEdited(input: string, rub: number, rates?: RowRates): boolean {
  return Number(input) !== Number(priceToInput(rub, rates));
}

/** Сумма, которая уже в активной валюте (статистика, введённая цена). */
export function amount(v: number): string {
  return `${v.toLocaleString(fmtLocale, { maximumFractionDigits: 2 })} ${activeCurrency.symbol}`;
}

/** Короткая подпись для графиков; значение уже в активной валюте. */
export function shortAmount(v: number): string {
  const s = activeCurrency.symbol;
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M ${s}`;
  if (Math.abs(v) >= 1_000) return `${(v / 1_000).toFixed(1)}k ${s}`;
  return `${v.toFixed(0)} ${s}`;
}

/** ₽ из базы → строка в активной валюте. */
export function money(rub: number, rates?: RowRates): string {
  return amount(toDisplay(rub, rates));
}

export function fmtDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(fmtLocale, { day: '2-digit', month: '2-digit' });
}

export function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString(fmtLocale, { day: '2-digit', month: '2-digit' })} ${d.toLocaleTimeString(fmtLocale, {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

export function dayLabel(iso: string): string {
  return iso.slice(5); // mm-dd
}

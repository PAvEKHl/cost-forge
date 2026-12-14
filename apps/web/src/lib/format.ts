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

function converted(n: number): number {
  return n * activeCurrency.rate;
}

/**
 * Цена из базы (₽) → строка для поля ввода в активной валюте.
 * Суммы меньше 0.01 не округляем до нуля, иначе поле не пройдёт проверку «> 0».
 */
export function priceToInput(rub: number): string {
  const v = converted(rub);
  return String(v >= 0.01 ? Math.round(v * 100) / 100 : Number(v.toPrecision(2)));
}

/**
 * Введённая цена (в активной валюте) → ₽ для API. Не округляем: сервер умножает
 * цену на количество, и округление до копейки исказило бы итог.
 */
export function priceFromInput(input: string): number {
  return Number(input) / activeCurrency.rate;
}

/** Пользователь изменил цену, подставленную из базы? Если нет — её не отправляем, чтобы сумма не «плыла». */
export function priceEdited(input: string, rub: number): boolean {
  return Number(input) !== Number(priceToInput(rub));
}

export function money(n: number): string {
  return `${converted(n).toLocaleString(fmtLocale, { maximumFractionDigits: 2 })} ${activeCurrency.symbol}`;
}

export function shortMoney(n: number): string {
  const v = converted(n);
  const s = activeCurrency.symbol;
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M ${s}`;
  if (Math.abs(v) >= 1_000) return `${(v / 1_000).toFixed(1)}k ${s}`;
  return `${v.toFixed(0)} ${s}`;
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

'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { API } from './config';
import { setActiveCurrency } from './format';
import { useI18n } from './i18n';

export interface CurrencyInfo {
  code: string;
  symbol: string;
}

/** Доступные валюты отображения. По умолчанию — белорусский рубль. */
export const CURRENCIES: CurrencyInfo[] = [
  { code: 'BYN', symbol: 'Br' },
  { code: 'RUB', symbol: '₽' },
  { code: 'USD', symbol: '$' },
  { code: 'EUR', symbol: '€' },
];

export const DEFAULT_CURRENCY = 'BYN';

/** Резервные курсы (единиц валюты за 1 ₽) — пока /api/rates не ответил. */
const FALLBACK_RATES: Record<string, number> = { RUB: 1, BYN: 0.033, USD: 0.0105, EUR: 0.0096 };

const CUR_KEY = 'costforge-currency';
const RATES_KEY = 'costforge-rates';
/** Сервер и так кэширует курс на 6 часов — на клиенте храним столько же. */
const RATES_TTL = 6 * 60 * 60 * 1000;

export interface RatesPayload {
  date: string;
  source: string;
  rates: Record<string, number>;
}

function readSavedCode(): string {
  if (typeof window === 'undefined') return DEFAULT_CURRENCY;
  const v = localStorage.getItem(CUR_KEY);
  return v && CURRENCIES.some((c) => c.code === v) ? v : DEFAULT_CURRENCY;
}

async function fetchRates(): Promise<RatesPayload> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(`${API}/api/rates`, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`rates ${res.status}`);
    const data = (await res.json()) as RatesPayload;
    if (!data?.rates?.BYN) throw new Error('bad rates payload');
    return data;
  } finally {
    clearTimeout(timer);
  }
}

/** Кэш в localStorage → /api/rates → встроенный резерв. Не бросает исключений. */
async function resolveRates(): Promise<RatesPayload> {
  try {
    const raw = localStorage.getItem(RATES_KEY);
    if (raw) {
      const cached = JSON.parse(raw) as RatesPayload & { fetchedAt: number };
      if (Date.now() - cached.fetchedAt < RATES_TTL && cached.rates?.BYN) {
        return { date: cached.date, source: cached.source, rates: cached.rates };
      }
    }
  } catch {
    // битый кэш — просто перезапросим
  }
  try {
    const fresh = await fetchRates();
    localStorage.setItem(RATES_KEY, JSON.stringify({ ...fresh, fetchedAt: Date.now() }));
    return fresh;
  } catch {
    return { date: '', source: 'fallback', rates: FALLBACK_RATES };
  }
}

function applyCurrency(code: string, rates: Record<string, number>) {
  const info = CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0];
  const rate = rates[code] ?? FALLBACK_RATES[code] ?? 1;
  setActiveCurrency({ code: info.code, symbol: info.symbol, rate });
}

interface CurrencyCtx {
  code: string;
  /** Дата курса от источника (может быть пустой для резерва). */
  date: string;
  source: string;
  list: CurrencyInfo[];
  setCode: (code: string) => void;
}

const Ctx = createContext<CurrencyCtx>({
  code: DEFAULT_CURRENCY,
  date: '',
  source: 'fallback',
  list: CURRENCIES,
  setCode: () => {},
});

/**
 * Провайдер валюты: до загрузки курса держит страницу на загрузочном экране,
 * чтобы все суммы сразу отрисовались в выбранной валюте. Смена валюты
 * перемонтирует дерево страницы (key) — все суммы пересчитываются заново.
 */
export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const [state, setState] = useState<{ code: string; payload: RatesPayload; version: number } | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const code = readSavedCode();
      const payload = await resolveRates();
      if (!alive) return;
      applyCurrency(code, payload.rates);
      setState({ code, payload, version: 0 });
    })();
    return () => {
      alive = false;
    };
  }, []);

  const setCode = useCallback((code: string) => {
    setState((prev) => {
      if (!prev || prev.code === code) return prev;
      localStorage.setItem(CUR_KEY, code);
      applyCurrency(code, prev.payload.rates);
      return { ...prev, code, version: prev.version + 1 };
    });
  }, []);

  const value = useMemo<CurrencyCtx>(
    () => ({
      code: state?.code ?? DEFAULT_CURRENCY,
      date: state?.payload.date ?? '',
      source: state?.payload.source ?? 'fallback',
      list: CURRENCIES,
      setCode,
    }),
    [state, setCode],
  );

  if (!state) {
    return (
      <div className="min-h-screen flex items-center justify-center font-mono text-xs text-muted animate-pulse">
        {t('currency.loading')}
      </div>
    );
  }

  return (
    <Ctx.Provider value={value}>
      <div key={state.version} style={{ display: 'contents' }}>
        {children}
      </div>
    </Ctx.Provider>
  );
}

export function useCurrency() {
  return useContext(Ctx);
}

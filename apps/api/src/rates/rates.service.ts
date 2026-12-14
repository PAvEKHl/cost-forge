import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { frozenRates, Rates } from '../common/money';
import { PrismaService } from '../prisma/prisma.service';

export interface RatesPayload {
  /** База хранения всех сумм в БД. */
  base: 'RUB';
  /** Дата курса (YYYY-MM-DD). */
  date: string;
  /** Откуда взят курс: НБ РБ | er-api | последний закреплённый за тратой | встроенный резерв. */
  source: 'nbrb' | 'er-api' | 'saved' | 'fallback';
  /** Сколько единиц валюты стоит 1 RUB (например BYN: 0.033). */
  rates: Record<string, number>;
}

/** Валюты отображения, курс которых нужен относительно базы ₽. */
const QUOTED = ['RUB', 'USD', 'EUR'] as const;
/** Резервные курсы (единиц валюты за 1 ₽) — если оба источника недоступны. */
const FALLBACK_RATES: Record<string, number> = { RUB: 1, BYN: 0.033, USD: 0.0105, EUR: 0.0096 };
/** Курс НБ РБ пересматривается раз в день — кэшируем на 6 часов. */
const CACHE_TTL = 6 * 60 * 60 * 1000;

@Injectable()
export class RatesService {
  private readonly logger = new Logger(RatesService.name);
  private cache: { at: number; payload: RatesPayload } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  /** Текущие курсы — их закрепляем за новой записью. */
  async current(): Promise<Rates> {
    return (await this.getRates()).rates;
  }

  async getRates(): Promise<RatesPayload> {
    if (this.cache && Date.now() - this.cache.at < CACHE_TTL) return this.cache.payload;

    const payload =
      (await this.fromNbrb().catch((e: unknown) => {
        this.logger.warn(`НБ РБ недоступен: ${(e as Error)?.message ?? e}`);
        return null;
      })) ??
      (await this.fromErApi().catch((e: unknown) => {
        this.logger.warn(`er-api недоступен: ${(e as Error)?.message ?? e}`);
        return null;
      }));

    if (payload) {
      this.cache = { at: Date.now(), payload };
      return payload;
    }
    // курс закрепляется за записью навсегда, поэтому последний реальный курс лучше встроенного резерва
    const last = await this.prisma.expense
      .findFirst({ where: { rates: { not: Prisma.DbNull } }, orderBy: { id: 'desc' }, select: { rates: true } })
      .catch(() => null);
    const saved = frozenRates(last?.rates);
    if (saved) return { base: 'RUB', date: today(), source: 'saved', rates: saved };
    return { base: 'RUB', date: today(), source: 'fallback', rates: FALLBACK_RATES };
  }

  /**
   * Парсим официальный API НБ Республики Беларусь: таблица ежедневных курсов,
   * где Cur_OfficialRate/Cur_Scale — сколько BYN стоит единица иностранной валюты.
   */
  private async fromNbrb(): Promise<RatesPayload> {
    const rows = await fetchJson<Array<Record<string, unknown>>>('https://api.nbrb.by/exrates/rates?periodicity=0');
    const bynPer = new Map<string, number>();
    for (const row of rows) {
      const code = String(row?.Cur_Abbreviation ?? '').toUpperCase();
      const rate = Number(row?.Cur_OfficialRate);
      const scale = Number(row?.Cur_Scale ?? 1);
      if (QUOTED.includes(code as (typeof QUOTED)[number]) && rate > 0 && scale > 0) {
        bynPer.set(code, rate / scale);
      }
    }
    const rub = bynPer.get('RUB');
    if (!rub) throw new Error('нет курса RUB');

    // 1 ₽ = rub BYN; 1 ₽ = (rub / bynPer.USD) USD — и так далее.
    const rates: Record<string, number> = { RUB: 1, BYN: rub };
    for (const code of ['USD', 'EUR']) {
      const per = bynPer.get(code);
      if (per) rates[code] = rub / per;
    }
    return { base: 'RUB', date: today(), source: 'nbrb', rates };
  }

  /** Запасной источник: открытый курсовой API, курсы сразу «за 1 RUB». */
  private async fromErApi(): Promise<RatesPayload> {
    const data = await fetchJson<{ rates?: Record<string, number> }>('https://open.er-api.com/v6/latest/RUB');
    const src = data?.rates;
    if (!src || !(Number(src.BYN) > 0)) throw new Error('нет курса BYN');

    const rates: Record<string, number> = { RUB: 1 };
    for (const code of ['BYN', 'USD', 'EUR']) {
      const v = Number(src[code]);
      if (v > 0) rates[code] = v;
    }
    return { base: 'RUB', date: today(), source: 'er-api', rates };
  }
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

async function fetchJson<T>(url: string, timeoutMs = 6000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

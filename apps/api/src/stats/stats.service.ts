import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DayPoint } from './stats.types';
import { localDayKey, sinceDaysAgo } from '../common/paginated';
import { frozenRates, rateOf } from '../common/money';
import { RatesService } from '../rates/rates.service';

export interface MonthForecast {
  spent: number; // потрачено с начала месяца
  forecast: number; // прогноз к концу месяца
  dailyAvg: number;
  daysElapsed: number;
  daysInMonth: number;
  daysLeft: number;
  prevMonthTotal: number;
}

/** Фильтр владельца: без посетителя данных нет (раньше пустой userId отдавал траты ВСЕХ пользователей). */
function ownerScope(userId?: number): { userId: number } {
  return { userId: userId ?? -1 };
}

type AmountRow = { total: unknown; rates: unknown };

/** Все суммы статистики — в запрошенной валюте, каждая трата по своему закреплённому курсу. */
@Injectable()
export class StatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rates: RatesService,
  ) {}

  private async converter(currency: string): Promise<(row: AmountRow) => number> {
    const now = await this.rates.current();
    return (row) => Number(row.total) * rateOf(frozenRates(row.rates) ?? now, currency);
  }

  async summary(daysRaw?: number, userId?: number, currency = 'RUB') {
    const amount = await this.converter(currency);
    const days = Math.min(Math.max(daysRaw ?? 30, 1), 365);
    const since = sinceDaysAgo(days);

    const rows = await this.prisma.expense.findMany({
      where: { date: { gte: since }, ...ownerScope(userId) },
      include: {
        product: { select: { id: true, name: true } },
        category: { select: { id: true, name: true, color: true } },
      },
    });

    let totalSpent = 0;
    const byCat = new Map<string, { id: number | null; name: string; color: string; total: number }>();
    const byDay = new Map<string, number>();
    const byProduct = new Map<number, { id: number; name: string; total: number; qty: number }>();

    // непрерывная ось дней — в локальной таймзоне (та же, что и группировка трат ниже)
    for (let i = 0; i < days; i++) {
      const d = new Date(since);
      d.setDate(since.getDate() + i);
      byDay.set(localDayKey(d), 0);
    }

    for (const r of rows) {
      const total = amount(r);
      totalSpent += total;

      const catKey = r.category ? String(r.category.id) : 'none';
      const cat = byCat.get(catKey) ?? {
        id: r.category?.id ?? null,
        name: r.category?.name ?? 'Без категории',
        color: r.category?.color ?? '#5f7aa8',
        total: 0,
      };
      cat.total += total;
      byCat.set(catKey, cat);

      const key = localDayKey(r.date);
      if (byDay.has(key)) byDay.set(key, (byDay.get(key) ?? 0) + total);

      if (r.product) {
        const p = byProduct.get(r.product.id) ?? { id: r.product.id, name: r.product.name, total: 0, qty: 0 };
        p.total += total;
        p.qty += r.qty;
        byProduct.set(r.product.id, p);
      }
    }

    const categories = [...byCat.values()].sort((a, b) => b.total - a.total);
    const topProducts = [...byProduct.values()].sort((a, b) => b.total - a.total).slice(0, 6);
    const byDayArr: DayPoint[] = [...byDay.entries()].map(([date, total]) => ({ date, total }));

    return {
      days,
      totalSpent: Math.round(totalSpent * 100) / 100,
      operations: rows.length,
      avgCheck: rows.length ? Math.round((totalSpent / rows.length) * 100) / 100 : 0,
      topCategory: categories[0] ?? null,
      byCategory: categories,
      byDay: byDayArr,
      topProducts,
      month: await this.monthForecast(amount, userId),
    };
  }

  /** Тепловая карта: суммы по дням за N дней (без агрегатов — лёгкий запрос). */
  async heatmap(daysRaw?: number, userId?: number, currency = 'RUB') {
    const amount = await this.converter(currency);
    const days = Math.min(Math.max(daysRaw ?? 112, 7), 365);
    const since = sinceDaysAgo(days);

    const byDay = new Map<string, number>();
    for (let i = 0; i < days; i++) {
      const d = new Date(since);
      d.setDate(since.getDate() + i);
      byDay.set(localDayKey(d), 0);
    }

    const rows = await this.prisma.expense.findMany({
      where: { date: { gte: since }, ...ownerScope(userId) },
      select: { date: true, total: true, rates: true },
    });
    for (const r of rows) {
      const key = localDayKey(r.date);
      if (byDay.has(key)) byDay.set(key, (byDay.get(key) ?? 0) + amount(r));
    }

    return { days, byDay: [...byDay.entries()].map(([date, total]) => ({ date, total })) as DayPoint[] };
  }

  private async monthForecast(amount: (row: AmountRow) => number, userId?: number): Promise<MonthForecast> {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const daysElapsed = now.getDate();

    const [monthRows, prevRows] = await Promise.all([
      this.prisma.expense.findMany({
        select: { total: true, rates: true },
        where: { date: { gte: monthStart, lte: now }, ...ownerScope(userId) },
      }),
      this.prisma.expense.findMany({
        select: { total: true, rates: true },
        where: { date: { gte: prevStart, lt: monthStart }, ...ownerScope(userId) },
      }),
    ]);

    const sum = (rows: AmountRow[]) => rows.reduce((s, r) => s + amount(r), 0);
    const spent = sum(monthRows);
    const dailyAvg = spent / daysElapsed;
    return {
      spent: Math.round(spent * 100) / 100,
      forecast: Math.round(dailyAvg * daysInMonth * 100) / 100,
      dailyAvg: Math.round(dailyAvg * 100) / 100,
      daysElapsed,
      daysInMonth,
      daysLeft: daysInMonth - daysElapsed,
      prevMonthTotal: Math.round(sum(prevRows) * 100) / 100,
    };
  }
}

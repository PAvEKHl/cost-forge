import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as zlib from 'zlib';
import { resolveCategory } from '../common/categories';
import { frozenRates, Rates, ratesJson } from '../common/money';
import { RatesService } from '../rates/rates.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSnapshotDto } from './dto/snapshot.dto';

/** Сколько снимков хранится на пользователя — старые удаляются автоматически. */
const KEEP_PER_USER = 30;

/** Внутренний формат снимка: продукты и траты владельца, ссылки по индексам/именам. */
export interface SnapshotPayload {
  v: 1;
  categories: string[];
  products: Array<{
    n: string;
    p: string; // Decimal как строка
    r?: Rates | null; // закреплённые курсы; нет в старых снимках
    c: number | null; // индекс категории в categories[]
    k: string;
    d?: number | null; // УСТАРЕЛО (окно видимости убрано) — только для чтения старых снимков
    t: number | null;
    at: string; // ISO
    x?: string | null; // «активно до» продукта (ISO)
    ar?: string | null; // archivedAt (ISO)
    hm?: boolean; // скрыт вручную
  }>;
  expenses: Array<{
    pr: number | null; // индекс продукта в products[]
    pn: string | null; // имя продукта на случай чужой/удалённой связи
    c: number | null;
    q: number;
    u: string;
    t: string;
    r?: Rates | null;
    n: string | null;
    nm?: string | null; // название покупки без продукта (Expense.name)
    d: string; // ISO
    x: string | null;
    h?: number | null; // УСТАРЕЛО
  }>;
}

export interface SnapshotSourceProduct {
  id: number;
  name: string;
  price: Prisma.Decimal | string | number;
  rates?: unknown;
  kind?: string | null;
  periodDays?: number | null;
  expiresAt?: Date | null;
  archivedAt?: Date | null;
  hiddenManually?: boolean;
  createdAt: Date;
  category?: { name: string } | null;
}

export interface SnapshotSourceExpense {
  productId: number | null;
  product?: { id: number; name: string } | null;
  qty: number;
  unitPrice: Prisma.Decimal | string | number;
  total: Prisma.Decimal | string | number;
  rates?: unknown;
  name?: string | null;
  note?: string | null;
  date: Date;
  expiresAt?: Date | null;
  category?: { name: string } | null;
}

/**
 * Собирает gzip-буфер снимка из переданных продуктов и трат.
 * Используется и ручным сохранением, и демо-сидом (витринные записи).
 */
export function buildSnapshotBuffer(
  products: SnapshotSourceProduct[],
  expenses: SnapshotSourceExpense[],
): { buffer: Buffer; productsCount: number; expensesCount: number } {
  const catNames = new Set<string>();
  for (const p of products) if (p.category) catNames.add(p.category.name);
  for (const e of expenses) if (e.category) catNames.add(e.category.name);
  const categories = [...catNames];
  const catIndex = (name: string | undefined | null) => (name ? categories.indexOf(name) : null);

  const payload: SnapshotPayload = {
    v: 1,
    categories,
    products: products.map((p) => ({
      n: p.name,
      p: new Prisma.Decimal(p.price).toString(),
      r: frozenRates(p.rates),
      c: catIndex(p.category?.name),
      k: p.kind ?? 'asset',
      t: p.periodDays ?? null,
      at: p.createdAt.toISOString(),
      x: p.expiresAt ? p.expiresAt.toISOString() : null,
      ar: p.archivedAt ? p.archivedAt.toISOString() : null,
      hm: p.hiddenManually ?? false,
    })),
    expenses: expenses.map((e) => ({
      pr: e.product ? products.findIndex((x) => x.id === e.product!.id) : null,
      pn: e.product?.name ?? null,
      c: catIndex(e.category?.name),
      q: e.qty,
      u: new Prisma.Decimal(e.unitPrice).toString(),
      t: new Prisma.Decimal(e.total).toString(),
      r: frozenRates(e.rates),
      n: e.note ?? null,
      nm: e.name ?? null,
      d: e.date.toISOString(),
      x: e.expiresAt ? e.expiresAt.toISOString() : null,
    })),
  };

  // оптимизация против разрастания БД: JSON сжимается gzip (обычно в 5–10 раз)
  const buffer = zlib.gzipSync(Buffer.from(JSON.stringify(payload), 'utf8'));
  return { buffer, productsCount: products.length, expensesCount: expenses.length };
}

@Injectable()
export class SnapshotsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rates: RatesService,
  ) {}

  /** Список снимков владельца + флаг «можно ли сохранять сегодня» (лимит: раз в сутки). */
  async list(userId: number | null) {
    if (!userId) return { canSaveToday: false, lastSavedAt: null, items: [] };

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [rows, todayRow] = await Promise.all([
      this.prisma.snapshot.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        select: { id: true, label: true, productsCount: true, expensesCount: true, sizeBytes: true, createdAt: true },
      }),
      this.prisma.snapshot.findFirst({
        where: { userId, createdAt: { gte: startOfToday } },
        select: { createdAt: true },
      }),
    ]);

    return {
      canSaveToday: !todayRow,
      lastSavedAt: todayRow?.createdAt ?? null,
      limit: KEEP_PER_USER,
      items: rows,
    };
  }

  /** Снимок текущих данных владельца: gzip(JSON) + лимит раз в сутки + обрезка старше KEEP_PER_USER. */
  async create(dto: CreateSnapshotDto, userId: number | null) {
    if (!userId) throw new BadRequestException('Не передан X-Client-Id');

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const already = await this.prisma.snapshot.findFirst({
      where: { userId, createdAt: { gte: startOfToday } },
      select: { id: true },
    });
    if (already) {
      throw new BadRequestException('Лимит: сохранение доступно раз в день — сегодняшняя копия уже есть');
    }

    const [products, expenses] = await Promise.all([
      this.prisma.product.findMany({
        where: { userId },
        orderBy: { id: 'asc' },
        include: { category: { select: { name: true } } },
      }),
      this.prisma.expense.findMany({
        where: { userId },
        orderBy: { date: 'asc' },
        include: { product: { select: { id: true, name: true } }, category: { select: { name: true } } },
      }),
    ]);

    const { buffer, productsCount, expensesCount } = buildSnapshotBuffer(products, expenses);

    const created = await this.prisma.snapshot.create({
      data: {
        userId,
        label: dto.label?.trim() || null,
        productsCount,
        expensesCount,
        sizeBytes: buffer.length,
        payload: buffer,
      },
      select: { id: true, label: true, productsCount: true, expensesCount: true, sizeBytes: true, createdAt: true },
    });

    // держим только последние KEEP_PER_USER снимков
    const keep = await this.prisma.snapshot.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: KEEP_PER_USER,
      select: { id: true },
    });
    const keepIds = keep.map((s) => s.id);
    const pruned = await this.prisma.snapshot.deleteMany({
      where: { userId, id: { notIn: keepIds } },
    });

    return { snapshot: created, pruned: pruned.count };
  }

  /** Восстановление: текущие траты/продукты владельца заменяются содержимым снимка (в одной транзакции). */
  async restore(id: number, userId: number | null) {
    if (!userId) throw new BadRequestException('Не передан X-Client-Id');
    const snap = await this.prisma.snapshot.findUnique({ where: { id } });
    if (!snap || snap.userId !== userId) throw new NotFoundException('Запись не найдена');

    let data: SnapshotPayload;
    try {
      data = JSON.parse(zlib.gunzipSync(Buffer.from(snap.payload)).toString('utf8')) as SnapshotPayload;
    } catch {
      throw new BadRequestException('Снимок повреждён и не может быть восстановлен');
    }
    if (data.v !== 1 || !Array.isArray(data.products) || !Array.isArray(data.expenses)) {
      throw new BadRequestException('Неизвестный формат снимка');
    }

    // старые снимки без курса: закрепляем текущий
    const now = await this.rates.current();
    return this.prisma.$transaction(async (tx) => {
      // категории глобальные: недостающие создаём по имени (без дубликатов)
      const usedCatNames = new Set<string>();
      for (const p of data.products) if (p.c != null) usedCatNames.add(data.categories[p.c]);
      for (const e of data.expenses) if (e.c != null) usedCatNames.add(data.categories[e.c]);
      // видимая категория по имени (встроенная или своя), иначе создаём личную; чужие не трогаем
      const catByName = new Map<string, number>();
      for (const name of usedCatNames) {
        const { category } = await resolveCategory(tx, userId, name);
        catByName.set(name, category.id);
      }
      const catId = (idx: number | null) => (idx != null ? catByName.get(data.categories[idx]) ?? null : null);

      // заменяем текущие данные владельца содержимым снимка
      await tx.expense.deleteMany({ where: { userId } });
      await tx.product.deleteMany({ where: { userId } });

      const idMap = new Map<number, number>();
      for (let i = 0; i < data.products.length; i++) {
        const sp = data.products[i];
        const created = await tx.product.create({
          data: {
            name: sp.n,
            price: new Prisma.Decimal(sp.p),
            rates: ratesJson(frozenRates(sp.r) ?? now),
            categoryId: catId(sp.c),
            userId,
            kind: sp.k ?? 'asset',
            periodDays: sp.t ?? null,
            // старые снимки без срока: 30 дней от восстановления — «активно до» обязательно
            expiresAt: sp.x ? new Date(sp.x) : new Date(Date.now() + 30 * 86400000),
            archivedAt: sp.ar ? new Date(sp.ar) : null,
            hiddenManually: sp.hm ?? false,
            createdAt: new Date(sp.at),
          },
          select: { id: true },
        });
        idMap.set(i, created.id);
      }

      // одной пачкой: поштучные create в интерактивной транзакции упирались в её таймаут (5 с) на больших записях
      await tx.expense.createMany({
        data: data.expenses.map((se) => ({
          userId,
          productId: se.pr != null ? idMap.get(se.pr) ?? null : null,
          categoryId: catId(se.c),
          qty: se.q,
          unitPrice: new Prisma.Decimal(se.u),
          total: new Prisma.Decimal(se.t),
          rates: ratesJson(frozenRates(se.r) ?? now),
          name: se.nm ?? null,
          note: se.n,
          date: new Date(se.d),
          // старый снимок без срока у траты продукта: дата покупки + 30 дней (поле обязательное)
          expiresAt: se.x ? new Date(se.x) : se.pr != null ? new Date(new Date(se.d).getTime() + 30 * 86400000) : null,
        })),
      });

      return {
        ok: true,
        restored: { products: data.products.length, expenses: data.expenses.length },
      };
    }, { timeout: 30_000 });
  }

  async remove(id: number, userId: number | null) {
    if (!userId) throw new BadRequestException('Не передан X-Client-Id');
    const snap = await this.prisma.snapshot.findUnique({ where: { id }, select: { userId: true } });
    if (!snap) throw new NotFoundException('Запись не найдена');
    if (snap.userId !== userId) throw new ForbiddenException('Это не ваша запись');
    await this.prisma.snapshot.delete({ where: { id } });
    return { ok: true };
  }
}

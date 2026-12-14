import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProductDto, UpdateProductDto } from './dto/product.dto';
import { normalizePage, Paginated, SortOrder } from '../common/paginated';
import { preserveExpenseNames } from '../common/product-names';
import { assertCategoryVisible } from '../common/categories';
import { DAY_MS, archiveStateOf, parseActiveUntil } from '../common/expiry';
import { frozenRates, rateOf, Rates, ratesJson } from '../common/money';
import { RatesService } from '../rates/rates.service';

/** Потолок цены: колонка Decimal(12,2). */
const MAX_AMOUNT = 9_999_999_999;

const PRODUCT_ORDER_FIELDS = ['createdAt', 'name', 'price', 'operations'] as const;
type ProductSortField = (typeof PRODUCT_ORDER_FIELDS)[number];

/** Медианный интервал в днях между последними покупками (список по дате desc); покупок меньше двух — null. */
function medianIntervalDays(expenses: Array<{ date: Date }>): number | null {
  if (expenses.length < 2) return null;
  const gaps: number[] = [];
  for (let i = 1; i < expenses.length; i++) {
    gaps.push((expenses[i - 1].date.getTime() - expenses[i].date.getTime()) / 86400000);
  }
  gaps.sort((a, b) => a - b);
  const mid = Math.floor(gaps.length / 2);
  return gaps.length % 2 === 0 ? (gaps[mid - 1] + gaps[mid]) / 2 : gaps[mid];
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rates: RatesService,
  ) {}

  /** Цена в валюте пользователя → ₽ и курс, который закрепляется за ценой. */
  private async priceData(price: number, currency?: string) {
    const now = await this.rates.current();
    const rub = price / rateOf(now, currency);
    if (rub > MAX_AMOUNT) throw new BadRequestException('Цена слишком велика');
    return { price: new Prisma.Decimal(Math.max(rub, 0.01)), rates: ratesJson(now) };
  }

  private map(p: {
    id: number;
    name: string;
    price: unknown;
    rates?: unknown;
    categoryId: number | null;
    category: { id: number; name: string; color: string } | null;
    _count: { expenses: number };
    createdAt: Date;
    kind?: string;
    periodDays?: number | null;
    expiresAt?: Date | null;
    archivedAt?: Date | null;
    hiddenManually?: boolean;
    /** Последняя трата (для карточек архива: дата, цена, срок, окно). */
    expenses?: Array<{ date: Date; unitPrice: unknown; rates?: unknown; expiresAt: Date | null }>;
  }) {
    const last = p.expenses?.[0] ?? null;
    return {
      id: p.id,
      name: p.name,
      price: Number(p.price),
      rates: frozenRates(p.rates),
      categoryId: p.categoryId,
      category: p.category,
      _count: p._count,
      createdAt: p.createdAt,
      kind: p.kind ?? 'asset',
      periodDays: p.periodDays ?? null,
      expiresAt: p.expiresAt ?? null,
      archivedAt: p.archivedAt ?? null,
      hiddenManually: p.hiddenManually ?? false,
      lastExpense: last
        ? {
            date: last.date,
            unitPrice: Number(last.unitPrice),
            rates: frozenRates(last.rates),
            expiresAt: last.expiresAt,
          }
        : null,
    };
  }

  /**
   * Включения каталога. Счётчик операций фильтруется по пользователю, чтобы карточка
   * не показывала чужие покупки (системные шаблоны без владельца — общие).
   */
  private include(userId?: number) {
    return {
      category: { select: { id: true, name: true, color: true } },
      _count: { select: { expenses: { where: userId ? { userId } : undefined } } },
      // последняя трата — источник дат для карточек архива (окно истекло / скрыто вручную)
      expenses: {
        where: userId ? { userId } : undefined,
        orderBy: { date: 'desc' as const },
        take: 1,
        select: { date: true, unitPrice: true, rates: true, expiresAt: true },
      },
    } satisfies Prisma.ProductInclude;
  }

  async findAll(query: {
    search?: string;
    categoryId?: number;
    sort?: string;
    order?: string;
    page?: number;
    limit?: number;
    userId?: number;
  }): Promise<Paginated<unknown>> {
    const { page, limit, skip } = normalizePage(query);
    // без посетителя данных нет (раньше пустой userId отдавал каталоги ВСЕХ пользователей)
    if (!query.userId) return { items: [], total: 0, page, limit, pages: 1 };
    const sort: ProductSortField = PRODUCT_ORDER_FIELDS.includes(query.sort as ProductSortField)
      ? (query.sort as ProductSortField)
      : 'createdAt';
    const order: SortOrder = query.order === 'asc' ? 'asc' : 'desc';

    const where: Prisma.ProductWhereInput = { userId: query.userId };
    if (query.search?.trim()) {
      where.name = { contains: query.search.trim(), mode: 'insensitive' };
    }
    if (query.categoryId) where.categoryId = query.categoryId;

    const orderBy: Prisma.ProductOrderByWithRelationInput =
      sort === 'operations' ? { expenses: { _count: order } } : { [sort]: order };

    const [rows, total] = await Promise.all([
      this.prisma.product.findMany({ where, orderBy, skip, take: limit, include: this.include(query.userId) }),
      this.prisma.product.count({ where }),
    ]);

    return { items: rows.map((p) => this.map(p)), total, page, limit, pages: Math.max(Math.ceil(total / limit), 1) };
  }

  /**
   * Страница «ACTIVE NOW»: продукты текущего пользователя, не ушедшие в архив. «Активно до» =
   * expiresAt последней траты ?? expiresAt самого продукта (трат нет). Статус считается по нему:
   * expired — срок прошёл (карточка остаётся в «ПРОСРОЧЕНО» ещё EXPIRED_GRACE_DAYS дней, потом — архив).
   * avgIntervalDays — медианный интервал (дней) между последними ≤10 покупками продукта
   * (пресет «Годен до» в форме трат; null — покупок меньше двух).
   */
  async findActive(userId?: number) {
    if (!userId) return [];
    // сначала сверяем архив (и обрезаем по лимиту): дальше достаточно фильтра archivedAt = null
    const owner = await this.prisma.user.findUnique({ where: { id: userId }, select: { archiveLimit: true } });
    if (owner?.archiveLimit != null) await this.pruneArchive(userId, owner.archiveLimit);
    else await this.reconcileArchive(userId);

    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    // «≤ 7 дней»: день X+7 включительно (срок хранится на полдень, поэтому граница — полночь после него)
    const weekLater = startToday.getTime() + 8 * DAY_MS;

    const products = await this.prisma.product.findMany({
      where: { userId, archivedAt: null },
      include: {
        category: { select: { id: true, name: true, color: true } },
        _count: { select: { expenses: { where: { userId } } } },
        expenses: {
          where: { userId },
          orderBy: { date: 'desc' },
          take: 10, // последние ≤10 покупок — источник медианного интервала
        },
      },
    });

    const rows: Array<{
      id: number;
      name: string;
      kind: string;
      price: number;
      rates: Rates | null;
      category: { id: number; name: string; color: string } | null;
      periodDays: number | null;
      avgIntervalDays: number | null;
      lastExpense: {
        id: number;
        date: Date;
        qty: number;
        unitPrice: number;
        rates: Rates | null;
        expiresAt: Date | null;
      } | null;
      operations: number;
      activeUntil: Date | null;
      status: 'expired' | 'expiring' | 'active' | 'unknown';
      daysLeft: number | null;
    }> = [];

    for (const p of products) {
      const last = p.expenses[0] ?? null;
      // «активно до»: срок последней траты → срок самого продукта (трат нет / старые данные)
      const activeUntil = last?.expiresAt ?? p.expiresAt ?? null;
      const status: 'expired' | 'expiring' | 'active' | 'unknown' =
        activeUntil === null
          ? 'unknown'
          : activeUntil.getTime() < startToday.getTime()
            ? 'expired'
            : activeUntil.getTime() < weekLater
              ? 'expiring'
              : 'active';

      rows.push({
        id: p.id,
        name: p.name,
        kind: p.kind,
        price: Number(p.price),
        rates: frozenRates(p.rates),
        category: p.category,
        periodDays: p.periodDays,
        avgIntervalDays: medianIntervalDays(p.expenses),
        lastExpense: last
          ? {
              id: last.id,
              date: last.date,
              qty: last.qty,
              unitPrice: Number(last.unitPrice),
              rates: frozenRates(last.rates),
              expiresAt: last.expiresAt,
            }
          : null,
        operations: p._count.expenses,
        activeUntil,
        status,
        daysLeft:
          activeUntil === null
            ? null
            : Math.max(0, Math.ceil((activeUntil.getTime() - now.getTime()) / 86400000)),
      });
    }

    // expiring/expired — вперёд по activeUntil asc, затем активные, «неизвестные» — в конце
    const rank = (s: string) => (s === 'active' ? 1 : s === 'unknown' ? 2 : 0);
    rows.sort((a, b) => {
      const byRank = rank(a.status) - rank(b.status);
      if (byRank !== 0) return byRank;
      if (a.status === 'unknown' || b.status === 'unknown') {
        // без дат: по свежести последней траты
        const ad = a.lastExpense?.date.getTime() ?? 0;
        const bd = b.lastExpense?.date.getTime() ?? 0;
        return bd - ad;
      }
      return (a.activeUntil?.getTime() ?? 0) - (b.activeUntil?.getTime() ?? 0);
    });
    return rows;
  }

  // ---------- лимит хранения архива ----------

  /**
   * Сверка архивного состояния продуктов посетителя (правило — common/expiry.ts: ручное скрытие
   * или «активно до» + EXPIRED_GRACE_DAYS). Метки archivedAt / hiddenManually приводятся в соответствие:
   * проставляются при попадании в архив и сбрасываются, когда продукт снова в силе
   * (новая покупка / продлённый срок). Возвращает все архивные — порядок обрезки по лимиту.
   */
  private async reconcileArchive(userId: number): Promise<Array<{ id: number; archivedAt: Date }>> {
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const products = await this.prisma.product.findMany({
      where: { userId },
      include: {
        expenses: { orderBy: { date: 'desc' as const }, take: 1, select: { date: true, expiresAt: true } },
      },
    });
    const archived: Array<{ id: number; archivedAt: Date }> = [];
    for (const p of products) {
      const last = p.expenses[0] ?? null;
      const st = archiveStateOf(
        {
          activeUntil: last?.expiresAt ?? p.expiresAt ?? null,
          hiddenManually: p.hiddenManually,
          archivedAt: p.archivedAt,
          lastPurchase: last?.date ?? null,
        },
        now,
        startToday,
      );
      if (st.archived && st.archivedAt) archived.push({ id: p.id, archivedAt: st.archivedAt });
      const sameStamp = (p.archivedAt?.getTime() ?? null) === (st.archivedAt?.getTime() ?? null);
      if (!sameStamp || p.hiddenManually !== st.hiddenManually) {
        await this.prisma.product.update({
          where: { id: p.id },
          data: { archivedAt: st.archivedAt, hiddenManually: st.hiddenManually },
        });
      }
    }
    return archived;
  }

  /** «СКРЫТЬ»: продукт уходит в архив вручную и остаётся там, пока не появится новая покупка. */
  async archive(id: number, userId: number | null) {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product || product.userId === null || product.userId !== userId) throw new NotFoundException('Позиция не найдена');
    const updated = await this.prisma.product.update({
      where: { id },
      data: { hiddenManually: true, archivedAt: new Date() },
      include: this.include(userId),
    });
    return this.map(updated);
  }

  /**
   * Хранить не больше limit архивных продуктов: излишки (самые старые по archivedAt)
   * удаляются. Траты удалённых остаются в журнале как «удалённый продукт»
   * (onDelete: SetNull) — суммы и статистика не страдают.
   */
  async pruneArchive(userId: number, limitOverride?: number | null) {
    let limit = limitOverride;
    if (limit === undefined) {
      const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { archiveLimit: true } });
      limit = user?.archiveLimit ?? null;
    }
    if (limit === null) return { removed: 0, archived: 0, limit: null };
    const archived = await this.reconcileArchive(userId);
    if (archived.length <= limit) return { removed: 0, archived: archived.length, limit };
    const excess = archived.length - limit;
    const doomed = archived
      .sort((a, b) => a.archivedAt.getTime() - b.archivedAt.getTime())
      .slice(0, excess)
      .map((a) => a.id);
    await this.prisma.$transaction(async (tx) => {
      await preserveExpenseNames(tx, doomed);
      await tx.product.deleteMany({ where: { id: { in: doomed }, userId } });
    });
    return { removed: excess, archived: archived.length - excess, limit };
  }

  /** Текущий лимит архива посетителя (null — без лимита). */
  async getArchiveLimit(userId: number | null | undefined) {
    if (!userId) return { limit: null };
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { archiveLimit: true } });
    return { limit: user?.archiveLimit ?? null };
  }

  /** Сохранить лимит архива (null — без лимита) и сразу подрезать излишки. */
  async setArchiveLimit(userId: number | null | undefined, limit: number | null) {
    if (!userId) return { limit: null, archived: 0, removed: 0 };
    await this.prisma.user.update({ where: { id: userId }, data: { archiveLimit: limit } });
    const res = await this.pruneArchive(userId, limit);
    return { limit, archived: res.archived, removed: res.removed };
  }

  /**
   * Создание продукта «только как продукт» (без траты-источника). «Активно до» обязательно и
   * хранится в самом продукте: трат нет → в журнал и в статистику Дашборда ничего не попадает
   * (раньше для срока создавалась фиктивная трата на полную цену продукта).
   */
  async create(dto: CreateProductDto, userId?: number) {
    if (!userId) throw new BadRequestException('Посетитель не определён (нет X-Client-Id)');
    const name = dto.name?.trim();
    if (!name) throw new BadRequestException('Название позиции не может быть пустым');
    const expiresAt = parseActiveUntil(dto.expiresAt);
    if (dto.categoryId) await assertCategoryVisible(this.prisma, userId, dto.categoryId);

    const created = await this.prisma.product.create({
      data: {
        name,
        ...(await this.priceData(dto.price, dto.currency)),
        categoryId: dto.categoryId ?? null,
        userId,
        kind: dto.kind?.trim() || 'asset',
        periodDays: dto.periodDays ?? null,
        expiresAt,
      },
      include: this.include(userId),
    });
    return this.map(created);
  }

  /**
   * Правка продукта. Доступна владельцу; системные шаблоны без владельца — общие.
   * Чужие продукты — как «не найдено» (не раскрываем их существование).
   */
  async update(id: number, dto: UpdateProductDto, userId: number | null) {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product || (product.userId !== null && product.userId !== userId)) {
      throw new NotFoundException('Позиция не найдена');
    }
    const name = dto.name?.trim();
    if (dto.name !== undefined && !name) throw new BadRequestException('Название позиции не может быть пустым');
    if (dto.categoryId) await assertCategoryVisible(this.prisma, userId, dto.categoryId);
    // «Активно до» нельзя сбросить: null/пустое — ошибка, а не молчаливое «не менять»
    const expiresAt = (dto as { expiresAt?: unknown }).expiresAt === undefined ? undefined : parseActiveUntil(dto.expiresAt);
    const updated = await this.prisma.product.update({
      where: { id },
      data: {
        name,
        ...(dto.price !== undefined ? await this.priceData(dto.price, dto.currency) : {}),
        categoryId: dto.categoryId,
        kind: dto.kind?.trim(),
        periodDays: dto.periodDays,
        expiresAt,
      },
      include: this.include(userId ?? undefined),
    });
    return this.map(updated);
  }

  /** Удаление продукта — тоже только владельцем (чужие — «не найдено»). */
  async remove(id: number, userId: number | null) {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product || (product.userId !== null && product.userId !== userId)) {
      throw new NotFoundException('Позиция не найдена');
    }
    await this.prisma.$transaction(async (tx) => {
      await preserveExpenseNames(tx, [id]);
      await tx.product.delete({ where: { id } });
    });
    return { ok: true };
  }

}

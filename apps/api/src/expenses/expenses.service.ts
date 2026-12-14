import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateExpenseDto, ExpenseToProductDto, UpdateExpenseDto } from './dto/expense.dto';
import { normalizePage, Paginated, SortOrder, sinceDaysAgo } from '../common/paginated';
import { parseActiveUntil } from '../common/expiry';
import { assertCategoryVisible } from '../common/categories';
import { frozenRates, rateOf, ratesJson, roundPrice } from '../common/money';
import { RatesService } from '../rates/rates.service';

/** Потолок суммы: колонки Decimal(12,2) — всё выше падало бы 500-й ошибкой БД. */
const MAX_AMOUNT = 9_999_999_999;

const INCLUDE = {
  product: { select: { id: true, name: true, price: true, rates: true } },
  category: { select: { id: true, name: true, color: true } },
} satisfies Prisma.ExpenseInclude;

const EXPENSE_ORDER_FIELDS = ['date', 'total', 'qty'] as const;
type ExpenseSortField = (typeof EXPENSE_ORDER_FIELDS)[number];

@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rates: RatesService,
  ) {}

  private map(e: {
    id: number;
    productId: number | null;
    product: { id: number; name: string; price: unknown } | null;
    categoryId: number | null;
    category: { id: number; name: string; color: string } | null;
    qty: number;
    unitPrice: unknown;
    total: unknown;
    rates: unknown;
    name?: string | null;
    note: string | null;
    date: Date;
  }) {
    return {
      ...e,
      product: e.product ? { ...e.product, price: Number(e.product.price) } : null,
      unitPrice: Number(e.unitPrice),
      total: Number(e.total),
      rates: frozenRates(e.rates),
    };
  }

  async findAll(query: {
    days?: number;
    categoryId?: number;
    search?: string;
    minTotal?: number;
    maxTotal?: number;
    sort?: string;
    order?: string;
    page?: number;
    limit?: number;
    userId?: number;
  }): Promise<Paginated<unknown>> {
    const { page, limit, skip } = normalizePage(query);
    // без посетителя данных нет (раньше пустой userId отдавал траты ВСЕХ пользователей)
    if (!query.userId) return { items: [], total: 0, page, limit, pages: 1 };
    const sort: ExpenseSortField = EXPENSE_ORDER_FIELDS.includes(query.sort as ExpenseSortField)
      ? (query.sort as ExpenseSortField)
      : 'date';
    const order: SortOrder = query.order === 'asc' ? 'asc' : 'desc';

    const where: Prisma.ExpenseWhereInput = { userId: query.userId };
    if (query.days && query.days > 0) {
      // календарные дни по локальному времени (включая сегодня) — синхронно с /stats/summary
      where.date = { gte: sinceDaysAgo(query.days) };
    }
    if (query.categoryId) where.categoryId = query.categoryId;
    if (query.minTotal !== undefined || query.maxTotal !== undefined) {
      where.total = {
        ...(query.minTotal !== undefined ? { gte: query.minTotal } : {}),
        ...(query.maxTotal !== undefined ? { lte: query.maxTotal } : {}),
      };
    }
    const q = query.search?.trim();
    if (q) {
      where.OR = [
        { note: { contains: q, mode: 'insensitive' } },
        // название покупки без продукта (раньше поиск его не видел)
        { name: { contains: q, mode: 'insensitive' } },
        { product: { name: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const [rows, total] = await Promise.all([
      this.prisma.expense.findMany({
        where,
        orderBy: [{ [sort]: order }, { id: order }], // id — стабильный порядок при равных значениях (иначе строки «прыгают» между страницами)
        skip,
        take: limit,
        include: INCLUDE,
      }),
      this.prisma.expense.count({ where }),
    ]);

    return {
      items: rows.map((e) => this.map(e)),
      total,
      page,
      limit,
      pages: Math.max(Math.ceil(total / limit), 1),
    };
  }

  /** Дата не может быть в будущем (допуск +12ч на разницу таймзон). */
  private ensureNotFuture(d: Date) {
    if (d.getTime() > Date.now() + 12 * 3600000) {
      throw new BadRequestException('Дата траты не может быть в будущем');
    }
  }

  /** «Активно до» раньше даты покупки — бессмыслица (карточка родилась бы просроченной). Сравниваем по календарным дням. */
  private ensureNotBeforePurchase(expiresAt: Date, purchase: Date) {
    const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    if (day(expiresAt) < day(purchase)) {
      throw new BadRequestException('«Активно до» не может быть раньше даты покупки');
    }
  }

  async create(dto: CreateExpenseDto, userId?: number) {
    if (!userId) throw new BadRequestException('Посетитель не определён (нет X-Client-Id)');
    // строгая валидация: у траты должен быть либо продукт, либо непустое название
    if (!dto.productId && !dto.name?.trim()) {
      throw new BadRequestException('Укажите название покупки или выберите позицию');
    }
    if (dto.categoryId) await assertCategoryVisible(this.prisma, userId, dto.categoryId);
    let product: { id: number; price: unknown; rates: unknown; categoryId: number | null; userId: number | null } | null = null;
    if (dto.productId) {
      product = await this.prisma.product.findUnique({
        where: { id: dto.productId },
        select: { id: true, price: true, rates: true, categoryId: true, userId: true },
      });
      if (!product) throw new BadRequestException('Позиция не найдена');
      // в чужой продукт трату писать нельзя (системные шаблоны без владельца — общие)
      const uid = userId ?? null;
      if (product.userId !== null && product.userId !== uid) {
        throw new BadRequestException('Позиция принадлежит другому пользователю');
      }
    }

    const date = dto.date ? new Date(dto.date) : new Date();
    this.ensureNotFuture(date);

    // цена за единицу: явная → из итога (total / qty) → цена продукта; итог всегда = цена × кол-во,
    // иначе unitPrice × qty и total расходились в журнале
    // суммы приходят в валюте dto.currency; в базу пишем ₽ и закрепляем курс, чтобы сумма не менялась вместе с ним
    const now = await this.rates.current();
    const rate = rateOf(now, dto.currency);
    // цена продукта — такой, какой её видит пользователь в своей валюте (по курсу продукта)
    const productPrice = product
      ? roundPrice(Number(product.price) * rateOf(frozenRates(product.rates) ?? now, dto.currency))
      : 0;
    const unitShown = dto.unitPrice ?? (dto.total !== undefined ? dto.total / dto.qty : productPrice);
    const unit = unitShown / rate;
    const total = (dto.total ?? unitShown * dto.qty) / rate;
    if (!total || total <= 0) throw new BadRequestException('Не удалось определить сумму траты');
    if (total > MAX_AMOUNT || unit > MAX_AMOUNT) throw new BadRequestException('Сумма траты слишком велика');

    // трата продукта несёт «активно до» — обязательное поле; трата без продукта срока не имеет
    let expiresAt: Date | null = null;
    if (dto.productId) {
      expiresAt = parseActiveUntil(dto.expiresAt);
    } else if (dto.expiresAt) {
      expiresAt = parseActiveUntil(dto.expiresAt);
    }
    if (expiresAt) this.ensureNotBeforePurchase(expiresAt, date);

    const created = await this.prisma.expense.create({
      data: {
        productId: dto.productId ?? null,
        categoryId: dto.categoryId ?? product?.categoryId ?? null,
        userId: userId ?? null,
        qty: dto.qty,
        unitPrice: new Prisma.Decimal(unit),
        total: new Prisma.Decimal(total),
        rates: ratesJson(now),
        name: dto.name ?? null,
        note: dto.note ?? null,
        date,
        expiresAt,
      },
      include: INCLUDE,
    });
    return this.map(created);
  }

  /**
   * Частичная правка траты владельцем: «активно до», кол-во, цена, заметка, дата.
   * qty/unitPrice меняются парой — total пересчитывается, чтобы журнал оставался согласованным.
   */
  async update(id: number, dto: UpdateExpenseDto, userId: number | null) {
    const expense = await this.prisma.expense.findUnique({ where: { id } });
    // правка доступна только владельцу строки; чужие, системные и анонимные — как «не найдено»
    if (!expense || expense.userId === null || expense.userId !== userId) {
      throw new NotFoundException('Трата не найдена');
    }

    const date = dto.date ? new Date(dto.date) : undefined;
    if (date) this.ensureNotFuture(date);

    // undefined — не трогать; null — сбросить (только у трат без продукта); строка ISO — установить.
    // У траты продукта «активно до» обязательно: сбросить его нельзя.
    let expiresAt: Date | null | undefined;
    if (dto.expiresAt === undefined) expiresAt = undefined;
    else if (dto.expiresAt === null) {
      if (expense.productId) parseActiveUntil(null);
      expiresAt = null;
    } else expiresAt = parseActiveUntil(dto.expiresAt);
    const effectiveExpiry = expiresAt === undefined ? expense.expiresAt : expiresAt;
    if (effectiveExpiry && (expiresAt !== undefined || date)) this.ensureNotBeforePurchase(effectiveExpiry, date ?? expense.date);

    const data: Prisma.ExpenseUncheckedUpdateInput = {
      expiresAt,
      qty: dto.qty,
      note: dto.note,
      date,
    };

    if (dto.qty !== undefined || dto.unitPrice !== undefined) {
      // правка идёт по курсу, закреплённому за тратой: исправление цены не сдвигает курс записи
      const saved = frozenRates(expense.rates);
      const base = saved ?? (await this.rates.current());
      const unit = dto.unitPrice !== undefined ? dto.unitPrice / rateOf(base, dto.currency) : Number(expense.unitPrice);
      const total = unit * (dto.qty ?? expense.qty);
      if (!total || total <= 0) throw new BadRequestException('Не удалось определить сумму траты');
      if (total > MAX_AMOUNT || unit > MAX_AMOUNT) throw new BadRequestException('Сумма траты слишком велика');
      data.unitPrice = new Prisma.Decimal(unit);
      data.total = new Prisma.Decimal(total);
      if (!saved) data.rates = ratesJson(base);
    }

    const updated = await this.prisma.expense.update({ where: { id }, data, include: INCLUDE });
    return this.map(updated);
  }

  /** Удаление — тоже только владельцем строки (чужие/системные/анонимные — «не найдено»). */
  async remove(id: number, userId: number | null) {
    const expense = await this.prisma.expense.findUnique({ where: { id } });
    if (!expense || expense.userId === null || expense.userId !== userId) {
      throw new NotFoundException('Трата не найдена');
    }
    await this.prisma.expense.delete({ where: { id } });
    return { ok: true };
  }

  /**
   * Вынести трату в «продукты»: из квитанции создаётся продукт-шаблон
   * (цена = цена траты, категория наследуется), а сама трата становится его первой покупкой.
   * Так журнал трат остаётся главным: продукт — не отдельная сущность, а трата под контролем срока.
   */
  async toProduct(id: number, dto: ExpenseToProductDto, userId: number | null) {
    const expense = await this.prisma.expense.findUnique({ where: { id } });
    if (!expense || expense.userId === null || expense.userId !== userId) {
      throw new NotFoundException('Трата не найдена');
    }
    if (expense.productId) throw new BadRequestException('Трата уже добавлена в «Сроки»');

    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Укажите название позиции');
    const expiresAt = parseActiveUntil(dto.expiresAt);
    this.ensureNotBeforePurchase(expiresAt, expense.date);
    if (dto.categoryId) await assertCategoryVisible(this.prisma, userId, dto.categoryId);

    const result = await this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          name,
          price: expense.unitPrice,
          rates: ratesJson(frozenRates(expense.rates)),
          categoryId: dto.categoryId ?? expense.categoryId ?? null,
          userId: expense.userId,
          kind: 'asset',
          expiresAt,
        },
      });
      // срок — и на первой покупке: на ACTIVE NOW «активно до» берётся с последней траты
      const linked = await tx.expense.update({
        where: { id },
        data: { productId: product.id, expiresAt },
        include: INCLUDE,
      });
      return { product, expense: linked };
    });

    return {
      product: { ...result.product, price: Number(result.product.price) },
      expense: this.map(result.expense),
    };
  }
}

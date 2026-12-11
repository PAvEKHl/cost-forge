import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateVisitorDto } from './dto/visitor.dto';

@Injectable()
export class VisitorsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Регистрирует/обновляет посетителя по clientId (приходит из localStorage браузера). */
  async register(dto: CreateVisitorDto) {
    const name = dto.name?.trim() || `Гость-${dto.clientId.slice(0, 4).toUpperCase()}`;
    const user = await this.prisma.user.upsert({
      where: { clientId: dto.clientId },
      update: { lastSeenAt: new Date(), ...(dto.name ? { name } : {}) },
      create: { clientId: dto.clientId, name, source: 'visitor' },
    });
    return user;
  }

  /**
   * Посетитель по X-Client-Id. Незнакомый, но корректный id регистрируется на лету: страницы шлют
   * запросы раньше, чем отработает POST /visitors, и без этого первый заход получал userId = null
   * (а такие чтения раньше отдавали данные ВСЕХ пользователей). Нет заголовка / мусор — null.
   */
  async resolveByClientId(clientId: string | undefined): Promise<number | null> {
    const id = clientId?.trim();
    if (!id || id.length < 8 || id.length > 64) return null;
    const user = await this.prisma.user.findUnique({
      where: { clientId: id },
      select: { id: true },
    });
    if (user) return user.id;
    const created = await this.register({ clientId: id });
    return created.id;
  }

  /** Все пользователи + агрегаты (для CRM админа). users немного — сортировка в памяти. */
  async crmList(opts: { search?: string; sort?: string; order?: string; page?: number; limit?: number }) {
    const page = Math.max(Math.floor(opts.page ?? 1) || 1, 1);
    const limit = Math.min(Math.max(Math.floor(opts.limit ?? 25) || 25, 1), 200);

    const where: Prisma.UserWhereInput = opts.search?.trim()
      ? { OR: [{ name: { contains: opts.search.trim(), mode: 'insensitive' } }, { clientId: { contains: opts.search.trim() } }] }
      : {};

    const [users, prodAgg, expAgg] = await Promise.all([
      this.prisma.user.findMany({ where, orderBy: { lastSeenAt: 'desc' } }),
      this.prisma.product.groupBy({ by: ['userId'], _count: { _all: true } }),
      this.prisma.expense.groupBy({ by: ['userId'], _count: { _all: true }, _sum: { total: true } }),
    ]);

    const prodMap = new Map(prodAgg.map((a) => [a.userId ?? -1, a._count._all]));
    const expMap = new Map(expAgg.map((a) => [a.userId ?? -1, a._count._all]));
    const sumMap = new Map(expAgg.map((a) => [a.userId ?? -1, Number(a._sum.total ?? 0)]));

    // виртуальная строка «Система» — демо-данные сидов (userId = null)
    const systemProducts = prodMap.get(-1) ?? 0;
    const systemExpenses = expMap.get(-1) ?? 0;
    const systemTotal = sumMap.get(-1) ?? 0;
    const rows: Array<{
      id: number | null;
      system: boolean;
      name: string;
      clientId: string | null;
      color: string | null;
      source: string;
      lastSeenAt: Date | null;
      createdAt: Date | null;
      productsCount: number;
      expensesCount: number;
      totalSpent: number;
    }> = [];

    if (systemProducts > 0 || systemExpenses > 0) {
      rows.push({
        id: null,
        system: true,
        name: 'SYSTEM (demo)',
        clientId: null,
        color: '#ff2ec4',
        source: 'system',
        lastSeenAt: null,
        createdAt: null,
        productsCount: systemProducts,
        expensesCount: systemExpenses,
        totalSpent: systemTotal,
      });
    }

    for (const u of users) {
      rows.push({
        id: u.id,
        system: false,
        name: u.name,
        clientId: u.clientId,
        color: u.color ?? null,
        source: u.source,
        lastSeenAt: u.lastSeenAt,
        createdAt: u.createdAt,
        productsCount: prodMap.get(u.id) ?? 0,
        expensesCount: expMap.get(u.id) ?? 0,
        totalSpent: sumMap.get(u.id) ?? 0,
      });
    }

    const sort = ['lastSeen', 'total', 'expenses', 'products', 'name'].includes(opts.sort ?? '')
      ? (opts.sort as string)
      : 'lastSeen';
    const dir = opts.order === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      switch (sort) {
        case 'total':
          return (a.totalSpent - b.totalSpent) * dir;
        case 'expenses':
          return (a.expensesCount - b.expensesCount) * dir;
        case 'products':
          return (a.productsCount - b.productsCount) * dir;
        case 'name':
          return a.name.localeCompare(b.name) * dir;
        default: {
          const av = a.lastSeenAt ? a.lastSeenAt.getTime() : 0;
          const bv = b.lastSeenAt ? b.lastSeenAt.getTime() : 0;
          return (av - bv) * dir;
        }
      }
    });

    const total = rows.length;
    const items = rows.slice((page - 1) * limit, page * limit);
    return { items, total, page, limit, pages: Math.max(Math.ceil(total / limit), 1) };
  }

  /** Карточка пользователя: продукты, траты, суммы. id=null → системные (демо) данные. */
  async crmDetail(id: number | null) {
    const userWhere = id === null ? { userId: null } : { userId: id };
    const user = id === null ? null : await this.prisma.user.findUnique({ where: { id } });
    if (id !== null && !user) return null;

    const [products, expenses, agg, productsTotal] = await Promise.all([
      this.prisma.product.findMany({
        where: userWhere,
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: { category: true, _count: { select: { expenses: true } } },
      }),
      this.prisma.expense.findMany({
        where: userWhere,
        orderBy: { date: 'desc' },
        take: 15,
        include: { product: { select: { name: true } }, category: true },
      }),
      this.prisma.expense.aggregate({
        where: userWhere,
        _count: { _all: true },
        _sum: { total: true },
      }),
      this.prisma.product.count({ where: userWhere }),
    ]);

    // по категориям
    const byCat = new Map<string, { name: string; color: string; total: number }>();
    const allExpenses = await this.prisma.expense.findMany({
      where: userWhere,
      include: { category: { select: { name: true, color: true } } },
    });
    for (const e of allExpenses) {
      const key = e.category?.name ?? 'Без категории';
      const c = byCat.get(key) ?? { name: key, color: e.category?.color ?? '#5f7aa8', total: 0 };
      c.total += Number(e.total);
      byCat.set(key, c);
    }

    return {
      user: user
        ? {
            id: user.id,
            name: user.name,
            clientId: user.clientId,
            source: user.source,
            lastSeenAt: user.lastSeenAt,
            createdAt: user.createdAt,
          }
        : { id: null, name: 'SYSTEM (demo)', clientId: null, source: 'system', lastSeenAt: null, createdAt: null },
      totals: {
        expenses: agg._count._all,
        totalSpent: Number(agg._sum.total ?? 0),
      },
      // продуктов всего (список ниже обрезан до 100 для страницы)
      productsTotal,
      products: products.map((p) => ({
        id: p.id,
        name: p.name,
        price: Number(p.price),
        category: p.category ? { name: p.category.name, color: p.category.color } : null,
        operations: p._count.expenses,
        createdAt: p.createdAt,
      })),
      byCategory: [...byCat.values()].sort((a, b) => b.total - a.total),
      recentExpenses: expenses.map((e) => ({
        id: e.id,
        date: e.date,
        product: e.product?.name ?? null,
        category: e.category ? { name: e.category.name, color: e.category.color } : null,
        qty: e.qty,
        total: Number(e.total),
        note: e.note,
      })),
    };
  }
}

import { Injectable } from '@nestjs/common';
import { ratesJson } from '../common/money';
import { RatesService } from '../rates/rates.service';
import { PrismaService } from '../prisma/prisma.service';
import { ensureBuiltinCategories } from '../common/categories';
import { DEMO_CATEGORIES, DEMO_PRODUCTS, buildDemoExpenseRows, demoProductData } from './demo-data';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rates: RatesService,
  ) {}

  async overview() {
    const dayAgo = new Date(Date.now() - 86400000);

    const [
      products,
      expenses,
      categories,
      themes,
      errorLogs,
      errorLogs24h,
      users,
      allTimeSpent,
      recentErrors,
      dbSizeRows,
    ] = await Promise.all([
      this.prisma.product.count(),
      this.prisma.expense.count(),
      this.prisma.category.count(),
      this.prisma.theme.count(),
      this.prisma.errorLog.count(),
      this.prisma.errorLog.count({ where: { createdAt: { gte: dayAgo } } }),
      this.prisma.user.count(),
      this.prisma.expense.aggregate({ _sum: { total: true } }),
      this.prisma.errorLog.findMany({ orderBy: { createdAt: 'desc' }, take: 5 }),
      this.prisma.$queryRaw<Array<{ size: bigint }>>`SELECT pg_database_size(current_database()) AS size`,
    ]);

    return {
      counts: {
        products,
        expenses,
        categories,
        themes,
        errorLogs,
        errorLogs24h,
        users,
      },
      totalSpentAllTime: Number(allTimeSpent._sum.total ?? 0),
      recentErrors,
      dbSizeBytes: Number(dbSizeRows[0]?.size ?? 0),
    };
  }

  /**
   * Демо-данные: докидывает недостающие категории/продукты из сида
   * и генерирует траты за 60 дней, если трат ещё нет.
   */
  async seedDemoData() {
    const rates = ratesJson(await this.rates.current());
    return this.prisma.$transaction(async (tx) => {
      const { byName: catByName, created: categoriesCreated } = await ensureBuiltinCategories(tx, DEMO_CATEGORIES);

      let productsCreated = 0;
      for (const p of DEMO_PRODUCTS) {
        const exists = await tx.product.findFirst({ where: { name: p.name } });
        if (!exists) {
          await tx.product.create({
            data: { ...demoProductData(p, catByName.get(p.category)), rates },
          });
          productsCreated++;
        }
      }
      const products = await tx.product.findMany();

      let expensesCreated = 0;
      let expensesSkipped = false;
      if ((await tx.expense.count()) > 0) {
        expensesSkipped = true;
      } else {
        const rows = buildDemoExpenseRows(products, 60);
        await tx.expense.createMany({ data: rows.map((r) => ({ ...r, rates })) });
        expensesCreated = rows.length;
      }

      return {
        categoriesCreated,
        productsCreated,
        expensesCreated,
        expensesSkipped,
      };
    });
  }

  /** Полная очистка данных: траты → продукты → категории. Темы, юзеры и логи не трогаем. */
  clearAllData() {
    return this.prisma.$transaction(async (tx) => {
      const expenses = await tx.expense.deleteMany({});
      const products = await tx.product.deleteMany({});
      const categories = await tx.category.deleteMany({});
      return {
        expenses: expenses.count,
        products: products.count,
        categories: categories.count,
      };
    });
  }
}

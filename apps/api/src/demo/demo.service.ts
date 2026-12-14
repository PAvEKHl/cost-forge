import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { VisitorsService } from '../visitors/visitors.service';
import { DEMO_CATEGORIES, DEMO_PRODUCTS, DEMO_SHOWCASE, buildDemoExpenseRows, demoProductData } from '../admin/demo-data';
import { ensureBuiltinCategories } from '../common/categories';
import { ratesJson } from '../common/money';
import { RatesService } from '../rates/rates.service';
import { buildSnapshotBuffer } from '../snapshots/snapshots.service';

@Injectable()
export class DemoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly visitors: VisitorsService,
    private readonly rates: RatesService,
  ) {}

  /**
   * Демо-данные для текущего посетителя (в отличие от админского /admin/demo-data,
   * который создаёт без владельца): категории — общие, продукты и траты получают
   * userId текущего юзера, чтобы сразу появились на его дашборде.
   */
  async seedForMe(clientId: string | undefined) {
    if (!clientId) throw new BadRequestException('Не передан X-Client-Id');
    const user = await this.visitors.register({ clientId });

    const rates = ratesJson(await this.rates.current());

    return this.prisma.$transaction(async (tx) => {
      // демо-категории — встроенные (общие, только чтение): недостающие создаём один раз, без дублей
      const { byName: catByName, created: categoriesCreated } = await ensureBuiltinCategories(tx, DEMO_CATEGORIES);

      let productsCreated = 0;
      for (const p of DEMO_PRODUCTS) {
        const exists = await tx.product.findFirst({ where: { name: p.name, userId: user.id } });
        if (!exists) {
          await tx.product.create({
            data: { ...demoProductData(p, catByName.get(p.category), user.id), rates },
          });
          productsCreated++;
        }
      }
      const products = await tx.product.findMany({ where: { userId: user.id } });

      let expensesCreated = 0;
      let expensesSkipped = false;
      let snapshotsCreated = 0;
      if ((await tx.expense.count({ where: { userId: user.id } })) > 0) {
        expensesSkipped = true;
      } else {
        const rows = buildDemoExpenseRows(products, 60, user.id, DEMO_SHOWCASE);
        await tx.expense.createMany({ data: rows.map((r) => ({ ...r, rates })) });
        expensesCreated = rows.length;

        // витринные записи для списка «ЗАПИСИ»: 7 снимков вглубь времени —
        // у каждого своя дата, подпись и объём (как настоящие сохранения за пару недель)
        const seededProducts = await tx.product.findMany({
          where: { userId: user.id },
          orderBy: { id: 'asc' },
          include: { category: { select: { name: true } } },
        });
        const seededExpenses = await tx.expense.findMany({
          where: { userId: user.id },
          orderBy: { date: 'asc' },
          include: { product: { select: { id: true, name: true } }, category: { select: { name: true } } },
        });
        const demoSnapshots: Array<{ daysAgo: number; hour: number; label: string }> = [
          { daysAgo: 17, hour: 10, label: 'как всё начиналось' },
          { daysAgo: 14, hour: 19, label: 'неделя 1' },
          { daysAgo: 11, hour: 12, label: 'зарплата пришла' },
          { daysAgo: 8, hour: 20, label: 'неделя 2' },
          { daysAgo: 5, hour: 11, label: 'перед уборкой' },
          { daysAgo: 3, hour: 18, label: 'почти финал' },
          { daysAgo: 1, hour: 9, label: 'финальный чек-поинт' },
        ];
        for (const s of demoSnapshots) {
          const at = new Date(Date.now() - s.daysAgo * 86400000);
          at.setHours(s.hour, 0, 0, 0);
          // снимок «на ту дату»: только траты, сделанные к этому моменту
          const slice = seededExpenses.filter((e) => e.date.getTime() <= at.getTime());
          if (slice.length === 0) continue;
          const { buffer, productsCount, expensesCount } = buildSnapshotBuffer(seededProducts, slice);
          await tx.snapshot.create({
            data: {
              userId: user.id,
              label: s.label,
              productsCount,
              expensesCount,
              sizeBytes: buffer.length,
              payload: buffer,
              createdAt: at,
            },
          });
          snapshotsCreated++;
        }
      }

      return {
        categoriesCreated,
        productsCreated,
        expensesCreated,
        expensesSkipped,
        snapshotsCreated,
      };
    });
  }

  /** Очистить только данные текущего посетителя: его траты и его продукты. */
  async clearMine(clientId: string | undefined) {
    if (!clientId) throw new BadRequestException('Не передан X-Client-Id');
    const userId = await this.visitors.resolveByClientId(clientId);
    if (!userId) return { expenses: 0, products: 0 };

    return this.prisma.$transaction(async (tx) => {
      const expenses = await tx.expense.deleteMany({ where: { userId } });
      const products = await tx.product.deleteMany({ where: { userId } });
      return { expenses: expenses.count, products: products.count };
    });
  }
}

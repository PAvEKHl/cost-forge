import { Prisma, PrismaClient } from '@prisma/client';

type Db = Pick<PrismaClient, 'product' | 'expense'> | Prisma.TransactionClient;

/**
 * Перед удалением продуктов копируем название продукта в Expense.name тех трат, у которых имени нет:
 * иначе после onDelete: SetNull журнал показывает безликое «удалённый продукт». Уже названные не трогаем.
 */
export async function preserveExpenseNames(db: Db, productIds: number[]) {
  if (!productIds.length) return;
  const products = await db.product.findMany({ where: { id: { in: productIds } }, select: { id: true, name: true } });
  for (const p of products) {
    await db.expense.updateMany({
      where: { productId: p.id, OR: [{ name: null }, { name: '' }] },
      data: { name: p.name.slice(0, 200) },
    });
  }
}

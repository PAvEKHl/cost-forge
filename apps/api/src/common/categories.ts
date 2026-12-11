import { BadRequestException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

/** И обычный клиент, и клиент интерактивной транзакции. */
type Db = Pick<PrismaClient, 'category'> | Prisma.TransactionClient;

/**
 * Категории принадлежат посетителю: видны встроенные (userId = null — демо/сид, только чтение)
 * и собственные. Чужие недоступны вовсе.
 */
export const visibleCategories = (userId: number | null | undefined): Prisma.CategoryWhereInput => ({
  OR: userId ? [{ userId: null }, { userId }] : [{ userId: null }],
});

/** Категория по имени (без регистра): своя приоритетнее встроенной. */
export async function findVisibleByName(db: Db, userId: number | null | undefined, name: string) {
  const rows = await db.category.findMany({
    where: { AND: [visibleCategories(userId), { name: { equals: name, mode: 'insensitive' } }] },
  });
  return rows.find((c) => c.userId === userId) ?? rows[0] ?? null;
}

/** Найти видимую категорию по имени или создать личную (гонка по уникальному индексу — перечитываем). */
export async function resolveCategory(db: Db, userId: number, name: string, color?: string) {
  const found = await findVisibleByName(db, userId, name);
  if (found) return { category: found, created: false };
  try {
    const category = await db.category.create({ data: { name, userId, ...(color ? { color } : {}) } });
    return { category, created: true };
  } catch {
    const again = await findVisibleByName(db, userId, name);
    if (again) return { category: again, created: false };
    throw new BadRequestException('Не удалось создать категорию');
  }
}

/** Категория с таким id должна быть видна посетителю (встроенная или своя), иначе — ошибка валидации. */
export async function assertCategoryVisible(db: Db, userId: number | null | undefined, id: number) {
  const cat = await db.category.findFirst({ where: { AND: [{ id }, visibleCategories(userId)] }, select: { id: true } });
  if (!cat) throw new BadRequestException('Категория не найдена');
}

/** Встроенные категории (userId = null): создаём недостающие, без дублей. Возвращает name → id. */
export async function ensureBuiltinCategories(db: Db, list: Array<{ name: string; color: string }>) {
  const existing = await db.category.findMany({ where: { userId: null } });
  const byName = new Map(existing.map((c) => [c.name, c.id]));
  let created = 0;
  for (const c of list) {
    if (byName.has(c.name)) continue;
    const row = await db.category.create({ data: { name: c.name, color: c.color, userId: null } });
    byName.set(row.name, row.id);
    created++;
  }
  return { byName, created };
}

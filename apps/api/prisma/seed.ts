/* eslint-disable no-console */
import { PrismaClient, Prisma } from '@prisma/client';
import { DEMO_CATEGORIES, DEMO_PRODUCTS, DEMO_SHOWCASE, buildDemoExpenseRows, demoProductData, demoProductExpiry } from '../src/admin/demo-data';
import { ensureBuiltinCategories } from '../src/common/categories';
import { BUILTIN_THEMES as THEMES } from '../src/themes/builtin-themes';

const prisma = new PrismaClient();

const USERS: Array<{ clientId: string; name: string; email: string; color: string; source: string }> = [
  { clientId: 'system-egor', name: 'Egor (owner)', email: 'egor@costforge.io', color: '#00f0ff', source: 'system' },
  { clientId: 'system-alice', name: 'Alice Ops', email: 'alice@costforge.io', color: '#b6ff00', source: 'system' },
  { clientId: 'system-max', name: 'Max Sales', email: 'max@costforge.io', color: '#ff2ec4', source: 'system' },
];

const PRODUCTS = DEMO_PRODUCTS;

async function main() {
  console.log('⚡ Сид: пользователи...');
  for (const u of USERS) {
    await prisma.user.upsert({
      where: { clientId: u.clientId },
      update: { name: u.name, email: u.email, color: u.color, source: u.source },
      create: { clientId: u.clientId, name: u.name, email: u.email, color: u.color, source: u.source },
    });
  }

  // Владельцев не переназначаем: сид идемпотентен. Данные сида остаются без владельца
  // (userId = null) — это «SYSTEM»-строка в CRM; чужие/админские записи не трогаем.

  console.log('⚡ Сид: темы...');
  for (const t of THEMES) {
    await prisma.theme.upsert({
      where: { name: t.name },
      update: { colors: t.colors as Prisma.InputJsonValue },
      create: { name: t.name, colors: t.colors as Prisma.InputJsonValue, isBuiltin: true },
    });
  }

  console.log('⚡ Сид: категории...');
  // встроенные категории (userId = null): без createMany+skipDuplicates — NULL в уникальном индексе дубли не ловит
  const builtin = await ensureBuiltinCategories(prisma, DEMO_CATEGORIES);
  const catByName = builtin.byName;

  console.log('⚡ Сид: продукты...');
  for (const p of PRODUCTS) {
    const exists = await prisma.product.findFirst({ where: { name: p.name } });
    if (exists) {
      // база уже засеяна — идемпотентно обновляем только поля новой модели
      await prisma.product.update({
        where: { id: exists.id },
        data: {
          kind: p.kind ?? 'asset',
          periodDays: p.periodDays ?? null,
          // уже засеянным продуктам без срока — проставляем «активно до»
          ...(exists.expiresAt ? {} : { expiresAt: demoProductExpiry(p) }),
        },
      });
    } else {
      await prisma.product.create({
        data: demoProductData(p, catByName.get(p.category)),
      });
    }
  }
  const products = await prisma.product.findMany();

  console.log('⚡ Сид: траты за 60 дней...');
  const existing = await prisma.expense.count();
  if (existing > 0) {
    console.log(`— траты уже есть (${existing}), пропускаю генерацию`);
  } else {
    const rows = buildDemoExpenseRows(products, 60, null, DEMO_SHOWCASE);
    await prisma.expense.createMany({ data: rows });
    console.log(`— создано трат: ${rows.length}`);
  }

  console.log('✅ Сид завершён.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

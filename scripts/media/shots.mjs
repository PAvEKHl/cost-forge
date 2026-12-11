// GRA-16 · Step 6 — case screenshots: 1440×900 @2x → 2400×1500 WebP into the site's public/images/cases/cost-forge.
// Usage: node shots.mjs   (MEDIA_WEB_URL / MEDIA_API_URL, default localhost; reseeds demo data for the media visitor)
// Main theme is SLATE LIGHT (the default for new visitors); dashboard-neon is the dark contrast shot.
// The admin shot needs MEDIA_ADMIN_KEY in the environment and is skipped without it.
import { join } from 'node:path';
import { launch, resetDemo, settle, shot, storageInit, themeId, THEMES, WEB } from './lib.mjs';

const RECEIPT = join(import.meta.dirname, '..', 'fixtures', 'receipt-grocery-ru.png');
const NO_FAB = { 'costforge-ai-fab-hidden': '1' };
/** ONLY=expenses,dashboard-forecast node shots.mjs — retake selected shots (groups without them are skipped). */
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const want = (...names) => !ONLY || names.some((n) => ONLY.includes(n));
const snap = (page, name) => (want(name) ? shot(page, name) : Promise.resolve());

/** Scroll so that the element sits `offset` px below the top of the viewport. */
async function scrollTo(page, locator, offset = 76) {
  await locator.first().evaluate((el, off) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - off, behavior: 'instant' }), offset);
  await page.waitForTimeout(500);
}

async function session(names, opts, fn) {
  if (!want(...names)) return;
  const { browser, page } = await launch({ storage: storageInit(opts) });
  try {
    await fn(page);
  } finally {
    await browser.close();
  }
}

async function main() {
  const SLATE = await themeId(THEMES.slate);
  const NEON = await themeId(THEMES.neon);
  const ADMIN_KEY = process.env.MEDIA_ADMIN_KEY;
  const seed = ONLY ? null : await resetDemo();
  if (seed) console.log(`demo seeded: ${seed.expensesCreated} expenses, ${seed.productsCreated} expiry items`);

  // ---- SLATE LIGHT: dashboard, expenses, expiries, themes, admin ----
  await session(['dashboard', 'dashboard-forecast', 'expenses', 'expenses-filter', 'expiries', 'expiries-filter', 'themes', 'admin'], { theme: SLATE, extra: NO_FAB }, async (page) => {
    await page.goto(WEB + '/');
    await settle(page, 1500);
    await snap(page, 'dashboard');

    await scrollTo(page, page.getByText('Расходы по дням', { exact: false }), 112);
    await settle(page, 600);
    await snap(page, 'dashboard-forecast');

    await page.goto(WEB + '/expenses');
    await settle(page, 1200);
    const filterSelect = page.locator('select').filter({ hasText: 'все категории' });
    await scrollTo(page, filterSelect, 128);
    await snap(page, 'expenses');

    await page.getByRole('button', { name: '90Д', exact: true }).first().click();
    await filterSelect.first().selectOption({ label: 'Продукты' });
    await settle(page, 900);
    await scrollTo(page, filterSelect, 128);
    await snap(page, 'expenses-filter');

    await page.goto(WEB + '/products');
    await settle(page, 1200);
    await snap(page, 'expiries');

    await page.getByRole('button', { name: /ИСТЕКАЕТ/ }).first().click();
    await settle(page, 900);
    await snap(page, 'expiries-filter');

    await page.goto(WEB + '/themes');
    await settle(page, 1200);
    await snap(page, 'themes');

    if (!ADMIN_KEY) {
      if (want('admin')) console.log('  admin.webp skipped: set MEDIA_ADMIN_KEY to retake it');
      return;
    }
    await page.goto(WEB + '/admin');
    await settle(page, 800);
    await page.locator('input[type=password]').fill(ADMIN_KEY);
    await page.locator('input[type=password]').press('Enter');
    await settle(page, 1500);
    await snap(page, 'admin');
  });

  // ---- FORGE//AI: receipt photo, then a text command (real Adaption Labs calls) ----
  await session(['assistant-receipt', 'assistant-command'], { theme: SLATE, extra: NO_FAB }, async (page) => {
    await page.goto(WEB + '/assistant');
    await settle(page, 1000);
    await page.locator('input[type=file]').first().setInputFiles(RECEIPT);
    await page.waitForTimeout(600);
    const box = page.locator('textarea').first();
    await box.fill('Распознай чек и добавь позиции');
    const r1 = page.waitForResponse((r) => r.url().includes('/api/ai/chat'), { timeout: 120_000 });
    await box.press('Enter');
    const res1 = await r1;
    console.log(`  receipt → HTTP ${res1.status()}`);
    await settle(page, 1200);
    await snap(page, 'assistant-receipt');

    await box.fill('Добавь кофе 250 рублей и такси 18 BYN');
    const r2 = page.waitForResponse((r) => r.url().includes('/api/ai/chat'), { timeout: 120_000 });
    await box.press('Enter');
    const res2 = await r2;
    console.log(`  command → HTTP ${res2.status()}`);
    await settle(page, 1200);
    await snap(page, 'assistant-command');
  });

  // ---- NEON CORE: the dark contrast shot ----
  await session(['dashboard-neon'], { theme: NEON, extra: NO_FAB }, async (page) => {
    await page.goto(WEB + '/');
    await settle(page, 1500);
    await snap(page, 'dashboard-neon');
  });

  // ---- Onboarding: tour step on an expiry card (index 8 = productCard) ----
  await session(['onboarding'], { theme: SLATE, onboarded: false, tourStep: 8, extra: NO_FAB }, async (page) => {
    await page.goto(WEB + '/products');
    await settle(page, 2200);
    await snap(page, 'onboarding');
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

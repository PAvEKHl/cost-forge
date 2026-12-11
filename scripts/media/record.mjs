// GRA-16 · Step 7 — record the ~86 s demo (6 chapters from docs/GRA-16-spec.md) via CDP Page.startScreencast.
// Output: .work/frames/*.jpg + .work/timeline.json (frame timestamps, chapter marks, LLM wait intervals).
// Usage: node record.mjs   (API :4000 + web :3000; clears and reseeds the media visitor's data through the UI)
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { api, launch, settle, storageInit, themeId, THEMES, WEB } from './lib.mjs';

const WORK = join(import.meta.dirname, '.work');
const FRAMES = join(WORK, 'frames');
const RECEIPT = join(import.meta.dirname, '..', 'fixtures', 'receipt-grocery-ru.png');
rmSync(WORK, { recursive: true, force: true });
mkdirSync(FRAMES, { recursive: true });

// visible cursor + click ripple (headless screencast has no OS cursor)
const CURSOR = () => {
  const install = () => {
    if (document.getElementById('__cursor')) return;
    const st = document.createElement('style');
    st.textContent = `#__cursor{position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;border:2px solid #fff;background:rgba(49,94,251,.35);box-shadow:0 0 0 1px rgba(0,0,0,.35),0 4px 14px rgba(0,0,0,.45);pointer-events:none;z-index:2147483647;transition:transform .12s ease}
#__cursor.down{transform:scale(.72)}
.__ripple{position:fixed;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;border:2px solid #7CE8BF;pointer-events:none;z-index:2147483646;animation:__rip .55s ease-out forwards}
@keyframes __rip{to{transform:scale(3.4);opacity:0}}`;
    document.head.appendChild(st);
    const c = document.createElement('div');
    c.id = '__cursor';
    c.style.transform = 'translate(-100px,-100px)';
    document.body.appendChild(c);
    let x = -100, y = -100;
    addEventListener('mousemove', (e) => { x = e.clientX; y = e.clientY; c.style.left = x + 'px'; c.style.top = y + 'px'; c.style.transform = ''; }, true);
    addEventListener('mousedown', () => {
      c.classList.add('down');
      const r = document.createElement('div'); r.className = '__ripple'; r.style.left = x + 'px'; r.style.top = y + 'px';
      document.body.appendChild(r); setTimeout(() => r.remove(), 700);
    }, true);
    addEventListener('mouseup', () => c.classList.remove('down'), true);
  };
  if (document.body) install(); else addEventListener('DOMContentLoaded', install);
};

const marks = [];
const waits = [];
const now = () => Date.now() / 1000;
const mark = (name) => { marks.push({ name, t: now() }); console.log(`[mark] ${name}`); };

async function main() {
  await api('DELETE', '/my-data').catch(() => undefined); // chapter 1 starts from an empty dashboard

  const slate = await themeId(THEMES.slate);
  const { browser, context, page } = await launch({ storage: storageInit({ theme: slate, extra: { 'costforge-ai-fab-hidden': '1' } }) });
  await context.addInitScript(CURSOR);
  const pause = (ms) => page.waitForTimeout(ms);

  let mx = 720, my = 450;
  async function moveTo(locator, { dx = 0, dy = 0, steps = 22 } = {}) {
    await locator.scrollIntoViewIfNeeded({ timeout: 2500 }).catch(() => undefined);
    const b = await locator.boundingBox();
    const x = b.x + b.width / 2 + dx, y = b.y + b.height / 2 + dy;
    await page.mouse.move(x, y, { steps });
    mx = x; my = y;
    await pause(160);
  }
  async function click(locator, opts) {
    await moveTo(locator, opts);
    await page.mouse.down(); await pause(70); await page.mouse.up();
  }
  async function typeSlow(locator, text) {
    await click(locator);
    await page.keyboard.type(text, { delay: 32 });
  }
  async function smoothScroll(top, ms = 1400) {
    await page.evaluate((t) => window.scrollTo({ top: t, behavior: 'smooth' }), top);
    await pause(ms);
  }
  /** send in the assistant and record the LLM wait interval (sped up ×2.2 in the edit) */
  async function sendAndWait(box) {
    const resp = page.waitForResponse((r) => r.url().includes('/api/ai/chat'), { timeout: 120_000 });
    const start = now();
    await box.press('Enter');
    const r = await resp;
    await pause(350); // render
    waits.push({ start: start + 0.4, end: now() });
    console.log(`  ai/chat → ${r.status()} in ${(now() - start).toFixed(1)} s`);
  }

  await page.goto(WEB + '/');
  await settle(page, 1500);
  await page.mouse.move(mx, my);

  const cdp = await context.newCDPSession(page);
  const frames = [];
  let n = 0;
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    const file = `f${String(n++).padStart(5, '0')}.jpg`;
    writeFileSync(join(FRAMES, file), Buffer.from(data, 'base64'));
    frames.push({ file, t: metadata.timestamp ?? now() });
    await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined);
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: 1920, maxHeight: 1200, everyNthFrame: 1 });
  await pause(400);

  // 1 · Intro — empty dashboard
  mark('intro');
  await page.mouse.move(400, 300, { steps: 30 });
  await pause(2600);
  await moveTo(page.locator('text=COST//FORGE').first(), { steps: 26 });
  await pause(1600);

  // 2 · Demo data in one click
  mark('demo');
  await click(page.getByRole('button', { name: /ДЕМО И КОПИИ/ }).first());
  await pause(900);
  await click(page.getByRole('button', { name: 'Демо-данные', exact: true }).first());
  await page.waitForResponse((r) => r.url().includes('/api/demo-data'), { timeout: 30_000 });
  await pause(2400);
  await click(page.getByRole('button', { name: /ДЕМО И КОПИИ/ }).first()); // collapse the panel again
  await pause(800);
  await page.mouse.move(900, 600, { steps: 20 });
  await smoothScroll(900, 2200);
  await pause(1200);
  await smoothScroll(0, 1500);

  // 3 · Expenses and Expiries
  mark('expenses');
  await click(page.locator('aside nav a[href="/expenses"]').first());
  await settle(page, 900);
  const cat = page.locator('select').filter({ hasText: 'все категории' }).first();
  const catTop = await cat.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  await smoothScroll(catTop - 128, 1400);
  await moveTo(page.getByRole('button', { name: '90Д', exact: true }).first());
  await page.mouse.down(); await pause(70); await page.mouse.up();
  await pause(700);
  await moveTo(cat);
  await page.mouse.down(); await pause(70); await page.mouse.up();
  await cat.selectOption({ label: 'Продукты' });
  await pause(2200);
  await click(page.locator('aside nav a[href="/products"]').first());
  await settle(page, 1200);
  await click(page.getByRole('button', { name: /ИСТЕКАЕТ/ }).first());
  await pause(1600);
  await moveTo(page.locator('[data-tour="product-card-first"]').first(), { steps: 26 });
  await pause(1800);

  // 4 · FORGE//AI — receipt photo, then a text command
  mark('ai');
  await click(page.locator('aside a[data-tour="ai-nav"]').first());
  await settle(page, 900);
  const attach = page.locator('button', { hasText: '📎' }).first();
  await moveTo(attach);
  await page.mouse.down(); await pause(70); await page.mouse.up();
  await page.locator('input[type=file]').first().setInputFiles(RECEIPT);
  await pause(900);
  const box = page.locator('textarea').first();
  await typeSlow(box, 'Распознай чек и добавь позиции');
  await pause(300);
  await sendAndWait(box);
  await pause(3600);
  await typeSlow(box, 'Удали последнюю трату');
  await pause(300);
  await sendAndWait(box);
  await pause(2800);

  // 5 · Themes: SLATE LIGHT → NEON CORE
  mark('themes');
  await click(page.locator('aside nav a[href="/themes"]').first());
  await settle(page, 1000);
  const neonCard = page.locator('div').filter({ has: page.getByText('NEON CORE', { exact: true }) }).filter({ has: page.getByRole('button', { name: /применить/i }) }).last();
  await click(neonCard.getByRole('button', { name: /применить/i }).first());
  await pause(2000);
  await click(page.locator('aside nav a[href="/"]').first());
  await settle(page, 900);
  await page.mouse.move(1100, 520, { steps: 24 });
  await pause(2400);

  mark('end');
  await cdp.send('Page.stopScreencast');
  await pause(300);
  await browser.close();

  writeFileSync(join(WORK, 'timeline.json'), JSON.stringify({ frames, marks, waits }, null, 1));
  const dur = marks.at(-1).t - marks[0].t;
  console.log(`frames: ${frames.length}, raw duration ${dur.toFixed(1)} s, waits: ${waits.map((w) => (w.end - w.start).toFixed(1)).join(', ')} s`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

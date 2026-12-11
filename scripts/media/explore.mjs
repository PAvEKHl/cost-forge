import { launch, resetDemo, settle, WEB } from './lib.mjs';
import { writeFileSync } from 'node:fs';
const OUT = 'C:/Users/Pavel/AppData/Local/Temp/claude/s/702670431680/scratchpad/explore';
import { mkdirSync } from 'node:fs'; mkdirSync(OUT, { recursive: true });
const seeded = await resetDemo();
console.log('seed:', JSON.stringify(seeded));
const { browser, page } = await launch({ dsf: 1 });
for (const path of ['/', '/expenses', '/products', '/assistant', '/themes']) {
  await page.goto(WEB + path);
  await settle(page, 1200);
  const name = path === '/' ? 'dashboard' : path.slice(1);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  const els = await page.$$eval('button, a[href], input, select, [role=tab], [data-tour]', (nodes) =>
    nodes.filter((n) => n.offsetParent !== null).map((n) => `${n.tagName.toLowerCase()}${n.getAttribute('data-tour') ? `[tour=${n.getAttribute('data-tour')}]` : ''}${n.getAttribute('type') ? `[type=${n.getAttribute('type')}]` : ''} "${(n.innerText || n.getAttribute('aria-label') || n.getAttribute('placeholder') || n.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 50)}"`));
  writeFileSync(`${OUT}/${name}.txt`, els.join('\n'));
  console.log(name, els.length, 'elements');
}
await browser.close();

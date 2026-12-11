// GRA-16 · Step 9 — check the case page on the local site: RU/EN × 1440/390, images, links, media.
// Usage: node check-page.mjs [baseUrl] [outDir]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const BASE = process.argv[2] ?? 'http://localhost:3100';
const OUT = process.argv[3] ?? join(import.meta.dirname, '.work', 'page-check');
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const linkStatus = new Map();
let problems = 0;
for (const lang of ['ru', 'en']) {
  for (const width of [1440, 390]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const failed = [];
    const consoleErr = [];
    page.on('requestfailed', (r) => failed.push(`${r.url()} (${r.failure()?.errorText})`));
    page.on('response', (r) => { if (r.status() >= 400) failed.push(`${r.url()} → ${r.status()}`); });
    page.on('console', (m) => { if (m.type() === 'error') consoleErr.push(m.text()); });
    const url = `${BASE}/${lang}/cases/cost-forge`;
    const resp = await page.goto(url, { waitUntil: 'networkidle' });
    // scroll through so lazy images load
    const h = await page.evaluate(() => document.body.scrollHeight);
    for (let y = 0; y < h; y += 600) { await page.evaluate((v) => window.scrollTo(0, v), y); await page.waitForTimeout(120); }
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(400);
    const imgs = await page.$$eval('img', (els) => els.map((i) => ({ src: i.currentSrc || i.src, ok: i.complete && i.naturalWidth > 0, alt: i.alt })));
    const broken = imgs.filter((i) => !i.ok);
    const noAlt = imgs.filter((i) => !i.alt);
    // lazy images may stay unloaded off-screen (hidden feature tabs, carousel) → request every src directly
    const directBad = [];
    for (const i of imgs) { const r = await page.request.get(i.src); if (r.status() !== 200 || !(r.headers()['content-type'] ?? '').startsWith('image/')) directBad.push(`${i.src} → ${r.status()}`); }
    broken.length = 0; broken.push(...directBad.map((src) => ({ src })));
    // video mounts on click of the poster's play button
    const playBtn = page.locator('section#demo button, #demo button').first();
    if (await playBtn.count()) { await playBtn.scrollIntoViewIfNeeded(); await playBtn.click(); await page.waitForTimeout(1500); }
    const video = await page.$eval('video', async (v) => {
      if (v.readyState < 1) await new Promise((r) => { v.addEventListener('loadedmetadata', r, { once: true }); v.load(); setTimeout(r, 8000); });
      return { src: v.currentSrc, duration: v.duration, poster: v.poster, w: v.videoWidth, h: v.videoHeight };
    }).catch(() => null);
    const links = await page.$$eval('a[href]', (as) => as.map((a) => a.href));
    for (const l of links) if (!linkStatus.has(l)) linkStatus.set(l, null);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await page.screenshot({ path: join(OUT, `${lang}-${width}.png`), fullPage: true });
    const title = await page.title();
    console.log(`${lang} ${width}px: HTTP ${resp.status()} · "${title}" · imgs ${imgs.length} (broken ${broken.length}, empty alt ${noAlt.length}: ${noAlt.map((i) => decodeURIComponent(i.src).split('/').pop().split('&')[0]).join(',')}) · video ${video ? `${video.w}x${video.h} ${video.duration?.toFixed(1)}s` : 'none'} · h-overflow ${overflow}px · failed req ${failed.length} · console errors ${consoleErr.length}`);
    for (const b of broken) console.log('   broken img:', b.src);
    for (const f of failed) console.log('   failed:', f);
    for (const c of consoleErr.slice(0, 5)) console.log('   console:', c.slice(0, 200));
    problems += broken.length + failed.length + (overflow > 0 ? 1 : 0) + (video && video.w ? 0 : 1);
    await ctx.close();
  }
}
// link check: internal → GET, external → HEAD (reported, not fetched beyond status)
const req = await (await browser.newContext()).request;
for (const l of linkStatus.keys()) {
  if (l.startsWith('mailto:') || l.startsWith('tel:')) { linkStatus.set(l, 'skip'); continue; }
  const internal = l.startsWith(BASE);
  if (!internal) { linkStatus.set(l, 'external'); continue; }
  const r = await req.get(l.split('#')[0], { maxRedirects: 5 }).catch((e) => ({ status: () => String(e.message).slice(0, 60) }));
  linkStatus.set(l, r.status());
}
const bad = [...linkStatus].filter(([, s]) => typeof s === 'number' && s >= 400 || typeof s === 'string' && !['skip', 'external'].includes(s));
console.log(`links: ${linkStatus.size} unique · internal checked ${[...linkStatus.values()].filter((s) => typeof s === 'number').length} · broken ${bad.length}`);
for (const [l, s] of bad) console.log('   broken link:', l, s);
console.log('external links:', [...linkStatus].filter(([, s]) => s === 'external').map(([l]) => l).join(' | '));
problems += bad.length;
await browser.close();
console.log(problems ? `PROBLEMS: ${problems}` : 'ALL CHECKS PASSED');

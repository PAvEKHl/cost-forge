// Shared helpers for GRA-16 media capture (screenshots, graphics, video).
import { chromium } from 'playwright';
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const WEB = process.env.MEDIA_WEB_URL || 'http://localhost:3000';
export const API = process.env.MEDIA_API_URL || 'http://localhost:4000';
export const SITE = 'O:/Egor`s his siteANDMe/Egore site';
export const IMG_DIR = join(SITE, 'public/images/cases/cost-forge');
export const VID_DIR = join(SITE, 'public/videos/cases/cost-forge');
export const CLIENT_ID = 'media-gra16-cost-forge';
/** Theme ids differ between databases (local vs Supabase), so they are resolved by name from GET /api/themes. */
export const THEMES = { neon: 'NEON CORE', slate: 'SLATE LIGHT' };
let themeIds = null;
export async function themeId(name) {
  if (!themeIds) {
    const res = await fetch(`${API}/api/themes`);
    if (!res.ok) throw new Error(`GET /themes → ${res.status}`);
    themeIds = Object.fromEntries((await res.json()).map((t) => [t.name, t.id]));
  }
  if (!(name in themeIds)) throw new Error(`theme ${name} not found`);
  return themeIds[name];
}

export async function api(method, path, body, clientId = CLIENT_ID) {
  const res = await fetch(`${API}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Client-Id': clientId },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

/** Fresh demo state for the media visitor: clear, then seed 60 days of demo data. */
export async function resetDemo() {
  await api('DELETE', '/my-data').catch(() => undefined);
  return api('POST', '/demo-data', {});
}

/** localStorage for every page load in the context (theme, locale, tour, ai chats). */
export function storageInit({ theme, onboarded = true, tourStep = null, extra = {} } = {}) {
  const entries = {
    'costforge-client-id': CLIENT_ID,
    'costforge-locale': 'ru',
    ...(theme !== undefined ? { 'costforge-theme-id': String(theme) } : {}),
    ...(onboarded ? { 'costforge-onboarded': '1' } : {}),
    ...(tourStep !== null ? { 'costforge-briefing-step': String(tourStep) } : {}),
    ...extra,
  };
  return { entries, reset: tourStep === null };
}

export async function launch({ width = 1440, height = 900, dsf = 2, storage = storageInit() } = {}) {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dsf,
    locale: 'ru-RU',
    colorScheme: 'dark',
    reducedMotion: 'no-preference',
  });
  await context.addInitScript(({ entries, reset }) => {
    if (sessionStorage.getItem('__media_init')) return; // only on the first load of a tab
    sessionStorage.setItem('__media_init', '1');
    for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
    if (reset) localStorage.removeItem('costforge-briefing-step');
  }, storage);
  const page = await context.newPage();
  return { browser, context, page };
}

/** Wait until fonts and network settle, then a short idle so entrance animations finish. */
export async function settle(page, ms = 900) {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(ms);
}

/** PNG screenshot → WebP at 2400×1500 (16:10, matches existing case assets). */
export async function shot(page, name, { width = 2400, height = 1500, quality = 82 } = {}) {
  mkdirSync(IMG_DIR, { recursive: true });
  const png = await page.screenshot({ type: 'png' });
  const out = join(IMG_DIR, `${name}.webp`);
  const buf = await sharp(png).resize(width, height, { fit: 'cover', position: 'top' }).webp({ quality, effort: 6 }).toBuffer();
  writeFileSync(out, buf);
  console.log(`  ${name}.webp  ${(buf.length / 1024).toFixed(0)} KB`);
  return out;
}

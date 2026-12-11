// GRA-16 · Step 6 — cover, OG image, video poster and architecture diagram, rendered from HTML (site style) via Playwright.
// Usage: node graphics.mjs   (run after shots.mjs — composes the real screenshots)
import { chromium } from 'playwright';
import sharp from 'sharp';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { IMG_DIR } from './lib.mjs';

const img = (name) => `data:image/webp;base64,${readFileSync(join(IMG_DIR, `${name}.webp`)).toString('base64')}`;

const BASE_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=IBM+Plex+Mono:wght@400;500&display=swap');
:root{--canvas:#F7F9FC;--surface:#FFFFFF;--muted:#EEF2F8;--ink:#131B2E;--ink2:#59657A;--ink3:#8B96A8;--primary:#315EFB;--violet:#8067F7;--mint:#7CE8BF;--lime:#D5F36A;--border:#E1E7F0}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:100%;height:100%}
body{font-family:Manrope,system-ui,sans-serif;color:var(--ink);background:var(--canvas);overflow:hidden;position:relative;-webkit-font-smoothing:antialiased}
.grid{position:absolute;inset:0;background-image:linear-gradient(var(--border) 1px,transparent 1px),linear-gradient(90deg,var(--border) 1px,transparent 1px);background-size:44px 44px;opacity:.55;mask-image:radial-gradient(ellipse at 30% 40%,#000 0%,transparent 75%)}
.glow{position:absolute;width:900px;height:900px;border-radius:50%;filter:blur(120px);opacity:.18}
.eyebrow{font-family:'IBM Plex Mono',monospace;font-size:13px;letter-spacing:.16em;text-transform:uppercase;color:var(--ink2)}
.title{font-weight:800;letter-spacing:-.045em;line-height:.95}
.title .accent{color:var(--primary)}
.shot{position:absolute;border-radius:14px;overflow:hidden;border:1px solid rgba(19,27,46,.12);box-shadow:0 50px 100px -30px rgba(19,27,46,.45),0 18px 40px -20px rgba(49,94,251,.35)}
.shot img{display:block;width:100%;height:auto}
.pill{display:inline-flex;align-items:center;gap:10px;font-family:'IBM Plex Mono',monospace;font-size:14px;letter-spacing:.06em;color:var(--primary);border:1px solid rgba(49,94,251,.35);background:rgba(49,94,251,.06);border-radius:999px;padding:10px 18px}
.pill i{width:8px;height:8px;border-radius:50%;background:var(--mint);box-shadow:0 0 0 4px rgba(124,232,191,.25)}
`;

const page = (body, extraCss = '') => `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}${extraCss}</style></head><body><div class="grid"></div>${body}</body></html>`;

// ---------- cover: 1200×750 @2 → 2400×1500 ----------
const cover = page(`
<div class="glow" style="background:var(--primary);left:520px;top:-240px"></div>
<div class="glow" style="background:var(--violet);left:-300px;top:420px;opacity:.1"></div>
<div style="position:absolute;left:72px;top:64px;width:480px">
  <p class="eyebrow">[ Graftsoft · Concept case ]</p>
  <h1 class="title" style="font-size:76px;margin-top:22px">COST<span class="accent">//</span>FORGE</h1>
  <p style="margin-top:22px;font-size:21px;line-height:1.45;color:var(--ink2);max-width:420px">Expense tracker with an AI assistant that parses receipt photos and logs spending from plain-language commands.</p>
  <div style="margin-top:30px" class="pill"><i></i>cost-forge.graftsoft.com</div>
</div>
<div class="shot" style="width:760px;left:585px;top:120px;transform:perspective(2200px) rotateY(-9deg) rotateX(3deg);transform-origin:left center"><img src="${img('dashboard')}"></div>
<div class="shot" style="width:440px;left:72px;top:440px;transform:perspective(2200px) rotateY(-7deg) rotateX(3deg);transform-origin:left center"><img src="${img('dashboard-slate')}"></div>
<div class="shot" style="width:380px;left:760px;top:455px;border-radius:12px;box-shadow:0 40px 80px -25px rgba(19,27,46,.55)"><div style="width:380px;height:240px;overflow:hidden;position:relative;background:#0b0e17"><img src="${img('assistant-receipt')}" style="position:absolute;width:1230px;max-width:none;left:-496px;top:-292px"></div></div>
`);

// ---------- OG: 1200×630 @1 → og.png ----------
const og = page(`
<div class="glow" style="background:var(--primary);left:560px;top:-300px"></div>
<div style="position:absolute;left:64px;top:96px;width:520px">
  <p class="eyebrow">[ Graftsoft · Concept case ]</p>
  <h1 class="title" style="font-size:72px;margin-top:22px">COST<span class="accent">//</span>FORGE</h1>
  <p style="margin-top:24px;font-size:23px;line-height:1.4;color:var(--ink2)">Receipt photos and plain-language commands become structured expenses — the model proposes, the backend validates.</p>
  <div style="margin-top:34px" class="pill"><i></i>LIVE DEMO · cost-forge.graftsoft.com</div>
</div>
<div class="shot" style="width:700px;left:640px;top:90px;transform:perspective(2000px) rotateY(-10deg) rotateX(2deg);transform-origin:left center"><img src="${img('assistant-receipt')}"></div>
`);

// ---------- poster: 960×600 @2 → 1920×1200 ----------
const poster = page(`
<div class="glow" style="background:var(--primary);left:420px;top:-260px"></div>
<div style="position:absolute;left:62px;top:150px;width:380px">
  <p class="eyebrow" style="font-size:12px">[ Graftsoft · Concept demo ]</p>
  <h1 class="title" style="font-size:54px;margin-top:20px">COST<span class="accent">//</span>FORGE</h1>
  <p style="margin-top:22px;font-size:18px;line-height:1.45;color:var(--ink2)">Demo data in one click, expenses and expiries, FORGE//AI parsing a receipt, two themes — in 80 seconds.</p>
</div>
<div class="shot" style="width:600px;left:480px;top:120px;transform:perspective(2000px) rotateY(-10deg) rotateX(2deg);transform-origin:left center"><img src="${img('dashboard')}"></div>
<div style="position:absolute;left:62px;top:470px;width:64px;height:64px;border-radius:50%;background:var(--primary);display:flex;align-items:center;justify-content:center;box-shadow:0 20px 40px -12px rgba(49,94,251,.6)"><div style="width:0;height:0;border-left:20px solid #fff;border-top:12px solid transparent;border-bottom:12px solid transparent;margin-left:5px"></div></div>
`);

// ---------- architecture: 1200×660 @2 → 2400×1320 ----------
const ARCH_CSS = `
.wrap{position:absolute;inset:30px 40px}
.head{display:flex;justify-content:space-between;align-items:flex-end}
.legend{display:flex;gap:18px;font-size:12px;color:var(--ink2)}
.legend span{display:inline-flex;align-items:center;gap:7px}.legend b{width:9px;height:9px;border-radius:50%;display:inline-block}
.lane{margin-top:12px;border:1px solid var(--border);background:rgba(255,255,255,.75);border-radius:16px;padding:14px 16px 16px}
.tag{display:inline-block;font-family:'IBM Plex Mono',monospace;font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:#fff;background:var(--ink);border-radius:5px;padding:4px 8px}
.row{display:flex;gap:10px;margin-top:10px;align-items:stretch}
.box{flex:1;background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:11px 12px;box-shadow:0 6px 18px -12px rgba(19,27,46,.25);position:relative}
.box h4{font-size:14px;font-weight:700;letter-spacing:-.01em}
.box p{margin-top:4px;font-size:11.5px;line-height:1.4;color:var(--ink2)}
.box code{display:inline-block;margin-top:6px;font-family:'IBM Plex Mono',monospace;font-size:10px;color:var(--primary);background:rgba(49,94,251,.07);border-radius:4px;padding:2px 6px}
.box.llm{border-color:rgba(128,103,247,.45);background:linear-gradient(180deg,rgba(128,103,247,.07),#fff)}
.box.llm code{color:var(--violet);background:rgba(128,103,247,.08)}
.box.data{border-color:rgba(124,232,191,.7);background:linear-gradient(180deg,rgba(124,232,191,.12),#fff)}
.box.data code{color:#13805A;background:rgba(124,232,191,.18)}
.arrow{flex:0 0 18px;display:flex;align-items:center;justify-content:center;color:var(--ink3);font-size:15px}
.note{margin-top:8px;font-size:11px;color:var(--ink3)}
`;
const arch = page(`
<div class="wrap">
  <div class="head">
    <div>
      <p class="eyebrow" style="font-size:11.5px">[ COST//FORGE · Architecture ]</p>
      <h2 style="margin-top:8px;font-size:27px;font-weight:700;letter-spacing:-.03em">The model proposes a plan — the backend validates and writes</h2>
    </div>
    <div class="legend"><span><b style="background:var(--primary)"></b>App code</span><span><b style="background:var(--violet)"></b>LLM (Adaption Labs)</span><span><b style="background:var(--mint)"></b>Data</span></div>
  </div>

  <div class="lane">
    <span class="tag">Web · Next.js 14 · Vercel</span>
    <div class="row">
      <div class="box"><h4>Dashboard · Expenses · Expiries</h4><p>KPIs, charts, month forecast; expense journal with filters; best-before, subscriptions, warranties</p><code>App Router · Tailwind</code></div>
      <div class="box"><h4>FORGE//AI chat</h4><p>Multi-session chats in localStorage; receipt photo resized to 1600 px JPEG; voice input</p><code>Web Speech API</code></div>
      <div class="box"><h4>Themes &amp; i18n</h4><p>5 built-in themes + custom, colors are CSS variables; RU / EN dictionaries, 462 keys each</p><code>NEON CORE · SLATE LIGHT</code></div>
      <div class="box"><h4>Visitor identity</h4><p>No sign-up: anonymous clientId sent with every request</p><code>X-Client-Id</code></div>
    </div>
  </div>

  <div class="lane">
    <span class="tag">API · NestJS + Prisma · Render</span>
    <div class="row">
      <div class="box"><h4>Build prompt</h4><p>Visitor's 40 recent expenses, categories, display currency, today's date</p><code>POST /api/ai/chat</code></div>
      <div class="arrow">→</div>
      <div class="box llm"><h4>LLM returns a JSON plan</h4><p>Text and receipt images, strict output, no tool-calling required</p><code>gemma-4-31b-it</code> <code>{reply, add, delete}</code></div>
      <div class="arrow">→</div>
      <div class="box"><h4>Validate &amp; normalize</h4><p>Currency, date, weighed goods, discounts; delete only the visitor's own ids</p><code>ownership check</code></div>
      <div class="arrow">→</div>
      <div class="box"><h4>Write or confirm</h4><p>One match is deleted at once; several need explicit confirmation</p><code>pending_delete → confirm</code></div>
    </div>
    <p class="note">API key lives only on the server · 20 requests/min per visitor · 90 s upstream timeout · 15 MB body limit · CORS allow-list · GET /health</p>
  </div>

  <div class="lane">
    <span class="tag">Data · PostgreSQL · Supabase</span>
    <div class="row">
      <div class="box data"><h4>Money in one base currency</h4><p>Decimal(12,2) in ₽; BYN / USD / EUR converted for display</p><code>NBRB rates · 6 h cache</code></div>
      <div class="box data"><h4>Per-visitor data</h4><p>User · Expense · Product (expiries) · Category · Snapshot · Theme · ErrorLog</p><code>scoped by userId</code></div>
      <div class="box data"><h4>Migrations</h4><p>Additive Prisma migrations, applied on deploy</p><code>DATABASE_URL pooler · DIRECT_URL</code></div>
    </div>
  </div>
</div>
`, ARCH_CSS);

const browser = await chromium.launch();
async function render(html, { width, height, dsf, out, format = 'webp', quality = 88 }) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dsf });
  const p = await ctx.newPage();
  await p.setContent(html, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(300);
  const png = await p.screenshot({ type: 'png' });
  await ctx.close();
  const pipeline = sharp(png);
  const buf = format === 'png' ? await pipeline.png({ compressionLevel: 9, palette: false }).toBuffer() : await pipeline.webp({ quality, effort: 6 }).toBuffer();
  writeFileSync(join(IMG_DIR, out), buf);
  const m = await sharp(buf).metadata();
  console.log(`  ${out.padEnd(20)} ${m.width}x${m.height}  ${(buf.length / 1024).toFixed(0)} KB`);
}
await render(cover, { width: 1200, height: 750, dsf: 2, out: 'cover.webp' });
await render(og, { width: 1200, height: 630, dsf: 1, out: 'og.png', format: 'png' });
await render(poster, { width: 960, height: 600, dsf: 2, out: 'video-poster.webp' });
await render(arch, { width: 1280, height: 704, dsf: 1.875, out: 'architecture.webp', quality: 90 });
await browser.close();

// GRA-16 · Step 7 — edit the screencast into demo.mp4: CFR 30 fps H.264, LLM waits ×2.2, chapter plates, crossfades, outro.
// Usage: node edit.mjs   (after record.mjs). Output: <site>/public/videos/cases/cost-forge/demo.mp4 (≤ 10 MB) + contact sheet.
import ffmpegPath from 'ffmpeg-static';
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { VID_DIR } from './lib.mjs';

const WORK = join(import.meta.dirname, '.work');
const EDIT = join(WORK, 'edit');
const REUSE = process.env.REUSE === '1'; // keep already encoded chapter clips
if (!REUSE) rmSync(EDIT, { recursive: true, force: true });
mkdirSync(EDIT, { recursive: true });
mkdirSync(VID_DIR, { recursive: true });

const SPEED = 2.2;
const FPS = 30;
const XF = 0.5; // crossfade seconds
const OUTRO_SEC = 7.5;
const MAX_BYTES = 10 * 1024 * 1024;
const TARGET_BYTES = 9.0 * 1024 * 1024; // headroom under the 10 MB cap

const { frames, marks, waits } = JSON.parse(readFileSync(join(WORK, 'timeline.json'), 'utf8'));
frames.sort((a, b) => a.t - b.t);
const t0 = marks[0].t;

/** recording time → edited time (waits compressed by SPEED) */
function mapT(t) {
  let out = t - t0;
  for (const w of waits) {
    if (t <= w.start) continue;
    const inside = Math.min(t, w.end) - w.start;
    out -= inside - inside / SPEED;
  }
  return out;
}

const ff = (args) => execFileSync(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });

// ---------- plates, badge and outro rendered from HTML ----------
const FONT = `@import url('https://fonts.googleapis.com/css2?family=Manrope:wght@500;700;800&family=IBM+Plex+Mono:wght@400;500&display=swap');`;
const CHAPTERS = [
  { key: 'intro', n: '01', ru: 'COST//FORGE — трекер затрат с AI-ассистентом', en: 'Concept / R&D · Graftsoft' },
  { key: 'demo', n: '02', ru: 'Демо-данные в один клик', en: 'Demo data in one click' },
  { key: 'expenses', n: '03', ru: '«Траты» и «Сроки»', en: 'Expenses & expiries' },
  { key: 'ai', n: '04', ru: 'FORGE//AI: фото чека и команды словами', en: 'Receipt photo & plain-language commands' },
  { key: 'themes', n: '05', ru: 'Темы: NEON CORE → SLATE LIGHT', en: 'Themes, switched instantly' },
];
const plateHtml = (c) => `<!doctype html><html><head><style>${FONT}
*{margin:0;box-sizing:border-box}html,body{width:960px;height:600px;background:transparent}
.p{position:absolute;left:50%;top:14px;transform:translateX(-50%);display:flex;align-items:center;gap:12px;padding:9px 18px 9px 10px;border-radius:999px;background:rgba(255,255,255,.96);box-shadow:0 10px 30px -8px rgba(10,14,30,.55),0 0 0 1px rgba(19,27,46,.08);font-family:Manrope,sans-serif;white-space:nowrap}
.n{font-family:'IBM Plex Mono',monospace;font-size:12px;color:#fff;background:#315EFB;border-radius:999px;padding:4px 9px;letter-spacing:.06em}
.t{font-size:15px;font-weight:700;color:#131B2E;letter-spacing:-.01em}.e{font-family:'IBM Plex Mono',monospace;font-size:11px;color:#59657A;letter-spacing:.04em}
</style></head><body><div class="p"><span class="n">${c.n}</span><span class="t">${c.ru}</span><span class="e">${c.en}</span></div></body></html>`;
const badgeHtml = `<!doctype html><html><head><style>${FONT}
*{margin:0}html,body{width:960px;height:600px;background:transparent}
.b{position:absolute;left:50%;top:62px;transform:translateX(-50%);font-family:'IBM Plex Mono',monospace;font-size:11.5px;letter-spacing:.08em;color:#131B2E;background:#7CE8BF;border-radius:999px;padding:5px 12px;box-shadow:0 8px 20px -8px rgba(0,0,0,.5)}
</style></head><body><div class="b">⏩ ×2.2 · ожидание LLM ускорено</div></body></html>`;
const outroHtml = `<!doctype html><html><head><style>${FONT}
*{margin:0;box-sizing:border-box}html,body{width:960px;height:600px;background:#F7F9FC;font-family:Manrope,sans-serif;color:#131B2E;overflow:hidden}
.g{position:absolute;inset:0;background-image:linear-gradient(#E1E7F0 1px,transparent 1px),linear-gradient(90deg,#E1E7F0 1px,transparent 1px);background-size:40px 40px;opacity:.6;mask-image:radial-gradient(ellipse at 50% 45%,#000,transparent 72%)}
.o{position:absolute;width:620px;height:620px;border-radius:50%;background:#315EFB;filter:blur(130px);opacity:.16;left:170px;top:-200px}
.c{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.ey{font-family:'IBM Plex Mono',monospace;font-size:12px;letter-spacing:.18em;color:#59657A;text-transform:uppercase}
h1{margin-top:18px;font-size:76px;font-weight:800;letter-spacing:-.045em;line-height:1}h1 span{color:#315EFB}
.u{margin-top:28px;display:inline-flex;align-items:center;gap:10px;font-family:'IBM Plex Mono',monospace;font-size:20px;color:#315EFB;border:1px solid rgba(49,94,251,.35);background:rgba(49,94,251,.06);border-radius:999px;padding:12px 24px}
.u i{width:9px;height:9px;border-radius:50%;background:#7CE8BF;box-shadow:0 0 0 4px rgba(124,232,191,.3)}
.m{margin-top:26px;font-size:15px;color:#59657A;line-height:1.6}.m b{color:#131B2E}
</style></head><body><div class="g"></div><div class="o"></div><div class="c">
<p class="ey">[ Graftsoft · Concept / R&amp;D ]</p><h1>COST<span>//</span>FORGE</h1>
<div class="u"><i></i>cost-forge.graftsoft.com</div>
<p class="m"><b>15 сценариев × 3 прогона: 100 %</b> на синтетическом наборе · vision p95 5,5 с<br>15 scenarios × 3 runs: 100 % on a synthetic set · vision p95 5.5 s</p>
</div></body></html>`;

const browser = await chromium.launch();
async function renderPng(html, file, transparent = true) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  await p.setContent(html, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: file, omitBackground: transparent });
  await ctx.close();
}
for (const c of CHAPTERS) await renderPng(plateHtml(c), join(EDIT, `plate-${c.key}.png`));
await renderPng(badgeHtml, join(EDIT, 'badge.png'));
await renderPng(outroHtml, join(EDIT, 'outro.png'), false);
await browser.close();

// ---------- per-chapter clips ----------
const clips = [];
for (let k = 0; k < CHAPTERS.length; k++) {
  const c = CHAPTERS[k];
  const a = marks.find((m) => m.name === c.key).t;
  const b = marks[marks.findIndex((m) => m.name === c.key) + 1].t;
  const A = mapT(a), B = mapT(b);
  const dur = B - A;
  // frames inside [a, b) plus the last frame before a (covers the chapter start)
  const before = frames.filter((f) => f.t < a).at(-1);
  const inside = frames.filter((f) => f.t >= a && f.t < b);
  const list = [...(before ? [{ ...before, t: a }] : []), ...inside];
  let txt = 'ffconcat version 1.0\n';
  list.forEach((f, i) => {
    const next = i + 1 < list.length ? list[i + 1].t : b;
    const d = Math.max(mapT(next) - mapT(f.t), 0.001);
    txt += `file '${join(WORK, 'frames', f.file).replace(/\\/g, '/')}'\nduration ${d.toFixed(4)}\n`;
  });
  txt += `file '${join(WORK, 'frames', list.at(-1).file).replace(/\\/g, '/')}'\n`;
  const listFile = join(EDIT, `list-${c.key}.txt`);
  writeFileSync(listFile, txt);

  // sped-up intervals in chapter-local edited time → badge enable expression
  const local = waits.filter((w) => w.start < b && w.end > a).map((w) => [mapT(Math.max(w.start, a)) - A, mapT(Math.min(w.end, b)) - A]);
  const badgeExpr = local.length ? local.map(([s, e]) => `between(t,${s.toFixed(3)},${e.toFixed(3)})`).join('+') : '0';
  const plateIn = 0.35, plateOut = Math.min(3.6, dur - 0.8);

  const out = join(EDIT, `clip-${k}.mp4`);
  if (!(REUSE && existsSync(out))) ff([
    '-f', 'concat', '-safe', '0', '-i', listFile,
    '-loop', '1', '-t', dur.toFixed(3), '-i', join(EDIT, `plate-${c.key}.png`),
    '-loop', '1', '-t', dur.toFixed(3), '-i', join(EDIT, 'badge.png'),
    '-filter_complex',
    `[0:v]scale=1920:1200:flags=lanczos,fps=${FPS},format=yuv420p,trim=duration=${dur.toFixed(3)},setpts=PTS-STARTPTS[v];` +
      `[1:v]scale=1920:1200,format=rgba,fade=t=in:st=${plateIn}:d=0.35:alpha=1,fade=t=out:st=${plateOut.toFixed(3)}:d=0.45:alpha=1[p];` +
      `[2:v]scale=1920:1200,format=rgba[bd];` +
      `[v][p]overlay=0:0:format=auto[vp];[vp][bd]overlay=0:0:format=auto:enable='${badgeExpr}',format=yuv420p[o]`,
    '-map', '[o]', '-r', String(FPS), '-c:v', 'libx264', '-preset', 'fast', '-crf', '12', '-an', out,
  ]);
  clips.push({ file: out, dur });
  console.log(`clip ${c.n} ${c.key.padEnd(9)} ${dur.toFixed(2)} s  (frames ${list.length}, sped ${local.length})`);
}

// outro clip: still card with a gentle zoom
const outro = join(EDIT, 'clip-outro.mp4');
ff([
  '-i', join(EDIT, 'outro.png'),
  '-filter_complex', `[0:v]scale=3840:2400,zoompan=z='min(1+0.00035*on,1.03)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${Math.round(OUTRO_SEC * FPS)}:s=1920x1200:fps=${FPS},format=yuv420p[o]`,
  '-map', '[o]', '-frames:v', String(Math.round(OUTRO_SEC * FPS)), '-c:v', 'libx264', '-preset', 'fast', '-crf', '12', '-an', outro,
]);
clips.push({ file: outro, dur: OUTRO_SEC });

// ---------- crossfade chain ----------
const inputs = clips.flatMap((c) => ['-i', c.file]);
let filter = '';
let prev = '[0:v]';
let offset = 0;
for (let i = 1; i < clips.length; i++) {
  offset += clips[i - 1].dur - XF;
  const outLabel = i === clips.length - 1 ? '[x]' : `[x${i}]`;
  filter += `${prev}[${i}:v]xfade=transition=fade:duration=${XF}:offset=${offset.toFixed(3)}${outLabel};`;
  prev = outLabel;
}
filter += `[x]fps=${FPS},format=yuv420p[out]`;
const total = clips.reduce((s, c) => s + c.dur, 0) - XF * (clips.length - 1);
const master = join(EDIT, 'master.mp4');
ff([...inputs, '-filter_complex', filter, '-map', '[out]', '-c:v', 'libx264', '-preset', 'fast', '-crf', '10', '-an', master]);
const probe = (f) => { try { execFileSync(ffmpegPath, ['-hide_banner', '-i', f], { stdio: 'pipe' }); } catch (e) { const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(String(e.stderr)); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : NaN; } return NaN; };
const masterDur = probe(master);
console.log(`master: expected ${total.toFixed(2)} s, actual ${masterDur.toFixed(2)} s`);
if (!(Math.abs(masterDur - total) < 1)) throw new Error('master duration mismatch');

// ---------- final 2-pass encode under the size cap ----------
const final = join(VID_DIR, 'demo.mp4');
let kbps = Math.floor((TARGET_BYTES * 8) / total / 1000);
for (let attempt = 0; attempt < 3; attempt++) {
  const common = ['-i', master, '-c:v', 'libx264', '-preset', 'slow', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-g', String(FPS * 2), '-b:v', `${kbps}k`, '-maxrate', `${Math.round(kbps * 1.8)}k`, '-bufsize', `${kbps * 3}k`, '-an'];
  ff([...common, '-pass', '1', '-passlogfile', join(EDIT, 'pass'), '-f', 'mp4', 'NUL']);
  ff([...common, '-pass', '2', '-passlogfile', join(EDIT, 'pass'), '-movflags', '+faststart', final]);
  const size = statSync(final).size;
  console.log(`final: ${kbps} kb/s → ${(size / 1048576).toFixed(2)} MB`);
  if (size <= MAX_BYTES) break;
  kbps = Math.floor(kbps * (TARGET_BYTES / size) * 0.95);
}

// ---------- contact sheet (one frame every 3.5 s) ----------
const sheet = join(WORK, 'contact-sheet.jpg');
ff(['-i', final, '-vf', 'fps=1/3.5,scale=480:-1,tile=6x4:padding=6:margin=6', '-frames:v', '1', '-q:v', '3', sheet]);
console.log(`contact sheet → ${sheet}`);

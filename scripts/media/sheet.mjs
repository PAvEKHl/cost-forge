// Contact sheet of WebP images (for visual review): node sheet.mjs out.png file1 file2 ...
import sharp from 'sharp';
import { basename } from 'node:path';
const [out, ...files] = process.argv.slice(2);
const W = 720, H = 450, LABEL = 28, COLS = 3;
const tiles = await Promise.all(files.map(async (f) => {
  const img = await sharp(f).resize(W, H, { fit: 'contain', background: '#111' }).png().toBuffer();
  const label = Buffer.from(`<svg width="${W}" height="${LABEL}"><rect width="100%" height="100%" fill="#222"/><text x="10" y="19" font-family="Consolas" font-size="15" fill="#fff">${basename(f)}</text></svg>`);
  return sharp({ create: { width: W, height: H + LABEL, channels: 3, background: '#111' } }).composite([{ input: label, top: 0, left: 0 }, { input: img, top: LABEL, left: 0 }]).png().toBuffer();
}));
const rows = Math.ceil(tiles.length / COLS);
await sharp({ create: { width: COLS * W + (COLS + 1) * 8, height: rows * (H + LABEL) + (rows + 1) * 8, channels: 3, background: '#000' } })
  .composite(tiles.map((t, i) => ({ input: t, left: 8 + (i % COLS) * (W + 8), top: 8 + Math.floor(i / COLS) * (H + LABEL + 8) })))
  .png().toFile(out);
console.log('sheet →', out);

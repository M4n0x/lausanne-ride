#!/usr/bin/env node
// Rasterise the logo vectors (pipeline/signs/logos/*.svg) to trimmed RGBA masters for build.py.
//   node pipeline/signs/logos.mjs   -> data-raw/signs/logos/<id>.png + index.json { id: { w, h, colours } }
// `colours`: 1 when the artwork is one flat colour (it can then also be drawn as a signed-distance glyph).
// Masters are cached by the mtime of the SVG. Sources and licences: pipeline/signs/logos/sources.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = path.join(ROOT, 'pipeline/signs/logos');
const OUT = path.join(ROOT, 'data-raw/signs/logos');
const HMAX = 512, WMAX = 2048;
fs.mkdirSync(OUT, { recursive: true });
const INDEX = path.join(OUT, 'index.json');
const old = fs.existsSync(INDEX) ? JSON.parse(fs.readFileSync(INDEX, 'utf8')) : {};
const files = fs.readdirSync(SRC).filter((f) => f.endsWith('.svg')).sort();
const index = {};

async function one(f) {
  const id = f.slice(0, -4), file = path.join(SRC, f), png = path.join(OUT, `${id}.png`);
  const mt = Math.round(fs.statSync(file).mtimeMs);
  if (old[id]?.mt === mt && fs.existsSync(png)) { index[id] = old[id]; return; }
  // the root size replaced by pixels (files come in mm, pt, 100 % or none), then the transparent margin trimmed
  const svg = fs.readFileSync(file, 'utf8');
  const tag = svg.match(/<svg[^>]*>/s)[0];
  const attr = (n) => tag.match(new RegExp(`\\s${n}\\s*=\\s*["']([^"']*)["']`))?.[1];
  const vb = (attr('viewBox')?.trim().split(/[\s,]+/) ?? ['0', '0', attr('width'), attr('height')]).map(parseFloat);
  const k = Math.min(2 * WMAX / vb[2], 2 * HMAX / vb[3]);
  const root = tag.replace(/\s(width|height|viewBox|preserveAspectRatio)\s*=\s*("[^"]*"|'[^']*')/g, '')
    .replace(/^<svg/, `<svg width="${Math.round(vb[2] * k)}" height="${Math.round(vb[3] * k)}" viewBox="${vb.join(' ')}"`);
  const big = await sharp(Buffer.from(svg.replace(tag, () => root)), { density: 72, limitInputPixels: 1e9, unlimited: true })
    .ensureAlpha().png().toBuffer();
  const trimmed = await sharp(big).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 8 }).png().toBuffer();
  const { data, info } = await sharp(trimmed).resize({ width: WMAX, height: HMAX, fit: 'inside' }).raw().toBuffer({ resolveWithObject: true });
  await sharp(data, { raw: info }).png().toFile(png);
  const seen = new Map();
  let n = 0;
  for (let i = 0; i < data.length; i += 4 * 7) {
    if (data[i + 3] < 250) continue;
    n++;
    const c = (data[i] >> 4) << 8 | (data[i + 1] >> 4) << 4 | data[i + 2] >> 4;
    seen.set(c, (seen.get(c) || 0) + 1);
  }
  index[id] = { w: info.width, h: info.height, colours: [...seen.values()].filter((v) => v > n * 0.01).length, mt };
}
const queue = [...files];
await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) { const f = queue.shift(); try { await one(f); } catch (e) { console.error('logo', f, e.message); process.exitCode = 1; } } }));
fs.writeFileSync(INDEX, JSON.stringify(Object.fromEntries(Object.entries(index).sort())));
console.log('logos', Object.keys(index).length, 'of', files.length);

#!/usr/bin/env node
// The measured ground cover (cover.bin.gz, trace.py) into the game, and what other steps need of it:
//   node pipeline/cover/install.mjs
//     public/data/terrain/cover.bin.gz     the outlines, with those drawn by hand on top (theatre.json, quai.json, drives.json, painted.json, riponne.json, simplon.json, rhodanie.json, drawn.mjs) and those of the gardens on garages (tops.json)
//     data-raw/grass/cover.bin             the class of every half metre (5000 x 6000 bytes, row 0 = north), for pipeline/grass/build_mask.py
import fs from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { parseCover } from '../../src/world/terrain/cover.js';
import { drawOver } from './drawn.mjs';

const root = new URL('../../', import.meta.url), W = 5000, H = 6000;
const read = (name) => fs.readFileSync(new URL(name, import.meta.url));
const flat = drawOver(gunzipSync(read('cover.bin.gz')), [...tramBed(), ...tracks(), ...['tops.json', 'theatre.json', 'cite.json', 'quai.json', 'drives.json', 'painted.json', 'riponne.json', 'simplon.json', 'rhodanie.json'].flatMap((f) => JSON.parse(read(f)).pieces)]);
/** Straight running tracks (terrain/pitches.json, narrower than a ring: ground-shader.js RING_HALF): no lawn on them. */
function tracks() {
  return JSON.parse(fs.readFileSync(new URL('public/data/terrain/pitches.json', root))).pitches.filter((p) => p.m === 4 && p.w < 12).map(({ c, a, l, w }) => {
    const u = [Math.cos(a), Math.sin(a)];
    return { k: 'paving', rgb: [150, 80, 64], p: [[-l, -w], [l, -w], [l, w], [-l, w]].map(([q, r]) => [c[0] + u[0] * q - u[1] * r, c[1] + u[1] * q + u[0] * r]) };
  });
}
/** The tram's track in the open: paving 1.75 m to both sides, or the lawns of 2023 grow through its rails. */
function tramBed() {
  const out = [], line = JSON.parse(fs.readFileSync(new URL('public/data/metro/metro.json', root))).lines.find((l) => l.kind === 'tram');
  for (const { pts, flags } of line.tracks) for (let i = 0; i + 1 < flags.length; i += 8) {
    const P = [];
    for (let k = i; k <= Math.min(i + 8, flags.length - 1); k++) if ((flags[k] & 9) === 9) P.push([pts[3 * k], pts[3 * k + 1]]);
    if (P.length < 2) continue;
    const side = (s) => P.map(([x, z], k) => { const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [x - (b[1] - a[1]) / l * s, z + (b[0] - a[0]) / l * s]; });
    out.push({ k: 'paving', rgb: [150, 147, 140], p: [...side(1.75), ...side(-1.75).reverse()] });
  }
  return out;
}
const packed = gzipSync(flat, { level: 9 });
const cover = parseCover(flat);

/** Even-odd rows: calls put(cell, x cells from..to) for the half metre cells whose middle lies inside the piece. */
export function rows(rings, put) {
  let z0 = Infinity, z1 = -Infinity;
  for (let i = 1; i < rings[0].length; i += 2) { z0 = Math.min(z0, rings[0][i]); z1 = Math.max(z1, rings[0][i]); }
  for (let j = Math.max(0, Math.ceil((z0 + 1500) * 2 - 0.5)); j <= Math.min(H - 1, (z1 + 1500) * 2 - 0.5); j++) {
    const z = (j + 0.5) / 2 - 1500, xs = [];
    for (const r of rings) for (let i = 0, k = r.length - 2; i < r.length; k = i, i += 2) {
      if ((r[i + 1] > z) !== (r[k + 1] > z)) xs.push(r[i] + ((z - r[i + 1]) * (r[k] - r[i])) / (r[k + 1] - r[i + 1]));
    }
    xs.sort((a, b) => a - b);
    for (let q = 0; q + 1 < xs.length; q += 2) put(j, Math.max(0, Math.ceil((xs[q] + 1250) * 2 - 0.5)), Math.min(W - 1, Math.floor((xs[q + 1] + 1250) * 2 - 0.5)));
  }
}

const cells = new Uint8Array(W * H);
for (const pieces of cover.tiles.values()) for (const p of pieces) rows(p.rings, (j, a, b) => { if (b >= a) cells.fill(p.kind, j * W + a, j * W + b + 1); });
fs.mkdirSync(new URL('data-raw/grass/', root), { recursive: true });
fs.writeFileSync(new URL('data-raw/grass/cover.bin', root), cells);
fs.writeFileSync(new URL('public/data/terrain/cover.bin.gz', root), packed);
const ha = new Float64Array(7);
for (const c of cells) ha[c] += 0.25 / 1e4;
console.log(`cover: ${cover.pieces} pieces, ${packed.length} bytes; ha: ${['none', 'grass', 'bed', 'loose', 'soil', 'asphalt', 'paving'].map((n, i) => `${n} ${ha[i].toFixed(1)}`).join(', ')}`);

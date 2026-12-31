#!/usr/bin/env node
// The measured ground cover (cover.bin.gz, trace.py) into the game, and what other steps need of it:
//   node pipeline/cover/install.mjs
//     public/data/terrain/cover.bin.gz     the outlines, with those drawn by hand on top (the list in `flat` below; drawn.mjs) and those of the gardens on garages (tops.json)
//     data-raw/grass/cover.bin             the class of every half metre (5000 x 6000 bytes, row 0 = north), for pipeline/grass/build_mask.py
import fs from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { parseCover, classAt, inRing, KIND } from '../../src/world/terrain/cover.js';
import { Heightfield } from '../../src/core/heightfield.js';
import { parseDetails } from '../../src/world/buildings/details.js';
import { parseHedges } from '../../src/world/grass/format.js';
import { parseTrees } from '../../src/world/trees/format.js';
import { decodeRail } from '../../src/world/rail/format.js';
import { densify } from '../../src/world/rail/track.js';
import { drawOver } from './drawn.mjs';
import { doorPaths, pathPieces } from './paths.mjs';

const root = new URL('../../', import.meta.url), W = 5000, H = 6000;
const read = (name) => fs.readFileSync(new URL(name, import.meta.url));
let flat = drawOver(floors(gunzipSync(read('cover.bin.gz'))), [...growth(), ...(await railBeds()), ...tramBed(), ...tracks(), ...['tops.json', 'theatre.json', 'cite.json', 'quai.json', 'lakefront.json', 'drives.json', 'painted.json', 'riponne.json', 'simplon.json', 'rhodanie.json', 'savoy.json', 'olympic.json', 'jordils.json', 'basins.json', 'roundabouts.json', 'madeleine.json', 'chateau.json', 'viret.json', 'tunnel.json', 'tribunal.json', 'navigation.json', 'saugettes.json', 'vallon.json', 'bergier.json', 'greens.json', 'palmiers.json', 'montbenon.json', 'roches.json', 'museum-square.json', 'ruchonnet.json', 'gare.json'].flatMap((f) => JSON.parse(read(f)).pieces)]);
/** The blue in the photo is never the ground's (w20): it is the sky's light in the shade, a roof, a parked car (one of them lay as a blue patch before the Hôtel Alpha-Palmiers). 418 measured pieces
 *  keep their brightness and lose the blue. Floors that are blue (pools, courts) are drawn by hand and come on top. So do three red ones: a crane, a container, a car. */
function floors(buf) {
  const RED = [[1145.5, 824], [618, -1279], [1134, 100]], P = buf.readUInt32LE(4), at = (c, k) => 24 + (3 + c) * P + k, nth = new Map(), seen = parseCover(buf).tiles;
  for (let k = 0; k < P; k++) {
    const t = buf[24 + k] | (buf[24 + P + k] << 8), i = nth.get(t) ?? 0; nth.set(t, i + 1);
    const c = [0, 1, 2].map((j) => buf[at(j, k)]), M = Math.max(...c), d = M - Math.min(...c), s = M ? d / M : 0, h = d ? ((M === c[0] ? (c[1] - c[2]) / d : M === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4) * 60 + 360) % 360 : 0;
    if (s <= 0.06 || !((h > 170 && h < 345) || (h < 20 || h >= 345) && RED.some(([x, z]) => seen.get(t)[i].rings.reduce((n, r) => n + inRing(r, x, z), 0) % 2))) continue;
    const l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]; for (let j = 0; j < 3; j++) buf[at(j, k)] = Math.round(l + ((c[j] - l) * 0.055) / s);
  }
  return buf;
}
/** Soil under the hedges and shrubs that stand on asphalt or paving by the photo (w20). It took dark ones, in the shade of a house, for a yard: 1,185 of them were left out for that (nine of ten
 *  stand there, by the aerial photo). What the laser saw grow with nothing over it (pipeline/trees/measure_bushes.py) has a bed under it, a hand wider than itself. */
function growth() {
  const out = [], seen = parseCover(gunzipSync(read('cover.bin.gz'))), hard = (x, z) => [KIND.asphalt, KIND.paving].includes(classAt(seen, x, z)), AIR = 0.12;
  for (const [x, z, a, l, w, h, , open] of JSON.parse(gunzipSync(read('../trees/bushes.json.gz')))) {
    if (!open || h < 0.6 || !hard(x, z)) continue;
    const u = [Math.cos(a), Math.sin(a)], q = l / 2 + 0.35 * w + AIR, r = w / 2 + AIR, c = Math.min(q, r) * 0.45;       // (a box with its corners cut)
    out.push({ k: 'bed', rgb: [70, 74, 52], p: [[q - c, -r], [q, c - r], [q, r - c], [q - c, r], [c - q, r], [-q, r - c], [-q, c - r], [c - q, -r]].map(([s, t]) => [x + u[0] * s - u[1] * t, z + u[1] * s + u[0] * t]) });
  }
  return out;
}
/** Straight running tracks (terrain/pitches.json, narrower than a ring: ground-shader.js RING_HALF): no lawn on them. */
function tracks() {
  return JSON.parse(fs.readFileSync(new URL('public/data/terrain/pitches.json', root))).pitches.filter((p) => p.m === 4 && p.w < 12).map(({ c, a, l, w }) => {
    const u = [Math.cos(a), Math.sin(a)];
    return { k: 'paving', rgb: [150, 80, 64], p: [[-l, -w], [l, -w], [l, w], [-l, w]].map(([q, r]) => [c[0] + u[0] * q - u[1] * r, c[1] + u[1] * q + u[0] * r]) };
  });
}
/** The beds of the railway: gravel in the tone of the ballast (src/world/rail) as far as the sleepers and a little on. The photo shows asphalt or nothing at all there,
 *  and where the ground comes up through the stones (6 of 26 km, by 0.3 m beside the platforms) it lay on the sleepers as cracked asphalt (w20). */
async function railBeds() {
  const HALF = 2.7, RUN = 24, out = [], hf = await Heightfield.load();
  const { tracks: all } = decodeRail(JSON.parse(gunzipSync(fs.readFileSync(new URL('public/data/rail/rail.json.gz', root)))));
  for (const t of all) {
    if (t.bridge) continue;
    const P = densify(t.P, 5), n = P.length / 3, side = (i, s) => { const a = 3 * Math.max(0, i - 1), b = 3 * Math.min(n - 1, i + 1), dx = P[b] - P[a], dz = P[b + 1] - P[a + 1], l = Math.hypot(dx, dz) || 1; return [P[3 * i] - (dz / l) * s, P[3 * i + 1] + (dx / l) * s]; };
    // not on the edge of a terrace over the track, nor in a street below it
    const open = (i) => [0, -1.7, 1.7].every((s) => Math.abs(hf.getHeight(...side(i, s)) - P[3 * i + 2]) < 1);
    for (let i = 0; i < n - 1;) {
      let k = i;
      while (k < n && k - i <= RUN && open(k)) k++;
      if (k - i > 1) { const at = Array.from({ length: k - i }, (_, q) => i + q); out.push({ k: 'loose', rgb: [98, 94, 87], p: [...at.map((q) => side(q, HALF)), ...at.reverse().map((q) => side(q, -HALF))] }); }
      i = Math.max(i + 1, k - 1);
    }
  }
  return out;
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
let cover = parseCover(flat);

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

async function surroundings() {
  const file = (n) => { const b = gunzipSync(fs.readFileSync(new URL(`public/data/${n}`, root))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  const D = parseDetails(file('buildings/details.bin.gz')), doors = [], houses = new Uint8Array(W * H), blocks = [];
  for (let i = 0; i < D.n; i++) if (D.kind[i] === 3) doors.push({ x: D.x[i], z: D.z[i], h: D.h[i], b: D.building[i] });
  const f = new DataView(file('buildings/footprints.bin.gz'));
  for (let k = f.getUint32(4, true), o = 8; k > 0; k--) {
    const n = f.getUint32(o + 12, true), ring = new Float32Array(f.buffer, o + 16, 2 * n);
    rows([ring], (j, a, b) => { if (b >= a) houses.fill(1, j * W + a, j * W + b + 1); });
    o += 16 + 8 * n;
  }
  for (const { k, p } of JSON.parse(new TextDecoder().decode(file('walls/walls.json.gz'))).walls) if (k !== 'barrel') for (let i = 0; i + 7 < p.length; i += 4) blocks.push([p[i], p[i + 1], p[i + 4], p[i + 5], 0.2]);
  for (const t of parseTrees(file('trees/trees.bin.gz'))) blocks.push([t.x, t.z, t.x, t.z, 0.3]);
  for (const h of parseHedges(file('grass/hedges.bin.gz'))) blocks.push([h.x0, h.z0, h.x1, h.z1, h.width / 2]);
  const ways = JSON.parse(fs.readFileSync(new URL('public/data/roads/roads.json', root))).ways.filter((w) => !w.tunnel && !w.bridge && !w.indoor)
    .flatMap(({ pts }) => { const out = []; for (let i = 0; i + 3 < pts.length; i += 2) { const n = Math.ceil(Math.hypot(pts[i + 2] - pts[i], pts[i + 3] - pts[i + 1]) / 2) || 1; for (let q = 0; q < n; q++) out.push([pts[i] + (pts[i + 2] - pts[i]) * q / n, pts[i + 1] + (pts[i + 3] - pts[i + 1]) * q / n]); } return out; });
  const hf = await Heightfield.load();
  return { doors, houses, blocks, ways, height: (x, z) => hf.getHeight(x, z) };
}

const cells = new Uint8Array(W * H);
const raster = () => { cells.fill(0); for (const pieces of cover.tiles.values()) for (const p of pieces) rows(p.rings, (j, a, b) => { if (b >= a) cells.fill(p.kind, j * W + a, j * W + b + 1); }); };
raster();
fs.mkdirSync(new URL('data-raw/grass/', root), { recursive: true });
fs.writeFileSync(new URL('data-raw/grass/cover_base.bin', root), cells);
if (process.argv.includes('--base')) process.exit(0);
{ // ways to the house doors (paths.mjs), on the houses, walls, trees and hedges as they are now
  const { doors, ...around } = await surroundings(), { paths, none, why, soft } = doorPaths({ doors, cells, ...around });
  flat = drawOver(flat, pathPieces(paths, doors)); cover = parseCover(flat); raster();
  fs.writeFileSync(new URL('public/data/terrain/doorpaths.json.gz', root), gzipSync(JSON.stringify({ version: 1, paths: paths.map(({ p, half }) => [half, ...p.flat()]) }), { level: 9 }));      // [half width, x, z, x, z …], for the tests
  console.log(`house doors on soft ground: ${soft}; paths ${paths.length} (${Math.round(paths.reduce((s, q) => s + q.length, 0))} m), without a way ${none.length} ${JSON.stringify(why)}`);
}
const packed = gzipSync(flat, { level: 9 });
fs.writeFileSync(new URL('data-raw/grass/cover.bin', root), cells);
fs.writeFileSync(new URL('public/data/terrain/cover.bin.gz', root), packed);
const ha = new Float64Array(7);
for (const c of cells) ha[c] += 0.25 / 1e4;
console.log(`cover: ${cover.pieces} pieces, ${packed.length} bytes; ha: ${['none', 'grass', 'bed', 'loose', 'soil', 'asphalt', 'paving'].map((n, i) => `${n} ${ha[i].toFixed(1)}`).join(', ')}`);

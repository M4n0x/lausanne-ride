#!/usr/bin/env node
// Scooters and motorbikes in their parking places → public/data/traffic/motos.json (format: src/world/traffic/motos.js).
//   node pipeline/traffic/motos.mjs   (after validate.mjs: they keep clear of the parked cars, and of all props and trees; before the people, who walk round them)
// The places are measured (data/moto_rows.json: painted boxes of the street survey, rows on the aerial photo, mapped parkings). Of five about four are
// taken; which kind, which paint, a small turn and shift: by chance, the same in every run. A place where one would stand on a driving lane, a zebra,
// a footway, before a door or steps, against a tree, post, wall or car, or on ground of more than 8 % across, stays empty.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { parseParked, dressParked, segRectDistance } from '../../src/world/traffic/format.js';
import { carBox, boxGap } from '../../src/world/traffic/placement.js';
import { MOTOS } from '../../src/world/traffic/moto-models.js';
import { MOTOS_FILE, MOTO_COLOURS, MOTO_WEIGHTS, motoBox, parseMotos } from '../../src/world/traffic/motos.js';
import { ROOT, readJSON, loadPlacementEnv } from './placement-env.mjs';

const D = Math.PI / 180;
/**
 * m a vehicle keeps from the lines of the placing rules (placement.js buildRules); `less`: that much less than a parked car, for these places are measured
 * and nobody opens a door: 0.1 m from the widest van or bus on its lane, 0.3 m from the middle of a footway, 0.6 m from the line a bicycle rides.
 * `paint`: pedestrian strips and zigzags; not the cycle lanes, which the rules take for 1.5 m wide: beside the painted places they are narrower.
 */
export const CLEAR = { lane: { less: 0.3 }, crossing: { is: 2.2 }, foot: { is: 0.3 }, 'robot on foot': { is: 0.4 }, robot: { is: 0.6 }, steps: { less: 0.3 }, paint: { less: 0, most: 0.3 }, prop: { less: 0 }, pole: { less: 0 }, hedge: { less: 0.15 } };
export const GAP_CAR = 0.3, GAP_DOOR = 1, MAX_ACROSS = 0.08, MAX_ALONG = 0.18;

/** Why one may not stand like this, or null. env: loadPlacementEnv(), cars: boxes of the parked cars, doors: [[x, z]] */
export function motoTrouble(m, env, cars, doors = []) {
  const b = motoBox(m), T = MOTOS[m.kind], h = (f, r) => env.heightfield.getHeight(m.x + b.dx * f - b.dz * r, m.z + b.dz * f + b.dx * r);
  let why = null;
  env.rules.segs.near(m.x, m.z, 6, (s) => {
    const c = CLEAR[s[5]];
    if (c && !(s[4] > c.most) && segRectDistance(s[0], s[1], s[2], s[3], b.x, b.z, b.h, b.hl, b.hw) < (c.is ?? s[4] - c.less)) { why = s[5]; return false; }
    return true;
  });
  if (why) return why;
  for (const k of env.rules.keep) {                                             // the bikes of the docks: their way out stays free
    if (k.segs.some((s) => segRectDistance(s[0], s[1], s[2], s[3], b.x, b.z, b.h, b.hl, b.hw) < s[4])) return 'dock';
    if (k.rings.some((r) => ringHits(r, b))) return 'dock';
  }
  const y = env.heightfield.getHeight(m.x, m.z), wide = motoBox(m, 0.1);
  env.obstacles.grid.near(m.x, m.z, 2, (o) => {
    if (o.yMax < y + 0.12 || o.yMin > y + T.H) return true;
    const hit = o.t === 'wall' ? segRectDistance(...o.s, wide.x, wide.z, wide.h, wide.hl, wide.hw) < 1e-6
      : o.t === 'circle' ? segRectDistance(o.x, o.z, o.x, o.z, b.x, b.z, b.h, b.hl, b.hw) < o.r + 0.3
        : ringHits(Array.from({ length: o.ring.length / 2 }, (_, i) => [o.ring[2 * i], o.ring[2 * i + 1]]), wide);
    if (hit) why = o.kind;
    return !hit;
  });
  if (why) return why;
  for (const c of cars) if (Math.abs(c.x - m.x) < 6 && Math.abs(c.z - m.z) < 6 && boxGap(c, b) < GAP_CAR) return 'car';
  for (const q of doors) if (segRectDistance(q[0], q[1], q[0], q[1], b.x, b.z, b.h, b.hl, b.hw) < GAP_DOOR && Math.abs(q[2] - y) < 1.5) return 'door';
  const a = T.WB / 2, f = h(a, 0), r = h(-a, 0);
  if (Math.min(f, r) < (env.heightfield.lakeLevel ?? 372.13) + 0.15) return 'water';
  if (Math.abs(h(a, 0.35) - h(a, -0.35) + h(-a, 0.35) - h(-a, -0.35)) / 1.4 > MAX_ACROSS) return 'slope';
  if (Math.abs(f - r) / T.WB > MAX_ALONG || h(0, 0) - (f + r) / 2 > 0.08) return 'slope';
  return null;
}
function ringHits(r, b) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if (segRectDistance(r[j][0], r[j][1], r[i][0], r[i][1], b.x, b.z, b.h, b.hl, b.hw) < 1e-6) return true;
    if ((r[i][1] > b.z) !== (r[j][1] > b.z) && b.x < ((r[j][0] - r[i][0]) * (b.z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) inside = !inside;
  }
  return inside;
}

/** the doors at street level [[x, z, y]] (details.bin.gz of the houses: kind 3) */
export function houseDoors() {
  const raw = zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'public/data/buildings/details.bin.gz'))), out = [];
  for (let i = 0, n = raw.readUInt32LE(4); i < n; i++) if (raw[8 + 24 * i + 20] === 3) out.push([raw.readFloatLE(8 + 24 * i), raw.readFloatLE(16 + 24 * i), raw.readFloatLE(12 + 24 * i)]);
  return out;
}
export const carBoxes = (json) => dressParked(parseParked(json)).map((c) => carBox(c, 0, false));

/** Which way a row faces: with the back wheel to the kerb, so towards the lane; along a kerb: with the traffic. +1 as stored, -1 turned round. */
function facing(places, along, segs) {
  let sum = 0;
  for (const p of places) {
    let best = [14, 0], u = [Math.sin(p.h), -Math.cos(p.h)];
    segs.near(p.x, p.z, 14, (s) => {
      if (s[5] !== 'lane') return true;
      const L2 = (s[2] - s[0]) ** 2 + (s[3] - s[1]) ** 2, t = L2 ? Math.max(0, Math.min(1, ((p.x - s[0]) * (s[2] - s[0]) + (p.z - s[1]) * (s[3] - s[1])) / L2)) : 0, x = s[0] + (s[2] - s[0]) * t - p.x, z = s[1] + (s[3] - s[1]) * t - p.z, d = Math.hypot(x, z);
      if (d < best[0]) best = [d, along ? u[0] * s[6] + u[1] * s[7] : (u[0] * x + u[1] * z) / (d || 1)];
      return true;
    });
    sum += best[1];
  }
  return sum < 0 ? -1 : 1;
}

async function main() {
  const t0 = performance.now(), env = await loadPlacementEnv(), cars = carBoxes(readJSON('public/data/traffic/parked.json')), doors = houseDoors();
  let seed = 20261222;
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (w) => { let r = rnd() * w.reduce((a, b) => a + b, 0); return Math.max(0, w.findIndex((v) => (r -= v) <= 0)); };
  const rows = [], why = {}, by = [{}, {}, {}], kinds = MOTOS.map(() => 0);
  let free = 0, before = -1;
  const all = [];
  for (const [id, source, flags, ...q] of readJSON('pipeline/traffic/data/moto_rows.json').rows) {
    const places = Array.from({ length: q.length / 3 }, (_, i) => ({ x: q[3 * i], z: q[3 * i + 1], h: q[3 * i + 2] * D })), turn = flags & 4 ? 1 : facing(places, flags & 1, env.rules.segs), out = [];
    for (const p of places) {
      by[source].places = (by[source].places || 0) + 1;
      const r = [rnd(), rnd(), rnd(), rnd(), rnd()];       // (always the same number of draws: one place more or less does not change all others)
      const kind = pick(MOTO_WEIGHTS), colour = pick(MOTO_COLOURS.map((c) => (c.retro ? (kind === 0 ? c.of * 4 : 0) : c.of)));
      if (r[0] > (flags & 2 ? 0.3 : 0.85)) { free++; continue; }
      const heading = p.h + (turn < 0 !== r[1] < 0.07 ? Math.PI : 0), u = [Math.sin(heading), -Math.cos(heading)];
      let ok = null, first = null;
      // as chance has it, then straight, then a little deeper, shallower or aside: whatever stands free first
      for (const [a, d, s] of [[(r[2] - 0.5) * 8, (r[3] - 0.5) * 0.24, 0], [0, 0, 0], [0, 0.15, 0], [0, -0.15, 0], [0, 0, 0.12], [0, 0, -0.12], [0, 0.3, 0], [0, -0.3, 0], ...(source === 2 ? [[0, 0.5, 0], [0, -0.5, 0]] : [])]) {   // (a mapped outline is up to a metre off)
        const k = kind === before && r[4] < 0.5 ? (kind + 1) % 5 : kind, deg = Math.round((heading / D + a + 720) % 360) % 360;
        const m = { x: Math.round((p.x + u[0] * d - u[1] * s) * 100) / 100, z: Math.round((p.z + u[1] * d + u[0] * s) * 100) / 100, heading: deg * D, kind: k, colour: MOTO_COLOURS[colour].retro && k ? 0 : colour };
        const t = motoTrouble(m, env, cars, doors) ?? (all.some((o) => Math.abs(o.x - m.x) < 3 && Math.abs(o.z - m.z) < 3 && boxGap(slim(o), slim(m)) < 0.03) ? 'moto' : null);
        first ??= t;
        if (!t) { ok = m; break; }
      }
      if (!ok) { why[first] = (why[first] || 0) + 1; continue; }
      before = ok.kind; kinds[ok.kind]++; by[source].taken = (by[source].taken || 0) + 1;
      all.push(ok);
      out.push(Math.round(ok.x * 100), Math.round(ok.z * 100), Math.round(ok.heading / D), ok.kind * 16 + ok.colour);
    }
    if (out.length) rows.push(out);
  }
  const file = path.join(ROOT, 'public/data', MOTOS_FILE), text = JSON.stringify({ version: 1, rows });
  fs.writeFileSync(file, text);
  console.log(JSON.stringify({ motos: parseMotos({ rows }).length, rows: rows.length, painted: by[0], photo: by[1], mapped: by[2], leftFree: free, noRoom: why, kinds: Object.fromEntries(MOTOS.map((T, i) => [T.name, kinds[i]])), bytes: text.length, gzip: zlib.gzipSync(text).length, ms: Math.round(performance.now() - t0) }));
}
/** beside each other handlebars reach over the neighbour's seat: 0.6 m is what may not touch */
const slim = (m) => { const b = motoBox(m); return { ...b, hw: 0.3 }; };

if (process.argv[1] && path.resolve(process.argv[1]) === path.join(ROOT, 'pipeline/traffic/motos.mjs')) await main();

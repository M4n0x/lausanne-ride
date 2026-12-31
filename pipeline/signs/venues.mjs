#!/usr/bin/env node
// Terraces and shop fronts of the best-known bars, cafés and restaurants: pipeline/signs/venues.json (looked up) ->
// public/data/venues/venues.json (placed). Everything stands clear of lanes, crossings, stairs, walls and trees: what
// does not fit is moved by at most SHIFT m on its own level, or left out (printed). Runs after roads, trees and buildings, before props
// (props keep clear of these tables) and people (guests sit on these chairs).
//   node pipeline/signs/venues.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { parseFootprints } from '../../src/world/buildings/colliders.js';
import { parseTrees } from '../../src/world/trees/format.js';
import { Heightfield } from '../../src/core/heightfield.js';
import { wallProbe } from '../buildings/wall_probe.mjs';
import { loadBuildings } from './floorlines.mjs';
import { SEATS, SEAT_R, THINGS, THING_SIZE } from '../../src/world/venues/format.js';
import { inRoom, roomFloor } from '../../src/world/roads/rooms.js';
import { standing } from '../../src/world/props/museum-square.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const data = (f) => path.join(ROOT, 'public/data', f);
const gz = (f) => { const b = zlib.gunzipSync(fs.readFileSync(data(f))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
export const SHIFT = 2.6;
const MOTOR = /^(primary|secondary|tertiary|unclassified|residential|living_street|service|busway|cycleway)/;

const segs = (pts) => { const o = []; for (let i = 0; i + 3 < pts.length; i += 2) o.push([pts[i], pts[i + 1], pts[i + 2], pts[i + 3]]); return o; };
const segDist = (x, z, [x0, z0, x1, z1]) => {
  const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / l2)) : 0;
  return Math.hypot(x - x0 - dx * t, z - z0 - dz * t);
};
const inRing = (x, z, r) => {
  let c = false;
  for (let i = 0, n = r.length / 2, j = n - 1; i < n; j = i++) {
    const zi = r[2 * i + 1], zj = r[2 * j + 1];
    if ((zi > z) !== (zj > z) && x < ((r[2 * j] - r[2 * i]) * (z - zi)) / (zj - zi) + r[2 * i]) c = !c;
  }
  return c;
};

/** Free half width a way needs from its centre line: the carriageway, the middle of a walkway, a whole stair, a crossing. */
export function laneHalf(w) {
  if (w.steps || w.kind === 'steps') return w.width / 2 + 0.3;
  if (w.footway === 'crossing') return Math.max(1.6, w.width / 2);
  if (MOTOR.test(w.kind)) return w.width / 2 + 0.2;
  return 1.1;
}

/** near(x, z, r) -> what stands in the way of a disc, or null. */
export function obstacles({ ways, rings, trees, things = [], ground }) {
  const CELL = 20, grid = new Map();
  const put = (x0, z0, x1, z1, m, it) => {
    for (let a = Math.floor((x0 - m) / CELL); a <= Math.floor((x1 + m) / CELL); a++) for (let b = Math.floor((z0 - m) / CELL); b <= Math.floor((z1 + m) / CELL); b++) {
      const k = `${a},${b}`;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(it);
    }
  };
  for (const w of ways) {
    if (w.tunnel || w.bridge || w.area || /elevator|platform|bus_stop/.test(w.kind)) continue;
    const half = laneHalf(w);
    for (const s of segs(w.pts)) put(Math.min(s[0], s[2]), Math.min(s[1], s[3]), Math.max(s[0], s[2]), Math.max(s[1], s[3]), half + 3, { lane: s, half, id: w.id });
  }
  for (const { ring, id } of rings) {
    const n = ring.length / 2, xs = [], zs = [];
    for (let i = 0; i < n; i++) { xs.push(ring[2 * i]); zs.push(ring[2 * i + 1]); }
    put(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), 3, { ring, id, closed: [...ring, ring[0], ring[1]] });
  }
  for (const t of trees) put(t.x, t.z, t.x, t.z, 3, { tree: t });
  for (const [x, z, r] of things) put(x - r, z - r, x + r, z + r, 3, { thing: [x, z, r] });
  return (x, z, r, { wall = 0.1, relief = 0.4 } = {}) => {
    if (inRoom(x, z)) return inRoom(x, z, r) ? null : 'wall of the vault';       // under a bridge: the street over it is in nobody's way
    for (const it of grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) {
      if (it.lane && segDist(x, z, it.lane) < it.half + r) return `way ${it.id}`;
      if (it.tree && Math.hypot(x - it.tree.x, z - it.tree.z) < 0.35 + r) return 'tree';
      if (it.thing && Math.hypot(x - it.thing[0], z - it.thing[1]) < it.thing[2] + r) return 'slab, lamp or engine of the square';
      if (it.ring && (inRing(x, z, it.ring) || segs(it.closed).some((s) => segDist(x, z, s) < r + wall))) return `house ${it.id}`;
    }
    const h = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].map(([a, b]) => ground(x + a, z + b));
    return Math.max(...h) - Math.min(...h) > relief ? 'slope' : null;
  };
}

const r2 = (v) => Math.round(v * 100) / 100;
const deg = (dx, dz) => (Math.atan2(dx, -dz) * 180) / Math.PI;

/** onDeck(x, z, y): is a flat roof or slab of the drawn buildings at height y there (terraces built on them)? */
async function slabs(decks) {
  const { chunks, decode } = await loadBuildings(), tris = [];
  for (const ch of chunks) {
    const { pos, idx, o, s } = decode(ch);
    for (let t = 0; t + 2 < idx.length; t += 3) {
      const p = [];
      for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) p.push(o[a] + pos[4 * idx[t + k] + a] * s);
      if (decks.some((y) => Math.abs(p[1] - y) < 0.25 && Math.abs(p[4] - y) < 0.25 && Math.abs(p[7] - y) < 0.25)) tris.push(p);
    }
  }
  return (x, z, y) => tris.some((p) => {
    if (Math.abs(p[1] - y) > 0.25) return false;
    const d = (p[5] - p[8]) * (p[0] - p[6]) + (p[6] - p[3]) * (p[2] - p[8]);
    if (Math.abs(d) < 1e-6) return false;
    const u = ((p[5] - p[8]) * (x - p[6]) + (p[6] - p[3]) * (z - p[8])) / d, v = ((p[8] - p[2]) * (x - p[6]) + (p[0] - p[6]) * (z - p[8])) / d;
    return u >= 0 && v >= 0 && u + v <= 1;
  });
}

export function layOut(records, { blocked, ground, wall, onDeck }) {
  const colours = [], out = { seats: [], parasols: [], tents: [], sails: [], awnings: [], fronts: [], lamps: [], planters: [], palms: [], hedges: [], bulbs: [], bars: [], things: [], posts: [], venues: [] };
  const log = [], placed = [];
  const C = (c) => { if (!c) return -1; let i = colours.indexOf(c); if (i < 0) i = colours.push(c) - 1; return i; };
  const pair = (c) => { const [a, b] = (c ?? '').split('/'); return [C(a), C(b)]; };
  let free = false;        // the slab is part of a model (`free`): the survey has no roof there to ask, the record says where the tables stand
  let deck = 0;            // height of the slab the terrace of this venue stands on (0: the ground)
  let own = [];            // what this venue has got already: [x, z, height]
  // where the drawing stands a thing (src/world/venues/index.js): on the lowest ground round it
  const foot = (x, z) => (inRoom(x, z) ? roomFloor(x, z) : deck || Math.min(...[[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].map(([a, b]) => ground(x + a, z + b))));
  // up a wall or down one: not the terrace any more, however free it is (steepest terrace: 30 %)
  const elsewhere = (x, z) => {
    const near = own.map((q) => [Math.hypot(q[0] - x, q[1] - z), q[2]]).sort((a, b) => a[0] - b[0])[0];
    return near && Math.abs(foot(x, z) - near[1]) > 1 + 0.3 * near[0] ? 'another level' : null;
  };
  const taken = (x, z, r) => {
    if (inRoom(x, z)) return blocked(x, z, r);
    if (!deck) return blocked(x, z, r);
    if (free) return null;
    return [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => onDeck(x + a, z + b, deck)) ? null : 'edge of the slab';
  };
  const put = (id, x, z, r, gap = 0.12) => {
    for (let d = 0; d <= SHIFT + 1e-9; d += 0.3) for (let k = 0; k < (d ? 16 : 1); k++) {
      const a = (k * Math.PI) / 8, px = x + d * Math.cos(a), pz = z + d * Math.sin(a);
      if (taken(px, pz, r) || elsewhere(px, pz) || placed.some((q) => Math.hypot(q[0] - px, q[1] - pz) < q[2] + r + gap)) continue;
      placed.push([px, pz, r]);
      own.push([px, pz, foot(px, pz)]);
      return [r2(px), r2(pz)];
    }
    log.push(`${id}: no room at ${r2(x)}, ${r2(z)} (${taken(x, z, r) ?? elsewhere(x, z) ?? 'other tables'})`);
    return null;
  };
  const MIX = ['#d8483a', '#e6b93c', '#3f7f9f', '#4d8a57', '#f0eee8'];
  for (const v of records) {
    const from = Object.fromEntries(Object.keys(out).filter((k) => k !== 'venues').map((k) => [k, out[k].length]));
    const t = v.terrace ?? {}, set = t.set ?? { kind: 'bistro' }, R = SEAT_R[set.kind];
    let mix = 0;
    deck = t.deck ?? 0; free = !!(t?.free); own = [];
    const up = deck ? [deck] : [];
    const level = (x, z) => r2(inRoom(x, z) ? roomFloor(x, z) : deck || ground(x, z));
    const seat = (x, z, h, kind = set.kind, own = []) => {
      const p = put(v.id, x, z, SEAT_R[kind]);
      if (p) out.seats.push([...p, Math.round(h), SEATS.indexOf(kind), C(own[0] ?? (t.mixed ? MIX[mix++ % 5] : set.table)), C(own[1] ?? (t.mixed ? MIX[(mix * 3) % 5] : set.chair)), ...(inRoom(...p) ? [level(...p)] : up)]);
      return p;
    };
    const face = v.door ? deg(v.door[0] - v.at[0], v.door[1] - v.at[1]) : 0;
    // a parasol's heading: what its record says (the last number: an aerial photo shows it), else along its row
    const near = (list, i) => { let b = null; list.forEach((q, j) => { if (j !== i) { const d = Math.hypot(q[0] - list[i][0], q[1] - list[i][1]); if (!b || d < b[0]) b = [d, q]; } }); return b ? deg(b[1][0] - list[i][0], b[1][1] - list[i][1]) : face; };
    for (const [x, z, kind, h, c] of t.things ?? []) {       // (first: the tables make room for them)
      const [a, b] = THING_SIZE[kind], r = Math.max(a, b), at = [r2(x), r2(z)];
      const s = Math.sin((h * Math.PI) / 180), k = Math.cos((h * Math.PI) / 180), n = Math.max(1, Math.round(a / b));
      for (let i = 0; i < n; i++) { const u = a > b ? -a + ((i + 0.5) * 2 * a) / n : 0; placed.push([x + u * k, z + u * s, n > 1 ? b + 0.1 : r]); }
      out.things.push([at[0], level(...at), at[1], h, THINGS.indexOf(kind), C(c)]);
    }
    for (const [i, [x, z, size, shape, colour, turn]] of (t.parasols ?? []).entries()) {
      const h = turn ?? ((near(t.parasols, i) % 90) + 90) % 90;
      const p = seat(x, z, h);
      if (!p) continue;
      out.parasols.push([...p, Math.round(h), size, shape === 'ro' ? 1 : 0, ...pair(colour), ...up]);
      // the big ones shade two tables
      if (size >= 3.5) { const a = (h * Math.PI) / 180; seat(p[0] + 1.75 * Math.sin(a), p[1] - 1.75 * Math.cos(a), h); }
    }
    for (const [x, z, w, d, colour] of t.awnings ?? []) {
      const h = v.id === 'pointu' ? 90 : face;
      out.tents.push([x, z, Math.round(h), w, d, ...pair(colour), ...up]);
    }
    for (const [x, z] of t.sails ?? []) { const p = seat(x, z, 0); if (p) out.sails.push([...p, Math.round(near(t.sails, t.sails.findIndex((q) => q[0] === x))), 4.2, C('#f4f2ec')]); }
    const row = (x0, z0, x1, z1, n) => { for (let i = 0; i < n; i++) { const k = n > 1 ? i / (n - 1) : 0.5; seat(x0 + (x1 - x0) * k, z0 + (z1 - z0) * k, deg(x1 - x0, z1 - z0) - 90); } };
    for (const q of t.tables ?? []) row(...q);
    for (const [x, z, h, kind, ...own] of t.seats ?? []) seat(x, z, h, kind, own);
    for (const [x0, z0, x1, z1, rows, n] of t.rows ?? []) {
      const L = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / L, nz = (x1 - x0) / L;
      for (let k = 0; k < rows; k++) row(x0 + nx * k * 1.9, z0 + nz * k * 1.9, x1 + nx * k * 1.9, z1 + nz * k * 1.9, n);
    }
    for (const [x, z] of t.planters ?? []) { const p = put(v.id, x, z, 0.4); if (p) out.planters.push([...p, Math.round(face), ...(inRoom(...p) ? [level(...p)] : up)]); }
    for (const [x, z] of t.palms ?? []) { const p = put(v.id, x, z, 0.4); if (p) out.palms.push([...p, 0, ...(inRoom(...p) ? [level(...p)] : up)]); }
    for (const q of t.hedges ?? []) out.hedges.push(q.map(r2));
    for (const [x, z, h, w] of t.bars ?? []) { const p = put(v.id, x, z, 0.8); if (p) out.bars.push([...p, h, w]); }
    for (const [x0, z0, x1, z1, up] of t.bulbs ?? []) out.bulbs.push([x0, r2(level(x0, z0) + up), z0, x1, r2(level(x1, z1) + up), z1]);

    for (const { at: [x, z, h], w, posts } of v.signs ?? []) if (posts) for (const u of [-1, 1]) {   // of the sign boards (drawn by the signs layer)
      const a = (h * Math.PI) / 180, d = u * ((w - 0.3) / 2 - 0.1);
      out.posts.push([r2(x + d * Math.cos(a)), r2(z + d * Math.sin(a))]);
    }

    // ---- on the wall: the front follows the drawn wall behind it
    if (v.door && (v.front || v.awning || v.lanterns || v.lamps)) {
      const f = wall(v.door[0], v.door[1]);
      if (!f) { log.push(`${v.id}: no wall at the door`); }
      else {
        const { x, z, h, L, s } = f, a = (h * Math.PI) / 180, rx = Math.cos(a), rz = Math.sin(a);
        const w = Math.min(v.front?.w ?? v.awning?.w ?? 4, L - 0.4), mid = Math.max(w / 2 + 0.2, Math.min(L - w / 2 - 0.2, s)) - s;
        const at = (u, off) => [r2(x + rx * (mid + u) + Math.sin(a) * off), r2(z + rz * (mid + u) - Math.cos(a) * off)];
        const gs = [-w / 2, 0, w / 2].map((u) => ground(...at(u, 0.6))), lo = Math.min(...gs), hi = Math.max(...gs);
        if (hi - lo > 1.1) log.push(`${v.id}: street too steep for a drawn front (${r2(hi - lo)} m)`);
        else {
          const H = 2.55 + (hi - lo);
          const [cx, cz] = at(0, 0.02);
          if (v.front) out.fronts.push([cx, r2(lo), cz, Math.round(h * 10) / 10, r2(w), r2(H), C(v.front.frame), C(v.front.base), C(v.front.glass ?? '#23282b')]);
          if (v.awning) out.awnings.push([cx, r2(hi + 3.0), cz, Math.round(h * 10) / 10, r2(w), ...pair(v.awning.colour), v.awning.bulbs ? 1 : 0]);
          const n = v.lanterns ?? v.lamps ?? 0;
          for (let i = 0; i < n; i++) {
            const u = v.lanterns ? (n === 1 ? w / 2 - 0.2 : (i ? 1 : -1) * 0.95) : -w / 2 + (w * (i + 0.5)) / n;
            const [lx, lz] = at(u, 0.05);
            out.lamps.push([lx, r2(hi + (v.lanterns ? 2.25 : 3.75)), lz, Math.round(h * 10) / 10, v.lanterns ? 0 : 1]);
          }
        }
      }
    }
    out.venues.push({ id: v.id, name: v.name, address: v.address ?? '', x: v.at[0], z: v.at[1],
      from: Object.fromEntries(Object.entries(from).filter(([k, n]) => out[k].length > n).map(([k, n]) => [k, [n, out[k].length - n]])) });
  }
  return { data: { version: 1, colours, ...out }, log };
}

/** The records as a table to read (VENUES.md). */
export function table({ checked, sources, venues }) {
  const link = (s) => (sources[s] ? s : `[${s.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]}](${s})`);
  return `# The known bars, cafés and restaurants\n\nWritten by \`venues.mjs\` from \`venues.json\` (checked ${checked}). Sources in short:\n\n${Object.entries(sources).map(([k, v]) => `- ${k}: ${v}`).join('\n')}\n\n| place | address | its own | general | sources |\n|---|---|---|---|---|\n${venues.map((v) => `| ${v.name}${v.note ? ` (${v.note})` : ''} | ${v.address ?? ''} | ${v.special.join('; ')} | ${v.general.join('; ')} | ${[...new Set(Object.values(v.sources).flat())].map(link).join(', ')} |`).join('\n')}\n`;
}

async function main() {
  const own = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, `pipeline/signs/${f}.json`), 'utf8'));
  const records = [...own('venues').venues, ...own('places').places.filter((v) => v.terrace)];
  const hf = await Heightfield.load();
  const rings = parseFootprints(gz('buildings/footprints.bin.gz'));
  const ground = (x, z) => hf.getHeight(x, z);
  const ways = JSON.parse(fs.readFileSync(data('roads/roads.json'), 'utf8')).ways;
  const blocked = obstacles({ ways, rings, trees: parseTrees(gz('trees/trees.bin.gz')), things: standing(), ground });
  const front = await wallProbe();
  const wall = (x, z) => {
    let b = null;
    for (const { ring } of rings) {
      for (const [x0, z0, x1, z1] of segs([...ring, ring[0], ring[1]])) {
        const d = segDist(x, z, [x0, z0, x1, z1]);
        if (d > 2.5 || (b && d >= b.d)) continue;
        const L = Math.hypot(x1 - x0, z1 - z0);
        if (L < 2) continue;
        let a = [x0, z0], e = [x1, z1], nx = -(z1 - z0) / L, nz = (x1 - x0) / L;
        if (inRing((x0 + x1) / 2 + nx * 0.2, (z0 + z1) / 2 + nz * 0.2, ring)) { nx = -nx; nz = -nz; }
        const h = Math.atan2(nx, -nz);
        if (Math.cos(h) * (e[0] - a[0]) + Math.sin(h) * (e[1] - a[1]) < 0) [a, e] = [e, a];   // left to right seen from the wall
        b = { d, a, e, L, h, nx, nz };
      }
    }
    if (!b) return null;
    const tx = (b.e[0] - b.a[0]) / b.L, tz = (b.e[1] - b.a[1]) / b.L, s = Math.max(0.2, Math.min(b.L - 0.2, (x - b.a[0]) * tx + (z - b.a[1]) * tz));
    const px = b.a[0] + tx * s, pz = b.a[1] + tz * s;
    const off = [-1.2, 0, 1.2].map((u) => front(px + tx * u, ground(px + b.nx, pz + b.nz) + 1.5, pz + tz * u, b.nx, b.nz)).filter((q) => q !== null);
    const o = off.length ? Math.max(...off) : 0;
    return { x: px + b.nx * o, z: pz + b.nz * o, h: (b.h * 180) / Math.PI, L: b.L, s };
  };
  const onDeck = await slabs(records.map((v) => v.terrace?.deck).filter(Boolean));
  const { data: d, log } = layOut(records, { blocked, ground, wall, onDeck });
  fs.mkdirSync(data('venues'), { recursive: true });
  const text = JSON.stringify(d);
  fs.writeFileSync(data('venues/venues.json'), text);
  fs.writeFileSync(path.join(ROOT, 'pipeline/signs/VENUES.md'), table(JSON.parse(fs.readFileSync(path.join(ROOT, 'pipeline/signs/venues.json'), 'utf8'))));
  console.log('venues', d.venues.length, Object.fromEntries(Object.entries(d).filter(([, q]) => Array.isArray(q)).map(([k, q]) => [k, q.length])), `${text.length} B, gzip ${zlib.gzipSync(text).length} B`);
  for (const l of log) console.log('  ', l);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();

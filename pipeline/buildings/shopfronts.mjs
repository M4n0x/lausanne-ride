#!/usr/bin/env node
// Buildings pipeline, step 3 (render only): shopfront panels for the ground floors that carry a sign.
// In:  public/data/signs/shopfronts.json (signs layer: {building, x0, z0, x1, z1, kind, name, y, ybot, sill?, pitch?, off?},
//        y = sign centre; sill / pitch / off: the rendered facade from pipeline/signs/floorlines.mjs)
//      public/data/buildings/footprints.bin.gz (outward side of each segment), terrain heightfield (street level),
//      data-raw/buildings/build/eras.json (build.py: footprint id -> [era, GWR class, ashlar])
// Out: public/data/buildings/shopfronts.bin.gz
//   'CMS1', u32 n, n × (f32 x0, z0, x1, z1  — segment on the wall, outward normal = left of (x1-x0, z1-z0) turned
//                       so it points out of the footprint; f32 yb0, yb1 street level at both ends; f32 ytop glazing top;
//                       u8 interior kind, u8 style, u16 building id + 1)                                   = 32 B
//   interior kind: 0 supermarket, 1 café, 2 restaurant / bar, 3 bakery, 4 pharmacy, 5 bank / post, 6 fashion / shop,
//                  7 kiosk, 8 hotel lobby, 9 fitness, 10 cinema, 11 salon, 12 jeweller / optician, 13 books, 14 florist,
//                  15 tech, 16 office / funeral / agency (blinds) — from the signs layer's finer `type`
//   then u32 m, m × the same record: the mouths of the passages (openings.json `m`), no window behind them and a frame round them
//   then u32 g, g × the same record: gates of garages (gates.json), style = colour of the leaf
//   (src/world/buildings/portals.js): ytop = crown of the opening, kind = half its width in cm, style = 0 stone, 1 plain, 2 round arch
//   style: bit 0 arched bays (Belle Époque / old town stone), bits 1-3 frame colour, bits 4-7 seed
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import assets from '../../src/core/assets.js';
import { Heightfield } from '../../src/core/heightfield.js';
import { parseFootprints, FOOTPRINTS_FILE } from '../../src/world/buildings/colliders.js';
import { pointInRing } from '../../src/physics/collision.js';
import { writeNumbers } from './numbers.mjs';
import { ownFronts, overOwn } from '../../src/world/venues/format.js';
import { floorLines } from '../signs/floorlines.mjs';
import { wallProbe, onWall } from './wall_probe.mjs';
import { HEADROOM, waySurfaces, awningRoom } from './headroom.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'public', 'data', 'buildings', 'shopfronts.bin.gz');
const KIND = { supermarket: 0, cafe: 1, restaurant: 2, bar: 2, bakery: 3, pharmacy: 4, bank: 5, post: 5, shop: 6, kiosk: 7, hotel: 8, fitness: 9, cinema: 10 };
// the signs layer's finer shop type (QA w9 flon-27, gare-16, stfrancois-26) -> interior
const TYPE = { hairdresser: 11, beauty: 11, jewelry: 12, optician: 12, books: 13, art: 13, toys: 13, florist: 14,
  electronics: 15, office: 16, funeral: 16, travel: 16, cars: 16, laundry: 16, food: 7, sweets: 7, wine: 7, tobacco: 7,
  clothes: 6, sports: 6, shoes: 7, home: 7, other: 7 };   // shelves of goods; racks only for apparel (QA w11 gare-21)
const ERA_OLD = 1, ERA_BELLE = 2;

const src = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/signs/shopfronts.json'), 'utf8')).shopfronts;
const eras = JSON.parse(fs.readFileSync(path.join(ROOT, 'data-raw/buildings/build/eras.json'), 'utf8'));
const hf = await Heightfield.load();
const rings = parseFootprints(await assets.loadBinary(FOOTPRINTS_FILE));
const byId = new Map();
for (const r of rings) { if (!byId.has(r.id)) byId.set(r.id, []); byId.get(r.id).push(r); }
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

// a shop window needs a street: distance from a point to the nearest way (QA w13 ouchy-09: a shopfront in a grass bank)
const WAY_CELL = 40, wayGrid = new Map();
for (const w of JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/roads/roads.json'), 'utf8')).ways) {
  if (w.tunnel) continue;
  for (let i = 0; i + 3 < w.pts.length; i += 2) {
    const s = w.pts.slice(i, i + 4);
    for (let cx = Math.floor((Math.min(s[0], s[2]) - 22) / WAY_CELL); cx <= Math.floor((Math.max(s[0], s[2]) + 22) / WAY_CELL); cx++)
      for (let cz = Math.floor((Math.min(s[1], s[3]) - 22) / WAY_CELL); cz <= Math.floor((Math.max(s[1], s[3]) + 22) / WAY_CELL); cz++) {
        const k = `${cx},${cz}`;
        if (!wayGrid.has(k)) wayGrid.set(k, []);
        wayGrid.get(k).push(s);
      }
  }
}
/** -> [distance, x, z] of the nearest point of a way (22 m reach). */
const nearWay = (x, z) => {
  let best = [Infinity, 0, 0];
  for (const [ax, az, bx, bz] of wayGrid.get(`${Math.floor(x / WAY_CELL)},${Math.floor(z / WAY_CELL)}`) || []) {
    const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1e-9)));
    const d = Math.hypot(ax + ex * t - x, az + ez * t - z);
    if (d < best[0]) best = [d, ax + ex * t, az + ez * t];
  }
  return best;
};
const wayDist = (x, z) => nearWay(x, z)[0];

// paths through the buildings (build.py, passages.py): no glass across an opening
const OPEN = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/buildings/openings.json'), 'utf8')).openings, openings = OPEN.map((o) => o.p);
/** The longest part [from, to] (m) of a segment on a wall that has no opening behind it. */
function clearOf(x0, z0, x1, z1) {
  const L = Math.hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / L, tz = (z1 - z0) / L;
  const list = openings.filter((p) => { for (let i = 0; i < p.length; i += 2) if (Math.hypot(p[i] - (x0 + x1) / 2, p[i + 1] - (z0 + z1) / 2) < L / 2 + 40) return true; return false; });
  // (a passage that runs along behind the wall and never comes through it takes nothing away: = signs/build.py beside_openings)
  const hits = (ring, ds) => { let n = 0; for (let q = 0; q <= L; q += 0.1) if (ds.some((d) => pointInRing(x0 + tx * q - tz * d, z0 + tz * q + tx * d, ring))) n++; return n / 10; };
  for (let i = list.length - 1; i >= 0; i--) if (hits(list[i], [-0.6, 0.6]) > 3.5 && !hits(list[i], [-0.12, 0, 0.12])) list.splice(i, 1);
  if (!list.length) return [0, L];
  let best = [0, 0], from = null;
  for (let s = 0; s <= L + 0.1; s += 0.1) {
    const q = Math.min(s, L);
    const cut = s > L || list.some((ring) => [-0.6, 0, 0.6].some((d) => pointInRing(x0 + tx * q - tz * d, z0 + tz * q + tx * d, ring)));
    if (!cut && from === null) from = q;
    if (cut && from !== null) { if (q - from > best[1] - best[0]) best = [from, q]; from = null; }
  }
  return best;
}

const recs = [];
const HAND = JSON.parse(fs.readFileSync(path.join(ROOT, 'pipeline', 'buildings', 'ground_hand.json'), 'utf8'));
const stats = { in: src.length, out: 0, flipped: 0, arched: 0, short: 0, noRing: 0, offWall: 0, underSill: 0, upFloor: 0, onWall: 0, trimmed: 0, uncovered: 0, offStreet: 0, opening: 0, beside: 0,
  noWall: 0, moved: 0, underFloor: 0, streetStorey: 0 };
// distance from a point to the nearest footprint edge of a building
const wallDist = (rs, x, z) => {
  let best = Infinity;
  for (const { ring } of rs) {
    const n = ring.length >> 1;   // flat [x0, z0, x1, z1, ...]
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = ring[2 * i], az = ring[2 * i + 1], bx = ring[2 * j], bz = ring[2 * j + 1];
      const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
      best = Math.min(best, Math.hypot(ax + ex * t - x, az + ez * t - z));
    }
  }
  return best;
};
// pass 1: segments on the footprint, turned outward
const cand = [];
for (const f of src) {
  let { x0, z0, x1, z1 } = f;
  const L = Math.hypot(x1 - x0, z1 - z0);
  if (HAND.no_window.some((h) => (f.name || '').includes(h.name) && Math.hypot(x0 - h.at[0], z0 - h.at[1]) < 15)) { stats.byHand = (stats.byHand || 0) + 1; continue; }
  if (L < 1.2) { stats.short++; continue; }
  // outward = (dz, -dx)/L (left of the direction in x/z with z south); flip the segment if that points inside
  const nx = (z1 - z0) / L, nz = -(x1 - x0) / L;
  const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
  const rs = byId.get(f.building) || [];
  if (!rs.length) stats.noRing++;
  // a panel must stand on a wall: free-standing glass (QA gare-06, oldtown-05) is dropped
  if (rs.length && Math.max(wallDist(rs, x0, z0), wallDist(rs, mx, mz), wallDist(rs, x1, z1)) > 0.8) { stats.offWall++; continue; }
  const inside = rs.some((r) => pointInRing(mx + nx * 0.6, mz + nz * 0.6, r.ring));
  if (inside) { [x0, z0, x1, z1] = [x1, z1, x0, z0]; stats.flipped++; }
  // off the street: farther than 9 m from any way (squares and wide pavements are), and the ground in front climbs
  // more than 0.8 m over the sill, the nearest way lies more than 1.2 m lower or higher (a bank in between: w15 ouchy-07;
  // = build.py faces_way), or there is no way within 20 m at all
  if (Math.min(wayDist(x0, z0), wayDist(mx, mz), wayDist(x1, z1)) > 9) {
    const s = inside ? -1 : 1, g0 = hf.getHeight(mx + nx * s, mz + nz * s);
    const bank = Math.max(...[3, 5, 7].map((d) => hf.getHeight(mx + nx * s * d, mz + nz * s * d))) - g0;
    const [, wx, wz] = nearWay(mx, mz), step = Math.abs(hf.getHeight(wx, wz) - g0);
    if (bank > 0.8 || step > 1.2 || Math.min(wayDist(x0, z0), wayDist(mx, mz), wayDist(x1, z1)) > 20) { stats.offStreet++; console.log('off street', f.building, f.name, bank.toFixed(1)); continue; }
  }
  const [a, b] = clearOf(x0, z0, x1, z1);
  if (b - a < 1.9) { stats.opening++; continue; }
  if (b - a < L - 0.15) {
    const tx = (x1 - x0) / L, tz = (z1 - z0) / L;
    [x0, z0, x1, z1] = [x0 + tx * a, z0 + tz * a, x0 + tx * b, z0 + tz * b];
    stats.beside++;
  }
  cand.push({ f, x0, z0, x1, z1, mx: (x0 + x1) / 2, mz: (z0 + z1) / 2 });
}
// pass 2: only along the part of the segment the rendered wall really backs (floorlines cov): no glass past a wall
// corner or over a gap of the LOD2 facade (QA w12 flon-27: a panel standing out at right angles onto the street)
const front = await wallProbe();
const FLR = await floorLines(cand.map((c, i) => [String(i), c.f.building, c.x0, c.z0, c.x1, c.z1]));
for (let ci = 0; ci < cand.length; ci++) {
  let { f, x0, z0, x1, z1, mx, mz } = cand[ci];
  const fr = FLR.get(String(ci));
  if (fr && fr.cov) {
    const L1 = Math.hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / L1, tz = (z1 - z0) / L1;
    const a = fr.cov[0] > 0.05 ? fr.cov[0] + 0.1 : 0, b = fr.cov[1] < L1 - 0.05 ? fr.cov[1] - 0.1 : L1;
    if (b - a < 1.9) { stats.uncovered++; continue; }
    if (a > 0 || b < L1) {
      [x0, z0, x1, z1] = [x0 + tx * a, z0 + tz * a, x0 + tx * b, z0 + tz * b];
      mx = (x0 + x1) / 2; mz = (z0 + z1) / 2;
      stats.trimmed++;
    }
  }
  // onto the rendered wall (its LOD2 plane can stand a little in front of / behind the footprint): no glass box
  // floating proud of the facade (QA w11 oldtown-10)
  // (the wall offset measured for this very segment; the signs' f.off is for their whole slot: QA w12 flon-27)
  const off = fr ? fr.off : f.off;
  if (Number.isFinite(off) && Math.abs(off) > 0.03 && Math.abs(off) < 3.0) {   // = the signs' own snapping range (QA w13 oldtown-07)
    const L2 = Math.hypot(x1 - x0, z1 - z0), ox = (z1 - z0) / L2, oz = -(x1 - x0) / L2;
    x0 += ox * off; z0 += oz * off; x1 += ox * off; z1 += oz * off;
    stats.onWall++;
  }
  // ... and that wall must stand behind the glass itself: floorlines takes the frontmost plane, often an upper floor over a
  // set-back ground floor, and the panel stood free across the pavement (w15 stfrancois-07, oldtown-13)
  const w = onWall(front, [x0, z0, x1, z1], Math.max(hf.getHeight(x0, z0), hf.getHeight(x1, z1)));
  if (!w) { stats.noWall++; continue; }
  if (w.moved) { [x0, z0, x1, z1] = w.seg; mx = (x0 + x1) / 2; mz = (z0 + z1) / 2; stats.moved++; }
  const yb0 = hf.getHeight(x0, z0), yb1 = hf.getHeight(x1, z1);
  const ground = Math.max(yb0, yb1);
  // glazing top: just under the sign fascia (sign centre f.y), at least 2.3 m above the higher street end
  // (capped at 5 m: a sign high on the facade still means a ground-floor shop, not a two-storey window)
  // and always 0.1 m under the bottom of the sign board (signs' ybot), so letters never cross the glass or arches
  let ytop = Math.min(Math.max(f.y - 0.42, ground + 2.3), ground + 5.0);
  if (Number.isFinite(f.ybot)) ytop = Math.min(ytop, f.ybot - 0.1);
  // never over the first-floor windows of the rendered facade (QA w11 oldtown-10 / gare-11): under the first-floor
  // sills, or, where a steep street buries the ground floor, under the second-floor sills
  if (Number.isFinite(f.sill) && Number.isFinite(f.pitch)) {
    // the sign moved a floor up (signs: buried ground floor) -> the glazing runs up to it, over the buried floor
    let cap = null;
    const k0 = Number.isFinite(f.ybot) && f.ybot > f.sill ? 1 : 0;
    for (let k = k0; k < 2 && cap === null; k++) if (f.sill + k * f.pitch - 0.15 - ground >= 1.9) cap = f.sill + k * f.pitch - 0.15;
    if (cap === null) { stats.short++; continue; }
    if (cap < ytop) { ytop = cap; if (cap > f.sill) stats.upFloor++; else stats.underSill++; }
  }
  // under the floor that stands out over it, and inside the storey on the street (facade.js nS): where the street lies
  // storeys below the facade's ground floor the glass ran up over the next row of windows (w15 stfrancois-14)
  if (w.ceil - 0.05 < ytop) { ytop = w.ceil - 0.05; stats.underFloor++; }
  if (fr && fr.pitch) {
    const nS = Math.floor((fr.base - ground + 0.7) / fr.pitch), top = fr.base - (nS - 1) * fr.pitch - 0.12;
    if (nS >= 1 && top < ytop) { ytop = top; stats.streetStorey++; }
  }
  if (ytop - ground < 1.9) { stats.short++; continue; }
  const [era, gklas, ashlar] = eras[String(f.building)] || [0, 0, 0];
  const h = hash(`${f.building}:${f.name}:${Math.round(mx)},${Math.round(mz)}`);
  const arched = (era === ERA_BELLE || (era === ERA_OLD && ashlar)) && ytop - ground > 3.0 && (h & 7) < 6
    && !(fr && fr.top - ytop < 0.7);                          // not filling a one-storey annex to its roof (w15 gare-15)
  if (arched) stats.arched++;
  const frame = (h >> 4) & 7;
  const style = (arched ? 1 : 0) | (frame << 1) | (((h >> 8) & 15) << 4);
  recs.push([x0, z0, x1, z1, yb0, yb1, ytop, TYPE[f.type] ?? KIND[f.type] ?? KIND[f.kind] ?? 6, style, Math.min(65535, f.building + 1)]);
}
// fronts under a terrace (podiums.py, w19): glass without a name, and doors, where podiums.json has them
const PODIUMS = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/buildings/meta.json'), 'utf8')).podiums ?? [];
for (const p of PODIUMS) for (const [x0, z0, x1, z1, h, kind, frame, sill] of p.panels) {      // (sill: a window upstairs)
  const yb0 = sill ?? hf.getHeight(x0, z0), yb1 = sill ?? hf.getHeight(x1, z1);
  recs.push([x0, z0, x1, z1, yb0, yb1, Math.max(yb0, yb1) + h, kind, (frame & 7) << 1 | (hash(`${p.id}:${Math.round(x0)}`) & 15) << 4, p.b + 1]);
}
const mouths = OPEN.slice().sort((a, b) => (a.do === 'open') - (b.do === 'open')).flatMap((o) => (o.m || []).map(([x0, z0, x1, z1, top]) => {
  const [era] = eras[String(o.b)] || [0];
  return [x0, z0, x1, z1, hf.getHeight(x0, z0), hf.getHeight(x1, z1), top, o.a ? Math.round(o.a * 100) : 0, o.own ? 3 : o.a ? 2 : era >= 3 && era !== 6 ? 1 : 0, Math.min(65535, o.b + 1)];
})).filter((m, i, all) => !all.slice(0, i).some((q) => {        // (two ways that go in side by side: one frame)
  const u = [m[2] - m[0], m[3] - m[1]], v = [q[2] - q[0], q[3] - q[1]], l = Math.hypot(...u) * Math.hypot(...v);
  return Math.abs(u[0] * v[0] + u[1] * v[1]) > 0.9 * l && Math.hypot(m[0] + m[2] - q[0] - q[2], m[1] + m[3] - q[1] - q[3]) / 2 < 1.5;
}));
stats.mouths = mouths.length;
// gates (gates.json, w19): on the drawn wall where a drive ends, or at the back of an open gateway; a shop's window goes first
const gates = [];
stats.gatesOff = 0;
// a garage with a garden on it is no house (terrain/tops.json): its gate stands in the wall below the garden
const topWalls = JSON.parse(fs.readFileSync(path.join(ROOT, 'pipeline', 'terrain', 'tops.json'), 'utf8')).areas.flatMap((a) => a.walls)
  .flatMap((w) => w.p.slice(1).map((b, i) => [...w.p[i], ...b]));
const gateFront = (x, y, z, nx, nz) => {
  let best = front(x, y, z, nx, nz);
  for (const [ax, az, al, ah, bx, bz, bl, bh] of topWalls) {
    const ux = bx - ax, uz = bz - az, det = nx * uz - nz * ux;
    if (Math.abs(det) < 0.5 * Math.hypot(ux, uz)) continue;
    const d = ((ax - x) * uz - (az - z) * ux) / det, u = ((ax - x) * nz - (az - z) * nx) / det;
    if (Math.abs(d) <= 3.2 && u >= 0 && u <= 1 && y > al + (bl - al) * u - 0.5 && y < ah + (bh - ah) * u && (best === null || d > best)) best = d;
  }
  return best;
};
for (const g of JSON.parse(fs.readFileSync(path.join(ROOT, 'pipeline', 'buildings', 'gates.json'), 'utf8')).gates) {
  if (HAND.no_gate.some(({ at: [x, z] }) => Math.hypot((g.l[0] + g.l[2]) / 2 - x, (g.l[1] + g.l[3]) / 2 - z) < 1.5)) { stats.gatesOff++; continue; }
  let [x0, z0, x1, z1] = g.l;
  const L = Math.hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / L, tz = (z1 - z0) / L;
  if (g.do === 'open') {
    const e = Math.max(0.35, (L - 5) / 2), d = g.d;
    if (L - 2 * e < 2) continue;
    [x0, z0, x1, z1] = [x0 + tx * e - tz * d, z0 + tz * e + tx * d, x1 - tx * e - tz * d, z1 - tz * e + tx * d];
  }
  // the drive's own ground (laser), as the drawn ground 1.2 m in front has it: at the wall itself it climbs the bank beside the drive
  const at = (x, z) => Math.min(g.y + 0.3, Math.max(g.y - 0.3, hf.getHeight(x + tz * 1.2, z - tx * 1.2)));
  const y = Math.max(at(x0, z0), at(x1, z1)), w = onWall(gateFront, [x0, z0, x1, z1], y, 2);
  const m = w && [(w.seg[0] + w.seg[2]) / 2, (w.seg[1] + w.seg[3]) / 2];
  if (!w || w.ceil < y + 2 || [...recs, ...mouths, ...gates].some((q) => {
    const l = Math.hypot(q[2] - q[0], q[3] - q[1]), u = (q[2] - q[0]) / l, v = (q[3] - q[1]) / l, a = (m[0] - q[0]) * u + (m[1] - q[1]) * v;
    return Math.abs((m[0] - q[0]) * v - (m[1] - q[1]) * u) < 0.8 && a > -L / 2 && a < l + L / 2;
  })) { stats.gatesOff++; continue; }
  let wall = 2;                                                 // how high the wall goes at both ends
  while (wall < 3 && [0.05, 0.95].every((k) => gateFront(w.seg[0] + (w.seg[2] - w.seg[0]) * k, y + wall + 0.1, w.seg[1] + (w.seg[3] - w.seg[1]) * k, tz, -tx) !== null)) wall += 0.1;
  const top = Math.min(y + (L > 3 ? 2.6 : 2.3), w.ceil - 0.1, y + wall - 0.2);
  if (top < y + 1.9) { stats.gatesOff++; continue; }
  gates.push([...w.seg, at(w.seg[0], w.seg[1]), at(w.seg[2], w.seg[3]), top, 0, hash(`${Math.round(g.l[0])},${Math.round(g.l[1])}`) % 4, 0]);
}
stats.gates = gates.length;
for (const p of PODIUMS) for (const [x0, z0, x1, z1, h, look] of p.doors) {
  const y0 = hf.getHeight(x0, z0), y1 = hf.getHeight(x1, z1);
  gates.push([x0, z0, x1, z1, y0, y1, Math.max(y0, y1) + h, 0, look, 0]);
}
for (const g of HAND.doors) {                                    // doors by hand: nothing else there
  const w = onWall(front, g.l, g.y ?? Math.max(hf.getHeight(g.l[0], g.l[1]), hf.getHeight(g.l[2], g.l[3])), 0.7);
  if (!w) { console.log('no wall for the door', g.why); continue; }
  const [a, b, c, d] = w.seg, y0 = g.y ?? hf.getHeight(a, b), y1 = g.y ?? hf.getHeight(c, d);
  gates.push([a, b, c, d, y0, y1, Math.max(y0, y1) + g.h, 0, g.look, 0]);
}
const buf = Buffer.alloc(16 + (recs.length + mouths.length + gates.length) * 32);
buf.write('CMS1', 0, 'ascii');
buf.writeUInt32LE(recs.length, 4);
buf.writeUInt32LE(mouths.length, 8 + recs.length * 32);
buf.writeUInt32LE(gates.length, 12 + (recs.length + mouths.length) * 32);
[...recs, ...mouths, ...gates].forEach((r, i) => {
  const o = 8 + i * 32 + (i < recs.length ? 0 : i < recs.length + mouths.length ? 4 : 8);
  for (let k = 0; k < 7; k++) buf.writeFloatLE(r[k], o + 4 * k);
  buf.writeUInt8(r[7], o + 28); buf.writeUInt8(r[8], o + 29); buf.writeUInt16LE(r[9], o + 30);
});
fs.writeFileSync(OUT, zlib.gzipSync(buf, { level: 9 }));
stats.out = recs.length;
fitDetails();
writeNumbers(ROOT);
console.log(JSON.stringify({ ...stats, bytes: fs.statSync(OUT).size }));

/** details.bin.gz: no street door behind a shop window (w15 gare-04), and doors and awnings on the wall the street sees: another
 * plane a hand's breadth in front left a door frame around bare plaster (w15 oldtown-23). Idempotent; runs after every build.py. */
function fitDetails() {
  // streets on bridges: a shop at their level has its awning over the deck, not over the ground below
  const decks = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'roads', 'bridges.json'))).decks
    .flatMap((d) => (d.pts ?? []).slice(1).map((q, k) => [d.pts[k], q]));
  const street = (x, y, z) => {
    let top = hf.getHeight(x, z);
    for (const [a, b] of decks) {
      const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      const h = a[2] + (b[2] - a[2]) * t;
      if (h < y && h > top && Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < Math.max(a[3], b[3]) / 2 + 1) top = h;
    }
    return top;
  };
  const paths = waySurfaces(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'roads', 'roads.json'))).ways,
    JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'stairs', 'stairs.json'))).flights, street);
  const underAwning = (x, y, z, a, w) => awningRoom(paths, x, y, z, a, w);
  const file = path.join(ROOT, 'public', 'data', 'buildings', 'details.bin.gz');
  const src = zlib.gunzipSync(fs.readFileSync(file)), n = src.readUInt32LE(4), keep = [src.subarray(0, 8)];
  const cells = new Map(), key = (x, z) => `${Math.floor(x / 10)},${Math.floor(z / 10)}`;
  for (const r of [...recs, ...gates]) {
    for (let s = 0; s <= 1.001; s += 0.25) {
      const k = key(r[0] + (r[2] - r[0]) * s, r[1] + (r[3] - r[1]) * s);
      if (!cells.has(k)) cells.set(k, new Set());
      cells.get(k).add(r);
    }
  }
  // the best-known cafés have fronts and awnings of their own (pipeline/signs/venues.mjs, its last run): no general one over them (w19)
  const venues = path.join(ROOT, 'public', 'data', 'venues', 'venues.json'), own = fs.existsSync(venues) ? ownFronts(JSON.parse(fs.readFileSync(venues))) : [];
  const s = { doorsOnGlass: 0, doorsMoved: 0, doorsBuried: 0, doorsInAir: 0, doorsLowered: 0, awningsBuried: 0, awningsLoose: 0, awningsHigh: 0, awningsLow: 0, awningsDouble: 0, balconiesLoose: 0 };
  for (let i = 0; i < n; i++) {
    const o = 8 + 24 * i, rec = Buffer.from(src.subarray(o, o + 24)), type = rec.readUInt8(20);
    if (type !== 3) {                                          // awnings and balconies: a wall right behind them over their whole width (w19)
      const x = rec.readFloatLE(0), y = rec.readFloatLE(4), z = rec.readFloatLE(8), a = rec.readFloatLE(12), w = rec.readFloatLE(16);
      const nx = Math.sin(a), nz = -Math.cos(a);
      const d = [-0.46, -0.23, 0, 0.23, 0.46].map((u) => front(x - nz * u * w, y + (type === 1 ? -0.1 : 1.2), z + nx * u * w, nx, nz));
      const bare = d.filter((v) => v === null || v < -0.3).length;
      if (bare > (type === 1 ? 0 : 1)) { s[type === 1 ? 'awningsLoose' : 'balconiesLoose']++; continue; }
      // an awning hangs over the pavement one walks on, 1.4 m before the wall: build.py read the ground at the wall too, which rises under a
      // house on a slope, and hung some on the second floor (w19, report 20)
      if (type === 1) {
        if (own.some((o) => overOwn(o, x, z, a, w))) { s.awningsDouble++; continue; }
        const h = y - Math.max(...[-0.45, 0, 0.45].map((u) => street(x - nz * u * w + nx * 1.4, y, z + nx * u * w + nz * 1.4)));
        if (h > 5.2 || h < 2.2) { s.awningsHigh++; continue; }
        // nothing hangs lower than 2.4 m over a stair or a way (w19, find 122: an awning at head height across the stairs to the Rue de la Grotte)
        if (underAwning(x, y, z, a, w) < HEADROOM) { s.awningsLow++; continue; }
      }
    }
    if (type === 1 || type === 3) {
      const x = rec.readFloatLE(0), z = rec.readFloatLE(8), a = rec.readFloatLE(12), w = rec.readFloatLE(16);
      const nx = Math.sin(a), nz = -Math.cos(a), tx = -nz, tz = nx;
      let y = rec.readFloatLE(4);
      if (type === 3) {
        const near = new Set([-6, 0, 6].flatMap((dx) => [-6, 0, 6].flatMap((dz) => [...(cells.get(key(x + dx, z + dz)) ?? [])])));
        const glass = [...near].some((r) => {
          const L = Math.hypot(r[2] - r[0], r[3] - r[1]), ux = (r[2] - r[0]) / L, uz = (r[3] - r[1]) / L;
          const u = (x - r[0]) * ux + (z - r[1]) * uz, d = (x - r[0]) * uz - (z - r[1]) * ux;
          return u > -0.65 && u < L + 0.65 && Math.abs(d) < 0.5 && uz * nx - ux * nz > 0.9 && y < r[6];
        });
        const bare = HAND.plain.some(({ l: [x0, z0, x1, z1] }) => {
          const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, u = (x - x0) * ux + (z - z0) * uz;
          return u > 0 && u < L && Math.abs((x - x0) * uz - (z - z0) * ux) < 0.6;
        });
        if (glass || bare) { s.doorsOnGlass++; continue; }
        // the walls step cuts light wells and sunken yards into the ground the house was built on: up to 1 m the door goes down
        // with it, above a deeper one there is none, nor where the ground came up to its middle (w19)
        const g = Math.max(...[-0.5, 0, 0.5].map((u) => hf.getHeight(x + nx * 0.5 + tx * u, z + nz * 0.5 + tz * u)));
        if (g - y > 0.8) { s.doorsBuried++; continue; }
        if (y - g > 0.3) {
          if (y - g > 1 || [-0.4, 0, 0.4].some((u) => front(x + tx * u * w, g + 0.4, z + tz * u * w, nx, nz) === null)) { s.doorsInAir++; continue; }
          y = g - 0.04;
          rec.writeFloatLE(y, 4);
          s.doorsLowered++;
        }
      }
      const at = [-0.4, 0, 0.4].flatMap((u) => (type === 3 ? [0.4, 1.9] : [0]).map((h) => front(x + tx * u * w, y + h, z + tz * u * w, nx, nz)));
      const d = at.map((v) => (v === null || v < 0.03 || v > 0.6 ? 0 : v));      // farther out: a neighbour, a porch
      if (Math.max(...d) > 0.03) {
        if (Math.max(...d) - Math.min(...d) > 0.05) { s[type === 3 ? 'doorsBuried' : 'awningsBuried']++; continue; }
        rec.writeFloatLE(x + nx * (d[0] + 0.01), 0);
        rec.writeFloatLE(z + nz * (d[0] + 0.01), 8);
        s.doorsMoved++;
      }
    }
    keep.push(rec);
  }
  const out = Buffer.concat(keep);
  out.writeUInt32LE(keep.length - 1, 4);
  fs.writeFileSync(file, zlib.gzipSync(out, { level: 9 }));
  console.log(JSON.stringify({ details: n, kept: keep.length - 1, ...s }));
}

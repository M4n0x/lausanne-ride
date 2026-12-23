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
//   style: bit 0 arched bays (Belle Époque / old town stone), bits 1-3 frame colour, bits 4-7 seed
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import assets from '../../src/core/assets.js';
import { Heightfield } from '../../src/core/heightfield.js';
import { parseFootprints, FOOTPRINTS_FILE } from '../../src/world/buildings/colliders.js';
import { pointInRing } from '../../src/physics/collision.js';
import { floorLines } from '../signs/floorlines.mjs';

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
const wayDist = (x, z) => {
  let best = Infinity;
  for (const [ax, az, bx, bz] of wayGrid.get(`${Math.floor(x / WAY_CELL)},${Math.floor(z / WAY_CELL)}`) || []) {
    const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1e-9)));
    best = Math.min(best, Math.hypot(ax + ex * t - x, az + ez * t - z));
  }
  return best;
};

const recs = [];
const stats = { in: src.length, out: 0, flipped: 0, arched: 0, short: 0, noRing: 0, offWall: 0, underSill: 0, upFloor: 0, onWall: 0, trimmed: 0, uncovered: 0, offStreet: 0 };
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
  // more than 0.8 m over the sill, or there is no way within 20 m at all
  if (Math.min(wayDist(x0, z0), wayDist(mx, mz), wayDist(x1, z1)) > 9) {
    const s = inside ? -1 : 1, g0 = hf.getHeight(mx + nx * s, mz + nz * s);
    const bank = Math.max(...[3, 5, 7].map((d) => hf.getHeight(mx + nx * s * d, mz + nz * s * d))) - g0;
    if (bank > 0.8 || Math.min(wayDist(x0, z0), wayDist(mx, mz), wayDist(x1, z1)) > 20) { stats.offStreet++; console.log('off street', f.building, f.name, bank.toFixed(1)); continue; }
  }
  cand.push({ f, x0, z0, x1, z1, mx, mz });
}
// pass 2: only along the part of the segment the rendered wall really backs (floorlines cov): no glass past a wall
// corner or over a gap of the LOD2 facade (QA w12 flon-27: a panel standing out at right angles onto the street)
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
  if (ytop - ground < 1.9) { stats.short++; continue; }
  const [era, gklas, ashlar] = eras[String(f.building)] || [0, 0, 0];
  const h = hash(`${f.building}:${f.name}:${Math.round(mx)},${Math.round(mz)}`);
  const arched = (era === ERA_BELLE || (era === ERA_OLD && ashlar)) && ytop - ground > 3.0 && (h & 7) < 6;
  if (arched) stats.arched++;
  const frame = (h >> 4) & 7;
  const style = (arched ? 1 : 0) | (frame << 1) | (((h >> 8) & 15) << 4);
  recs.push([x0, z0, x1, z1, yb0, yb1, ytop, TYPE[f.type] ?? KIND[f.type] ?? KIND[f.kind] ?? 6, style, Math.min(65535, f.building + 1)]);
}
const buf = Buffer.alloc(8 + recs.length * 32);
buf.write('CMS1', 0, 'ascii');
buf.writeUInt32LE(recs.length, 4);
recs.forEach((r, i) => {
  const o = 8 + i * 32;
  for (let k = 0; k < 7; k++) buf.writeFloatLE(r[k], o + 4 * k);
  buf.writeUInt8(r[7], o + 28); buf.writeUInt8(r[8], o + 29); buf.writeUInt16LE(r[9], o + 30);
});
fs.writeFileSync(OUT, zlib.gzipSync(buf, { level: 9 }));
stats.out = recs.length;
console.log(JSON.stringify({ ...stats, bytes: fs.statSync(OUT).size }));

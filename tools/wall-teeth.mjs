// How much of the ground in front of the retaining walls stands above the wall's foot (the "saw teeth")?
// Usage: node tools/wall-teeth.mjs [--raw] [--json out.json]     (--raw: the baked grid without the wall cuts)
//
// Every 0.5 m along every wall (tunnel portals, barrels and stairwell guards aside), the ground is sampled
// 0.2 … 2 m in front of the face, on the low side. A sample is a tooth when it stands more than TOL above the
// wall's foot. Not counted: samples behind another wall or inside a building, and roads that really climb
// along the wall: the sample is on a way's surface (w18: or on its pavement; the walls stand right behind those)
// and level with that way's own centre line. Nor walls that are
// wholly under the ground on both sides (roof parks), terraces (ground held up by a lower wall in front) and
// samples inside another wall's body.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Heightfield } from '../src/core/heightfield.js';
import { loadBinary, loadJSON } from '../src/core/assets.js';
import { parseWalls, WALLS_FILE } from '../src/world/walls/format.js';
import { parseFootprints, FOOTPRINTS_FILE } from '../src/world/buildings/colliders.js';
import { sectionOf } from '../src/world/roads/edges.js';

export const TOL = 0.4, STEP = 0.5, OFFSETS = [0.2, 0.4, 0.7, 1.0, 1.3, 1.6, 2.0];
const BURIED = 0.4; // the data's base is this far under the ground at the foot (pipeline/walls/build.py)
const CELL = 8;

/** Segments hashed on an 8 m grid. */
function hash() {
  const m = new Map();
  return {
    add(x0, z0, x1, z1, r, v) {
      for (let i = Math.floor((Math.min(x0, x1) - r) / CELL); i <= Math.floor((Math.max(x0, x1) + r) / CELL); i++)
        for (let j = Math.floor((Math.min(z0, z1) - r) / CELL); j <= Math.floor((Math.max(z0, z1) + r) / CELL); j++) {
          const k = i * 65536 + j; const l = m.get(k); if (l) l.push(v); else m.set(k, [v]);
        }
    },
    at: (x, z) => m.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL)) ?? [],
  };
}

const crosses = (ax, az, bx, bz, cx, cz, dx, dz) => {
  const o = (px, pz, qx, qz, rx, rz) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px);
  return o(ax, az, bx, bz, cx, cz) * o(ax, az, bx, bz, dx, dz) < 0 && o(cx, cz, dx, dz, ax, az) * o(cx, cz, dx, dz, bx, bz) < 0;
};

export async function loadScene() {
  const json = await loadJSON(WALLS_FILE);
  const walls = parseWalls(json);
  return { walls, ways: (await loadJSON('roads/roads.json')).ways, footprints: parseFootprints(await loadBinary(FOOTPRINTS_FILE)) };
}

/** → { length, teeth, high (m of wall), worst: [{x, z, wall, rise}], hist } */
export function measureTeeth(hf, { walls, ways, footprints }) {
  const W = hash(), R = hash(), B = hash();
  walls.forEach((w, n) => {
    if (w.kind === 'barrel') return;
    for (let k = 0; k + 1 < w.pts.length; k++) W.add(w.pts[k].x, w.pts[k].z, w.pts[k + 1].x, w.pts[k + 1].z, 4.5, [w.pts[k], w.pts[k + 1], n]);
  });
  for (const w of ways) {
    if (w.bridge || w.tunnel || w.ys) continue;
    const c = sectionOf(w), most = Math.max(c.widest + Math.max(0, ...c.pl, ...c.pr), 0.6);
    for (let k = 0, s = 0; k + 3 < w.pts.length; k += 2) {
      const g = w.pts.slice(k, k + 4);
      R.add(...g, most, [...g, s, c]);
      s += Math.hypot(g[2] - g[0], g[3] - g[1]);
    }
  }
  for (const f of footprints) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let k = 0; k < f.ring.length; k += 2) { x0 = Math.min(x0, f.ring[k]); x1 = Math.max(x1, f.ring[k]); z0 = Math.min(z0, f.ring[k + 1]); z1 = Math.max(z1, f.ring[k + 1]); }
    B.add(x0, z0, x1, z1, 0, f.ring);
  }
  const inBuilding = (x, z) => B.at(x, z).some((r) => {
    let c = false;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
      if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c;
    return c;
  });
  const onRoad = (x, z, y) => R.at(x, z).some(([ax, az, bx, bz, s, c]) => {
    const dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    const px = ax + dx * t, pz = az + dz * t, at = s + t * Math.hypot(dx, dz), side = (z - az) * dx - (x - ax) * dz > 0 ? 1 : -1;
    const hw = Math.max(c.kerb(at, side) + c.pavement(at, side), 0.6);
    return Math.hypot(x - px, z - pz) <= hw && Math.abs(hf.getHeight(px, pz) - y) <= TOL;
  });
  /** Is (x, z) in another wall's body, or on the ground another wall holds up (within 4.5 m behind it)? */
  const heldBy = (x, z, own, y) => W.at(x, z).some(([a, b, n]) => {
    if (n === own) return false;
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), t = ((x - a.x) * dx + (z - a.z) * dz) / (L * L);
    if (t < 0 || t > 1) return false;
    const d = (-(x - a.x) * dz + (z - a.z) * dx) / L * walls[n].side;
    return d <= 0 && d > -4.5 && (d > -0.56 || y <= a.yt + (b.yt - a.yt) * t + 0.05);
  });
  const out = { length: 0, buried: 0, teeth: 0, high: 0, worst: [], perWall: new Map() };
  walls.forEach((w, n) => {
    if (w.kind === 'portal' || w.kind === 'barrel' || w.guard) return;
    for (let k = 0; k + 1 < w.pts.length; k++) {
      const a = w.pts[k], b = w.pts[k + 1], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
      const nx = (-dz / L) * w.side, nz = (dx / L) * w.side, m = Math.max(1, Math.round(L / STEP));
      for (let s = 0; s < m; s++) {
        const t = (s + 0.5) / m, x = a.x + dx * t, z = a.z + dz * t, foot = Math.max(a.yb + (b.yb - a.yb) * t + BURIED, hf.lakeLevel), top = a.yt + (b.yt - a.yt) * t;
        if (!hf.contains(x - 3, z - 3) || !hf.contains(x + 3, z + 3)) continue; // off the map
        if (hf.getHeight(x + nx * 3, z + nz * 3) > top && hf.getHeight(x - nx * 3, z - nz * 3) > top) { out.buried += L / m; continue; }
        let rise = 0;
        for (const o of OFFSETS) {
          const px = x + nx * o, pz = z + nz * o;
          if (W.at(px, pz).some(([c, d]) => crosses(x + nx * 0.02, z + nz * 0.02, px, pz, c.x, c.z, d.x, d.z))) break;
          if (inBuilding(px, pz)) break;
          const other = heldBy(px, pz, n, hf.getHeight(px, pz));
          if (other) continue;
          const y = hf.getHeight(px, pz);
          if (y - foot > Math.max(TOL, rise) && !onRoad(px, pz, y)) rise = y - foot;
        }
        out.length += L / m;
        if (rise > TOL) { out.teeth += L / m; out.worst.push({ x: +x.toFixed(1), z: +z.toFixed(1), wall: n, kind: w.kind, rise: +rise.toFixed(2) }); out.perWall.set(n, (out.perWall.get(n) ?? 0) + L / m); }
        if (rise > 1) out.high += L / m;
      }
    }
  });
  out.worst.sort((p, q) => q.rise - p.rise);
  return out;
}

/** The worst places, at least 25 m apart. */
export function places(worst, count = 10) {
  const top = [];
  for (const p of worst) { if (top.every((q) => Math.hypot(p.x - q.x, p.z - q.z) > 25)) top.push(p); if (top.length === count) break; }
  return top;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const hf = await Heightfield.load('terrain/', { cuts: !process.argv.includes('--raw') });
  const r = measureTeeth(hf, await loadScene());
  console.log(`${r.length.toFixed(0)} m of wall; ground > ${TOL} m above the foot: ${r.teeth.toFixed(0)} m (${((100 * r.teeth) / r.length).toFixed(1)} %), > 1 m: ${r.high.toFixed(0)} m`);
  console.table(places(r.worst));
  const j = process.argv.indexOf('--json');
  if (j > 0) fs.writeFileSync(process.argv[j + 1], JSON.stringify({ length: r.length, teeth: r.teeth, high: r.high, perWall: Object.fromEntries(r.perWall), worst: r.worst }, null, 1));
}

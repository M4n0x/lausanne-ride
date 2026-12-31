#!/usr/bin/env node
// Paths against the drawn buildings: walks every rideable way 1.2 m above its surface and compares the walls that are
// drawn (public/data/buildings/buildings.bin.gz) with the walls that hold the bike (the collision world).
//
//   node tools/ghost-walls.mjs [--json out.json] [--all]
//
//   ghost      a drawn wall across the way and nothing that holds the bike: it rides through
//   shut       a drawn wall across the way that holds the bike (a door, the end of a path): listed with --all
//   invisible  a building collider across the way and no drawn wall near: it stops in front of nothing
//
// Ways in tunnels without a floor of their own (no deck heights, no barrel in walls.json.gz) are not ridden and are left out,
// so are the buildings that a hero or metro model draws instead (REPLACED). test/passages.test.js keeps the list short.
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { MeshoptDecoder } from 'meshoptimizer';
import { loadWorld } from '../src/robot/load-world.js';
import { hiddenParts } from '../src/world/hero-palud/index.js';
import { partsById, triangleInRings } from '../src/world/buildings/hide.js';

const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'data');
const EYE = 1.2;          // m over the surface: the height that is looked at
const NEAR = 1.2;         // m along the way between a drawn wall and the collider that belongs to it
const FAR = 1.2;          // m: a collider with no drawn wall this near is invisible
const CELL = 4;
const read = (p) => { const b = fs.readFileSync(path.join(DATA, p)); return b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b; };
const json = (p) => JSON.parse(read(p).toString());

/** Buildings that are not drawn by the buildings layer at run time (ctx.hiddenBuildings after a visit to every hero). */
export const REPLACED = new Set([472, 621, 688, 722, 750, 770, 780, 784, 786, 792, 797, 802, 824, 834, 841, 856, 874, 901, 918, 919, 1011, 1070,
  1075, 1131, 1216, 1347, 1359, 1495, 1670, 1760, 2540, 2610, 2640, 2652, 2656, 2659, 2670, 2692, 2752, 2778, 2779, 2796, 2800, 3139]);
const SKIP = new Set(['elevator', 'platform', 'corridor', 'bus_stop']);

const cells = (grid, x0, z0, x1, z1, f) => {
  for (let i = Math.floor(Math.min(x0, x1) / CELL); i <= Math.floor(Math.max(x0, x1) / CELL); i++)
    for (let j = Math.floor(Math.min(z0, z1) / CELL); j <= Math.floor(Math.max(z0, z1) / CELL); j++) f(i * 100003 + j);
};
const put = (grid, k, v) => { const b = grid.get(k); if (b) b.push(v); else grid.set(k, [v]); };

/** Near-vertical triangles of the shipped mesh in a grid: [ax, ay, az, bx, ... cz, building id, highest y, taken away by a model]. */
export async function drawnWalls() {
  await MeshoptDecoder.ready;
  const buf = read('buildings/buildings.bin.gz'), hl = buf.readUInt32LE(4), head = JSON.parse(buf.subarray(8, 8 + hl)), grid = new Map();
  const parts = partsById(hiddenParts(json('hero-palud/palud.json'))) ?? new Map(); // walls that a model takes away: no ghosts (the drive under the Tour Edipresse), but the model draws its own near them
  for (const c of head.chunks) {
    const part = (q) => buf.subarray(8 + hl + q[0], 8 + hl + q[0] + q[1]);
    const pos = new Uint16Array(c.verts * 4), idx = c.indexSize === 4 ? new Uint32Array(c.tris * 3) : new Uint16Array(c.tris * 3);
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(pos.buffer), c.verts, 8, part(c.pos));
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), c.tris * 3, c.indexSize, part(c.idx));
    const own = new Int32Array(c.tris).fill(-1);
    for (const [id, a, n] of c.bld) own.fill(id, a, a + n);
    for (let t = 0; t < c.tris; t++) {
      const T = [];
      for (let k = 0; k < 3; k++) for (let q = 0; q < 3; q++) T.push(c.origin[q] + pos[4 * idx[3 * t + k] + q] * c.scale);
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = T, ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
      if (l < 1e-6 || Math.abs(ny) > 0.3 * l) continue;
      T.push(own[t], Math.max(ay, by, cy), parts.has(own[t]) && triangleInRings(...T, parts.get(own[t])));
      cells(grid, Math.min(ax, bx, cx), Math.min(az, bz, cz), Math.max(ax, bx, cx), Math.max(az, bz, cz), (k) => put(grid, k, T));
    }
  }
  return grid;
}

/** All triangles of one building of the shipped mesh, [ax, ay, az, bx, ... cz], without those a model takes away. */
export async function drawnTriangles(id) {
  await MeshoptDecoder.ready;
  const buf = read('buildings/buildings.bin.gz'), hl = buf.readUInt32LE(4), head = JSON.parse(buf.subarray(8, 8 + hl)), rings = partsById(hiddenParts(json('hero-palud/palud.json')))?.get(id), out = [];
  for (const c of head.chunks) {
    const mine = c.bld.filter((b) => b[0] === id); if (!mine.length) continue;
    const part = (q) => buf.subarray(8 + hl + q[0], 8 + hl + q[0] + q[1]), pos = new Uint16Array(c.verts * 4), idx = c.indexSize === 4 ? new Uint32Array(c.tris * 3) : new Uint16Array(c.tris * 3);
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(pos.buffer), c.verts, 8, part(c.pos)); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), c.tris * 3, c.indexSize, part(c.idx));
    for (const [, a, n] of mine) for (let t = a; t < a + n; t++) {
      const T = [0, 1, 2].flatMap((k) => [0, 1, 2].map((q) => c.origin[q] + pos[4 * idx[3 * t + k] + q] * c.scale));
      if (!rings || !triangleInRings(...T, rings)) out.push(T);
    }
  }
  return out;
}

/** Where the segment a-b (both [x, y, z]) meets a triangle: the share along it, or -1. */
function meets(a, b, T) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const ex = T[3] - T[0], ey = T[4] - T[1], ez = T[5] - T[2], fx = T[6] - T[0], fy = T[7] - T[1], fz = T[8] - T[2];
  const hx = dy * fz - dz * fy, hy = dz * fx - dx * fz, hz = dx * fy - dy * fx, det = ex * hx + ey * hy + ez * hz;
  if (Math.abs(det) < 1e-9) return -1;
  const sx = a[0] - T[0], sy = a[1] - T[1], sz = a[2] - T[2], u = (sx * hx + sy * hy + sz * hz) / det;
  if (u < 0 || u > 1) return -1;
  const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, v = (dx * qx + dy * qy + dz * qz) / det;
  if (v < 0 || u + v > 1) return -1;
  const t = (fx * qx + fy * qy + fz * qz) / det;
  return t >= 0 && t <= 1 ? t : -1;
}
function crosses(ax, az, bx, bz, w) {
  const dx = bx - ax, dz = bz - az, ex = w.x1 - w.x0, ez = w.z1 - w.z0, det = dx * ez - dz * ex;
  if (Math.abs(det) < 1e-9) return -1;
  const t = ((w.x0 - ax) * ez - (w.z0 - az) * ex) / det, u = ((w.x0 - ax) * dz - (w.z0 - az) * dx) / det;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : -1;
}

/** Distance in plan from (x, z) to the drawn walls at height y, up to FAR. */
export function wallNear(grid, x, y, z) {
  let best = Infinity;
  cells(grid, x - FAR, z - FAR, x + FAR, z + FAR, (k) => {
    for (const T of grid.get(k) || []) {
      const c = [];
      for (const [i, j] of [[0, 3], [3, 6], [6, 0]]) if ((T[i + 1] - y) * (T[j + 1] - y) < 0) {
        const t = (y - T[i + 1]) / (T[j + 1] - T[i + 1]);
        c.push(T[i] + (T[j] - T[i]) * t, T[i + 2] + (T[j + 2] - T[i + 2]) * t);
      }
      if (c.length < 4) continue;
      const ex = c[2] - c[0], ez = c[3] - c[1], t = Math.max(0, Math.min(1, ((x - c[0]) * ex + (z - c[1]) * ez) / (ex * ex + ez * ez || 1e-9)));
      best = Math.min(best, Math.hypot(c[0] + ex * t - x, c[1] + ez * t - z));
    }
  });
  return best;
}

/** { ghost, shut, invisible, ways }: lists of { way, kind, name, b, x, y, z }, one entry per way, building and place. */
export async function ghostWalls() {
  const [grid, { world, roads, heightfield }] = await Promise.all([drawnWalls(), loadWorld()]);
  const barrels = new Set(json('walls/walls.json.gz').walls.filter((w) => w.k === 'barrel').map((w) => w.id));
  const solid = new Map();
  for (const w of world.walls) if (!world._gone.has(w.id)) cells(solid, w.x0, w.z0, w.x1, w.z1, (k) => put(solid, k, w));
  const roofs = new Set(json('buildings/roofways.json').decks.map((d) => d.way));   // paths on a roof: seen from above
  const out = { ghost: [], shut: [], invisible: [], ways: 0 };
  for (const w of roads.ways) {
    if (w.indoor || w.area || SKIP.has(w.kind) || (w.tunnel && !w.ys && !barrels.has(w.id))) continue;
    out.ways++;
    const drawn = [], held = [], P = [], r = {};
    let s = 0;
    for (let i = 0; i + 3 < w.pts.length; i += 2) {
      const [ax, az, bx, bz] = w.pts.slice(i, i + 4), L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L));
      for (let k = i ? 1 : 0; k <= n; k++) {
        const f = k / n, x = ax + (bx - ax) * f, z = az + (bz - az) * f;
        const deck = w.ys ? w.ys[i / 2] + (w.ys[i / 2 + 1] - w.ys[i / 2]) * f : null;
        world.groundAt(x, z, deck ?? (roofs.has(w.id) ? 1e4 : heightfield.getHeight(x, z)) + 0.3, r);
        P.push([x, deck ?? r.y ?? heightfield.getHeight(x, z), z, s + L * f]);
      }
      s += L;
    }
    for (let i = 0; i + 1 < P.length; i++) {
      const a = [P[i][0], P[i][1] + EYE, P[i][2]], b = [P[i + 1][0], P[i + 1][1] + EYE, P[i + 1][2]], d = P[i + 1][3] - P[i][3], seen = new Set();
      const at = (t) => ({ s: P[i][3] + d * t, x: a[0] + (b[0] - a[0]) * t, y: a[1] - EYE + (b[1] - a[1]) * t, z: a[2] + (b[2] - a[2]) * t });
      cells(grid, a[0], a[2], b[0], b[2], (k) => {
        for (const T of grid.get(k) || []) {
          if (seen.has(T)) continue;
          seen.add(T);
          const t = meets(a, b, T);
          if (t >= 0) drawn.push({ ...at(t), b: T[9], gone: T[11] });
        }
        for (const c of solid.get(k) || []) {
          if (seen.has(c)) continue;
          seen.add(c);
          const t = crosses(a[0], a[2], b[0], b[2], c);
          if (t < 0) continue;
          const q = at(t);
          if (c.yMin < q.y + EYE && c.yMax > q.y + 0.4) held.push({ ...q, b: /^building:\d+$/.test(c.id) ? Number(c.id.slice(9)) : null, seam: [-0.3, 0.3].every((m) => world.insideSolid(q.x + ((b[0] - a[0]) / d) * m, q.z + ((b[2] - a[2]) / d) * m, q.y + 0.4)) });
        }
      });
    }
    const add = (list, q) => {
      if (REPLACED.has(q.b) || list.some((o) => o.way === w.id && o.b === q.b && Math.abs(o.s - q.s) < 1.5)) return;
      list.push({ way: w.id, kind: w.kind, name: w.name, b: q.b, x: +q.x.toFixed(1), y: +q.y.toFixed(1), z: +q.z.toFixed(1), s: q.s });
    };
    for (const q of drawn) {
      const stop = held.some((c) => Math.abs(c.s - q.s) < NEAR) || world.insideSolid(q.x, q.z, q.y + 0.4);     // (inside a block: nobody gets there)
      if (stop || !q.gone) add(stop ? out.shut : out.ghost, q);
    }
    for (const c of held) if (c.b !== null && !c.seam && wallNear(grid, c.x, c.y + EYE, c.z) > FAR) add(out.invisible, c); // (a seam: between two blocks of a house, nobody gets there)
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), r = await ghostWalls();
  console.log(`${r.ways} ways: ${r.ghost.length} ghost walls, ${r.invisible.length} invisible walls, ${r.shut.length} shut by a drawn wall`);
  for (const k of ['ghost', 'invisible', ...(args.includes('--all') ? ['shut'] : [])])
    for (const q of r[k]) console.log(`  ${k.padEnd(9)} ${`${q.b}/${q.way}`.padEnd(17)} ${q.kind.padEnd(12)} (${q.x}, ${q.y}, ${q.z}) ${q.name || ''}`);
  const o = args.indexOf('--json');
  if (o >= 0) fs.writeFileSync(args[o + 1], JSON.stringify(r));
}

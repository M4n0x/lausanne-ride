#!/usr/bin/env node
// Houses one can ride through: walls the buildings layer draws in the height of a rider (0.9 m over the ground before them) at which nothing stops one.
//
//   node tools/ride-through.mjs [--top 30]      about 15 s
//
// The colliders of the houses are rings round their outlines (pipeline/buildings/README.md, "Colliders"). A house without a ring (the pavilion on an underground car
// park) or a part that stands out of its ring lets a rider through its wall. pipeline/buildings/holds.mjs closes such places with walls of their own.
// Walls inside a ring do not count (nobody comes there), nor those a hand-made model has replaced. test/holds.test.js keeps the number.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBuildings } from '../pipeline/signs/floorlines.mjs';

export const STEP = 0.5, BAND = 0.9, BODY = 0.3;   // m: from one place to the next along a wall; how high it is looked at; half a rider

/**
 * Every drawn wall in the height of a rider: [{ id, d: [dx, dz] along it, n: [nx, nz] outwards, at: [[x, z, ground, foot, top, half], …] }], one for each piece of wall in
 * one plane: places in a row along it, `half` the half of the piece each stands for (a post has one place, a wall one every STEP m or so).
 */
export async function lowWalls(ground) {
  const { byId, chunks, decode } = await loadBuildings(), out = [];
  for (const [id, runs] of byId) {
    const planes = new Map();
    for (const [i, t0, n] of runs) {
      const { pos, idx, o, s } = decode(chunks[i]), P = (v) => [o[0] + pos[4 * v] * s, o[1] + pos[4 * v + 1] * s, o[2] + pos[4 * v + 2] * s];
      for (let t = t0; t < t0 + n; t++) {
        const a = P(idx[3 * t]), b = P(idx[3 * t + 1]), c = P(idx[3 * t + 2]), e = b.map((v, k) => v - a[k]), f = c.map((v, k) => v - a[k]);
        const nx = e[1] * f[2] - e[2] * f[1], ny = e[2] * f[0] - e[0] * f[2], nz = e[0] * f[1] - e[1] * f[0], l = Math.hypot(nx, ny, nz), h = Math.hypot(nx, nz);
        if (l < 1e-3 || Math.abs(ny) / l > 0.3) continue;
        const N = [nx / h, nz / h], key = `${Math.round(Math.atan2(N[1], N[0]) * 40)}|${Math.round((a[0] * N[0] + a[2] * N[1]) * 5)}`;
        const Q = planes.get(key) ?? planes.set(key, { N, D: [N[1], -N[0]], off: a[0] * N[0] + a[2] * N[1], tris: [] }).get(key), T = [a, b, c].map((p) => [p[0] * Q.D[0] + p[2] * Q.D[1], p[1]]);
        Q.tris.push({ T, u0: Math.min(T[0][0], T[1][0], T[2][0]), u1: Math.max(T[0][0], T[1][0], T[2][0]) });
      }
    }
    for (const { N, D, off, tris } of planes.values()) {
      tris.sort((a, b) => a.u0 - b.u0);
      for (let i = 0; i < tris.length;) {
        let j = i, end = tris[i].u1; while (j + 1 < tris.length && tris[j + 1].u0 < end + 0.02) end = Math.max(end, tris[++j].u1);
        const piece = tris.slice(i, j + 1), u0 = piece[0].u0, n = Math.max(1, Math.round((end - u0) / STEP)), half = (end - u0) / n / 2; i = j + 1;
        let at = [];
        for (let k = 0; k <= n; k++) {
          const u = u0 + (2 * k + 1) * half, x = D[0] * u + N[0] * off, z = D[1] * u + N[1] * off, g = k < n ? ground(x + N[0] * 0.4, z + N[1] * 0.4) : 0, y = g + BAND, S = [];
          if (k < n) for (const { T, u0: a, u1: b } of piece) {
            if (a > u || b < u) continue;
            let lo = Infinity, hi = -Infinity;
            for (let c = 0; c < 3; c++) { const p = T[c], q = T[(c + 1) % 3], w = (u - p[0]) / (q[0] - p[0] || 1e-9); if (w >= 0 && w <= 1) { const v = p[1] + (q[1] - p[1]) * w; lo = Math.min(lo, v); hi = Math.max(hi, v); } }
            if (hi > lo) S.push([lo, hi]);
          }
          let foot = Infinity, top = -Infinity; S.sort((a, b) => a[0] - b[0]);
          for (const [lo, hi] of S) if (lo <= top + 0.05) top = Math.max(top, hi); else if (top < y) { foot = lo; top = hi; }
          if (foot <= y && top >= y) at.push([x, z, g, foot, top, half]); else if (at.length) { out.push({ id, d: D, n: N, at }); at = []; }
        }
      }
    }
  }
  return out;
}

/** Is a rider who goes at a wall at p = [x, z, ground] stopped before he has passed it? null: nobody can stand before it (another house, a wall of rock), or he goes
 *  into a subway there, where only its own walls count. */
export function stops(world, [x, z, g], n) {
  const A = [x + n[0] * 0.55, z + n[1] * 0.55];
  if (world.insideSolid(...A, g + 0.2) || [0.55, 0, -0.3].some((t) => world.inOwn(x + n[0] * t, z + n[1] * t, g))) return null;
  for (const t of [0.5, 0.35, 0.2, 0.05, -0.1, -0.25, -0.4, -0.55]) if (world.collide(x + n[0] * t, z + n[1] * t, BODY, g, {}).hit) return true;
  return false;
}

/** The pieces of wall at which nothing stops a rider: [{ id, d, n, at }], as in lowWalls(). gone(id, place, normal): is this wall not drawn at all? */
export function holes(walls, world, gone = () => false) {
  const out = [];
  for (const w of walls) {
    let run = null;
    for (const p of w.at) if (gone(w.id, p, w.n) || stops(world, p, w.n) !== false) run = null; else if (run) run.at.push(p); else out.push(run = { id: w.id, d: w.d, n: w.n, at: [p] });
  }
  return out;
}
export const metres = (h) => h.at.reduce((s, p) => s + 2 * p[5], 0);

const BEHIND = 0.2;   // m: a wall on the edge of a hidden part goes with it (triangleInRings, buildings/hide.js)
/** What the game does not draw of the houses: (id, place, normal) → true. Blocks and parts a hand-made model replaces, the stations of the metro, the works of the Sagrave,
 *  the houses at the Boulevard de Grancy, and what stood in the mouth of a subway or of a car park. */
export async function replaced(hf) {
  const of = (p) => import(`../src/world/${p}`), { heroes } = await import('./leftovers.mjs'), { assets } = await import('../src/core/assets.js'), { isHiddenAt, partsById } = await of('buildings/hide.js');
  const G = await of('heroes/grancy.js'), { binHouses } = await of('sagrave/index.js'), { loadHouseRooms } = await of('subways/openings.js'), { FOOTPRINTS_FILE, parseFootprints } = await of('buildings/colliders.js');
  const H = await heroes(hf), metro = await assets.loadJSON('metro/metro.json'), parts = partsById([...H.parts, G.HIDDEN]), rooms = await loadHouseRooms(assets);
  const hidden = new Set([...H.hidden, G.HOUSE.building, ...binHouses(parseFootprints(await assets.loadBinary(FOOTPRINTS_FILE))), ...[...metro.entrances, ...metro.stairwells].flatMap((e) => e.hide ?? [])]);
  const inRoom = (x, y, z) => rooms.some(({ planes }) => planes.every(([a, h, c, d]) => a * x + h * y + c * z + d < 0));
  return (id, [x, z, g], [nx, nz]) => isHiddenAt(id, x, z, hidden, parts) || isHiddenAt(id, x - nx * BEHIND, z - nz * BEHIND, hidden, parts) || inRoom(x, g + BAND, z);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { loadWorld } = await import('../src/robot/load-world.js'), { world, heightfield: hf } = await loadWorld(), i = process.argv.indexOf('--top');
  const list = holes(await lowWalls((x, z) => hf.getHeight(x, z)), world, await replaced(hf)), by = new Map();
  for (const h of list) { const q = by.get(h.id) ?? by.set(h.id, { m: 0, at: h.at[0] }).get(h.id); q.m += metres(h); }
  console.log(`${list.length} walls, ${list.reduce((s, h) => s + metres(h), 0).toFixed(0)} m, of ${by.size} houses let a rider through`);
  for (const [id, q] of [...by].sort((a, b) => b[1].m - a[1].m).slice(0, i > 0 ? +process.argv[i + 1] : 30)) console.log(`${q.m.toFixed(1).padStart(7)} m  house ${id} (${q.at[0].toFixed(1)}, ${q.at[1].toFixed(1)})`);
}

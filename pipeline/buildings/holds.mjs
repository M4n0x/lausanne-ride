#!/usr/bin/env node
// Walls of their own for what is drawn of a house in the height of a rider and lies outside the rings of footprints.bin.gz: the pavilion on an underground car park, the
// posts of a canopy, a part that stands out of the outline on the map.
//
//   node pipeline/buildings/holds.mjs [--dry]      after the houses, their colliders and the hand-made models; about 15 s
//
// tools/ride-through.mjs finds the places, in a world that has only the houses, without those whose collider a model has taken away (what is left of them is drawn, and holds nobody).
// → `holds` in public/data/buildings/roofways.json: [[house, x0, z0 (cm), dx, dz (cm), foot, height (dm)], …], sorted by house,
// read by src/world/buildings/colliders.js. On the middle of a way too (w31: the laser has nearly all of them: a front right beside its line, the posts of a canopy, a step at the end of a lane), unless
// the wall would close the way, or the way is a bridge: a fault of the drawing then, the list at the end. test/holds.test.js.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pieces, edgeGap } from '../../src/world/roads/edges.js';

const FILE = fileURLToPath(new URL('../../public/data/buildings/roofways.json', import.meta.url)), CELL = 20;

/** The ways at the level of the ground, by cells. */
export function ways(roads) {
  const grid = new Map();
  for (const w of roads.ways) {
    if (w.tunnel || w.area) continue;
    for (const [i, p] of pieces(w).entries()) {
      const s = { ...p, id: w.id, deck: w.bridge && w.ys ? Math.min(...w.ys.slice(i, i + 2)) : null }, m = p.half + 1;
      for (let a = Math.floor((Math.min(p.x0, p.x1) - m) / CELL); a <= Math.floor((Math.max(p.x0, p.x1) + m) / CELL); a++) for (let b = Math.floor((Math.min(p.z0, p.z1) - m) / CELL); b <= Math.floor((Math.max(p.z0, p.z1) + m) / CELL); b++) {
        const k = `${a},${b}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(s);
      }
    }
  }
  return grid;
}

/** The way a place [x, z, ground] stands in the way of (its id), or null: on its surface, and less than FREE from its middle. A house at the edge of a square or of a drive
 *  the map gives too wide stands on its surface as well, and does nobody harm there: it stops one like any other. */
export const FREE = 1.4, onWay = (grid, by = 0.1) => ([x, z, g]) => {
  for (const s of grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) {
    const gap = edgeGap(s, x, z); if ((s.deck == null || s.deck - g < 2.2) && gap < by && gap + s.half < FREE) return s.id;
  }
  return null;
};

const GRID = 0.15, ROOM = 7, CLIMB = 0.2, PAST = 2.5;   // m: step of the search, how far round the place it goes, a step a rider takes, how far before and behind the wall he stands
/** Does a rider get from a to b ([x, z]) on the ground, round what stands there? */
export function passable(world, ground, a, b) {
  const free = (x, z) => !world.collide(x, z, 0.3, ground(x, z), {}).hit; if (!free(...a) || !free(...b)) return false;
  const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], cell = (p) => p.map((v, k) => Math.round((v - c[k]) / GRID)), to = cell(b), n = Math.ceil(ROOM / GRID), seen = new Set(), next = [cell(a)];
  for (const [i, j] of next) {
    if (Math.abs(i - to[0]) < 2 && Math.abs(j - to[1]) < 2) return true;
    const y = ground(c[0] + i * GRID, c[1] + j * GRID);
    for (const [p, q] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      const k = p * 4096 + q; if (Math.abs(p) > n || Math.abs(q) > n || seen.has(k)) continue; seen.add(k);
      const x = c[0] + p * GRID, z = c[1] + q * GRID; if (Math.abs(ground(x, z) - y) <= CLIMB && free(x, z)) next.push([p, q]);
    }
  }
  return false;
}
/** Height of the deck of a bridge or ramp beside the place [x, z]; at its foot it lies on the ground (less than FLAT over it), and a wall there stops one as on any way. */
const FLAT = 0.3;
export function deckAt({ pts: p, ys }, [x, z]) {
  let best = [Infinity, ys[0]];
  for (let i = 0; i + 1 < ys.length; i++) { const dx = p[2 * i + 2] - p[2 * i], dz = p[2 * i + 3] - p[2 * i + 1], t = Math.max(0, Math.min(1, ((x - p[2 * i]) * dx + (z - p[2 * i + 1]) * dz) / (dx * dx + dz * dz || 1))), e = Math.hypot(p[2 * i] + dx * t - x, p[2 * i + 1] + dz * t - z); if (e < best[0]) best = [e, ys[i] + (ys[i + 1] - ys[i]) * t]; }
  return best[1];
}
/** The places on a way PAST metres before and behind the places `at` on it. */
function around(w, at) {
  const p = w.pts, S = [0]; for (let i = 0; i + 3 < p.length; i += 2) S.push(S.at(-1) + Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]));
  const point = (s) => { const v = Math.max(0, Math.min(S.at(-1), s)); let i = 0; while (i < S.length - 2 && S[i + 1] < v) i++; const t = (v - S[i]) / (S[i + 1] - S[i] || 1); return [p[2 * i] + (p[2 * i + 2] - p[2 * i]) * t, p[2 * i + 1] + (p[2 * i + 3] - p[2 * i + 1]) * t]; };
  const s = at.map(([x, z]) => { let best = [Infinity, 0]; for (let v = 0; v <= S.at(-1); v += 0.2) { const q = point(v), e = Math.hypot(q[0] - x, q[1] - z); if (e < best[0]) best = [e, v]; } return best[1]; });
  return [point(Math.min(...s) - PAST), point(Math.max(...s) + PAST)];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { assets } = await import('../../src/core/assets.js'), { Heightfield } = await import('../../src/core/heightfield.js'), { CollisionWorld } = await import('../../src/physics/collision.js');
  const { registerColliders } = await import('../../src/world/buildings/colliders.js'), { loadWorld } = await import('../../src/robot/load-world.js'), { BAND, holes, lowWalls, metres, replaced } = await import('../../tools/ride-through.mjs');
  const data = JSON.parse(fs.readFileSync(FILE, 'utf8')); delete data.holds; if (!process.argv.includes('--dry')) fs.writeFileSync(FILE, JSON.stringify(data));   // (the world is made without them)
  const hf = await Heightfield.load(), world = new CollisionWorld(hf); await registerColliders(world, { assets, heightfield: hf });
  for (const id of (await loadWorld()).world._gone) world.removeById(id);
  const roads = await assets.loadJSON('roads/roads.json'), byId = new Map(roads.ways.map((w) => [w.id, w])), on = onWay(ways(roads)), list = holes(await lowWalls((x, z) => hf.getHeight(x, z)), world, await replaced(hf)).sort((a, b) => metres(b) - metres(a)), out = [], across = new Map(), left = [];
  const wall = (h, run) => {
    const [p, q] = [run[0], run.at(-1)], e = (v, s) => [v[0] + h.d[0] * s * v[5], v[1] + h.d[1] * s * v[5]], ends = [e(p, -1), e(q, 1)].flat(), cm = ends.map((v) => Math.round(v * 100)), foot = Math.floor(Math.min(...run.map((v) => v[3])) * 10), top = Math.floor(Math.min(...run.map((v) => v[4])) * 10);
    return [h.id, cm[0], cm[1], cm[2] - cm[0], cm[3] - cm[1], foot, top - foot];
  };
  const stand = ([id, x, z, dx, dz, foot, height], name) => world.addWall(x / 100, z / 100, (x + dx) / 100, (z + dz) / 100, { yMin: foot / 10, yMax: (foot + height) / 10, kind: 'building', id: `${name}:${id}` });
  for (const h of list) {
    // (the first side of a post holds a rider from all sides: what is held by now needs no wall of its own)
    for (const r of holes([h], world)) {
      let run = [];
      const put = (way = null) => {
        if (!run.length) return;
        const w = wall(h, run); if (way == null) { out.push(w); stand(w, 'hold'); } else { const v = byId.get(way), high = !!(v.bridge && v.ys) && run.some((p) => deckAt(v, p) - p[2] > FLAT), k = `${h.id}|${way}|${high}`; (across.get(k) ?? across.set(k, { house: h.id, way, high, walls: [], at: [] }).get(k)).walls.push(w); across.get(k).at.push(...run); }
        run = [];
      };
      let way = null;
      for (const p of r.at) { // (a wall as high as its lowest place: where that is too low for the others a new one begins)
        const w = on(p); if (w !== way || run.some((v) => Math.min(v[4], p[4]) < Math.max(v[2], p[2]) + BAND + 0.1)) put(way);
        way = w; run.push(p); }
      put(way);
    }
  }
  const ground = (x, z) => hf.getHeight(x, z), open = (q) => passable(world, ground, ...around(q.w, q.at));
  for (const q of across.values()) {
    q.w = byId.get(q.way); const bridge = q.high, before = !bridge && open(q); if (!bridge) for (const w of q.walls) stand(w, 'try');
    if (bridge || (before && !open(q))) { world.removeById(`try:${q.house}`); left.push(q); } else { world.removeById(`try:${q.house}`); for (const w of q.walls) { out.push(w); stand(w, 'hold'); } }
  }
  const long = (q) => q.at.reduce((s, p) => s + 2 * p[5], 0);
  data.holds = out.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]); if (!process.argv.includes('--dry')) fs.writeFileSync(FILE, JSON.stringify(data));
  console.log(`holds: ${out.length} walls for ${new Set(out.map((h) => h[0])).size} houses, ${out.reduce((s, h) => s + Math.hypot(h[3], h[4]) / 100, 0).toFixed(0)} m; on ${across.size} ways, on ${left.length} of them left open: ${left.reduce((s, q) => s + long(q), 0).toFixed(0)} m`);
  for (const q of left.sort((a, b) => long(b) - long(a))) console.log(`  house ${q.house} on way ${q.way}: ${long(q).toFixed(1)} m at ${q.at[0][0].toFixed(1)}, ${q.at[0][1].toFixed(1)}`);
}

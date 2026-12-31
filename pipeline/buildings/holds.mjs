#!/usr/bin/env node
// Walls of their own for what is drawn of a house in the height of a rider and lies outside the rings of footprints.bin.gz: the pavilion on an underground car park, the
// posts of a canopy, a part that stands out of the outline on the map.
//
//   node pipeline/buildings/holds.mjs [--dry]      after the houses, their colliders and the hand-made models; about 15 s
//
// tools/ride-through.mjs finds the places, in a world that has only the houses, without those whose collider a model has taken away (what is left of them is drawn, and holds nobody).
// → `holds` in public/data/buildings/roofways.json: [[house, x0, z0 (cm), dx, dz (cm), foot, height (dm)], …], sorted by house,
// read by src/world/buildings/colliders.js. The middle of a way stays free (a drawn wall across a way is a fault of the drawing: the list at the end). test/holds.test.js.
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

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { assets } = await import('../../src/core/assets.js'), { Heightfield } = await import('../../src/core/heightfield.js'), { CollisionWorld } = await import('../../src/physics/collision.js');
  const { registerColliders } = await import('../../src/world/buildings/colliders.js'), { loadWorld } = await import('../../src/robot/load-world.js'), { BAND, holes, lowWalls, metres, replaced } = await import('../../tools/ride-through.mjs');
  const data = JSON.parse(fs.readFileSync(FILE, 'utf8')); delete data.holds; if (!process.argv.includes('--dry')) fs.writeFileSync(FILE, JSON.stringify(data));   // (the world is made without them)
  const hf = await Heightfield.load(), world = new CollisionWorld(hf); await registerColliders(world, { assets, heightfield: hf });
  for (const id of (await loadWorld()).world._gone) world.removeById(id);
  const on = onWay(ways(await assets.loadJSON('roads/roads.json'))), list = holes(await lowWalls((x, z) => hf.getHeight(x, z)), world, await replaced(hf)).sort((a, b) => metres(b) - metres(a)), out = [], left = new Map();
  for (const h of list) {
    // (the first side of a post holds a rider from all sides: what is held by now needs no wall of its own)
    for (const r of holes([h], world)) {
      let run = [];
      const put = () => {
        if (!run.length) return;
        const [p, q] = [run[0], run.at(-1)], e = (v, s) => [v[0] + h.d[0] * s * v[5], v[1] + h.d[1] * s * v[5]], ends = [e(p, -1), e(q, 1)].flat(), cm = ends.map((v) => Math.round(v * 100)), foot = Math.floor(Math.min(...run.map((v) => v[3])) * 10), top = Math.floor(Math.min(...run.map((v) => v[4])) * 10);
        out.push([h.id, cm[0], cm[1], cm[2] - cm[0], cm[3] - cm[1], foot, top - foot]); world.addWall(...cm.map((v) => v / 100), { yMin: foot / 10, yMax: top / 10, kind: 'building', id: `hold:${h.id}` }); run = [];
      };
      for (const p of r.at) { // (a wall as high as its lowest place: where that is too low for the others a new one begins)
        if (run.some((v) => Math.min(v[4], p[4]) < Math.max(v[2], p[2]) + BAND + 0.1)) put();
        const w = on(p); if (w == null) run.push(p); else { put(); const k = `house ${h.id} on way ${w}`, m = left.get(k) ?? left.set(k, [0, p]).get(k); m[0] += 2 * p[5]; } }
      put();
    }
  }
  data.holds = out.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]); if (!process.argv.includes('--dry')) fs.writeFileSync(FILE, JSON.stringify(data));
  console.log(`holds: ${out.length} walls for ${new Set(out.map((h) => h[0])).size} houses, ${out.reduce((s, h) => s + Math.hypot(h[3], h[4]) / 100, 0).toFixed(0)} m; drawn across a way and left open: ${[...left.values()].reduce((s, m) => s + m[0], 0).toFixed(0)} m`);
  for (const [k, [m, p]] of [...left].sort((a, b) => b[1][0] - a[1][0]).slice(0, 25)) console.log(`  ${k}: ${m.toFixed(1)} m at ${p[0].toFixed(1)}, ${p[1].toFixed(1)}`);
}

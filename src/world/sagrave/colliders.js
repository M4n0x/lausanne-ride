// What stops a rider at the gravel works and between the boats on land (w19). The bins are a house of the survey: their walls come with the layer `buildings`.
// The yard is shut all round, so nothing inside it needs a wall of its own; the Quai des Chalands and the Chemin des Pêcheurs stay free. Node-safe. Owner: sagrave.
import { at, WALLS, GATES, FENCES, COLLIDE, ashore } from './plan.js';

import { LAMPS, SIGNS, TABLES, PARAPETS, RAIL, RAIL_H, crest, pr } from './parking.js';

export async function registerColliders(world, { heightfield: hf }) {
  let n = 0; const g = (x, z) => hf.getHeight(x, z);
  const line = (u0, v0, u1, v1, h, kind) => {
    const m = Math.max(1, Math.round(Math.hypot(u1 - u0, v1 - v0) / 12));
    for (let i = 0; i < m; i++) { const a = at(u0 + ((u1 - u0) * i) / m, v0 + ((v1 - v0) * i) / m), b = at(u0 + ((u1 - u0) * (i + 1)) / m, v0 + ((v1 - v0) * (i + 1)) / m); world.addWall(...a, ...b, { yMin: Math.min(g(...a), g(...b)) - 0.8, yMax: Math.max(g(...a), g(...b)) + h, kind, id: 'sagrave' }); n++; }
  };
  for (const [u0, v0, u1, v1] of WALLS) line(u0, v0, u1, v1, 1.6, 'wall');
  for (const q of [...GATES, ...FENCES]) line(q[0], q[1], q[2], q[3], q[4], 'railing');
  for (const b of ashore()) {
    const l = b.len * COLLIDE * 0.8, w = b.w * COLLIDE * 0.8, s = Math.sin(b.rad), c = -Math.cos(b.rad), y = g(b.x, b.z);
    world.addPolygon([[l, w], [l, -w], [-l, -w], [-l, w]].flatMap(([a, q]) => [b.x + a * s - q * c, b.z + a * c + q * s]), { yMin: y - 0.5, yMax: y + b.top, kind: 'prop', id: 'sagrave:boat' }); n++;
  }
  for (const [l, up, kind] of [...PARAPETS.map((q) => [q, 0, 'wall']), [RAIL, RAIL_H, 'railing']]) crest(l).forEach((b, i, c) => {
    if (i) { const a = c[i - 1]; world.addWall(a[0], a[1], b[0], b[1], { yMin: Math.min(a[2], b[2]) + up - 1.4, yMax: Math.max(a[2], b[2]) + up, kind, id: 'sagrave:parapet' }); n++; }
  });
  for (const [q, r, h] of [...LAMPS.map((q) => [q, 0.16, 13]), ...SIGNS.map((q) => [q, 0.08, 3]), ...TABLES.map((q) => [q, 0.8, 0.8])]) { const [x, z] = q[0] < -500 ? q : pr(q[0], q[1]), y = g(x, z); world.addPolygon([[r, 0], [0, r], [-r, 0], [0, -r]].flatMap(([a, b]) => [x + a, z + b]), { yMin: y - 0.5, yMax: y + h, kind: 'prop', id: 'sagrave:mast' }); n++; }
  return { sagrave: n };
}

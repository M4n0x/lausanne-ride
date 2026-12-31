// Street furniture colliders — lamp posts, fountains, shelters, walls and fences. Owner: props agent.
// Node-safe: no three.js, no DOM. Walls/fences are already filtered against road corridors by the pipeline.
import { parseProps, PROPS_FILE, groundStrip, footOf } from './format.js';
import { shelterFloor, shelterSolids } from './shelter-plan.js';
import { PARK, parkSolids } from './parks.js';
import { FOUNTAINS } from './fountains.js';
import { BODY_CLEARANCE } from '../../physics/collision.js';

export async function registerColliders(world, { assets, heightfield }) {
  let data, roads = null;
  try {
    data = parseProps(await assets.loadJSON(PROPS_FILE));
  } catch {
    return { posts: 0, fountains: 0, walls: 0, park: 0, parkRound: 0, parkBlocks: 0, shelters: 0 };
  }
  try { roads = await assets.loadJSON('roads/roads.json'); } catch { /* keep full radii */ }
  const clearance = centrelines(roads);
  const counts = { posts: 0, fountains: 0, walls: 0, park: 0, parkRound: 0, parkBlocks: 0, shelters: 0 };
  const ground = (x, z) => heightfield.getHeight(x, z);

  const post = (x, z, r, h) => {
    if (clearance(x, z) < r + 1.0) return; // never pinch the line riders (and the robot) follow
    const y = ground(x, z);
    world.addCircle(x, z, r, { yMin: y - 0.5, yMax: y + h, kind: 'prop', id: 'props' });
    counts.posts++;
  };
  data.lamps.forEach((l, i) => post(l.x, l.z, data.lampStyle[i] === 3 ? 0.29 : 0.16, 5.5));
  for (const s of data.shelters) {      // back wall, ends, bench, ticket machine: one rides along under the front of the roof
    const y = shelterFloor(s, ground);
    for (const { ring, h } of shelterSolids(s)) { world.addPolygon(ring, { yMin: y - 1, yMax: y + h, kind: 'prop', id: 'shelter' }); counts.shelters++; }
  }
  for (const p of data.bins) post(p.x, p.z, 0.28, 1.1);
  for (const p of data.bollards) post(p.x, p.z, 0.09, 0.9);
  // on the refuges, in the middle of the road: the line of the street runs through many of them, and one rides round (robot/graph.js aside)
  world.refugeposts = data.refugeposts.map((p) => [p.x, p.z]);
  for (const p of data.refugeposts) { const y = ground(p.x, p.z); world.addCircle(p.x, p.z, 0.1, { yMin: y - 0.5, yMax: y + 1.1, kind: 'prop', id: 'props' }); counts.posts++; }
  for (const p of data.signals) post(p.x, p.z, 0.15, 3.6);
  for (const p of data.signs) post(p.x, p.z, 0.08, 2.8);
  for (const p of data.planters) post(p.x, p.z, 0.42, 0.9);
  for (const p of data.tables) post(p.x, p.z, p.umbrella ? 0.8 : 0.75, 1.0);
  for (const p of data.racks) { // row runs along the rack's right-hand axis
    const rx = Math.cos(p.heading), rz = Math.sin(p.heading);
    for (const s of [-0.65, 0.65]) post(p.x + rx * s, p.z + rz * s, 0.6, 1.1);
  }
  for (const p of [...data.peds, ...data.roadsigns]) post(p.x, p.z, 0.08, 2.8);
  for (const p of data.stops) post(p.x, p.z, 0.17, 2.7);
  for (const p of data.postboxes) post(p.x, p.z, 0.28, 1.2);
  for (const p of data.recycling) post(p.x, p.z, 0.95, 1.6);
  for (const p of data.ticketm) post(p.x, p.z, 0.42, 1.8);
  for (const p of data.meters) post(p.x, p.z, 0.22, 1.5);
  for (const p of data.hydrants) post(p.x, p.z, 0.17, 0.9);
  for (const p of data.flags) post(p.x, p.z, 0.12, 8.6);
  for (const f of data.fountains) {
    if (f.style > 3) continue;      // (its outline comes with its model, among the things of the parks)
    const r = Math.min(f.r, clearance(f.x, f.z) - 1.0);
    if (r < 0.2) continue;
    const y = ground(f.x, f.z);
    world.addCircle(f.x, f.z, r, { yMin: y - 1, yMax: y + 1, kind: 'prop', id: 'fountain' });
    counts.fountains++;
  }
  for (const it of data.park) { // (the pipeline keeps them off paths and streets)
    const y = PARK[it.kind].base ?? ground(it.x, it.z);
    for (const { circle, ring, h } of parkSolids(it)) {
      if (h < BODY_CLEARANCE) continue;      // (w20) no higher than a kerb: one rolls over it, uphill too (the steps of the Place Liliane-Bergier)
      const own = !!FOUNTAINS[it.kind], o = { yMin: y - 1, yMax: y + h, kind: 'prop', id: own ? 'fountain' : 'park' };
      if (circle) { world.addCircle(...circle, o); counts[own ? 'fountains' : 'parkRound']++; } else { world.addPolygon(ring, o); counts.parkBlocks++; }
      counts.park++;
    }
  }
  for (const [list, id] of [[data.walls, 'wall'], [data.fences, 'fence']]) {
    for (const s of list) {
      for (const { ax, az, ya, bx, bz, yb } of groundStrip(s.pts, footOf(s, ground)).segments) {
        world.addWall(ax, az, bx, bz, { yMin: Math.min(ya, yb) - 0.5, yMax: Math.max(ya, yb) + s.height, kind: 'wall', id });
        counts.walls++;
      }
    }
  }
  return counts;
}

/** distance from (x, z) to the nearest way centreline (ignores tunnels and square outlines), capped at 12 m. */
export function centrelines(roads) {
  const CELL = 16, grid = new Map();
  for (const w of roads?.ways || []) {
    if (w.tunnel || w.area) continue;
    const p = w.pts;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const s = [p[i], p[i + 1], p[i + 2], p[i + 3]];
      for (let ix = Math.floor((Math.min(s[0], s[2]) - 12) / CELL); ix <= Math.floor((Math.max(s[0], s[2]) + 12) / CELL); ix++) {
        for (let iz = Math.floor((Math.min(s[1], s[3]) - 12) / CELL); iz <= Math.floor((Math.max(s[1], s[3]) + 12) / CELL); iz++) {
          const k = `${ix},${iz}`;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(s);
        }
      }
    }
  }
  return (x, z) => {
    let best = 12;
    for (const [x0, z0, x1, z1] of grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) || []) {
      const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz;
      const t = l2 ? Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / l2)) : 0;
      best = Math.min(best, Math.hypot(x - x0 - dx * t, z - z0 - dz * t));
    }
    return best;
  };
}

// Heroes colliders — owned by the "heroes" agent. Node-safe (no three / DOM).
// - Escaliers du Marché: walls and posts (escaliers.js); the way up is the ground itself (src/world/stairs/pits.js).
// - Cathédrale: buttresses and porches beyond the survey footprint (cathedral.js cathedralSolids()).
// - Fontaine de la Justice: the octagonal basin (the props layer's generic fountain sits inside it).
import { escaliersColliders } from './escaliers.js';
import { parapetPoints, PARAPET_H, PARAPET_HALF } from './parapets.js';
import { cathedralSolids } from './cathedral.js';
import { toWorld } from './cath-kit.js';
import { colombesColliders } from './colombes.js';
import { grancyColliders } from './grancy.js';

export const HEROES_FILE = 'heroes/heroes.json';

export async function registerColliders(world, { assets, heightfield }) {
  grancyColliders(world);
  colombesColliders(world);   // (before the first await: it takes a building's walls out)
  let data;
  try { data = await assets.loadJSON(HEROES_FILE); } catch { return { walls: 0, posts: 0 }; }
  const counts = { walls: 0, posts: 0, ...(data.escaliers ? escaliersColliders(world, data.escaliers, heightfield) : {}), fountains: 0 };
  // the cathedral: what stands outside its survey footprint (building 722 keeps its own walls) — buttresses, the piers
  // and splayed sides of the Portail Montfalcon, the shaft clusters and steps of the painted portal
  if (data.cathedral) {
    counts.cathedral = 0;
    for (const { ring, top } of cathedralSolids()) {
      world.addPolygon(ring.map(([u, v]) => toWorld(u, v)), { yMin: 522, yMax: top, kind: 'building', id: 'cathedral:solid' });
      counts.cathedral++;
    }
  }
  // terrace parapets (cathedral terrace, Esplanade du Château): one wall per segment, terrace-top high
  for (const p of data.parapets ?? []) {
    const P = parapetPoints(p);
    // the drawn stone is 0.54 m thick with the coping (builders.js parapet(): T = 0.22 + 0.05): each segment is a
    // solid strip of that width (+3 cm), not a line on the centre, so the bike can't overlap the visible stone
    // (visual QA oldtown-w12-05) and insideSolid() sees the parapet (push-out after a teleport)
    const W = PARAPET_HALF + 0.03;
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], b = P[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
      if (l < 1e-3) continue;
      const nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
      world.addPolygon([[a.x - nx * W, a.z - nz * W], [b.x - nx * W, b.z - nz * W], [b.x + nx * W, b.z + nz * W], [a.x + nx * W, a.z + nz * W]],
        { yMin: Math.min(a.low, b.low) - 1, yMax: Math.max(a.y, b.y) + PARAPET_H, kind: 'wall', id: 'heroes:parapet' });
    }
    counts.parapets = (counts.parapets ?? 0) + 1;
  }
  for (const f of data.fountains ?? []) {
    const y = heightfield.getHeight(f.x, f.z);
    world.addCircle(f.x, f.z, (f.r + 0.05) * Math.cos(Math.PI / 8), { yMin: y - 1, yMax: y + 1, kind: 'prop', id: `fountain:${f.id}` });
    counts.fountains++;
  }
  return counts;
}

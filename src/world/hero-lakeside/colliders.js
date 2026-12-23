// hero-lakeside colliders (Node-safe: no three.js, no DOM). Owner: hero-lakeside agent.
// The generic footprint colliders of the replaced buildings stay (ARCHITECTURE §5.6). This adds what the models put
// outside them: the Église Anglaise's tall east bay and its deep buttresses (one plan polygon + boxes), and in the
// Parc Olympique the eight free-standing columns, the flame cauldron and the stele. The Tour Haldimand's battered
// base stays within 0.25 m of its footprint.
import { colliderShapes } from './models.js';
import { DATA_FILE } from './layout.js';

export async function registerColliders(world, { assets, heightfield }) {
  let data;
  try { data = await assets.loadJSON(DATA_FILE); } catch { return { count: 0 }; }
  const ground = (x, z) => heightfield?.getHeight?.(x, z) ?? 380;
  const shapes = colliderShapes(data, ground);
  for (const s of shapes) {
    if (s.circle) world.addCircle(s.circle[0], s.circle[1], s.circle[2], { yMin: s.yMin, yMax: s.yMax, kind: 'prop', id: s.id });
    else world.addPolygon(s.ring, { yMin: s.yMin, yMax: s.yMax, kind: 'building', id: s.id });
  }
  return { count: shapes.length };
}

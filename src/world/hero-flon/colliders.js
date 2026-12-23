// hero-flon colliders (Node-safe: no three.js, no DOM). Owner: hero-flon agent.
// The generic footprint colliders of the replaced buildings stay (ARCHITECTURE §5.6); this adds only what the
// models put outside them: the loading dock (+ steps) along the west twin (Les Jumeaux, Port-Franc) and the MAD
// fire escape in the Pathé passage. The MAD canopy is cantilevered (no posts) and the glass roof is 11 m up.
import { colliderShapes } from './models.js';
import { FLON_FILE } from './layout.js';

export async function registerColliders(world, { assets, heightfield }) {
  const data = await assets.loadJSON(FLON_FILE);
  const shapes = colliderShapes(data, (x, z) => heightfield.getHeight(x, z));
  for (const s of shapes) world.addPolygon(s.ring.flat(), { yMin: s.yMin, yMax: s.yMax, kind: 'prop', id: s.id });
  return { count: shapes.length };
}

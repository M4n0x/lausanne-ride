// hero-flon colliders (Node-safe: no three.js, no DOM). Owner: hero-flon agent.
// The generic footprint colliders of the replaced buildings stay (ARCHITECTURE §5.6); this adds only what the
// models put outside them: the loading dock (+ steps) along the west twin (Les Jumeaux, Port-Franc) and the MAD
// fire escape in the Pathé passage; the Tour Bel-Air portico pillars; the Pont Chauderon end pylons; the Terrasse
// Jean-Monnet (terrace.js). The MAD canopy is cantilevered (no posts) and the glass roof is 11 m up.
import { colliderShapes } from './models.js';
import { terraceColliders } from './terrace.js';
import { fnacColliders } from './fnac.js';
import { FLON_FILE } from './layout.js';

export async function registerColliders(world, { assets, heightfield }) {
  const data = await assets.loadJSON(FLON_FILE);
  const shapes = colliderShapes(data, (x, z) => heightfield.getHeight(x, z));
  for (const s of shapes) world.addPolygon(s.ring.flat(), { yMin: s.yMin, yMax: s.yMax, kind: 'prop', id: s.id });
  if (data.fnac) for (const { ring, ...o } of fnacColliders(data.fnac)) world.addPolygon(ring.flat(), { ...o, kind: 'prop' });
  // Terrasse Jean-Monnet: its paving, railing, beds, lift and the balustrades of the escalators (the house under it has its own outline)
  let decks = 0;
  if (data.terrace) {
    const t = terraceColliders(data.terrace, (x, z) => heightfield.getHeight(x, z)), id = 'hero-flon:terrasse';
    for (const d of t.decks) { world.addDeck([d.a, d.b], d.width, { kind: 'deck', id }); decks++; }
    for (const { a, b, ...o } of t.walls) world.addWall(a[0], a[1], b[0], b[1], { ...o, id });
    for (const { ring, ...o } of t.polys) world.addPolygon(ring.flat(), { ...o, kind: 'prop', id });
    for (const { p, r, ...o } of t.circles) world.addCircle(p[0], p[1], r, { ...o, kind: 'prop', id });
  }
  return { count: shapes.length, decks };
}

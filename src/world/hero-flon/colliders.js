// hero-flon colliders (Node-safe: no three.js, no DOM). Owner: hero-flon agent.
// The generic footprint colliders of the replaced buildings stay (ARCHITECTURE §5.6); this adds only what the
// models put outside them: the loading dock (+ steps) along the west twin (Les Jumeaux, Port-Franc) and the MAD
// fire escape in the Pathé passage; the Tour Bel-Air portico pillars; the Terrasse Jean-Monnet deck. The MAD canopy is cantilevered (no posts) and the glass roof is 11 m up.
import { colliderShapes, terraceDecks } from './models.js';
import { FLON_FILE } from './layout.js';

export async function registerColliders(world, { assets, heightfield }) {
  const data = await assets.loadJSON(FLON_FILE);
  const shapes = colliderShapes(data, (x, z) => heightfield.getHeight(x, z));
  for (const s of shapes) world.addPolygon(s.ring.flat(), { yMin: s.yMin, yMax: s.yMax, kind: 'prop', id: s.id });
  // Terrasse Jean-Monnet: the paving is walkable at deck level (the terrace ways run on its outline)
  let decks = 0;
  if (data.terrace) for (const d of terraceDecks(data.terrace)) { world.addDeck([d.a, d.b], d.width, { kind: 'deck', id: 'hero-flon:terrasse' }); decks++; }
  return { count: shapes.length, decks };
}

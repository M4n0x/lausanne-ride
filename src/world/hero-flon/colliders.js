// hero-flon colliders (Node-safe: no three.js, no DOM). Owner: hero-flon agent.
// The generic footprint colliders of the replaced buildings stay (ARCHITECTURE §5.6); this adds only what the
// models put outside them: the loading dock (+ steps) along the west twin (Les Jumeaux, Port-Franc) and the MAD
// fire escape in the Pathé passage; the Tour Bel-Air portico pillars; the Pont Chauderon end pylons; the Terrasse
// Jean-Monnet deck, railing and the Banane walls under it. The MAD canopy is cantilevered (no posts) and the glass roof is 11 m up.
import { colliderShapes, terraceColliders } from './models.js';
import { FLON_FILE } from './layout.js';

export async function registerColliders(world, { assets, heightfield }) {
  const data = await assets.loadJSON(FLON_FILE);
  const shapes = colliderShapes(data, (x, z) => heightfield.getHeight(x, z));
  for (const s of shapes) world.addPolygon(s.ring.flat(), { yMin: s.yMin, yMax: s.yMax, kind: 'prop', id: s.id });
  // Terrasse Jean-Monnet: the paving is walkable at deck level (the terrace ways run on its outline)
  let decks = 0;
  if (data.terrace) {
    const t = terraceColliders(data.terrace, (x, z) => heightfield.getHeight(x, z));
    for (const d of t.decks) { world.addDeck([d.a, d.b], d.width, { kind: 'deck', id: 'hero-flon:terrasse' }); decks++; }
    for (const w of t.walls) world.addWall(w.a[0], w.a[1], w.b[0], w.b[1], { yMin: w.yMin, yMax: w.yMax, kind: 'railing', id: 'hero-flon:terrasse' });
    // the Banane under the deck: its outline as walls, open where the covered ramp 363725083 runs through it
    for (const w of t.block.walls) world.addWall(w.a[0], w.a[1], w.b[0], w.b[1], { yMin: w.yMin, yMax: w.yMax, kind: 'building', id: 'hero-flon:banane' });
  }
  return { count: shapes.length, decks };
}

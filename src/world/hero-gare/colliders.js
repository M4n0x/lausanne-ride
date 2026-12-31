// hero-gare colliders (Node-safe: no three.js, no DOM). Owner: hero-gare agent.
// The generic swissBUILDINGS3D footprint of the Gare passenger building has no collider rings (it was opened up),
// so this layer adds the station's ground-floor walls: the footprint (wings, main hall, pavilions, corner bays, the
// building in the west) minus corridors along every ground-level way that runs through it (indoor concourse, passages to the
// underpasses and platform 1), traced on a 0.5 m raster by the pipeline (gare.json colliders.walls, world x/z).
// Plus the platform canopy columns (circles) on the platforms, the lifts and what else stands there (quay-plan.js), and the platforms themselves: their slabs, open over the stairs; beside platform 1 the asphalt up to the walls and the floor that
// rises to it in the ways out.
import { GARE_FILE, makeFrame, canopyColumns } from './layout.js';
import { squareSolids } from './square.js';
import { apron, floors, slopes } from './platform-plan.js';
import { quaySolids } from './quay-plan.js';

export async function registerColliders(world, { assets, heightfield }) {
  const D = await assets.loadJSON(GARE_FILE);
  let walls = 0, columns = 0;
  for (const [x0, z0, x1, z1, yMin, yMax] of D.colliders.walls) {
    world.addWall(x0, z0, x1, z1, { yMin, yMax, kind: 'building', id: 'hero-gare:station' });
    walls++;
  }
  const fr = makeFrame(D.frame);
  for (const c of canopyColumns(D)) {
    const [x, z] = fr.toWorld(c.u, c.v);
    world.addCircle(x, z, c.r, { yMin: c.y0 - 0.5, yMax: c.y1, kind: 'prop', id: `hero-gare:column:${c.kind}` });
    columns++;
  }
  for (const s of quaySolids(D)) world.addPolygon(s.ring.flatMap((p) => fr.toWorld(...p)), { yMin: s.y0, yMax: s.y1, kind: 'prop', id: `hero-gare:${s.id}` });
  const g = (u, v) => heightfield.getHeight(...fr.toWorld(u, v)), deck = (P, width) => world.addDeck(P.map(([u, v, y]) => { const [x, z] = fr.toWorld(u, v); return { x, z, y }; }), width, { kind: 'deck', id: 'hero-gare:platform' });
  for (const { name } of D.platforms) for (const [a, b, width] of floors(D, name)) deck([a, b], width);
  for (const [u0, u1, wall, e0, e1, y0, y1] of apron(D)) if ((e0 + e1) / 2 - wall > 0.06) deck([[u0, (wall + e0) / 2 + 0.1, y0], [u1, (wall + e1) / 2 + 0.1, y1]], (e0 + e1) / 2 - wall + 0.2);       // (on under the slab)
  for (const s of slopes(D)) { const m = (s.u0 + s.u1) / 2; deck([[m, s.from, g(m, s.from)], [m, s.to, s.top], [m, s.to + 0.2, s.top]], s.u1 - s.u0); }
  // the square in front: roofs of the stops, pavilions, walls of the island, fountains (square.js)
  const S = squareSolids(), h = (x, z) => heightfield.getHeight(x, z);
  for (const [a, b, c, d, high] of S.walls) {
    const [x0, z0] = fr.toWorld(a, b), [x1, z1] = fr.toWorld(c, d), y = [h(x0, z0), h(x1, z1)];
    world.addWall(x0, z0, x1, z1, { yMin: Math.min(...y) - 0.5, yMax: Math.max(...y) + high, kind: 'prop', id: 'hero-gare:square' });
    walls++;
  }
  for (const [u, v, r, high] of S.circles) {
    const [x, z] = fr.toWorld(u, v), y = h(x, z);
    world.addCircle(x, z, r, { yMin: y - 0.5, yMax: y + high, kind: 'prop', id: 'hero-gare:square' });
    columns++;
  }
  return { walls, columns };
}

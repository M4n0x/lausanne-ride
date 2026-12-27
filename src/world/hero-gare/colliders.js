// hero-gare colliders (Node-safe: no three.js, no DOM). Owner: hero-gare agent.
// The generic swissBUILDINGS3D footprint of the Gare passenger building has no collider rings (it was opened up),
// so this layer adds the station's ground-floor walls: the footprint (wings, main hall, pavilions, corner bays, west
// annex) minus corridors along every ground-level way that runs through it (indoor concourse, passages to the
// underpasses and platform 1), traced on a 0.5 m raster by the pipeline (gare.json colliders.walls, world x/z).
// Plus the platform canopy columns (circles) on the platforms.
import { GARE_FILE, makeFrame, canopyColumns } from './layout.js';
import { squareSolids } from './square.js';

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

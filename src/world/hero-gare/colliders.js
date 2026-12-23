// hero-gare colliders (Node-safe: no three.js, no DOM). Owner: hero-gare agent.
// The generic swissBUILDINGS3D footprint of the Gare passenger building has no collider rings (it was opened up),
// so this layer adds the station's ground-floor walls: the footprint (wings, main hall, pavilions, corner bays, west
// annex) minus corridors along every ground-level way that runs through it (indoor concourse, passages to the
// underpasses and platform 1), traced on a 0.5 m raster by the pipeline (gare.json colliders.walls, world x/z).
// Plus the platform canopy columns (circles) on the platforms.
import { GARE_FILE, makeFrame, canopyColumns } from './layout.js';

export async function registerColliders(world, { assets }) {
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
  return { walls, columns };
}

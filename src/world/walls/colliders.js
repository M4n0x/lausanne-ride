// Retaining wall colliders (Wave 9). Node-safe: no three.js, no DOM. Owner: walls.
// One wall segment per wall piece. Bank / OSM walls stop just under their coping, so a rider on the high
// ground rolls over the edge (and drops); drop walls carry a parapet and block from both sides.
import { parseWalls, WALLS_FILE } from './format.js';

export async function registerColliders(world, { assets }) {
  let walls;
  try {
    walls = parseWalls(await assets.loadJSON(WALLS_FILE));
  } catch {
    return { walls: 0 };
  }
  let n = 0;
  for (const w of walls) {
    if (w.kind === 'barrel') continue; // render-only, under the embankment
    const lip = w.kind === 'drop' || w.kind === 'portal' ? 0 : 0.25;
    for (let k = 0; k + 1 < w.pts.length; k++) {
      const a = w.pts[k], b = w.pts[k + 1];
      world.addWall(a.x, a.z, b.x, b.z, {
        yMin: Math.min(a.yb, b.yb), yMax: Math.min(a.yt, b.yt) - lip, kind: 'wall', id: `walls:${w.kind}`,
      });
      n++;
    }
  }
  return { walls: n };
}

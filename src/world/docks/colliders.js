// Dock colliders — docking posts, parked bikes and the terminal totem. Owner: docks agent.
// Node-safe: no three.js, no DOM (the headless robot and the unit tests load this).
import { dockCircles } from './layout.js';

export const DOCKS_FILE = 'docks/docks.json';

export async function registerColliders(world, { assets, heightfield }) {
  let data;
  try {
    data = await assets.loadJSON(DOCKS_FILE);
  } catch {
    return { circles: 0 };
  }
  let n = 0;
  for (const dock of data.docks || []) {
    for (const c of dockCircles(dock, dock.id === data.spawnId)) {
      const y = heightfield ? heightfield.getHeight(c.x, c.z) : dock.y;
      world.addCircle(c.x, c.z, c.r, { yMin: y - 0.3, yMax: y + c.h, kind: 'dock', id: `dock:${dock.id}` });
      n++;
    }
  }
  return { circles: n };
}

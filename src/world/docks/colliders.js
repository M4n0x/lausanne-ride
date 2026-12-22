// Dock colliders — docking posts, parked bikes and the terminal totem. Owner: docks agent.
// Node-safe: no three.js, no DOM (the headless robot and the unit tests load this).
import { dockLayout, emptySlots, BIKE_LENGTH } from './layout.js';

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
    const L = dockLayout(dock);
    const empty = emptySlots(dock, dock.id === data.spawnId);
    const ground = (x, z) => (heightfield ? heightfield.getHeight(x, z) : dock.y);
    const opts = (x, z, h) => { const y = ground(x, z); return { yMin: y - 0.3, yMax: y + h, kind: 'dock', id: `dock:${dock.id}` }; };
    for (const p of L.posts()) {
      world.addCircle(p.x, p.z, 0.14, opts(p.x, p.z, 1.0)); n++;
      if (empty.has(p.i)) continue;
      // parked bike: two circles along its length
      for (const t of [0.55, BIKE_LENGTH - 0.45]) {
        const [x, z] = L.at(p.u, t);
        world.addCircle(x, z, 0.32, opts(x, z, 1.1)); n++;
      }
    }
    const t = L.terminal();
    world.addCircle(t.x, t.z, 0.35, opts(t.x, t.z, 2.2)); n++;
  }
  return { circles: n };
}

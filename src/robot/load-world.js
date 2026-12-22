// Build the physics world exactly like main.js does (heightfield + map-edge walls + every COLLIDERS entry).
// Node-safe; used by tools/robot.mjs. (In the browser the autopilot uses ctx.collision directly.)
import { CONFIG } from '../core/config.js';
import assets from '../core/assets.js';
import { Heightfield } from '../core/heightfield.js';
import { CollisionWorld } from '../physics/collision.js';
import { COLLIDERS } from '../world/layers.js';

export async function loadWorld() {
  const heightfield = await Heightfield.load();
  const world = new CollisionWorld(heightfield);
  const b = CONFIG.bounds;
  world.addBounds({ xMin: b.xMin + 5, xMax: b.xMax - 5, zMin: b.zMin + 5, zMax: b.zMax - 5 });
  const colliders = {};
  await Promise.all(COLLIDERS.map(async (entry) => {
    try {
      const mod = await entry.load();
      colliders[entry.name] = (await mod.registerColliders(world, { assets, heightfield, config: CONFIG })) ?? {};
    } catch (err) {
      colliders[entry.name] = { error: String(err?.message || err).slice(0, 200) };
    }
  }));
  const roads = await assets.loadJSON('roads/roads.json');
  let docks = null;
  try { docks = await assets.loadJSON('docks/docks.json'); } catch { /* no docks */ }
  return { heightfield, world, roads, docks, colliders, config: CONFIG };
}

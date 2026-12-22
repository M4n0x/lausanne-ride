// Trunk colliders. Node-safe: no three.js, no DOM.
import { parseTrees, TREES_FILE } from './format.js';

export async function registerColliders(world, { assets, heightfield }) {
  const trees = parseTrees(await assets.loadBinary(TREES_FILE));
  trees.forEach((t, i) => {
    const r = Math.min(0.5, Math.max(0.35, 0.3 + t.height * 0.012));
    const y = heightfield.getHeight(t.x, t.z); // baked t.y may be stale
    world.addCircle(t.x, t.z, r, { yMin: y - 0.5, yMax: y + 4, kind: 'tree', id: `tree:${i}` });
  });
  return { circles: trees.length };
}

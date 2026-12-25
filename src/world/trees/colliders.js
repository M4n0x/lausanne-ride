// Trunk colliders. Node-safe: no three.js, no DOM.
import { CROWN_BASE, LIFT, parseTrees, TREES_FILE } from './format.js';

export async function registerColliders(world, { assets, heightfield }) {
  const trees = parseTrees(await assets.loadBinary(TREES_FILE));
  trees.forEach((t, i) => {
    const r = Math.min(0.5, Math.max(0.35, 0.3 + t.height * 0.012));
    const y = heightfield.getHeight(t.x, t.z) - t.sunk, ground = t.sunk < 0 ? y : y + t.sunk; // baked t.y may be stale
    // crown size for the camera (the trunk collider itself stays low)
    const crown = { top: y - 0.2 + t.height, crownBase: y - 0.2 + t.height * Math.max(CROWN_BASE[t.type], LIFT[t.lift]), crownR: t.radius * 1.1 };
    const k = world.addCircle(t.x, t.z, r, { yMin: ground - 0.5, yMax: ground + 4, kind: 'tree', id: `tree:${i}`, ...crown });
    Object.assign(world.circles[k], crown); // CollisionWorld keeps only its own options
  });
  return { circles: trees.length };
}

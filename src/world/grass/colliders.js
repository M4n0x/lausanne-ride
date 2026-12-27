// Clipped hedges a rider meets head-on. Node-safe: no three.js, no DOM. Hedges elsewhere stop nobody: only the squares listed here have theirs made solid.
import { parsePlants } from './format.js';

export const SOLID = [[-50, -982, -5, -950]];     // x0, z0, x1, z1: Place de la Madeleine (report 127; pipeline/cover/madeleine.json)

export async function registerColliders(world, { assets, heightfield: hf }) {
  let hedges = 0;
  for (const h of parsePlants(await assets.loadBinary('grass/gardens.bin.gz'))) {
    if (h.kind !== 0 || !SOLID.some(([x0, z0, x1, z1]) => Math.min(h.x0, h.x1) > x0 && Math.max(h.x0, h.x1) < x1 && Math.min(h.z0, h.z1) > z0 && Math.max(h.z0, h.z1) < z1)) continue;
    const L = Math.hypot(h.x1 - h.x0, h.z1 - h.z0) || 1, nx = (-(h.z1 - h.z0) / L) * (h.width / 2), nz = ((h.x1 - h.x0) / L) * (h.width / 2), ya = hf.getHeight(h.x0, h.z0), yb = hf.getHeight(h.x1, h.z1);
    for (const s of [-1, 1]) world.addWall(h.x0 + nx * s, h.z0 + nz * s, h.x1 + nx * s, h.z1 + nz * s, { yMin: Math.min(ya, yb) - 0.5, yMax: Math.max(ya, yb) + 1.1, kind: 'wall', id: 'hedge' });
    hedges++;
  }
  return { hedges };
}

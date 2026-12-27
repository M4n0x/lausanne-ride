// Does a stem go through something (w19)? The slab of a bridge over it, a garden wall, a fence, a railing. Used by build.mjs and test/pits.test.js.
import { loadWorld } from '../../src/robot/load-world.js';

const CELL = 8, AIR = 0.1;
/** half a stem, m: the models are 0.02 to 0.034 of their height wide (src/world/trees/geometry.js) */
export const stem = (t) => Math.min(0.7, Math.max(0.12, 0.025 * t.height));
const near = (s, x, z) => { const dx = s.x1 - s.x0, dz = s.z1 - s.z0, l = dx * dx + dz * dz, u = l ? Math.max(0, Math.min(1, ((x - s.x0) * dx + (z - s.z0) * dz) / l)) : 0; return { d: Math.hypot(x - s.x0 - dx * u, z - s.z0 - dz * u), u }; };

/** -> { W: the world, through(t, air): 'deck …' | 'wall …' | 'railing …' | null } */
export async function stemCheck(W = null) {
  W ??= await loadWorld();
  const { world, heightfield: hf } = W, grid = new Map();
  const put = (s, r, v) => {
    for (let i = Math.floor((Math.min(s.x0, s.x1) - r) / CELL); i <= Math.floor((Math.max(s.x0, s.x1) + r) / CELL); i++)
      for (let j = Math.floor((Math.min(s.z0, s.z1) - r) / CELL); j <= Math.floor((Math.max(s.z0, s.z1) + r) / CELL); j++) { const k = i * 4096 + j; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(v); }
  };
  // the edge of the map is no wall one sees, a house keeps the trunks off by a rule of its own, a parked car is moved by its own step
  for (const s of world.walls) if (!/^(bounds|building|prop|dock)$/.test(s.kind) && !(s.id !== null && world._gone.has(s.id))) put(s, 1, { s });
  for (const s of world.decks) if (!s.tun && s.kind !== 'tunnel') put(s, s.half + 1, { s, deck: true });
  return { W, through(t, air = AIR) {
    const y = hf.getHeight(t.x, t.z) - Math.min(0, t.sunk ?? 0), r = stem(t) + air;
    for (const { s, deck } of grid.get(Math.floor(t.x / CELL) * 4096 + Math.floor(t.z / CELL)) ?? []) {
      const { d, u } = near(s, t.x, t.z);
      if (deck) { const top = s.y0 + (s.y1 - s.y0) * u; if (d < s.half + r && top > y + 1 && top < y + t.height) return `deck ${s.id}`; continue; }
      if (d < r && s.yMax > y + 0.3 && s.yMin < y + 0.6 * t.height) return `${s.kind} ${s.id}`;
    }
    return null;
  } };
}

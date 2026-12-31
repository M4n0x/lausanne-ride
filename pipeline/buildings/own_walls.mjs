// The walls a hand-made house brings itself (colliders() of src/world/hero-palud/known.js), as outlines on the ground: [{ ring: [[x, z], ...], y1 }], y1: their top.
// collider_patch.py puts them into the outlines of the houses where the survey's own were cut away for that model (w36), so that whatever is set down beside houses (bicycles,
// lamps, trees, grass, terraces, signs) knows where the house really stands. Piers and other small things of a model stay out.
//   node pipeline/buildings/own_walls.mjs <name in known.js> ...      prints { name: [...] }
import { KNOWN } from '../../src/world/hero-palud/known.js';

const LEAST = 4; // m2

/** Outlines of the walls of one hand-made house. */
export function ownWalls(name) {
  const pairs = (r) => (Array.isArray(r[0]) ? r : Array.from({ length: r.length / 2 }, (_, i) => [r[2 * i], r[2 * i + 1]])), area = (r) => Math.abs(r.reduce((s, [x, z], i) => { const [u, w] = r[(i + 1) % r.length]; return s + x * w - u * z; }, 0)) / 2;
  return (KNOWN[name]?.colliders?.().solids ?? []).filter((s) => s.kind === 'building').map((s) => ({ ring: pairs(s.ring).map((p) => p.map((v) => Math.round(v * 1000) / 1000)), y1: s.y1 })).filter((s) => area(s.ring) >= LEAST);
}

if (process.argv[1]?.endsWith('own_walls.mjs')) process.stdout.write(JSON.stringify(Object.fromEntries(process.argv.slice(2).map((n) => [n, ownWalls(n)]))));

// The Galerie Saint-François: walls, piers of the arches, handrails, the post (w19). The floor is the ground itself (stairs/pits.js). Node-safe. Owner: galerie.
import { at, WAY, HALF, LENGTH, ARCHES, RIBS, RAILS, POST } from './plan.js';

export async function registerColliders(world, { heightfield: hf }) {
  const f = hf.pits?.flights.find((q) => q.id === WAY);
  if (!f) return { galerie: 0 };
  let n = 0;
  const wall = (s0, t0, s1, t1, y0, y1, kind = 'building') => { world.addWall(...at(s0, t0), ...at(s1, t1), { yMin: y0, yMax: y1, kind, id: 'galerie' }); n++; };
  for (const e of [-1, 1]) {
    for (let s = 0; s < LENGTH; s += 6) wall(s, e * (HALF - 0.09), Math.min(LENGTH, s + 6), e * (HALF - 0.09), f.height(s) - 1.5, 508);
    for (const [a, b, h, y] of Object.values(ARCHES)) { const lo = f.height(a) - 1.5, A = Math.max(a, -0.14), B = Math.min(b, 71.6); wall(A, e * h, B, e * h, lo, y); wall(A, e * h, A, e * 2.9, lo, y); wall(B, e * h, B, e * 2.9, lo, y); }
    for (const s of RIBS) wall(s, e * (HALF - 0.14), s, e * HALF, f.height(s) - 1, 505);
    wall(-0.14, e * 2.42, -0.14, e * 3.42, 494, 502); wall(71.9, e * 2.72, 71.9, e * 3.7, 501, 507); wall(71.6, e * 2.4, 71.9, e * 2.72, 501, 504);
  }
  for (const [a, b] of RAILS) wall(a, 0, b, 0, Math.min(f.height(a), f.height(b)) - 0.3, Math.max(f.height(a), f.height(b)) + 0.95, 'railing');
  const [x, z] = at(POST, 0); world.addCircle(x, z, 0.05, { yMin: f.height(POST) - 0.5, yMax: f.height(POST) + 1, kind: 'prop', id: 'galerie:post' });
  return { galerie: n + 1 };
}

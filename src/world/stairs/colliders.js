// Stairs colliders (w19). Node-safe. Owner: stairs. The way up and down is the ground itself (Heightfield.getHeight, pits.js); here only
// what stands beside it: walls, railings over a drop, the round well's ring and lift.
import { across, sides, runs, openAt, gapAt, rimParts, GUARD, RIM } from './mesh.js';
import { upright } from './coping.js';

export async function registerColliders(world, { heightfield: hf }) {
  const pits = hf.pits; let n = 0;
  if (!pits) return { stairs: 0 };
  let of = 'stairs';
  const add = (a, b, y0, y1, kind) => { world.addWall(a[0], a[1], b[0], b[1], { yMin: y0, yMax: y1, kind, id: of }); n++; };
  for (const f of pits.flights) if (!f.own) for (const side of [-1, 1]) if (!f.row?.includes(side)) {   // (own: src/world/heroes/escaliers.js)
    of = `stairs:${f.id}`;
    const P = sides(f, side, hf);
    for (const r of runs(f, side, P)) {
      if (r.kind === 'hand') continue;
      for (let i = r.a, j; i < r.b; i = j) {
        if (upright(P[i], P[i + 1])) { j = i + 1; continue; }                                                              // (the end of a wall: both stand in one place)
        j = Math.min(r.b, i + 3); while (j > i + 1 && (upright(P[j - 1], P[j]) || upright(P[j - 2], P[j - 1]) && j - 2 > i || !straight(P, i, j))) j--;   // (round a bend: from point to point)
        const a = P[i], b = P[j], L = P.slice(i, j + 1);
        if (L.some((o) => gapAt(f, side, o.s)) && (r.kind === 'drop' || Math.max(...L.map((o) => o.g - o.y)) < 0.6)) continue;   // a path on the edge, a step beside it
        const lo = Math.min(...L.map((o) => Math.min(o.y, o.lo))) - 0.4, hi = Math.max(...L.map((o) => o.top));
        // seen from the treads: a wall as high as its lowest top; over a drop the railing on it
        // (a narrow flight: at the outer face, a handlebar is wider than its shoulders)
        const nar = f.w < 1.8, A = nar ? [a.ox, a.oz] : [a.x, a.z], B = nar ? [b.ox, b.oz] : [b.x, b.z];
        if (r.kind === 'wall') add(A, B, lo, Math.min(...L.map((o) => o.top)) - 0.1, 'wall');
        else add(nar ? A : [(a.x + a.ox) / 2, (a.z + a.oz) / 2], nar ? B : [(b.x + b.ox) / 2, (b.z + b.oz) / 2], lo, r.kind === 'guard' ? hi + GUARD : Math.min(...L.map((o) => o.top)) + 0.3, r.kind === 'guard' ? 'railing' : 'wall');
      }
    }
  }
  for (const f of pits.flights) for (const w of across(f, hf)) {
    of = `stairs:${f.id}/end`;
    const a = f.at(w.s, w.a, {}), b = f.at(w.s, w.b, {});
    add([a.x, a.z], [b.x, b.z], w.door && f.tube ? w.door : w.y0 - 0.4, w.y1 + (w.guard ? GUARD : -0.1), 'wall');
  }
  of = 'stairs';
  for (const f of pits.flights) if (f.cap) { const a = f.at(f.L, -f.half, {}), b = f.at(f.L, f.half, {}); add([a.x, a.z], [b.x, b.z], f.height(f.L) - 6, f.height(f.L) + GUARD, 'railing'); }
  for (const w of pits.wells) {
    const at = (r, a) => [w.x + r * Math.cos(a * Math.PI / 180), w.z + r * Math.sin(a * Math.PI / 180)], N = 40;
    for (let k = 0; k < N; k++) add(at(w.rim[0], k * 360 / N), at(w.rim[0], (k + 1) * 360 / N), w.y - 1, w.g - 0.3, 'wall');
    for (const [a, b] of rimParts(w)) for (let k = 0; k < N; k++) { const p = a + (b - a) * k / N, q = a + (b - a) * (k + 1) / N; for (const r of w.rim) add(at(r, p), at(r, q), w.g - 0.4, w.g + (r === w.rim[0] ? 1.1 : RIM), 'wall'); }
    if (w.lift) world.addCircle(w.lift[0], w.lift[1], w.lift[2] - 0.12, { yMin: w.y - 1, yMax: w.lift[3], kind: 'building', id: 'stairs:lift' });
    for (const [x, z, , R, h] of w.skylights ?? []) world.addCircle(x, z, R, { yMin: w.g - 1, yMax: w.g + h, kind: 'wall', id: 'stairs:skylight' });
  }
  for (const { id, p, y: [y0, y1], h, rail = [] } of pits.solids) {
    const N = p.length / 2, at = (i) => [p[2 * (i % N)], p[2 * (i % N) + 1]], ring = Array.from({ length: N }, (_, i) => at(i));
    world.addPolygon(ring, { yMin: y0, yMax: y1 - 0.1, kind: 'building', id: `stairs:${id}` });
    for (const i of rail) add(at(i), at(i + 1), y1 - 0.3, y1 + GUARD, 'railing');
    if (h) continue;          // a leaning face, nobody stands on it
    // its top carries people: a deck along the longest edge, as wide as the terrace
    let e = 0, L = 0; for (let i = 0; i < N; i++) { const l = Math.hypot(at(i + 1)[0] - at(i)[0], at(i + 1)[1] - at(i)[1]); if (l > L) { L = l; e = i; } }
    const a = at(e), b = at(e + 1), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, t = ring.map((q) => -(q[0] - a[0]) * uz + (q[1] - a[1]) * ux).reduce((m, q) => Math.abs(q) > Math.abs(m) ? q : m, 0);
    const c = (q) => ({ x: q[0] - uz * t / 2, z: q[1] + ux * t / 2, y: y1 }); world.addDeck([c(a), c(b)], Math.abs(t), { id: `stairs:${id}` });
  }
  return { stairs: n };
}
const straight = (P, i, j) => {
  const a = P[i], b = P[j], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
  for (let k = i + 1; k < j; k++) if (Math.abs((P[k].x - a.x) * dz - (P[k].z - a.z) * dx) / l > 0.05) return false;
  return true;
};
export { openAt };

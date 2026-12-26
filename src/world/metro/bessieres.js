// The lower way into the m2 station Bessières (w19, report 101): stairs from the Rue Saint-Martin between the south pier of the Pont Bessières and the
// public lift (pipeline/stairs/by_hand.json, flight 114), at their top a hall open to the street under the pavement of the bridge head, dark cladding
// with a glass door, over it the shaft of the station's lift, a steel beam with a sheet of glass across the stairs, a balcony, the station's sign on the
// pier's plinth. Sources: laser points of 2025 (levels, places), free photo of 2025 (what stands there). Behind the front edge of the pavement no
// laser reaches: the depth of the hall (3 m) is a guess. The pier itself with its plinth: src/world/roads/bridges.js. Node-safe.
// Record: metro.json `entrances`, kind `below`: x, z = before the lowest step (FOOT), heading = out to the street. Here u = metres into the hill from the
// point 227.1, -738.7 between the pier's portals, v = metres to the east of the bridge's axis.
import { frameOf } from './entrances.js';

export const HALL = { u0: 2.9, u1: 6.1, v0: 8.72, v1: 11.25, y: 496.45, top: 514.88, lintel: 502.9 };
export const FOOT = [-5.2, 9.95];   // u, v of the record's place
const CLAD = [0.045, 0.045, 0.05], STONE = [0.2, 0.19, 0.17], STEEL = [0.5, 0.51, 0.52], DARK = [0.05, 0.055, 0.06], FLOOR = [0.36, 0.35, 0.33], CONC = [0.47, 0.46, 0.43];
const WHITE = [0.8, 0.8, 0.78], RED = [0.5, 0.02, 0.025], GREEN = [0.02, 0.06, 0.036], LIT = [0.62, 0.6, 0.53], GLASS = [0.55, 0.72, 0.7];
const PAINT = [0.45, 0, 0.1, 0], METAL = [0.35, 0.9, 0.1, 0], STEELM = [0.45, 0.7, 0.15, 0], ROUGH = [0.9, 0, 0.5, 0], GL = [0.05, 0, 0, 0];

export function belowFrame(e) { const F = frameOf(e); return { h: F.h, at: (u, v) => F.at(v - FOOT[1], FOOT[0] - u) }; }

export function meshBelow(B, G, e, tile) {
  const F = belowFrame(e), { u0, u1, v0, v1, y, top, lintel } = HALL;
  const P = (u, v, yy) => { const [x, z] = F.at(u, v); return [x, yy, z]; };
  const box = (u, v, yy, du, dv, h, col, rm, o, M = B) => { const [x, z] = F.at(u, v); M.box(x, yy, z, F.h, dv, du, h, col, rm, o); };
  const front = (u, a, b, y0, y1, col, rm, uv) => B.quad(P(u, b, y0), P(u, a, y0), P(u, a, y1), P(u, b, y1), col, rm, uv);   // seen from the street
  const um = (u0 + u1) / 2, vm = (v0 + v1) / 2, W = v1 - v0;
  // the hall: floor, side walls, ceiling under the pavement, cladding across its end
  box(um + 0.12, vm, y - 0.3, u1 - u0 - 0.24, W, 0.3, FLOOR, ROUGH);
  for (const [a, b, v] of [[u0, u1, v0], [u1, u0, v1]]) B.quad(P(b, v, y - 0.3), P(a, v, y - 0.3), P(a, v, top), P(b, v, top), STONE, ROUGH);
  B.quad(P(u0, v0, top), P(u0, v1, top), P(u1, v1, top), P(u1, v0, top), CONC, ROUGH);
  front(u1, v0, v1, lintel, top, STONE, ROUGH);
  box(u1 - 0.1, vm, y, 0.2, W, lintel - y, CLAD, PAINT);
  for (let k = 1; k < 5; k++) front(u1 - 0.205, v0, v1, y + k * 1.3, y + k * 1.3 + 0.02, DARK, STEELM);                       // joints of the panels
  // the door, 1.1 m, in a steel frame, a sign over it, the green light of the way out behind the glass, a lamp under the ceiling of the cladding
  const d = u1 - 0.22, va = 9.2, vb = 10.3;
  front(d, va, vb, y, y + 2.25, GREEN, [0.1, 0, 0, 0.18]);
  for (const v of [va, vb]) B.bar(P(d - 0.02, v, y), P(d - 0.02, v, y + 2.3), 0.035, STEEL, METAL);
  B.bar(P(d - 0.02, va, y + 2.27), P(d - 0.02, vb, y + 2.27), 0.035, STEEL, METAL);
  B.bar(P(d - 0.07, vb - 0.16, y + 0.85), P(d - 0.07, vb - 0.16, y + 1.35), 0.018, STEEL, METAL);
  front(d - 0.005, va, vb, y + 1.3, y + 1.36, [0.62, 0.02, 0.05], PAINT);                                                   // tl's safety stripe
  front(d - 0.01, va - 0.1, vb + 0.1, y + 2.36, y + 2.5, LIT, [0.3, 0, 0, 0.8]);
  // the shaft of the station's lift over it: glass between steel posts
  const s0 = u1 - 1.0, a0 = 8.95, a1 = 10.75;
  box(s0 + 0.5, (a0 + a1) / 2, lintel - 0.12, 1.0, a1 - a0, 0.12, STEEL, METAL, { bottom: true });
  box(s0 + 0.5, (a0 + a1) / 2, lintel, 0.96, a1 - a0 - 0.04, top - lintel, GLASS, GL, { top: false }, G);
  for (const v of [a0, a1]) B.bar(P(s0, v, lintel), P(s0, v, top), 0.06, DARK, STEELM);
  for (let k = 0; k <= 4; k++) { const h = lintel + ((top - 0.1 - lintel) * k) / 4; B.bar(P(s0, a0, h), P(s0, a1, h), 0.05, DARK, STEELM); }
  box(s0 + 0.6, (a0 + a1) / 2, lintel + 0.3, 0.7, 1.3, 2.3, [0.2, 0.22, 0.22], PAINT);                                       // its car
  // steel beam across, from the lift to the pier, with a sheet of glass over the landing
  box(0.25, (v0 + 11.4) / 2, 498.02, 0.14, 11.4 - v0, 0.24, STEEL, METAL, { bottom: true });
  box(0.8, (v0 + 11.4) / 2, 498.2, 1.0, 11.4 - v0, 0.03, GLASS, GL, { bottom: true }, G);
  // balcony at the pier: a grating with a mesh railing on its three open sides, a lamp at its corner
  const b0 = 2.5, b1 = 4.15, bv = v0 + 0.95, by = 499.25;
  box((b0 + b1) / 2, (v0 + bv) / 2, by - 0.14, b1 - b0, bv - v0, 0.12, DARK, STEELM, { bottom: true });
  for (const [p, q] of [[[b0, v0], [b0, bv]], [[b0, bv], [b1, bv]], [[b1, bv], [b1, v0]]]) {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.round(L / 0.12), at = (t, h) => P(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, by + h);
    for (let i = 0; i <= n; i++) B.bar(at(i / n, 0), at(i / n, 1.12), i % n ? 0.006 : 0.025, STEEL, STEELM);
    for (let k = 0; k <= 8; k++) B.bar(at(0, 0.06 + k * 0.13), at(1, 0.06 + k * 0.13), k === 8 ? 0.025 : 0.006, STEEL, STEELM);
  }
  B.bar(P(b0, v0 + 0.1, by + 0.55), P(b0 - 0.55, v0 + 0.3, by + 0.6), 0.03, DARK, STEELM);
  box(b0 - 0.6, v0 + 0.32, by + 0.55, 0.5, 0.2, 0.07, DARK, STEELM, { bottom: true });
  // the pier's plinth (its front at u -5.4): the station's signs at its upper edge on both sides, red cabinets, a rack for bicycles
  const f = -5.42;
  for (const v of [6.75, -5.4]) {
    box(f - 0.07, v, 497.42, 0.16, 2.5, 0.5, WHITE, PAINT, { bottom: true });
    if (tile?.wide && e.band) front(f - 0.16, v - 1.2, v + 1.2, 497.52, 497.82, [1, 1, 1], [0.35, 0, 0, 0.5], tile.wide(e.band));
  }
  for (let k = 0; k < 3; k++) {
    box(f - 0.22, 8.2 - k * 0.5, 492.55, 0.4, 0.47, 2.1, RED, PAINT);
    front(f - 0.425, 8.2 - k * 0.5 - 0.09, 8.2 - k * 0.5 + 0.09, 493.95, 494.15, WHITE, PAINT);
  }
}

/** The floor of the hall for whoever is down there (the ground map has the pavement 19 m over it), its walls, the door, the cabinets */
export function collideBelow(world, e) {
  const F = belowFrame(e), { u0, u1, v0, v1, y } = HALL, m = (v0 + v1) / 2;
  const pts = [u0, u1].map((u) => { const [x, z] = F.at(u, m); return { x, z, y, top: y + 6 }; });
  world.addTunnel(pts, v1 - v0, { id: 'metro:hall', walls: false });
  const wall = (a, b, yMax = y + 4) => world.addWall(...F.at(...a), ...F.at(...b), { yMin: y - 1, yMax, kind: 'wall', id: 'metro:hall' });
  wall([u0, v0], [u1, v0]); wall([u0, v1], [u1, v1]); wall([u1 - 0.2, v0], [u1 - 0.2, v1]);
  world.addPolygon([F.at(-5.84, 6.95), F.at(-5.84, 8.45), F.at(-5.4, 8.45), F.at(-5.4, 6.95)], { yMin: 491, yMax: 494.7, kind: 'prop', id: 'metro:cabinet' });
}

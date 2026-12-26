// Below the station (w19, reports 97 and 98). Node-safe: geometry for index.js, colliders for colliders.js, both from the same numbers.
//   - Boulevard de Grancy 4: the row of shops at the pavement under a terrace, with the broad planted edge that reaches out over the pavement
//   - Terrasse Alfred-Stucky: the small brick house (19B), the two lift houses of the metro and the low podium (railing and walls: pipeline/walls/grancy.py)
//
// Measured on the laser points of 2025 (levels, edges, how far everything reaches out, eaves and ridge) and the aerial photo of 2023; colours and
// bands of the brick house after a photo on Commons ("Terrasse Alfred-Stucky Lausanne.jpg"). No free photo shows the shops: how their windows are
// divided, the height of the underside over the pavement (3.7 m) and which shop is where are guesses; that they are there is in OSM and Overture.
import { Builder, rgb } from './geom.js';

/** Shops: u along the front from the west, v into the house. */
const O = [-224, -114.8], U = [0.97815885, 0.20785876], N = [0.20785876, -0.97815885];
export const at = (u, v) => [O[0] + U[0] * u + N[0] * v, O[1] + U[1] * u + N[1] * v];
export const FRONT = 0.9;                       // v of the glass (the wall behind it: 0.95)
const FASCIA = 438.45, LEVEL_W = 439.08, LEVEL_E = 439.72;
/** Edge over the pavement, piece by piece: [from u, to u, outer v at both ends, inner v at both ends, underside, top] */
export const EDGE = [
  [1.2, 15.5, -0.3, -1.25, 1.0, -0.1, 438.6, 439.52], [15.5, 30.4, -0.75, -1.15, 0.3, -0.1, 438.6, 439.52],
  [37.9, 43.3, -0.75, -1.65, 0.75, -0.05, 439.05, 440.77], [43.3, 50.7, -0.65, -1.15, 0.75, 0.2, 439.05, 440.77],
  [50.7, 57.5, -0.6, -1.4, 0.95, 0.35, 439.05, 440.77], [57.5, 66.1, -0.4, -1.1, 1.3, 0.4, 439.05, 440.77]];
const HEDGE = [16.2, 29.8];
/** Bays of the front: [from u, to u, kind] */
const BAYS = [[1.2, 5.4, 'show'], [5.4, 9.6, 'door'], [9.6, 13.8, 'show'], [13.8, 18, 'show'], [18, 22.2, 'show'], [22.2, 26.4, 'door'], [26.4, 30.4, 'show'],
  [39.05, 43.3, 'show'], [43.3, 47.6, 'door'], [47.6, 51.9, 'show'], [51.9, 56.2, 'show'], [56.2, 60.4, 'park'], [60.4, 66.1, 'show']];
const streetAt = (u) => (u < 13 ? 434.65 : u < 31 ? 434.65 + (u - 13) * 0.007 : 434.9);
/** What goes from the surveyed block 1634: its slab lay loose over the front. World ring, flat. */
export const HIDDEN = { id: 1634, ring: [[-1.2, -4], [66.6, -4], [66.6, 2.2], [40, 2.4], [-1.2, 2.4]].flatMap(([u, v]) => at(u, v)) };

// ---- the terrace
export const DECK = 433.37;
export const HOUSE = { building: 1627, ring: [[-381.0, -125.4], [-375.2, -124.1], [-374.0, -129.1], [-379.9, -130.4]], eave: 437.75, ridge: 439.42 };
/** Lift houses: corners as in the photo; a flat white cap over glass and white walls */
export const LIFTS = [{ x: -393.05, z: -116.1, door: -1 }, { x: -382.95, z: -114.65, door: -1 }].map((l) => ({ ...l, w: 2.15, d: 2.1, top: 437.98, foot: 428.1 }));
export const PODIUM = { ring: [[-390.6, -129.1], [-388.5, -128.75], [-389.6, -122.4], [-391.3, -122.65]], y0: 433.75, y1: 434.25 };
const T = [0.977, 0.213];                       // across the axis of the station

const C = {
  conc: '#b9b5aa', white: '#d8d6ce', soffit: '#a5a198', pier: '#aaa69c', frame: '#2c2f31', base: '#6c6a65', earth: '#4a3c2e', hedge: '#24381b', hedgeB: '#2d4421', glass: '#1c2427', glassB: '#263034',
  brick: '#a8322b', joint: '#c9a59a', plaster: '#c6ada2', cornice: '#a3a7a5', slate: '#5a5650', door: '#4d5a58', plate: '#1d4fa0', steel: '#8d9192', lit: '#e8e3d6', park: '#1b57a6',
};
const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const mix = (a, b, f) => a + (b - a) * f;

export function buildGrancy() {
  const B = new Builder('paint');
  const p3 = (u, v, y) => { const [x, z] = at(u, v); return [x, y, z]; };
  /** A solid between u0 and u1; v and y may differ at both ends */
  const slab = (u0, u1, a0, a1, b0, b1, y0, y1, col, o = {}) => B.hexa([p3(u0, a0, y0), p3(u1, a1, y0), p3(u1, b1, y0), p3(u0, b0, y0), p3(u0, a0, y1), p3(u1, a1, y1), p3(u1, b1, y1), p3(u0, b0, y1)], rgb(col), { top: rgb(o.top ?? col), bottom: o.bottom ?? false });
  const box = (u0, u1, v0, v1, y0, y1, col, o) => slab(u0, u1, v0, v0, v1, v1, y0, y1, col, o);

  // ---- the edge over the pavement
  for (const [u0, u1, a0, a1, b0, b1, y0, y1] of EDGE) {
    B.use('ashlar'); slab(u0, u1, a0, a1, b0, b1, y0, y1, u0 > 31 ? C.white : C.conc, { bottom: true });
    B.use('paint');                             // a shadow joint under the cap
    slab(u0, u1, a0 - 0.03, a1 - 0.03, a0 + 0.05, a1 + 0.05, y1 - 0.07, y1 + 0.03, u0 > 31 ? C.lit : C.white);
    // underside between it and the front
    B.use('ashlar'); B.quad(p3(u0, Math.max(b0, 0) - 0.02, y0 + 0.01), p3(u1, Math.max(b1, 0) - 0.02, y0 + 0.01), p3(u1, 1, y0 + 0.01), p3(u0, 1, y0 + 0.01), rgb(C.soffit));
  }
  B.use('ashlar'); box(37.9, 40.2, 0.3, 2.1, 439.05, 440.77, C.white, { bottom: true });      // the broad end beside the stair
  B.use('paint');
  for (let u = HEDGE[0], k = 0; u < HEDGE[1]; u += 0.85, k++) {                               // clipped shrubs in the trough
    const w = 0.42 + 0.1 * hash(k), h = 0.32 + 0.24 * hash(k + 9), v = mix(-0.75, -0.62, hash(k + 4)), q = (a, b, y) => p3(u + a, v + b, y), y = 439.5, col = rgb(hash(k + 2) > 0.5 ? C.hedge : C.hedgeB);
    B.hexa([q(-w, -0.36, y), q(w, -0.4, y), q(w, 0.36, y), q(-w, 0.4, y), q(-w * 0.8, -0.22, y + h), q(w * 0.75, -0.26, y + h * 0.9), q(w * 0.8, 0.24, y + h), q(-w * 0.7, 0.2, y + h * 1.1)], col);
  }

  // ---- fronts: piers, a fascia, glass on a low base
  for (const [k, [u0, u1, kind]] of BAYS.entries()) {
    const y0 = streetAt((u0 + u1) / 2) - 0.12, sill = y0 + 0.5, head = 437.75;
    B.use('ashlar');
    box(u0, u0 + 0.35, 0.55, 1.0, y0, FASCIA + 0.6, C.pier);
    if (!BAYS[k + 1] || BAYS[k + 1][0] - u1 > 0.1) box(u1 - 0.35, u1, 0.55, 1.0, y0, FASCIA + 0.6, C.pier);
    const a = u0 + 0.35, b = BAYS[k + 1] && BAYS[k + 1][0] - u1 < 0.1 ? u1 : u1 - 0.35, mid = (a + b) / 2;
    B.use('paint');
    box(a, b, 0.72, 1.0, head, FASCIA + 0.6, kind === 'park' ? C.base : C.lit, { bottom: true });
    const pane = (p, q, y, top, n) => {
      B.use('glass'); B.quad(p3(p, 0.86, y), p3(q, 0.86, y), p3(q, 0.86, top), p3(p, 0.86, top), rgb(hash(k * 7 + n) > 0.5 ? C.glass : C.glassB));
      B.use('paint'); for (const e of [p, q]) box(e - 0.035, e + 0.035, 0.8, 0.9, y, top, C.frame);
      box(p, q, 0.8, 0.9, top - 0.07, top, C.frame); box(p, q, 0.8, 0.9, y, y + 0.06, C.frame);
    };
    if (kind === 'park') {                      // way down to the car park under the terrace: a dark opening with its blue sign
      B.use('paint'); box(a, a + 1.1, 0.7, 1.0, y0, head, C.pier); box(b - 0.9, b, 0.7, 1.0, y0, head, C.pier);
      pane(a + 1.1, mid + 0.15, y0 + 0.13, head, 1); pane(mid + 0.15, b - 0.9, y0 + 0.13, head, 2);
      box(a + 0.2, a + 0.9, 0.64, 0.7, y0 + 1.75, y0 + 2.45, C.park);
      box(a + 0.42, a + 0.51, 0.62, 0.64, y0 + 1.87, y0 + 2.33, C.white); box(a + 0.51, a + 0.7, 0.62, 0.64, y0 + 2.25, y0 + 2.33, C.white); box(a + 0.51, a + 0.7, 0.62, 0.64, y0 + 2.05, y0 + 2.13, C.white); box(a + 0.65, a + 0.72, 0.62, 0.64, y0 + 2.08, y0 + 2.3, C.white);
      continue;
    }
    if (kind === 'door') {
      const d0 = mid - 0.95, d1 = mid + 0.95;
      box(a, d0, 0.78, 1.0, y0, sill, C.base); box(d1, b, 0.78, 1.0, y0, sill, C.base);
      pane(a, d0, sill, head, 1); pane(d0, mid, y0 + 0.13, head, 2); pane(mid, d1, y0 + 0.13, head, 3); pane(d1, b, sill, head, 4);
      for (const s of [-1, 1]) box(mid + s * 0.1 - 0.015, mid + s * 0.1 + 0.015, 0.74, 0.77, y0 + 0.9, y0 + 1.5, C.steel);
      continue;
    }
    box(a, b, 0.78, 1.0, y0, sill, C.base);
    const n = Math.max(2, Math.round((b - a) / 1.7)); for (let i = 0; i < n; i++) pane(mix(a, b, i / n), mix(a, b, (i + 1) / n), sill, head, i);
  }

  // ---- the brick house: bands of red brick and plaster, a broad cornice, a hipped roof
  const R = HOUSE.ring, y0 = DECK - 0.4, mx = (R[0][0] + R[2][0]) / 2, mz = (R[0][1] + R[2][1]) / 2;
  const grow = (g) => R.map(([x, z], i) => { const u = [R[1][0] - R[0][0], R[1][1] - R[0][1]], w = [R[3][0] - R[0][0], R[3][1] - R[0][1]], L = Math.hypot(...u), M = Math.hypot(...w), su = i === 1 || i === 2 ? 1 : -1, sw = i > 1 ? 1 : -1; return [x + (u[0] / L) * g * su + (w[0] / M) * g * sw, z + (u[1] / L) * g * su + (w[1] / M) * g * sw]; });
  const ring = (g, a, b, col, top, bottom) => { const q = grow(g); B.hexa([...q.map(([x, z]) => [x, a, z]), ...q.map(([x, z]) => [x, b, z])], rgb(col), { top: rgb(top ?? col), bottom }); };
  ring(0.06, y0, DECK + 0.55, C.plaster);
  for (let y = DECK + 0.55, k = 0; y < 436.9; k++) {                                          // (heights of the bands as in the photo: brick 0.38, plaster 0.42)
    const h = k % 2 ? 0.42 : 0.38, e = Math.min(y + h, 436.95); ring(k % 2 ? 0.05 : 0, y, e, k % 2 ? C.plaster : C.brick);
    if (k % 2 === 0) ring(0.012, y + h / 2 - 0.008, y + h / 2 + 0.008, C.joint);
    y = e;
  }
  ring(0.1, 436.95, 437.1, C.plaster); ring(0, 437.1, 437.38, C.brick); ring(0.22, 437.38, 437.55, C.cornice, C.cornice, true); ring(0.42, 437.55, HOUSE.eave, C.cornice, C.cornice, true);
  { // roof: hips up to a short ridge along the longer side
    const q = grow(0.46), y = HOUSE.eave, ax = (q[0][0] + q[3][0]) / 2, az = (q[0][1] + q[3][1]) / 2, bx = (q[1][0] + q[2][0]) / 2, bz = (q[1][1] + q[2][1]) / 2, r = (f) => [mix(ax, bx, f), HOUSE.ridge, mix(az, bz, f)], a = r(0.4), b = r(0.6), P = q.map(([x, z]) => [x, y, z]), col = rgb(C.slate);
    B.quad(P[0], P[1], b, a, col); B.quad(P[2], P[3], a, b, col); B.tri(P[1], P[2], b, col); B.tri(P[3], P[0], a, col);
    const cx = mx + 0.5, cz = mz + 1; B.hexa([[cx - 0.3, 438.3, cz - 0.3], [cx + 0.3, 438.3, cz - 0.3], [cx + 0.3, 438.3, cz + 0.3], [cx - 0.3, 438.3, cz + 0.3], [cx - 0.3, 439.25, cz - 0.3], [cx + 0.3, 439.25, cz - 0.3], [cx + 0.3, 439.25, cz + 0.3], [cx - 0.3, 439.25, cz + 0.3]], rgb(C.plaster));
  }
  // openings: [side of the ring, from, to (0..1 along it), sill, head, door]
  for (const [i, f0, f1, s, h, door] of [[0, 0.16, 0.36, 1.05, 2.75, 0], [0, 0.42, 0.6, 0, 2.6, 1], [0, 0.66, 0.86, 1.05, 2.75, 0], [2, 0.2, 0.42, 1.05, 2.75, 0], [2, 0.58, 0.8, 1.05, 2.75, 0], [3, 0.3, 0.7, 0.9, 2.75, 0], [1, 0.35, 0.65, 1.05, 2.75, 0]]) {
    const g = grow(0.07), a = g[i], b = g[(i + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], out = (n[0] * (a[0] - mx) + n[1] * (a[1] - mz)) > 0 ? 1 : -1;
    const q = (f, y, d) => [mix(a[0], b[0], f) + n[0] * out * d, DECK + y, mix(a[1], b[1], f) + n[1] * out * d], e = 0.1 / l;
    const bar = (p, r, y, t, d, col) => B.hexa([q(p, y, -0.02), q(r, y, -0.02), q(r, y, d), q(p, y, d), q(p, t, -0.02), q(r, t, -0.02), q(r, t, d), q(p, t, d)], rgb(col), { bottom: true });
    B.use('paint'); bar(f0 - e, f0, s, h + 0.12, 0.05, C.plaster); bar(f1, f1 + e, s, h + 0.12, 0.05, C.plaster); bar(f0, f1, h, h + 0.12, 0.05, C.plaster);
    if (door) bar(f0, f1, s, h, 0.015, C.door);
    else { bar(f0 - e, f1 + e, s - 0.1, s, 0.09, C.plaster); bar((f0 + f1) / 2 - 0.02 / l, (f0 + f1) / 2 + 0.02 / l, s, h, 0.03, C.white); B.use('glass'); B.quad(q(f0, s, 0.012), q(f1, s, 0.012), q(f1, h, 0.012), q(f0, h, 0.012), rgb(C.glassB)); }
  }
  { const g = grow(0.09), a = g[0], b = g[1], q = (f, y, d) => [mix(a[0], b[0], f) + d * 0.22, DECK + y, mix(a[1], b[1], f) + d * 0.975]; B.use('paint'); B.quad(q(0.04, 2.95, 0.03), q(0.17, 2.95, 0.03), q(0.17, 3.35, 0.03), q(0.04, 3.35, 0.03), rgb(C.plate)); }     // its street sign, blue

  // ---- lift houses and podium
  for (const l of LIFTS) {
    const q = (a, b, y) => [l.x + T[0] * a - T[1] * b, y, l.z + T[1] * a + T[0] * b], w = l.w / 2, d = l.d / 2;
    const b4 = (a0, a1, b0, b1, y, t, col, o) => B.hexa([q(a0, b0, y), q(a1, b0, y), q(a1, b1, y), q(a0, b1, y), q(a0, b0, t), q(a1, b0, t), q(a1, b1, t), q(a0, b1, t)], rgb(col), o);
    B.use('paint'); b4(-w, w, -d, d, l.foot, DECK + 0.1, C.white);
    for (const [a, b] of [[-w, -d], [w - 0.14, -d], [-w, d - 0.14], [w - 0.14, d - 0.14]]) b4(a, a + 0.14, b, b + 0.14, DECK, l.top - 0.3, C.white);
    b4(-w - 0.1, w + 0.1, -d - 0.1, d + 0.1, l.top - 0.42, l.top - 0.1, C.white, { bottom: true, top: rgb(C.conc) });
    for (const [a0, a1, b0, b1] of [[-w - 0.1, w + 0.1, -d - 0.1, -d], [-w - 0.1, w + 0.1, d, d + 0.1], [-w - 0.1, -w, -d, d], [w, w + 0.1, -d, d]]) b4(a0, a1, b0, b1, l.top - 0.1, l.top, C.white);
    b4(-0.3, 0.3, -0.1, 0.5, l.top - 0.1, l.top + 0.12, C.lit);
    b4(-0.5, 0.5, -d - 0.02, -d + 0.05, DECK + 0.05, DECK + 2.2, C.steel); b4(-0.012, 0.012, -d - 0.03, -d, DECK + 0.05, DECK + 2.2, C.frame);
    B.use('glass'); b4(-w + 0.05, w - 0.05, -d + 0.05, d - 0.05, DECK, l.top - 0.42, C.glassB);
  }
  B.use('ashlar'); { const q = PODIUM.ring; B.hexa([...q.map(([x, z]) => [x, DECK - 0.3, z]), ...q.map(([x, z], i) => [x, i < 2 ? PODIUM.y1 : PODIUM.y0, z])], rgb(C.conc)); }
  return B;
}

export function grancyColliders(world) {
  world.removeById?.(`building:${HOUSE.building}`);
  world.addPolygon(HOUSE.ring, { yMin: 425, yMax: HOUSE.ridge, kind: 'building', id: 'grancy:19b' });
  for (const l of LIFTS) { const w = l.w / 2, d = l.d / 2; world.addPolygon([[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => [l.x + T[0] * a - T[1] * b, l.z + T[1] * a + T[0] * b]), { yMin: l.foot, yMax: l.top, kind: 'building', id: 'grancy:lift' }); }
  world.addPolygon(PODIUM.ring, { yMin: 430, yMax: PODIUM.y0, kind: 'wall', id: 'grancy:podium' });
  // the fronts, and on the terrace the edge
  for (const [u0, u1] of [[1.2, 30.4], [39, 66.1]]) world.addWall(...at(u0, 0.8), ...at(u1, 0.8), { yMin: 433.5, yMax: 438.4, kind: 'building', id: 'grancy:front' });
  for (const [u0, u1, a0, a1, b0, b1, y0, y1] of EDGE) world.addPolygon([at(u0, a0), at(u1, a1), at(u1, b1), at(u0, b0)], { yMin: y0, yMax: y1, kind: 'wall', id: 'grancy:edge' });
}

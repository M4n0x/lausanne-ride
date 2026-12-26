// Chemin du Treyblanc (w19, report 106): the steel stair from the car park on the roof down to the yard of the railway's signal box, before the end wall of the car park, and the low
// glazed canopy along the back of the signal box. Owner: hero-palud. The walls, the yard (446.9), the strip along the street (451.0) and the car park (453.7) are ground and walls layer.
// Laser 2025: landing at 453.7, flight down along the outer side to a landing level with the strip along the street (451.0), back along the wall to the yard; canopy at 450.9, 1.6 m wide. Aerial photo 2023: grating, light rails, fans on the canopy.
// ASSUMED: rails, number of steps. No street photo shows the place.
// Frame: u along the end wall of the car park towards the street, c outward over the yard.
import { box, makeFrame, rgb } from './geom.js';

export const TB = {
  a: [29.35, -49.3], b: [39.55, -61.0], top: 453.72, mid: 451.0, yard: 446.9, stair: { u: [11.6, 15.0], foot: 10.0, land: 1.15, out: [1.75, 2.85], in: [0.45, 1.55] },
  canopy: { a: [-5.1, -78.7], b: [27.5, -56.7], w: 1.6, y: 450.95 },
};
const frame = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; return { F: makeFrame(a, t, [t[1], -t[0]]), L }; };
export const tbFrame = () => frame(TB.a, TB.b).F;
const K = { steel: rgb('#8d9294'), grate: rgb('#6c7173'), dark: rgb('#4a4e50'), fan: rgb('#c4c6c4'), glass: rgb('#3b474c') };

export function buildTreyblanc(B, { lod = 'near' } = {}) {
  const near = lod !== 'far', F = tbFrame(), S = TB.stair, [u0, u1] = S.u, paint = () => { B.use('paint'); B.pat = -1; }; B.F = F; paint();
  // boxes in this frame are drawn from both sides: c runs against the usual sense
  const b6 = (a, b, y0, y1, c0, c1, col) => { for (const [p, q, r, s, n] of [[[a, y0, c1], [b, y0, c1], [b, y1, c1], [a, y1, c1], [0, 0, 1]], [[a, y0, c0], [b, y0, c0], [b, y1, c0], [a, y1, c0], [0, 0, -1]], [[a, y0, c0], [a, y0, c1], [a, y1, c1], [a, y1, c0], [-1, 0, 0]], [[b, y0, c0], [b, y0, c1], [b, y1, c1], [b, y1, c0], [1, 0, 0]], [[a, y1, c0], [b, y1, c0], [b, y1, c1], [a, y1, c1], [0, 1, 0]], [[a, y0, c0], [b, y0, c0], [b, y0, c1], [a, y0, c1], [0, -1, 0]]]) B.oquad(F(...p), F(...q), F(...r), F(...s), col, F.dir(...n)); };
  const slope = (a, ya, b, yb, c, h0, h1, col) => { for (const s of [-1, 1]) B.oquad(F(a, ya + h0, c + s * 0.02), F(b, yb + h0, c + s * 0.02), F(b, yb + h1, c + s * 0.02), F(a, ya + h1, c + s * 0.02), col, F.dir(0, 0, s)); };
  b6(u0 - S.land, u0, TB.top - 0.12, TB.top, 0, S.out[1], K.grate); b6(u1, u1 + S.land, TB.mid - 0.12, TB.mid, S.in[0], S.out[1], K.grate);
  for (const [[c0, c1], y0, y1, v0] of [[S.out, TB.top, TB.mid, u0], [S.in, TB.yard, TB.mid, S.foot]]) {     // both flights: v0 -> u1
    for (const c of [c0, c1]) { slope(v0, y0, u1, y1, c, -0.26, 0.02, K.steel); slope(v0, y0, u1, y1, c, 0.92, 0.97, K.steel); slope(v0, y0, u1, y1, c, 0.48, 0.51, K.steel); }
    const n = 19; if (near) for (let i = 1; i < n; i++) { const u = v0 + ((u1 - v0) * i) / n, y = y0 + ((y1 - y0) * i) / n; B.oquad(F(u - 0.13, y, c0), F(u + 0.13, y, c0), F(u + 0.13, y, c1), F(u - 0.13, y, c1), K.grate, [0, 1, 0]); B.oquad(F(u - 0.13, y - 0.03, c0), F(u + 0.13, y - 0.03, c0), F(u + 0.13, y - 0.03, c1), F(u - 0.13, y - 0.03, c1), K.dark, [0, -1, 0]); }
    else B.oquad(F(v0, y0, c0), F(u1, y1, c0), F(u1, y1, c1), F(v0, y0, c1), K.grate, [0, 1, 0]);
    if (near) for (let i = 0; i <= 4; i++) { const u = v0 + ((u1 - v0) * i) / 4, y = y0 + ((y1 - y0) * i) / 4; for (const c of [c0, c1]) b6(u - 0.02, u + 0.02, y, y + 0.95, c - 0.02, c + 0.02, K.steel); }
  }
  for (const [y, h] of [[TB.top, 0.92], [TB.top, 0.48]]) { slope(u0 - S.land, y, u0, y, S.out[1], h, h + 0.05, K.steel); b6(u0 - S.land - 0.02, u0 - S.land + 0.02, y + h, y + h + 0.05, 0, S.out[1], K.steel); slope(u1, TB.mid, u1 + S.land, TB.mid, S.out[1], h, h + 0.05, K.steel); slope(u1, TB.mid, u1 + S.land, TB.mid, S.in[0], h, h + 0.05, K.steel); b6(u1 + S.land - 0.02, u1 + S.land + 0.02, TB.mid + h, TB.mid + h + 0.05, S.in[0], S.out[1], K.steel); }
  for (const [u, c, y] of [[u0 - S.land + 0.08, S.out[1] - 0.08, TB.top], [u0 - 0.08, S.out[1] - 0.08, TB.top], [u1 + S.land - 0.08, S.out[1] - 0.08, TB.mid], [u1 + S.land - 0.08, S.in[0] + 0.08, TB.mid], [u1 + 0.08, S.out[1] - 0.08, TB.mid]]) b6(u - 0.06, u + 0.06, TB.yard - 0.2, y - 0.1, c - 0.06, c + 0.06, K.steel);
  // canopy along the signal box, fans on it
  const C = TB.canopy, { F: G, L } = frame(C.a, C.b), q = (p, r, s, t, n, col) => B.oquad(G(...p), G(...r), G(...s), G(...t), col, G.dir(...n)); B.F = G; const [y0, y1, w] = [C.y - 0.3, C.y, -C.w];
  q([0, y1, 0], [L, y1, 0], [L, y1, w], [0, y1, w], [0, 1, 0], K.glass); q([0, y0, 0], [L, y0, 0], [L, y0, w], [0, y0, w], [0, -1, 0], K.dark); q([0, y0, w], [L, y0, w], [L, y1, w], [0, y1, w], [0, 0, -1], K.steel); for (const [u, s] of [[0, -1], [L, 1]]) q([u, y0, 0], [u, y0, w], [u, y1, w], [u, y1, 0], [s, 0, 0], K.steel);
  if (near) for (let u = 1.3; u < L; u += 2.6) { q([u - 0.03, y1 + 0.03, 0], [u + 0.03, y1 + 0.03, 0], [u + 0.03, y1 + 0.03, w], [u - 0.03, y1 + 0.03, w], [0, 1, 0], K.steel); }
  B.pat = 0;
}
export function tbColliders() {
  const F = tbFrame(), S = TB.stair, ring = [[S.foot, 0.1], [S.u[1] + 0.3, 0.1], [S.u[1] + 0.3, S.out[1]], [S.foot, S.out[1]]].map(([u, c]) => { const p = F(u, 0, c); return [p[0], p[2]]; });
  return { decks: [], solids: [{ ring, y0: TB.yard - 1, y1: TB.top + 0.95, kind: 'wall' }] };
}

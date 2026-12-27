// Avenue d'Ouchy 3 (w19, reports 104 and 105): the low house at the corner with NonStop Gym, its roof is the terrace of the restaurant Pasta e Sfizi, whose glass front stands under the slab at the foot of the tower.
// Owner: hero-palud. Laser 2025: terrace 453.0, top of its parapet 454.0, slab over the restaurant 455.35, pavement 447.5 (corner) to 449.6. Aerial photo 2023: line of the parapet, slab. Street photos (KartaView
// 2016 to 2018, looked at only): show windows in broad cream frames between rounded piers, a plain band over them with the name, ribbed metal above it, a wide window and the way in at the rounded corner.
// The side of the Avenue Tissot ends where the wall of the tower begins (surveyed, it stays). ASSUMED: number of windows on that side, the front of the restaurant (glass doors under the slab; no photo shows it), "toujours ouvert" (the photo shows its end).
// Frames: u along each front as seen from the street, left to right, c outward.
import { box, makeFrame, rgb, hash, scale } from './geom.js';
import { room } from './etraz.js';
import { strips, rectRing, DETAIL } from './fronts.js';
import { deck } from './facade.js';

export const O3 = {
  line: [[-34.9, -246.9], [-39.2, -233.5], [-38.0, -230.0], [-17.0, -218.4]], floor: 453.02, top: 454.0, head: 451.55, sill: 0.55,
  ground: [[449.6, 448.2], [448.1, 447.5], [447.5, 448.33]], windows: [5, 1, 8], door: 1,
  rest: { a: [-35.2, -247.1], b: [-13.2, -234.75], slab: [455.05, 455.35], back: -0.75, bays: 10, door: 3 },
  terrace: [[-35.3, -246.7], [-39.0, -233.5], [-37.9, -230.25], [-31.4, -226.6], [-27.2, -236.6], [-26.6, -242.2]],
};
const frame = ([a, b]) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; return { Q: makeFrame(a, t, [-t[1], t[0]]), L }; };
export const o3Fronts = () => [0, 1, 2].map((i) => frame([O3.line[i], O3.line[i + 1]]));
export const o3Rest = () => frame([O3.rest.a, O3.rest.b]);
const K = { wall: rgb('#dcd8cb'), band: rgb('#d3cfc1'), cream: rgb('#e9e4d3'), rib: rgb('#c9c7bf'), ribD: rgb('#98968f'), base: rgb('#a9a69e'), dark: rgb('#1d1f21'), black: rgb('#17181a'), steel: rgb('#54585b'), blue: rgb('#1d9ad6'), orange: rgb('#e8862a'), pave: rgb('#a7a197'), slab: rgb('#a89f90'), wood: rgb('#7b5b40'), tint: rgb('#2f3b45') };
const PANE = [rgb('#26313a'), rgb('#303c45'), rgb('#1f282f')];

export function buildOuchy3(B, { lod = 'near' } = {}) {
  const near = lod !== 'far', { head, top, floor } = O3, paint = () => { B.use('paint'); B.pat = -1; };
  for (const [s, { Q, L }] of o3Fronts().entries()) {
    const n = O3.windows[s], w = L / n, [g0, g1] = O3.ground[s], at = (u) => g0 + ((g1 - g0) * u) / L; B.F = Q; paint();
    box(B, Q, 0, L, head, 453.15, -0.25, 0.1, K.band, near ? 'fd' : 'f'); box(B, Q, 0, L, 453.15, top, -0.25, 0.16, K.rib, near ? 'ftbd' : 'ftb');
    if (near) for (let u = 0.12; u < L - 0.05; u += 0.24) box(B, Q, u, u + 0.07, 453.2, top - 0.06, 0.16, 0.2, K.ribD, 'fl');
    if (!near) { box(B, Q, 0, L, Math.min(g0, g1) - 0.5, head, -0.25, 0, K.wall, 'f'); B.use('glass'); for (let i = 0; i < n; i++) box(B, Q, i * w + 0.35, (i + 1) * w - 0.35, Math.max(at(i * w), at((i + 1) * w)) + O3.sill, head - 0.15, 0, 0.03, PANE[i % 3], 'f'); continue; }
    for (let i = 0; i < n; i++) {
      const a = i * w, b = a + w, g = Math.min(at(a), at(b)), hi = Math.max(at(a), at(b)), door = s === 2 && i === O3.door, sill = door ? hi + 0.04 : Math.max(hi + O3.sill, 448.45), u0 = a + 0.3, u1 = b - 0.3, y1 = head - 0.12;
      paint(); box(B, Q, a, b, g - 0.6, sill, -0.3, 0.02, K.base, 'ft'); box(B, Q, a, u0, sill, head, -0.3, 0.02, K.wall, 'fr'); box(B, Q, u1, b, sill, head, -0.3, 0.02, K.wall, 'fl'); box(B, Q, u0, u1, y1, head, -0.3, 0.02, K.wall, 'fd');
      // rounded pier between two windows
      if (i) for (let k = 0; k < 4; k++) { const [p, q] = [k, k + 1].map((e) => [a - 0.17 * Math.cos((e * Math.PI) / 4), 0.02 + 0.17 * Math.sin((e * Math.PI) / 4)]); B.oquad(Q(p[0], sill - 0.1, p[1]), Q(q[0], sill - 0.1, q[1]), Q(q[0], head, q[1]), Q(p[0], head, p[1]), scale(K.wall, 1.03), Q.dir((p[0] + q[0]) / 2 - a, 0, (p[1] + q[1]) / 2 - 0.02)); }
      room(B, Q, u0, u1, sill, y1, -0.1, 3, i + 7 * s + 60, K.tint); B.use('pane'); B.pat = -1; box(B, Q, u0, u1, sill, y1, -0.06, -0.06, PANE[i % 3], 'f'); paint();
      for (const [p, q] of [[u0 - 0.05, u0 + 0.09], [u1 - 0.09, u1 + 0.05]]) box(B, Q, p, q, sill, y1, -0.08, 0.14, K.cream, 'flr'); box(B, Q, u0 - 0.05, u1 + 0.05, y1 - 0.13, y1, -0.08, 0.14, K.cream, 'fbd'); if (!door) box(B, Q, u0 - 0.05, u1 + 0.05, sill, sill + 0.12, -0.08, 0.16, K.cream, 'ftd');
      if (door) { const m = (u0 + u1) / 2; for (const u of [u0 + 0.12, m, u1 - 0.12]) box(B, Q, u - 0.03, u + 0.03, sill, y1 - 0.7, -0.08, 0, K.steel, 'flr'); box(B, Q, u0, u1, y1 - 0.74, y1 - 0.66, -0.08, 0, K.steel, 'fd'); for (const u of [m - 0.12, m + 0.12]) box(B, Q, u - 0.015, u + 0.015, sill + 0.8, sill + 1.5, 0, 0.05, K.cream, 'flr'); }
      else if (hash(i, s + 3) < 0.55 || s === 1) { const r = 0.42, u = s === 1 ? u0 + (u1 - u0) * 0.27 : (u0 + u1) / 2 + 0.25, y = y1 - 0.75; const c = -0.05, col = hash(i, s + 8) < 0.7 ? K.blue : K.orange; for (let k = 0; k < 14; k++) { const e = (k * Math.PI) / 7, f = ((k + 1) * Math.PI) / 7; B.otri(Q(u, y, c), Q(u + r * Math.cos(e), y + r * Math.sin(e), c), Q(u + r * Math.cos(f), y + r * Math.sin(f), c), col, Q.dir(0, 0, 1)); } }
    }
  }
  // floor of the terrace, the inner face of its parapet is the ribbed one's back
  const W = makeFrame([0, 0], [1, 0], [0, 1]); B.F = W; deck({ B }, W, O3.terrace, floor, K.pave);
  // the restaurant: glass between dark posts under the slab at the foot of the tower
  const { Q, L } = o3Rest(), R = O3.rest, [y0, y1] = R.slab, w = L / R.bays; B.F = Q; paint();
  box(B, Q, -0.6, L + 0.4, y0, y1, -3.4, 0, K.slab, near ? 'flrtd' : 'ftd'); box(B, Q, 0, L, floor - 0.4, floor + 0.02, -3.2, -0.1, K.pave, 'ft');
  if (!near) { B.use('glass'); box(B, Q, 0, L, floor, y0, R.back - 0.1, R.back, PANE[0], 'f'); B.pat = 0; return; }
  for (let i = 0; i < R.bays; i++) {
    const a = i * w, b = a + w, door = i === R.door || i === R.door + 3; room(B, Q, a + 0.05, b - 0.05, floor + 0.02, y0, R.back - 0.1, 2.3, i + 90, K.wood); B.use('pane'); B.pat = -1; box(B, Q, a, b, floor, y0, R.back - 0.05, R.back - 0.05, PANE[i % 3], 'f'); paint();
    box(B, Q, a - 0.05, a + 0.05, floor, y0, R.back - 0.1, R.back + 0.05, K.black, 'flr'); box(B, Q, a, b, y0 - 0.28, y0, R.back - 0.06, R.back + 0.03, K.black, 'fd'); if (!door) box(B, Q, a, b, floor, floor + 0.32, R.back - 0.06, R.back + 0.03, K.black, 'ft');
    else { const m = (a + b) / 2; box(B, Q, m - 0.03, m + 0.03, floor, y0 - 0.28, R.back - 0.06, R.back + 0.03, K.black, 'flr'); for (const u of [m - 0.13, m + 0.13]) box(B, Q, u - 0.015, u + 0.015, floor + 0.8, floor + 1.35, R.back + 0.03, R.back + 0.08, K.steel, 'flr'); }
  }
  box(B, Q, L - 0.05, L + 0.05, floor, y0, R.back - 0.1, R.back + 0.05, K.black, 'flr'); for (const u of [0, L]) box(B, Q, u - 0.12, u + 0.12, floor, y0, -3.2, R.back, K.slab, 'flr');
  B.pat = 0;
}
/** The surveyed walls of the low house, its roof under the terrace and the low roof where the restaurant's slab is. */
export const o3Hide = () => [...o3Fronts().flatMap(({ Q, L }) => strips(Q, [[[0, 0], [L, 0]]], 0.5, 0.5)), O3.terrace.flat(), rectRing(o3Rest().Q, [-0.6, o3Rest().L + 0.4, -3.4, 5.5])];
export const o3Details = () => o3Fronts().flatMap(({ Q, L }) => strips(Q, [[[0, 0], [L, 0]]], DETAIL, 0.8));
export function o3Colliders() {
  const { Q, L } = o3Rest(), ring = (F, a, b, c, d) => [[a, c], [b, c], [b, d], [a, d]].map(([u, v]) => { const p = F(u, 0, v); return [p[0], p[2]]; }), mid = (a, b) => ({ x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, y: O3.floor }), [p, q, r, s, t, v] = O3.terrace;
  return {
    decks: [{ pts: [mid(p, v), mid(q, t), mid(r, s)], width: 9 }],
    solids: [...o3Fronts().map(({ Q: F, L: l }) => ({ ring: ring(F, 0, l, -0.3, 0.1), y0: 446.5, y1: O3.top })), { ring: ring(Q, 0, L, -3.2, O3.rest.back), y0: O3.floor - 0.5, y1: O3.rest.slab[1] }],
  };
}

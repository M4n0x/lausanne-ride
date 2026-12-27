// The red snack kiosk at the foot of the Escalier de l'Université (report 127): boards, posts, windows, striped awning and pale roof round the
// plain body the map gives (building 342265189). Outline: OpenStreetMap; looks: Commons photo of the stair. ASSUMED: the sides that photo does not show.
import { box, Builder, makeFrame, rgb } from '../hero-palud/geom.js';

export const KIOSK = { ring: [[-58.78, -985.75], [-57.44, -983.13], [-59.08, -980.58], [-62.11, -980.74], [-63.48, -983.43], [-61.8, -985.96]], base: 500.0, top: 502.95, out: 0.14, eave: 0.42, open: [3, 4, 5] };   // open: sides to the square
const K = { board: rgb('#8f4030'), groove: rgb('#753327'), post: rgb('#64281f'), plinth: rgb('#4a201c'), pane: rgb('#20282c'), blind: rgb('#b3b3ac'), sill: rgb('#8d9497'), fascia: rgb('#2f2724'), roof: rgb('#c8c5b4'), rib: rgb('#6d6a60'), awning: rgb('#56242c'), stripe: rgb('#6f7a76') };

/** The sides: a frame each (u along it, c outward from the body's wall) and its length. */
export function sides({ ring } = KIOSK) {
  const mx = ring.reduce((s, p) => s + p[0], 0) / ring.length, mz = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  return ring.map((a, i) => {
    let b = ring[(i + 1) % ring.length], t = [b[0] - a[0], b[1] - a[1]]; const L = Math.hypot(...t); t = [t[0] / L, t[1] / L];
    if (-t[1] * (a[0] - mx) + t[0] * (a[1] - mz) < 0) { [a, b] = [b, a]; t = [-t[0], -t[1]]; }
    return { F: makeFrame(a, t, [-t[1], t[0]]), L };
  });
}

/** Adds the kiosk to the mesh of the square (mesh.js). */
export function kiosk(kit, steel) {
  const B = new Builder();
  const { base, top, out: o, eave, ring, open } = KIOSK, y0 = base - 0.4, w0 = base + 1.12, w1 = base + 1.95, w2 = base + 2.42, f0 = top - 0.3;
  const S = sides(), mx = ring.reduce((s, p) => s + p[0], 0) / ring.length, mz = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  S.forEach(({ F, L }, i) => {
    B.F = F; const e = o * 0.58, front = open.includes(i);           // (the sides meet at the corners of a hexagon)
    box(B, F, -e, L + e, y0, base + 0.22, 0, o + 0.02, K.plinth, 'ft');
    box(B, F, -e, L + e, base + 0.22, front ? w0 : f0, 0, o, K.board, 'ft');
    for (let u = 0.2; u < L - 0.1; u += 0.24) box(B, F, u, u + 0.05, base + 0.24, (front ? w0 : f0) - 0.03, o, o + 0.012, K.groove, 'flr');
    if (front) {
      box(B, F, -e, L + e, w0, w1, 0, o - 0.05, K.pane, 'f'); box(B, F, -e, L + e, w1, w2, 0, o - 0.03, K.blind, 'fd'); box(B, F, -e, L + e, w2, f0, 0, o, K.board, 'fd');
      box(B, F, -e, L + e, w0 - 0.04, w0, 0, o + 0.05, K.sill, 'ftd');
      for (const k of [1, 2]) box(B, F, (L * k) / 3 - 0.02, (L * k) / 3 + 0.02, w0, w2, 0, o - 0.01, K.sill, 'flr');
    }
    for (const u of [-e, L + e - 0.09]) box(B, F, u, u + 0.09, y0, f0, 0, o + 0.03, K.post, 'flr');
    const g = eave * 0.58; box(B, F, -g, L + g, f0, top, 0, eave, K.fascia, 'fd');
    // the pale roof, nearly flat, up to its middle
    B.otri(F(-g, top, eave), F(L + g, top, eave), [mx, top + 0.38, mz], K.roof, [0, 1, 0]);
    B.oquad(F(-g + 0.03, top + 0.03, eave - 0.05), F(-g + 0.11, top + 0.03, eave - 0.05), [mx, top + 0.42, mz], [mx, top + 0.42, mz], K.rib, [0, 1, 0]);
  });
  // the awning, rolled out a little over the long side to the square
  const { F, L } = S[4], n = 14; B.F = F;
  for (let k = 0; k < n; k++) { const [u, v] = [(L * k) / n, (L * (k + 1)) / n], c = k % 2 ? K.stripe : K.awning; B.oquad(F(u, f0 - 0.02, eave), F(v, f0 - 0.02, eave), F(v, f0 - 0.2, eave + 0.45), F(u, f0 - 0.2, eave + 0.45), c, [0, 1, 0]); B.oquad(F(u, f0 - 0.2, eave + 0.45), F(v, f0 - 0.2, eave + 0.45), F(v, f0 - 0.36, eave + 0.45), F(u, f0 - 0.36, eave + 0.45), c, F.dir(0, 0, 1)); }
  const { pos, nrm, col } = B.p, i0 = kit.pos.length / 3;
  for (let i = 0; i < pos.length; i++) { kit.pos.push(pos[i]); kit.nrm.push(nrm[i]); kit.col.push(col[i]); }
  for (let i = 0; i < pos.length / 3; i++) { kit.mat.push(col[3 * i] === K.pane[0] ? steel : 0, 0, 0); kit.idx.push(i0 + i); }     // (its panes shine like the steel)
}

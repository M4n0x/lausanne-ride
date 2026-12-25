// Piscine de Mon-Repos (indoor swimming pool of the city, opened 1972; w19, report 49). Owner: hero-palud.
// Measured in the 2025 laser survey: hall, low wing, porch, terrace and its steps, tower, shed roofs. The hall is 24 x 26 bays of 2.16 m.
// From photos: fins, two storeys of glass and ribbed fascia of the lake front, entrance with its letters, the hall with its columns, basins and lanes.
// No photo shows the outside of the street and east fronts (the same bays go on there) nor the foot of the low wing on the park side (plain concrete).
// Frame: u to the right when seen from the lake (east), y up, c outward to the lake.
import { box, moulding, revolve, subFrame, makeFrame, inscription, rgb, hash } from './geom.js';

const A = (31.62 * Math.PI) / 180;
export const PM = {
  see: false, // true: panes one looks through, with the hall behind them. Costs 0.1 ms a frame from the lawn and 0.3 ms at the glass (1600 x 900), closed glass 0.07 ms
  frame: { o: [505, -630], t: [Math.cos(A), Math.sin(A)], n: [-Math.sin(A), Math.cos(A)] }, bay: 2.16,
  hall: { u0: -12.72, u1: 39.12, c0: -20.48, c1: 35.63, base: 511.4, top: 525.92, fascia: 522.0, band: [515.05, 515.8], mull: 518.9, sill: 512.3, fin: 0.62 },
  roof: { valleys: [-17.7, -9.3, -0.85, 7.6, 16.05, 24.5, 32.95], low: 525.5, high: 525.88, crest: 2.9 },
  inside: { floor: 512.12, ceil: 521.9, north: -14, closed: [-8.2, -7.6, 35.8, -9.6] },
  low: { u0: -35.47, u1: -12.72, c0: -10.63, c1: 8.97, base: 511.8, floor: 518.03, top: 524.5, fascia: 521.8, trans: 520.95 },
  porch: { u0: -37.75, c0: -5.1, c1: -0.8, top: 520.45 },
  terrace: { u0: -49.3, c0: -6.3, c1: 9.2, y: 518.05, steps: { u: -50.6, n: 4, c1: -0.6, y: 517.4 }, mid: 0.55 },
  tower: { low: [-23.1, -17.9, -20.7, -16.3, 524.85], high: [-21.6, -17.0, -24.3, -19.9, 526.3] },
  pools: { main: [-6.6, 8.9, 4.4, 29.4], learn: [15.5, 31.5, -9.5, 3.0], dive: [18.6, 31.0, 14.5, 25.5] },
};
export const pmFrame = () => makeFrame(PM.frame.o, PM.frame.t, PM.frame.n);

const K = {
  fin: rgb('#a9aeaa'), alu: rgb('#a7adae'), plinth: rgb('#94807a'), fascia: rgb('#65514f'), rib: rgb('#4c3c3c'), edge: rgb('#4a4a4b'), glass: rgb('#1a2126'), pane: rgb('#2c3a40'), concrete: rgb('#a19f97'), dark: rgb('#2b2b2c'),
  sheet: rgb('#737a7f'), seam: rgb('#4e5458'), panel: rgb('#454d60'), line: rgb('#9aa3ad'), gap: rgb('#2d2e30'), aggregate: rgb('#8b8276'), paving: rgb('#6b6966'), white: rgb('#dfe0de'),
  tiles: rgb('#b7ac9c'), ceil: rgb('#7d6a55'), slat: rgb('#5f5042'), water: rgb('#2c86a4'), lane: rgb('#173a52'), rope: rgb('#b0312e'), wood: rgb('#7a4a30'), orange: rgb('#c4552f'), canvas: rgb('#e2e0d8'), navy: rgb('#2a2f55'), wicker: rgb('#a58d66'), green: rgb('#40602c'), blue: rgb('#1f4c9a'),
};
const up = [0, 1, 0];

/** One long front of the hall: `n` bays of glass between fins under the ribbed fascia; `from`: metres along it where the low wing ends. */
function front(B, Fs, len, near, { from = 0, solid = false, see = true } = {}) {
  const H = PM.hall, g = -0.68, n = Math.round((len - from) / PM.bay); B.F = Fs;
  B.use('paint'); box(B, Fs, 0, len, H.fascia, H.top - 0.12, -0.05, 0, K.fascia, near ? 'fd' : 'f'); box(B, Fs, 0, len, H.top - 0.12, H.top, -0.45, 0.03, K.edge, near ? 'fbt' : 'ft');
  if (near) for (let u = 0.15; u < len - 0.05; u += 0.24) box(B, Fs, u - 0.045, u + 0.045, H.fascia, H.top - 0.14, 0, 0.004, K.rib, 'f');
  B.quad(Fs(from, H.fascia, g), Fs(len, H.fascia, g), Fs(len, H.fascia, 0), Fs(from, H.fascia, 0), K.dark);
  box(B, Fs, from, len, H.base, H.sill, g - 0.05, g + 0.04, K.plinth, near ? 'ft' : 'f');
  box(B, Fs, from, len, ...H.band, g - 0.03, g + 0.03, K.alu, near ? 'fbtd' : 'f');
  const clear = near && see && !solid; B.use(clear ? 'pane' : 'glass');
  for (const [a, b] of [[H.sill, H.band[0]], [H.band[1], H.fascia]]) if (clear) for (let i = 0; i < n; i++) box(B, Fs, from + i * PM.bay, from + (i + 1) * PM.bay, a, b, g, g, K.pane, 'f'); else box(B, Fs, from, len, a, b, g, g, K.glass, 'f');
  B.use('paint');
  if (near) box(B, Fs, from, len, H.mull - 0.05, H.mull + 0.05, g - 0.02, g + 0.06, K.alu, 'fbtd');
  for (let i = 0; i <= n; i++) {
    const u = Math.min(len - 0.12, Math.max(from + 0.12, from + i * PM.bay)); if (!near && i % 2) continue; const w = near ? 0.11 : 0.2;
    box(B, Fs, u - w, u + w, H.base, H.fascia, g, -0.06, K.fin, near ? 'flrb' : 'flr');
    if (near) { box(B, Fs, u - w - 0.02, u + w + 0.02, H.base, H.sill + 0.02, g, -0.03, K.plinth, 'flrt'); for (const s of [-1, 1]) box(B, Fs, u + s * (w + 0.03) - 0.03, u + s * (w + 0.03) + 0.03, H.sill, H.fascia, g - 0.02, g + 0.05, K.alu, 'f'); }
  }
  B.use('stone');
}

/** Shed roof of the hall under its solar panels. */
function hallRoof(B, F, near) {
  const H = PM.hall, R = PM.roof, a = H.u0 + 0.4, b = H.u1 - 0.4, S = []; B.F = F; B.use('paint');
  R.valleys.forEach((v, i) => { if (!i) S.push([H.c0 + 0.4, 525.7, v, R.low]); S.push([v, R.low, v + R.crest, R.high], [v + R.crest, R.high, R.valleys[i + 1] ?? H.c1 - 0.4, i + 1 < R.valleys.length ? R.low : 525.7]); });
  for (const [c, y, d, z] of S) {
    if (!near) { B.oquad(F(a, y, c), F(b, y, c), F(b, z, d), F(a, z, d), K.panel, up); continue; }
    B.oquad(F(a, y - 0.1, c), F(b, y - 0.1, c), F(b, z - 0.1, d), F(a, z - 0.1, d), K.gap, up);
    const L = d - c, rows = Math.max(1, Math.round(L / 1.05)), m = 0.22, at = (u, k, h = 0) => F(u, y + (z - y) * k + h, c + L * k);
    for (const [p, q] of [[a + 0.7, 11.75], [12.35, b - 0.5]]) {
      B.oquad(at(p, m / L), at(q, m / L), at(q, 1 - m / L), at(p, 1 - m / L), K.panel, up);
      const nu = Math.round((q - p) / 1.7), w = 0.028;
      for (let i = 0; i <= nu; i++) { const u = p + ((q - p) * i) / nu; B.oquad(at(u - w, m / L, 0.012), at(u + w, m / L, 0.012), at(u + w, 1 - m / L, 0.012), at(u - w, 1 - m / L, 0.012), K.line, up); }
      for (let j = 0; j <= rows; j++) { const k = (m + ((L - 2 * m) * j) / rows) / L, e = w / L; B.oquad(at(p, k - e, 0.014), at(q, k - e, 0.014), at(q, k + e, 0.014), at(p, k + e, 0.014), K.line, up); }
    }
  }
  B.use('stone');
}

function inside(B, F) {
  const H = PM.hall, I = PM.inside, P = PM.pools, f = I.floor, a = H.u0 + 0.75, b = H.u1 - 0.75, d = H.c1 - 0.75, n = I.north; B.F = F;
  // floor round the three basins
  B.use('paint'); const holes = Object.values(P), us = [a, b, ...holes.flatMap((h) => h.slice(0, 2))].sort((x, y) => x - y), cs = [n, d, ...holes.flatMap((h) => h.slice(2))].sort((x, y) => x - y);
  for (let j = 0; j + 1 < cs.length; j++) for (let i = 0; i + 1 < us.length; i++) { const u = (us[i] + us[i + 1]) / 2, c = (cs[j] + cs[j + 1]) / 2; if (!holes.some((h) => u > h[0] && u < h[1] && c > h[2] && c < h[3])) box(B, F, us[i], us[i + 1], f, f, cs[j], cs[j + 1], K.tiles, 't'); }
  for (const h of holes) { B.use('glass'); box(B, F, h[0], h[1], f - 0.12, f - 0.08, h[2], h[3], K.water, 't'); B.use('paint'); for (const [p, q, r, s, k] of [[h[0], h[1], h[2], h[2], 'f'], [h[0], h[1], h[3], h[3], 'b'], [h[0], h[0], h[2], h[3], 'r'], [h[1], h[1], h[2], h[3], 'l']]) box(B, F, p, q, f - 0.12, f, r, s, K.blue, k); }
  // six lanes towards the lake: dark lines, ropes, starting blocks
  const M = P.main, w = (M[1] - M[0]) / 6;
  for (let i = 0; i < 6; i++) { const u = M[0] + (i + 0.5) * w; box(B, F, u - 0.13, u + 0.13, f - 0.08, f - 0.075, M[2] + 2, M[3] - 2, K.lane, 't'); box(B, F, u - 0.3, u + 0.3, f, f + 0.5, M[3] + 0.15, M[3] + 0.65, K.white, 'fblr'); B.oquad(F(u - 0.3, f + 0.5, M[3] + 0.1), F(u + 0.3, f + 0.5, M[3] + 0.1), F(u + 0.3, f + 0.68, M[3] + 0.8), F(u - 0.3, f + 0.68, M[3] + 0.8), K.blue, up); if (i) box(B, F, M[0] + i * w - 0.05, M[0] + i * w + 0.05, f - 0.08, f + 0.02, M[2], M[3], i % 2 ? K.rope : K.white, 'lrt'); }
  // diving platform at the deep basin
  B.use('stone'); const D = P.dive, m = (D[2] + D[3]) / 2; box(B, F, D[1] + 0.9, D[1] + 1.7, f, f + 2.9, m - 0.5, m + 0.5, K.white, 'fblr'); box(B, F, D[1] - 1.2, D[1] + 2.4, f + 2.8, f + 3.0, m - 1, m + 1, K.white, 'fblrtd'); box(B, F, D[1] - 1.0, D[1] + 1.5, f + 0.9, f + 1.05, m + 2, m + 3, K.white, 'fblrtd');
  // closed corners towards the street and a plinth along the park: the ground outside stands up to 5 m higher there
  const [w1, c1, e1, c2] = I.closed; box(B, F, a, w1, f, I.ceil, n, c1, K.concrete, 'fr'); box(B, F, e1, b, f, I.ceil, n, c2, K.concrete, 'fl'); box(B, F, b - 2, b, f, f + 0.9, c2, 10, K.white, 'flt');
  // concrete columns before the glass, wooden ceiling, back wall with the gallery behind glass, steps and panels on the west side
  for (let i = 0; i <= 6; i++) { const u = H.u0 + (i * 4 + (i ? 0 : 0.9)) * PM.bay - (i === 6 ? 1.9 : 0); box(B, F, u - 0.3, u + 0.3, f, I.ceil, d - 1.9, d - 1.2, K.concrete, 'fblr'); }
  for (let i = 1; i <= 5; i++) { const c = d - 1.5 - i * 4 * PM.bay; if (c > n) box(B, F, b - 1.9, b - 1.2, f, I.ceil, c - 0.3, c + 0.3, K.concrete, 'fblr'); }
  B.use('paint'); box(B, F, a, b, I.ceil, I.ceil, n, d, K.ceil, 'd'); for (let c = n + 1; c < d; c += 2.16) box(B, F, a, b, I.ceil - 0.05, I.ceil - 0.04, c - 0.06, c + 0.06, K.slat, 'd'); for (let u = a + 2; u < b; u += 4.32) box(B, F, u - 0.05, u + 0.05, I.ceil - 0.06, I.ceil - 0.05, n, d, K.slat, 'd');
  B.use('stone'); box(B, F, a, b, f, 517.9, n - 0.1, n, K.concrete, 'f'); box(B, F, a, b, 517.9, 518.3, n - 0.1, n + 0.9, K.white, 'fd'); B.use('glass'); box(B, F, a, b, 518.3, I.ceil, n - 0.1, n, K.glass, 'f'); B.use('paint'); for (let u = a; u < b; u += PM.bay) box(B, F, u - 0.05, u + 0.05, 518.3, I.ceil, n, n + 0.08, K.alu, 'flr');
  const L = PM.low; box(B, F, a, a + 0.05, f, I.ceil, n, L.c1, K.concrete, 'r');
  for (let i = 0; i < 4; i++) box(B, F, a, a + 2.4 - i * 0.6, f + i * 0.4, f + (i + 1) * 0.4, 3, d, K.white, 'frtb'); box(B, F, a, a + 0.1, f + 1.6, 515.05, 3, d, K.wood, 'rt'); for (let c = 12; c < 26; c += 0.75) box(B, F, a + 0.1, a + 0.2, f + 1.8, f + 2.8, c, c + 0.42, hash(Math.round(c * 4)) > 0.5 ? K.orange : K.white, 'rfb');
  B.use('stone');
}

/** Low wing: restaurant and entrance, a storey of glass under the same ribbed fascia, over a plain foot on the park side. */
function lowWing(B, F, near) {
  const L = PM.low, P = PM.porch, bay = PM.bay;
  const sides = [[subFrame(F, L.u0, L.c0, 0, 1), L.c1 - L.c0, 'west'], [subFrame(F, L.u0, L.c1, 1, 0), L.u1 - L.u0, 'park'], [subFrame(F, L.u1, L.c0, -1, 0), L.u1 - L.u0, 'street']];
  for (const [Fs, len, k] of sides) {
    B.F = Fs; B.use('paint'); box(B, Fs, 0, len, L.fascia, L.top - 0.1, -0.05, 0, K.fascia, near ? 'fd' : 'f'); box(B, Fs, -0.02, len + 0.02, L.top - 0.1, L.top, -0.4, 0.03, K.edge, near ? 'fbt' : 'ft');
    if (near) for (let u = 0.12; u < len; u += 0.24) box(B, Fs, u - 0.045, u + 0.045, L.fascia, L.top - 0.12, 0, 0.004, K.rib, 'f');
    B.quad(Fs(0, L.fascia, -0.7), Fs(len, L.fascia, -0.7), Fs(len, L.fascia, 0), Fs(0, L.fascia, 0), K.dark);
    B.use('stone'); box(B, Fs, 0, len, L.base, L.floor + 0.12, -0.75, k === 'park' ? 0.05 : -0.6, K.concrete, 'ft');
    B.use('glass'); box(B, Fs, 0, len, L.floor + 0.12, L.fascia, -0.75, -0.66, K.glass, 'f'); B.use('paint');
    if (near) box(B, Fs, 0, len, L.trans - 0.05, L.trans + 0.05, -0.66, -0.58, K.alu, 'ftd');
    const n = Math.round(len / bay); for (let i = 0; i <= n; i++) { const u = Math.min(len - 0.08, Math.max(0.08, (i * len) / n)); if (near || i % 2 === 0) box(B, Fs, u - 0.08, u + 0.08, L.floor, L.fascia, -0.66, -0.4, K.alu, 'flr'); }
    if (k === 'park') { B.use('stone'); box(B, Fs, 0, len, 517.65, 517.95, 0, 0.75, K.concrete, 'flrtd'); B.use('paint'); box(B, Fs, 0, len, 521.0, 521.1, 0.62, 0.72, K.white, near ? 'fbtd' : 'f'); if (near) for (let u = 0.1; u < len; u += bay * 1.5) box(B, Fs, u - 0.03, u + 0.03, 521.02, 521.08, -0.4, 0.62, K.white, 'lrtd'); if (near) for (let u = 0; u < len; u += 1.08) box(B, Fs, u - 0.02, u + 0.02, 517.95, 518.95, 0.68, 0.71, K.white, 'flr'); box(B, Fs, 0, len, 518.92, 518.97, 0.66, 0.72, K.white, near ? 'fbtd' : 'f'); }
    if (k === 'west' && near) inscription(B, Fs, 'PISCINE DE MON-REPOS', 5.0, 523.42, 0.5, 0.03, K.white);
  }
  // roof: grey sheets with seams, two flat sheds
  B.F = F; B.use('paint'); const S = [[L.c0 + 0.35, 524.22], [-6.95, 524.45], [-0.9, 524.3], [1.75, 524.3], [6.8, 524.42], [L.c1 - 0.35, 524.3]];
  for (let i = 0; i + 1 < S.length; i++) { const [c, y] = S[i], [d, z] = S[i + 1]; B.oquad(F(L.u0 + 0.35, y, c), F(L.u1, y, c), F(L.u1, z, d), F(L.u0 + 0.35, z, d), K.sheet, up); }
  if (near) { for (const c of [-6.95, 1.75]) box(B, F, L.u0 + 0.35, L.u1, 524.3, 524.47, c - 0.08, c + 0.08, K.seam, 'tfb'); for (let u = L.u0 + 0.35 + 0.6; u < L.u1; u += 0.6) for (let i = 0; i + 1 < S.length; i++) { const [c, y] = S[i], [d, z] = S[i + 1]; B.oquad(F(u, y + 0.02, c), F(u + 0.03, y + 0.02, c), F(u + 0.03, z + 0.02, d), F(u, z + 0.02, d), K.seam, up); } }
  // porch with sliding doors
  const Fp = subFrame(F, P.u0, P.c0, 0, 1), w = P.c1 - P.c0; B.F = F; B.use('paint'); box(B, F, P.u0 - 0.1, L.u0 + 0.7, P.top - 0.3, P.top, P.c0 - 0.1, P.c1 + 0.1, K.alu, 'fblrtd');
  B.use('glass'); box(B, F, P.u0, L.u0 + 0.7, L.floor, P.top - 0.3, P.c0, P.c1, K.glass, 'fbl'); B.use('paint');
  if (near) { B.F = Fp; for (const u of [0.05, 0.75, w / 2 - 0.02, w / 2 + 0.02, w - 0.75, w - 0.05]) box(B, Fp, u - 0.05, u + 0.05, L.floor, P.top - 0.3, 0, 0.06, K.white, 'flr'); box(B, Fp, 0, w, L.floor, L.floor + 0.1, 0, 0.06, K.white, 'ft'); for (const u of [0.4, w - 0.4]) box(B, Fp, u - 0.25, u + 0.25, 519.3, 519.9, 0.02, 0.05, K.blue, 'f'); B.F = F; for (const c of [P.c0, P.c1]) box(B, F, P.u0, P.u0 + 0.1, L.floor, P.top, c - 0.05, c + 0.05, K.white, 'fbl'); }
  B.use('stone');
}

function terrace(B, F, near) {
  const T = PM.terrace, L = PM.low, S = T.steps; B.F = F; B.use('stone'); B.pat = 0;
  box(B, F, T.u0, L.u0 + 0.75, PM.low.base, T.y, T.c0, T.c1, K.aggregate, 'fblr'); box(B, F, T.u0, L.u0 + 0.75, T.y, T.y, T.c0, T.mid, K.aggregate, 't'); box(B, F, T.u0, L.u0 + 0.75, T.y, T.y, T.mid, T.c1, K.paving, 't');
  const run = (T.u0 - S.u) / S.n; for (let i = 0; i < S.n; i++) box(B, F, S.u + i * run, T.u0, L.base, S.y + ((T.y - S.y) * (i + 1)) / (S.n + 0), T.c0, S.c1, K.aggregate, 'fblt');
  // planters round the terrace, railing at the edge over the park
  for (const [a, b, c, d, h] of [[-42.2, -38.3, T.mid - 0.45, T.mid + 0.05, 0.45], [T.u0, -42.2, T.mid - 0.2, T.mid + 0.05, 0.4], [T.u0, T.u0 + 0.5, S.c1, T.c1, 0.5], [T.u0 + 0.5, -37.2, T.c1 - 0.5, T.c1, 0.5]]) { box(B, F, a, b, T.y, T.y + h, c, d, K.aggregate, 'fblrt'); }
  B.use('paint'); const y = T.y + 1.05;
  box(B, F, T.u0 + 0.2, L.u0 + 0.2, y, y + 0.05, T.c1 - 0.27, T.c1 - 0.22, K.dark, near ? 'fbtd' : 'f'); box(B, F, T.u0 + 0.22, T.u0 + 0.27, y, y + 0.05, S.c1, T.c1 - 0.25, K.dark, near ? 'lrtd' : 'l');
  if (near) {
    for (let u = T.u0 + 0.25; u < L.u0 + 0.2; u += 1.4) box(B, F, u - 0.02, u + 0.02, T.y, y, T.c1 - 0.27, T.c1 - 0.23, K.dark, 'fblr'); for (let c = S.c1; c < T.c1; c += 1.4) box(B, F, T.u0 + 0.23, T.u0 + 0.27, T.y, y, c - 0.02, c + 0.02, K.dark, 'fblr');
    for (const c of [S.c1 - 0.1]) { box(B, F, S.u - 0.05, S.u, S.y, S.y + 1.05, c - 0.025, c + 0.025, K.dark, 'fblr'); box(B, F, T.u0, T.u0 + 0.05, T.y, T.y + 0.95, c - 0.025, c + 0.025, K.dark, 'fblr'); B.oquad(F(S.u, S.y + 1.05, c), F(T.u0 + 0.05, T.y + 0.95, c), F(T.u0 + 0.05, T.y + 0.88, c), F(S.u, S.y + 0.98, c), K.dark, F.dir(0, 0, 1)); B.oquad(F(S.u, S.y + 1.05, c - 0.03), F(T.u0 + 0.05, T.y + 0.95, c - 0.03), F(T.u0 + 0.05, T.y + 0.95, c + 0.03), F(S.u, S.y + 1.05, c + 0.03), K.dark, up); }
    // tables and wicker chairs
    for (const [u, c] of [[-48.0, 1.9], [-48.0, 3.5], [-48.0, 5.1], [-48.0, 6.7], [-45.4, 2.6], [-45.4, 5.6], [-41.2, 3.0], [-39.4, 5.4]]) { box(B, F, u - 0.35, u + 0.35, T.y + 0.7, T.y + 0.74, c - 0.35, c + 0.35, K.canvas, 'fblrtd'); box(B, F, u - 0.03, u + 0.03, T.y, T.y + 0.7, c - 0.03, c + 0.03, K.dark, 'fblr'); for (const s of [-1, 1]) { const v = u + s * 0.75; box(B, F, v - 0.24, v + 0.24, T.y + 0.42, T.y + 0.47, c - 0.24, c + 0.24, K.wicker, 'fblrtd'); box(B, F, v + s * 0.2 - 0.02, v + s * 0.2 + 0.02, T.y, T.y + 0.88, c - 0.24, c + 0.24, K.wicker, 'fblrt'); box(B, F, v - s * 0.2 - 0.02, v - s * 0.2 + 0.02, T.y, T.y + 0.42, c - 0.22, c + 0.22, K.dark, 'lr'); } }
  }
  parasol(B, F, -44.6, 4.1, 1.75, 520.5, 8, K.canvas, near); parasol(B, F, -40.1, 4.0, 3.6, 520.6, 4, K.orange, near); parasol(B, F, -23.2, -13.4, 1.25, 520.4, 12, K.orange, near);
  B.use('stone');
}
function parasol(B, F, u, c, r, y, n, col, near) {
  const top = F(u, y + 0.55, c), at = (k) => { const a = ((k + 0.5) * 2 * Math.PI) / n; return F(u + r * Math.cos(a), y, c + r * Math.sin(a)); }; B.use('paint');
  for (let k = 0; k < n; k++) { const p = at(k), q = at(k + 1); B.otri(p, q, top, col, up); if (near) B.oquad(p, q, [q[0], q[1] - 0.2, q[2]], [p[0], p[1] - 0.2, p[2]], col, [p[0] + q[0] - 2 * top[0], 0, p[2] + q[2] - 2 * top[2]]); }
  revolve(B, top[0], top[2], [[0.035, 518], [0.03, y + 0.6]], near ? 6 : 3, K.white, { cap: false });
}

export function buildPiscine(B, { lod = 'near', see = PM.see } = {}) {
  const near = lod === 'near', F = pmFrame(), H = PM.hall, W = H.u1 - H.u0, D = H.c1 - H.c0; B.pat = 0;
  front(B, subFrame(F, H.u0, H.c1, 1, 0), W, near, { see }); front(B, subFrame(F, H.u1, H.c1, 0, -1), D, near, { see }); front(B, subFrame(F, H.u1, H.c0, -1, 0), W, near, { solid: true });
  front(B, subFrame(F, H.u0, H.c0, 0, 1), D, near, { from: PM.low.c1 - H.c0, see });
  // west side north of the low wing: glass bays, too, dark
  const Fw = subFrame(F, H.u0, H.c0, 0, 1), nw = PM.low.c0 - H.c0; B.F = Fw; B.use('glass'); box(B, Fw, 0, nw, H.base, H.fascia, -0.7, -0.68, K.glass, 'f'); B.use('paint'); for (let i = 0; i <= 4; i++) { const u = Math.min(nw - 0.1, 0.12 + i * PM.bay); box(B, Fw, u - 0.11, u + 0.11, H.base, H.fascia, -0.68, -0.06, K.fin, 'flr'); } B.use('stone');
  hallRoof(B, F, near); lowWing(B, F, near); terrace(B, F, near); if (near && see) inside(B, F);
  // ventilation tower beside the drive
  B.F = F; for (const [a, b, c, d, y] of [PM.tower.low, PM.tower.high]) { B.use('stone'); box(B, F, a, b, 515, y - 0.35, c, d, K.concrete, 'fblr'); box(B, F, a - 0.08, b + 0.08, y - 0.35, y, c - 0.08, d + 0.08, K.concrete, near ? 'fblrtd' : 'fblrt', K.gap); if (near) { B.use('paint'); for (let k = 0; k < 6; k++) box(B, F, a + 0.4, b - 0.4, y - 1.6 + k * 0.18, y - 1.52 + k * 0.18, d, d + 0.05, K.gap, 'ftd'); } }
  B.use('stone'); B.F = null;
  return B;
}

/** What carries and stops the bicycle: { decks, circles, solids, rails } in world metres. The generic block's solid is cut down to the terrace there. */
export function pmColliders() {
  const F = pmFrame(), T = PM.terrace, L = PM.low, P = PM.porch, H = PM.hall, S = T.steps, xz = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; }, at = (u, c, y) => { const [x, z] = xz(u, c); return { x, z, y }; };
  const rect = (a, b, c, d) => [xz(a, c), xz(b, c), xz(b, d), xz(a, d)], m = (T.c0 + T.c1) / 2, ms = (T.c0 + S.c1) / 2, y1 = T.y + 1.1;
  return {
    decks: [{ pts: [at(T.u0, m, T.y), at(L.u0, m, T.y)], width: T.c1 - T.c0 }, { pts: [at(S.u, ms, S.y), at(T.u0 + 0.1, ms, T.y)], width: S.c1 - T.c0 }],
    circles: [[-44.6, 4.1], [-40.1, 4.0]].map(([u, c]) => ({ p: xz(u, c), r: 0.15, y0: T.y - 0.5, y1: T.y + 2.5 })),
    solids: [{ ring: rect(H.u0, H.u1, H.c0, H.c1), y0: 505, y1: H.top }, { ring: rect(L.u0, L.u1, L.c0, L.c1), y0: 505, y1: L.top }, { ring: rect(P.u0, L.u0, P.c0, P.c1), y0: 516, y1: P.top }],
    rails: [{ a: xz(T.u0 + 0.25, T.c1 - 0.25), b: xz(L.u0, T.c1 - 0.25), y0: T.y - 5.2, y1 }, { a: xz(T.u0 + 0.25, S.c1), b: xz(T.u0 + 0.25, T.c1 - 0.25), y0: T.y - 3, y1 }],
  };
}
/** The part of the merged block (pool, terrace and car park are one building in the survey) that the model replaces. */
export const pmHide = () => { const F = pmFrame(); return [[-50.2, 10.3], [-50.2, -7.2], [-36.4, -7.2], [-36.4, -11.6], [-13.4, -11.6], [-13.4, -21.2], [39.8, -21.2], [39.8, 36.4], [-13.4, 36.4], [-13.4, 10.3]].flatMap(([u, c]) => { const p = F(u, 0, c); return [p[0], p[2]]; }); };

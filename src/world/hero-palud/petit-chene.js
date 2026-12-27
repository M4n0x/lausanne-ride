// Rue du Petit-Chêne (w19, report 126): the fronts of the best-known street on foot between the station and Saint-François. Owner: hero-palud.
// Three models (foot, middle, top), so that only the near part is drawn in full. The survey keeps its volumes, roofs and colliders (block numbers: pipeline/hero-palud/build.mjs);
// new are the walls to the street. The real shops and their signs stay (keepShops), the model draws the bays between them.
// Lines and heights: footprints and laser survey of 2025. SEEN on free street photos of 2009 to 2024 (Panoramax, Wikimedia Commons, City of Lausanne) and on the aerial photo of 2023:
//   nos. 34, 32, 30, 28, 11, 27 with the canopy of the cinema, 9bis, the west corner of Rue du Midi 1, 22, 20 and 9.
// GUESSED (register of buildings: year, storeys; text sources): nos. 38 and 36 (seen from afar only), 28b, 26, 14, 12, 10 (known: neo-Gothic front of 1905, richly decorated), 8 and the front of the corner to Saint-François (its height is measured). The table of all houses, with what is known of each: pipeline/hero-palud/petit-chene.md
import { box, makeFrame, subFrame, revolve, rgb, mix } from './geom.js';
import { band, railing } from './kit.js';
import { edge, front, balcony, runLength, strips, DETAIL } from './fronts.js';
import { centred } from './etraz.js';

const W = makeFrame([0, 0], [1, 0], [0, 1]);
export const pcFrame = () => W;
const K = {
  dark: rgb('#1f2123'), steel: rgb('#34373a'), iron: rgb('#26282a'), rust: rgb('#8a4a2a'), white: rgb('#ecebe6'), cream: rgb('#d8cfb4'), creamT: rgb('#c6bc9e'), stone: rgb('#c9c3b2'), stoneT: rgb('#b3ad9c'), pale: rgb('#d6d2c6'),
  ochre: rgb('#cda472'), ochreT: rgb('#d9b988'), slate: rgb('#565a58'), tan: rgb('#b99c72'), tanT: rgb('#c8b18a'), travertine: rgb('#cdc3ae'), yellow: rgb('#dcd3a6'), grey: rgb('#a5a294'), greyD: rgb('#84837a'), shutter: rgb('#5c6e66'), shutterW: rgb('#d9d8d0'),
  shutterG: rgb('#23483c'), orange: rgb('#d9782e'), lemon: rgb('#d8cf8e'), pinkS: rgb('#d3a5a0'), bank: rgb('#b4afa1'), bankT: rgb('#c3beb0'), gothic: rgb('#c8b58e'), gothicT: rgb('#ddd0b0'), rose: rgb('#d3ab8c'), wood: rgb('#5b4030'), pathe: rgb('#f0a51e'), red: rgb('#b32a2c'), blue: rgb('#1d5fa8'), blueC: rgb('#5b8fb8'), glow: rgb('#f3cf8a'), green: rgb('#3f5c33'),
};
const G = K.dark;                                                              // frames of the shop windows

/** Fronts, left end first as seen from the street: line, ground at both ends, top of the wall. Ends and levels are those of the survey. */
export const PC = {
  bas: {
    n38: [[[-387.97, -389.72], [-378.86, -387.81], 449.6, 450.2, 474.5], [[-378.86, -387.81], [-377.09, -396.25], 450.2, 451.3, 474.5], [[-377.56, -396.35], [-372.04, -422.64], 451.4, 455.0, 471.3]],
    n36: [[[-371.61, -422.55], [-370.83, -426.26], 455.0, 455.4, 484.2], [[-369.33, -425.94], [-366.94, -437.19], 455.4, 456.6, 484.2]],
    gap36: [[-372.04, -422.64], [-371.61, -422.55], 455.0, 455.0, 484.2],
    row: [[-363.04, -428.44], [-338.6, -446.0], 456.0, 462.7, 463.1],
    side: [[-279.5, -450.4], [-300.47, -454.62], 465.4, 464.2, 483.0], corner: [[-300.47, -454.62], [-308.18, -450.17], 464.2, 463.0, 483.0], cheek: [[-308.18, -450.17], [-309.76, -442.33], 463.0, 463.0, 483.0],
    base: [[[-309.38, -448.08], [-319.5, -440.41], 462.7, 461.3, 470.1], [[-319.5, -440.41], [-333.53, -419.91], 461.3, 458.2, 470.1], [[-333.53, -419.91], [-336.6, -404.9], 458.2, 457.4, 470.1]],
  },
  mitte: {
    n34: [[-327.93, -462.45], [-314.0, -467.31], [-301.28, -471.75], 463.1, 463.9, 465.0, 482.9], n32: [[-301.28, -471.75], [-278.5, -479.69], 465.0, 467.3, 482.9], n30: [[-278.5, -479.69], [-257.15, -487.14], 467.3, 469.9, 482.9],
    n28b: [[-257.15, -487.14], [-249.4, -490.02], 469.9, 470.8, 479.05], n28: [[[-249.4, -490.02], [-235.0, -495.38], 470.8, 472.4, 482.1], [[-235.0, -495.38], [-224.1, -500.91], 472.4, 473.6, 482.1]],
    n26: [[[-224.1, -500.91], [-219.06, -503.46], 473.6, 474.2, 482.1], [[-219.06, -503.46], [-203.37, -512.89], 474.2, 476.3, 482.1]],
    n11: [[[-249.6, -474.2], [-255.49, -476.06], 470.3, 469.6, 486.7], [[-257.25, -476.05], [-265.01, -473.74], 469.4, 468.5, 487.0], [[-265.01, -473.74], [-271.8, -471.37], 468.5, 467.7, 488.3]],
    glass: [[-271.8, -471.37], [-277.6, -469.34], [-278.52, -468.41], [-279.22, -466.88], [-279.24, -465.6], [-278.93, -464.28], [-278.14, -463.27], [-277.36, -462.78], [-267.1, -458.63]], glassTop: 474.3,
    midi: [[-194.6, -491.76], [-210.04, -496.32], 475.8, 474.7, 492.0], midiW: [[-210.04, -496.32], [-221.02, -491.03], 474.7, 473.1, 492.2],
  },
  haut: {
    n22: [[[-203.37, -512.89], [-199.41, -515.12], 476.3, 476.9, 483.4], [[-199.41, -515.12], [-193.64, -519.05], 476.9, 477.9, 483.4], [[-193.64, -519.05], [-180.62, -531.24], 477.9, 480.7, 483.7]],
    n20: [[[-184.0, -533.82], [-179.41, -532.13], 480.8, 480.8, 491.3], [[-179.41, -532.13], [-171.48, -541.85], 480.8, 482.9, 491.3], [[-171.48, -541.85], [-171.09, -542.83], 482.9, 483.2, 491.3], [[-171.09, -542.83], [-171.48, -544.12], 483.2, 483.5, 491.3], [[-171.48, -544.12], [-172.75, -545.07], 483.5, 483.8, 491.3], [[-172.75, -545.07], [-181.2, -545.1], 483.8, 484.8, 491.3]],
    n9: [[[-158.94, -507.0], [-178.48, -519.14], 478.9, 479.6, 496.1], [[-178.48, -519.14], [-187.24, -510.54], 479.6, 477.6, 496.1], [[-187.24, -510.54], [-184.0, -501.41], 477.6, 476.5, 496.1], [[-184.0, -501.41], [-163.7, -495.21], 476.5, 476.3, 496.1]],
    n14: [[[-176.94, -552.09], [-166.83, -551.92], 484.4, 484.2, 493.6], [[-166.83, -551.92], [-164.89, -552.39], 484.2, 484.3, 493.4], [[-164.89, -552.39], [-162.73, -554.82], 484.3, 484.9, 493.3], [[-162.73, -554.82], [-161.66, -557.01], 484.9, 485.2, 493.3]],
    n12: [[-160.37, -556.64], [-157.79, -562.87], 485.3, 486.3, 495.8], gap10: [[-157.79, -562.87], [-156.97, -562.53], 486.3, 486.3, 501.4], n10: [[-156.97, -562.53], [-153.41, -571.12], 486.3, 487.8, 501.5], n8: [[-156.44, -571.23], [-154.25, -576.51], 488.1, 488.4, 502.1], n6: [[-153.46, -576.41], [-145.46, -595.86], 488.4, 491.9, 498.4],
  },
};
const isRun = (r) => Array.isArray(r[0]) && typeof r[0][0] === 'number' && typeof r[2] === 'number';
/** Short side of a front, where the old wall round the corner goes with it. */
const cheek = ({ B }, Q, u, y0, y1, col, f) => { B.F = Q; B.use('stone'); B.pat = -1; box(B, Q, u, u, y0, y1, -0.6, 0, col, f); };
/** All fronts of a part as [[a, b, ground at a, ground at b, top], …] */
export function pcRuns(part) {
  const out = [];
  for (const [k, r] of Object.entries(PC[part])) {
    if (k === 'glassTop') continue;
    if (k === 'glass') for (let i = 0; i + 1 < r.length; i++) out.push([r[i], r[i + 1], 467.2, 467.2, PC[part].glassTop, k]);
    else if (k === 'n34') out.push([r[0], r[1], r[3], r[4], r[6], k], [r[1], r[2], r[4], r[5], r[6], k]);
    else for (const q of isRun(r) ? [r] : r) out.push([...q, k]);
  }
  return out;
}
/** The bank opposite (nos. 1 and 3) is a model of hero-stfrancois; here only its show cases, on its wall: line, distance from the start. */
const CASES = [[[-162.22, -535.34], [-169.51, -527.97], 482.9, 481.2, [1.6, 4.2, 6.8]], [[-149.27, -560.64], [-162.22, -535.34], 486.6, 482.9, [17.5, 21.5, 25.5]]];
/** Bays the model draws in the ground floors: [x, z, x, z, kind], for the tests (between them stand the real shops). */
export const BAYS = { bas: [], mitte: [], haut: [] };

const at = (n, L, m = 1.6) => Array.from({ length: n }, (_, i) => (n < 2 ? L / 2 : m + ((L - 2 * m) * i) / (n - 1)));
/** Row of windows: where, sill, height, width. */
const win = (u, y, h, w = 1.15, o = {}) => ({ at: u, w, y0: y, y1: y + h, cols: 2, rows: 1, barW: 0.035, trimW: 0.13, ...o });
const smooth = (col, trim, o = {}) => ({ pat: -1, col, trim, reveal: trim, bar: K.white, ...o }), ashlar = (col, trim, o = {}) => ({ pat: 14, col, trim, reveal: trim, bar: K.white, ...o });

/** Two leaves beside every window of the rows. */
function shutters({ B, near }, Q, rows, col) {
  B.F = Q; B.use('paint'); B.pat = 0; const k = mix(col, [0, 0, 0], 0.28);
  for (const r of rows) for (const u of r.at) for (const s of [-1, 1]) {
    const w = r.w * 0.5, a = u + s * (r.w / 2 + 0.05), [x0, x1] = s < 0 ? [a - w, a] : [a, a + w]; box(B, Q, x0, x1, r.y0, r.y1, 0.02, 0.09, col, near ? 'flr' : 'f');
    if (near) box(B, Q, x0 + 0.06, x1 - 0.06, r.y0 + (r.y1 - r.y0) * 0.08, r.y0 + (r.y1 - r.y0) * 0.92, 0.09, 0.093, k, 'f');
  }
}
/** Cloth awning over a shop: slope and valance. */
export function awning({ B, near }, Q, u0, u1, y, d, col, drop = 0.75) {
  B.F = Q; B.use('paint'); B.pat = 0; const b = y - drop, v = b - 0.22, q = (p, n) => B.oquad(...p.map((x) => Q(...x)), col, Q.dir(...n));
  q([[u0, y, 0.06], [u1, y, 0.06], [u1, b, d], [u0, b, d]], [0, 1, 0.6]); q([[u0, b, d], [u1, b, d], [u1, v, d], [u0, v, d]], [0, 0, 1]);
  if (!near) return; q([[u0, y - 0.03, 0.05], [u1, y - 0.03, 0.05], [u1, b - 0.02, d - 0.02], [u0, b - 0.02, d - 0.02]], [0, -1, -0.6]);
  for (const [u, s] of [[u0, -1], [u1, 1]]) B.otri(Q(u, y, 0.06), Q(u, b, d), Q(u, b, 0.06), col, Q.dir(s, 0, 0));
}
/** Scrolled stone brackets under a balcony. */
const brackets = ({ B, near }, Q, us, y, d, col) => { if (!near) return; B.F = Q; B.use('stone'); B.pat = -1; for (const u of us) for (const [a, b, c] of [[0, 0.3, 1], [0.3, 0.72, 0.5]]) box(B, Q, u - 0.13, u + 0.13, y - b, y - a, 0, d * c, col, 'flrd'); };
const ground = (r) => { const L = runLength(r); return (u) => r[2] + ((r[3] - r[2]) * u) / L; };
/** Stone under the windows of the ground floor, along the slope. */
function plinth({ B, near }, r, h, d, col) {
  const Q = edge(W, r), L = runLength(r), g = ground(r), n = near ? Math.max(1, Math.round(L / 4)) : 1; B.F = Q; B.use('stone'); B.pat = -1;
  for (let i = 0; i < n; i++) { const a = (L * i) / n, b = (L * (i + 1)) / n, y = [g(a) + h, g(b) + h]; B.oquad(Q(a, g(a) - 0.5, d), Q(b, g(b) - 0.5, d), Q(b, y[1], d), Q(a, y[0], d), col, Q.dir(0, 0, 1)); B.oquad(Q(a, y[0], 0), Q(b, y[1], 0), Q(b, y[1], d), Q(a, y[0], d), col, Q.dir(0, 1, 0)); }
}

/**
 * One house front: ground floor up to `gy` with the bays `bays` [[u0, u1, kind, head over the ground or level], …] (kind: shop, window, door), then the storeys above.
 * o: { gy, low, up (styles), rows, bands, bays, base: [h, d, colour], sh: shutter colour, shRows }
 */
function house(ctx, part, r, o) {
  const Q = edge(W, r), L = runLength(r), g = ground(r), y0 = Math.min(r[2], r[3]) - 0.8, gy = o.gy, rows = [];
  for (const [a, b, kind = 'shop', head = 3] of o.bays ?? []) {
    const m = (a + b) / 2, foot = Math.max(g(a), g(b)), y1 = head > 20 ? head : foot + head, w = b - a;
    if (ctx.near) { const p = Q(a, 0, 0), q = Q(b, 0, 0); BAYS[part].push([p[0], p[2], q[0], q[2], kind]); }
    if (kind === 'door') rows.push({ at: [m], w, y0: g(m) - 0.05, y1, kind: 'door', leaf: o.leaf ?? K.wood, panes: 1, sill: false, trimW: 0.16, depth: 0.3 });
    else if (kind === 'window') rows.push({ at: [m], w, y0: foot + 1.35, y1, cols: 2, rows: 1, trimW: 0.12, barW: 0.035 });
    else rows.push({ at: [m], w, y0: foot + 0.35, y1, cols: Math.max(1, Math.round(w / 1.5)), rows: 1, bar: o.frame ?? G, barW: 0.03, trim: false, sill: false, depth: 0.16, head: true });
  }
  front(ctx, W, r, { y0, y1: gy, style: o.low, rows }); front(ctx, W, r, { y0: gy, y1: o.top ?? r[4], style: o.up ?? o.low, rows: o.rows ?? [], bands: o.bands });
  if (o.base) plinth(ctx, r, ...o.base); if (o.sh) shutters(ctx, Q, o.shRows ?? o.rows, o.sh);
  return { Q, L, g };
}
const cornice = (y, d, col, h = 0.32) => [[y - h, y - h * 0.45, d * 0.55, col], [y - h * 0.45, y, d, col]];

// ---- the foot: nos. 38 and 36, the row of shops, the Galeries Sainte-Luce with the cinema
export function buildBas(B, { lod = 'near' } = {}) {
  const near = lod === 'near', ctx = { B, near, plain: -1 }, P = PC.bas; if (near) BAYS.bas.length = 0;
  // no. 38 (1958, seven storeys): pale stone grid with square windows (seen from afar)
  for (const [i, r] of P.n38.entries()) {
    const L = runLength(r), n = Math.round(L / 2.75), gy = [454.6, 455.0, 459.0][i], k = Math.round((r[4] - gy) / 3.15), p = (r[4] - gy - 0.5) / k, bays = i === 0 ? [[0.5, 4.4], [4.9, 8.8]] : i === 1 ? [[0.6, 3.6], [4.2, 5.6, 'door', 2.4], [6.0, 8.2]] : [[10.2, 13.6], [14.2, 17.6], [18.2, 19.6, 'door', 2.4], [20.2, 23.2], [23.6, 26.4]];
    house(ctx, 'bas', r, { gy, low: smooth(K.stoneT, K.stone), up: smooth(K.stone, K.pale), bays, base: [0.35, 0.05, K.greyD], rows: Array.from({ length: k }, (_, j) => win(at(n, L), gy + 0.75 + j * p, 1.75, 1.85, { trim: false, cols: 2 })), bands: [[gy - 0.3, gy, 0.22, K.pale], ...cornice(r[4], 0.45, K.pale)] });
  }
  house(ctx, 'bas', P.gap36, { gy: 459.6, low: smooth(K.travertine, K.pale), up: smooth(K.tan, K.tanT), rows: [] });
  // no. 36 (1955, nine storeys): ochre yellow with rows of windows (seen from afar)
  for (const [i, r] of P.n36.entries()) { const L = runLength(r), gy = 459.6, deep = i ? -0.55 : -1; house(ctx, 'bas', r, { gy, low: smooth(K.travertine, K.pale), up: smooth(K.tan, K.tanT), bays: [[0.6, 3.2]], rows: Array.from({ length: 8 }, (_, j) => win(at(2, L, i ? 2.4 : 1.0), gy + 0.75 + j * 3, 1.7, 1.3, { trim: false, cols: i ? 1 : 2 })), bands: [[gy - 0.3, gy, 0.3, K.pale], ...cornice(r[4], 0.6, K.tanT)] }); B.F = edge(W, r); B.use('stone'); B.pat = -1; box(B, B.F, 0, L, 481, r[4], deep, 0, K.tan, 'lr'); box(B, B.F, 0, L, r[4] - 0.03, r[4], deep, 0, K.greyD, 't'); }
  // the low row between them and the Chemin de Mornex: shops under one flat roof, awnings in blue and orange (aerial photo)
  { const r = P.row, L = runLength(r), g = ground(r), n = 7, w = L / n, bays = Array.from({ length: n }, (_, i) => [i * w + 0.3, (i + 1) * w - 0.3, 'shop', Math.min(2.7, 463.1 - 0.55 - g((i + 1) * w))]).filter((b) => b[3] > 1.7);
    const { Q } = house(ctx, 'bas', r, { gy: 462.6, low: smooth(K.pale, K.white), bays, bands: [[462.65, 463.1, 0.25, K.white]] });
    for (const [a, b, c] of [[0.1, 4.6, K.blue], [4.7, 9.2, K.blue], [9.3, 13.9, K.blue], [14.0, 17.3, K.orange], [17.4, 20.7, K.orange]]) awning(ctx, Q, a, b, Math.min(g(b) + 2.75, 462.95), 1.9, c, 0.4); }   // (aerial photo 2023)
  // Galeries Sainte-Luce (1931-34, Trivelli and Austermayer): brown plaster, no ornament, base of travertine, cut corner with the cinema
  const F = [470.0, 472.9, 475.8, 478.7], S = smooth(K.tan, K.tanT), low = smooth(K.travertine, K.pale), rows = (us) => F.map((y) => win(us, y - 2.6 + 0.85, 1.65, 1.5, { trim: false, cols: 3 })).concat(win(us, 479.95, 1.55, 1.5, { trim: false, cols: 3 }));
  { const r = P.side, L = runLength(r); house(ctx, 'bas', r, { gy: 468.0, low, up: S, bays: [[1, 4], [4.6, 7.6], [8.2, 9.6, 'door', 2.4]], rows: rows(at(7, L, 1.7)), bands: [[467.75, 468.0, 0.12, K.pale], [482.7, 483.0, 0.5, K.tanT]] });
    // the snack bar: magenta boards over its windows
    const Q = edge(W, r); if (near) { B.F = Q; B.use('paint'); for (const [a, b] of [[10.9, 15.0], [15.4, 19.6]]) box(B, Q, a, b, 467.05, 467.7, 0.02, 0.05, rgb('#b3265a'), 'flrtd'); } }
  { // the corner: recessed entrance between two round piers clad in white glass, curved white canopy, rounded balconies on three floors
    const r = P.corner, Q = edge(W, r), L = runLength(r), m = L / 2, y = 463.5; front(ctx, W, r, { y0: 462, y1: 468, style: low, rows: [{ at: [m], w: L - 1.2, y0: 463.0, y1: 467.0, kind: 'dark', depth: 0.6, trim: false }] });
    front(ctx, W, r, { y0: 468, y1: 483, style: S, rows: rows([1.6, m, L - 1.6]), bands: [[482.7, 483.0, 0.5, K.tanT]] });
    house(ctx, 'bas', P.cheek, { gy: 468, low, up: S, bays: [], rows: rows([3.4, 6.2]).slice(1) });   // (its lower half stands behind the base)
    if (near) { BAYS.bas.push([r[0][0], r[0][1], r[1][0], r[1][1], 'door']); B.F = Q; B.use('paint'); for (const [i, d] of [[0, 1.0], [1, 0.65], [2, 0.3]]) box(B, Q, 0.7, L - 0.7, 462.6, 463.85 + i * 0.16, 0, d, K.travertine, 'flrt');
      B.use('glass'); for (let i = 0; i < 5; i++) box(B, Q, 1.1 + i * 1.36, 2.36 + i * 1.36, 464.4, 466.7, -0.5, -0.42, K.dark, 'f'); B.use('paint'); for (let i = 0; i <= 5; i++) box(B, Q, 1.02 + i * 1.36, 1.1 + i * 1.36, 464.3, 466.9, -0.5, -0.36, K.pathe, 'flr'); box(B, Q, 0.8, L - 0.8, 466.7, 466.95, -0.5, -0.3, K.glow, 'fd'); }
    for (const u of [0.75, L - 0.75]) { const [x, , z] = Q(u, 0, 0.35); B.use('stone'); B.pat = -1; revolve(B, x, z, [[0.42, 462], [0.42, 467.05]], near ? 16 : 6, K.white, { cap: false }); if (near) { B.use('paint'); revolve(B, x, z, [[0.43, 465.6], [0.43, 466.35]], 16, K.pathe, { cap: false }); for (const h of [464.2, 465.2, 466.6]) revolve(B, x, z, [[0.427, h], [0.427, h + 0.03]], 16, K.greyD, { cap: false }); } }
    // slab with rounded ends: [half length, depth] in steps
    const slab = (y0, y1, half, d, col, rail) => { const n = near ? 6 : 2, R = Math.min(d, 2.0), pts = [[m - half, 0], ...Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI - (Math.PI / 2) * (i / n); return [m - half + R + R * Math.cos(a), d - R + R * Math.sin(a)]; }), ...Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI / 2 - (Math.PI / 2) * (i / n); return [m + half - R + R * Math.cos(a), d - R + R * Math.sin(a)]; }), [m + half, 0]];
      B.F = Q; B.use('stone'); B.pat = -1; for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], out = Q.dir(-(b[1] - a[1]), 0, b[0] - a[0]); B.oquad(Q(a[0], y0, a[1]), Q(b[0], y0, b[1]), Q(b[0], y1, b[1]), Q(a[0], y1, a[1]), col, out); B.otri(Q(a[0], y1, a[1]), Q(b[0], y1, b[1]), Q(m, y1, 0), col, [0, 1, 0]); B.otri(Q(a[0], y0, a[1]), Q(b[0], y0, b[1]), Q(m, y0, 0), mix(col, K.dark, 0.12), [0, -1, 0]); }
      if (rail) railing(ctx, Q, pts, y1 + 0.02, rail, K.white, 1.4); return pts; };
    slab(466.95, 467.4, m + 1.3, 3.0, K.white); for (const y1 of [471.05, 473.95, 476.85]) slab(y1 - 0.3, y1 + 0.55, m + 1.0, 1.35, K.tan, 0.3);
    if (near) { B.F = Q; B.use('paint'); B.pat = 0; centred(B, Q, 'GALERIES STE LUCE', m, 467.46, 0.26, 2.6, K.greyD, 0.14); // name on the canopy, sign of the cinema under it
      box(B, Q, m - 1.05, m + 1.05, 465.75, 466.55, 1.5, 1.56, K.pathe, 'fblrtd'); centred(B, Q, 'PATHE', m, 465.97, 0.4, 1.57, K.dark, 0.2); box(B, Q, m - 0.02, m + 0.02, 466.55, 466.95, 1.51, 1.55, K.steel, 'fblr'); box(B, Q, m - 0.8, m + 0.8, 465.5, 465.72, 1.5, 1.56, K.dark, 'fblrtd'); centred(B, Q, 'LES GALERIES', m, 465.55, 0.12, 1.57, K.pathe, 0.16); }
  }
  // the base of travertine down the street: shops, over them an open gallery with round piers and plants
  for (const [i, r] of P.base.entries()) {
    const L = runLength(r), Q = edge(W, r), n = Math.max(2, Math.round(L / 3.6)), bays = i === 2 ? [[1.0, 4.0], [5.0, 8.0], [9.0, 10.4, 'door', 2.4], [11.2, 14.2]] : [];
    house(ctx, 'bas', r, { gy: 466.4, low, up: low, bays, base: [0.3, 0.05, K.greyD], rows: [{ at: at(n, L, L / n / 2), w: L / n - 0.55, y0: 467.0, y1: 469.3, kind: 'dark', depth: 0.7, trim: false, sill: false }], bands: [[466.6, 466.8, 0.2, K.pale], [469.7, 470.1, 0.35, K.white]] });
    B.F = Q; B.use('paint'); B.pat = 0; for (const u of at(n, L, L / n / 2)) { const h = L / n / 2 - 0.35; box(B, Q, u - h, u + h, 467.0, 467.45, 0, 0.32, K.white, near ? 'flrt' : 'f'); if (near) for (let j = 0; j < 5; j++) { const a = u - h + 0.1 + j * ((2 * h - 0.2) / 5), t = 0.2 + 0.25 * Math.abs(Math.sin(a * 5.1 + i)); box(B, Q, a, a + (2 * h - 0.25) / 5, 467.45, 467.45 + t, 0.02, 0.36, mix(K.green, K.dark, 0.3 * Math.abs(Math.sin(a * 9))), 'flrt'); } }
    for (const [a, b, c] of [[[0.2, 3.3, K.red], [3.4, 6.9, K.red], [7.6, 11.5, K.pinkS], [11.6, 15.5, K.pinkS], [15.7, 20, K.lemon], [20.1, 24.4, K.lemon]], [[0.3, 3.4, K.white]]][i - 1] ?? []) awning(ctx, Q, a, b, ground(r)((a + b) / 2) + 2.85, 1.7, c, 0.42);   // (aerial photo 2023)
  }
  B.F = null; return B;
}

// ---- the middle: nos. 34 and 32 (Alpha-Palmiers), 30, 28b, 28, 26; 11 with its round glass front; Rue du Midi 1
export function buildMitte(B, { lod = 'near' } = {}) {
  const near = lod === 'near', ctx = { B, near, plain: -1 }, P = PC.mitte; if (near) BAYS.mitte.length = 0;
  const top = 482.9, frames = (r) => { // the two storeys of frames of pale concrete on the old hotel
    const L = runLength(r), Q = edge(W, r), n = Math.round(L / 2.05), w = L / n; B.F = Q;
    for (const y of [478.75, 480.8]) for (let i = 0; i < n; i++) { const a = i * w + 0.12, b = (i + 1) * w - 0.12; B.use('glass'); B.pat = 0; box(B, Q, a, b, y + 0.12, y + 1.85, 0, 0.03, K.dark, 'f'); if (!near) continue; B.use('stone'); B.pat = -1; for (const [p, q, s, t, f] of [[a - 0.1, a + 0.06, y, y + 1.95, 'flr'], [b - 0.06, b + 0.1, y, y + 1.95, 'flr'], [a, b, y, y + 0.14, 'ftd'], [a, b, y + 1.8, y + 1.95, 'ftd']]) box(B, Q, p, q, s, t, 0, 0.34, K.pale, f); B.use('paint'); box(B, Q, (a + b) / 2 - 0.03, (a + b) / 2 + 0.03, y + 0.12, y + 1.85, 0.03, 0.07, K.steel, 'f'); }
  };
  // no. 34: ashlar with scrolled brackets and iron balconies; its restaurant with a long low window
  const A34 = ashlar(K.cream, K.creamT), arched = { arch: true, rise: 0.22, seg: 4, trimSeg: 4 };
  for (const [i, [a, b, g0, g1]] of [[P.n34[0], P.n34[1], P.n34[3], P.n34[4]], [P.n34[1], P.n34[2], P.n34[4], P.n34[5]]].entries()) {
    const r = [a, b, g0, g1, top], L = runLength(r), us = at(i ? 5 : 6, L, 1.35), wide = us.filter((_, k) => k % 2 === 0), bal = (k) => ({ balcony: { w: k ? 2.3 : 1.75, d: 0.85, col: K.creamT } });
    const { Q } = house(ctx, 'mitte', r, { gy: 469.0, low: smooth(K.pale, K.creamT), up: A34, bays: i ? [[1.0, 6.4, 'shop', 2.5], [6.9, 12.4, 'shop', 2.5]] : [[0.8, 3.2], [12.6, 14.2, 'door', 2.4]], base: [0.35, 0.05, K.stoneT],
      rows: [win(us, 469.75, 2.05, 1.2, { ...arched, sill: false }), ...[472.65, 475.6].flatMap((y) => [win(wide, y, 2.2, 1.2, { ...arched, sill: false, ...bal(1) }), win(us.filter((_, k) => k % 2), y, 2.2, 1.2, { ...arched, sill: false, ...bal(0) })])], bands: [[468.75, 469.0, 0.3, K.creamT], [478.35, 478.7, 0.5, K.creamT]] });
    for (const y of [472.6, 475.55]) brackets(ctx, Q, us.flatMap((u, k) => [u - (k % 2 ? 0.7 : 0.95), u + (k % 2 ? 0.7 : 0.95)]), y - 0.18, 0.75, K.creamT);
    if (i) { B.F = Q; B.use('paint'); box(B, Q, 0.8, 12.6, 468.3, 468.5, 0, 0.22, K.dark, 'flrtd'); sign(ctx, Q, 13.0, 468.2, 0.55, ['LE JARDIN', 'THAI']); }
    if (!i) cheek(ctx, Q, 0, 462, 478.7, K.cream, 'l'); frames(r);
  }
  // no. 32: glazed entrance under a steel canopy, cream plaster, windows framed in stone, a stone door with a round head
  { const r = P.n32, L = runLength(r), S = smooth(rgb('#d9d3c0'), K.creamT), us = [10.1, 12.3, 14.5, 17.0, 19.0, 21.4, 23.0].map((u) => Math.min(u, L - 1)), small = (y) => [win([1.5, 4.6, 7.4], y, 2.2, 1.35, { rail: 0.85, sill: false }), win(us, y, 1.95, 1.05)];
    const { Q, g } = house(ctx, 'mitte', r, { gy: 469.9, low: smooth(K.pale, K.creamT), up: S, bays: [[9.0, 12.6, 'shop', 2.9], [13.3, 14.7, 'door', 2.5], [15.3, 18.9, 'shop', 2.6], [19.6, 23.2, 'shop', 2.2]], leaf: rgb('#5a2a1e'), rows: [...small(470.65), ...small(473.4), win([1.5, 4.6, 7.4, ...us], 476.15, 1.7, 1.05)], bands: [[469.6, 469.9, 0.18, K.creamT], [478.3, 478.7, 0.55, K.creamT]] });
    for (const [a, b, y] of [[9.5, 11.0, 473.3], [16.3, 19.7, 473.3], [20.7, 22.1, 473.3]]) { balcony(ctx, Q, a, b, y, 0.85, K.creamT, null, 0.2); brackets(ctx, Q, [a + 0.25, b - 0.25], y - 0.18, 0.75, K.creamT); }
    const y = g(4); B.F = Q; B.use('paint'); B.pat = 0; box(B, Q, 0.4, 8.5, y - 0.5, y + 3.5, 0, 0.06, K.dark, 'f'); box(B, Q, 0.2, 8.7, y + 3.5, y + 3.95, 0, 0.95, K.steel, 'flrtd');
    if (near) { BAYS.mitte.push([...Q(0.4, 0, 0).filter((_, i) => i !== 1), ...Q(8.5, 0, 0).filter((_, i) => i !== 1), 'door']); for (let i = 0; i < 6; i++) { const a = 0.5 + i * 1.34; B.use('glass'); B.pat = 0; box(B, Q, a, a + 1.22, y + 0.1 + i * 0.12, y + 3.45, 0.06, 0.1, mix(K.dark, K.glow, 0.12), 'f'); B.use('paint'); box(B, Q, a - 0.07, a, y - 0.4, y + 3.5, 0.06, 0.18, K.steel, 'flr'); if (i % 2 === 0) { const [x, , z] = Q(a + 0.6, 0, 0.16); revolve(B, x, z, [[0.01, y + 2.45], [0.13, y + 2.6], [0.01, y + 2.75]], 8, K.glow); } }
      centred(B, Q, 'ALPHA', 1.5, y + 3.6, 0.24, 0.96, K.white, 0.13); centred(B, Q, 'LE JARDIN THAI', 4.6, y + 3.6, 0.18, 0.96, K.white, 0.12); centred(B, Q, 'PALMIERS', 7.5, y + 3.6, 0.22, 0.96, K.white, 0.13); }
    awning(ctx, Q, 15.2, 19.0, g(18.9) + 2.95, 0.9, K.white, 0.35); awning(ctx, Q, 19.5, 23.3, g(23.2) + 2.55, 0.9, K.white, 0.35); frames(r); }
  // no. 30: modern front of pale stone, three rows of narrow deep windows, large panes below
  { const r = P.n30, L = runLength(r), n = 14; house(ctx, 'mitte', r, { gy: 473.3, low: smooth(K.pale, K.pale), bays: [[0.5, 4.3], [4.7, 8.5], [8.9, 12.7], [13.1, 14.5, 'door', 2.6], [14.9, 18.4], [18.8, 22.2]].map((b) => (b[2] ? b : [...b, 'shop', 3.0])), base: [0.2, 0.03, K.stoneT], rows: [473.85, 476.85, 479.85].map((y) => win(at(n, L, 1.1), y, 2.15, 0.85, { cols: 1, rows: 1, depth: 0.42, trim: false, sill: false, bar: K.steel })), bands: [[482.5, 482.9, 0.12, K.pale]] }); }
  // no. 28b: narrow stone front, ornate windows over one shop
  { const r = P.n28b, L = runLength(r); house(ctx, 'mitte', r, { gy: 474.4, low: smooth(K.stoneT, K.stone), up: ashlar(K.cream, K.creamT), bays: [], rows: [win(at(4, L, 1.2), 475.15, 2.35, 1.1, { hood: true })], bands: [[474.1, 474.4, 0.25, K.creamT], ...cornice(479.05, 0.6, K.creamT)] }); awning(ctx, edge(W, r), 0.8, 6.9, ground(r)(3.9) + 2.55, 1.3, K.white, 0.32); }
  // no. 28 (1911): ochre plaster over a base of dark stone, rust-red balconies on stone brackets, cornice with teeth; uphill a row of latticed windows
  for (const [i, r] of P.n28.entries()) {
    const L = runLength(r), S = smooth(K.ochre, K.ochreT), us = i ? [2.0, 6.0, 10.2] : at(6, L, 1.5), G1 = 475.15;
    const { Q } = house(ctx, 'mitte', r, { gy: G1, low: smooth(K.slate, K.slate), up: S, bays: i ? [[0.4, 2.6, 'shop', 1.95], [3.0, 5.0, 'shop', 1.95], [5.4, 6.6, 'door', 1.95], [7.0, 11.8, 'shop', 1.5]] : [], rows: i ? [win([1.7], 475.55, 1.1, 1.8, { cols: 4, rows: 2 }), win([4.5], 475.55, 1.1, 1.3, { cols: 3, rows: 2 }), win([8.8], 475.55, 1.1, 3.6, { cols: 8, rows: 2 }), win(us, 478.55, 2.1, 1.15)] : [win(us, 475.5, 2.2, 1.05, { rail: 0.55, sill: false }), win(us, 478.55, 2.2, 1.05, { sill: false })],
      bands: [[G1 - 0.3, G1, 0.2, K.slate], [481.35, 481.6, 0.25, K.white], [481.6, 482.1, 0.75, K.ochreT]] });
    if (!i) { B.F = Q; B.use('stone'); B.pat = -1; box(B, Q, 2, L, 482.0, 484.2, -0.6, -0.15, K.ochreT, 'flr'); box(B, Q, 1.9, L + 0.1, 484.1, 484.3, -0.25, -0.05, K.white, 'flrt'); }   // attic (laser)
    const bal = i ? [[1.0, 3.0]] : [[0.7, 2.5], [5.6, 7.4], [10.4, 12.3]]; for (const [a, b] of bal) { balcony(ctx, Q, a, b, 478.45, 0.9, K.ochreT, null, 0.2); brackets(ctx, Q, [a + 0.25, b - 0.25], 478.27, 0.8, K.ochreT); if (near) { B.F = Q; B.use('paint'); box(B, Q, a, b, 479.3, 479.42, 0.86, 0.93, K.rust, 'fbtd'); for (let u = a + 0.05; u < b; u += 0.2) box(B, Q, u - 0.02, u + 0.02, 478.45, 479.35, 0.88, 0.92, K.rust, 'f'); } }
    if (near) { B.F = Q; B.use('stone'); B.pat = -1; for (let u = 0.2; u < L - 0.3; u += 0.8) box(B, Q, u, u + 0.3, 481.38, 481.6, 0.25, 0.55, K.white, 'flrd'); }
  }
  // no. 26 (1911, once a bank; guessed): two storeys of pale stone, large windows
  for (const [i, r] of P.n26.entries()) { const L = runLength(r), us = at(i ? 6 : 2, L, 1.5); house(ctx, 'mitte', r, { gy: 478.6, low: smooth(K.bank, K.bankT), up: smooth(K.white, K.bankT), bays: i ? [[10.2, 11.5, 'door', 2.2]] : [[0.6, 5.0]], base: [0.3, 0.05, K.greyD], rows: [win(us, 479.15, 1.75, 1.35, { cols: 2 })], sh: i ? rgb('#7d8a8c') : null, bands: [[478.3, 478.6, 0.2, K.bankT], ...cornice(482.1, 0.55, K.bankT)] }); }

  // no. 11: cream plaster with stone frames over dark stone; round front of steel and glass with a flat overhanging roof
  for (const [i, r] of P.n11.entries()) { const L = runLength(r), us = at([2, 3, 3][i], L, 1.2), wall = rgb('#dcd8cc'); house(ctx, 'mitte', r, { gy: 472.4, low: smooth(K.slate, K.greyD), up: smooth(wall, K.grey), bays: i === 1 ? [[0.8, 2.0, 'window', 472.0], [3.0, 4.2, 'window', 472.0], [5.4, 6.7, 'door', 2.4]] : i ? [[1.0, 2.2, 'window', 472.0], [4.0, 5.2, 'window', 472.0]] : [[0.5, 2.0, 'shop', 1.9], [2.5, 3.7, 'door', 1.6]], rows: [472.95, 475.95, 478.95, 481.7, 484.75].map((y, k) => win(us, y, k > 3 ? 1.6 : 1.9, 1.1, { trim: k < 4, cols: i ? 2 : 1 })), bands: [[472.2, 472.4, 0.1, K.grey], [484.1, 484.35, 0.4, K.grey], [r[4] - 0.2, r[4], 0.15, K.grey]] }); }
  { const r = P.glass, T = P.glassTop, metal = rgb('#4a4e50'); B.pat = 0;
    for (let i = 0; i + 1 < r.length; i++) {
      const q = [r[i], r[i + 1]], Q = edge(W, q), L = runLength(q), n = Math.max(1, Math.round(L / 1.7)), back = i === r.length - 2, w = L / n; B.F = Q; B.use('paint'); box(B, Q, 0, L, 465.5, 467.35, -0.02, 0.03, K.slate, 'f'); box(B, Q, 0, L, 470.25, 471.35, -0.02, 0.05, metal, 'f'); box(B, Q, 0, L, 470.2, 470.35, 0, 0.45, rgb('#8b8d8c'), 'ftd'); box(B, Q, 0, L, 473.6, T, -0.02, 0.03, metal, 'f');
      if (back) { B.use('stone'); B.pat = -1; box(B, Q, 0, L, 467.35, 473.6, -0.02, 0.0, K.stone, 'f'); B.pat = 0; continue; }
      B.use('glass'); for (let j = 0; j < n; j++) for (const [a, b] of [[467.35, 470.2], [471.35, 473.6]]) box(B, Q, j * w + 0.04, (j + 1) * w - 0.04, a, b, -0.02, 0, K.dark, 'f'); B.use('paint'); for (let j = 0; j <= n; j++) box(B, Q, j * w - 0.05, j * w + 0.05, 467, T, -0.02, 0.09, K.steel, near ? 'flr' : 'f');
      if (near) BAYS.mitte.push([q[0][0], q[0][1], q[1][0], q[1][1], i === 3 ? 'door' : 'shop']);
    }
    // the roof slab: the outline moved out
    const O = r.slice(0, -1).map((p, i) => { const a = r[Math.max(0, i - 1)], b = r[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; return [p[0] + n[0] * 0.8, p[1] + n[1] * 0.8]; }); B.F = null; B.use('paint');
    for (let i = 0; i + 1 < O.length; i++) { const [a, b, c, d] = [O[i], O[i + 1], r[i], r[i + 1]], v = (p, y) => [p[0], y, p[1]]; B.oquad(v(a, T), v(b, T), v(b, T + 0.45), v(a, T + 0.45), metal, [-(b[1] - a[1]), 0, b[0] - a[0]]); B.oquad(v(a, T + 0.45), v(b, T + 0.45), v(d, T + 0.45), v(c, T + 0.45), metal, [0, 1, 0]); B.oquad(v(a, T), v(b, T), v(d, T), v(c, T), rgb('#8b8d8c'), [0, -1, 0]); }
    railing(ctx, W, O.map((p, i) => [p[0] * 0.8 + r[i][0] * 0.2, p[1] * 0.8 + r[i][1] * 0.2]), T + 0.45, 0.95, rgb('#8b8d8c'), 0.6);
    if (near) { const Q = edge(W, [r[2], r[3]]); B.F = Q; B.use('paint'); centred(B, Q, 'UNIQUE', runLength([r[2], r[3]]) / 2, 472.3, 0.26, 0.1, K.white, 0.14); } }
  // Rue du Midi 1: pale yellow plaster, quoins and frames of grey stone, green shutters, iron balcony at the end; ground floor in level courses over a base of blocks
  for (const [i, r] of [P.midi, P.midiW].entries()) {
    const L = runLength(r), us = at(i ? 5 : 6, L, 1.75), rows = [480.15, 483.3, 486.45, 489.4].map((y, k) => win(us, y, k === 3 ? 1.75 : 2.0, 1.1)), g1 = i ? us.slice(0, 5) : us.slice(0, 2);
    const { Q } = house(ctx, 'mitte', r, { gy: 479.4, low: { ...smooth(K.yellow, K.grey), pat: 15 }, up: smooth(K.yellow, K.grey), bays: g1.map((u) => [u - 0.55, u + 0.55, 'window', 478.7]), base: [i ? 1.35 : 1.1, 0.08, K.grey], rows, sh: K.shutter, bands: [[479.1, 479.4, 0.22, K.grey], [482.75, 482.95, 0.1, K.grey], ...cornice(r[4] - 0.02, 0.7, K.grey)] });
    shutters(ctx, Q, [{ at: g1, w: 1.1, y0: ground(r)(i ? 0 : 0) + (i ? 1.35 : 1.4), y1: 478.7 }], K.shutter);
    if (!i) { cheek(ctx, Q, 0, 475, 493.3, K.yellow, 'l'); box(B, Q, 0, 1.7, 491.9, 493.3, -0.6, 0, K.yellow, 'frt'); }
    B.F = Q; B.use('stone'); B.pat = -1; for (const u of i ? [0.35, L - 0.35] : [L - 0.35]) for (let k = 0; k < (near ? 22 : 1); k++) { const y = 476.1 + k * 0.72; box(B, Q, u - (k % 2 ? 0.35 : 0.27), u + (k % 2 ? 0.35 : 0.27), y, near ? y + 0.68 : 491.5, 0, 0.07, K.grey, 'flr'); }
    if (i) { for (const y of [483.25, 486.4, 489.35]) { balcony(ctx, Q, L - 2.7, L - 0.7, y, 0.8, K.grey, null, 0.22); awning(ctx, Q, L - 2.5, L - 0.9, y + 2.15, 0.6, rgb('#3f7f6e'), 0.3); }
      if (near) { B.F = Q; B.use('paint'); B.pat = 0; const y = 476.75; box(B, Q, 0.75, 1.75, y + 0.05, y + 0.32, 0.08, 0.1, K.blue, 'flrtd'); centred(B, Q, 'RUE DU', 1.25, y + 0.19, 0.085, 0.104, K.white, 0.14); centred(B, Q, 'PETIT-CHENE', 1.25, y + 0.08, 0.085, 0.104, K.white, 0.14);
        box(B, Q, 3.55, 4.65, 473.9, 475.45, 0.08, 0.5, K.dark, 'flrt'); box(B, Q, 3.6, 4.6, 474.0, 474.35, 0.5, 0.505, K.red, 'f'); star(B, Q, 4.1, 474.8, 0.42, 0.51, rgb('#e8c21c')); } } // the painted switch box
  }
  B.F = null; return B;
}
/** Round sign on an arm across the pavement. text: one line, or a list of them that fits into the circle */
function sign({ B, near }, Q, u, y, r, text) {
  if (!near) return; B.F = Q; B.use('paint'); B.pat = 0; const c = 0.35 + r; box(B, Q, u - 0.02, u + 0.02, y - 0.02, y + 0.02, 0, 0.4, K.dark, 'lrtd'); const S = subFrame(Q, u, c, 0, 1), n = 16, P = (R, k, d) => S(R * Math.cos((k / n) * 2 * Math.PI), y + R * 0.72 * Math.sin((k / n) * 2 * Math.PI), d);
  for (const [s, d] of [[1, 0.07], [-1, -0.07]]) for (let k = 0; k < n; k++) { B.otri(S(0, y, d), P(r, k, d), P(r, k + 1, d), K.dark, S.dir(0, 0, s)); B.otri(S(0, y, d + s * 0.004), P(r * 0.93, k, d + s * 0.004), P(r * 0.93, k + 1, d + s * 0.004), K.white, S.dir(0, 0, s)); }
  for (let k = 0; k < n; k++) B.oquad(P(r, k, -0.07), P(r, k + 1, -0.07), P(r, k + 1, 0.07), P(r, k, 0.07), K.dark, S.dir(Math.cos(((k + 0.5) / n) * 2 * Math.PI), Math.sin(((k + 0.5) / n) * 2 * Math.PI), 0));
  for (const s of [1, -1]) { const T = subFrame(Q, u + s * 0.076, c, 0, -s); B.F = T; const L = [text].flat(), h = 0.1; L.forEach((l, i) => centred(B, T, l, 0, y - 0.06 + ((L.length - 1) / 2 - i) * h * 1.75, h, 0, K.dark, 0.13)); }
}
const star = (B, Q, u, y, r, c, col) => { for (let k = 0; k < 5; k++) { const a = Math.PI / 2 + (k * 2 * Math.PI) / 5, p = (R, t) => Q(u + R * Math.cos(t), y + R * Math.sin(t), c); B.otri(Q(u, y, c), p(r, a), p(r * 0.42, a + Math.PI / 5), col, Q.dir(0, 0, 1)); B.otri(Q(u, y, c), p(r, a), p(r * 0.42, a - Math.PI / 5), col, Q.dir(0, 0, 1)); } };

// ---- the top: the shops of no. 22, Schmutz no. 20, no. 9, nos. 14 to 8 with La Bavaria, the corner to Saint-François
export function buildHaut(B, { lod = 'near' } = {}) {
  const near = lod === 'near', ctx = { B, near, plain: -1 }, P = PC.haut; if (near) BAYS.haut.length = 0;
  // no. 22: low curved row of shops, on its roof a balustrade of stone; awnings
  for (const [i, r] of P.n22.entries()) {
    const L = runLength(r), g = ground(r), y = r[4] - 0.95; const { Q } = house(ctx, 'haut', r, { gy: y, low: smooth(K.stone, K.pale), bays: [], top: y + 0.02, bands: [[y - 0.35, y, 0.35, K.pale]] });
    B.F = Q; B.use('stone'); B.pat = -1; box(B, Q, 0, L, y, y + 0.14, -0.2, 0.06, K.pale, 'fbt'); box(B, Q, 0, L, y + 0.8, y + 0.95, -0.22, 0.1, K.pale, 'fbtd'); const n = Math.round(L / 0.26); if (near) box(B, Q, 0, L, y + 0.1, y + 0.8, -0.24, -0.2, K.stoneT, 'f'); if (near) for (let k = 0; k < n; k++) { const u = ((k + 0.5) * L) / n, big = k % 9 === 4; box(B, Q, u - (big ? 0.14 : 0.06), u + (big ? 0.14 : 0.06), y + 0.14, y + 0.8, big ? -0.18 : -0.12, big ? 0.05 : 0.0, K.stone, 'fblr'); } else box(B, Q, 0, L, y + 0.14, y + 0.8, -0.12, -0.06, K.stoneT, 'fb');
    for (const [a, b, c] of [[[0.8, L, K.red]], [[0, 3.4, K.red], [3.5, L, K.red]], [[0, 3.6, K.red], [3.7, 6.6, K.blueC], [8.2, 12.4, K.red]]][i]) awning(ctx, Q, a, b, g((a + b) / 2) + 2.55, 1.2, c, 0.32);   // (aerial photo 2023; under the names of the shops)
  }
  // no. 20, Schmutz: piers of sandstone, between them two storeys of dark steel and glass
  for (const [i, r] of P.n20.entries()) {
    const L = runLength(r), S = smooth(K.tanT, K.tanT), shop = L > 4, n = Math.max(1, Math.round(L / 4.2)), w = L / n, wide = i !== 0; const { Q } = house(ctx, 'haut', r, { gy: 486.4, low: S, bays: i === 5 ? [[6.2, 7.6, 'door', 2.2]] : [], rows: shop && wide ? [{ at: at(n, L, w / 2), w: w - 0.9, y0: 486.75, y1: 489.6, cols: 2, rows: 1, bar: G, barW: 0.05, trim: false, sill: false, depth: 0.2, head: true }] : L > 0.9 ? [win([L / 2], 486.9, 2.5, Math.min(1.2, L * 0.6), { bar: G })] : [], bands: [[486.1, 486.4, 0.12, K.dark], ...cornice(491.3, 0.6, K.tanT, 0.5)] });
    if (near && i === 1) { B.F = Q; B.use('paint'); const u = 0.7; box(B, Q, u - 0.05, u + 0.05, 485.9, 486.9, 0.25, 1.55, K.steel, 'fblrtd'); for (const s of [1, -1]) { const T = subFrame(Q, u + s * 0.056, 0.9, 0, -s); B.F = T; centred(B, T, 'SCHMUTZ', 0, 486.52, 0.17, 0, K.white, 0.15); box(B, T, -0.33, 0.33, 486.02, 486.36, 0, 0.004, K.dark, 'f'); } } // the board with the thermometer
  }
  // no. 9 (1905): pale plaster, pilasters and frames of grey stone, white shutters, iron balconies on the third floor
  for (const [i, r] of P.n9.entries()) {
    const L = runLength(r), S = smooth(rgb('#dad8cc'), K.grey), us = at(Math.round(L / 2.9), L, 1.55), rows = [482.55, 485.85, 489.15, 492.3].map((y, k) => win(us, y, k === 3 ? 1.9 : 2.15, 1.1)), bays = [[[1, 3.6], [4.2, 6.8], [7.5, 8.9, 'door', 2.4], [9.6, 12.2], [12.8, 15.4]], [], [], [[0.5, 3.1], [3.7, 5.1, 'door', 2.4], [5.7, 8.3], [8.9, 11.5]]][i];
    const { Q } = house(ctx, 'haut', r, { gy: 481.7, low: { ...smooth(K.stone, K.stoneT), pat: 15 }, up: S, bays, base: [0.35, 0.05, K.stoneT], rows, sh: K.shutterW, bands: [[481.4, 481.7, 0.25, K.grey], [488.55, 488.75, 0.12, K.grey], ...cornice(496.1, 0.75, K.grey, 0.5)] });
    if (i === 3) cheek(ctx, Q, L, 476, 496, K.stone, 'r'); if (i < 3) balcony(ctx, Q, i === 1 ? 0.6 : 0.8, L - 0.8, 489.05, 0.8, K.grey, null, 0.24);
    B.F = Q; B.use('stone'); B.pat = -1; for (const u of [0.3, L - 0.3]) box(B, Q, u - 0.3, u + 0.3, 481.7, 495.6, 0, 0.09, K.grey, 'flr');
  }
  // nos. 14 and 12 (1910, 1880; guessed): round corner of pale stone, tall windows
  for (const [i, r] of P.n14.entries()) { const L = runLength(r); house(ctx, 'haut', r, { gy: 488.6, low: smooth(K.bank, K.bankT), up: ashlar(K.stone, K.pale), bays: L > 6 ? [[0.6, 3.4], [4.0, 5.4, 'door', 2.5], [6.0, 9.4]] : L > 1.9 ? [[0.25, L - 0.25]] : [], base: [0.35, 0.05, K.greyD], rows: L > 1.9 ? [win(at(Math.max(1, Math.round(L / 2.4)), L, 1.2), 489.3, 2.45, 1.15, { hood: true })] : [], bands: [[488.3, 488.6, 0.25, K.pale], ...cornice(r[4], 0.6, K.pale, 0.45)] }); }
  { const r = P.n12, L = runLength(r); house(ctx, 'haut', r, { gy: 490.0, low: smooth(K.stoneT, K.stone), up: smooth(K.rose, K.pale), bays: [], rows: [win(at(3, L, 1.2), 490.75, 2.3, 1.05)], sh: K.shutter, bands: [[489.7, 490.0, 0.2, K.pale], ...cornice(495.8, 0.6, K.pale)] }); }
  house(ctx, 'haut', P.gap10, { gy: 490.0, low: smooth(K.stoneT, K.stone), up: smooth(K.stone, K.pale), rows: [] }); { const Q = edge(W, P.gap10); cheek(ctx, Q, -0.3, 495.7, 501.4, K.stone, 'l'); box(B, Q, -0.3, 0, 495.7, 501.4, -0.1, 0, K.stone, 'f'); }
  // no. 10, La Bavaria (1905, Oulevey): neo-Gothic front, richly decorated (heritage sources); its drawing is ours
  { const r = P.n10, L = runLength(r), S = ashlar(K.gothic, K.gothicT), m = L / 2, top = 504.7, us = [1.5, m, L - 1.5], point = { arch: true, rise: 0.8, seg: 6, trimSeg: 6, trimW: 0.16, mull: 1, post: 0.05 }, small = { ...point, rise: 0.55, mull: 0 };
    const { Q } = house(ctx, 'haut', r, { gy: 491.0, low: S, up: S, bays: [], top, rows: [win(us, 491.75, 2.65, 1.55, point), win([1.5, m - 0.95, m + 0.95, L - 1.5], 495.3, 2.15, 1.2, small), win(us, 498.6, 2.1, 1.2, small), win([1.5, m - 0.8, m + 0.8, L - 1.5], 501.75, 1.75, 0.95, small)], bands: [[490.65, 491.0, 0.3, K.gothicT], [494.8, 495.05, 0.18, K.gothicT], [498.1, 498.3, 0.18, K.gothicT], [501.25, 501.45, 0.18, K.gothicT], [top - 0.45, top, 0.35, K.gothicT]] });
    B.F = Q; B.use('stone'); B.pat = -1; box(B, Q, 0, L, 501.4, top, -1.2, 0, K.gothic, 'lr'); box(B, Q, 0, L, top - 0.02, top, -1.2, 0, K.greyD, 't');   // (the survey's front ends 3.2 m lower, its roof begins 1.2 m further back)
    front(ctx, Q, [[m - 1.9, 0], [m + 1.9, 0]], { y0: top, y1: top + 1.6, style: { ...S, c: 0.1 }, outline: [[0, top], [3.8, top], [3.8, top + 0.35], [1.9, top + 1.6], [0, top + 0.35]], rows: [win([1.9], top + 0.3, 0.8, 0.6, { arch: true, rise: 0.3, seg: 5, trimSeg: 5, trimW: 0.1 })] }); B.F = Q; B.use('stone'); B.pat = -1; box(B, Q, m - 1.7, m + 1.7, top, top + 0.4, -0.4, 0.09, K.gothicT, 'bt');
    if (near) { for (let u = 0.75; u < L - 1; u += 0.75) if (Math.abs(u + 0.2 - m) > 2.2) box(B, Q, u, u + 0.42, top, top + 0.55, -0.1, 0.3, K.gothicT, 'fblrt'); for (const u of [0.3, L - 0.3]) { box(B, Q, u - 0.28, u + 0.28, 491.0, top + 0.6, 0, 0.22, K.gothicT, 'flrt'); const [x, , z] = Q(u, 0, 0.06); revolve(B, x, z, [[0.26, top + 0.6], [0.2, top + 0.9], [0.02, top + 1.6]], 6, K.gothicT); }
      B.use('paint'); B.pat = 0; box(B, Q, 0.75, 1.15, 490.05, 490.55, 0.02, 0.07, K.gothicT, 'flrtd'); centred(B, Q, 'H', 0.95, 490.15, 0.28, 0.075, K.red, 0.16); } } // H for Hirt, the first landlord (on the left side of the front: tourist office)
  { const r = P.n8, L = runLength(r); house(ctx, 'haut', r, { gy: 492.1, low: smooth(K.stoneT, K.stone), up: smooth(K.cream, K.stone), bays: [], rows: [492.75, 495.65, 498.55].map((y) => win(at(2, L, 1.5), y, 1.9, 1.15)), sh: K.shutterG, bands: [[491.8, 492.1, 0.2, K.stone], ...cornice(502.1, 0.6, K.stone)] }); B.F = edge(W, r); B.use('stone'); B.pat = -1; box(B, B.F, 3.7, L, 502.1, 512.9, -1.6, -0.3, K.stone, 'flrt'); }
  // the corner to Saint-François: three storeys of shop windows under a deep ledge, above it the house half a metre further back (heights and ledge: laser; the drawing is guessed)
  { const r = P.n6, L = runLength(r), n = 5, w = L / n, ledge = 501.3, top = 512.9, us = at(8, L, 1.5), S = ashlar(K.stone, K.pale), t = [(r[1][0] - r[0][0]) / L, (r[1][1] - r[0][1]) / L], back = [0, 1].map((i) => [r[i][0] + t[1] * 0.45, r[i][1] - t[0] * 0.45]), panes = (y0, y1) => ({ at: at(n, L, w / 2), w: w - 0.9, y0, y1, cols: 3, rows: 1, bar: G, trim: false, sill: false, depth: 0.2, head: true });
    const { Q } = house(ctx, 'haut', r, { gy: 494.1, low: smooth(K.stone, K.pale), up: smooth(K.stone, K.pale), top: ledge, bays: [[0.6, 3.8], [5.0, 6.6, 'door', 2.6], [8.8, 12.2]], base: [0.35, 0.05, K.greyD], rows: [panes(494.7, 497.2), panes(498.0, 500.4)], bands: [[493.8, 494.1, 0.2, K.pale], [497.5, 497.7, 0.12, K.pale], [ledge - 0.45, ledge, 0.55, K.pale]] });
    front(ctx, W, back, { y0: ledge, y1: top, style: S, rows: [502.2, 505.6, 509.1].map((y) => win(us, y, 2.2, 1.25)), bands: cornice(top, 0.6, K.pale, 0.5) });
    B.F = Q; B.use('stone'); B.pat = -1; box(B, Q, 0, L, ledge - 0.02, ledge, -0.46, 0, K.pale, 't'); box(B, Q, 0, L, 488, ledge, -0.6, 0, K.stone, 'lr'); box(B, Q, 0, L, 498.4, top, -2.4, -0.45, K.stone, 'lr'); box(B, Q, 0, L, top - 0.03, top, -2.4, -0.45, K.greyD, 't'); }   // (the survey's front is 8 m high, its wall above stands 1.5 m further back)
  // the bank opposite: show cases beside the pavement (street photo)
  for (const [a, b, g0, g1, us] of CASES) { const r = [a, b, g0, g1], Q = edge(W, r), g = ground(r); for (const u of us) { const y = g(u) + 0.95; B.F = Q; B.use('paint'); B.pat = 0; box(B, Q, u - 0.75, u + 0.75, y, y + 1.3, 0, 0.14, K.steel, near ? 'flrtd' : 'f'); if (near) { B.use('glass'); box(B, Q, u - 0.68, u + 0.68, y + 0.07, y + 1.23, 0.14, 0.145, K.dark, 'f'); B.use('paint'); box(B, Q, u - 0.6, u + 0.6, y + 0.15, y + 1.15, 0.146, 0.148, mix(K.glow, K.white, 0.6), 'f'); } } }
  B.F = null; return B;
}

/** Hidden walls of a part; the entrance of the hotel is the model's own, all other shops stay. */
export const pcHide = (part) => strips(W, pcRuns(part).filter((r) => r[5] !== 'n32').map((r) => [r[5] === 'midi' ? [-195.0, -491.88] : r[5] === 'n6' ? [-153.6, -576.07] : r[0], r[5] === 'cheek' ? [-309.55, -443.36] : r[1]]), 0.45, 0.4).map((ring) => ({ ring, keepShops: true })).concat(part === 'mitte' ? hotel() : []);
const hotel = () => { const [a, b] = PC.mitte.n32, L = Math.hypot(b[0] - a[0], b[1] - a[1]), p = [a[0] + ((b[0] - a[0]) * 8.8) / L, a[1] + ((b[1] - a[1]) * 8.8) / L]; return [strips(W, [[a, p]], 0.45, 0.4)[0], { ring: strips(W, [[p, b]], 0.45, 0.4)[0], keepShops: true }]; };
export const pcDetails = (part) => strips(W, pcRuns(part).map((r) => [r[0], r[1]]), DETAIL, 0.6);
/** A point in every surveyed block that gets a new wall. */
const BLOCKS = { bas: [[-382, -392], [-294, -446]], mitte: [[-295, -480], [-262, -468], [-205, -488]], haut: [[-188, -533], [-172, -508], [-165, -562]] };
export const pcAt = (part) => BLOCKS[part];
/** The two piers under the canopy of the cinema. */
export const pcColliders = () => { const r = PC.bas.corner, Q = edge(W, r), L = runLength(r); return { decks: [], circles: [0.75, L - 0.75].map((u) => { const [x, , z] = Q(u, 0, 0.35); return { p: [x, z], r: 0.42, y0: 462, y1: 467 }; }) }; };

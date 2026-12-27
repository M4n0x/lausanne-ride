// Hôtel de Ville, the front on the Place de la Louve (w19): four open round arches with flowers on the first floor, two storeys of paired windows, the sundial, two arched doors and
// the passage. It belongs to the surveyed block, which the buildings layer draws; this front stands FACE before that wall, as the one on the Palud once did, so that the gallery behind
// the arches can only be hinted at. Every place is read from a square-on photo (Commons) brought to scale with the laser of 2025: 19.9 m wide, eaves at 504.9, ground 486.9 to 488.05.
import { archOutline, bandAlong, box, makeFrame, mix, moulding, planeFan, rectOutline, rgb, scale, wallWithHoles } from './geom.js';
import { vaultAt } from './hdv-passage.js';

const FACE = 0.34, IN = 0.2; // (what is recessed still stands before the window frames of the wall behind)
/** Left end of the front seen from the square, and its direction; u to the right, c outward. */
export const LOUVE = { o: [-112.83, -846.9], t: [0.6154, 0.7882], n: [-0.7882, 0.6154], len: 19.9, eave: 504.75, step: 13.1 };
export const louveFrame = () => makeFrame(LOUVE.o, LOUVE.t, LOUVE.n);
/** The open arches of the first floor [middle, half width], their sill, spring and crown. */
export const GALLERY = { at: [[1.65, 1.1], [4.75, 1.13], [7.9, 1.13], [11.0, 1.15]], sill: 491.6, spring: 493.95 };
/** Pairs of windows: middles, half distance, half width, sill and head by storey. */
export const PAIRS = { at: [1.8, 4.88, 7.93, 11.0, 14.55, 17.65], off: 0.49, half: 0.38, rows: [[496.5, 498.55, 6], [501.55, 503.5, 4]] };
const SMALL = { at: [14.1, 17.62], off: 0.39, half: 0.27, y: [493.05, 494.55] };
const DOORS = [[4.8, 0.82, 489.35 - 0.82, null], [10.85, 0.82, 489.35 - 0.82, 487.55]], HATCHES = [[2.1, 488.85, 489.85], [7.95, 489.3, 489.8], [14.2, 489.85, 490.7]];
const C = {
  stone: rgb('#a39c8b'), dressed: rgb('#aca595'), band: rgb('#8b8576'), reveal: rgb('#857f71'), dark: rgb('#1b1c1d'), shade: rgb('#5d5a52'), glass: rgb('#141a20'), white: rgb('#e2dfd6'),
  door: rgb('#4a2a1a'), iron: rgb('#2a2d2e'), leaf: rgb('#24391f'), leafLight: rgb('#3f5a30'), flower: rgb('#b5405a'), dial: rgb('#d8cfb8'), dialEdge: rgb('#b06a3c'), soffit: rgb('#8a4a3a'), blind: rgb('#ddd8c6'),
};
const arc = (u, r, y, n) => Array.from({ length: n + 1 }, (_, i) => { const w = Math.PI * (1 - i / n); return [u + r * Math.cos(w), y + r * Math.sin(w)]; });

/** heights: the paving along the passage (palud.json `hdv.vault`); the opening in the front keeps to the arch that hdv-passage.js draws in the wall behind. */
export function buildLouve(B, heights, { lod = 'near' } = {}) {
  const near = lod === 'near', F = louveFrame(), was = B.F, { len, eave, step } = LOUVE, foot = 485.9, n = near ? 14 : 6;
  B.F = F; B.uvp = null; B.np = null; B.use('stone');
  const mouth = F.inv([vaultAt(0)[0], 0, vaultAt(0)[1]])[0], g = heights[0], way = { u: mouth, half: 1.28, spring: g + 3.55 - 1.28 };
  const pane = [], holes = [archOutline(way.u - way.half, way.u + way.half, foot + 0.02, way.spring, n)];
  for (const u of PAIRS.at) for (const [y0, y1, rows] of PAIRS.rows) for (const s of [-1, 1]) pane.push({ u: u + s * PAIRS.off, w: PAIRS.half, y0, y1, rows, white: true });
  for (const u of SMALL.at) for (const s of [-1, 1]) pane.push({ u: u + s * SMALL.off, w: SMALL.half, y0: SMALL.y[0], y1: SMALL.y[1] });
  for (const [u, y0, y1] of HATCHES) pane.push({ u, w: 0.27, y0, y1 });
  const arches = GALLERY.at.map(([u, r]) => archOutline(u - r, u + r, GALLERY.sill, GALLERY.spring, n)), doors = DOORS.map(([u, r, ys, y0]) => archOutline(u - r, u + r, y0 ?? foot + 0.02, ys, n));
  holes.push(...arches, ...doors);
  if (near) for (const p of pane) holes.push(rectOutline(p.u - p.w, p.u + p.w, p.y0, p.y1));
  B.pat = 1; wallWithHoles(B, F, 0, len, foot, eave, FACE, holes, C.stone, { depth: IN, revealCol: C.reveal });
  B.pat = 0;
  for (const [u, d] of [[0, -1], [len, 1]]) B.oquad(F(u, foot, 0), F(u, foot, FACE), F(u, eave, FACE), F(u, eave, 0), C.stone, F.dir(d, 0, 0));
  // the gallery behind the arches: dark below, the vault catches light from the square, one rib of it
  arches.forEach((h, i) => {
    const [u, r] = GALLERY.at[i], c = FACE - IN;
    planeFan(B, F, h, c, C.shade);
    if (!near) return;
    const m = 6, y0 = GALLERY.sill, y1 = GALLERY.spring;
    for (let k = 0; k < m; k++) box(B, F, u - r, u + r, y0 + ((y1 - y0) * k) / m, y0 + ((y1 - y0) * (k + 1)) / m, c, c + 0.004, mix(C.dark, C.shade, 0.15 + (0.7 * k) / m), 'f');
    for (let k = 0; k < 3; k++) planeFan(B, F, arc(u, r * (0.86 - 0.17 * k), y1, 12).reverse(), c + 0.004 + 0.004 * k, mix(C.shade, C.dark, 0.2 + 0.22 * k));
    bandAlong(B, F, [[u - r * 0.6, y0], ...arc(u, r * 0.6, y1 - 0.2, 12), [u + r * 0.6, y0]], 0.17, 0.03, scale(C.shade, 1.25), { c: c + 0.01 });
  });
  for (const p of pane) {
    const c = near ? FACE - IN : FACE + 0.01, [a, b] = [p.u - p.w, p.u + p.w];
    B.use('glass'); box(B, F, a, b, p.y0, p.y1, c - 0.02, c + 0.01, C.glass, 'f');
    B.use('paint'); if (!near) continue;
    const bar = (u0, u1, y0, y1, d, col) => box(B, F, u0, u1, y0, y1, c + 0.01, c + d, col, 'f');
    if (p.white) {
      for (const [u0, u1] of [[a, a + 0.06], [b - 0.06, b], [p.u - 0.035, p.u + 0.035]]) bar(u0, u1, p.y0, p.y1, 0.05, C.white);
      for (let k = 0; k <= p.rows; k++) { const y = p.y0 + 0.03 + ((p.y1 - p.y0 - 0.06) * k) / p.rows, e = k % p.rows ? 0.014 : 0.03; bar(a, b, y - e, y + e, 0.045, C.white); }
      if (p.rows === 6) for (const s of [-1, 1]) bar(p.u + s * 0.19 - 0.012, p.u + s * 0.19 + 0.012, p.y0, p.y1, 0.04, C.white);
    } else {
      for (let k = 1; k < 4; k++) bar(a + (p.w * k) / 2 - 0.012, a + (p.w * k) / 2 + 0.012, p.y0, p.y1, 0.06, C.iron);
      const m = Math.round((p.y1 - p.y0) / 0.2); for (let k = 1; k < m; k++) { const y = p.y0 + ((p.y1 - p.y0) * k) / m; bar(a, b, y - 0.01, y + 0.01, 0.065, C.iron); }
    }
  }
  // two doors: boards with nails on the left one, a grille on the right one
  B.use('paint');
  doors.forEach((h, i) => {
    const [u, r, ys, y0] = DOORS[i], c = FACE - IN + 0.02, b = y0 ?? foot; planeFan(B, F, h, c, C.door);
    if (near) for (let k = -3; k <= 3; k++) { const top = ys + Math.sqrt(r * r - (k * 0.22) ** 2); box(B, F, u + k * 0.22 - 0.02, u + k * 0.22 + 0.02, b, top - 0.03, c, c + 0.03, scale(C.door, 0.6), 'flr'); }
    if (near) for (let y = b + 0.25; y < ys + r - 0.1; y += 0.24) { const w = y > ys ? Math.sqrt(r * r - (y - ys) ** 2) : r; box(B, F, u - w, u + w, y - 0.02, y + 0.02, c, c + 0.025, scale(C.door, 0.6), 'ft'); }
  });
  // bands: sills of both window storeys, the strong one between them, the one over the passage, eaves
  B.use('stone');
  const band = (u0, u1, y, h, d, col = C.band) => moulding(B, F, u0, u1, [[0, y - h], [d, y - h * 0.35], [d, y], [0, y + 0.03]], col, { c: FACE });
  for (const [u0, u1, y, h, d] of [[0, len, 501.45, 0.14, 0.09], [0, len, 500.1, 0.24, 0.13], [0, len, 496.4, 0.14, 0.09], [step, len, 492.98, 0.14, 0.09], [0, len, eave, 0.3, 0.14]]) band(u0, u1, y, h, d);
  box(B, F, 0, len, eave, eave + 0.05, 0, FACE + 0.5, C.soffit, 'fd');
  if (near) {
    box(B, F, step - 0.04, step, foot, 496.3, FACE, FACE + 0.02, C.band, 'flr');                                             // the joint where the wider bay of the passage begins
    const R = [...GALLERY.at.map(([u, r]) => [u, r, GALLERY.spring, 0.36]), ...DOORS.map(([u, r, ys]) => [u, r, ys, 0.3]), [way.u, way.half, way.spring, 0.52]];
    for (const [u, r, y, w] of R) bandAlong(B, F, arc(u, r + w / 2, y, n), w, 0.035, C.dressed, { c: FACE });
    // piers: a cap at the spring
    const edge = [0.05, ...GALLERY.at.flatMap(([u, r]) => [u - r, u + r]), step - 0.6];
    for (let i = 0; i < edge.length; i += 2) if (edge[i + 1] - edge[i] > 0.1) box(B, F, edge[i] - 0.03, edge[i + 1] + 0.03, GALLERY.spring - 0.18, GALLERY.spring - 0.02, FACE, FACE + 0.08, C.dressed);
    for (const u of PAIRS.at) for (const [y0, y1] of PAIRS.rows) box(B, F, u - 1.0, u + 1.0, y1 + 0.02, y1 + 0.13, FACE, FACE + 0.06, C.dressed, 'flrtd');
    // railing and flower boxes
    B.use('paint');
    for (const [u, r] of GALLERY.at) {
      for (const y of [GALLERY.sill + 0.05, GALLERY.sill + 0.45]) box(B, F, u - r, u + r, y - 0.015, y + 0.015, FACE - 0.1, FACE - 0.07, C.iron, 'ftd');
      for (let k = 0; k < 18; k++) { const x = u - r + ((k + 0.5) * 2 * r) / 18; box(B, F, x - 0.01, x + 0.01, GALLERY.sill, GALLERY.sill + 0.45, FACE - 0.095, FACE - 0.075, C.iron, 'f'); }
    }
    B.use('stone');
    for (const [u, r] of GALLERY.at) for (let k = 0; k < 84; k++) {
      const a = Math.sin(k * 12.9898 + u * 7.1) * 0.5 + 0.5, b = Math.sin(k * 78.233 + u * 3.3) * 0.5 + 0.5, x = u - r - 0.12 + ((k % 21) + 0.2 + 0.6 * b) * ((2 * r + 0.24) / 21), s = 0.07 + 0.045 * a, y = GALLERY.sill - 0.1 - 0.19 * Math.floor(k / 21) - 0.16 * b, d = FACE + 0.08 + 0.22 * a;
      box(B, F, x - s, x + s, y - s, y + s * 1.1, FACE, d, mix(C.leaf, C.leafLight, b), 'flrtd');
      if (k % 5 === 0) box(B, F, x - 0.035, x + 0.03, y, y + 0.06, d, d + 0.02, C.flower, 'flrt');
    }
  }
  sundial(B, F, near);
  B.F = was;
}

function sundial(B, F, near) {
  const [u, y, w, h] = [15.9, 494.9, 0.7, 0.8], c = FACE + 0.03, s = Math.max(0.5, h);
  B.use('stone'); B.pat = 0; box(B, F, u - w, u + w, y - s, y + s, FACE, c, C.dialEdge); box(B, F, u - w + 0.2, u + w - 0.2, y - s + 0.22, y + s - 0.24, c, c + 0.01, C.dial, 'f');
  if (!near) return;
  B.use('paint'); const top = [u, y + s - 0.3];
  for (let k = 0; k < 9; k++) { const a = -Math.PI / 2 + ((k - 4) * Math.PI) / 10.5, l = Math.min(0.48 / Math.max(0.01, Math.abs(Math.cos(a))), 1.0 / Math.max(0.01, Math.abs(Math.sin(a)))), p = [top[0] + l * Math.cos(a), top[1] + l * Math.sin(a)], q = [-Math.sin(a) * 0.008, Math.cos(a) * 0.008], N = F.dir(0, 0, 1);
    B.oquad(F(top[0] - q[0], top[1] - q[1], c + 0.015), F(p[0] - q[0], p[1] - q[1], c + 0.015), F(p[0] + q[0], p[1] + q[1], c + 0.015), F(top[0] + q[0], top[1] + q[1], c + 0.015), C.iron, N); }
  bandAlong(B, F, [top, [u + 0.28, y - s + 0.1]], 0.025, 0.12, C.iron, { c });
}

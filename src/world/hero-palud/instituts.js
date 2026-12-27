// Institutes of the CHUV on the Rue du Bugnon (w19): new fronts on the surveyed volumes of the laboratories (no. 27), the pathology (no. 25) and the microbiology (no. 48).
// Owner: hero-palud. Planes and heights: 2025 laser survey; their roofs and colliders stay. Colours, rows and kinds of windows, fins, columns, bay: street photos under free licences
// (2017, 2024), which show the fronts to the street; the sides away from it carry the same rows. The heights of the storeys are the measured ones divided by the rows counted.
import { box, rgb } from './geom.js';
import { world, face, windows, SLAB, WIN, STRIP, CURTAIN, AGG, SMOOTH } from './facade.js';
import { edge, runLength, strips, DETAIL } from './fronts.js';

const K = {
  concrete: rgb('#a19d93'), wood: rgb('#8a6a48'), plaster: rgb('#c0b6a4'), steel: rgb('#474d50'), ochre: rgb('#a8895a'), base: rgb('#85827a'), light: rgb('#aaa598'), thin: rgb('#8b8880'),
  sash: rgb('#8d989b'), panel: rgb('#6f7678'), glass: rgb('#37464a'),
};
// rows of windows: [foot, head] in m over sea; at: a place in the block; run: [left end, right end] seen from outside
const LAB = { y0: 564.3, kind: 'fins' }, PATH = { y0: 568.9, kind: 'pairs' }, SMALL = { y0: 568.9, kind: 'small' }, MIC = { y0: 569.6, kind: 'old' };
const LOW = { top: 589.5, rows: [[585.9, 588.8], [582.0, 584.9], [578.1, 581.0]], hall: [574.4, 577.2] }, HIGH = { top: 590.9, rows: [[587.3, 590.2], [583.2, 586.1]], hall: [578.4, 582.1] };
const P2 = [[580.8, 582.8], [577.0, 579.0]], P3 = [[580.9, 582.3], [577.2, 578.6], [573.6, 575.0]], M = [[583.4, 585.3], [580.0, 582.1], [576.7, 578.8], [573.2, 574.7]];
export const INST = {
  laboratoires: { at: [545, -1330], eave: K.wood, fronts: [
    { ...LAB, ...LOW, run: [[541.1, -1309.5], [549.8, -1354.6]] }, { ...LAB, ...HIGH, run: [[552.2, -1354.1], [554.9, -1368.5]] }, { ...LAB, ...HIGH, run: [[549.8, -1354.6], [552.2, -1354.1]], kind: 'plain' },
    { ...LAB, ...HIGH, run: [[554.9, -1368.5], [540.4, -1371.3]], kind: 'plain' }, { ...LAB, ...HIGH, run: [[540.4, -1371.3], [537.6, -1357.0]] }, { ...LAB, ...LOW, run: [[535.2, -1357.4], [529.4, -1326.8]] }, { ...LAB, ...LOW, run: [[499.8, -1317.4], [541.1, -1309.5]] }] },
  pathologie: { at: [527, -1280], eave: K.thin, fronts: [
    { ...PATH, top: 583.9, rows: P2, step: 1.5, hall: [571.8, 575.5], run: [[534.6, -1273.4], [538.3, -1293.1]] }, { ...PATH, top: 583.9, rows: P2, step: 1.75, hall: [573.2, 575.5], run: [[538.3, -1293.1], [521.9, -1296.2]] },
    { ...SMALL, top: 583.7, rows: P3, run: [[522.8, -1229.1], [524.9, -1240.0]] }, { ...SMALL, top: 583.7, rows: P3.slice(0, 1), y0: 579, run: [[524.9, -1240.0], [528.9, -1261.5]] }, { ...SMALL, top: 583.7, rows: P3, run: [[528.9, -1261.5], [531.2, -1274.0]] },
    { ...SMALL, top: 583.9, rows: [], run: [[531.2, -1274.0], [534.6, -1273.4]] }, { ...SMALL, top: 579.1, rows: [], run: [[526.4, -1239.8], [530.4, -1261.2]], kind: 'bay' }, { ...SMALL, top: 583.4, rows: P3, run: [[502.9, -1232.8], [522.8, -1229.1]] }, { ...SMALL, top: 583.4, rows: P3, run: [[490.9, -1226.7], [501.4, -1224.7]] },
    { ...SMALL, top: 583.4, rows: P3, run: [[495.0, -1248.6], [490.9, -1226.7]] }, { ...SMALL, top: 583.4, rows: P3, run: [[508.9, -1246.0], [495.0, -1248.6]] }, { ...SMALL, top: 583.4, rows: P3, run: [[511.9, -1262.2], [508.9, -1246.0]] }, { ...SMALL, top: 583.9, rows: P3, run: [[521.9, -1296.2], [518.2, -1276.6]] }] },
  microbiologie: { at: [585, -1221], eave: K.light, fronts: [
    { ...MIC, top: 587.9, rows: M, run: [[565.7, -1234.4], [562.5, -1218.0]] }, { ...MIC, top: 587.9, rows: M, run: [[562.5, -1218.0], [575.4, -1215.5]] }, { ...MIC, top: 586.3, rows: M, run: [[575.6, -1216.3], [601.3, -1211.3]] },
    { ...MIC, top: 586.3, rows: M, run: [[601.3, -1211.3], [604.2, -1226.3]] }, { ...MIC, top: 586.3, rows: M, run: [[604.2, -1226.3], [578.5, -1231.3]] }, { ...MIC, top: 587.9, rows: M, run: [[578.6, -1231.9], [565.7, -1234.4]] }] },
};
/** Rings (world, flat) of the walls that go, per house. */
export const instHide = (k) => strips(world(), INST[k].fronts.map((f) => f.run), 0.3, 0.6);
/** … of the doors and balconies that hung on them (details only). */
export const instDetails = (k) => strips(world(), INST[k].fronts.map((f) => f.run), DETAIL, 0.6);

function front(ctx, F, s, eave) {
  const { B, near } = ctx, Q = edge(F, s.run), L = runLength(s.run), slab = (u, y) => [u * 0.4, y * 0.4], stone = () => { B.F = Q; B.use('stone'); B.pat = SMOOTH; };
  const spread = (step, m = 0.6) => { const n = Math.max(1, Math.round((L - 2 * m) / step)), w = (L - 2 * m) / n; return Array.from({ length: n }, (_, k) => [m + k * w, m + (k + 1) * w]); };
  // edge of the surveyed roof that goes with the wall below it
  stone(); box(B, Q, -0.5, L + 0.5, s.top - 0.2, s.top - 0.03, -0.42, 0.75, eave, 'flrtd');
  if (s.kind === 'plain') { face(ctx, Q, 0, L, s.y0, s.top, 0, K.concrete, SLAB, slab); return; }
  if (s.kind === 'fins') {
    face(ctx, Q, 0, L, s.y0, s.top, 0, K.concrete, SLAB, slab); const G = spread(2.8, 0.3), a = G[0][0], b = G.at(-1)[1];
    for (const [y0, y1] of s.rows) windows(ctx, Q, a, b, y0, y1, 0.03, G.length * 2, K.panel, STRIP);
    windows(ctx, Q, a, b, s.hall[0], s.hall[1], 0.03, G.length * 2, K.glass, CURTAIN);
    if (near) { stone(); for (const u of [...G.map((g) => g[0]), b]) { box(B, Q, u - 0.1, u + 0.1, s.hall[1], s.top - 0.2, 0, 0.35, K.concrete, 'flrd'); box(B, Q, u - 0.14, u + 0.14, s.y0, s.hall[1], 0.04, 0.3, K.concrete, 'flr'); } }
    return;
  }
  if (s.kind === 'bay') { // glass box with blinds on a plastered foot
    face(ctx, Q, 0, L, s.y0, 575.6, 0, K.plaster, SMOOTH); face(ctx, Q, 0, L, 575.6, s.top, 0, K.steel, 0); windows(ctx, Q, 0.2, L - 0.2, 576.0, 578.7, 0.03, Math.round(L / 1.6), K.sash, WIN);
    for (const [u, v] of near ? spread(2.6) : []) windows(ctx, Q, (u + v) / 2 - 0.65, (u + v) / 2 + 0.65, 573.6, 575, 0.03, 1, K.sash, WIN); return;
  }
  const old = s.kind === 'old'; face(ctx, Q, 0, L, s.y0, s.top, 0, old ? K.ochre : K.plaster, SMOOTH);
  if (old) { face(ctx, Q, 0, L, s.y0, 576.0, 0.02, K.base, AGG, (u, y) => [u + 737, y]); stone(); box(B, Q, 0, L, 575.95, 576.15, 0, 0.1, K.light, near ? 'ftd' : 'f'); if (near) for (const u of [0, L - 0.55]) box(B, Q, u, u + 0.55, 576.1, s.top - 0.2, 0, 0.05, K.base, 'flr'); }
  if (s.hall) { windows(ctx, Q, 0.4, L - 0.4, s.hall[0], s.hall[1], 0.03, Math.round(L / 1.6), K.glass, CURTAIN); if (near) { stone(); for (const [u] of [...spread(3.3, 0.2), [L - 0.5]]) box(B, Q, u, u + 0.3, s.y0, s.hall[1], 0.04, 0.35, K.plaster, 'flr'); } }
  const G = spread(old ? 3.1 : s.step ?? 2.4, 0.5), w = old ? 0.6 : s.kind === 'pairs' ? 0.54 : 0.68;
  for (const [y0, y1] of s.rows) {
    if (!near) { windows(ctx, Q, G[0][0], G.at(-1)[1], y0, y1, 0.03, G.length, K.sash, WIN); continue; }
    G.forEach(([a, b]) => { const u = (a + b) / 2; if (old) face(ctx, Q, u - w - 0.17, u + w + 0.17, y0 - 0.2, y1 + 0.24, 0.035, K.light, SMOOTH); else if (s.kind === 'pairs') face(ctx, Q, u - w - 0.06, u + w + 0.06, y0 - 0.08, y1 + 0.06, 0.035, K.steel, 0); windows(ctx, Q, u - w, u + w, y0, y1, 0.05, s.kind === 'pairs' ? 2 : 1, K.sash, WIN); });
  }
}

export function buildInstituts(B, { lod = 'near' } = {}) {
  const ctx = { B, near: lod === 'near' }, F = world(); for (const h of Object.values(INST)) for (const s of h.fronts) front(ctx, F, s, h.eave); B.F = null; B.pat = 0; return B;
}

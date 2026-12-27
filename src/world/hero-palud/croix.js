// Temple de la Croix-d'Ouchy, Avenue d'Ouchy 45 (w19, report 135). Owner: hero-palud. The whole church; it replaces the surveyed volume, whose collider stays.
// Built 1840 as a hall of three bays, enlarged 1902 (fourth bay, transept, front and tower), hall at the east end 1912-17.
// Plan, heights, ledges, eaves, porches, hedges: 2025 laser survey. The aerial photo shows the tower at the corner because tall things lean outward on it: it stands in the middle of the front.
// Front, tower, clock, inscription, porch, colours, side porch: a free photo of the west front (2026). Not seen, so invented: the windows of the nave, the transept and the hall.
// Frame: u along the front, left (north) to right seen from the avenue, y up, c outward to the avenue; the church runs to negative c.
import { box, makeFrame, subFrame, rgb, archOutline, rectOutline, wallWithHoles, planeFan, revolve, inscription } from './geom.js';
import { wall, four } from './kit.js';
import { squareRoof } from './fronts.js';

const A = (25 * Math.PI) / 180, N = [-Math.cos(A), -Math.sin(A)];
export const CO = {
  frame: { o: [-347.187, 320.514], t: [N[1], -N[0]], n: N }, base: 411.6,
  front: { u: 5.95, c: 2.05, back: -1, cornice: 421.95, edge: [6.4, 2.95], apex: 424.6 },
  wing: { u: 7.05, c: -0.95, back: -3, edge: 7.4 }, attic: { u: 5.75, wide: 6.35, c: 1.95, y: 425.3, cap: 425.65 },
  tower: { c: -0.2, clock: 1.85, ledge: [429.17, 2.2], bell: 1.6, eaves: [435.1, 2.72], apex: 436.4, cross: 438.6 },
  nave: { u: 7.05, eave: 420.92, edge: 7.5, ridge: 424.05, end: -33.35 },
  transept: { u: 10.35, c: [-21.05, -30.6], edge: 11.3, rim: [-20.4, -31.7], eave: 422.0, ridge: 424.3, plinth: 414.48 },
  hall: { u: 6.2, edge: 6.65, eave: 419.95, ridge: 422.55, hip: -38.2, apse: [[-40.4, 6.2], [-42.6, 2.9]] },
  bed: { board: [-3.1, 11.6, 0.8], bench: [0.1, 13, 0.95] },      // notice board and bench before the church: place from the photo, within a metre or two
  porch: { u: 2.05, c: 3.95, roof: [2.72, 5.0], eave: 418.33, top: 419.3, floor: 412.98 }, side: { c: [-18.85, -21.05], u: 10.3, low: 416.8, high: 417.8 },
};
export const coFrame = () => makeFrame(CO.frame.o, CO.frame.t, CO.frame.n);
const rect = (F, u0, u1, c0, c1) => [[u0, c0], [u1, c0], [u1, c1], [u0, c1]].map(([u, c]) => { const p = F(u, 0, c); return [p[0], p[2]]; });
/** The whole surveyed church goes. Flat ring [x, z, …]. */
export const coHide = () => rect(coFrame(), -12.5, 12.5, -45, 5.5).flat();
/** Where the model stands out from the outline of the survey: piers of the porch, side porches, the walls of the nave, the round end of the hall. */
export function coColliders() {
  const F = coFrame(), P = CO.porch, S = CO.side, [[a, w], [b, v]] = CO.hall.apse, { board: G, bench: H } = CO.bed, solid = (u0, u1, c0, c1, y1) => ({ ring: rect(F, u0, u1, c0, c1), y0: CO.base, y1 });
  return { decks: [], solids: [
    ...[-1, 1].map((s) => solid(Math.min(s * P.u, s * (P.u - 0.55)), Math.max(s * P.u, s * (P.u - 0.55)), 2, P.c, P.eave)),
    ...[-1, 1].map((s) => solid(Math.min(s * 7, s * S.u), Math.max(s * 7, s * S.u), S.c[1], S.c[0] - 0.35, S.low)),
    ...[-1, 1].map((s) => solid(...[s * 5.8, s * CO.nave.u].sort((x, y) => x - y), CO.transept.c[0], CO.wing.c, CO.nave.eave)), // (the outline of the survey runs up to half a metre inside its walls)
    { ring: rect(F, G[0] - G[2], G[0] + G[2], G[1] - 0.05, G[1] + 0.05), y0: CO.base, y1: 414.3 }, { ring: rect(F, H[0] - H[2], H[0] + H[2], H[1] - 0.25, H[1] + 0.25), y0: CO.base, y1: 413.3 },
    { ring: [[w, -33], [w, a], [v, b], [-v, b], [-w, a], [-w, -33]].map(([u, c]) => { const p = F(u, 0, c); return [p[0], p[2]]; }), y0: CO.base, y1: CO.hall.eave },
  ] };
}

const K = {
  stone: rgb('#a8a18a'), pil: rgb('#979686'), light: rgb('#b9b196'), dark: rgb('#7d7866'), plaster: rgb('#b7afa1'), field: rgb('#a89789'), plate: rgb('#8f8069'), letter: rgb('#6d5f4c'),
  tile: rgb('#7f5a44'), ridge: rgb('#8d6850'), zinc: rgb('#c6cacd'), wood: rgb('#4a3a2f'), door: rgb('#5f3a20'), leaf: rgb('#6f4728'), copper: rgb('#6fa287'), black: rgb('#15161a'), dial: rgb('#f0f1f0'), step: rgb('#a5a49e'), bronze: rgb('#5c5138'), lead: rgb('#565247'), glass: rgb('#2a3036'), bar: rgb('#6b6459'), lamp: rgb('#f3f1e6'), notice: rgb('#e4e2da'), paper: rgb('#aebfc2'), slat: rgb('#a8743f'),
};
const ASHLAR = 1, SMOOTH = 0, RENDER = -1;

/** Mouldings that run round a block: levels [y0, y1, out] on the sides `on` (0 front, 1 right, 2 back, 3 left) of [u0, u1, c0, c1]; modillions `step` m apart under the last level. */
function mould({ B, near }, F, r, levels, on = [0, 1, 3], step = 0, col = K.light) {
  B.F = F; B.use('stone'); B.pat = SMOOTH; const [u0, u1, c0, c1] = r, h = (k, d) => (on.includes(k) ? d : 0);
  for (const [y0, y1, d] of near ? levels : levels.slice(-1)) box(B, F, u0 - h(3, d), u1 + h(1, d), y0, y1, c0 - h(2, d), c1 + h(0, d), col, 'fblrtd');
  if (!near || !step) return;
  const [y, , d] = levels.at(-1), S = four(F, r);
  for (const k of on) { const [Q, L] = S[k], n = Math.round(L / step); for (let i = 0; i <= n; i++) { const u = 0.1 + ((L - 0.2) * i) / n; box(B, Q, u - 0.1, u + 0.1, y - 0.2, y, 0, d * 0.8, col, 'flrd'); } }
}
/** Pilasters at [centre, half width] on the wall of frame Q, with a foot and a capital. */
function pilasters({ B, near }, Q, at, y0, y1, c, d = 0.12) {
  B.F = Q; B.use('stone');
  for (const [u, w] of at) { B.pat = near ? ASHLAR : SMOOTH; box(B, Q, u - w, u + w, y0, y1, c, c + d, K.pil, 'flr'); if (!near) continue; B.pat = SMOOTH; box(B, Q, u - w - 0.06, u + w + 0.06, y1 - 0.42, y1 - 0.2, c, c + d + 0.07, K.light, 'flrtd'); box(B, Q, u - w - 0.1, u + w + 0.1, y1 - 0.2, y1, c, c + d + 0.13, K.light, 'flrtd'); box(B, Q, u - w - 0.07, u + w + 0.07, y0, y0 + 1.1, c, c + d + 0.08, K.pil, 'flrt'); }
}
/** Sloped cornice of a gable [u0, u1] in frame Q: eaves at y, apex at `top`, standing from c0 to c1, metal on it. */
function raking({ B, near }, Q, u0, u1, y, top, c0, c1, under) {
  const um = (u0 + u1) / 2, t = 0.34; B.F = Q;
  for (const [a, s] of [[u0, -1], [u1, 1]]) {
    B.use('paint'); B.pat = SMOOTH; B.oquad(Q(a, y, c0), Q(a, y, c1), Q(um, top, c1), Q(um, top, c0), K.zinc, Q.dir(s * 0.4, 1, 0));
    B.use('stone'); B.oquad(Q(a, y, c1), Q(um, top, c1), Q(um, top - t, c1), Q(a, y - 0.05, c1), K.light, Q.dir(0, 0, 1)); B.oquad(Q(a, y - 0.05, c1), Q(um, top - t, c1), Q(um, top - t, under), Q(a, y - 0.05, under), K.light, Q.dir(-s * 0.4, -1, 0));
    if (near) for (let i = 1; i < 8; i++) { const f = i / 8.4, u = a + (um - a) * f, v = y - 0.05 + (top - t - y + 0.05) * f; box(B, Q, u - 0.1, u + 0.1, v - 0.2, v + 0.06, under, c1 - 0.2, K.light, 'flrd'); }
  }
}
const tri = (B, Q, u0, u1, y, top, c, col) => { B.F = Q; B.use('stone'); B.pat = SMOOTH; B.otri(Q(u0, y, c), Q(u1, y, c), Q((u0 + u1) / 2, top, c), col, Q.dir(0, 0, 1)); };
/** Two slopes of tiles with the ridge along the frame's c; closed underneath by the boards of the eaves. */
function saddle({ B, near }, Q, w, c0, c1, y, top, over = 0.45) {
  B.F = Q; B.pat = SMOOTH;
  for (const s of [-1, 1]) {
    B.use('roof'); B.oquad(Q(s * w, y, c0), Q(s * w, y, c1), Q(0, top, c1), Q(0, top, c0), K.tile, Q.dir(s * 0.4, 1, 0)); if (near) B.oquad(Q(0, top + 0.09, c0), Q(0, top + 0.09, c1), Q(s * 0.17, top - 0.05, c1), Q(s * 0.17, top - 0.05, c0), K.ridge, Q.dir(s * 0.4, 1, 0));
    B.use('paint'); box(B, Q, Math.min(s * w, s * (w - over)), Math.max(s * w, s * (w - over)), y - 0.16, y - 0.02, c0, c1, K.wood, 'lrd');
  }
}

const arched = (u, w, y0, y1, o = {}) => ({ u, w, y0, y1, arch: true, kind: 'glass', cols: 2, rows: 5, seg: 8, trimSeg: 8, bar: K.bar, trimW: 0.2, ...o });

function front(ctx, F) {
  const { B, near } = ctx, f = CO.front, w = CO.wing, a = CO.attic, y0 = CO.base, top = 420.15;
  // plastered middle between ashlar corners, sides, the two wings behind
  B.F = F; B.use('stone'); B.pat = RENDER; box(B, F, -f.u, f.u, y0, 421.7, f.back, f.c, K.plaster, 'f'); B.pat = near ? ASHLAR : SMOOTH; box(B, F, -f.u, f.u, y0, 421.7, f.back, f.c, K.stone, 'lr'); box(B, F, -w.u, w.u, y0, 421.7, w.back, w.c, K.stone, 'flr');
  pilasters(ctx, F, [[-5.2, 0.75], [5.2, 0.75]], y0, top, f.c); if (near) for (const [Q, L] of [four(F, [-f.u, f.u, f.back, f.c])[1], four(F, [-f.u, f.u, f.back, f.c])[3]]) pilasters(ctx, Q, [[L / 2, L / 2 - 0.06]], y0, top, 0, 0.1);
  mould(ctx, F, [-f.u, f.u, f.back, f.c], [[top, 420.42, 0.2], [421.05, 421.2, 0.17], [421.5, 421.66, 0.22], [421.72, f.cornice, 0.45]], [0, 1, 3], 0.78);
  mould(ctx, F, [-w.u, w.u, w.back, w.c], [[top, 420.42, 0.14], [421.72, f.cornice, 0.35]], [0, 1, 3], 0.78);
  // the cornice of the front stands out furthest; pediment on it, its floor of metal
  B.use('stone'); box(B, F, -f.edge[0], f.edge[0], f.cornice - 0.23, f.cornice, f.c, f.edge[1], K.light, 'flrd'); B.use('paint'); box(B, F, -f.edge[0], f.edge[0], f.cornice - 0.01, f.cornice + 0.01, f.c - 0.2, f.edge[1], K.zinc, 't'); box(B, F, -w.edge, w.edge, f.cornice - 0.01, f.cornice + 0.01, w.back, w.c + 0.35, K.zinc, 't');
  tri(B, F, -5.75, 5.75, f.cornice, f.apex - 0.35, f.c + 0.1, K.light); if (near) tri(B, F, -3.9, 3.9, f.cornice + 0.24, f.apex - 0.95, f.c + 0.13, K.field);
  raking(ctx, F, -f.edge[0], f.edge[0], f.cornice + 0.02, f.apex, a.c, f.edge[1], f.c + 0.1);
  if (near) { B.F = F; B.use('stone'); B.pat = SMOOTH; box(B, F, -3.15, 3.15, 420.5, 421.08, f.c, f.c + 0.05, K.plate, 'flrtd'); B.use('paint'); inscription(B, F, "C'EST ICI LA MAISON DE DIEU", 0, 420.63, 0.31, f.c + 0.058, K.letter); }
  // attic behind the pediment, wider in its rear half, raised blocks with metal caps at its corners
  for (const [u, c0, c1] of [[a.u, -1.2, a.c], [a.wide, -3, -1.2]]) {
    B.F = F; B.use('stone'); B.pat = RENDER; box(B, F, -u, u, f.cornice, a.y, c0, c1, K.plaster, 'fblr'); mould(ctx, F, [-u, u, c0, c1], [[a.y - 0.62, a.y - 0.5, 0.1], [a.y - 0.3, a.y, 0.25]], [0, 1, 2, 3]); B.use('paint'); box(B, F, -u - 0.25, u + 0.25, a.y, a.y + 0.03, c0 - 0.25, c1 + 0.25, K.zinc, 'flrbt');
    for (const s of [-1, 1]) { const e = s * (u - 0.55); if (near) { B.use('stone'); B.pat = SMOOTH; box(B, F, e - 0.55, e + 0.55, f.cornice, a.y - 0.62, c1, c1 + 0.12, K.stone, 'flr'); box(B, F, s > 0 ? u : -u - 0.12, s > 0 ? u + 0.12 : -u, f.cornice, a.y - 0.62, c1 - 1.1, c1, K.stone, 'fblr'); } B.use('paint'); box(B, F, e - 0.62, e + 0.62, a.y + 0.03, a.cap, c1 - 1.1, c1 + 0.2, K.zinc); }
  }
}

function porch(ctx, F) {
  const { B, near } = ctx, p = CO.porch, c = CO.front.c, [ru, rc] = p.roof, fl = p.floor; B.F = F;
  B.use('stone'); B.pat = SMOOTH; for (const [i, d] of [0.62, 0.31, 0].entries()) box(B, F, -p.u + 0.55, p.u - 0.55, CO.base, fl - (2 - i) * 0.17, c, p.c - 0.1 + d - 0.31, K.step, 'ft');
  for (const s of [-1, 1]) { const [a, b] = [s * p.u, s * (p.u - 0.55)].sort((x, y) => x - y);
    B.pat = near ? ASHLAR : SMOOTH; box(B, F, a, b, CO.base, 417.2, p.c - 0.55, p.c, K.pil, 'fblr'); box(B, F, s > 0 ? a + 0.12 : a, s > 0 ? b : b - 0.12, CO.base, 417.2, c, p.c - 0.55, K.pil, 'lr'); B.pat = SMOOTH;
    if (near) { box(B, F, a - 0.08, b + 0.08, 416.95, 417.2, p.c - 0.63, p.c + 0.08, K.light, 'fblrd'); box(B, F, a - 0.07, b + 0.07, CO.base, 413.6, p.c - 0.6, p.c + 0.07, K.pil, 'fblrt'); } }
  box(B, F, -p.u - 0.05, p.u + 0.05, 417.2, p.eave - 0.12, c, p.c + 0.05, K.light, 'flrd');
  if (near) { box(B, F, -p.u - 0.14, p.u + 0.14, 417.52, 417.62, c, p.c + 0.14, K.light, 'flrtd'); for (let u = -1.6; u <= 1.61; u += 0.2) box(B, F, u - 0.05, u + 0.05, 417.72, 417.86, p.c + 0.05, p.c + 0.1, K.dark, 'f'); B.use('paint'); box(B, F, -0.75, 0.75, 417.1, 417.18, 3.1, 3.22, K.lamp, 'fblrd'); }
  // hipped roof of flat tiles against the front
  B.use('paint'); box(B, F, -ru, ru, p.eave - 0.13, p.eave, c, rc, K.wood, 'flrd'); B.use('roof'); const e = 1.5, y = p.eave, q = [F(-ru, y, rc), F(ru, y, rc), F(ru, y, c), F(-ru, y, c)], r = [F(-ru + e + 0.4, p.top, c), F(ru - e - 0.4, p.top, c), F(0, p.top, c + 0.9)];
  B.oquad(q[0], q[1], r[2], r[2], K.tile, F.dir(0, 1, 0.4)); B.oquad(q[1], q[2], r[1], r[2], K.tile, F.dir(0.4, 1, 0)); B.oquad(q[3], q[0], r[2], r[0], K.tile, F.dir(-0.4, 1, 0)); B.otri(r[0], r[1], r[2], K.tile, [0, 1, 0]);
  // double door with small lozenge windows, the name over it, plate and notice case
  const dc = c + 0.02, h = fl + 3.0; B.use('stone'); if (near) { B.pat = SMOOTH; box(B, F, -1.12, -0.9, fl, h + 0.22, dc, dc + 0.12, K.light, 'flr'); box(B, F, 0.9, 1.12, fl, h + 0.22, dc, dc + 0.12, K.light, 'flr'); box(B, F, -1.12, 1.12, h, h + 0.22, dc, dc + 0.12, K.light, 'flrtd'); box(B, F, -1.4, 1.4, h + 0.4, h + 0.85, dc, dc + 0.05, K.plate, 'f'); }
  B.use('paint'); box(B, F, -0.9, 0.9, fl, h, dc, dc + 0.02, K.door, 'f'); if (!near) return;
  inscription(B, F, 'EGLISE REFORMEE', 0, h + 0.52, 0.2, dc + 0.06, K.letter);
  for (const s of [-1, 1]) { const m = s * 0.46; for (const [a, b] of [[0.2, 0.95], [1.1, 2.0]]) { box(B, F, m - 0.32, m + 0.32, fl + a, fl + b, dc, dc + 0.05, K.leaf); box(B, F, m - 0.22, m + 0.22, fl + a + 0.1, fl + b - 0.1, dc, dc + 0.065, K.door, 'f'); } B.use('glass'); box(B, F, m - 0.3, m + 0.3, fl + 2.15, fl + 2.8, dc, dc + 0.03, K.glass, 'f'); B.use('paint'); for (let i = -2; i <= 2; i++) for (const k of [-1, 1]) { const x = m + i * 0.15, y = fl + 2.47; B.oquad(F(x - 0.14 * k - 0.012, y - 0.3, dc + 0.045), F(x - 0.14 * k + 0.012, y - 0.3, dc + 0.045), F(x + 0.14 * k + 0.012, y + 0.3, dc + 0.045), F(x + 0.14 * k - 0.012, y + 0.3, dc + 0.045), K.black, F.dir(0, 0, 1)); } }
  box(B, F, -0.02, 0.02, fl, h, dc, dc + 0.07, K.door, 'flr'); box(B, F, 0.08, 0.13, fl + 1.0, fl + 1.2, dc, dc + 0.12, K.bronze); box(B, F, -p.u + 0.08, -p.u + 0.47, 414.2, 414.75, p.c, p.c + 0.02, K.plate, 'f'); box(B, F, p.u - 0.6, p.u - 0.55, 414.3, 415.2, 2.5, 3.1, K.notice, 'l');
}

/** Disc in the wall plane. */
const disc = (B, S, y, r, c, col, n = 28) => planeFan(B, S, Array.from({ length: n }, (_, i) => [r * Math.cos((2 * Math.PI * i) / n), y + r * Math.sin((2 * Math.PI * i) / n)]), c, col);
/** Clock: white dial, twelve strokes for the numerals (double at III, VI, IX, XII), hands at a quarter past four. */
function clock(B, S, y, c, near) {
  B.F = S; B.use('stone'); B.pat = SMOOTH; if (near) { box(B, S, -1.02, 1.02, y - 1.05, y + 1.05, c, c + 0.05, K.light, 'flrtd'); box(B, S, -1.12, 1.12, y - 1.2, y - 1.05, c, c + 0.14, K.light, 'flrtd'); disc(B, S, y, 0.9, c + 0.06, K.dark); }
  B.use('paint'); disc(B, S, y, 0.8, c + 0.08, K.dial, near ? 28 : 12); const ray = (a, r0, r1, w) => { const s = Math.sin(a), k = Math.cos(a), p = (r, e) => S(r * s + e * k, y + r * k - e * s, c + 0.095); B.oquad(p(r0, -w), p(r0, w), p(r1, w), p(r1, -w), K.black, S.dir(0, 0, 1)); };
  if (near) for (let i = 0; i < 12; i++) for (const d of i % 3 ? [0] : [-0.05, 0.05]) ray((i * Math.PI) / 6 + d, 0.56, 0.74, 0.022); ray((4.25 * Math.PI) / 6, -0.1, 0.44, 0.045); ray(Math.PI / 2, -0.12, 0.66, 0.032);
}
function tower(ctx, F) {
  const { B, near } = ctx, T = CO.tower, C = makeFrame([F(0, 0, T.c)[0], F(0, 0, T.c)[2]], F.t, F.n), sides = [0, 1, 2, 3].map((k) => { let n = C.n; for (let i = 0; i < k; i++) n = [-n[1], n[0]]; return makeFrame(C.o, [n[1], -n[0]], n); }), w = T.clock, b = T.bell, y0 = CO.attic.y;
  const sq = (h, a, z, col = K.light, faces = 'fblrtd') => { B.F = C; B.use('stone'); B.pat = SMOOTH; box(B, C, -h, h, a, z, -h, h, col, faces); };
  sq(2.15, y0, 426.0, K.dark, 'fblrt'); B.pat = near ? ASHLAR : SMOOTH; box(B, C, -w, w, 426.0, 429.0, -w, w, K.stone, 'fblr');
  // scrolls on both sides, before and behind
  const curve = Array.from({ length: near ? 6 : 3 }, (_, i, k = i / (near ? 5 : 2)) => [w + 0.72 * (1 - Math.cos((k * Math.PI) / 2)) , 428.3 - 1.65 * Math.sin((k * Math.PI) / 2)]);
  for (const [c0, c1] of [[0.85, 1.65], [-1.65, -0.85]]) for (const s of [-1, 1]) { const P = curve.map(([u, y]) => [s * u, y]), out = [[s * w, y0], ...P, [s * (w + 0.72), 426.62], [s * (w + 0.72), y0]]; B.F = C; B.use('stone'); B.pat = SMOOTH; for (const [c, d] of [[c1, 1], [c0, -1]]) for (let i = 1; i + 1 < out.length; i++) B.otri(C(...out[0], c), C(...out[i], c), C(...out[i + 1], c), K.stone, C.dir(0, 0, d)); for (let i = 0; i + 1 < P.length; i++) B.oquad(C(...P[i], c0), C(...P[i], c1), C(...P[i + 1], c1), C(...P[i + 1], c0), K.light, C.dir(s, 1, 0)); const [a, z] = [s * (w + 0.62), s * (w + 1.12)].sort((p, q) => p - q); box(B, C, a, z, y0, 426.62, c0 - 0.03, c1 + 0.03, K.stone); if (near) box(B, C, a - 0.05, z + 0.05, 426.62, 426.76, c0 - 0.08, c1 + 0.08, K.light, 'fblrtd'); }
  for (const [k, S] of sides.entries()) { if (k !== 2) clock(B, S, 427.45, w, near); if (!near) continue; B.F = S; B.use('stone'); B.pat = SMOOTH; // frieze: three strips, a disc, three strips …
    for (let i = 0; i < 5; i++) { const u = -1.6 + i * 0.8; for (const d of [-0.12, 0, 0.12]) box(B, S, u + d - 0.04, u + d + 0.04, 428.62, 428.95, w, w + 0.05, K.light, 'flrd'); if (i < 4) planeFan(B, S, Array.from({ length: 10 }, (_, j) => [u + 0.4 + 0.13 * Math.cos((j * Math.PI) / 5), 428.79 + 0.13 * Math.sin((j * Math.PI) / 5)]), w + 0.03, K.dark); } }
  if (near) sq(w + 0.08, 428.5, 428.58); sq(w + 0.17, 428.98, 429.08); sq(T.ledge[1], 429.08, 429.22); sq(1.78, 429.22, 430.42, K.stone, 'fblrt'); sq(1.86, 430.42, 430.6);
  // bell storey: twin lights and a round eye under one arch, open through the tower
  const lights = (s) => archOutline(s * 0.42 - 0.31, s * 0.42 + 0.31, 430.75, 433.0, near ? 7 : 3), eye = Array.from({ length: near ? 12 : 6 }, (_, i, n = near ? 12 : 6) => [0.27 * Math.cos((2 * Math.PI * i) / n), 433.68 + 0.27 * Math.sin((2 * Math.PI * i) / n)]), H = [lights(-1), lights(1), eye];
  for (const S of sides) { B.F = S; B.use('stone'); B.pat = SMOOTH; wallWithHoles(B, S, -b, b, 430.6, 434.5, b, near ? H : [], K.light, { depth: 0.3, revealCol: K.stone });
    if (!near) { B.use('paint'); for (const h of H.slice(0, 2)) planeFan(B, S, h, b + 0.02, K.black); continue; }
    for (const s of [-1, 1]) { box(B, S, s * 1.32 - 0.28, s * 1.32 + 0.28, 430.6, 434.05, b, b + 0.09, K.stone, 'flr'); box(B, S, s * 1.32 - 0.33, s * 1.32 + 0.33, 433.85, 434.05, b, b + 0.14, K.light, 'flrtd'); }
    const arc = Array.from({ length: 13 }, (_, i) => { const a = (Math.PI * i) / 12; return [Math.cos(a), Math.sin(a)]; }); for (let i = 0; i < 12; i++) { const [p, q] = [arc[i], arc[i + 1]], at = (v, r, c) => S(v[0] * r, 433.12 + v[1] * r, c); B.oquad(at(p, 0.84, b + 0.07), at(q, 0.84, b + 0.07), at(q, 0.98, b + 0.07), at(p, 0.98, b + 0.07), K.light, S.dir(0, 0, 1)); B.oquad(at(p, 0.84, b), at(q, 0.84, b), at(q, 0.84, b + 0.07), at(p, 0.84, b + 0.07), K.stone, S.dir(-p[0], -p[1], 0)); }
    const [x, , z] = S(0, 0, b - 0.02); revolve(B, x, z, [[0.13, 430.75], [0.09, 430.9], [0.085, 432.7], [0.16, 432.98]], 8, K.light, { cap: false }); }
  if (near) { B.F = C; B.use('paint'); B.pat = SMOOTH; box(B, C, -b + 0.3, b - 0.3, 430.6, 430.66, -b + 0.3, b - 0.3, K.dark, 't'); box(B, C, -b + 0.3, b - 0.3, 434.4, 434.44, -b + 0.3, b - 0.3, K.wood, 'd'); for (const u of [-0.5, 0.5]) { box(B, C, u - 0.08, u + 0.08, 432.75, 432.95, -b + 0.3, b - 0.3, K.wood, 'lrtd'); for (const c of [-0.5, 0.5]) { const [x, , z] = C(u, 0, c); revolve(B, x, z, [[0.42, 431.75], [0.3, 432.0], [0.24, 432.45], [0.1, 432.72]], 10, K.bronze); } } }
  sq(b + 0.12, 434.2, 434.3); sq(b + 0.24, 434.5, 434.72);
  const [ey, eh] = T.eaves; B.F = C; B.use('paint'); box(B, C, -eh, eh, ey - 0.13, ey, -eh, eh, K.wood, 'fblrd'); if (near) { box(B, C, -b, b, 434.72, ey - 0.13, -b, b, K.wood, 'fblr'); for (const S of sides) for (let u = -2.4; u <= 2.41; u += 0.48) box(B, S, u - 0.05, u + 0.05, ey - 0.3, ey - 0.13, b, eh - 0.1, K.wood, 'flrd'); }
  squareRoof(ctx, C, 0, 0, [[eh, ey], [0.08, T.apex]], K.tile, 'roof');
  B.F = C; B.use('paint'); box(B, C, -0.07, 0.07, T.apex - 0.1, T.cross, -0.07, 0.07, K.copper); box(B, C, -0.68, 0.68, T.cross - 0.78, T.cross - 0.62, -0.06, 0.06, K.copper, 'fblrtd');
}

function body(ctx, F) {
  const { B, near } = ctx, n = CO.nave, t = CO.transept, h = CO.hall, y0 = CO.base, [t0, t1] = t.c;
  const style = { pat: RENDER, col: K.plaster, trim: K.light, bar: K.bar, reveal: K.stone };
  // nave: four bays on each side between pilasters
  for (const s of [-1, 1]) {
    const L = -CO.wing.back + t0, len = -L, Q = s > 0 ? subFrame(F, n.u, CO.wing.back, 0, -1) : subFrame(F, -n.u, t0, 0, 1), at = (d) => (s > 0 ? d : len - d), bays = [2.15, 6.35, 10.55, 14.6];
    wall(ctx, Q, 0, len, y0, 420.6, style, bays.map((d) => arched(at(d), 1.55, 415.3, 419.75))); pilasters(ctx, Q, [0.3, 4.25, 8.45, 12.65].map((d) => [at(d), 0.3]), y0, 420.5, 0); B.F = Q; B.use('stone'); B.pat = SMOOTH; if (near) box(B, Q, 0, len, y0, 414.0, 0, 0.09, K.pil, 'ft');
    box(B, Q, 0, len, 420.42, 420.62, 0, 0.12, K.light, 'fd');
    const E = s > 0 ? subFrame(F, n.u, t1, 0, -1) : subFrame(F, -n.u, n.end, 0, 1), e = t1 - n.end; wall(ctx, E, 0, e, y0, 420.6, { ...style, col: K.stone, pat: ASHLAR });
  }
  saddle(ctx, F, n.edge, n.end, CO.wing.back + 0.1, n.eave, n.ridge);
  { const Q = subFrame(F, n.u, n.end, -1, 0); wall(ctx, Q, 0, 2 * n.u, 418, 420.7, style, [], [[0, 418], [2 * n.u, 418], [2 * n.u, 420.7], [n.u, n.ridge - 0.12], [0, 420.7]]); }
  // chimney beside the ridge of the choir
  B.F = F; B.use('stone'); B.pat = SMOOTH; box(B, F, -1.75, -0.75, 423, 424.85, -33.0, -32.2, K.dark);
  // transept: two gabled fronts like the main one
  const X = subFrame(F, 0, (t.rim[0] + t.rim[1]) / 2, 0, 1); saddle(ctx, X, (t.rim[0] - t.rim[1]) / 2, -t.u, t.u, t.eave, t.ridge, 0.6);
  for (const s of [-1, 1]) {
    const Q = s > 0 ? subFrame(F, t.u, t0, 0, -1) : subFrame(F, -t.u, t1, 0, 1), L = t0 - t1, m = L / 2;
    wall(ctx, Q, 0, L, y0, 421.7, style, [arched(m, 1.7, 415.4, 420.0), arched(m - 2.5, 1.15, 415.4, 418.9), arched(m + 2.5, 1.15, 415.4, 418.9)]);
    pilasters(ctx, Q, [[0.55, 0.5], [L - 0.55, 0.5]], y0, 420.15, 0); B.F = Q; B.use('stone'); B.pat = near ? ASHLAR : SMOOTH; box(B, Q, 0, L, y0, t.plinth, 0, 0.2, K.pil, 'flrt');
    mould(ctx, Q, [0, L, -0.5, 0], [[420.15, 420.42, 0.14], [421.05, 421.2, 0.12], [421.72, t.eave - 0.03, 0.55]], [0, 1, 3], 0.78);
    B.use('stone'); box(B, Q, -0.65, L + 0.65, t.eave - 0.22, t.eave - 0.02, 0, t.edge - t.u, K.light, 'flrtd'); tri(B, Q, -0.1, L + 0.1, t.eave - 0.02, t.ridge - 0.3, 0.1, K.light); if (near) tri(B, Q, 1.6, L - 1.6, t.eave + 0.2, t.ridge - 0.85, 0.13, K.field); raking(ctx, Q, m - 5.65, m + 5.65, t.eave, t.ridge + 0.02, 0, t.edge - t.u, 0.1);
    // its walls beside the nave
    B.F = F; B.use('stone'); B.pat = near ? ASHLAR : SMOOTH; const [a, b] = [s * n.u, s * t.u].sort((p, q) => p - q); box(B, F, a, b, y0, 421.8, t1, t0, K.stone, 'fb'); if (near) for (const [c, d] of [[t0, 0.14], [t1 - 0.14, 0.14]]) { B.pat = SMOOTH; box(B, F, a, b, 420.15, 420.42, c, c + d, K.light, 'fbtd'); }
  }
  // hall at the east end with its broken end
  const P = [[h.u, n.end], [h.u, h.apse[0][0]], [h.apse[1][1], h.apse[1][0]], [-h.apse[1][1], h.apse[1][0]], [-h.u, h.apse[0][0]], [-h.u, n.end]];
  for (let i = 0; i + 1 < P.length; i++) { const [p, q] = [P[i], P[i + 1]], L = Math.hypot(q[0] - p[0], q[1] - p[1]), Q = subFrame(F, p[0], p[1], q[0] - p[0], q[1] - p[1]), k = L > 6 ? 2 : 1; wall(ctx, Q, 0, L, y0, h.eave - 0.2, style, Array.from({ length: k }, (_, j) => ({ u: (L * (j + 0.5)) / k, w: Math.min(1.7, L - 1.4), y0: 414.6, y1: 418.3, kind: 'glass', cols: 3, rows: 4, bar: K.bar }))); B.F = Q; B.use('stone'); B.pat = SMOOTH; if (near) box(B, Q, 0, L, y0, 413.6, 0, 0.1, K.pil, 'ft'); }
  const g = h.edge / h.u, R = P.map(([u, c]) => F(u * g, h.eave, c < n.end - 1 ? c - 0.42 : c)), a = F(0, h.ridge, n.end), b = F(0, h.ridge, h.hip); B.F = F; B.use('roof'); B.pat = SMOOTH; B.oquad(R[0], R[1], b, a, K.tile, F.dir(0.4, 1, 0)); B.oquad(R[4], R[5], a, b, K.tile, F.dir(-0.4, 1, 0)); for (const i of [1, 2, 3]) B.otri(R[i], R[i + 1], b, K.tile, [0, 1, 0]);
  B.use('paint'); for (let i = 0; i + 1 < R.length; i++) { const [p, q] = [R[i], R[i + 1]], dn = (v) => [v[0], v[1] - 0.16, v[2]], o = [(q[2] - p[2]), 0, -(q[0] - p[0])]; B.oquad(p, q, dn(q), dn(p), K.wood, o); }
  { const lo = (v) => { const r = F.inv(v); return F(r[0] / g, h.eave - 0.16, r[2] < n.end - 1 ? r[2] + 0.42 : r[2]); }; for (let i = 0; i + 1 < R.length; i++) B.oquad([R[i][0], h.eave - 0.16, R[i][2]], [R[i + 1][0], h.eave - 0.16, R[i + 1][2]], lo(R[i + 1]), lo(R[i]), K.wood, [0, -1, 0]); }
}

/** The porches in the corners between nave and transept: a lean-to of tiles on a round column, a door behind it that looks to the avenue. */
function sidePorches(ctx, F) {
  const { B, near } = ctx, S = CO.side, [c0, c1] = S.c, u0 = CO.nave.u;
  for (const s of [-1, 1]) {
    const e = s * S.u, i = s * u0, o = [Math.min(e, i), Math.max(e, i)]; B.F = F;
    B.use('roof'); B.pat = SMOOTH; B.oquad(F(o[0], S.low, c0), F(o[1], S.low, c0), F(o[1], S.high, c1), F(o[0], S.high, c1), K.tile, F.dir(0, 1, 0.4)); B.use('paint'); B.otri(F(e, S.low, c0), F(e, S.low, c1), F(e, S.high, c1), K.wood, F.dir(s, 0, 0)); box(B, F, ...o, S.low - 0.14, S.low, c1, c0, K.wood, 'flrd');
    B.use('stone'); box(B, F, o[0] + 0.1, o[1] - 0.05, S.low - 0.5, S.low - 0.14, c0 - 0.7, c0 - 0.35, K.light, 'fblrd'); box(B, F, ...[s * (S.u - 0.45), s * (S.u - 0.1)].sort((a, b) => a - b), S.low - 0.5, S.low - 0.14, c1, c0 - 0.7, K.light, 'lrd'); box(B, F, o[0], o[1], CO.base, 412.85, c1, c0 - 0.2, K.step, 'flrt');
    const [x, , z] = F(s * (S.u - 0.3), 0, c0 - 0.52); revolve(B, x, z, near ? [[0.24, 412.85], [0.24, 413.0], [0.17, 413.08], [0.15, 416.05], [0.23, 416.2], [0.23, S.low - 0.5]] : [[0.17, 412.85], [0.17, S.low - 0.5]], near ? 10 : 4, K.light, { cap: false });
    const m = s * 8.75, y = 412.85; B.use('paint'); box(B, F, m - 0.85, m + 0.85, y, y + 2.2, c1, c1 + 0.03, K.door, 'f'); B.use('glass'); box(B, F, m - 0.85, m + 0.85, y + 2.28, y + 2.95, c1, c1 + 0.03, K.glass, 'f'); if (!near) continue;
    B.use('paint'); for (const k of [-1, 1]) for (const [a, b] of [[0.2, 0.95], [1.1, 1.95]]) box(B, F, m + k * 0.42 - 0.28, m + k * 0.42 + 0.28, y + a, y + b, c1 + 0.03, c1 + 0.06, K.leaf); for (let j = 0; j <= 5; j++) { const u = m - 0.85 + j * 0.34; box(B, F, u - 0.015, u + 0.015, y + 2.28, y + 2.95, c1 + 0.03, c1 + 0.06, K.black, 'flr'); }
  }
}

/** Notice board of the parish and the bench before it, on the bed between church and avenue. */
function bed({ B, near }, F, ground) {
  if (!near) return; const { board: [u, c, w], bench: [bu, bc, bw] } = CO.bed, at = (a, b) => { const p = F(a, 0, b); return ground?.(p[0], p[2]) ?? 412.4; }, g = at(u, c), h = at(bu, bc); B.F = F; B.use('paint'); B.pat = SMOOTH;
  for (const s of [-w, w]) box(B, F, u + s - 0.035, u + s + 0.035, g - 0.3, g + 2.0, c - 0.035, c + 0.035, K.notice, 'fblrt'); box(B, F, u - w, u + w, g + 0.85, g + 1.95, c - 0.03, c + 0.03, K.notice, 'fbtd'); box(B, F, u - w + 0.09, u + w - 0.09, g + 0.94, g + 1.86, c + 0.03, c + 0.034, K.paper, 'f');
  for (const s of [-bw + 0.15, bw - 0.15]) box(B, F, bu + s - 0.03, bu + s + 0.03, h - 0.2, h + 0.42, bc - 0.22, bc + 0.2, K.lead, 'fblr');
  for (let i = 0; i < 5; i++) { const d = bc - 0.2 + i * 0.1; box(B, F, bu - bw, bu + bw, h + 0.42, h + 0.46, d, d + 0.08, K.slat, 'fblrtd'); } for (let i = 0; i < 4; i++) { const y = h + 0.52 + i * 0.1; box(B, F, bu - bw, bu + bw, y, y + 0.08, bc - 0.27 - i * 0.02, bc - 0.23 - i * 0.02, K.slat, 'fblrtd'); }
}

export function buildCroix(B, { lod = 'near', ground } = {}) {
  const ctx = { B, near: lod === 'near' }, F = coFrame();
  front(ctx, F); porch(ctx, F); tower(ctx, F); body(ctx, F); sidePorches(ctx, F); bed(ctx, F, ground); B.F = null; return B;
}

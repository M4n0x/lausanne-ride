// Parlement vaudois (w19): the two fronts everybody knows. Owner: hero-palud.
// - Esplanade du Château: the old Grand Conseil of 1803, one storey high: four columns under a pediment, three arched oak doors, balustrades, behind it a hipped tiled roof
// - Rue Cité-Devant: the entrance of 2017, a deep concrete frame with a glass wall and a bronze box, between two old houses
// The great tiled roof (surveyed: a pyramid with a flat top) and the other wings keep the surveyed volume of the merged blocks; `hide`, `hideGate` are the outlines taken away from them.
// Cornices, roof, parapets, depth of the entrance: 2025 laser survey; doors, windows, joints, lettering, colours: free photos. No photo shows the east and west walls of the old house: plain.
// Frame: u along the esplanade front to the west, y up, c outward to the esplanade (north); c = 0 is the wall between the columns.
import { subFrame, box, rectOutline, planeFan, moulding, revolve, inscription, makeFrame, mix, rgb } from './geom.js';
import { wall, band, eaves, railing, four, inset, GLASS, DARK } from './kit.js';

export const PV = {
  frame: { o: [105, -1130], t: [-0.94303, -0.33271], n: [0.33271, -0.94303] },
  base: 540.8, floor: 542.15, front: { low: [-14.9, -12.3, 547.3], main: [-12.3, 7.8], right: [7.8, 12.5, 548.05], arch: 547.65, cornice: 548.7, top: 549.18, parapet: 550.5 },
  portico: { mid: -2.2, half: 6.55, c: 1.8, face: 1.15, cols: [-7.7, -4.1, -0.5, 3.1], colC: 0.72, apex: 551.55 },
  roof: { r: [-8.0, 13.3, -12.1, 0.6], y: 548.2, top: 551.13, ridge: [[-2.1, -5.7], [7.3, -5.7]], cut: -0.4 }, lantern: [-2.2, -1.9, 552.75], west: 528.5,
  gate: { u: -29.2, c: -28.95, w: 5.5, base: 533.6, floor: 535.05, top: 547.4, depth: 2.8 },
  // the west end of the square, held by a wall: the game's ground, taken from under the old outline, falls away there
  edge: { u0: 8.6, u1: 12.3, c: 4.3, y0: 541.2, y1: 541.42, foot: 533 },
  // the hall of 2017 behind: eaves square of the great roof and its open top [u0, u1, c0, c1], gallery round the glazed storey, concrete base (laser 2025; storey, gallery and base: photos of 2017)
  hall: { eave: [-1.0, 20.0, -34.55, -13.6], y: 544.7, top: [5.3, 13.6, -27.85, -20.0], apex: 561.35, slab: [540.35, 540.75], foot: 529 },
  hideHall: [[-1.3, -35.0], [20.9, -35.0], [20.9, -13.2], [-1.3, -13.2]],
  hide: [[-8.9, -11.3], [15.25, -11.3], [15.25, 6], [-8.9, 6]], hideGate: [[-29.4, -29.4], [-25.6, -29.4], [-25.6, -21.5], [-29.4, -21.5]],
};
export const pvFrame = () => makeFrame(PV.frame.o, PV.frame.t, PV.frame.n);
const flat = (r) => { const F = pvFrame(); return r.flatMap(([u, c]) => { const p = F(u, 0, c); return [p[0], p[2]]; }); };
export const pvHide = () => flat(PV.hide);
export const pvHideGate = () => flat(PV.hideGate);
export const pvHideHall = () => flat(PV.hideHall);

const K = {
  stone: rgb('#928c74'), light: rgb('#9d977f'), plinth: rgb('#aaa89e'), parapet: rgb('#a3a195'), oak: rgb('#8e6248'), oakLight: rgb('#a27557'), frame: rgb('#7c4a33'), brown: rgb('#35241f'), letters: rgb('#4d5248'),
  tile: rgb('#96604a'), ridge: rgb('#7a5344'), lead: rgb('#6d7070'), wood: rgb('#7d7668'), gravel: rgb('#9d9588'), concrete: rgb('#aba9a2'), soffit: rgb('#97958e'), steel: rgb('#2a2d30'), bronze: rgb('#a17d58'), leaf: rgb('#6b4231'), render: rgb('#cfc9ba'), hallTile: rgb('#b07253'), hallBase: rgb('#86857f'), black: rgb('#25272a'),
};
const S = { pat: 1, col: K.stone, trim: K.light, bar: K.frame, reveal: K.light };
const disc = (u, y, r, n = 14, ry = r) => Array.from({ length: n }, (_, k) => [u + r * Math.cos((k * 2 * Math.PI) / n), y + ry * Math.sin((k * 2 * Math.PI) / n)]);

/** Two carved oak leaves with a row of oval panes above and a fan window in the arch. */
function oakDoor(B, F, u, c) {
  const w = 0.92, y0 = PV.floor, spring = 546.28, r = w; B.F = F; B.use('paint');
  planeFan(B, F, rectOutline(u - w, u + w, y0, spring), c, K.oak);
  box(B, F, u - w, u + w, spring - 0.12, spring + 0.06, c, c + 0.1, K.oakLight, 'ftd');
  planeFan(B, F, rectOutline(u - w + 0.05, u + w - 0.05, 545.38, 545.9), c + 0.02, K.oakLight);
  for (let i = 0; i < 6; i++) { B.use('glass'); planeFan(B, F, disc(u - w + 0.2 + i * 0.288, 545.64, 0.115, 10, 0.19), c + 0.03, GLASS); }
  B.use('paint'); box(B, F, u - 0.02, u + 0.02, y0, 545.35, c, c + 0.025, K.brown, 'f');
  for (const s of [-1, 1]) {
    const m = u + s * 0.46, p = (a, b, h, k = K.oakLight) => box(B, F, m - h, m + h, a, b, c, c + 0.04, k, 'flrtd');
    p(543.75, 545.2, 0.3); planeFan(B, F, rectOutline(m - 0.2, m + 0.2, 543.88, 545.06), c + 0.045, K.oak); p(543.05, 543.35, 0.3); p(542.3, 542.95, 0.33);
    planeFan(B, F, disc(m, 542.62, 0.27), c + 0.05, K.oak); planeFan(B, F, disc(m, 542.62, 0.18), c + 0.06, K.oakLight); planeFan(B, F, disc(m, 542.62, 0.07, 8), c + 0.07, K.oak); planeFan(B, F, disc(m, 543.68, 0.11, 10), c + 0.07, K.brown);
  }
  // fan window: rays and an inner ring
  for (let k = 1; k < 8; k++) { const a = (Math.PI * k) / 8, d = [Math.cos(a), Math.sin(a)], q = [-d[1] * 0.018, d[0] * 0.018], g = spring + 0.06, P = (t, e) => F(u + d[0] * t + e * q[0], g + d[1] * t + e * q[1], c + 0.05); B.oquad(P(0.22, -1), P(r * 0.96, -1), P(r * 0.96, 1), P(0.22, 1), K.frame, F.dir(0, 0, 1)); }
  planeFan(B, F, [...disc(u, spring + 0.06, 0.24, 16).slice(0, 9)], c + 0.055, K.frame);
}

function column(B, F, u, near) {
  const c = PV.portico.colC, [x, , z] = F(u, 0, c), y0 = PV.floor, y1 = PV.front.arch, q = 0.5; B.F = F; B.use('stone'); B.pat = 0;
  box(B, F, u - q, u + q, y0, y0 + 0.4, c - q, c + q, K.plinth, 'fblrt');
  revolve(B, x, z, near ? [[0.47, y0 + 0.4], [0.47, y0 + 0.5], [0.38, y0 + 0.58], [0.365, y0 + 0.65], [0.365, y0 + 2], [0.315, y1 - 0.42], [0.36, y1 - 0.4], [0.36, y1 - 0.35], [0.315, y1 - 0.34], [0.315, y1 - 0.24], [0.42, y1 - 0.12]] : [[0.37, y0 + 0.4], [0.32, y1 - 0.12]], near ? 18 : 7, K.light, { cap: false });
  box(B, F, u - 0.44, u + 0.44, y1 - 0.12, y1, c - 0.44, c + 0.44, K.light, 'fblrtd');
}

function esplanade(ctx) {
  const { B, near } = ctx, F = pvFrame(), A = PV.front, P = PV.portico, [m0, m1] = A.main, H = 0.55, b = PV.base, up = [0, 1, 0], out = F.dir(0, 0, 1);
  // low wall to the neighbour, main wall, lower corner to the west
  const [l0, l1, ly] = A.low, [r0, r1, ry] = A.right;
  wall(ctx, F, l0, l1, b, ly, S); box(B, F, l0, l1, ly - 0.3, ly, -H, 0.12, K.light, 'fbtd');
  const door = near ? 'dark' : 'door', arched = [-5.8, -2.2, 1.35].map((u) => ({ u, w: 1.84, y0: PV.floor, y1: 547.2, arch: true, kind: door, leaf: K.oak, depth: 0.45, sill: false, trimW: 0.3, seg: 13 }));
  wall(ctx, F, m0, m1, b, A.arch, S, [{ u: -10.1, w: 1.36, y0: 541.6, y1: 545.8, kind: 'dark', depth: 0.3, trimW: 0.26, sill: false }, ...arched, { u: 5.45, w: 1.36, y0: 543.0, y1: 545.82, cols: 2, rows: 3, trimW: 0.26 }]);
  wall(ctx, F, r0, r1, b, ry, S, [{ u: 9.2, w: 1.32, y0: 543.0, y1: 545.82, cols: 2, rows: 3, trim: false }]);
  if (near) {
    for (const o of arched) oakDoor(B, F, o.u, -0.42);
    B.use('paint'); box(B, F, -10.78, -9.42, 541.6, 544.55, -0.28, -0.24, K.brown, 'ft'); box(B, F, -10.78, -9.42, 544.55, 544.62, -0.28, -0.2, K.plinth, 'ftd'); B.use('glass'); planeFan(B, F, rectOutline(-10.78, -9.42, 544.62, 545.8), -0.26, GLASS); B.use('stone'); B.pat = 0;
    for (const u of [-10.1, 5.45]) { box(B, F, u - 1.38, u + 1.38, 546.5, 546.66, 0, 0.42, K.light, 'flrtd'); box(B, F, u - 1.22, u + 1.22, 546.34, 546.5, 0, 0.28, K.light, 'flrd'); for (const s of [-1, 1]) { box(B, F, u + s * 1.08 - 0.12, u + s * 1.08 + 0.12, 545.85, 546.34, 0, 0.22, K.light, 'flrd'); } }
    box(B, F, 8.34, 10.06, 542.82, 543.0, 0, 0.14, K.light, 'flrtd');
    // imposts between the doors and their keystones
    for (const [p, q] of [[-8.3, -6.95], [-4.65, -3.35], [-1.05, 0.2], [2.5, 3.75]]) box(B, F, p, q, 546.1, 546.32, 0, 0.1, K.light, 'flrtd');
    for (const o of arched) box(B, F, o.u - 0.12, o.u + 0.12, 547.15, A.arch, 0, 0.16, K.light, 'flr');
  }
  for (const [p, q] of [[l0, -10.85], [-9.35, -8.4], [4.0, r1]]) band(ctx, F, p, q, b, PV.floor, 0.09, K.plinth);
  // steps before the doors
  B.F = F; B.use('stone'); B.pat = 0;
  for (const [e, y] of [[0, PV.floor], [0.35, PV.floor - 0.2], [0.7, PV.floor - 0.4]]) box(B, F, -8.4 - e, 4.0 + e, b, y, 0, 1.4 + e, K.plinth, 'flrt');
  for (const u of P.cols) column(B, F, u, near);
  // west end of the square: level ground up to its wall, a pier and the iron railing on it
  const E = PV.edge; B.oquad(F(E.u0, E.y0, 0), F(E.u1, E.y1, 0), F(E.u1, E.y1, E.c), F(E.u0, E.y0, E.c), K.gravel, up); B.oquad(F(E.u0, E.y0, E.c), F(E.u1, E.y1, E.c), F(E.u1, E.foot, E.c), F(E.u0, E.foot + 4, E.c), K.gravel, out);
  box(B, F, E.u1 - 0.3, E.u1 + 0.1, E.foot, E.y1 + 0.2, 0, E.c, K.stone, 'flrt'); box(B, F, E.u1 - 0.35, E.u1 + 0.15, E.y1, E.y1 + 1.05, 0.1, 0.6, K.plinth, 'fblrt'); railing(ctx, F, [[E.u1 - 0.1, 0.6], [E.u1 - 0.1, E.c]], E.y1 + 0.2, 0.9, K.steel); B.F = F; B.use('stone'); B.pat = 0;
  // entablature: architrave, frieze with rosettes, cornice on blocks; before the columns it steps forward
  const p0 = P.mid - 6.0, p1 = P.mid + 5.9, cor = (d) => [[0, A.cornice - 0.05], [0.08, A.cornice], [0.08, A.cornice + 0.1], [d - 0.12, A.cornice + 0.16], [d - 0.1, A.cornice + 0.32], [d, A.top - 0.06], [d, A.top]];
  const ent = (Q, a, z, c) => { box(B, Q, a, z, A.arch, A.arch + 0.28, c - 0.3, c, K.light, 'flrd'); box(B, Q, a, z, A.arch + 0.28, A.arch + 0.36, c - 0.3, c + 0.06, K.light, 'flrtd'); box(B, Q, a, z, A.arch + 0.36, A.cornice, c - 0.3, c - 0.03, K.stone, 'flr'); };
  ent(F, m0, m1, 0.1); ent(F, p0, p1, P.face); moulding(B, F, m0 - 0.85, P.mid - P.half, cor(0.95), K.light, { c: 0.1 }); moulding(B, F, P.mid + P.half, m1 + 1.0, cor(0.95), K.light, { c: 0.1 }); moulding(B, F, P.mid - P.half, P.mid + P.half, cor(P.c - P.face), K.light, { c: P.face });
  box(B, F, p0, p1, A.arch, A.arch + 0.02, 0, P.face, K.stone, 'd'); for (const s of [0, 1]) { const Q = s ? subFrame(F, p1, P.face, 0, -1) : subFrame(F, p0, 0, 0, 1); box(B, Q, 0, P.face, A.arch, A.top, -0.1, 0, K.stone, 'f'); }
  if (near) {
    const blocks = (a, z, c, d, gap = null) => { const n = Math.round((z - a) / 0.9); for (let i = 0; i <= n; i++) { const u = a + 0.22 + ((z - a - 0.44) * i) / n; box(B, F, u - 0.2, u + 0.2, A.cornice + 0.02, A.cornice + 0.13, c, c + d, K.light, 'flrd'); if (gap && u > gap[0] && u < gap[1]) continue; if (i < n) { const v = u + (z - a - 0.44) / n / 2; planeFan(B, F, disc(v, 548.35, 0.16, 12), c - 0.015, K.light); planeFan(B, F, disc(v, 548.35, 0.09, 10), c - 0.005, K.stone); } if (!gap || i % 1 === 0) box(B, F, u - 0.13, u + 0.13, A.arch + 0.36, A.cornice, c - 0.03, c + 0.02, K.light, 'flr'); } };
    blocks(m0, p0, 0.1, 0.75); blocks(p1, m1, 0.1, 0.75); blocks(p0, p1, P.face, 0.5, [-4.1, -0.3]);
    box(B, F, -4.0, -0.4, A.arch + 0.38, A.cornice, P.face - 0.05, P.face + 0.01, K.light, 'f');
    inscription(B, F, 'LIBERTE ET PATRIE', P.mid, 548.32, 0.2, P.face + 0.03, K.letters); inscription(B, F, 'XIV AVRIL MDCCCIII', P.mid, 548.1, 0.12, P.face + 0.03, K.letters);
  }
  // pediment: field with a clock, raking cornice, lead roof behind
  const y0 = A.top, a0 = P.mid - P.half, a1 = P.mid + P.half, tip = P.apex, th = 0.42, slope = (tip - y0) / P.half; B.pat = near ? 1 : 0;
  B.otri(F(a0, y0, P.face), F(a1, y0, P.face), F(P.mid, tip, P.face), K.stone, out); B.pat = 0;
  for (const s of [-1, 1]) {
    const e = P.mid + s * P.half, cut = th / slope, Q = (u, y, c) => F(u, y, c);
    B.oquad(Q(e, y0, P.c), Q(P.mid, tip, P.c), Q(P.mid, tip - th, P.c), Q(e - s * cut, y0, P.c), K.light, out);
    B.oquad(Q(e - s * cut, y0, P.c), Q(P.mid, tip - th, P.c), Q(P.mid, tip - th, P.face), Q(e - s * cut, y0, P.face), K.light, [0, -1, 0]);
    B.use('paint'); B.oquad(Q(e, y0, P.c), Q(P.mid, tip, P.c), Q(P.mid, tip, -0.6), Q(e, y0, -0.6), K.lead, up); B.use('stone');
    if (near) for (let k = 1; k < 8; k++) { const u = e - s * (cut + 0.1 + (k * (P.half - cut - 0.2)) / 8), y = (v) => y0 + Math.abs(v - e) * slope - th; const f = (v, d, c) => F(v, y(v) - d, c); const v0 = u - 0.17, v1 = u + 0.17; B.oquad(f(v0, 0.12, P.face + 0.45), f(v1, 0.12, P.face + 0.45), f(v1, -0.02, P.face + 0.45), f(v0, -0.02, P.face + 0.45), K.light, out); B.oquad(f(v0, 0.12, P.face), f(v1, 0.12, P.face), f(v1, 0.12, P.face + 0.45), f(v0, 0.12, P.face + 0.45), K.stone, [0, -1, 0]); }
  }
  B.use('paint'); planeFan(B, F, disc(P.mid, 550.12, 0.27, near ? 20 : 8), P.face + 0.02, K.letters);
  if (near) { planeFan(B, F, disc(P.mid, 550.12, 0.21, 20), P.face + 0.03, K.stone); box(B, F, P.mid - 0.015, P.mid + 0.015, 550.12, 550.3, P.face + 0.03, P.face + 0.045, K.letters, 'f'); box(B, F, P.mid - 0.13, P.mid, 550.11, 550.14, P.face + 0.03, P.face + 0.045, K.letters, 'f'); for (let k = 0; k < 12; k++) { const a = (k * Math.PI) / 6; planeFan(B, F, disc(P.mid + 0.38 * Math.sin(a), 550.12 + 0.38 * Math.cos(a), 0.045, 6), P.face + 0.02, K.letters); } }
  // balustrades
  B.use('stone'); const yp = A.parapet, c1 = 0.42, c0 = 0.05;
  for (const [a, z, h0, h1] of [[m0 + 0.2, -5.4, -11.55, -8.15], [1.0, m1 - 0.05, 3.55, 6.95]]) {
    box(B, F, a, z, y0, y0 + 0.22, c0 - 0.06, c1 + 0.04, K.parapet, 'fblrt'); box(B, F, a, z, yp - 0.18, yp, c0 - 0.06, c1 + 0.05, K.parapet, 'fblrtd');
    for (const [p, q] of [[a, h0], [h1, z]]) box(B, F, p, q, y0 + 0.22, yp - 0.18, c0, c1, K.parapet, 'fblr');
    if (near) for (let i = 0; i < 9; i++) { const [x, , z1] = F(h0 + 0.2 + ((h1 - h0 - 0.4) * i) / 8, 0, 0.23); revolve(B, x, z1, [[0.12, y0 + 0.22], [0.12, y0 + 0.3], [0.06, y0 + 0.36], [0.115, y0 + 0.52], [0.055, y0 + 0.78], [0.11, yp - 0.24], [0.11, yp - 0.18]], 7, K.parapet, { cap: false }); }
    else box(B, F, h0, h1, y0 + 0.22, yp - 0.18, c0 + 0.12, c1 - 0.12, mix(K.parapet, DARK, 0.45), 'fb');
  }
  // tops and backs of the screen wall, side of the higher front over the west corner
  box(B, F, m0, -7.6, b, y0, -0.95, 0, K.stone, 'blt'); box(B, F, l0, l1, b, ly, -H, 0, K.stone, 'bl'); box(B, F, m1 - 0.1, m1, ry - 0.1, y0, -1.7, 0.1, K.stone, 'r'); B.use('paint'); box(B, F, 1.5, m1 + 0.6, y0 - 0.05, y0 + 0.01, -1.7, 0.1, K.lead, 'tb'); B.use('stone');
}

function house(ctx) {
  const { B, near } = ctx, F = pvFrame(), R = PV.roof, [u0, u1, c0, c1] = R.r, y = R.y, t = R.top, [[a, ca], [d]] = R.ridge, up = [0, 1, 0], v = (u, c, h = y) => F(u, h, c);
  // towards the esplanade the roof ends behind the front (`cut`), only the west corner has its eaves there
  const cc = R.cut, k = a + (cc - ca), yc = t - ((t - y) * (cc - ca)) / (c1 - ca), m1 = PV.front.main[1];
  B.F = F; B.use('roof'); B.pat = 0;
  B.oquad(v(u0, c0), v(u0, cc), v(a, cc, t), v(a, ca, t), K.tile, up); B.oquad(v(u0, c0), v(u1, c0), v(d, ca, t), v(a, ca, t), K.tile, up); B.otri(v(u1, c0), v(u1, c1), v(d, ca, t), K.tile, up);
  B.oquad(v(k, cc, yc), v(m1, cc, yc), v(d, ca, t), v(a, ca, t), K.tile, up); B.otri(v(m1, cc, yc), v(u1, c1), v(d, ca, t), K.tile, up); B.otri(v(m1, cc, yc), v(m1, c1), v(u1, c1), K.tile, up); B.otri(v(a, ca, t), v(a, cc, t), v(k, cc, yc), K.tile, up);
  if (near) for (const [m, n] of [[v(a, cc, t), v(a, ca, t)], [v(a, ca, t), v(d, ca, t)], [v(d, ca, t), v(u1, c0)], [v(d, ca, t), v(u1, c1)], [v(a, ca, t), v(u0, c0)]]) { const e = [n[0] - m[0], n[2] - m[2]], l = Math.hypot(...e), x = (-e[1] / l) * 0.13, z = (e[0] / l) * 0.13, q = (p, s, h) => [p[0] + s * x, p[1] + h, p[2] + s * z]; for (const s of [-1, 1]) B.oquad(q(m, 0, 0.09), q(n, 0, 0.09), q(n, s, -0.03), q(m, s, -0.03), K.ridge, up); }
  eaves(ctx, F, { u0, u1, c0, c1: cc, y, under: K.wood, brackets: 0 }); eaves(ctx, F, { u0: m1 + 0.05, u1, c0: cc, c1, y, under: K.wood, brackets: 0 });
  const w1 = PV.front.right[1]; B.use('stone'); B.pat = near ? 1 : 0;
  { const Q = subFrame(F, -7.6, c0, 0, 1); box(B, Q, 0, -c0, PV.base - 1, y - 0.1, -0.1, 0, K.stone, 'f'); } { const Q = subFrame(F, w1, 0, 0, -1); box(B, Q, 0, -c0, PV.west, y - 0.1, -0.1, 0, K.stone, 'f'); } box(B, F, -7.6, w1, 546.9, y - 0.1, c0 + 0.5, c0 + 0.6, K.stone, 'b'); box(B, F, 7.8, w1, PV.front.right[2] - 0.05, y - 0.1, -0.5, -0.4, K.stone, 'f');
  B.pat = 0; const [lu, lc, ly] = PV.lantern, [x, , z] = F(lu, 0, lc); B.use('paint'); revolve(B, x, z, [[0.5, 550.6], [0.5, ly - 0.35], [0.66, ly - 0.32], [0.62, ly - 0.2], [0.1, ly - 0.02], [0.08, ly]], near ? 8 : 5, K.lead);
}

/** The entrance of 2017 in the Rue Cité-Devant. */
function gate(ctx) {
  const { B, near } = ctx, F = pvFrame(), G = PV.gate, Q = subFrame(F, G.u, G.c, 0, 1), w = G.w, t = 0.36, d = -G.depth, y0 = G.floor, y1 = G.top - 0.4; B.F = Q; B.use('stone'); B.pat = near ? -1 : 0;
  for (const [a, z] of [[0, t], [w - t, w]]) box(B, Q, a, z, G.base, G.top, d - 0.4, 0, K.concrete, 'flr');
  box(B, Q, t, w - t, y1, G.top, d - 1.2, 0, K.soffit, 'd'); box(B, Q, t, w - t, y1, G.top, d, 0, K.concrete, 'f'); box(B, Q, 0, w, G.top - 0.05, G.top + 0.02, d - 1.2, 0.02, K.concrete, 'flrt');
  for (const [e, y] of [[-0.7, y0], [-0.35, y0 - 0.2], [-0.02, y0 - 0.4]]) box(B, Q, t, w - t, G.base, y, d, e, K.concrete, 'ft');
  box(B, Q, w, w + 1.6, G.base, G.top + 0.45, -1.4, -0.65, K.render, 'fblrt');
  B.use('glass'); planeFan(B, Q, rectOutline(t, w - t, y0, y1), d, mix(GLASS, rgb('#3b5560'), 0.5));
  B.use('paint'); const cols = near ? 8 : 4, L = w - 2 * t; if (near) for (let i = 0; i <= cols; i++) { const u = t + (L * i) / cols; box(B, Q, Math.max(t, u - 0.03), Math.min(w - t, u + 0.03), y0, y1, d, d + 0.1, K.steel, 'flr'); }
  for (let i = 0; i <= 4; i++) { const y = y0 + ((y1 - y0) * i) / 4; box(B, Q, t, w - t, Math.max(y0, y - 0.04), Math.min(y1, y + 0.04), d, d + 0.08, K.steel, 'ftd'); }
  // bronze box with the door
  const b0 = 0.82, b1 = 2.5, bt = 538.15, f = d + 1.1, e = 0.05; box(B, Q, b0, b0 + e, y0, bt, d, f, K.bronze, 'flr'); box(B, Q, b1 - e, b1, y0, bt, d, f, K.bronze, 'flr'); box(B, Q, b0, b1, bt - e, bt, d, f, K.bronze, 'ftd');
  planeFan(B, Q, rectOutline(b0 + e, b1 - e, 537.2, bt - e), f - 0.08, K.brown); planeFan(B, Q, rectOutline(b0 + e, b1 - e, y0, 537.2), d + 0.35, K.brown); planeFan(B, Q, rectOutline(b0 + 0.18, b1 - 0.4, y0, 536.85), d + 0.38, K.leaf); box(B, Q, b0 + e, b1 - e, 537.2, 537.22, d + 0.35, f - 0.08, K.brown, 'd');
  if (near) { inscription(B, Q, 'GRAND', (b0 + b1) / 2, 537.72, 0.34, f - 0.06, K.bronze); inscription(B, Q, 'CONSEIL', (b0 + b1) / 2 + 0.02, 537.28, 0.28, f - 0.06, K.bronze); }
}

/** The hall: a steep roof of flat orange tiles with a flat, glazed top; under its eaves a storey of dark glass behind a gallery, on a base of concrete with tall slots. */
function hall(ctx) {
  const { B, near } = ctx, F = pvFrame(), H = PV.hall, E = H.eave, T = H.top, [s0, s1] = H.slab, up = [0, 1, 0], P = ([u0, u1, c0, c1], y) => [F(u0, y, c1), F(u1, y, c1), F(u1, y, c0), F(u0, y, c0)];
  B.F = F; B.use('roof'); B.pat = 0; const b = P(E, H.y), t = P(T, H.apex); for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; B.oquad(b[k], b[j], t[j], t[k], K.hallTile, up); }
  B.use('glass'); B.oquad(...t.map((p) => [p[0], p[1] - 0.4, p[2]]), GLASS, up);
  B.use('paint'); B.oquad(...b.map((p) => [p[0], p[1] - 0.25, p[2]]), K.black, [0, -1, 0]); box(B, F, ...E.slice(0, 2), H.y - 0.25, H.y + 0.03, ...E.slice(2), K.black, 'fblr');
  for (const [Q, L] of four(F, T)) box(B, Q, 0, L, H.apex - 0.45, H.apex + 0.08, -0.14, 0, K.black, 'fbt');
  // glazed storey between floor and eaves, wide panes in black frames
  for (const [Q, L] of four(F, inset(E, 2.3))) {
    const n = Math.round(L / 2.6); B.F = Q; B.use('glass'); planeFan(B, Q, rectOutline(0, L, s1, H.y - 0.2), 0, GLASS); B.use('paint');
    box(B, Q, 0, L, s1, s1 + 0.12, 0, 0.1, K.black, 'ft'); box(B, Q, 0, L, H.y - 0.75, H.y - 0.2, 0, 0.1, K.black, 'fd'); for (let i = 0; near && i <= n; i++) { const u = (L * i) / n; box(B, Q, Math.max(0, u - 0.06), Math.min(L, u + 0.06), s1, H.y - 0.2, 0, 0.12, K.black, 'flr'); if (i % 3 === 1) planeFan(B, Q, rectOutline(u, u + L / n, s1, H.y - 0.2), 0.05, K.black); }
  }
  // gallery with its rail
  const G = inset(E, 0.75); box(B, F, G[0], G[1], s0, s1, G[2], G[3], K.black, 'fblrtd');
  const R = inset(G, 0.06); if (near) railing({ B, near }, F, [[R[0], R[3]], [R[1], R[3]], [R[1], R[2]], [R[0], R[2]], [R[0], R[3]]], s1, 1.05, K.black, 0.26); else for (const [Q, L] of four(F, R)) box(B, Q, 0, L, s1 + 0.95, s1 + 1.05, -0.04, 0, K.black, 'f');
  // base: grey concrete, board marks, slots to the west (right) and the south (back)
  for (const [i, [Q, L]] of four(F, inset(E, 3.1)).entries()) {
    B.F = Q; B.use('stone'); B.pat = 0; planeFan(B, Q, rectOutline(0, L, H.foot, s0), 0, K.hallBase); if (i !== 1 && i !== 2) continue;
    const slots = i === 1 ? [3.2, 4.9, 6.6, 8.3, 10.0] : [2.4, 5.2, 8.0, 10.8]; B.use('glass'); for (const u of slots) planeFan(B, Q, rectOutline(u - 0.38, u + 0.38, i === 1 ? 533.4 : 535.7, s0 - 0.4), 0.02, GLASS);
    B.use('paint'); if (near) for (const u of slots) for (const e of [-0.42, 0.34]) box(B, Q, u + e, u + e + 0.08, i === 1 ? 533.4 : 535.7, s0 - 0.4, 0, 0.08, K.black, 'flr');
    if (near) for (const y of [532.6, 535.4, 538.0]) box(B, Q, 0, L, y, y + 0.025, 0, 0.012, K.soffit, 'fd');
  }
}

export function buildParlement(B, { lod = 'near' } = {}) {
  const ctx = { B, near: lod === 'near' }; esplanade(ctx); house(ctx); gate(ctx); hall(ctx); B.F = null; return B;
}

/** The front stands behind the surveyed outline (cut open in collider_patches.json): walls, columns, the steps as decks. */
export function pvColliders() {
  const F = pvFrame(), xz = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; }, A = PV.front, E = PV.edge, rect = (a, b, c, d) => [[a, c], [b, c], [b, d], [a, d]].map((p) => xz(...p));
  const at = (u, c, y) => { const [x, z] = xz(u, c); return { x, z, y }; }, f = PV.floor, step = (c, y) => at(PV.portico.mid, c, y);
  return {
    decks: [{ pts: [step(2.4, f - 0.6), step(1.4, f), step(0, f)], width: 12.4 }, { pts: [at(E.u0, E.c / 2, E.y0), at(E.u1, E.c / 2, E.y1)], width: E.c }],
    rails: [{ a: xz(E.u1 - 0.1, 0), b: xz(E.u1 - 0.1, E.c), y0: E.y0 - 0.5, y1: E.y1 + 1.1 }],
    circles: PV.portico.cols.map((u) => ({ p: xz(u, PV.portico.colC), r: 0.48, y0: PV.base, y1: A.arch })),
    solids: [{ ring: rect(A.low[0], -7.4, -0.6, 0.05), y0: PV.base, y1: A.low[2] }, { ring: rect(-7.6, A.right[1], -1.2, 0.05), y0: PV.base, y1: PV.roof.y }],
  };
}

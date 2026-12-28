// Rue Caroline 8 (w20, report 142: "missing parking entry"): the long house over the Coop car park, with the open mouth of the garage. One block of the survey (its number changes)
// with other houses; owner: hero-palud. Its roofs and the yard stay as surveyed.
// Laser 2025: line of the front, storeys 3.0 m apart, sills, rails and plan of the balconies, both roof edges, the canopy (2.6 m before the wall, top 521.8) and its ends, the pavement. A photo of the city through a fitted
// camera and street photos of 2024: garage mouth (5.5 m wide, 2.9 m high), pillars, doors, shop windows at the upper end, windows, colours, hanging board. ASSUMED: the ground floor under the lower half of the canopy
// (s > 32), the doors behind the balconies, the garage behind its first metres.
// s: metres along the front from its upper (north-east) end, left to right as seen from the street; c: metres before the wall.
import { box, rgb, hash, scale, mix, planeFan, makeFrame, subFrame } from './geom.js';
import { runLength, strips, DETAIL } from './fronts.js';
import { centred, letters } from './etraz.js';
import { windows, WIN, SLAB } from './facade.js';
import { walk, chord, word } from './caroline.js';

export const C8 = {
  line: [[332.3, -764.99], [313.3, -761.7], [310.9, -760.9], [308.1, -759.6], [305.5, -758], [304.3, -756.9], [288.9, -743.6]], gable: [[288.9, -743.6], [296.3, -735.4]],
  floor: 521.55, step: 3, wing: 536.92, middle: 537.5, eave: { y: [536.4, 536.63], c: 0.56, rail: 537.42 }, belt: [521.72, 522.04], soffit: 521.57,
  mid: [17.35, 30.2], pilasters: [17.83, 20.13, 22.43, 24.83, 27.23, 29.73],
  fields: [[0.33, 1.93], [5.55, 9.25], [13.1, 17.0], [30.55, 33.95], [38.25, 41.45], [45.75, 48.65]], balconies: [[2.83, 4.93], [9.93, 12.33], [34.83, 37.33], [42.43, 44.53]],
  canopy: { y: [521.56, 521.82], edge: [[12.5, 1.9], [12.62, 2.25], [12.95, 2.5], [13.5, 2.6], [48.9, 2.6], [49.6, 2.5], [49.92, 2.2]] },
  shops: [[0.82, 5.43, 519.75], [6.73, 10.73, 519.35]], entrance: [11.93, 16.03], niche: [17.28, 19.08], mouth: [21.03, 26.53, 520.66], door: [27.63, 29.08, 520.6], house: [32, 33.9, 520.35], open: 521.5,
  room: { depth: 7.6, rise: 0.75 }, board: { s: 23.6, c: [0.75, 2.45], y: [520.12, 521.16] },
  // the pavement at the wall: [s, height]
  pavement: [[0, 519.4], [5.9, 519], [11.9, 518.6], [21.9, 518], [29.9, 517.6], [39.9, 517], [49.92, 516.5]],
};
const K = {
  ochre: rgb('#c49e70'), panel: rgb('#caa476'), green: rgb('#737e76'), greenL: rgb('#7f8a82'), slab: rgb('#565f59'), slabD: rgb('#3a413d'), white: rgb('#eceae4'), blind: rgb('#c9c9c2'), shutter: rgb('#a9a9a1'),
  parapet: rgb('#a4aaa1'), iron: rgb('#1f2123'), steel: rgb('#262d33'), brown: rgb('#5d4a3d'), under: rgb('#8f918e'), top: rgb('#77787a'), lit: rgb('#f3ead6'), dark: rgb('#17181a'), frame: rgb('#2a2725'), conc: rgb('#85837d'), concD: rgb('#4b4a47'),
  floor: rgb('#6c6b67'), red: rgb('#c0242c'), blue: rgb('#22357c'), led: rgb('#35d45c'), coop: rgb('#e4572e'), zinc: rgb('#9a9c9b'), paper: rgb('#e9e6da'), yellow: rgb('#e2b53a'),
};
const PANE = [rgb('#23292c'), rgb('#2d3334'), rgb('#1b2023'), rgb('#3a403e')];
const W = walk(C8.line), TURN = C8.line.reduce((a, p, i) => [...a, i ? a[i - 1] + runLength([C8.line[i - 1], p]) : 0], []);
const P = (s, y, c) => { const p = W.off(Math.min(W.L, Math.max(0, s)), c); return [p[0], y, p[1]]; }, frameAt = (a, b) => chord(W.off(a, 0), W.off(b, 0));
const cuts = (a, b) => [a, ...TURN.filter((s) => s > a + 0.06 && s < b - 0.06), b];
/** Height of the pavement at the wall. */
export const c8Pavement = (s) => { const G = C8.pavement; let i = 0; while (i < G.length - 2 && s > G[i + 1][0]) i++; const t = (s - G[i][0]) / (G[i + 1][0] - G[i][0]); return G[i][1] + (G[i + 1][1] - G[i][1]) * t; };
/** World frame at the upper end: u along the first piece of the front, c towards the street. */
export const c8Frame = () => { const [a, b] = C8.line, l = runLength([a, b]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return makeFrame(a, t, [-t[1], t[0]]); };

/** Bar along the bent front, s0 … s1, y0 … y1, c0 … c1. faces as in `box`; the ends only where the bar ends. */
function bar(B, s0, s1, y0, y1, c0, c1, col, faces = 'f') {
  if (s1 - s0 < 0.01) return; const E = cuts(s0, s1);
  for (let i = 0; i + 1 < E.length; i++) {
    const [a, b] = [E[i], E[i + 1]], { F } = frameAt(a, b); B.F = F;
    if (faces.includes('f')) B.oquad(P(a, y0, c1), P(b, y0, c1), P(b, y1, c1), P(a, y1, c1), col, F.dir(0, 0, 1));
    if (faces.includes('b')) B.oquad(P(a, y0, c0), P(b, y0, c0), P(b, y1, c0), P(a, y1, c0), col, F.dir(0, 0, -1));
    if (faces.includes('t')) B.oquad(P(a, y1, c0), P(b, y1, c0), P(b, y1, c1), P(a, y1, c1), col, [0, 1, 0]);
    if (faces.includes('d')) B.oquad(P(a, y0, c0), P(b, y0, c0), P(b, y0, c1), P(a, y0, c1), col, [0, -1, 0]);
    if (faces.includes('l') && !i) B.oquad(P(a, y0, c0), P(a, y0, c1), P(a, y1, c1), P(a, y1, c0), col, F.dir(-1, 0, 0));
    if (faces.includes('r') && i + 2 === E.length) B.oquad(P(b, y0, c0), P(b, y0, c1), P(b, y1, c1), P(b, y1, c0), col, F.dir(1, 0, 0));
  }
}
/** Pane in a white frame, two leaves with cross bars, behind c; a roller shutter in its box above, let down by `down` (share). */
function pane(ctx, s0, s1, y0, y1, c, { bars = 2, down = 0, frame = K.white, box: h = 0.22, leaves = 2 } = {}) {
  const { B } = ctx, t = 0.06, m = (s0 + s1) / 2, top = y1 - h, b = c + 0.05, v = hash(Math.round(s0 * 10), Math.round(y0 * 10)); B.use('paint'); B.pat = -1;
  if (h) bar(B, s0, s1, top, y1, c, c + 0.1, K.blind, 'fd');
  for (const [p, q, a, z] of [[s0, s0 + t, y0, top], [s1 - t, s1, y0, top], [s0 + t, s1 - t, y0, y0 + t], [s0 + t, s1 - t, top - t, top]]) bar(B, p, q, a, z, c, b, frame);
  if (leaves > 1) bar(B, m - 0.05, m + 0.05, y0 + t, top - t, c, b, frame);
  for (let i = 1; i <= bars; i++) { const y = y0 + ((top - y0) * i) / (bars + 1); bar(B, s0 + t, s1 - t, y - 0.016, y + 0.016, c, b - 0.01, frame); }
  B.use('glass'); B.pat = 1; bar(B, s0 + 0.02, s1 - 0.02, y0 + 0.02, top, c, c + 0.02, PANE[Math.floor(v * 4)]); B.use('paint'); B.pat = -1;
  if (down) { const y = top - (top - y0 - 0.03) * down; bar(B, s0 + 0.01, s1 - 0.01, y, top, c, c + 0.075, K.shutter, 'fd'); for (let i = 1; y + i * 0.16 < top; i++) bar(B, s0 + 0.01, s1 - 0.01, y + i * 0.16, y + i * 0.16 + 0.012, c, c + 0.078, scale(K.shutter, 0.72)); }
}
const lowered = (s, k, share) => { const h = hash(Math.round(s * 7), k * 31 + 5); return h < share ? (h < share * 0.45 ? 1 : 0.3 + h / share * 0.5) : 0; };

/** One of the two ochre wings: windows two by two in grey-green fields, balconies with a parapet of basket work on four floors. */
function wing(ctx, a, b) {
  const { B, near } = ctx, { floor, step, wing: top } = C8, y0 = 521.84, inside = ([p, q]) => p > a - 0.1 && q < b + 0.1, F = C8.fields.filter(inside).map(([p, q]) => ({ p, q, k0: 0, lo: 0.7, hi: 2.62 })), D = C8.balconies.filter(inside).map(([p, q]) => ({ p: (p + q) / 2 - 0.62, q: (p + q) / 2 + 0.62, k0: 1, lo: 0.02, hi: 2.36, bal: [p, q] })), all = [...F, ...D].sort((m, n) => m.p - n.p);
  B.use('paint'); B.pat = -1;
  if (!near) {
    bar(B, a, b, y0, top, -0.3, 0, K.ochre);
    for (const o of all) for (let k = o.k0; k < 5; k++) { const { F: Q, L } = frameAt(o.p, o.q), y = floor + k * step; if (o.bal) { B.use('paint'); B.pat = -1; bar(B, o.bal[0] + 0.2, o.bal[1] - 0.2, y - 0.2, y + 0.6, 0.02, 0.95, K.parapet, 'flrd'); } windows(ctx, Q, 0, L, y + (o.bal ? 0.6 : o.lo), y + o.hi, 0.03, o.bal ? 1 : o.q - o.p > 2 ? 2 : 1, K.green, WIN); }
    B.use('paint'); B.pat = -1; return;
  }
  let s = a; for (const o of all) { bar(B, s, o.p, y0, top, -0.3, 0, K.ochre); s = o.q; } bar(B, s, b, y0, top, -0.3, 0, K.ochre);
  for (const o of all) {
    let y = y0; for (let k = o.k0; k < 5; k++) { bar(B, o.p, o.q, y, floor + k * step + o.lo, -0.3, 0, K.ochre); y = floor + k * step + o.hi; } bar(B, o.p, o.q, y, top, -0.3, 0, K.ochre);
    for (let k = o.k0; k < 5; k++) {
      const z = floor + k * step, lo = z + o.lo, hi = z + o.hi, j = 0.17, c = -0.24;
      B.use('paint'); B.pat = -1; bar(B, o.p, o.p + j, lo, hi, c, 0.04, K.green, 'flr'); bar(B, o.q - j, o.q, lo, hi, c, 0.04, K.green, 'flr'); bar(B, o.p + j, o.q - j, hi - 0.16, hi, c, 0.04, K.green, 'fd');
      if (o.bal) { pane(ctx, o.p + j, o.q - j, lo, hi - 0.16, c, { bars: 3, down: lowered(o.p, k, 0.3) }); balcony(ctx, ...o.bal, z); continue; }
      bar(B, o.p - 0.05, o.q + 0.05, lo - 0.02, lo + 0.1, c, 0.13, K.greenL, 'flrtd');
      const wide = o.q - o.p > 2, m = (o.p + o.q) / 2; if (wide) bar(B, m - 0.2, m + 0.2, lo + 0.1, hi - 0.16, c, 0, K.green, 'flr');
      for (const [p, q] of wide ? [[o.p + j, m - 0.2], [m + 0.2, o.q - j]] : [[o.p + j, o.q - j]]) pane(ctx, p, q, lo + 0.1, hi - 0.16, c, { down: lowered(p, k, 0.34) });
    }
  }
}
/** Balcony: straight front, slanted sides, parapet of concrete like basket work, two thin rails over it. */
function balcony({ B }, s0, s1, y) {
  const { F, L } = frameAt(s0, s1), plan = [[0, 0], [0.45, 1.06], [L - 0.45, 1.06], [L, 0]], at = ([u, c], h) => F(u, h, c), lo = y - 0.2, hi = y + 0.52; B.F = F; B.use('paint'); B.pat = -1;
  B.oquad(at(plan[0], lo), at(plan[3], lo), at(plan[2], lo), at(plan[1], lo), K.concD, [0, -1, 0]); B.oquad(at(plan[0], y), at(plan[3], y), at(plan[2], y), at(plan[1], y), K.conc, [0, 1, 0]);
  for (let i = 0; i < 3; i++) {
    const a = plan[i], b = plan[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-t[1], t[0]], Q = subFrame(F, a[0], a[1], b[0] - a[0], b[1] - a[1]), out = n[1] > 0 || (i === 0 ? n[0] < 0 : n[0] > 0) ? 1 : -1, N = F.dir(n[0] * out, 0, n[1] * out);
    const q = (u, h, c) => { const p = Q(u, h, 0); return [p[0] + N[0] * c, h, p[2] + N[2] * c]; }, face = (u0, u1, h0, h1, c, col, d = N) => B.oquad(q(u0, h0, c), q(u1, h0, c), q(u1, h1, c), q(u0, h1, c), col, d);
    face(0, l, lo, hi, 0, K.parapet); face(0, l, y, hi, -0.07, scale(K.parapet, 0.8), [-N[0], 0, -N[2]]); B.oquad(q(0, hi, 0), q(l, hi, 0), q(l, hi, -0.07), q(0, hi, -0.07), K.parapet, [0, 1, 0]);
    const m = Math.max(2, Math.round(l / 0.27)), r = 5, w = l / m, g = (hi - lo - 0.06) / r; for (let x = 0; x < m; x++) for (let z = 0; z < r; z++) if ((x + z) % 2) face(x * w + 0.015, (x + 1) * w - 0.015, lo + 0.03 + z * g, lo + 0.03 + (z + 1) * g, 0.014, z % 2 ? scale(K.parapet, 1.13) : scale(K.parapet, 0.86));
    for (const h of [hi + 0.09, hi + 0.22]) { face(0, l, h - 0.014, h + 0.014, 0, K.iron); face(0, l, h - 0.014, h + 0.014, -0.02, K.iron, [-N[0], 0, -N[2]]); } for (const u of [0.02, l - 0.02]) face(u - 0.015, u + 0.015, hi, hi + 0.23, -0.005, K.iron);
  }
}

/** The grey-green middle: six stepped pilasters, between them French windows with iron rails, a framed ochre field under each. */
function middle(ctx) {
  const { B, near } = ctx, { floor, step, mid: [a, b], pilasters: S, middle: top } = C8, y0 = 521.84, c = -0.1; B.use('paint'); B.pat = -1;
  bar(B, a, b, 536.35, top - 0.16, -0.35, 0.1, K.green, near ? 'fblrt' : 'flr'); bar(B, a - 0.08, b + 0.08, top - 0.16, top, -0.4, 0.36, K.greenL, near ? 'fblrtd' : 'ft');
  if (!near) {
    bar(B, a, b, y0, 536.35, -0.3, 0.02, K.green, 'flr');
    for (let i = 0; i + 1 < S.length; i++) for (let k = 0; k < 5; k++) { const p = S[i] + 0.55, q = S[i + 1] - 0.55, { F, L } = frameAt(p, q), y = floor + k * step; windows(ctx, F, 0, L, y + (k ? 0.2 : 0.8), y + 2.3, 0.09, 1, K.green, WIN); B.use('paint'); B.pat = -1; bar(B, p, q, y + 2.5, y + 2.94, 0, 0.09, K.panel); }
    return;
  }
  for (const s of S) { bar(B, s - 0.55, s + 0.55, y0, 536.35, c - 0.2, 0.06, K.green, 'flr'); bar(B, s - 0.33, s + 0.33, y0, 536.35, 0, 0.24, K.greenL, 'flr'); }
  bar(B, a, Math.max(a, S[0] - 0.55), y0, 536.35, -0.3, 0.02, K.green, 'fl'); bar(B, Math.min(b, S.at(-1) + 0.55), b, y0, 536.35, -0.3, 0.02, K.green, 'fr');
  for (let i = 0; i + 1 < S.length; i++) {
    const p = S[i] + 0.55, q = S[i + 1] - 0.55; let low = y0;
    for (let k = 0; k < 5; k++) {
      const y = floor + k * step, foot = y + (k ? 0.18 : 0.82), head = y + 2.42, glass = -0.32; B.use('paint'); B.pat = -1;
      bar(B, p, q, low, foot, glass, c, K.green, 'ftd'); bar(B, p, q, foot - 0.13, foot, glass, 0.02, K.greenL, 'ftd');
      for (const [m, n, f] of [[p, p + 0.09, 'fr'], [q - 0.09, q, 'fl']]) bar(B, m, n, foot, head, glass, c, K.green, f);
      pane(ctx, p + 0.09, q - 0.09, foot, head, glass, { bars: k ? 3 : 2, down: lowered(p, k, 0.4) });
      bar(B, p, q, head, y + step - 0.04, glass, c, K.green, 'fd'); bar(B, p + 0.1, q - 0.1, head + 0.09, y + step - 0.1, c, c + 0.03, K.panel, 'ftlr'); low = y + step - 0.04;
      if (k) rail(B, p + 0.02, q - 0.02, foot + 0.02);
    }
    bar(B, p, q, low, 536.35, -0.3, c, K.green);
  }
}
/** Iron rail before a French window: two bars, upright rods, a row of small squares under the hand rail. */
function rail(B, p, q, y) {
  const c = 0.03, h = 0.93, t = 0.012, n = 9; B.use('paint'); B.pat = -1;
  for (const [a, b] of [[h - 0.03, h], [h - 0.2, h - 0.18], [0.05, 0.075]]) bar(B, p, q, y + a, y + b, c - 0.02, c, K.iron, 'ft');
  for (let i = 0; i <= n; i++) { const s = p + 0.02 + ((q - p - 0.04) * i) / n; bar(B, s - t, s + t, y, y + h - 0.03, c - 0.02, c - 0.002, K.iron, 'f'); if (i < n && i % 2 === 0) { const e = (q - p - 0.04) / n; bar(B, s + e * 0.28, s + e * 0.72, y + h - 0.165, y + h - 0.065, c - 0.02, c - 0.004, K.iron, 'f'); } }
}

/** Ground floor: slabs of dark green stone with the openings, and what stands in them. */
function ground(ctx) {
  const { B, near } = ctx, { shops, entrance: E, niche: N, mouth: M, door: D, house: H, open } = C8, top = 521.84, low = (a, b) => Math.min(c8Pavement(a), c8Pavement(b)) - 0.45;
  const O = [...shops.map(([a, b, y]) => [a, b, y, open]), [...E, null, open], [...N, null, 521.3], [M[0], M[1], null, M[2]], [D[0], D[1], null, D[2]], [H[0], H[1], null, H[2]]];
  const slab = (a, b, y0, y1, f = 'f', c0 = -0.5) => { B.use('stone'); B.pat = near ? SLAB : 0; bar(B, a, b, y0, y1, c0, 0, K.slab, f); B.use('paint'); B.pat = -1; };
  let s = 0; for (const [a, b, y0, y1] of O) { slab(s, a, low(s, a), top, near ? 'flr' : 'f'); slab(a, b, y1, top, near ? 'fd' : 'f'); if (y0) slab(a, b, low(a, b), y0, near ? 'ft' : 'f'); s = b; } slab(s, W.L, low(s, W.L), top, near ? 'flr' : 'f');
  bar(B, 0, C8.canopy.edge[0][0], C8.belt[0], C8.belt[0] + 0.07, -0.1, 0.05, K.greenL, near ? 'ftd' : 'f'); bar(B, 0, C8.canopy.edge[0][0], C8.belt[1] - 0.14, C8.belt[1], -0.1, 0.1, K.greenL, near ? 'ftdr' : 'f');
  // shop windows of the upper end: dark steel, a high dark field over two panes, posters
  for (const [i, [a, b, y]] of shops.entries()) {
    bar(B, a, b, y, open, -0.42, -0.4, K.frame); if (!near) continue;
    const m = i ? a + 1.25 : (a + b) / 2, t = 0.07; for (const [p, q] of [[a, a + t], [m - 0.09, m + 0.09], [b - t, b]]) bar(B, p, q, y, open, -0.42, -0.3, K.frame, 'flr'); for (const [l, h] of [[y, y + 0.1], [521.02, 521.12]]) bar(B, a, b, l, h, -0.42, -0.31, K.frame, 'ftd');
    for (const [k, [p, q]] of [[a + t, m - 0.09], [m + 0.09, b - t]].entries()) { const F = frameAt(p, q), poster = k !== i; if (poster) picture(ctx, F.F, F.L, y + 0.12, 521.0, i); else { B.use('glass'); B.pat = 0; bar(B, p, q, y + 0.1, 521.02, -0.4, -0.38, PANE[2]); B.use('paint'); B.pat = -1; for (const [u, v] of [[0.66, 0.98], [0.58, 0.62]]) { const e = p + (q - p) * u; bar(B, e, e + 0.21, y + v, y + v + 0.29, -0.4, -0.372, K.paper); } } }
  }
  // the entrance of the houses: a deep niche, a glazed door
  hollow(ctx, E[0], E[1], open, 1.7, K.slab, K.slabD); if (near) { const { F, L } = frameAt(...E), y = c8Pavement(E[1]) + 0.18, u = L / 2, c = -1.68; B.F = F; B.use('paint'); B.pat = -1; box(B, F, u - 1.0, u + 1.0, y, y + 2.3, c - 0.05, c + 0.06, K.steel, 'flrt'); B.use('glass'); B.pat = 0; for (const e of [-0.92, 0.06]) box(B, F, u + e, u + e + 0.86, y + 0.1, y + 2.2, c, c + 0.075, PANE[1], 'f'); B.use('paint'); B.pat = -1; box(B, F, L - 0.35, L - 0.2, y + 1.1, y + 1.4, -0.6, -0.57, K.zinc, 'flrt'); bar(B, E[0] - 0.75, E[0] - 0.42, y + 1.25, y + 1.6, 0, 0.09, K.brown, 'flrtd'); }
  // the small niche with its step, the steel door, the assumed door of the lower stairs
  hollow(ctx, N[0], N[1], 521.3, 0.8, K.slab, K.slabD); if (near) { const { F, L } = frameAt(...N), y = c8Pavement(N[1]); B.F = F; box(B, F, 0, L, y - 0.4, y + 0.17, -0.8, -0.35, K.slab, 'ft'); }
  for (const [a, b, h, glazed] of [[...D, false], [...H, true]]) {
    const { F, L } = frameAt(a, b), y = Math.max(c8Pavement(a), c8Pavement(b)) + 0.06; B.F = F; hollow(ctx, a, b, h, 0.42, K.slab, K.steel); if (!near) continue; B.F = F; B.use('paint'); B.pat = -1;
    box(B, F, 0, L, y - 0.5, y, -0.42, 0.02, K.slabD, 'ft'); box(B, F, L / 2 - 0.02, L / 2 + 0.02, y, h, -0.42, -0.395, K.dark, 'f'); for (const e of [0.05, L / 2 + 0.05]) if (glazed) { B.use('glass'); B.pat = 0; box(B, F, e, e + L / 2 - 0.1, y + 0.12, h - 0.08, -0.42, -0.4, PANE[0], 'f'); B.use('paint'); B.pat = -1; } else box(B, F, e, e + L / 2 - 0.1, y + 0.1, h - 0.08, -0.42, -0.4, scale(K.steel, 1.35), 'f'); box(B, F, L / 2 + 0.06, L / 2 + 0.1, y + 0.85, y + 1.25, -0.4, -0.34, K.zinc, 'flrt');
  }
  if (!near) return;
  bar(B, 30.72, 31.2, 519.84, 520.14, 0, 0.015, K.red); for (const y of [519.9, 519.97, 520.04]) bar(B, 30.77, 31.15, y, y + 0.025, 0, 0.018, K.white);
  for (const e of [0.03, 6.05]) bar(B, e, e + 0.09, c8Pavement(e) - 0.1, e < 1 ? 536.5 : 521.7, 0, 0.1, K.zinc, 'flr');
  { const { F } = frameAt(19.85, 21); B.F = F; centred(B, F, '24H/24H', 0.55, 519.92, 0.12, 0.006, K.white, 0.14); centred(B, F, 'P PUBLIC', 0.55, 520.1, 0.09, 0.006, K.white, 0.12); }
}
/** An opening's inside: side walls, ceiling, floor strip and back wall, d metres deep. */
function hollow({ B, near }, a, b, y1, d, col, back) {
  const { F, L } = frameAt(a, b), y0 = Math.min(c8Pavement(a), c8Pavement(b)) - 0.4, f = Math.max(c8Pavement(a), c8Pavement(b)) + 0.03; B.F = F; B.use('paint'); B.pat = -1; box(B, F, 0, L, y0, y1, -d - 0.05, -d, back, 'f'); if (!near) return;
  for (const [u, n] of [[0, 1], [L, -1]]) B.oquad(F(u, y0, -d), F(u, y0, -0.02), F(u, y1, -0.02), F(u, y1, -d), col, F.dir(n, 0, 0)); B.oquad(F(0, y1, -d), F(L, y1, -d), F(L, y1, 0), F(0, y1, 0), scale(col, 0.7), [0, -1, 0]); if (d > 0.6) B.oquad(F(0, f, -d), F(L, f, -d), F(L, c8Pavement(b) + 0.02, 0.02), F(0, c8Pavement(a) + 0.02, 0.02), K.floor, [0, 1, 0]);
}
const disc = (u, y, r, n = 14) => Array.from({ length: n }, (_, i) => [u + r * Math.cos((2 * Math.PI * i) / n), y + r * Math.sin((2 * Math.PI * i) / n)]);
/** Posters behind the shop windows: an artichoke with radishes, a sunflower. */
function picture({ B }, F, L, y0, y1, sun) {
  const c = -0.37, m = L / 2, y = (y0 + y1) / 2, at = (a, r, u, v) => [u + r * Math.cos(a), v + r * Math.sin(a)]; B.F = F; B.use('paint'); B.pat = -1; box(B, F, 0, L, y0, y1, -0.4, c, K.paper, 'f');
  const leaf = (u, v, a, r0, r1, w, k, z) => planeFan(B, F, [at(a, r0, u, v), at(a - w, (r0 + r1) / 2, u, v), at(a, r1, u, v), at(a + w, (r0 + r1) / 2, u, v)], c + z, k); // pointed, from r0 to r1 in the direction a
  if (sun) {
    const v = y + 0.02, n = 17; planeFan(B, F, [[m + 0.02, y0], [m + 0.1, y0], [m + 0.05, v - 0.2], [m - 0.02, v - 0.2]], c + 0.002, rgb('#54733a')); leaf(m + 0.04, y0 + 0.06, 0.35, 0, 0.5, 0.3, rgb('#5f8040'), 0.003); leaf(m + 0.04, y0 + 0.1, 2.75, 0, 0.44, 0.3, rgb('#4d6c36'), 0.003);
    for (const [turn, r, k, z] of [[0.5, 0.52, '#c97a1d', 0.004], [0, 0.47, '#e8a92c', 0.006]]) for (let i = 0; i < n; i++) leaf(m, v, (2 * Math.PI * (i + turn)) / n, 0.14, r - 0.05 * hash(i, 3), 0.17, rgb(k), z);
    planeFan(B, F, disc(m, v, 0.215, 18), c + 0.008, rgb('#4a2f1a')); planeFan(B, F, disc(m, v, 0.12, 14), c + 0.01, rgb('#2c1c11')); return;
  }
  const v = y - 0.12; planeFan(B, F, [[m - 0.05, v - 0.42], [m + 0.05, v - 0.42], [m + 0.04, v], [m - 0.04, v]], c + 0.002, rgb('#7b9160'));
  for (let k = 0; k < 6; k++) { const n = [1, 3, 4, 5, 4, 3][k], h = v + 0.42 - k * 0.12, r = [0, 0.09, 0.15, 0.19, 0.17, 0.1][k]; for (let i = 0; i < n; i++) { const t = n > 1 ? (2 * i) / (n - 1) - 1 : 0, u = m + r * t; planeFan(B, F, [[u - 0.075, h - 0.02], [u - 0.02, h - 0.15], [u + 0.02, h - 0.15], [u + 0.075, h - 0.02], [u + 0.05 * t, h + 0.13]], c + 0.004 + k * 0.0015, mix(rgb('#57753f'), rgb('#9ab37a'), hash(k * 7 + i, 5))); } } // scales, the lower rows before the upper ones
  for (const [du, dy, a] of [[-0.24, -0.4, 2.2], [0.17, -0.44, 1.1], [0.33, -0.33, 0.8]]) { for (const e of [-0.35, 0, 0.35]) leaf(m + du, v + dy, a + e, 0.05, 0.24, 0.2, rgb('#5d8a45'), 0.003); planeFan(B, F, disc(m + du, v + dy, 0.085, 12), c + 0.006, rgb('#b02a45')); }
}

/** Height of the garage's floor, c metres before (−: behind) the wall: up a little over the ground that lies under the house. */
export const c8Floor = (s, c) => { const y = c8Pavement(s) + 0.02, k = Math.min(1, Math.max(0, -c) / C8.room.depth); return y + ((c8Pavement((C8.mouth[0] + C8.mouth[1]) / 2) + C8.room.rise) - y) * Math.min(1, k * 1.6); };
/** The garage behind its mouth: a room of raw concrete, neon light, red and white bar with the two signs, ticket post, barrier, the dark ramp. */
function garage(ctx) {
  const { B, near } = ctx, [a, b, h] = C8.mouth, { F, L } = frameAt(a, b), d = C8.room.depth, y0 = c8Pavement(b) - 0.4, back = c8Floor(a, -d); B.F = F; B.use('paint'); B.pat = -1;
  box(B, F, 0, L, y0, h, -d - 0.05, -d, K.dark, 'f'); for (const [u, n] of [[0, 1], [L, -1]]) for (const [c0, c1, col] of [[-d, -3.4, K.concD], [-3.4, -0.05, K.conc]]) B.oquad(F(u, y0, c0), F(u, y0, c1), F(u, h, c1), F(u, h, c0), col, F.dir(n, 0, 0));
  B.oquad(F(0, h, -d), F(L, h, -d), F(L, h, 0), F(0, h, 0), K.concD, [0, -1, 0]);
  const S = cuts(a, b); for (let i = 0; i + 1 < S.length; i++) { const [p, q] = [S[i], S[i + 1]], u = (s) => F.inv(P(s, 0, 0))[0], e = -d * 0.625; B.oquad(P(p, c8Floor(p, 0), 0.03), P(q, c8Floor(q, 0), 0.03), F(u(q), back, e), F(u(p), back, e), K.floor, [0, 1, 0]); } B.oquad(F(0, back, -d), F(L, back, -d), F(L, back, -d * 0.625), F(0, back, -d * 0.625), scale(K.floor, 0.7), [0, 1, 0]);
  if (!near) return;
  for (const c of [-2.2, -4.6]) box(B, F, 0, L, h - 0.28, h, c - 0.3, c, K.conc, 'fd'); // beams
  { const p = F(L - 1.35, h - 0.12, -0.5), q = F(L - 0.55, h - 0.3, -0.75), n = F.dir(0, 0, 1); for (const k of [0.045]) { B.oquad([p[0], p[1] - k, p[2]], [q[0], q[1] - k, q[2]], [q[0], q[1] + k, q[2]], [p[0], p[1] + k, p[2]], K.lit, n); B.oquad([p[0], p[1] - k, p[2]], [q[0], q[1] - k, q[2]], [q[0] - n[0] * 0.08, q[1] - k, q[2] - n[2] * 0.08], [p[0] - n[0] * 0.08, p[1] - k, p[2] - n[2] * 0.08], K.lit, [0, -1, 0]); } }
  for (let i = 0, n = 13; i < n; i++) box(B, F, 0.35 + ((L - 0.7) * i) / n, 0.35 + ((L - 0.7) * (i + 1)) / n, 520.06, 520.17, -0.3, -0.24, i % 2 ? K.white : K.red, 'fbtd'); for (const u of [0.6, L - 0.6]) box(B, F, u - 0.012, u + 0.012, 520.17, h, -0.28, -0.26, K.iron, 'fblr');
  for (const [u, kind] of [[0.26 * L, 0], [0.66 * L, 1]]) { planeFan(B, F, disc(u, 520.2, 0.27, 18), -0.22, K.red); planeFan(B, F, disc(u, 520.2, 0.205, 18), -0.216, K.white); if (kind) { box(B, F, u - 0.11, u + 0.11, 520.13, 520.2, -0.22, -0.212, K.dark, 'f'); box(B, F, u - 0.065, u + 0.065, 520.2, 520.26, -0.22, -0.212, K.dark, 'f'); } else centred(B, F, '1.95', u, 520.145, 0.11, -0.212, K.dark, 0.16); }
  // ticket post on its island, barrier, posts at the sides
  box(B, F, 0.5, 1.0, back - 0.2, back + 0.14, -6.4, -4.2, K.conc, 'flrt'); box(B, F, 0.6, 0.9, back + 0.14, back + 1.35, -5.0, -4.65, K.yellow, 'flrt'); box(B, F, 0.64, 0.86, back + 0.85, back + 1.2, -4.66, -4.645, K.blue, 'f'); box(B, F, 0.58, 0.92, back + 0.14, back + 1.1, -6.1, -5.75, K.white, 'flrt');
  for (let i = 0; i < 9; i++) box(B, F, 0.9 + 0.45 * i, 1.35 + 0.45 * i, back + 0.92, back + 1.0, -5.96, -5.9, i % 2 ? K.white : K.red, 'fbtd'); for (const u of [0.12, L - 0.12]) for (let i = 0; i < 4; i++) box(B, F, u - 0.06, u + 0.06, back - 0.1 + i * 0.28, back + 0.18 + i * 0.28, -1.9, -1.78, i % 2 ? K.white : K.red, 'fblrt');
}
/** Canopy with its brown edge, plates of light under it, the hanging board of the car park. */
function canopy(ctx) {
  const { B, near } = ctx, { y: [lo, hi], edge: G } = C8.canopy, depth = (s) => { let i = 0; while (i < G.length - 2 && s > G[i + 1][0]) i++; const t = (s - G[i][0]) / (G[i + 1][0] - G[i][0]); return G[i][1] + (G[i + 1][1] - G[i][1]) * t; };
  const n = near ? 34 : 8, S = [...new Set([...G.map((g) => g[0]), ...Array.from({ length: n }, (_, i) => 13.5 + (35.4 * i) / n)])].sort((p, q) => p - q); B.use('paint'); B.pat = -1;
  for (let i = 0; i + 1 < S.length; i++) {
    const [a, b] = [S[i], S[i + 1]], ca = depth(a), cb = depth(b); B.F = frameAt(a, b).F; const A = P(a, lo, ca), Z = P(b, lo, cb), out = [-(Z[2] - A[2]), 0, Z[0] - A[0]];
    B.oquad(P(a, hi, -0.05), P(b, hi, -0.05), P(b, hi, cb), P(a, hi, ca), K.top, [0, 1, 0]); B.oquad(P(a, lo + 0.02, -0.05), P(b, lo + 0.02, -0.05), P(b, lo + 0.02, cb - 0.05), P(a, lo + 0.02, ca - 0.05), K.under, [0, -1, 0]); B.oquad(A, Z, P(b, hi + 0.02, cb), P(a, hi + 0.02, ca), K.brown, out);
    if (near) B.oquad(A, Z, P(b, lo, cb - 0.05), P(a, lo, ca - 0.05), K.brown, [0, -1, 0]);
  }
  for (const s of [S[0], S.at(-1)]) { const Q = frameAt(Math.max(0, s - 0.5), Math.min(W.L, s + 0.5)).F, d = Q.dir(s === S[0] ? -1 : 1, 0, 0); B.F = subFrame(Q, 0, 0, 0, 1);  B.oquad(P(s, lo, -0.05), P(s, lo, depth(s)), P(s, hi + 0.02, depth(s)), P(s, hi + 0.02, -0.05), K.brown, d); }
  if (!near) return;
  for (let s = 14.6; s < 49; s += 2.35) B.oquad(P(s, lo + 0.015, 0.03), P(s, lo + 0.015, 2.5), P(s + 0.025, lo + 0.015, 2.5), P(s + 0.025, lo + 0.015, 0.03), scale(K.under, 0.6), [0, -1, 0]); for (let s = 15.7; s < 49; s += 4.7) B.oquad(P(s, lo + 0.012, 1.05), P(s, lo + 0.012, 1.4), P(s + 0.7, lo + 0.012, 1.4), P(s + 0.7, lo + 0.012, 1.05), K.lit, [0, -1, 0]);
  const { s, c: [c0, c1], y: [y0, y1] } = C8.board, { F } = frameAt(s - 0.5, s + 0.5), u = 0.5; B.F = F; box(B, F, u - 0.09, u + 0.09, y0, y1, c0, c1, K.blue, 'fblrtd'); for (const c of [c0 + 0.2, c1 - 0.2]) box(B, F, u - 0.02, u + 0.02, y1, lo + 0.02, c - 0.02, c + 0.02, K.iron, 'fblr');
  for (const [x, dir] of [[u + 0.09, -1], [u - 0.09, 1]]) {
    const Q = subFrame(F, x, dir < 0 ? c1 : c0, 0, dir), l = c1 - c0; B.F = Q; centred(B, Q, 'CAROLINE', l / 2, y1 - 0.2, 0.12, 0.006, K.white, 0.1); box(B, Q, 0.12, 0.98, y0 + 0.08, y0 + 0.72, 0, 0.004, K.dark, 'f');
    letters(B, Q, 'LIBRE', 0.2, y0 + 0.47, 0.17, 0.01, K.led, 0.15); letters(B, Q, '15', 0.55, y0 + 0.14, 0.26, 0.01, K.led, 0.15); word(B, Q, 'coop', 1.34, y0 + 0.66, 0.17, 0.01, K.coop, 0.2);
    for (const [p, q] of [[[1.04, 0.5], [1.34, 0.62]], [[1.34, 0.62], [1.64, 0.5]]]) B.oquad(Q(p[0], y0 + p[1], 0.01), Q(q[0], y0 + q[1], 0.01), Q(q[0], y0 + q[1] + 0.035, 0.01), Q(p[0], y0 + p[1] + 0.035, 0.01), K.white, Q.dir(0, 0, 1)); centred(B, Q, 'P', 1.34, y0 + 0.16, 0.3, 0.01, K.white, 0.17); centred(B, Q, '24/24', 1.34, y0 + 0.05, 0.07, 0.01, K.white, 0.12);
  }
}

export function buildCaroline8(B, { lod = 'near' } = {}) {
  const ctx = { B, near: lod !== 'far' }; B.pat = -1;
  wing(ctx, 0, C8.mid[0]); middle(ctx); wing(ctx, C8.mid[1], W.L); ground(ctx); garage(ctx); canopy(ctx);
  B.use('paint'); B.pat = -1; bar(B, 0, W.L, 536.8, 536.94, -1.0, 0, K.zinc, 't'); // floor of the narrow terrace before the top floor
  for (const [a, b] of [[0, C8.mid[0] - 0.08], [C8.mid[1] + 0.08, W.L]]) { // slab of the eaves; on it the rail of the terrace before the top floor
    const { y: [lo, hi], c, rail: r } = C8.eave; bar(B, a, b, lo, hi, 0, c, K.zinc, ctx.near ? 'ftdlr' : 'ftd'); if (!ctx.near) continue;
    for (const y of [r, r - 0.27, r - 0.54]) bar(B, a + 0.05, b - 0.05, y - 0.02, y, c - 0.12, c - 0.09, K.iron, 'fbt'); const n = Math.round((b - a) / 1.9); for (let i = 0; i <= n; i++) { const s = a + 0.07 + ((b - a - 0.14) * i) / n; bar(B, s - 0.015, s + 0.015, hi, r, c - 0.12, c - 0.09, K.iron, 'fblr'); }
  }
  { const { F, L } = chord(...C8.gable); B.F = F; planeFan(B, F, [[0, 514], [L, 514], [L, 538.62], [8.2, 538.95], [6.2, 538.72], [3.5, 537.9], [2, 537.2], [0.8, 536.92], [0, 536.92]], 0.02, K.ochre); } // the end wall; its lower part stands in the neighbour
  B.pat = 0; B.F = null;
}
const world = () => makeFrame([0, 0], [1, 0], [0, 1]), runs = () => C8.line.slice(1).map((b, i) => [C8.line[i], b]);
/** Rings: the walls that get a new front. The roofs and the top floor, set back by 0.6 to 1 m, stay. */
export const c8Hide = () => strips(world(), [...runs(), C8.gable], 0.42, 0.45), c8Details = () => strips(world(), runs(), DETAIL, 0.9);
/** The room behind the mouth: outline, cut from the collider of the block up to the lintel (pipeline/buildings/collider_patches.json). */
export function c8Open() {
  const [a, b] = C8.mouth, { F, L } = frameAt(a, b), r = (p) => [p[0], p[2]].map((v) => Math.round(v * 100) / 100); return [r(P(a + 0.02, 0, 0.6)), ...cuts(a + 0.02, b - 0.02).slice(1, -1).map((s) => r(P(s, 0, 0.6))), r(P(b - 0.02, 0, 0.6)), r(F(L - 0.02, 0, -C8.room.depth)), r(F(0.02, 0, -C8.room.depth))];
}
export function c8Colliders() {
  const [a, b] = C8.mouth, { F, L } = frameAt(a, b), m = (a + b) / 2, d = C8.room.depth, pts = [0.25, 0, -d * 0.2, -d * 0.4, -d * 0.625, -d + 0.05].map((c) => { const p = F(L / 2, 0, c); return { x: p[0], z: p[2], y: c8Floor(m, c) }; }), post = F(0.75, 0, -4.9), arm = F(0.75, 0, -5.95);
  return { decks: [{ pts, width: L - 0.1 }], circles: [{ p: [post[0], post[2]], r: 0.3, y0: 517, y1: 519.8 }, { p: [arm[0], arm[2]], r: 0.3, y0: 517, y1: 519.8 }] };
}

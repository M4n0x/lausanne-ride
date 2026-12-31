// East front of the music school (Rue de la Grotte 2, 1908-09; w20, report 152): five arches on piers and a porch between four giant pilasters, the two inner ones under volutes that carry the
// upper wall, a gable over the door, concave bays, a heavy cornice. Owner: hero-palud. The house around it: conservatoire.js.
// Planes, pilasters, volutes, sills, cornice: laser survey of 2025, to 5 cm. Shapes, mouldings, windows, glazing: the one free photo of the front, laid onto the measured planes.
// The front is the same on both sides of its middle: `s` counts metres from there, k = -1 is the south half, 1 the north half. The photo shows the south half and the porch.
// ASSUMED: what stands in the porch, the panes of the north half, which blinds are down.
// Frame Q: u along the front from its south corner to the north, y up, c outward (east).
import { box, bandAlong, hash, inscription, moulding, planeFan, rgb, wallWithHoles } from './geom.js';
import { DRESSED } from './facade.js';

const ASH = 14; // surfaces of the stone (facade-shader.js): dressed blocks with thin joints on the pilasters, DRESSED, all in one piece, elsewhere
const STONE = '#c1b8a5';
export const K = { stone: rgb(STONE), light: rgb('#cbc3b2'), joint: rgb('#a49b88'), pale: rgb('#d6d3c9'), white: rgb('#e3e4e0'), steel: rgb('#3b4349'), grille: rgb('#23292d'), dark: rgb('#17191a'), blind: rgb('#8b7655'), glass: rgb('#1f282d'), lead: rgb('#8b9390'), pipe: rgb('#7c6f5c'), blue: rgb('#2f8fc6') };
export const CF = {
  axis: 14.86, len: [-0.15, 29.86], floor: 482.35, ground: 0, wall: -0.1, corner: 0.05, top: -0.06, arches: [11.485, 7.99], half: 1.18, crown: 485.86, bay: { s: 4.14, half: 1.26, crown: 485.88 }, door: { half: 1.2, crown: 486.06, c: 0.47 },
  sill: 487.15, upper: 491.15, high: 491.6, eaves: 494.98, volute: { s: 2.16, y: 490.75, r: 0.62, c: 1.03 }, glazing: -0.62,
};
// plans of the pilasters from their outer to their inner side: [s, c]
const OUTER = [[6.68, -0.1], [6.68, 0.12], [6.62, 0.12], [6.62, 0.32], [6.56, 0.32], [6.56, 0.5], [6.26, 0.5], [6.26, 0.67], [5.83, 0.67], [5.83, 0.54], [5.61, 0.54], [5.61, -0.2]];
const INNER = [[2.64, 0.05], [2.64, 0.71], [2.31, 0.71], [2.31, 0.95], [1.96, 0.95], [1.96, 0.66], [1.68, 0.66], [1.68, 0.53], [1.44, 0.53], [1.44, 0.1]];
/** Wall between the outer and the inner pilaster: hollow, it swings out to the inner one. Upper wall between the inner ones: hollow too. */
export const bend = (s) => { const x = Math.min(1, Math.max(0, (5.61 - s) / 2.97)); return -0.16 + 0.1 * x + 0.28 * Math.max(0, (x - 0.72) / 0.28) ** 2; };
const niche = (s) => 0.26 * Math.min(1.1, Math.abs(s) / 1.4) ** 2;
const lerp = (a, b, t) => a + (b - a) * t, steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));

/** Skin over rows of world points with their normals. */
export function sheet(B, P, N, col) {
  const np = B.np, at = new Map(); B.np = (p) => at.get(p);
  const tri = (a, b, c, na, nb, nc) => { at.clear(); at.set(a, na); at.set(b, nb); at.set(c, nc); B.otri(a, b, c, col, [0, 1, 2].map((i) => na[i] + nb[i] + nc[i])); };
  for (let i = 0; i + 1 < P.length; i++) for (let j = 0; j + 1 < P[i].length; j++) { tri(P[i][j], P[i][j + 1], P[i + 1][j + 1], N[i][j], N[i][j + 1], N[i + 1][j + 1]); tri(P[i][j], P[i + 1][j + 1], P[i + 1][j], N[i][j], N[i + 1][j + 1], N[i + 1][j]); }
  B.np = np;
}
/** Quads over a grid of points [u, y, c]: stations from left to right, in each from the foot up. */
export const grid = (B, Q, G, col) => { for (let i = 0; i + 1 < G.length; i++) for (let j = 0; j + 1 < G[i].length; j++) B.quad(Q(...G[i][j]), Q(...G[i + 1][j]), Q(...G[i + 1][j + 1]), Q(...G[i][j + 1]), col); };

/** Outline of an arch from its left foot over the crown to the right foot: [u, y, outward u, outward y]. */
const archPath = (u, half, y0, crown, n) => { const ys = crown - half; return [[u - half, y0, -1, 0], ...Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (1 - i / n), c = Math.cos(a), s = Math.sin(a); return [u + half * c, ys + half * s, c, s]; }), [u + half, y0, 1, 0]]; };
/** Soft edge and reveal of an arch: rounded by `r` m at the crown and `jamb` m at the piers; the wall is where `wall(u)` says, the opening `depth` deep. Returns its outline on the wall. */
function arch({ B, near }, Q, path, wall, depth, r, jamb, col) {
  const n = near ? 4 : 0, round = ([, , , s]) => (near ? lerp(jamb, r, Math.min(1, s * 1.6)) : 0), P = [], N = [];
  for (const p of path) {
    const R = round(p), row = [], nor = [], [u, y, nu, ny] = p;
    for (let j = 0; j <= n; j++) { const a = near ? (Math.PI / 2) * (j / n) : Math.PI / 2, o = R * (1 - Math.sin(a)); row.push(Q(u + nu * o, y + ny * o, wall(u + nu * o) - R * (1 - Math.cos(a)))); nor.push(Q.dir(-nu * Math.sin(a), -ny * Math.sin(a), Math.cos(a))); }
    row.push(Q(u, y, -depth)); nor.push(Q.dir(-nu, -ny, 0)); P.push(row); N.push(nor);
  }
  B.F = Q; B.use('stone'); B.pat = DRESSED; sheet(B, P, N, col); B.pat = DRESSED; return path.map((p) => [p[0] + p[2] * round(p), p[1] + p[3] * round(p)]);
}

/** Pilaster of half k: its plan grown by g at the levels [y, g]; a lid on top. */
function shaft({ B, near }, Q, k, plan, levels, col, lid = false) {
  const U = CF.axis, mid = (plan[0][0] + plan.at(-1)[0]) / 2, P = k < 0 ? plan : plan.slice().reverse();
  const at = ([s, c], g) => [U + k * (s + (s > mid ? g : -g)), c + (c > 0.11 ? g * 1.3 : 0)]; B.F = Q; B.use('stone'); B.pat = near ? ASH : DRESSED;
  grid(B, Q, P.map((p) => levels.map(([y, g]) => { const [u, c] = at(p, g); return [u, y, c]; })), col); B.pat = DRESSED;
  if (lid) { const [y, g] = levels.at(-1), T = P.map((p) => at(p, g)), a = Math.min(...T.map((p) => p[0])), b = Math.max(...T.map((p) => p[0])); for (let i = 0; i + 1 < T.length; i++) if (Math.abs(T[i][0] - T[i + 1][0]) > 0.01) B.oquad(Q(T[i][0], y, T[i][1]), Q(T[i + 1][0], y, T[i + 1][1]), Q(T[i + 1][0], y + 0.2, -0.12), Q(T[i][0], y + 0.2, -0.12), col, [0, 1, 0]); for (const [u, s] of [[a, 'l'], [b, 'r']]) box(B, Q, u, u, y - 0.1, y, -0.12, 0.1, col, s); }
}

/** White window of two leaves with the box of a cloth blind over them; now and then the blind is down. */
export function casement(ctx, Q, u0, u1, y0, y1, c, { box: h = 0.3, post = 0.11, leaves = 2, down = null, bars = [0.33, 0.4] } = {}) {
  const { B, near } = ctx, id = hash(Math.round(u0 * 40), Math.round(y0 * 9), Math.round(Q.o[0] * 3)); B.F = Q; B.use('glass'); B.pat = 0;
  if (!near) { box(B, Q, u0, u1, y0, y1, c, c, K.glass, 'f'); return; }
  const w = (u1 - u0) / leaves, top = y1 - h;
  for (let i = 0; i < leaves; i++) {
    const a = u0 + i * w + post / 2, b = u0 + (i + 1) * w - post / 2, drop = down ?? [0, 0, 1, 1, 0.45][Math.floor(((id * 7 + i * 0.37) % 1) * 5)], yb = lerp(top, y0 + 0.04, drop);
    if (yb - y0 > 0.1) { B.use('glass'); B.pat = 0; box(B, Q, a, b, y0, yb, c, c, K.glass, 'f'); B.use('paint'); for (const t of bars) { const y = lerp(y0, top, t); if (y < yb) box(B, Q, a, b, y - 0.022, y + 0.022, c, c + 0.03, K.white, 'f'); } }
    if (drop) { B.use('paint'); box(B, Q, a, b, yb, top, c, c + 0.07, K.blind, 'fd'); }
    B.use('paint'); box(B, Q, a, b, top, y1, c, c + 0.16, K.white, 'fdlr'); for (const [p, q] of [[a, a + 0.06], [b - 0.06, b]]) box(B, Q, p, q, y0, top, c, c + 0.05, K.white, 'f'); box(B, Q, a, b, y0, y0 + 0.07, c, c + 0.05, K.white, 'ft');
  }
  B.use('paint'); for (let i = 0; i <= leaves; i++) { const u = u0 + i * w; box(B, Q, Math.max(u0, u - post / 2), Math.min(u1, u + post / 2), y0, y1, c, c + 0.09, K.white, 'flr'); }
}

/** Steel glazing in an arch: solid foot, a pane with curtains (or a door), a light over it, wire mesh in frames all around. */
function glazing(ctx, Q, u, half, crown, door) {
  const { B, near } = ctx, c = CF.glazing, y0 = CF.floor, path = archPath(u, half + 0.02, y0, crown, near ? 12 : 4).map((p) => [p[0], p[1]]), S = [-0.72, 0.68], yt = 484.55; B.F = Q; B.use('paint'); B.pat = DRESSED; planeFan(B, Q, path, c - 0.05, near ? K.grille : K.steel);
  const pane = (a, b, y, z, kind, d = 0) => { B.use('glass'); B.pat = kind; box(B, Q, a, b, y, z, c + d, c + d, K.glass, 'f'); B.pat = DRESSED; B.use('paint'); };
  if (!near) { pane(u + S[0], u + S[1], door ? y0 + 0.1 : 482.92, yt, 2, 0.01); return; }
  const bar = (a, b, y, z, d = 0.06) => box(B, Q, a, b, y, z, c - 0.05, c + d, K.steel, 'flrtd'), roof = (x) => crown - half + Math.sqrt(Math.max(0, half * half - (x - u) ** 2));
  if (door) {
    const m = u + 0.24; pane(u + S[0] + 0.07, m - 0.05, y0 + 0.12, yt - 0.06, 2, 0.02); pane(m + 0.05, u + S[1] - 0.06, y0 + 0.12, yt - 0.06, 2, 0.02);
    bar(u + S[0], u + S[1], y0, y0 + 0.12); for (const x of [u + S[0], m - 0.04, u + S[1] - 0.06]) bar(x, x + 0.08, y0, yt); bar(u + S[0], u + S[1], 483.2, 483.29); box(B, Q, m - 0.2, m - 0.08, 483.32, 483.36, c + 0.06, c + 0.12, K.white, 'flrt');
  } else { bar(u - half + 0.03, u + S[1] + 0.02, y0, 482.9, 0.03); bar(u + S[1], u + half - 0.02, y0, 482.62, 0.03); pane(u + S[0] + 0.06, u + S[1] - 0.05, 482.92, yt - 0.05, 2, 0.02); for (const x of [u + S[0], u + S[1] - 0.05]) bar(x, x + 0.06, 482.9, yt); }
  bar(u - half * 0.97, u + half * 0.97, yt - 0.05, yt + 0.06); for (const x of [u + S[0], u + S[1] - 0.05]) bar(x, x + 0.06, yt, roof(x) - 0.02); pane(u - 0.5, u + 0.36, 484.66, 485.12, 0, -0.04);
  // the mesh: fine wires on their narrow side
  const wire = (a, b, y, z) => { for (let x = a + 0.06; x < b; x += 0.075) { const t = Math.min(z, roof(x) - 0.03); if (t - y > 0.1) box(B, Q, x - 0.007, x + 0.007, y, t, c, c + 0.012, K.steel, 'f'); } for (let v = y + 0.14; v < z; v += 0.14) { const h = v > crown - half ? Math.sqrt(Math.max(0, half * half - (v - crown + half) ** 2)) : half, p = Math.max(a, u - h), q = Math.min(b, u + h); if (q - p > 0.05) box(B, Q, p, q, v - 0.009, v + 0.009, c, c + 0.014, K.steel, 'f'); } };
  wire(u + S[1] + 0.02, u + half, 482.65, yt - 0.05); wire(u - half, u + S[0], 482.9, yt - 0.05); wire(u - half, u + half, yt + 0.06, crown);
  if (!door) { // cloth awning rolled up on its tube, with the two rods it is let down on
    const d = -0.3; box(B, Q, u - 0.82, u + 0.78, 485.19, 485.3, d, d + 0.12, K.white, 'fblrtd'); for (const x of [u - 0.79, u + 0.72]) { box(B, Q, x, x + 0.035, 484.12, 485.2, d + 0.04, d + 0.07, K.white, 'flr'); box(B, Q, x - 0.06, x + 0.07, 484.06, 484.18, c, d + 0.1, K.dark, 'flrtd'); }
  }
}

/** Volute of half k: a roll that goes back into the wall, on its face a band that winds in. */
function volute({ B, near }, Q, k) {
  const V = CF.volute, u = CF.axis + k * V.s, n = near ? 24 : 8, at = (a, r, c) => Q(u - k * r * Math.cos(a), V.y + r * Math.sin(a), c), out = (a) => Q.dir(-k * Math.cos(a), Math.sin(a), 0); B.F = Q; B.use('stone'); B.pat = DRESSED;
  const S = near ? [[0.0, 0.6], [0.3, 0.6], [0.33, 0.53], [0.42, 0.5], [0.62, 0.5], [0.8, 0.56], [0.9, V.r], [V.c, V.r]] : [[0, V.r], [V.c, V.r]], P = [], N = [];
  for (let i = 0; i <= n; i++) { const a = (2 * Math.PI * i) / n; P.push(S.map(([c, r]) => at(a, r, c))); N.push(S.map(() => out(a))); } sheet(B, P, N, K.stone);
  for (let i = 0; i < n; i++) B.otri(at(0, 0, V.c), at((2 * Math.PI * i) / n, V.r, V.c), at((2 * Math.PI * (i + 1)) / n, V.r, V.c), near ? K.joint : K.stone, Q.dir(0, 0, 1));
  if (!near) return;
  const turns = 2.35, m = 52, r = (t) => 0.6 * Math.exp(-1.02 * t * turns / 1.15), d = 0.06, band = (t) => Math.max(0.05, 0.27 * r(t)); // (t 0 … 1 from the top of the roll inwards)
  for (let i = 0; i < m; i++) { const [p, q] = [i / m, (i + 1) / m].map((t) => { const a = Math.PI / 2 + 2 * Math.PI * turns * t; return { a, r: r(t) + 0.015, i: Math.max(0.02, r(t) - band(t)) }; });
    B.oquad(at(p.a, p.r, V.c + d), at(q.a, q.r, V.c + d), at(q.a, q.i, V.c + d), at(p.a, p.i, V.c + d), K.light, Q.dir(0, 0, 1)); B.oquad(at(p.a, p.i, V.c + d), at(q.a, q.i, V.c + d), at(q.a, q.i, V.c), at(p.a, p.i, V.c), K.stone, out(p.a).map((v) => -v)); B.oquad(at(p.a, p.r, V.c + d), at(q.a, q.r, V.c + d), at(q.a, q.r, V.c), at(p.a, p.r, V.c), K.stone, out(p.a)); }
  for (let i = 0; i < 8; i++) B.otri(at(0, 0, V.c + d + 0.02), at((Math.PI * i) / 4, 0.08, V.c + d), at((Math.PI * (i + 1)) / 4, 0.08, V.c + d), K.light, Q.dir(0, 0, 1));
}

const DIG = { 2: [[0, 0.8, 0.15, 1], [0.15, 1, 0.5, 1], [0.5, 1, 0.65, 0.8], [0.65, 0.8, 0.6, 0.58], [0.6, 0.58, 0, 0], [0, 0, 0.65, 0]] };
/** Row of small blocks under a cornice. */
const dentils = (B, Q, a, b, y0, y1, c0, c1, step, col) => { const n = Math.max(1, Math.round((b - a) / step)), w = (b - a) / n; for (let i = 0; i < n; i++) box(B, Q, a + (i + 0.24) * w, a + (i + 0.76) * w, y0, y1, c0, c1, col, 'flrd'); };

export function buildFront(ctx, Q) {
  const { B, near } = ctx, U = CF.axis, [a0, b0] = CF.len, y0 = CF.floor, W0 = CF.ground, W = CF.wall, WT = CF.top, n = near ? 14 : 5, at = (k, s) => U + k * s, span = (k, s, t) => [Math.min(at(k, s), at(k, t)), Math.max(at(k, s), at(k, t))];
  const stone = (pat = DRESSED) => { B.F = Q; B.use('stone'); B.pat = pat; }, plain = () => { B.F = Q; B.use('stone'); B.pat = DRESSED; };
  const flat = (outline, c, col, pat) => { stone(pat); const us = outline.map((p) => p[0]), ys = outline.map((p) => p[1]); wallWithHoles(B, Q, Math.min(...us), Math.max(...us), Math.min(...ys), Math.max(...ys), c, [], col, { depth: 0, outline }); B.pat = DRESSED; };
  const DIR = Object.assign((u, y, c) => Q(u, y, c + niche(u - U)), { o: Q.o, t: Q.t, n: Q.n, inv: Q.inv, dir: Q.dir }); // the hollow wall over the door

  for (const k of [-1, 1]) {
    const end = k < 0 ? a0 : b0, S = Math.abs(end - U), block = (a, b, c) => { plain(); box(B, Q, ...span(k, a, b), y0, 483.03, -0.6, c, K.light, 'flr'); box(B, Q, ...span(k, a - 0.02, b + 0.02), 483.03, 483.12, -0.6, c + 0.02, K.light, near ? 'flrtd' : 'ft'); };
    // --- outer part: two arches, the sill all along, plastered wall with two windows in each storey
    const O = CF.arches.map((s) => arch(ctx, Q, archPath(at(k, s), CF.half, y0, CF.crown, n), () => W0, 0.66, 0.3, 0.11, K.stone)); if (k > 0) O.reverse();
    const [ua, ub] = span(k, 6.6, S); flat([[ua, y0], ...O.flat(), [ub, y0], [ub, CF.sill - 0.4], [ua, CF.sill - 0.4]], W0, K.stone);
    for (const s of CF.arches) glazing(ctx, Q, at(k, s), CF.half, CF.crown, false);
    plain(); const pro = near ? [[0, 486.62], [0.05, 486.66], [0.05, 486.74], [0.13, 486.8], [0.15, 486.9], [0.18, 486.92], [0.18, 487.15], [W - W0, 487.15]] : [[0, 486.7], [0.18, 486.85], [0.18, 487.15], [W - W0, 487.15]]; moulding(B, Q, ...span(k, 6.75, S), pro, K.light, { c: W0 });
    // piers: moulded foot and a plain block where the arches spring; the outermost and the one beside the pilaster are half ones
    const [p1, p2] = CF.arches, h = CF.half, piers = [[p1 - h, p2 + h, 0], [S - 0.02, p1 + h, 1], [p2 - h, 6.66, 2]];
    if (near) for (const [s, t, kind] of piers) { const e = [kind === 1 ? 0 : 0.08, kind === 2 ? 0 : 0.08], q = kind === 1 ? Math.min(s, t + 0.75) : s, ring = (g) => { const v = [at(k, q + e[0] * g), at(k, t - e[1] * g)]; return [Math.min(...v), Math.max(...v)]; };
      box(B, Q, ...ring(1.15), y0, 482.49, -0.6, W0 + 0.17, K.light, 'flrt'); box(B, Q, ...ring(0.8), 482.49, 482.57, -0.6, W0 + 0.13, K.light, 'flrt'); box(B, Q, ...ring(0.35), 482.57, 482.65, -0.6, W0 + 0.07, K.light, 'flrt'); box(B, Q, ...ring(1.1), 484.03, 484.36, -0.5, W0 + 0.15, K.light, 'flrtd'); }
    if (near) for (let i = 0; i < 3; i++) { const u = at(k, (p1 + p2) / 2), y = 485.56 + i * 0.21; box(B, Q, u - 0.1, u + 0.1, y, y + 0.18, W0, W0 + 0.035, K.light, 'flrtd'); }
    stone(); for (const [a, b, c, d, y, z] of [[13.55, S, W, CF.corner, CF.sill, 493.9], [13.55, S, W0, 0.06, 482.65, 486.64], [9.5, 9.98, W, -0.05, CF.sill, 493.9]]) box(B, Q, ...span(k, a, b), y, z, c, d, K.stone, 'flr'); // strips at the corner and between the windows
    const wins = [...CF.arches].map((s) => at(k, s)).sort((x, y) => x - y), rows = [[CF.sill, 489.7], [CF.upper, 493.35]], hole = (u, [y, z], w = 1) => [[u - w, y], [u + w, y], [u + w, z], [u - w, z]];
    { stone(DRESSED); wallWithHoles(B, Q, ...span(k, 5.6, S), CF.sill, 493.98, W, near ? wins.flatMap((u) => rows.map((r) => hole(u, r))) : [], K.pale, { depth: near ? 0.34 : 0, revealCol: K.light }); B.pat = DRESSED;
      for (const u of wins) for (const [i, r] of rows.entries()) {
        const c = near ? W - 0.34 : W + 0.03; casement(ctx, Q, u - 1, u + 1, r[0], r[1], c); if (!near) continue;
        // flat stone around it with a fine seam to the plaster, a moulding at the edge
        plain(); B.oquad(Q(u - 1, r[0], W + 0.01), Q(u + 1, r[0], W + 0.01), Q(u + 1, r[0] + 0.13, W - 0.34), Q(u - 1, r[0] + 0.13, W - 0.34), K.light, Q.dir(0, 1, 0.4)); const R = hole(u, r), path = [R[0], R[3], R[2], R[1]]; bandAlong(B, Q, path, 0.36, 0.014, K.stone, { c: W }); bandAlong(B, Q, path, 0.09, 0.06, K.light, { c: W }); B.F = Q;
        if (i) moulding(B, Q, u - 1.2, u + 1.2, [[0, 490.9], [0.1, 490.95], [0.14, 491.0], [0.14, 491.14], [0, 491.15]], K.light, { c: W });
        B.use('paint'); for (const t of [0.14, 0.24]) box(B, Q, u - 0.97, u + 0.97, r[0] + t, r[0] + t + 0.015, W - 0.2, W - 0.18, K.dark, 'f'); // thin rail before the panes
      } }
    // --- the outer pilaster with its foot and cap
    block(5.45, 6.86, 0.9); shaft(ctx, Q, k, OUTER, [[483.1, 0.16], [483.17, 0.1], [483.24, 0.04], [483.3, 0]], K.light); shaft(ctx, Q, k, OUTER, [[483.3, 0], [489.86, 0]], K.stone);
    shaft(ctx, Q, k, OUTER, near ? [[489.86, 0], [489.92, 0.05], [490.04, 0.07], [490.06, 0.03], [490.22, 0.04], [490.25, 0.09], [490.34, 0.1], [490.36, 0.0], [490.94, 0.0]] : [[489.86, 0], [490.94, 0.05]], K.light, true);
    if (near) { plain(); for (const s of [5.98, 6.08]) box(B, Q, at(k, s) - 0.012, at(k, s) + 0.012, 483.4, 489.7, 0.67, 0.673, K.joint, 'f'); }
    // --- hollow bay: arch with a glass door, a window with a curved head, over it the great sweep up to the volute, a double window
    const V = CF.bay, u3 = at(k, V.s), cw = (u) => bend(Math.abs(u - U)), path3 = archPath(u3, V.half, y0, V.crown, n), line = arch(ctx, Q, path3, cw, 0.66, 0.2, 0.2, K.stone); glazing(ctx, Q, u3, V.half, V.crown, true);
    const [l, r] = span(k, 2.64, 5.61), inner = line.slice(1, -1), under = [[l, y0], [line[0][0], y0], ...inner, [line.at(-1)[0], y0], [r, y0]], top = CF.sill - 0.5; stone();
    { const G = []; for (const [i, p] of under.entries()) { if (i === 2) G.push([line[0][0], y0]); G.push(p); if (i === under.length - 3) G.push([line.at(-1)[0], y0]); } for (let i = 0; i + 1 < G.length; i++) { const [p, q] = [G[i], G[i + 1]]; if (Math.abs(q[0] - p[0]) < 1e-3) continue; const m = Math.max(1, Math.round((q[0] - p[0]) / 0.25)); for (let j = 0; j < m; j++) { const [e, f] = [j / m, (j + 1) / m].map((t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)]); B.quad(Q(...e, cw(e[0])), Q(...f, cw(f[0])), Q(f[0], top, cw(f[0])), Q(e[0], top, cw(e[0])), K.stone); } } }
    const us = steps(l, r, near ? 12 : 4), prof = near ? [[0, 486.6], [0.05, 486.66], [0.05, 486.74], [0.16, 486.82], [0.2, 486.92], [0.24, 486.93], [0.24, 487.14], [0, 487.16]] : [[0, 486.7], [0.24, 486.9], [0.24, 487.15], [0, 487.16]]; plain(); grid(B, Q, us.map((u) => prof.map(([d, y]) => [u, y, cw(u) + d])), K.light);
    const w3 = [u3 - 0.9, u3 + 0.9], head = (u) => 489.72 + 0.07 * Math.cos(((u - u3) / 0.9) * Math.PI) ** 2, cols = near ? [...new Set([...us.filter((u) => u < w3[0] - 0.05 || u > w3[1] + 0.05), w3[0], ...steps(...w3, 6), w3[1]])].sort((x, y) => x - y) : us; stone();
    for (let i = 0; i + 1 < cols.length; i++) { const p = cols[i], q = cols[i + 1], open = near && p >= w3[0] - 1e-6 && q <= w3[1] + 1e-6, ys = open ? [head(p), head(q)] : [487.16, 487.16]; B.quad(Q(p, ys[0], cw(p)), Q(q, ys[1], cw(q)), Q(q, 491.45, cw(q)), Q(p, 491.45, cw(p)), K.stone); }
    if (near) { // reveal and moulded edge of that window, its head with a small crest
      plain(); const d = -0.6, H = steps(...w3, 6); for (let i = 0; i < 6; i++) B.oquad(Q(H[i], head(H[i]), cw(H[i])), Q(H[i + 1], head(H[i + 1]), cw(H[i + 1])), Q(H[i + 1], head(H[i + 1]), d), Q(H[i], head(H[i]), d), K.light, [0, -1, 0]); for (const [u, s] of [[w3[0], 1], [w3[1], -1]]) B.oquad(Q(u, 487.15, cw(u)), Q(u, head(u), cw(u)), Q(u, head(u), d), Q(u, 487.15, d), K.light, Q.dir(s, 0, 0));
      const crest = (u) => head(u) + 0.12 + 0.1 * Math.exp(-(((u - u3) / 0.12) ** 2)), E = [[w3[0] - 0.12, 487.16], [w3[0] - 0.12, 489.6], ...steps(w3[0] - 0.02, w3[1] + 0.02, 14).map((u) => [u, crest(u)]), [w3[1] + 0.12, 489.6], [w3[1] + 0.12, 487.16]], Z = Object.assign((u, y, c) => Q(u, y, c + cw(u)), DIR); bandAlong(B, Z, E, 0.1, 0.06, K.light); B.F = Q;
      box(B, Q, ...w3, 487.13, 487.15, d, cw(u3) + 0.1, K.light, 't');
    }
    casement(ctx, Q, ...w3, 487.15, near ? 489.8 : 489.72, near ? -0.6 : 0.03);
    // the sweep: from the cap of the outer pilaster down a little, then up in one bow to the top of the volute
    { const X = [[5.72, 490.44], [5.2, 490.38], [4.75, 490.47], [4.3, 490.68], [3.85, 490.97], [3.4, 491.22], [3.0, 491.35], [2.6, 491.39], [2.16, 491.39]], T = k < 0 ? X : X.slice().reverse(), G = T.map(([s, y]) => { const t = (5.72 - s) / 3.56, c = lerp(0.18, 0.86, t ** 1.5), v = bend(Math.min(5.6, Math.max(2.65, s))) - 0.02, P = [[-0.44, v], [-0.3, lerp(v, c, 0.45)], [-0.27, c - 0.12], [-0.17, c - 0.1], [-0.15, c], [-0.02, c + 0.02], [0, c + 0.02], [0.03, -0.12]]; return (near ? P : [P[0], P[4], P[7]]).map(([dy, d]) => [at(k, s), y + dy, d]); }); plain(); grid(B, Q, G, K.light); }
    { const [wa, wb] = [u3 - 0.92, u3 + 0.78], [p, q] = span(k, 1.4, 5.62), hw = [[wa, CF.high], [wb, CF.high], [wb, 493.38], [wa, 493.38]], c = -0.12; stone(DRESSED); wallWithHoles(B, Q, p, q, 490.9, 493.98, c, near ? [hw] : [], K.pale, { depth: near ? 0.26 : 0, revealCol: K.light }); B.pat = DRESSED;
      const m = (wa + wb) / 2; for (const [e, f] of [[wa, m], [m, wb]]) casement(ctx, Q, e, f, CF.high, 493.38, near ? c - 0.26 : c + 0.03, { leaves: 1, box: 0, down: near ? 1 : 0 });
      if (near) { plain(); box(B, Q, m - 0.13, m + 0.13, CF.high, 493.38, c - 0.26, c + 0.02, K.stone, 'flr'); bandAlong(B, Q, [hw[0], hw[3], hw[2], hw[1]], 0.3, 0.02, K.stone, { c }); bandAlong(B, Q, [hw[0], hw[3], hw[2], hw[1]], 0.08, 0.07, K.light, { c }); moulding(B, Q, wa - 0.12, wb + 0.12, [[0, 491.38], [0.08, 491.42], [0.12, 491.47], [0.12, 491.59], [0, 491.6]], K.light, { c }); } }
    // --- the inner pilaster: foot, shaft, small cap, volute, over it a bracket up to the cornice
    block(1.36, 2.8, 1.17); shaft(ctx, Q, k, INNER, [[483.1, 0.16], [483.17, 0.1], [483.24, 0.04], [483.3, 0]], K.light); shaft(ctx, Q, k, INNER, [[483.3, 0], [489.5, 0]], K.stone);
    shaft(ctx, Q, k, INNER, near ? [[489.5, 0], [489.54, 0.05], [489.64, 0.06], [489.67, 0], [489.94, 0], [489.97, 0.05], [490.08, 0.06], [490.2, 0.06]] : [[489.5, 0], [490.2, 0.05]], K.light); volute(ctx, Q, k); plain(); box(B, Q, ...span(k, 1.42, 2.8), 490.15, 490.96, -0.3, 0.45, K.stone, 'flrt'); // (what the roll leaves open behind it)
    { const c = (y) => 0.42 + 0.34 * Math.max(0, (492.5 - y) / 1.2) ** 2, Y = near ? [491.3, 491.6, 491.9, 492.2, 492.5, 493.0] : [491.3, 493.0], [p, q] = span(k, 1.76, 2.44); plain(); grid(B, Q, [[p, 0], [p, 1], [q, 1], [q, 0]].map(([u, f]) => Y.map((y) => [u, y, f ? c(y) : -0.14])), K.stone);
      for (const [y, z, d] of [[493.0, 493.06, 0.5], [493.06, 493.24, 0.43], [493.24, 493.36, 0.52], [493.36, 493.7, 0.62], [493.7, 493.98, 0.95]]) box(B, Q, p - (d - 0.42) * 0.3, q + (d - 0.42) * 0.3, y, z, -0.12, d, y > 493.6 ? K.light : K.stone, near ? 'flrtd' : 'flr'); }
  }

  // --- the porch: vault, dark door behind it, a black board with the address, the gable with its blocks
  const D = CF.door, half = 1.46, path = archPath(U, D.half, y0, D.crown, n), edge = arch(ctx, Q, path, () => D.c, 1.5, 0.06, 0.06, K.stone); flat([[U - half, y0], ...edge, [U + half, y0], [U + half, 487.4], [U - half, 487.4]], D.c, K.stone);
  { const c = -1.5, back = path.map((p) => [p[0], p[1]]); B.F = Q; B.use('stone'); B.pat = DRESSED; planeFan(B, Q, back, c, K.stone); const inner = archPath(U, 0.85, y0, 485.4, near ? 10 : 4).map((p) => [p[0], p[1]]); B.use('paint'); planeFan(B, Q, inner, c + 0.02, K.steel); B.use('glass'); B.pat = 0; for (const s of [-1, 1]) box(B, Q, Math.min(U + s * 0.06, U + s * 0.74), Math.max(U + s * 0.06, U + s * 0.74), y0 + 0.25, 484.5, c + 0.04, c + 0.04, K.glass, 'f');
    if (near) { box(B, Q, U - 0.6, U + 0.6, 484.62, 485.05, c + 0.04, c + 0.04, K.glass, 'f'); plain(); for (const s of [-1, 1]) { const v = [U + s * D.half, U + s * (D.half - 0.07)]; box(B, Q, Math.min(...v), Math.max(...v), y0, 483.0, -1.5, D.c - 0.02, K.light, 'flrt'); } B.use('paint'); for (const x of [U - 0.12, U + 0.08]) box(B, Q, x, x + 0.04, 483.2, 483.7, c + 0.04, c + 0.09, K.white, 'flr'); } }
  if (near) { const c = D.c + 0.07, R = archPath(U, D.half + 0.1, 485.66, D.crown + 0.1, 12).filter((p) => p[1] > 485.66 + 1e-6 || Math.abs(p[3]) > 0.3).map((p) => [p[0], p[1]]).filter((p) => p[1] >= 485.66), O = [[U - 1.4, 485.66], ...R, [U + 1.4, 485.66], [U + 1.4, 486.7], [U + 0.5, 486.7], [U + 0.5, 486.78], [U - 0.5, 486.78], [U - 0.5, 486.7], [U - 1.4, 486.7]]; B.F = Q; B.use('paint'); wallWithHoles(B, Q, U - 1.4, U + 1.4, 485.66, 486.78, c, [], K.dark, { depth: 0, outline: O });
    for (const s of [-1, 1]) box(B, Q, U + s * 1.4, U + s * 1.4, 485.66, 486.7, D.c, c, K.dark, s < 0 ? 'l' : 'r'); box(B, Q, U - 1.4, U + 1.4, 486.7, 486.7, D.c, c, K.dark, 't'); address(B, Q, U - 1.3, 486.5, 0.13, c + 0.006); }
  { const X = [[-1.5, 487.12], [-1.06, 487.12], [0, 487.86], [1.06, 487.12], [1.5, 487.12]], P = near ? [[-0.5, D.c], [-0.34, 0.55], [-0.3, 0.66], [-0.2, 0.68], [-0.18, 0.75], [0, 0.79], [0.04, 0.74], [0.12, 0.02]] : [[-0.45, D.c], [-0.2, 0.74], [0, 0.79], [0.1, 0.02]]; plain(); grid(B, Q, X.map(([s, y]) => P.map(([dy, c]) => [U + s, y + dy, c])), K.light);
    for (const [s, f] of [[-1.5, 'l'], [1.5, 'r']]) box(B, Q, U + s, U + s, 486.85, 487.12, 0.1, 0.78, K.light, f);
    if (near) for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const x = 0.12 + i * 0.16, y = lerp(487.86, 487.12, x / 1.06) - 0.33, v = [U + s * x, U + s * (x + 0.08)]; box(B, Q, Math.min(...v), Math.max(...v), y - 0.09, y + 0.05, 0.4, 0.62, K.stone, 'flrd'); } }

  // --- hollow wall over the door: window with three stepped mouldings, stone rail with balusters, three lights between posts
  { const w = [U - 0.76, U + 0.76], y = [487.6, 490.09], cols = near ? [...steps(U - 1.44, w[0], 3), ...steps(...w, 5).slice(1), ...steps(w[1], U + 1.44, 3).slice(1)] : [U - 1.44, U, U + 1.44], c = (u) => niche(u - U); stone();
    for (let i = 0; i + 1 < cols.length; i++) { const p = cols[i], q = cols[i + 1], open = near && p >= w[0] - 1e-6 && q <= w[1] + 1e-6; for (const [e, f] of open ? [[487.1, y[0]], [y[1], 491.0]] : [[487.1, 491.0]]) B.quad(Q(p, e, c(p)), Q(q, e, c(q)), Q(q, f, c(q)), Q(p, f, c(p)), K.stone); }
    casement(ctx, Q, ...w, ...y, near ? -0.42 : 0.06); plain();
    if (near) { for (const [u, s] of [[w[0], 1], [w[1], -1]]) B.oquad(Q(u, y[0], c(u)), Q(u, y[1], c(u)), Q(u, y[1], -0.45), Q(u, y[0], -0.45), K.light, Q.dir(s, 0, 0)); B.oquad(Q(w[0], y[1], c(w[0])), Q(w[1], y[1], c(w[1])), Q(w[1], y[1], -0.45), Q(w[0], y[1], -0.45), K.light, [0, -1, 0]);
      for (const [g, d] of [[0.0, 0.05], [0.13, 0.1], [0.26, 0.15]]) { const H = steps(w[0] - g, w[1] + g, 6).map((u) => [u, y[1] + g]); bandAlong(B, DIR, [[w[0] - g, y[0] + 0.1], ...H, [w[1] + g, y[0] + 0.1]], 0.11, d, g ? K.light : K.stone); } B.F = Q; }
    const rail = near ? steps(U - 1.7, U + 1.7, 8) : [U - 1.7, U + 1.7], cr = (u) => 0.12 + niche(u - U); grid(B, Q, rail.map((u) => [[u, 491.28, -0.1], [u, 491.28, cr(u) + 0.04], [u, 491.36, cr(u) + 0.06], [u, 491.42, cr(u) + 0.02], [u, 491.42, -0.1]]), K.light); grid(B, Q, rail.map((u) => [[u, 490.95, cr(u) - 0.02], [u, 491.0, cr(u)], [u, 491.02, -0.1]]), K.light);
    if (near) for (let i = 0; i < 7; i++) { const u = U - 1.26 + i * 0.42; box(B, Q, u - 0.075, u + 0.075, 491.0, 491.28, cr(u) - 0.16, cr(u) - 0.02, K.stone, 'flr'); } else box(B, Q, U - 1.7, U + 1.7, 491.0, 491.28, -0.05, 0.12, K.stone, 'f');
    const g = -0.42, top = 493.3; B.use('glass'); B.pat = 0; box(B, Q, U - 1.78, U + 1.78, 491.0, top, g, g, K.glass, 'f'); plain(); for (const s of [-1.31, -0.44, 0.44, 1.31]) box(B, Q, U + s - 0.12, U + s + 0.12, 491.0, top, g, 0.04, K.stone, near ? 'flr' : 'f'); for (const s of [-1, 1]) { const v = [U + s * 1.6, U + s * 1.78]; box(B, Q, Math.min(...v), Math.max(...v), 491.0, top, g, 0.06, K.stone, 'flr'); }
    if (near) { B.use('paint'); for (const s of [-0.875, 0, 0.875]) box(B, Q, U + s - 0.3, U + s + 0.3, 492.55, top, g, g + 0.05, K.blind, 'fd'); plain(); }
    const A = [[top, 493.55, 0.08], [493.55, 493.78, 0.13], [493.78, 493.98, 0.2]]; for (const [e, f, d] of A) box(B, Q, U - 1.78, U + 1.78, e, f, near ? g : -0.1, d, K.stone, near ? 'fd' : 'f'); }

  // --- cornice: a slab on the brackets in the middle, blocks, the far-out gutter board; at both ends it goes round the corner
  const M = 2.98, z = CF.eaves; plain();
  for (const [p, q] of [[a0 - 0.02, U - M + 0.12], [U + M - 0.12, b0 + 0.02]]) { moulding(B, Q, p, q, near ? [[0, 493.86], [0.06, 493.88], [0.08, 493.96], [0.2, 494.04], [0.22, 494.12], [0.3, 494.14], [0.3, 494.42]] : [[0, 493.9], [0.3, 494.1], [0.3, 494.42]], K.light, { c: WT, caps: false }); if (near) dentils(B, Q, p, q, 494.18, 494.38, WT + 0.28, WT + 0.5, 0.36, K.light); moulding(B, Q, p - (p < 1 ? 0.8 : 0), q + (q > 28 ? 0.8 : 0), near ? [[-0.2, 494.42], [0.62, 494.42], [0.66, 494.46], [0.7, 494.6], [0.78, 494.66], [0.86, 494.86], [0.86, z]] : [[-0.2, 494.42], [0.68, 494.42], [0.86, 494.8], [0.86, z]], K.light, { c: WT, caps: false }); }
  box(B, Q, U - M, U + M, 493.98, 494.2, -0.1, 0.98, K.light, 'flrd'); box(B, Q, U - M, U + M, 494.2, 494.46, -0.1, 0.72, K.stone, 'flr'); if (near) dentils(B, Q, U - M, U + M, 494.2, 494.44, 0.7, 0.98, 0.42, K.light);
  moulding(B, Q, U - M - 0.12, U + M + 0.12, near ? [[-0.2, 494.44], [1.1, 494.44], [1.13, 494.48], [1.16, 494.62], [1.22, 494.68], [1.3, 494.88], [1.3, z]] : [[-0.2, 494.44], [1.14, 494.44], [1.3, 494.8], [1.3, z]], K.light, { c: 0, caps: false });
  for (const [u, f] of [[U - M - 0.12, 'l'], [U + M + 0.12, 'r']]) box(B, Q, u, u, 494.44, z, 0.6, 1.24, K.light, f);
  B.use('paint'); box(B, Q, a0 - 0.8, b0 + 0.8, z, z, -0.12, WT + 0.86, K.lead, 't'); box(B, Q, U - M - 0.12, U + M + 0.12, z + 0.012, z + 0.012, 0.4, 1.3, K.lead, 't');

  // --- rain pipes at both ends, blue cloth banners of the Conservatoire at right angles to the wall
  if (near) for (const [u, w] of [[0.42, 0.62], [29.66, 29.1]]) { B.use('paint'); box(B, Q, u - 0.05, u + 0.05, y0, 493.9, W + 0.03, W + 0.13, K.pipe, 'flr'); box(B, Q, w - 0.012, w + 0.012, 488.7, 492.7, 0.12, 0.8, K.blue, 'fblrtd'); box(B, Q, w - 0.02, w + 0.02, 492.7, 492.75, W, 0.86, K.dark, 'fblrtd'); box(B, Q, w - 0.02, w + 0.02, 488.66, 488.7, W, 0.86, K.dark, 'fblrtd');
    for (const side of [-1, 1]) { const Z = Object.assign((x, y, c) => Q(w + side * c, y, 0.46 - side * x), { dir: Q.dir }); inscription(B, Z, 'C', -0.05, 488.95, 0.34, 0.02, K.white); for (const y of [489.0, 489.16]) B.quad(Z(0.17, y, 0.02), Z(0.23, y, 0.02), Z(0.23, y + 0.06, 0.02), Z(0.17, y + 0.06, 0.02), K.white); } }
  B.pat = 0; B.F = null;
}

/** The address on the board over the door, in small white letters: capital G, then small ones. */
function address(B, Q, u, y, h, c) {
  const O = (x, w, z) => [[0.25, 0], [0.75, 0], [1, 0.25], [1, 0.75], [0.75, 1], [0.25, 1], [0, 0.75], [0, 0.25]].map(([a, b], i, A) => { const [p, q] = A[(i + 1) % 8]; return [x + a * w, b * z, x + p * w, q * z]; }), x = 0.62;
  const G = [[0.62, 0.85, 0.5, 1], [0.5, 1, 0.15, 1], [0.15, 1, 0, 0.8], [0, 0.8, 0, 0.2], [0, 0.2, 0.15, 0], [0.15, 0, 0.5, 0], [0.5, 0, 0.62, 0.15], [0.62, 0.15, 0.62, 0.45], [0.62, 0.45, 0.36, 0.45]];
  const r = [[0, 0, 0, x], [0, x * 0.75, 0.14, x], [0.14, x, 0.24, x]], t = [[0.1, 0.9, 0.1, 0.1], [0.1, 0.1, 0.2, 0], [0.2, 0, 0.28, 0], [0, x, 0.26, x]], e = [[0, 0.32, 0.4, 0.32], [0.4, 0.32, 0.4, 0.5], [0.4, 0.5, 0.3, x], [0.3, x, 0.1, x], [0.1, x, 0, 0.45], [0, 0.45, 0, 0.15], [0, 0.15, 0.1, 0], [0.1, 0, 0.36, 0.02]];
  let p = u; for (const [S, adv] of [[G, 0.78], [r, 0.32], [O(0, 0.44, x), 0.58], [t, 0.36], [t, 0.36], [e, 0.72], [DIG[2], 0.8]]) { for (const [a, b, d, f] of S) { const l = Math.hypot(d - a, f - b) || 1, nx = (-(f - b) / l) * 0.055, ny = ((d - a) / l) * 0.055; B.quad(Q(p + (a - nx) * h, y + (b - ny) * h, c), Q(p + (d - nx) * h, y + (f - ny) * h, c), Q(p + (d + nx) * h, y + (f + ny) * h, c), Q(p + (a + nx) * h, y + (b + ny) * h, c), K.white); } p += adv * h; }
}

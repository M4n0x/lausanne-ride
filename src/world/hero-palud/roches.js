// Draws the Escaliers des Grandes-Roches (roches-plan.js: what is measured and what is guessed): the five flights with their white bands, parapets, lights and railings, the rendered wall
// of the yard, the masonry with its blind arches, the wall of the terrace. Nothing else stands there: src/world/{walls,stairs,props} leave the place out. Node-safe. Owner: hero-palud.
import earcut from 'earcut';
import { rgb, mix, hash, archOutline, wallWithHoles, planeFan, bandAlong, box } from './geom.js';
import { rod } from './mercerie.js';
import { LOWER, UPPER, S, T, along, riser, upLine, lowLine, BAND, BLOCK, FACE, FLIGHTS, LANDINGS, PLACE, LEFT, LEFT2, RIGHT, RIGHT2, NOOK, GROUND, PLINTH, SLATS, GATE, LIGHTS, YARD, ARCHES, NICHE, UNDER, TERRACE, HANDRAIL, IVY, CLIMBER } from './roches-plan.js';

/** Kinds of the stone shader (index.js, src/world/walls/rockface.js): squared stone with rough faces in pale mortar, darker long courses, old stained render, stained concrete, washed concrete. */
export const ROCK = -2, COURSES = -3, OLD = -4, CONCRETE = -5, WASHED = -6;
const K = {
  tread: rgb('#b8af9d'), deep: rgb('#958d7d'), riser: rgb('#a29985'), slope: rgb('#aba291'), white: rgb('#dddacf'), conc: rgb('#a39d91'), top: rgb('#b8b5ad'), outer: rgb('#aaa8a2'), dark: rgb('#706e69'), pale: rgb('#b8b6b0'), soot: rgb('#7a7874'),
  cap: rgb('#8a8680'), block: rgb('#8f887a'), shadow: rgb('#3b3732'), render: rgb('#cdcbc2'), coping: rgb('#6c645b'), pier: rgb('#b7af9c'), plaster: rgb('#dcd8cc'), brown: rgb('#93806a'), light: rgb('#e6e2d0'), iron: rgb('#46453f'), rust: rgb('#6d4d3b'),
  steel: rgb('#8b8f90'), slat: rgb('#bcbfbc'), lamp: rgb('#c9ccca'), leaf: rgb('#4c6829'), shoot: rgb('#7d9a3f'),
};
const UP = [0, 1, 0], DOWN = [0, -1, 0], toS = (a, b) => LOWER.dir(b, 0, -a), toT = (c, d) => UPPER.dir(-c, 0, d), frameOf = (on) => (on === S ? LOWER : UPPER), dirOf = (on) => (on === S ? toS : toT);

/** Quad with a colour at each of its corners. */
function shaded(B, P, C, want) {
  const e = [0, 1, 2].map((i) => P[1][i] - P[0][i]), g = [0, 1, 2].map((i) => P[2][i] - P[0][i]), up = (e[1] * g[2] - e[2] * g[1]) * want[0] + (e[2] * g[0] - e[0] * g[2]) * want[1] + (e[0] * g[1] - e[1] * g[0]) * want[2] >= 0;
  for (const t of up ? [[0, 1, 2], [0, 2, 3]] : [[0, 2, 1], [0, 3, 2]]) { B.tri(P[t[0]], P[t[1]], P[t[2]], C[0]); const c = B.p.col, o = c.length - 9; t.forEach((q, i) => { for (let k = 0; k < 3; k++) c[o + 3 * i + k] = C[q][k]; }); }
}
/** Level floor over an outline in the axes `on`. */
function floor(B, on, p, y, col) { B.F = frameOf(on); const I = earcut(p.flat()); for (let i = 0; i < I.length; i += 3) B.otri(...[0, 1, 2].map((k) => on(...p[I[i + k]], y)), col, UP); }
const bar = (ctx, on, p, q, r, col) => rod(ctx, frameOf(on), ...[p, q].map(([s, w, y]) => (on === S ? [w, y, -s] : [-s, y, w])), r, col);

function flight({ B, near }, f) {
  const at = f.on, dir = dirOf(at), E = (s) => [along(f.edge, s, 1), along(f.edge, s, 2)], end = f.n - 1, back = dir(-1, 0), z = riser(f, end), top = f.y0 + f.n * f.rise; B.F = frameOf(at); B.use('stone'); B.pat = WASHED;
  const level = (s, t, u, v, y, c0, c1 = c0) => { const [p, q] = [E(s), E(t)], w = (e, k) => e[0] + (e[1] - e[0]) * k; shaded(B, [at(s, w(p, u), y), at(s, w(p, v), y), at(t, w(q, v), y), at(t, w(q, u), y)], [c0, c0, c1, c1], UP); };
  const upright = (s, y, h, col) => { const e = E(s); B.oquad(at(s, e[0], y), at(s, e[1], y), at(s, e[1], h), at(s, e[0], h), col, back); };
  level(z, z + BAND, 0, 1, top, K.white);
  if (!near) { const a = riser(f, 0), [p, q] = [E(a), E(z)]; B.oquad(at(a, p[0], f.y0 + f.rise / 2), at(a, p[1], f.y0 + f.rise / 2), at(z, q[1], top - f.rise / 2), at(z, q[0], top - f.rise / 2), K.slope, UP); return; }
  for (let i = 0; i <= end; i++) {
    const s = riser(f, i), h = f.y0 + (i + 1) * f.rise; upright(s, h - f.rise, h, i === end ? K.white : K.riser); if (i === end) break;
    const t = riser(f, i + 1), n = 2 * f.dashes + 1;
    if (i || !f.dashes) level(s, t, 0, 1, h, K.tread, K.deep); else for (let k = 0; k < n; k++) level(s, t, k / n, (k + 1) / n, h, k % 2 ? K.white : K.tread, k % 2 ? K.white : K.deep);
    if (f.blocks) stone(B, s, t + 0.02, h);
  }
}
/** End of a step of the upper flights: a block of stone over the masonry, with its shadow. */
function stone(B, s, t, h, deep = 0.15) { const was = B.pat; B.pat = CONCRETE; B.oquad(T(s, BLOCK, h - deep), T(t, BLOCK, h - deep), T(t, BLOCK, h), T(s, BLOCK, h), K.block, toT(0, 1)); B.oquad(T(s, FACE - 0.03, h - deep), T(t, FACE - 0.03, h - deep), T(t, BLOCK, h - deep), T(s, BLOCK, h - deep), K.shadow, DOWN); B.pat = was; }

/** A parapet: top, the face towards the steps down to `lo` under their line, the outer face down to the ground, its ends. */
function parapet({ B, near }, R, { ground, outer, pat, side, ends = [true, true], dirt = K.deep }) {
  B.F = LOWER; B.use('stone'); const out = side < 0 ? 1 : 2, inn = 3 - out, P = (r, k, y) => S(r[0], r[k], y), cut = near ? R.flatMap((r, i) => (i + 1 < R.length ? Array.from({ length: Math.max(1, Math.round((R[i + 1][0] - r[0]) / 2.2)) }, (_, k, L = Math.max(1, Math.round((R[i + 1][0] - r[0]) / 2.2))) => r.map((v, j) => v + ((R[i + 1][j] - v) * k) / L)) : [r])) : R;
  for (let i = 0; i + 1 < cut.length; i++) {
    const [p, q] = [cut[i], cut[i + 1]], lo = (r) => lowLine(r[0]) - 0.3, foot = near ? 0.75 : 0; B.pat = CONCRETE;
    B.oquad(P(p, inn, p[3]), P(q, inn, q[3]), P(q, out, q[3]), P(p, out, p[3]), K.top, UP);
    shaded(B, [P(p, inn, lo(p)), P(q, inn, lo(q)), P(q, inn, q[3]), P(p, inn, p[3])], [mix(K.conc, dirt, foot), mix(K.conc, dirt, foot), K.conc, K.conc], toS(0, -side));
    B.pat = pat; B.oquad(P(p, out, ground), P(q, out, ground), P(q, out, q[3]), P(p, out, p[3]), outer, toS(0, side));
  }
  B.pat = CONCRETE; for (const [k, r, s] of [[0, R[0], -1], [1, R.at(-1), 1]]) if (ends[k]) B.oquad(P(r, 1, ground), P(r, 2, ground), P(r, 2, r[3]), P(r, 1, r[3]), K.outer, toS(s, 0));
}

function lower(ctx) {
  const { B, near } = ctx; B.F = LOWER; B.use('stone'); B.pat = WASHED;
  B.oquad(S(-0.12, -1.92, 492.13), S(-0.12, 2, 492.13), S(0.17, 2, 492.13), S(0.17, -1.92, 492.13), K.outer, UP);
  parapet(ctx, LEFT, { ground: GROUND.passage, outer: K.dark, pat: COURSES, side: -1 }); parapet(ctx, LEFT2, { ground: GROUND.yard, outer: K.outer, pat: CONCRETE, side: -1 });
  parapet(ctx, RIGHT, { ground: GROUND.carPark, outer: K.outer, pat: CONCRETE, side: 1 }); parapet(ctx, RIGHT2, { ground: GROUND.carPark, outer: K.outer, pat: CONCRETE, side: 1, ends: [true, false] });
  // the first landing over the car park, the wall across its corner, the plinth beside it
  B.pat = CONCRETE; B.oquad(S(8.55, 1.85, GROUND.carPark), S(11.6, 1.85, GROUND.carPark), S(11.6, 1.85, 496.17), S(8.55, 1.85, 496.17), mix(K.outer, K.conc, 0.6), toS(0, 1));
  const R = NOOK.ring, m = [0, 1].map((k) => R.reduce((s, p) => s + p[k], 0) / R.length); floor(B, S, R, NOOK.top, K.top);
  R.forEach((p, i) => { const q = R[(i + 1) % R.length], n = [q[1] - p[1], p[0] - q[0]], s = n[0] * (p[0] - m[0]) + n[1] * (p[1] - m[1]) > 0 ? 1 : -1; B.oquad(S(...p, GROUND.carPark), S(...q, GROUND.carPark), S(...q, NOOK.top), S(...p, NOOK.top), K.conc, toS(n[0] * s, n[1] * s)); });
  { const { a, b, top } = PLINTH; box(B, LOWER, b[0], b[1], GROUND.carPark, top, -a[1], -a[0], K.outer, 'fbrt', K.top); }
  B.use('paint'); B.pat = 0; const [y0, y1] = SLATS.y, wide = (a0, a1, lo, hi, w = 0.02, col = K.slat) => box(B, LOWER, SLATS.b - w, SLATS.b + w, lo, hi, -a1, -a0, col, 'fblrtd');
  for (const [a0, a1] of SLATS.a) { wide(a0, a1, y0 - 0.02, y0 + 0.03); wide(a0, a1, y1 - 0.04, y1); if (near) for (let a = a0 + 0.02; a < a1 - SLATS.wide; a += SLATS.step) wide(a, a + SLATS.wide, y0, y1, 0.008); }
  wide(SLATS.a[1][1] + 0.01, SLATS.a[1][1] + 0.1, 496.17, y1 + 0.02, 0.02, K.lamp);
  if (!near) return;
  for (const [a, y] of LIGHTS) B.oquad(S(a - 0.17, -1.706, y - 0.19), S(a + 0.17, -1.706, y - 0.19), S(a + 0.17, -1.706, y + 0.19), S(a - 0.17, -1.706, y + 0.19), K.light, toS(0, 1));
  // handrail of flat steel on brackets
  for (const [R, a0, a1] of [[LEFT, 0.1, 14.35], [LEFT2, 15.56, 18.15]]) {
    const A = [a0, ...R.map((r) => r[0]).filter((a) => a > a0 && a < a1), a1], y = (a) => along(R, a, 3) - 0.12;
    for (let i = 0; i + 1 < A.length; i++) bar(ctx, S, [A[i], -1.615, y(A[i])], [A[i + 1], -1.615, y(A[i + 1])], 0.018, K.iron); for (let a = a0 + 0.3; a < a1; a += 1.8) bar(ctx, S, [a, -1.72, y(a) - 0.08], [a, -1.615, y(a) - 0.01], 0.01, K.iron);
  }
  const { a: [g0, g1], b, y: [lo, hi] } = GATE; for (const a of [g0 + 0.03, g1 - 0.03]) bar(ctx, S, [a, b, lo - 0.05], [a, b, hi], 0.02, K.rust); for (const y of [lo + 0.06, hi - 0.03]) bar(ctx, S, [g0, b, y], [g1, b, y], 0.014, K.rust); for (let i = 1; i < 8; i++) { const a = g0 + ((g1 - g0) * i) / 8; bar(ctx, S, [a, b, lo + 0.06], [a, b, hi - 0.03], 0.008, K.rust); }
}

function yard(ctx) {
  const { B, near } = ctx, Y = YARD, f = Y.face, front = toS(-1, 0), b0 = Y.from, b1 = Y.to; B.F = LOWER; B.use('stone'); B.pat = OLD;
  B.oquad(S(f(b0), b0, Y.y0), S(f(b1), b1, Y.y0), S(f(b1), b1, Y.y1), S(f(b0), b0, Y.y1), K.render, front);
  B.oquad(S(f(b1), b1, Y.y0), S(Y.house[0], Y.house[1], Y.y0), S(Y.house[0], Y.house[1], Y.y1), S(f(b1), b1, Y.y1), K.render, toS(0, 1));
  B.pat = CONCRETE; const lip = (p, q, n, m) => { const o = ([a, b], e, y) => S(a + n[0] * e, b + n[1] * e, y), face = toS(...n); B.oquad(o(p, Y.over, Y.y1), o(q, Y.over, Y.y1), o(q, Y.over, Y.coping), o(p, Y.over, Y.coping), K.coping, face); B.oquad(o(p, Y.over, Y.coping), o(q, Y.over, Y.coping), o(q, m, Y.coping), o(p, m, Y.coping), K.cap, UP); B.oquad(o(p, 0, Y.y1), o(q, 0, Y.y1), o(q, Y.over, Y.y1), o(p, Y.over, Y.y1), K.shadow, DOWN); };
  lip([f(b0), b0], [f(b1), b1], [-1, 0], -Y.thick); lip([f(b1), b1], Y.house, [0, 1], -Y.thick); B.oquad(S(f(b0) + Y.thick, b0, 497.5), S(f(b1) + Y.thick, b1, 497.5), S(f(b1) + Y.thick, b1, Y.coping), S(f(b0) + Y.thick, b0, Y.coping), K.cap, toS(1, 0));
  { const { b: [p, q], deep, top } = Y.buttress, a = f((p + q) / 2); B.pat = OLD; box(B, LOWER, p, q, Y.y0, top, -a, deep - a, K.pier, 'flr'); B.pat = CONCRETE; box(B, LOWER, p - 0.03, q, top, top + 0.09, -a, deep - a + 0.05, K.coping, 'flrtd'); }
  const at = (b) => f(b) + 0.12, col = K.rust;
  if (!near) { B.use('paint'); for (const y of Y.rails) B.oquad(S(at(b0), b0, y - 0.03), S(at(b1), b1, y - 0.03), S(at(b1), b1, y + 0.03), S(at(b0), b0, y + 0.03), col, front); return; }
  Y.rails.forEach((y, i) => { const g = [GATE.a[0], GATE.b, 498.2 + 0.37 * i]; bar(ctx, S, [at(b1), b1, y], [at(-2.35), -2.35, y], 0.018, col); bar(ctx, S, [at(-2.35), -2.35, y], g, 0.018, col); bar(ctx, S, [at(b1), b1, y], [Y.house[0] + 0.1, Y.house[1], y], 0.018, col); });
  for (const b of [...Y.posts, -2.35]) bar(ctx, S, [at(b), b, Y.coping], [at(b), b, Y.rails[2]], 0.018, col);
  bar(ctx, S, [f(Y.pipe.b) - 0.07, Y.pipe.b, Y.pipe.y[0]], [f(Y.pipe.b) - 0.07, Y.pipe.b, Y.pipe.y[1]], 0.036, K.steel);
}

/** The masonry under the upper flights with its two blind arches, the slab of the place at their head, handrail and bars. */
function upper(ctx) {
  const { B, near } = ctx, [, , , D, E] = FLIGHTS, front = toT(0, 1), top = [[UNDER.from, 499.12]];
  if (near) { for (const [f, y, d] of [[D, 502.6, 0.22], [E, PLACE.y, PLACE.deep]]) { for (let i = 0; i + 1 < f.n; i++) { const h = f.y0 + (i + 1) * f.rise - 0.15; top.push([riser(f, i), h], [riser(f, i + 1), h]); } const s = riser(f, f.n - 1), t = f === D ? riser(E, 0) : UNDER.to; top.push([s, y - d], [t, y - d]); } }
  else for (const [c, y] of [[0.97, 499.25], [7.26, 502.4], [8.84, 502.4], [15.13, 505.56], [UNDER.to, 505.56]]) top.push([c, y]);
  const outline = [[-UNDER.from, UNDER.y0], ...top.map(([c, y]) => [-c, y]), [-UNDER.to, UNDER.y0]], holes = ARCHES.map(({ c, spring }) => archOutline(-c[1], -c[0], UNDER.y0 + 0.05, spring, near ? 12 : 5));
  B.F = UPPER; B.use('stone'); B.pat = ROCK; wallWithHoles(B, UPPER, -UNDER.to, -UNDER.from, UNDER.y0, 506, FACE, near ? holes : [], mix(K.pale, K.dark, 0.18), { outline, depth: FACE - NICHE, revealCol: K.brown, back: (B, h, d) => { const was = B.pat; B.pat = OLD; planeFan(B, UPPER, h, d, K.plaster); B.pat = was; } });
  if (!near) { B.pat = OLD; for (const h of holes) planeFan(B, UPPER, h, FACE + 0.03, K.plaster); }
  else { B.pat = CONCRETE; for (const h of holes) bandAlong(B, UPPER, h.slice(2), -0.26, 0.012, K.brown, { c: FACE }); stone(B, riser(D, D.n - 1), riser(E, 0), 502.6, 0.22); }
  // the place: a slab over the yard
  { const { from: p, to: q, d, y, deep } = PLACE; B.pat = CONCRETE; B.oquad(T(p, d, y - deep), T(q, d, y - deep), T(q, d, y), T(p, d, y), K.outer, front); B.oquad(T(p, FACE - 0.05, y - deep), T(q, FACE - 0.05, y - deep), T(q, d, y - deep), T(p, d, y - deep), K.shadow, DOWN); for (const [c, s] of [[p, -1], [q, 1]]) B.oquad(T(c, FACE - 0.05, y - deep), T(c, d, y - deep), T(c, d, y), T(c, FACE - 0.05, y), K.outer, toT(s, 0)); }
  const H = HANDRAIL, P = H.path;
  for (let i = 0; i + 1 < P.length; i++) {
    const [p, q] = [P[i], P[i + 1]], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(L / H.step)), w = (k, e) => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n, p[2] + ((q[2] - p[2]) * k) / n + e];
    if (!near) { B.use('paint'); const f = (k, e) => T(w(k, e)[0], w(k, e)[1], w(k, e)[2]); for (const e of [H.h - 0.05, 0.5]) B.oquad(f(0, e), f(n, e), f(n, e + 0.05), f(0, e + 0.05), K.iron, front); continue; }
    bar(ctx, T, w(0, H.h - 0.022), w(n, H.h - 0.022), 0.02, K.iron); for (let k = i ? 1 : 0; k <= n; k++) bar(ctx, T, w(k, -0.1), w(k, H.h - 0.02), k % 8 ? 0.008 : 0.014, K.iron);
  }
}

/** How sooty the wall of the terrace is: white at the pier's edge and low down, dark under and over its ledge. */
const soot = (c, y) => (y > 506.25 ? 0.83 : Math.max(0, Math.min(1, (y - 502.4) / 3)) * (c < 1 ? 0.2 : c < 7 ? 0.85 : Math.max(0.3, 0.85 - (c - 7) * 0.12)));
function terrace(ctx) {
  const { B, near } = ctx, W = TERRACE, D = (c) => along(W.wall, c), cs = near ? [-0.4, 1, 2.5, 4, 5.5, 7, 8.5, 9.5, 10.5, 11.5, 12.5, 13.5, 14.4, W.end] : [-0.4, 7, 10.5, 13.5, W.end], ys = near ? [500.6, 502, 503.3, 504.4, 505.4] : [503], front = toT(0, 1);
  const col = (c, y) => mix(K.pale, K.soot, soot(c, y)), low = (c) => (c < 0.9 ? 499 : upLine(c) - 0.35), strip = (p, q, y0, y1, e0 = 0, e1 = e0, tone = col) => shaded(B, [T(p, D(p) + e0, y0[0]), T(q, D(q) + e0, y0[1]), T(q, D(q) + e1, y1[1]), T(p, D(p) + e1, y1[0])], [tone(p, y0[0]), tone(q, y0[1]), tone(q, y1[1]), tone(p, y1[0])], front);
  B.F = UPPER; B.use('stone');
  for (let i = 0; i + 1 < cs.length; i++) {
    const [p, q] = [cs[i], cs[i + 1]], [l0, l1, lo] = W.ledge, flat = (y, e0, e1, c, want) => B.oquad(T(p, D(p) + e0, y), T(q, D(q) + e0, y), T(q, D(q) + e1, y), T(p, D(p) + e1, y), c, want); B.pat = ROCK;
    let was = [low(p), low(q)]; for (const y of [...ys, l0]) { if (y < Math.max(...was) + 0.2) continue; strip(p, q, was, [y, y]); was = [y, y]; }
    strip(p, q, [l0, l0], [l1, l1], lo); strip(p, q, [l1, l1], [W.body, W.body]); B.pat = CONCRETE; flat(l0, 0, lo, K.shadow, DOWN); flat(l1, 0, lo, K.cap, UP);
    strip(p, q, [W.body, W.body], [W.top, W.top], W.over, W.over, () => K.cap); flat(W.body, 0, W.over, K.shadow, DOWN); B.oquad(T(p, D(p) + W.over, W.top), T(q, D(q) + W.over, W.top), T(q, W.back, W.top), T(p, W.back, W.top), K.cap, UP);
    B.oquad(T(p, W.back, 505.6), T(q, W.back, 505.6), T(q, W.back, W.top), T(p, W.back, W.top), K.cap, toT(0, -1));
  }
  B.pat = ROCK; B.oquad(T(W.end, D(W.end), 505.4), T(W.end, W.back, 505.4), T(W.end, W.back, W.top), T(W.end, D(W.end), W.top), mix(K.pale, K.soot, 0.5), toT(1, 0));
  const { d, top, step } = W.rail, a = -0.3, z = W.end - 0.1, n = Math.round((z - a) / step), at = (k) => a + ((z - a) * k) / n;
  if (!near) { B.use('paint'); for (const [y0, y1] of [[W.top + 0.12, W.top + 0.17], [top - 0.14, top - 0.08]]) B.oquad(T(a, d, y0), T(z, d, y0), T(z, d, y1), T(a, d, y1), K.iron, front); return; }
  for (const y of [W.top + 0.13, top - 0.1]) bar(ctx, T, [a, d, y], [z, d, y], 0.016, K.iron); for (let k = 0; k <= n; k++) bar(ctx, T, [at(k), d, W.top + (k % 15 ? 0.1 : 0)], [at(k), d, top], k % 15 ? 0.009 : 0.018, K.iron);
  bar(ctx, T, [9.29, 0, 506.28], [9.2, 0.42, 506.5], 0.022, K.iron); B.use('paint'); box(B, UPPER, -9.36, -9.06, 506.47, 506.6, 0.36, 0.98, K.lamp, 'fblrtd');   // the lamp over the steps
}

/** Ivy over the right parapet beside the pier: a cushion on its top, hanging down outside. */
function ivy({ B }) {
  const [a0, a1] = IVY.a, n = 10, R = RIGHT2, h = (i, j) => hash(i + 3, j * 7 + 1), rows = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = a0 + (a1 - a0) * t, y = along(R, a, 3), b = [along(R, a, 1), along(R, a, 2)], s = Math.sin(Math.PI * Math.min(1, Math.max(0, t * 1.04 - 0.02))) ** 0.45, foot = y - 0.35 - (y - 0.35 - IVY.y) * s * (0.72 + 0.28 * h(i, 9)), e = (j) => (0.6 + 0.8 * h(i, j)) * s;
    rows.push([[a, b[0] - 0.06, y - 0.12 - 0.15 * s * h(i, 1)], [a, b[0] - 0.02, y + 0.12 * e(2)], [a, (b[0] + b[1]) / 2 + 0.05, y + 0.02 + 0.26 * e(3)], [a, b[1] + 0.05 + 0.2 * e(4), y - 0.12], [a, b[1] + 0.05 + 0.3 * e(5), y - 0.45 - (y - 0.45 - foot) * 0.3], [a, b[1] + 0.04 + 0.22 * e(6), y - 0.45 - (y - 0.45 - foot) * 0.68], [a, b[1] + 0.02, foot]]);
  }
  leaves(B, rows.map((r) => r.map((p) => S(...p))), (i, j) => [rows[i][j][0], j * 0.42], (j) => (j < 1 ? toS(0, -1) : j < 3 ? UP : toS(0, 1)));
}
/** A plant that has climbed up the masonry over the yard: a low bush that narrows to a tip under the fifth step. */
function climber({ B }) {
  const { c: [c0, c1], tip, y: [y0, y1], out } = CLIMBER, n = 10, m = 8, h = (i, j) => hash(i * 5 + 11, j * 3 + 2);
  const at = (i, j) => { const t = i / n, w = ((1 - t) ** 0.55 * (0.7 + 0.5 * h(i, 7)) + 0.16) * (i === n ? 0.5 : 1), k = j / m, c = tip + ((k < 0.5 ? c0 - tip : c1 - tip) * Math.abs(2 * k - 1)) * w, e = j === 0 || j === m ? 0 : out * Math.sin(Math.PI * k) ** 0.5 * (0.25 + 1.0 * h(i, j)) * (1 - 0.5 * t); return [c, FACE + 0.01 + e, y0 + (y1 - y0) * (t + 0.05 * (h(i, j + 9) - 0.5) * (i > 0 && i < n))]; };
  const rows = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => at(i, j)));
  leaves(B, rows.map((r) => r.map((p) => T(...p))), (i, j) => [rows[i][j][0], rows[i][j][2]], () => toT(0, 1), K.shoot);
}
/** A cushion of leaves over a net of points V[i][j]; uv(i, j) in metres, out(j): which way it faces there. */
function leaves(B, V, uv, out, col = K.leaf) {
  const n = V.length - 1, m = V[0].length, N = V.map((r, i) => r.map((_, j) => { const p = V[Math.max(0, i - 1)][j], q = V[Math.min(n, i + 1)][j], u = V[i][Math.max(0, j - 1)], v = V[i][Math.min(m - 1, j + 1)], e = q.map((w, k) => w - p[k]), g = v.map((w, k) => w - u[k]), x = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], l = Math.hypot(...x) || 1, o = out(j), s = x[0] * o[0] + x[1] * o[1] + x[2] * o[2] < 0 ? -1 : 1; return x.map((w) => (w * s) / l); }));
  const was = [B.np, B.uvp]; B.use('leaves'); B.pat = 0; const key = new Map(); V.forEach((r, i) => r.forEach((p, j) => key.set(p, [N[i][j], uv(i, j)]))); B.np = (p) => key.get(p)[0]; B.uvp = (p) => key.get(p)[1];
  for (let i = 0; i < n; i++) for (let j = 0; j + 1 < m; j++) B.oquad(V[i][j], V[i + 1][j], V[i + 1][j + 1], V[i][j + 1], col, N[i][j]);
  [B.np, B.uvp] = was;
}

/** The whole place. lod: 'near' or 'far'. */
export function buildRoches(B, { lod = 'near' } = {}) {
  const ctx = { B, near: lod !== 'far' };
  for (const f of FLIGHTS) flight(ctx, f);
  B.use('stone'); B.pat = WASHED; for (const { on, y, p } of LANDINGS) floor(B, on, p, y, K.slope);
  lower(ctx); yard(ctx); upper(ctx); terrace(ctx); if (ctx.near) { ivy(ctx); climber(ctx); }
  B.use('stone'); B.pat = 0; B.F = null;
  return B;
}

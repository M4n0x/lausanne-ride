// Draws the north side of the museums' square, Plateforme 10 (arcades-plan.js: what is measured and what is guessed). Two models: `arcades` = the wall of smooth concrete under the avenue
// with its seven arches, the opening into the hill, the broad stairs, the front under them, the lift tower; `vaults` = the old rubble wall of the goods yard with fourteen glazed arches and the two low houses on it.
// Nothing else stands there: src/world/{walls,stairs,props} leave the place out. Lettering, posters and the signs of the shops are left out. Node-safe. Owner: hero-palud.
import earcut from 'earcut';
import { rgb, mix, scale, hash, box, wallWithHoles, planeFan, archOutline, rectOutline, bandAlong } from './geom.js';
import { rod } from './mercerie.js';
import { face, LOUVRE } from './facade.js';
import { ROCK, CONCRETE, WASHED, leaves } from './roches.js';
import * as P from './arcades-plan.js';

const { WEST, STAIR, FRONT, LINE, OLD, FACE, FOOT, FLOOR, FLIGHTS, STEPS, RISE, HEAD, STRIP, EAST, NORTH, INNER, NOSE, UNDER, OVER, SLANT, WALL, ARCH, VAULT, GLAZING, riser, line, nose, south } = P;
const K = {
  beige: rgb('#8a8070'), kerb: rgb('#b5ada0'),
  conc: rgb('#abaaa3'), joint: rgb('#75746f'), coping: rgb('#bdbbb4'), tread: rgb('#a89d88'), riser: rgb('#93886f'), end: rgb('#8a806a'), bar: rgb('#6e675c'), rail: rgb('#5a544b'), hand: rgb('#4c4a46'),
  reveal: rgb('#232428'), metal: rgb('#3c3d40'), beam: rgb('#4a4d52'), post: rgb('#3b3f42'), plinth: rgb('#414143'), dark: rgb('#22262a'), red: rgb('#a32c27'), porch: rgb('#a8302a'), teal: rgb('#5a7676'), green: rgb('#a6b5a5'), floor: rgb('#8f8e88'), black: rgb('#121218'), hole: rgb('#17181a'),
  louvre: rgb('#5f6874'), slit: rgb('#2b2f35'), boxes: rgb('#a9adb1'), side: rgb('#7d8791'), board: rgb('#d3d6d6'), plate: rgb('#868d92'), pilaster: rgb('#86888a'), door: rgb('#5b6068'),
  rubble: rgb('#928b7c'), ring: rgb('#8d8677'), block: rgb('#7f7b6e'), key: rgb('#9a9486'), crest: rgb('#746e62'), cap: rgb('#8a867a'), shade: rgb('#4b473f'), seam: rgb('#b3ad9f'), frame: rgb('#77736a'), glass: rgb('#1f292a'), pipe: rgb('#9a9c9b'),
  render: rgb('#6a6c63'), dim: rgb('#4c4e47'), fascia: rgb('#939596'), rim: rgb('#7d8387'), gravel: rgb('#8c897f'), paving: rgb('#5d5c5a'), sheet: rgb('#8b9197'), pillar: rgb('#737b83'), ribs: rgb('#656d78'), cream: rgb('#c3b795'), cloth: rgb('#4e595e'), pole: rgb('#3b3e41'), creeper: rgb('#4a5a20'), lime: rgb('#84a258'),
};
const UP = [0, 1, 0], DOWN = [0, -1, 0], BAR = { step: 0.12, wide: 0.011, deep: 0.05 }, SMOOTH = -1;

/** Face over four points [along, height, out of the wall] of the axes F; want: where it looks to, in the same axes. */
const quad = (B, F, p, col, want) => B.oquad(...p.map((q) => F(...q)), col, F.dir(...want));
/** Quad with a colour at each of its corners. */
function shaded(B, F, p, c, want) {
  const w = F.dir(...want), Q = p.map((q) => F(...q)), e = [0, 1, 2].map((i) => Q[1][i] - Q[0][i]), g = [0, 1, 2].map((i) => Q[2][i] - Q[0][i]), up = (e[1] * g[2] - e[2] * g[1]) * w[0] + (e[2] * g[0] - e[0] * g[2]) * w[1] + (e[0] * g[1] - e[1] * g[0]) * w[2] >= 0;
  for (const t of up ? [[0, 1, 2], [0, 2, 3]] : [[0, 2, 1], [0, 3, 2]]) { B.tri(Q[t[0]], Q[t[1]], Q[t[2]], c[0]); B.p.shade(c[t[0]], c[t[1]], c[t[2]]); }
}
/** Level floor over an outline [[along, out], …]. */
function floor(B, F, p, y, col) { const I = earcut(p.flat()); for (let i = 0; i < I.length; i += 3) B.otri(...[0, 1, 2].map((k) => F(p[I[i + k]][0], y, p[I[i + k]][1])), col, UP); }
/** Flat bar from a to b ([along, height]): from lo to hi over that line, from d0 to d1 out of the wall. */
function beam(B, F, a, b, lo, hi, d0, d1, col, sides = 'ftbd') {
  const p = (q, y, d) => [q[0], q[1] + y, d];
  if (sides.includes('f')) quad(B, F, [p(a, lo, d1), p(b, lo, d1), p(b, hi, d1), p(a, hi, d1)], col, [0, 0, 1]); if (sides.includes('b')) quad(B, F, [p(a, lo, d0), p(b, lo, d0), p(b, hi, d0), p(a, hi, d0)], col, [0, 0, -1]);
  if (sides.includes('t')) quad(B, F, [p(a, hi, d0), p(b, hi, d0), p(b, hi, d1), p(a, hi, d1)], col, UP); if (sides.includes('d')) quad(B, F, [p(a, lo, d0), p(b, lo, d0), p(b, lo, d1), p(a, lo, d1)], col, DOWN);
}
/** Railing of flat upright bars 12 cm apart (src/core/bars.js) at d out of the wall, along points [along, its foot, its top]. */
function railing({ B, near }, F, pts, d) {
  B.F = F;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]], lo = [a, b].map((p) => [p[0], p[1]]), hi = [a, b].map((p) => [p[0], p[2]]);
    if (near) { const was = B.uvp; B.use('bars'); B.pat = 1 + BAR.wide / BAR.step; B.uvp = (p) => [F.inv(p)[0] / BAR.step, BAR.deep / BAR.step]; quad(B, F, [[...lo[0], d], [...lo[1], d], [...hi[1], d], [...hi[0], d]], K.bar, [0, 0, 1]); B.uvp = was; }
    B.use('paint'); B.pat = 0; for (const [q, y0, y1] of [[hi, -0.012, 0.006], [lo, -0.01, 0.03]]) if (near) beam(B, F, ...q, y0, y1, d - 0.03, d + 0.03, K.rail); else beam(B, F, ...q, y0 - 0.02, y1 + 0.02, d, d, K.bar, 'f');
  }
  B.use('stone');
}
/** A joint of the formwork: a dark line 5 mm before the face, level or upright. */
const seam = (B, F, s0, s1, y0, y1, d = 0) => quad(B, F, [[s0, y0, d + 0.005], [s1, y0, d + 0.005], [s1, y1, d + 0.005], [s0, y1, d + 0.005]], K.joint, [0, 0, 1]);

// ---- the wall under the avenue
/** What fills an arch behind its reveal: dark metal over a beam, under it doors, glass and posts. */
function filling({ B }, k, h) {
  const m = P.MIDDLES[k], d = -ARCH.deep, r = ARCH.half, [b0, b1] = ARCH.beam, [p0, p1] = ARCH.pane, F = WEST, part = (mat, s0, s1, y0, y1, c, col) => { B.use(mat); B.pat = 0; quad(B, F, [[s0, y0, c], [s1, y0, c], [s1, y1, c], [s0, y1, c]], col, [0, 0, 1]); };
  B.F = F; B.use('paint'); B.pat = 0; planeFan(B, F, [[m - r, b1 - 0.02], [m + r, b1 - 0.02], ...h.slice(3, -1).filter((p) => p[1] > b1)], d, K.metal);
  beam(B, F, [m - r, b0], [m + r, b0], 0, b1 - b0, d, d + 0.1, K.beam, 'ftd');
  for (const [s, w] of [[m - r, 'fr'], [m + r - 0.075, 'fl']]) box(B, F, s, s + 0.075, FLOOR, b0, d, d + 0.08, K.post, w);
  for (const [a, b, kind] of P.FILLING[k]) {
    const s0 = m + a, s1 = m + b;
    if (kind === 'post') box(B, F, s0, s1, FLOOR, b0, d, d + 0.09, K.post, 'flr');
    else if (kind === 'door' || kind === 'red') { part('paint', s0, s1, FLOOR, 449.2, d + 0.02, K.red); part('paint', s0, s1, 449.2, b0, d + 0.02, K.post); if (kind === 'door') { const x = s1 - 0.12; rod({ B }, F, [x, 448.14, d + 0.07], [x - 0.13, 448.14, d + 0.07], 0.012, K.pipe); } }
    else if (kind === 'teal') { part('glass', s0, s1, p0, p1, d + 0.01, K.teal); part('paint', s0, s1, FLOOR, p0, d + 0.01, K.plinth); part('paint', s0, s1, p1, b0, d + 0.01, K.post); }
    else part('glass', s0, s1, FLOOR + 0.02, b0, d + 0.01, kind === 'green' ? K.green : K.dark);
  }
  if (k === 3) part('paint', m + 0.92, m + 1.7, FLOOR + 0.02, 448.55, d + 0.02, scale(K.red, 0.5));      // (the red hall behind its glass)
  B.use('stone');
}
function porch({ B, near }) {
  const { ring: [a, b, c, e], top, door: [s0, s1, y1] } = P.PORCH, F = WEST, d = b[1]; B.F = F; B.use('paint'); B.pat = 0;
  const side = (p, q, want) => quad(B, F, [[p[0], FOOT, p[1]], [q[0], FOOT, q[1]], [q[0], top, q[1]], [p[0], top, p[1]]], K.porch, want);
  side(a, b, [-1.7, 0, 1.07]); side(c, e, [1, 0, 0]); floor(B, F, [a, b, c, e], top, K.porch);
  if (!near) { side(b, c, [0, 0, 1]); quad(B, F, [[s0, FOOT, d + 0.03], [s1, FOOT, d + 0.03], [s1, y1, d + 0.03], [s0, y1, d + 0.03]], K.dark, [0, 0, 1]); return; }
  wallWithHoles(B, F, b[0], c[0], FOOT, top, d, [rectOutline(s0, s1, FLOOR, y1)], K.porch, { depth: 0 });
  // the way in: dark, with a glass door in the arch
  const back = -ARCH.deep + 0.06, tone = [K.metal, K.metal, K.hole, K.hole]; for (const [s, w] of [[s0, 1], [s1, -1]]) shaded(B, F, [[s, FLOOR, d], [s, y1, d], [s, y1, back], [s, FLOOR, back]], tone, [w, 0, 0]);
  shaded(B, F, [[s0, y1, d], [s1, y1, d], [s1, y1, back], [s0, y1, back]], tone, DOWN); shaded(B, F, [[s0, FLOOR + 0.012, d], [s1, FLOOR + 0.012, d], [s1, FLOOR + 0.012, back], [s0, FLOOR + 0.012, back]], [K.floor, K.floor, K.metal, K.metal], UP);
  B.use('glass'); quad(B, F, [[s0, FLOOR, back], [s1, FLOOR, back], [s1, y1, back], [s0, y1, back]], K.dark, [0, 0, 1]); B.use('paint'); for (const [s, w] of [[s0, 'fr'], [s1 - 0.07, 'fl']]) box(B, F, s, s + 0.07, FLOOR, y1, back, back + 0.05, K.post, w); box(B, F, s0, s1, y1 - 0.3, y1 - 0.24, back, back + 0.045, K.post, 'fd');
}
function west(ctx) {
  const { B, near } = ctx, F = WEST, W = WALL, r = ARCH.half, holes = P.MIDDLES.map((m) => archOutline(m - r, m + r, FLOOR, ARCH.spring, near ? 16 : 6)); B.F = F; B.use('stone'); B.pat = CONCRETE;
  wallWithHoles(B, F, W.from, W.to, FOOT, W.west, 0, near ? holes : [], K.conc, { depth: 0 });
  quad(B, F, [[W.from, W.west, 0], [W.to, W.west, 0], [W.to, W.west, -W.coping], [W.from, W.west, -W.coping]], K.coping, UP); quad(B, F, [[W.from, 454, -W.coping], [W.to, 454, -W.coping], [W.to, W.west, -W.coping], [W.from, W.west, -W.coping]], K.coping, [0, 0, -1]);
  if (near) {
    for (const [k, h] of holes.entries()) {
      B.F = F; B.use('paint'); B.pat = 0; h.forEach((p, i) => { const q = h[(i + 1) % h.length], n = [p[1] - q[1], q[0] - p[0]]; quad(B, F, [[...p, 0], [...q, 0], [...q, -ARCH.deep], [...p, -ARCH.deep]], i ? K.reveal : K.floor, [n[0], n[1], 0]); });
      filling(ctx, k, h);
    }
    B.F = F; B.use('stone'); B.pat = CONCRETE; seam(B, F, W.from, W.to, W.joint - 0.013, W.joint + 0.013);
  } else for (const [k, h] of holes.entries()) {
    B.F = F; B.use('paint'); B.pat = 0; planeFan(B, F, h, 0.03, K.reveal); const tone = [null, K.red, K.red, null, null, K.green, K.green][k];
    if (tone) quad(B, F, [[P.MIDDLES[k] - 1.2, FLOOR, 0.05], [P.MIDDLES[k] + 1.2, FLOOR, 0.05], [P.MIDDLES[k] + 1.2, 449.2, 0.05], [P.MIDDLES[k] - 1.2, 449.2, 0.05]], scale(tone, 0.6), [0, 0, 1]);
  }
  porch(ctx); railing(ctx, F, [[W.from, W.west + 0.05, 455.45], [W.to, W.west + 0.05, 455.45]], -W.rail);
}
/** The wall along the opening and the stairs. */
function along(ctx) {
  const { B, near } = ctx, F = STAIR, W = WALL, M = P.MOUTH, T = W.top, d = NORTH; B.F = F; B.use('stone'); B.pat = CONCRETE;
  const outline = [[W.corner, FOOT], ...(near ? [[M.u[0], FOOT], [M.u[0], M.lintel], [M.u[1], M.lintel], [M.u[1], FOOT]] : []), [W.end, FOOT], ...T.slice().reverse()]; wallWithHoles(B, F, W.corner, W.end, FOOT, W.west, d, [], K.conc, { outline, depth: 0 });
  for (let i = 0; i + 1 < T.length; i++) { const [a, b] = [T[i], T[i + 1]]; quad(B, F, [[...a, d], [...b, d], [...b, d - W.coping], [...a, d - W.coping]], K.coping, UP); quad(B, F, [[a[0], 454, d - W.coping], [b[0], 454, d - W.coping], [...b, d - W.coping], [...a, d - W.coping]], K.coping, [0, 0, -1]); }
  railing(ctx, F, [[W.corner, P.wallTop(W.corner) + 0.05, P.RAIL.wall[0][1]], [6, P.wallTop(6) + 0.05, 455.6], [W.end, P.wallTop(W.end) + 0.05, P.RAIL.wall[1][1]]], d - W.rail);
  if (!near) { B.F = F; B.use('paint'); quad(B, F, [[M.u[0], FOOT, d + 0.03], [M.u[1], FOOT, d + 0.03], [M.u[1], M.lintel, d + 0.03], [M.u[0], M.lintel, d + 0.03]], K.hole, [0, 0, 1]); B.use('stone'); return; }
  B.F = F; B.use('stone'); B.pat = CONCRETE; seam(B, F, W.corner, W.end, W.joint - 0.013, W.joint + 0.013, d);
  const { hand } = K, H = P.HAND, R = [[H.from, 447.17], ...FLIGHTS.flatMap((f) => [[f.at, f.y], [f.at + STEPS * P.RUN, f.y + STEPS * RISE]])]; R[R.length - 1] = [H.to, line(H.to)];
  for (let i = 0; i + 1 < R.length; i++) rod(ctx, F, [R[i][0], R[i][1] + H.over, H.d], [R[i + 1][0], R[i + 1][1] + H.over, H.d], 0.021, hand); for (let u = 0.7; u < 18.6; u += 1.62) { const y = line(u) + H.over; rod(ctx, F, [u, y - 0.07, d], [u, y - 0.01, H.d], 0.009, hand); }
}
/** Behind the railing of the opening: a hall in the dark, steps that go down along its right side. */
function mouth(ctx) {
  const { B } = ctx, F = STAIR, { u: [u0, u1], y, lintel: h, back, steps, rail, top } = P.MOUTH, d = NORTH, w = -1.3, D = [d, -6, -8, back], t = [0.8, 0.42, 0.16, 0.05], c = (k, col = K.conc) => scale(col, t[k]), low = y - steps * 0.17; B.F = F; B.use('stone'); B.pat = SMOOTH;
  for (let i = 0; i < 3; i++) {
    const [a, b] = [D[i], D[i + 1]]; shaded(B, F, [[u1, low, a], [u1, low, b], [u1, h, b], [u1, h, a]], [c(i), c(i + 1), c(i + 1), c(i)], [-1, 0, 0]); shaded(B, F, [[u0, low, a], [u0, low, b], [u0, h, b], [u0, h, a]], [c(i), c(i + 1), c(i + 1), c(i)], [1, 0, 0]);
    shaded(B, F, [[u0, h, a], [u1, h, a], [u1, h, b], [u0, h, b]], [c(i), c(i), c(i + 1), c(i + 1)].map((v) => scale(v, 0.4)), DOWN); shaded(B, F, [[u0, y, a], [w, y, a], [w, y, b], [u0, y, b]], [c(i, K.floor), c(i, K.floor), c(i + 1, K.floor), c(i + 1, K.floor)], UP);
  }
  quad(B, F, [[u0, low, back], [u1, low, back], [u1, h, back], [u0, h, back]], K.hole, [0, 0, 1]); quad(B, F, [[u0, FOOT, d], [u1, FOOT, d], [u1, y, d], [u0, y, d]], K.conc, [0, 0, 1]); quad(B, F, [[w, y, d], [u1, y, d], [u1, y, d - 0.35], [w, y, d - 0.35]], scale(K.floor, 0.75), UP);
  shaded(B, F, [[w, low, d - 0.35], [w, low, back], [w, y, back], [w, y, d - 0.35]], [c(1), c(3), c(3), c(1)], [1, 0, 0]);
  for (let i = 0; i < steps; i++) { const v = d - 0.35 - i * 0.3, k = scale(K.floor, 0.6 * (1 - i / steps) ** 1.5 + 0.03); quad(B, F, [[w, y - (i + 1) * 0.17, v], [u1, y - (i + 1) * 0.17, v], [u1, y - i * 0.17, v], [w, y - i * 0.17, v]], scale(k, 0.7), [0, 0, -1]); quad(B, F, [[w, y - (i + 1) * 0.17, v], [u1, y - (i + 1) * 0.17, v], [u1, y - (i + 1) * 0.17, v - 0.3], [w, y - (i + 1) * 0.17, v - 0.3]], k, UP); }
  railing(ctx, F, [[u0, y + 0.06, top], [u1, y + 0.06, top]], rail); const hand = [[u1 - 0.07, y + 0.95, rail - 0.1], [u1 - 0.07, y + 0.95 - 0.17 * steps, d - 0.35 - 0.3 * steps]]; rod(ctx, F, ...hand, 0.02, K.hand); B.use('stone');
}

// ---- the stairs
function stairs(ctx) {
  const { B, near } = ctx, F = STAIR, last = STEPS - 1, edge = (f, u) => (f.inner ? INNER : south(u)); B.F = F; B.use('stone'); B.pat = WASHED;
  for (const f of FLIGHTS) {
    const strip = (u, v, y0, y1, col) => quad(B, F, [[u, y0, NORTH], [u, y0, edge(f, u)], [v, y1, edge(f, v)], [v, y1, NORTH]], col, y0 === y1 || !near ? UP : [-1, 0, 0]);
    if (!near) { strip(riser(f, 0), riser(f, last), f.y + RISE / 2, f.y + STEPS * RISE, mix(K.tread, K.riser, 0.3)); continue; }
    for (let i = 0; i < STEPS; i++) { const u = riser(f, i), y = f.y + i * RISE; strip(u, u, y, y + RISE, K.riser); if (i < last) strip(u, riser(f, i + 1), y + RISE, y + RISE, K.tread); }
  }
  const flat = (p, y) => floor(B, F, p, y, K.tread), from = (i) => riser(FLIGHTS[i], last), to = (i) => riser(FLIGHTS[i], 0);
  for (let i = 0; i < 3; i++) flat([[from(i), NORTH], [to(i + 1), NORTH], [to(i + 1), south(to(i + 1))], [from(i), south(from(i))]], FLIGHTS[i + 1].y);
  flat([[from(3), NORTH], [to(4), NORTH], [to(4), INNER], [EAST, INNER], [EAST, south(EAST)], [from(3), south(from(3))]], STRIP); flat([[from(4), NORTH], [EAST, NORTH], [EAST, INNER], [from(4), INNER]], HEAD);
  // slabs 1.35 m wide on both
  if (near) for (const [a, b, v0, v1, y] of [[to(4) + 0.4, EAST - 0.4, INNER, null, STRIP], [from(4) + 1.1, P.TOWER.r[0], NORTH, INNER, HEAD]]) for (let u = a; u < b; u += 1.35) { const p = (x, v) => [x, y + 0.004, v ?? south(x)]; quad(B, F, [p(u, v0), p(u, v1), p(u + 0.016, v1), p(u + 0.016, v0)], K.end, UP); }
  // edges of the place at the head towards the street and the bank beside it; the low wall across the end of the strip (guessed)
  B.pat = CONCRETE; quad(B, F, [[WALL.end, 454, NORTH], [EAST, 454, NORTH], [EAST, HEAD, NORTH], [WALL.end, HEAD, NORTH]], K.conc, [0, 0, -1]); quad(B, F, [[EAST, 453.3, NORTH], [EAST, 453.3, INNER], [EAST, HEAD, INNER], [EAST, HEAD, NORTH]], K.conc, [1, 0, 0]);
  box(B, F, EAST - 0.2, EAST, STRIP - 0.3, 454.3, INNER, south(EAST) - 0.05, K.conc, near ? 'fblrt' : 'lr', K.coping);
}
/** The ends of the steps over the edge of the concrete, and the concrete under the last flight. */
function ends(ctx) {
  const { B, near } = ctx; B.use('stone');
  const teeth = (F, d, list, s) => { B.F = F; B.pat = WASHED; for (const [u, v, y] of list) quad(B, F, [[s(u), nose(u) - UNDER - 0.01, d], [s(v), nose(v) - UNDER - 0.01, d], [s(v), y, d], [s(u), y, d]], K.end, [0, 0, 1]); }, row = (f) => Array.from({ length: STEPS - 1 }, (_, i) => [riser(f, i), riser(f, i + 1), f.y + (i + 1) * RISE]);
  if (near) { teeth(FRONT, -0.012, [...FLIGHTS.slice(0, 4).flatMap(row), ...[0, 1, 2].map((i) => [riser(FLIGHTS[i], 8), riser(FLIGHTS[i + 1], 0), FLIGHTS[i + 1].y]), [riser(FLIGHTS[3], 8), 15.9, STRIP]], (u) => u / SLANT); teeth(STAIR, INNER - 0.012, [...row(FLIGHTS[4]), [riser(FLIGHTS[4], 8), EAST, HEAD]], (u) => u); }
  B.F = FRONT; B.pat = WASHED; quad(B, FRONT, [[15.9 / SLANT, STRIP - UNDER - 0.01, -0.012], [EAST / SLANT, STRIP - UNDER - 0.01, -0.012], [EAST / SLANT, STRIP, -0.012], [15.9 / SLANT, STRIP, -0.012]], K.end, [0, 0, 1]);
  B.F = STAIR; B.pat = CONCRETE; const top = near ? [[EAST, HEAD - UNDER], [NOSE[9][0], HEAD - UNDER], [NOSE[8][0] + 0.31, nose(NOSE[8][0] + 0.31) - UNDER]] : [[EAST, HEAD], [NOSE[9][0], HEAD], [NOSE[8][0] + 0.31, nose(NOSE[8][0] + 0.31) - 0.1]], foot = STRIP - 0.05;
  wallWithHoles(B, STAIR, 0, 0, 0, 0, INNER, [], K.conc, { outline: [[top[2][0], foot], [EAST, foot], ...top], depth: 0 });
}
/** The front under the stairs with doors, letter boxes and lift. */
function front(ctx) {
  const { B, near } = ctx, F = FRONT, D = P.DOORS, L = P.LIFT, X = P.BOXES, C = P.CANOPY, end = EAST / SLANT, under = near ? UNDER : 0.08, plate = (s0, s1, y0, y1, c, col, mat = 'paint') => { B.use(mat); B.pat = 0; quad(B, F, [[s0, y0, c], [s1, y0, c], [s1, y1, c], [s0, y1, c]], col, [0, 0, 1]); B.use('stone'); };
  const doors = rectOutline(D.s[0], D.s.at(-1), D.y[0], D.y[2]), lift = rectOutline(...L.s, D.y[0], L.top), top = NOSE.slice(0, 8).map(([u, y]) => [u / SLANT, y - under]); B.F = F; B.use('stone'); B.pat = CONCRETE;
  wallWithHoles(B, F, 0, 0, 0, 0, 0, near ? [doors, lift] : [], K.conc, { outline: [[top[0][0], FOOT], [end, FOOT], [end, STRIP - under], ...top.reverse()], depth: 0 });
  box(B, F, P.PILASTER[0], P.PILASTER[1], FOOT, P.PILASTER[2], -0.35, 0.03, K.pilaster, near ? 'flrt' : 'ft', K.cap);
  B.use('paint'); B.pat = 0; box(B, F, X.s[0], X.s[1], X.y[0], X.y[1], 0, X.out, K.side, near ? 'flrtd' : 'flt', K.boxes); box(B, F, X.s[1], X.s[2], FOOT, X.y[1], 0, X.out, K.side, 'flrt', K.boxes); box(B, F, ...C.s, ...C.y, 0, C.out, K.door, near ? 'flrtd' : 'ft'); B.use('stone');
  const N = NOSE.slice(0, 8).map(([u, y]) => [u / SLANT, y - UNDER, y + OVER]); railing(ctx, F, [...N, [end, STRIP - UNDER, P.RAIL.strip]], 0.02);
  { const [a, b] = [NOSE[8], NOSE[9]]; railing(ctx, STAIR, [[a[0], a[1] - UNDER, a[1] + OVER], [b[0], b[1] - UNDER, b[1] + OVER + 0.1], [19.2, HEAD - UNDER, P.RAIL.head], [26.3, HEAD - UNDER, P.RAIL.head]], INNER + 0.02); }
  if (!near) { plate(D.s[0], D.s.at(-1), D.y[0], D.y[2], 0.03, K.louvre); plate(...L.s, D.y[0], L.top, 0.03, K.black); return; }
  // frame, then the leaves with their slats before a dark ground
  B.F = F; const reveal = (h, d, col) => h.forEach((p, i) => { const q = h[(i + 1) % 4], n = [p[1] - q[1], q[0] - p[0]]; quad(B, F, [[...p, 0], [...q, 0], [...q, -d], [...p, -d]], col, [n[0], n[1], 0]); }); B.pat = SMOOTH; reveal(doors, 0.08, K.slit); B.use('paint'); reveal(lift, L.deep, K.black); B.use('stone');
  plate(D.s[0], D.s.at(-1), D.y[0], D.y[2], -0.08, K.slit); plate(...L.s, D.y[0], L.top, -L.deep, K.black); for (let i = 0; i + 1 < D.s.length; i++) for (const [y0, y1] of [[D.y[0] + 0.03, D.y[1] - 0.012], [D.y[1] + 0.012, D.y[2] - 0.02]]) face(ctx, F, D.s[i] + 0.012, D.s[i + 1] - 0.012, y0, y1, -0.05, K.louvre, LOUVRE, (u, y) => [0.75, y * 4]);
  const w = (X.s[1] - X.s[0]) / X.cols, h = (X.y[1] - X.y[0]) / X.rows; for (let i = 0; i < X.cols; i++) for (let j = 0; j < X.rows; j++) plate(X.s[0] + i * w + 0.008, X.s[0] + (i + 1) * w - 0.008, X.y[0] + j * h + 0.008, X.y[0] + (j + 1) * h - 0.008, X.out + 0.006, scale(K.boxes, 0.94 + 0.1 * hash(i, j, 5)));
  B.use('paint'); box(B, F, X.s[0], X.s[0] + X.leg, FOOT, X.y[0], 0, X.out, K.side, 'flr'); P.SIGNS.forEach(([a, b, y0, y1], i) => box(B, F, a, b, y0, y1, 0, 0.02, i ? K.plate : K.board, 'flrtd')); B.use('stone'); B.pat = CONCRETE;
  seam(B, F, 8.35, P.PILASTER[0], P.JOINTS.level - 0.012, P.JOINTS.level + 0.012); seam(B, F, P.JOINTS.upright - 0.012, P.JOINTS.upright + 0.012, D.y[2], STRIP - UNDER);
}
function tower({ B, near }) {
  const { r: [a, b, c, d], top, roof, thick: t, head: [u0, u1, n, y] } = P.TOWER, F = STAIR; B.F = F; B.use('stone'); B.pat = CONCRETE;
  if (!near) box(B, F, a, b, STRIP, top, c, d, K.conc, 'fblrt');
  else {
    box(B, F, a, b, STRIP, top, c, d, K.conc, 'fblr'); box(B, F, a, b, 0, top, c, c + t, K.coping, 't'); box(B, F, a, b, 0, top, d - t, d, K.coping, 't'); box(B, F, a, a + t, 0, top, c + t, d - t, K.coping, 't'); box(B, F, b - t, b, 0, top, c + t, d - t, K.coping, 't');
    const [p, q, v, w] = [a + t, b - t, c + t, d - t]; quad(B, F, [[p, roof, v], [q, roof, v], [q, roof, w], [p, roof, w]], K.joint, UP); for (const [x, s] of [[p, 1], [q, -1]]) quad(B, F, [[x, roof, v], [x, roof, w], [x, top, w], [x, top, v]], K.conc, [s, 0, 0]); for (const [x, s] of [[v, 1], [w, -1]]) quad(B, F, [[p, roof, x], [q, roof, x], [q, top, x], [p, top, x]], K.conc, [0, 0, s]);
  }
  box(B, F, u0, u1, 453.9, y, n, c, K.conc, 'blrt', K.coping);
  if (near) { B.use('paint'); B.pat = 0; const m = (u0 + u1) / 2; quad(B, F, [[m - 0.65, HEAD - 0.02, n - 0.012], [m + 0.65, HEAD - 0.02, n - 0.012], [m + 0.65, 456.8, n - 0.012], [m - 0.65, 456.8, n - 0.012]], K.door, [0, 0, -1]); quad(B, F, [[m - 0.008, HEAD - 0.02, n - 0.02], [m + 0.008, HEAD - 0.02, n - 0.02], [m + 0.008, 456.8, n - 0.02], [m - 0.008, 456.8, n - 0.02]], K.slit, [0, 0, -1]); B.use('stone'); }
}
/** The wall under the avenue, the opening, the stairs with their front, the lift tower. lod: 'near' or 'far'. */
export function buildArcades(B, { lod = 'near' } = {}) {
  const ctx = { B, near: lod !== 'far' }; west(ctx); along(ctx); if (ctx.near) mouth(ctx); stairs(ctx); ends(ctx); front(ctx); tower(ctx);
  B.use('stone'); B.pat = 0; B.F = null; return B;
}

// ---- the old wall of the goods yard
const V = VAULT, old = (B, fn, p, col, want) => B.oquad(...p.map((q) => fn(...q)), col, LINE.dir(...want));
/** Arch from its left foot over the crown to its right foot, `half` wide to either side of m; its head part of a circle of radius r round height y. */
const arch = (m, half, r, y, foot, n) => { const a = Math.asin(half / r); return [[m - half, foot], ...Array.from({ length: n + 1 }, (_, i) => { const t = -a + (2 * a * i) / n; return [m + r * Math.sin(t), y + r * Math.cos(t)]; }), [m + half, foot]]; };
/** One arch of it with the wall to the middle of the pier on either side. */
function vault({ B, near }, k, s0, s1) {
  const m = P.vaultAt(k), foot = near ? 446.95 : FOOT, A = arch(m, V.half, V.r, V.y, foot, near ? 10 : 6), Y = P.LEDGE.y[0]; B.F = LINE; B.use('stone'); B.pat = ROCK;
  if (!near) { B.use('glass'); B.pat = 0; planeFan(B, FACE, A, 0.03, K.glass); B.use('stone'); return; }
  wallWithHoles(B, FACE, 0, 0, 0, 0, 0, [], K.rubble, { outline: [[s0, foot], ...A, [s1, foot], [s1, Y], [s0, Y]].reverse(), depth: 0 });
  // the side of the opening, a pale seam between stones and steel, frame and panes
  const G = GLAZING, I = arch(m, G.half, G.r, G.y, foot, 10); B.pat = SMOOTH;
  for (let i = 0; i + 1 < A.length; i++) { const [p, q] = [A[i], A[i + 1]], n = [q[1] - p[1], p[0] - q[0]], b = 0.03; B.oquad(FACE(...p), FACE(...q), OLD(...q, b), OLD(...p, b), i && i < A.length - 2 ? K.shade : mix(K.shade, K.ring, 0.45), LINE.dir(n[0], n[1], 0)); old(B, OLD, [[...p, b], [...q, b], [...I[i + 1], b], [...I[i], b]], K.seam, [0, 0, 1]); }
  B.use('paint'); B.pat = 0; bandAlong(B, Object.assign((s, y, c) => OLD(s, y, c), { dir: LINE.dir }), I, -G.wide, G.deep, K.frame);
  const pane = (a, b, y0, y1) => { const curve = y1 ? [[b, y1], [a, y1]] : [b, (a + b) / 2, a].flatMap((x, i, L) => (i < 2 ? [x, (x + L[i + 1]) / 2] : [x])).map((x) => [x, G.y + Math.sqrt(G.r ** 2 - (x - m) ** 2)]); B.use('glass'); B.pat = 0; planeFan(B, OLD, [[a, y0], [b, y0], ...curve], 0, K.glass); }, p = G.post, w = G.wide / 2, [b0, b1] = G.beam;
  for (const [a, b] of [[m - 1.975, m - p - 0.01], [m - p + 0.01, m + p - 0.01], [m + p + 0.01, m + 1.975]]) { pane(a, b, G.sill - 0.05, b0 + 0.02); pane(a, b, b1 - 0.02); }
  B.use('paint'); B.pat = 0; const steel = (a, b, y0, y1, sides, d = G.deep) => box(B, OLD, a, b, y0, y1, 0, d, K.frame, sides); for (const x of [m - p, m + p]) steel(x - w, x + w, foot, G.y + Math.sqrt(G.r ** 2 - p * p) - 0.05, 'flr', G.deep + 0.01); steel(m - G.half, m + G.half, b0, b1, 'ftd', G.deep - 0.01); steel(m - G.half, m + G.half, foot, G.sill, 'ft', G.deep - 0.01);
  for (const x of [m - p + w, m + p - w - 0.05]) steel(x, x + 0.05, G.sill, b0, 'flr', 0.045); if (k === 0) steel(m - p + w, m + p - w, 450.58, 450.76, 'f', 0.02);      // (the first one has a panel in its head)
  // stones of the arch, the key, the blocks it stands on
  const n = 13, a = Math.asin(V.half / V.r), up = (t, r, c) => FACE(m + r * Math.sin(t), V.y + r * Math.cos(t), c); B.use('stone'); B.pat = CONCRETE;
  for (let i = 0; i < n; i++) { if (i === 6) continue; const t = [i, i + 1].map((j) => -a + (2 * a * j) / n), g = 0.006, r = V.r + 0.36 + 0.1 * hash(k, i, 3), c = 0.018, tone = scale(mix(K.ring, K.block, hash(k, i, 1)), 0.86 + 0.24 * hash(k, i, 2)); B.oquad(up(t[0] + g, V.r, c), up(t[1] - g, V.r, c), up(t[1] - g, r, c), up(t[0] + g, r, c), tone, LINE.dir(0, 0, 1)); }
  { const { half: h, up: u, out } = P.KEY, y0 = V.y + V.r - 0.03, y1 = y0 + u, F = (s, y, c) => FACE(s, y, c); box(B, F, m - h, m + h, y0, y1, 0, out, K.key, 'flrtd'); }
}
/** The dressed blocks on a pier, from the opening on its left to the one on its right (s0, s1). */
const block = (B, s0, s1, seed) => { const [y0, y1] = P.BLOCK.y, { out } = P.BLOCK, c = scale(K.block, 0.9 + 0.25 * hash(seed, 7)); B.F = LINE; B.use('stone'); B.pat = CONCRETE; for (const [p, want] of [[[[s0, y0, 'f'], [s1, y0, 'f'], [s1, y1, 'f'], [s0, y1, 'f']], [0, 0, 1]], [[[s0, y1, 'b'], [s1, y1, 'b'], [s1, y1, 'f'], [s0, y1, 'f']], UP], [[[s0, y0, 'b'], [s1, y0, 'b'], [s1, y0, 'f'], [s0, y0, 'f']], DOWN], [[[s0, y0, 'b'], [s0, y0, 'f'], [s0, y1, 'f'], [s0, y1, 'b']], [-1, 0, 0]], [[[s1, y0, 'b'], [s1, y0, 'f'], [s1, y1, 'f'], [s1, y1, 'b']], [1, 0, 0]]]) B.oquad(...p.map(([s, y, e]) => (e === 'f' ? FACE(s, y, out) : OLD(s, y, 0.035))), c, LINE.dir(...want)); };

/** The two low houses on the wall and the court between them (LOWS). */
function lows(ctx) {
  const { B, near } = ctx, L = P.LOWS, F = LINE, use = (m, pat = 0) => { B.F = F; B.use(m); B.pat = pat; }, up = (s0, s1, y0, y1, c, col) => quad(B, F, [[s0, y0, c], [s1, y0, c], [s1, y1, c], [s0, y1, c]], col, [0, 0, 1]);
  const side = (s, c0, c1, y0, y1, w, col) => quad(B, F, [[s, y0, c0], [s, y0, c1], [s, y1, c1], [s, y1, c0]], col, [w, 0, 0]), level = (s0, s1, c0, c1, y, col, d = UP) => quad(B, F, [[s0, y, c0], [s1, y, c0], [s1, y, c1], [s0, y, c1]], col, d);
  L.houses.forEach((h, i) => {
    const [a, b] = h.s, [o, p] = h.open, [r0, r1] = h.roof, c = h.c, [k, back] = h.corner ?? [b, 0], g = c - L.panes, e = L.edge, far = Math.min(P.behind(a), P.behind(b)), t = 0.09, y0 = P.crest((a + b) / 2) - 0.1;
    // piers and lintel, the walls at the ends
    use('stone', CONCRETE); up(a, o, y0, L.head, c, K.render); if (k > p + 0.2) up(p, k, y0, L.head, c, K.render); up(a, k, L.head, L.eave, c, K.render); if (k < b) { up(k, b, y0 - 0.3, L.eave, c - back, K.render); side(k, c - back, c, y0 - 0.3, L.eave, 1, K.render); }
    side(a, far, c, i ? L.court.y - 0.05 : L.foot, L.eave, -1, K.render); side(b, far, c - back, i ? L.foot : L.court.y - 0.05, L.eave, 1, i ? K.render : K.sheet);
    // the opening: its sides, panes and posts
    if (near) { B.pat = SMOOTH; level(o, p, g, c, L.head, K.shade, DOWN); side(o, g, c, y0, L.head, 1, K.dim); if (k > p + 0.2) side(p, g, c, y0, L.head, -1, K.dim); }
    use('glass', near ? 1 : 0); up(o, p, y0, L.head, near ? g : c + 0.01, K.glass); use('paint');
    if (near) for (let j = i ? 0 : 1; j <= 4; j++) { const s = Math.min(p - 0.05, o + ((p - o) * j) / 4), d = j === 4 && !i ? c : g + 0.2; box(B, F, s - 0.05, s + 0.05, y0, L.head, g, d, K.pillar, 'flr'); }
    // the edge of the roof: pale sheet metal over a shadow, gravel behind it, the terrace
    const parts = k < b ? [[r0, k, h.out], [k, r1, h.out - back]] : [[r0, r1, h.out]], c1 = parts.at(-1)[2]; for (const [s0, s1, d] of parts) { up(s0, s1, L.eave, L.top, d, K.rim); if (near) { level(s0, s1, d - t, d, L.top, K.rim); level(s0, s1, c - back, d, L.eave, K.shade, DOWN); } } if (k < b) side(k, c1, h.out, L.eave, L.top, 1, K.fascia);
    for (const [s, q, w] of [[r0, a, -1], [r1, b, 1]]) { side(s, far, w < 0 ? h.out : c1, L.eave, L.top, w, K.rim); if (near) { level(Math.min(s, q), Math.max(s, q), far, c - back, L.eave, K.shade, DOWN); level(Math.min(s, s - w * t), Math.max(s, s - w * t), far, (w < 0 ? h.out : c1) - t, L.top, K.rim); } }
    use('stone', near ? CONCRETE : 0); if (near) { level(r0 + t, r1 - t, c1 - e, c1 - t, L.roof, K.gravel); if (k < b) level(r0 + t, k, c1 - t, h.out - t, L.roof, K.gravel); level(r0 + t, r0 + e, far, c1 - e, L.roof, K.gravel); level(r1 - e, r1 - t, far, c1 - e, L.roof, K.gravel); level(r0 + e, r1 - e, far, c1 - e, L.roof, K.paving); } else level(r0, r1, far, h.out, L.roof, K.gravel);
  });
  // the court between them
  const { court: C, windows: W, rail: R } = L, [w0, w1] = [L.houses[0].s[1], L.houses[1].s[0]]; use('stone', SMOOTH);
  level(w0, w1, P.behind(w0), 0, C.y, K.paving); if (!near) { use('glass'); level(w0, w1, P.behind(w0), C.beam[1], C.glass, K.glass); terraceWest(ctx); return; }
  { const [s0, s1, y] = C.wall, [c0, c1, b0, b1] = C.beam, z = P.behind(s0); use('stone', SMOOTH); box(B, F, s0, s1, C.y, y, c0, -0.12, K.board, 'flrt'); use('paint');
    // the glass roof over its rear half: white frame, glazed front; the awning over the eastern half
    box(B, F, w0, w1, b0, b1, c0, c1, K.fascia, 'fbtd'); for (const s of [w0 + 0.05, s0 + 0.05, w1 - 0.05]) box(B, F, s - 0.04, s + 0.04, C.glass - 0.08, b1 - 0.005, z, c0, K.fascia, 'lrtd'); for (let i = 0; i <= 4; i++) { const s = w0 + 0.04 + ((w1 - w0 - 0.08) * i) / 4; box(B, F, s - 0.035, s + 0.035, C.y, b0, c0 + 0.02, c1 - 0.01, K.board, 'fblr'); }
    use('pane', -1); level(w0, w1, z, c0, C.glass, K.dark); up(w0, w1, C.y, b0, (c0 + c1) / 2, K.dark); use('paint'); const [a0, a1, a2] = C.awning; level(a0, a1, a2, c0, b1 + 0.015, K.cream); }
  // windows in the end wall over the yard, the rainwater pipe
  for (const [c0, c1] of W.c) { const s = W.s, [y0, y1] = W.y, f = 0.05; use('glass', 1); side(s + 0.012, c0, c1, y0, y1, 1, K.glass); use('paint'); for (const [a, b, u, v] of [[c0, c1, y0 - f, y0], [c0, c1, y1, y1 + f], [c0 - f, c0, y0 - f, y1 + f], [c1, c1 + f, y0 - f, y1 + f]]) side(s + 0.025, a, b, u, v, 1, K.board); }
  rod(ctx, F, [W.s + 0.07, L.foot, -0.2], [W.s + 0.07, L.eave, -0.2], 0.05, K.fascia);
  // the railing of the eastern terrace: ribbed sheet towards the square, dark glass over the yard; its parasol, the one on the other roof
  face(ctx, F, ...R.s, L.roof + 0.06, R.y, R.c, K.ribs, LOUVRE, (u) => [0.75, u * 5]); use('paint'); quad(B, F, [[R.s[0], L.roof + 0.06, R.c - 0.02], [R.s[1], L.roof + 0.06, R.c - 0.02], [R.s[1], R.y, R.c - 0.02], [R.s[0], R.y, R.c - 0.02]], K.ribs, [0, 0, -1]);
  const z = P.behind(R.s[1]); use('pane', -1); side(R.s[1], z, R.c, L.roof + 0.08, R.y - 0.03, 1, K.dark); for (const [p, q] of [[[R.s[0], R.y, R.c], [R.s[1], R.y, R.c]], [[R.s[1], R.y, R.c], [R.s[1], R.y, z]], ...[0, 1, 2, 3].map((j) => { const c = R.c + ((z - R.c) * j) / 3; return [[R.s[1], L.roof, c], [R.s[1], R.y, c]]; })]) rod(ctx, F, p, q, 0.022, K.pillar);
  { // a closed parasol
    const [s, c, y0, y1] = L.parasol, ring = [[0.04, y1 - 0.07], [0.1, y1 - 0.22], [0.17, y0 + 0.5], [0.13, y0 + 0.12], [0.16, y0]], n = 6, at = ([r, y], k) => { const t = (2 * Math.PI * k) / n; return F(s + r * Math.cos(t), y, c + r * Math.sin(t)); }; use('paint'); for (let j = 0; j < n; j++) B.otri(at(ring[0], j), at(ring[0], j + 1), F(s, y1, c), K.lime, F.dir(Math.cos((2 * Math.PI * (j + 0.5)) / n), 0.6, Math.sin((2 * Math.PI * (j + 0.5)) / n))); for (let i = 0; i + 1 < ring.length; i++) for (let j = 0; j < n; j++) { const m = (2 * Math.PI * (j + 0.5)) / n; B.oquad(at(ring[i + 1], j), at(ring[i + 1], j + 1), at(ring[i], j + 1), at(ring[i], j), scale(K.lime, j % 2 ? 1 : 0.86), F.dir(Math.cos(m), 0.1, Math.sin(m))); }
    rod(ctx, F, [s, L.roof, c], [s, y0 + 0.1, c], 0.025, K.pipe);
  }
  terraceWest(ctx);
}

/** Round the western roof terrace a parapet of mesh between posts, denser and paler when one sees it at an angle, as on the side to the square; on the west wall under it a creeper and a white pipe. */
function terraceWest(ctx) {
  const { B } = ctx, L = P.LOWS, F = LINE, { s: S, c: C, y: [y0, y1] } = L.parapet, w = L.houses[0].s[0], a = S[0], b = S.at(-1), r = 0.02, o = 0.026, use = (m, pat = 0) => { B.F = F; B.use(m); B.pat = pat; };
  const runs = [[C.map((c) => [a, c]), [-1, 0]], [S.map((s) => [s, C[0]]), [0, 1]], [C.map((c) => [b, c]), [1, 0]]];
  for (const [Q, [ns, nc]] of runs) {
    const R = ctx.near ? Q : [Q[0], Q.at(-1)];
    use('stone', SMOOTH); for (let i = 0; i + 1 < R.length; i++) { const [p, q] = [R[i], R[i + 1]]; B.oquad(F(p[0], y0, p[1]), F(q[0], y0, q[1]), F(q[0], y1, q[1]), F(p[0], y1, p[1]), nc ? scale(K.cloth, 1.8) : K.cloth, F.dir(ns, 0, nc)); }
    if (ctx.near) use('paint'); else continue; for (const [s, c] of R) box(B, F, s - r + ns * o, s + r + ns * o, L.roof, y1, c - r + nc * o, c + r + nc * o, K.pole, 'fblr'); const [p, q] = [R[0], R.at(-1)]; rod(ctx, F, [p[0], y1, p[1]], [q[0], y1, q[1]], 0.022, K.fascia);
  }
  if (!ctx.near) { const { c: [c0, c1], y } = L.creeper; quad(B, F, [[w - 0.2, 452.3, c0], [w - 0.2, 452.3, c1], [w - 0.2, y, c1], [w - 0.2, y, c0]], K.creeper, [-1, 0, 0]); return; }
  // the creeper: a cushion of leaves, thin at its edges, uneven beside the annex
  { const { c: [c0, c1], y: top, out } = L.creeper, n = 8, m = 9, h = (i, j) => hash(i * 7 + 3, j * 5 + 1), V = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => { const y = 452.3 + ((top - 452.3) * i) / n, c = c0 + ((c1 - c0) * j) / m + (j ? 0 : 0.35 * (h(i, 9) - 0.5)), e = i === n || j === 0 || j === m ? 0.06 : out * (0.45 + 0.55 * h(i, j)); return [w - 0.02 - e, y, c]; }));
    leaves(B, V.map((r) => r.map((p) => F(...p))), (i, j) => [V[i][j][2], V[i][j][1]], () => F.dir(-1, 0, 0), K.creeper); use('stone', SMOOTH); }
  { const { c, y } = L.spout; rod(ctx, F, [w - 0.08, L.foot + 0.3, c], [w - 0.08, y, c], 0.045, K.board); use('paint'); box(B, F, w - 0.17, w - 0.01, y - 0.02, y + 0.13, c - 0.09, c + 0.09, K.board, 'flrtd'); quad(B, F, [[w - 0.17, y - 0.02, c - 0.09], [w - 0.17, y - 0.02, c + 0.09], [w - 0.17, y + 0.13, c + 0.09], [w - 0.17, y + 0.13, c - 0.09]], K.board, [-1, 0, 0]); }
}

/** The old rubble wall with its glazed arches, its ledge and parapet. lod: 'near' or 'far'. */
export function buildVaults(B, { lod = 'near' } = {}) {
  const near = lod !== 'far', ctx = { B, near }, [l0, l1] = P.LEDGE.y, out = P.LEDGE.out, mid = (k) => V.first + V.step * (k - 0.5); B.F = LINE; B.use('stone');
  const S = Array.from({ length: V.n + 1 }, (_, k) => (k ? (k === V.n ? mid(k) : mid(k)) : P.NICHE.s[1])); for (let k = 0; k < V.n; k++) vault(ctx, k, S[k], S[k + 1]);
  B.F = LINE; B.use('stone'); B.pat = ROCK; const wall = (a, b, y0, y1, col = K.rubble) => old(B, FACE, [[a, y0, 0], [b, y0, 0], [b, y1, 0], [a, y1, 0]], col, [0, 0, 1]);
  if (near) {
    wall(V.start, P.NICHE.s[0], FOOT, l0); wall(S[V.n], V.end, FOOT, l0); for (let k = 0; k <= V.n; k++) block(B, k ? P.vaultAt(k - 1) + V.half - P.BLOCK.in : P.NICHE.s[1] + 0.02, k < V.n ? P.vaultAt(k) - V.half + P.BLOCK.in : V.end - 0.3, k);
    // the pilaster of concrete beside the first arch with its niche
    const { s: [a, b], y: [y0, y1], out: o } = P.NICHE; B.F = LINE; B.pat = CONCRETE; for (const [u0, u1, v0, v1] of [[a, b, FOOT, y0], [a, a + 0.1, y0, y1], [b - 0.1, b, y0, y1], [a, b, y1, l0]]) old(B, FACE, [[u0, v0, o], [u1, v0, o], [u1, v1, o], [u0, v1, o]], K.pilaster, [0, 0, 1]);
    for (const [x, s] of [[a, -1], [b, 1]]) old(B, FACE, [[x, FOOT, 0], [x, FOOT, o], [x, l0, o], [x, l0, 0]], K.pilaster, [s, 0, 0]); old(B, FACE, [[a, y0, -0.2], [b, y0, -0.2], [b, y1, -0.2], [a, y1, -0.2]], K.hole, [0, 0, 1]);
    for (const [x, s] of [[a + 0.1, 1], [b - 0.1, -1]]) old(B, FACE, [[x, y0, -0.2], [x, y0, o], [x, y1, o], [x, y1, -0.2]], K.shade, [s, 0, 0]); old(B, FACE, [[a, y0, -0.2], [b, y0, -0.2], [b, y0, o], [a, y0, o]], K.shade, UP); old(B, FACE, [[a, y1, -0.2], [b, y1, -0.2], [b, y1, o], [a, y1, o]], K.shade, DOWN);
    // a pipe under the ledge
    const { y, from, out: e } = P.OLDPIPE, c = (s) => [s, y, e + bendAt(s) + P.lean(y)], R = [from, P.BEND, V.end - 0.4]; for (let i = 0; i < 2; i++) rod(ctx, LINE, c(R[i]), c(R[i + 1]), 0.03, K.pipe); rod(ctx, LINE, c(from), [from, l0, c(from)[2]], 0.03, K.pipe);
  } else { wall(V.start, P.BEND, FOOT, l0); wall(P.BEND, V.end, FOOT, l0); }
  // its ends, the ledge, the parapet over it
  B.F = LINE; B.use('stone'); B.pat = ROCK; for (const [s, w] of [[V.start, -1], [V.end, 1]]) B.oquad(OLD(s, FOOT, -0.4), FACE(s, FOOT, 0), FACE(s, 452.6, 0), OLD(s, 452.6, -0.4), K.rubble, LINE.dir(w, 0, 0));
  for (const [a, b] of [[V.start, P.BEND], [P.BEND, V.end]]) { B.pat = CONCRETE; old(B, FACE, [[a, l0, out], [b, l0, out], [b, l1, out], [a, l1, out]], K.cap, [0, 0, 1]); old(B, FACE, [[a, l1, 0], [b, l1, 0], [b, l1, out], [a, l1, out]], K.cap, UP); if (near) old(B, FACE, [[a, l0, 0], [b, l0, 0], [b, l0, out], [a, l0, out]], K.shade, DOWN); }
  const T = [V.start, ...P.CREST.map((c) => c[0]).filter((s) => s > V.start), P.BEND].sort((p, q) => p - q);
  for (let i = 0; i + 1 < T.length; i++) { const [a, b] = [T[i], T[i + 1]], [y0, y1] = [P.crest(a), P.crest(b)]; B.pat = ROCK; old(B, FACE, [[a, l1, 0], [b, l1, 0], [b, y1, 0], [a, y0, 0]], K.crest, [0, 0, 1]); B.pat = CONCRETE; B.oquad(FACE(a, y0, 0), FACE(b, y1, 0), OLD(b, y1, -0.4), OLD(a, y0, -0.4), K.cap, UP); old(B, OLD, [[a, y0 - 0.9, -0.4], [b, y1 - 0.9, -0.4], [b, y1, -0.4], [a, y0, -0.4]], K.crest, [0, 0, -1]); }
  lows(ctx); B.use('stone'); B.pat = 0; B.F = null; return B;
}
const bendAt = P.bend;

/** The fence between the square and the tracks, and on beside the mudac. From far off only its kerb. */
export function buildRailside(B, { lod = 'near' } = {}) {
  const near = lod === 'near', { top, bar, post, out, back, runs } = P.RAILSIDE, cut = [[0, back], [out, -back], [-out, 0]];      // (at its two corners the kerb of one run ends where that of the next begins)
  runs.forEach(({ F, kerb, end }, n) => {
    B.F = F;
    for (let i = 0; i + 1 < kerb.length; i++) {
      const [a, b] = [kerb[i], kerb[i + 1]], ends = [a[0] + (i ? 0 : cut[n][0]), b[0] + (i + 2 < kerb.length ? 0 : cut[n][1])]; B.use('stone'); B.pat = near ? CONCRETE : 0;
      beam(B, F, [ends[0], a[1]], [ends[1], b[1]], -0.35, 0, -back, out, K.kerb, near ? 'ftb' : 'ft'); if (!near) continue;
      const was = B.uvp; B.use('bars'); B.pat = 1 + bar.wide / bar.step; B.uvp = (v) => [F.inv(v)[0] / bar.step, bar.deep / bar.step]; quad(B, F, [[a[0], a[1] + 0.03, 0], [b[0], b[1] + 0.03, 0], [b[0], top - 0.012, 0], [a[0], top - 0.012, 0]], K.beige, [0, 0, 1]); B.uvp = was;
    }
    if (!near) return;
    B.use('paint'); B.pat = 0; beam(B, F, [0, top], [end, top], -0.012, 0, -0.025, 0.025, K.beige);
    for (let i = n ? 1 : 0, N = Math.round(end / post.every); i <= N; i++) { const at = (i * end) / N; box(B, F, at - post.wide / 2, at + post.wide / 2, P.kerbAt(kerb, at) - 0.02, top + 0.004, -post.deep / 2, post.deep / 2, K.beige, 'fblrt'); }
  });
  B.use('stone'); B.pat = 0; B.F = null; return B;
}

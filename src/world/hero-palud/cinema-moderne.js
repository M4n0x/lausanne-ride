// Cinéma Moderne, corner of the Avenue William-Fraisse and the Chemin des Epinettes (w28). Owner: hero-palud. Numbers and sources: cinema-moderne-plan.js.
// A low hall without windows: pink plaster between white pilasters, two cornices with dark metal on them, five white doors under hoods. The corner to the crossing is round; there a thin canopy, below it an entrance of
// dark red stone between two showcases, a board with loose letters, the name in red tubes; above it a crown, scrolls and five V of thin tubes. The walls to both streets are drawn unrolled: s along them, d before them.
import earcut from 'earcut';
import { box, makeFrame, revolve, rgb, subFrame } from './geom.js';
import { LOUVRE, SMOOTH, face } from './facade.js';
import { write, textWidth } from './capitole-text.js';
import { rod } from './mercerie.js';
import { CI, BENDS, ciFrame, ciStreet, ciRoof } from './cinema-moderne-plan.js';

const K = {
  pink: rgb('#e2d5d4'), white: rgb('#e6e6e3'), plinth: rgb('#dcdddb'), plain: rgb('#dcdad4'), leaf: rgb('#dde0e0'), panel: rgb('#d3d8d9'), mould: rgb('#b4babb'), gapline: rgb('#6d7173'), step: rgb('#8d8a84'), grate: rgb('#2a2b2d'),
  sheet: rgb('#474c52'), pipe: rgb('#43474c'), gravel: rgb('#6d6c6b'), stone: rgb('#5e3c3b'), black: rgb('#35363a'), canopy: rgb('#7a4a41'), alu: rgb('#a7a6af'), red: rgb('#8a2433'), dark: rgb('#17181a'), glass: rgb('#1d262b'), pane: rgb('#66727a'),
  board: rgb('#e4e4de'), line: rgb('#a9a9a4'), tube: rgb('#f0402c', 0.3), yellow: rgb('#c9a63c'), pale: rgb('#eceeee'), plate: rgb('#1e2a55'), rail: rgb('#c3c9cb'), concrete: rgb('#a5a49e'), vent: rgb('#6f757b'), dome: rgb('#c9d2d6'), hatch: rgb('#b9bab6'),
};
const { y: Y, gate: G, door: D } = CI, END = BENDS.at(-1), [ARC0, ARC1] = CI.round.s, WALL = -0.02, PIER = 0.045, PAINT = { mat: 'paint' };

// ---- drawing on the unrolled walls
/** A place before the walls with its smooth normal: nd out of the wall, ny up. */
const at = (F, s, y, d, nd = 1, ny = 0) => { const [u, c, nu, nc] = ciStreet(s), p = F(u + nu * d, y, c + nc * d); p.n = F.dir(nu * nd, ny, nc * nd); p.uv = [s, y + d]; return p; };
/** Direction along the walls (s) or out of them (d) at s. */
const dir = (F, s, ds, y, d) => { const [, , nu, nc] = ciStreet(s); return F.dir(nc * ds + nu * d, y, -nu * ds + nc * d); };
/** Flat frame that touches the walls at s: u = distance from s, c = metres before the wall. */
const local = (F, s) => { const p = at(F, s, 0, 0), t = dir(F, s, 1, 0, 0), n = dir(F, s, 0, 0, 1); return makeFrame([p[0], p[2]], [t[0], t[2]], [n[0], n[2]]); };
const cuts = (near, s0, s1) => { const n = near ? 16 : 6; return [s0, ...[...Array.from({ length: n + 1 }, (_, i) => ARC0 + ((ARC1 - ARC0) * i) / n), ...BENDS.slice(1)].filter((s) => s > s0 + 0.03 && s < s1 - 0.03), s1]; };
/** A profile [[d, y], ...], from below, drawn along the walls from s0 to s1; `ends`: closed at the left and at the right. */
function run({ B, F, near }, s0, s1, P, col, { mat = 'stone', ends = '' } = {}) {
  const S = cuts(near, s0, s1), { np, uvp } = B; B.F = F; B.use(mat); B.pat = mat === 'stone' ? SMOOTH : 0; B.np = (p) => p.n; B.uvp = (p) => p.uv;
  for (let j = 0; j + 1 < P.length; j++) { const [d0, y0] = P[j], [d1, y1] = P[j + 1], l = Math.hypot(d1 - d0, y1 - y0), n = [(y1 - y0) / l, (d0 - d1) / l]; for (let i = 0; i + 1 < S.length; i++) B.quad(at(F, S[i], y0, d0, ...n), at(F, S[i + 1], y0, d0, ...n), at(F, S[i + 1], y1, d1, ...n), at(F, S[i], y1, d1, ...n), col); }
  B.np = np; B.uvp = uvp; const Q = [[WALL, P[0][1]], ...P, [WALL, P.at(-1)[1]]].filter((q, i, L) => !i || Math.hypot(q[0] - L[i - 1][0], q[1] - L[i - 1][1]) > 1e-6), I = ends ? earcut(Q.flat()) : [];
  for (const [e, s, w] of [['l', s0, -1], ['r', s1, 1]]) if (ends.includes(e)) for (let i = 0; i < I.length; i += 3) B.otri(...[0, 1, 2].map((k) => at(F, s, Q[I[i + k]][1], Q[I[i + k]][0])), col, dir(F, s, w, 0, 0));
  B.pat = 0;
}
const plate = (ctx, s0, s1, y0, y1, d, col, o) => run(ctx, s0, s1, [[d, y0], [d, y1]], col, o);
const block = (ctx, s0, s1, y0, y1, d, col, o) => run(ctx, s0, s1, [[WALL, y0], [d, y0], [d, y1], [WALL, y1]], col, { ends: 'lr', ...o });
/** Flat piece between two places [s, d] before the walls. */
const sheet = ({ B, F }, [s0, d0], [s1, d1], y0, y1, col, mat = 'paint', want = null) => { B.F = F; B.use(mat); B.pat = 0; const q = [at(F, s0, y0, d0), at(F, s1, y0, d1), at(F, s1, y1, d1), at(F, s0, y1, d0)]; if (want) B.oquad(...q, col, want); else B.quad(...q, col); };
/** Step before the wall, its ends rounded. */
function step({ B, F, near }, out, s0, s1, y, col, ends = 'lr') {
  const r = Math.min(out, (s1 - s0) / 4), n = near ? 4 : 1, S = cuts(near, s0, s1), g = (i) => r * (1 - Math.cos((i * Math.PI) / 2 / n)); for (let i = 1; i <= n; i++) { if (ends.includes('l')) S.push(s0 + g(i)); if (ends.includes('r')) S.push(s1 - g(i)); }
  const L = S.sort((a, b) => a - b).filter((s, i) => !i || s - S[i - 1] > 1e-4), d = (s) => { const q = ends.includes('l') && s < s0 + r ? (s0 + r - s) / r : ends.includes('r') && s > s1 - r ? (s - s1 + r) / r : 0; return out * Math.sqrt(Math.max(0, 1 - q * q)); };
  B.F = F; B.use('stone'); B.pat = SMOOTH; for (let i = 0; i + 1 < L.length; i++) { const [a, b] = [L[i], L[i + 1]], p = d(a), q = d(b); B.oquad(at(F, a, y, WALL), at(F, b, y, WALL), at(F, b, y, q), at(F, a, y, p), col, [0, 1, 0]); B.oquad(at(F, a, y - 0.5, p), at(F, b, y - 0.5, q), at(F, b, y, q), at(F, a, y, p), col, dir(F, (a + b) / 2, a < s0 + r ? -0.5 : b > s1 - r ? 0.5 : 0, 0, 1)); }
  if (!ends.includes('r')) B.oquad(at(F, s1, y - 0.5, 0), at(F, s1, y - 0.5, out), at(F, s1, y, out), at(F, s1, y, 0), col, dir(F, s1, 1, 0, 0)); B.pat = 0;
}
/** Thin tube along [[s, y], ...], d before the wall. */
const tube = ({ B, F }, P, d, r, col, mat = 'paint') => { for (let i = 0; i + 1 < P.length; i++) { const [p, q] = [P[i], P[i + 1]], m = (p[0] + q[0]) / 2; rod({ B }, local(F, m), [p[0] - m, p[1], d], [q[0] - m, q[1], d], r, col, mat); } };
const ringOf = (s, y, a, b, n) => Array.from({ length: n + 1 }, (_, i) => [s + a * Math.cos((2 * Math.PI * i) / n), y + b * Math.sin((2 * Math.PI * i) / n)]);

/** A door: leaves with panels set back, moulded frame, hood; steps before it. */
function door(ctx, { s, y, steps = [], rails = [], number }) {
  const { B, F, near } = ctx, { half: w, head, leaf, back, frame: f, hood } = D, [a, b] = [s - w, s + w];
  for (const [out, half, top] of steps) step(ctx, out, s - half, s + half, top, K.step);
  if (!near) { plate(ctx, a, b, y, head, WALL, K.leaf, PAINT); for (const r of [[a - f, a, Y.plinth, head], [b, b + f, Y.plinth, head], [a - f, b + f, head, 438.05]]) plate(ctx, ...r, 0.03, K.white); run(ctx, s - hood, s + hood, [[WALL, 438.05], [0.4, 438.18], [0.42, 438.3], [WALL, 438.37]], K.white); return; }
  B.F = F; B.use('stone'); B.pat = SMOOTH; for (const [e, t] of [[a, 1], [b, -1]]) B.oquad(at(F, e, y, 0.045), at(F, e, y, back), at(F, e, head, back), at(F, e, head, 0.045), K.white, dir(F, e, t, 0, 0)); B.oquad(at(F, a, head, 0.045), at(F, b, head, 0.045), at(F, b, head, back), at(F, a, head, back), K.white, [0, -1, 0]);
  run(ctx, a, b, [[0, y - 0.5], [0, y], [back, y]], K.step);
  // two leaves with panels, bar, plain panel over it
  plate(ctx, a, b, y, leaf, back, K.leaf, PAINT); run(ctx, a, b, [[back, leaf], [back + 0.09, leaf + 0.01], [back + 0.09, leaf + 0.07], [back, leaf + 0.09]], K.leaf, PAINT); plate(ctx, a, b, leaf + 0.09, head, back + 0.02, K.panel, PAINT); plate(ctx, s - 0.01, s + 0.01, y, leaf, back + 0.012, K.gapline, PAINT);
  const tall = [[435.22, 436.28], [434.52, 435.02], ...(y < 433.6 ? [[433.22, 434.2]] : [])];
  for (const [p, q] of [[a + 0.15, s - 0.13], [s + 0.13, b - 0.15]]) for (const [y0, y1] of tall) { plate(ctx, p, q, y0, y1, back + 0.008, K.mould, PAINT); plate(ctx, p + 0.045, q - 0.03, y0 + 0.03, y1 - 0.05, back + 0.016, K.panel, PAINT); }
  if (number) { const Q = local(F, s - 0.42); B.use('paint'); B.F = Q; box(B, Q, -0.095, 0.095, 434.66, 434.82, back + 0.016, back + 0.03, K.plate, 'f'); write(B, Q, number, 0, 434.695, 0.09, back + 0.034, K.pale, 0.018, true); }
  // frame in two steps, block, hood
  for (const [p, q, y1, d] of [[a - f, a - 0.13, head + 0.2, 0.095], [a - 0.13, a, head + 0.13, 0.045], [b, b + 0.13, head + 0.13, 0.045], [b + 0.13, b + f, head + 0.2, 0.095]]) block(ctx, p, q, Y.plinth, y1, d, K.white);
  block(ctx, a, b, head, head + 0.13, 0.045, K.white); block(ctx, a - 0.13, b + 0.13, head + 0.13, head + 0.2, 0.095, K.white); block(ctx, s - 1.02, s + 1.02, head + 0.2, 438.05, 0.035, K.white);
  run(ctx, s - hood, s + hood, [[WALL, 438.04], [0.06, 438.06], [0.1, 438.1], [0.32, 438.11], [0.33, 438.2], [0.37, 438.22], [0.42, 438.3], [0.1, 438.36], [WALL, 438.37]], K.white, { ends: 'lr' }); block(ctx, s - 1.02, s + 1.02, 438.37, 438.46, 0.05, K.white);
  for (const [i, [out, , top]] of steps.slice(1).entries()) if (steps.length > 2) plate(ctx, s - 0.8, s + 0.35 - 0.12 * i, top - 0.13, top - 0.06, out + 0.006, K.grate, PAINT);
  for (const r of rails) { const Q = local(F, r); rod(ctx, Q, [0, 434.64, 0.08], [0, 434.14, 1], 0.022, K.rail); rod(ctx, Q, [0, 434.14, 1], [0, 433.05, 1], 0.022, K.rail); box(B, Q, -0.06, 0.06, 434.58, 434.7, 0.03, 0.09, K.rail, 'flrtd'); }
}

/** Walls, pilasters and bands of the sides to the streets. */
function walls(ctx) {
  const { near } = ctx, holes = CI.doors.map((d) => [d.s - D.half, d.s + D.half]), [g0, g1] = G.stone, free = (s0, s1) => { const L = []; let s = s0; for (const [a, b] of holes) if (a > s0 && b < s1) { L.push([s, a]); s = b; } return [...L, [s, s1]]; };
  for (const [s0, s1] of [[0, g0], [g1, END]]) { for (const [a, b] of free(s0, s1)) { run(ctx, a, b, [[PIER, CI.foot], [PIER, Y.plinth], [WALL, Y.plinth]], K.plinth); plate(ctx, a, b, Y.plinth, Y.white, WALL, K.pink); } for (const [a, b] of holes) if (a > s0 && b < s1) plate(ctx, a, b, D.head, Y.white, WALL, K.pink); }
  plate(ctx, g0, g1, 438.1, Y.white, WALL, K.pink); plate(ctx, 0, END, Y.white, 440.42, WALL, K.white); plate(ctx, 0, END, 441.15, Y.attic[0], WALL, K.white); plate(ctx, 0, END, Y.attic[0], Y.attic[1], WALL, K.pink); plate(ctx, 0, END, Y.attic[1], 442.6, WALL, K.white);
  // cornices and their metal
  const low = near ? [[WALL, 440.42], [0.05, 440.45], [0.07, 440.5], [0.2, 440.56], [0.22, 440.59], [0.54, 440.6], [0.54, 440.79], [0.58, 440.81], [0.64, 440.89]] : [[WALL, 440.42], [0.54, 440.6], [0.54, 440.79], [0.64, 440.89]], high = near ? [[WALL, 442.6], [0.04, 442.62], [0.06, 442.66], [0.2, 442.72], [0.32, 442.73], [0.32, 442.79], [0.37, 442.8]] : [[WALL, 442.6], [0.32, 442.73], [0.37, 442.8]];
  run(ctx, -0.08, END, low, K.white, { ends: 'lr' }); run(ctx, -0.08, END, [[0.64, 440.89], [0.66, 440.9], [0.66, 440.95], [0.28, 440.96], [0.02, 441.17], [WALL, 441.2]], K.sheet, { ...PAINT, ends: 'lr' }); run(ctx, -0.08, END, high, K.white, { ends: 'lr' });
  if (near) { run(ctx, 0, END, [[WALL, 439.77], [0.025, 439.79], [0.025, 439.83], [WALL, 439.85]], K.white); run(ctx, 0, END, [[WALL, 442.34], [0.02, 442.35], [0.02, 442.39], [WALL, 442.4]], K.white); }
  const h = CI.half; for (const s of CI.pilasters) {
    if (!near) { plate(ctx, s - h, s + h, Y.plinth, Y.capital, 0.03, K.white); continue; }
    block(ctx, s - h - 0.05, s + h + 0.05, CI.foot, Y.plinth, 0.08, K.plinth); run(ctx, s - h - 0.06, s + h + 0.06, [[0.085, Y.plinth], [0.085, Y.base[0]], [0.1, Y.base[0] + 0.03], [0.1, Y.base[1] - 0.04], [0.06, Y.base[1]], [WALL, Y.base[1]]], K.white, { ends: 'lr' }); block(ctx, s - h, s + h, Y.base[1], Y.neck, PIER, K.white);
    run(ctx, s - h - 0.13, s + h + 0.13, [[PIER, Y.neck], [0.07, Y.neck + 0.05], [0.09, Y.neck + 0.1], [0.11, Y.neck + 0.12], [0.11, Y.capital], [WALL, Y.capital]], K.white, { ends: 'lr' }); for (let y = 435.36; y < 439.2; y += 0.503) plate(ctx, s - h, s + h, y - 0.006, y + 0.006, PIER + 0.004, K.line);
  }
  if (!near) return;
  // round plaque, grille of the cellar, downpipes, a small box beside the entrance
  { const Q = local(ctx.F, 12.03), { B } = ctx; for (const [r, d, col] of [[0.27, 0.02, K.white], [0.225, 0.028, K.line], [0.21, 0.034, K.white]]) { const P = ringOf(0, 441.8, r, r, 14); B.F = Q; B.use('stone'); B.pat = SMOOTH; for (let i = 0; i < 14; i++) B.otri(Q(0, 441.8, d), Q(...P[i], d), Q(...P[i + 1], d), col, Q.dir(0, 0, 1)); B.pat = 0; }
    const V = local(ctx.F, 1.15); B.F = V; box(B, V, -0.15, 0.15, 432.95, 434.28, 0.05, 0.075, K.line, 'flrt'); face(ctx, V, -0.13, 0.13, 432.98, 434.25, 0.08, K.gapline, LOUVRE, (u, y) => [0.4, (y - 432.98) * 4.5]);
    const J = local(ctx.F, 13.55); B.use('paint'); B.F = J; box(B, J, -0.09, 0.09, 437.13, 437.26, WALL, 0.03, K.line, 'flrtd'); box(B, J, -0.03, 0.03, 437.17, 437.22, 0.03, 0.05, K.gapline, 'flrtd'); }
  for (const s of [0.42, 14.02]) { const Q = local(ctx.F, s); for (const [y0, y1, d] of [[432.3, 439.35, 0.11], [439.75, 440.5, 0.06], [441.05, 442.62, 0.05]]) rod(ctx, Q, [0, y0, d], [0, y1, d], 0.045, K.pipe); if (s < 1) { rod(ctx, Q, [0, 439.35, 0.11], [-0.13, 439.45, 0.18], 0.045, K.pipe); rod(ctx, Q, [-0.13, 439.45, 0.18], [-0.13, 439.72, 0.18], 0.045, K.pipe); rod(ctx, Q, [-0.13, 439.72, 0.18], [0, 439.8, 0.06], 0.045, K.pipe); } else rod(ctx, Q, [0, 439.35, 0.11], [0, 439.75, 0.06], 0.045, K.pipe); }
}

/** The entrance in the round corner: stone, showcases, glass doors set back, board, name, black steps. */
function gate(ctx) {
  const { B, F, near } = ctx, [a, b] = G.stone, [o0, o1] = G.open, [y0, y1] = G.y, m = (o0 + o1) / 2, [c0, c1] = G.case, [b0, b1, h0, h1] = G.board;
  for (const [p, q] of [[a, o0], [o1, b]]) { plate(ctx, p, q, CI.foot, y0, 0.005, K.black, PAINT); plate(ctx, p, q, y0, y1, 0, K.stone, PAINT); } plate(ctx, o0, o1, G.head, y1, 0, K.stone, PAINT);
  for (const [out, s0, s1, y] of G.steps) step(ctx, out, s0, s1, y, K.black, 'l');
  for (const [e, t] of [[o0, 1], [o1, -1]]) sheet(ctx, [e, 0], [e, G.back], G.floor, G.head, K.stone, 'paint', dir(F, e, t, 0, 0)); B.use('paint'); for (const [y, col, v] of [[G.floor, K.black, 1], [G.head, K.dark, -1]]) B.oquad(at(F, o0, y, 0), at(F, o1, y, 0), at(F, o1, y, G.back), at(F, o0, y, G.back), col, [0, v, 0]);
  for (const [p, q] of [[o0, m], [m, o1]]) { sheet(ctx, [p, G.back], [q, G.back], G.floor, G.head, K.glass, 'glass'); if (near) for (const [s0, s1, v0, v1] of [[p, q, G.floor, G.floor + 0.09], [p, q, G.head - 0.05, G.head], [p, p + 0.045, G.floor, G.head], [q - 0.045, q, G.floor, G.head]]) sheet(ctx, [s0, G.back + 0.02], [s1, G.back + 0.02], v0, v1, K.alu); }
  // night door: two leaves of glass in dark frames, folded back against the stone on either side (the photograph shows the right one with its lock)
  if (near) for (const [e, t] of [[o0, 1], [o1, -1]]) {
    const [d0, d1] = G.night, k = e + 0.06 * t, l = e + 0.072 * t, n = dir(F, e, t, 0, 0), top = G.head - 0.03, low = G.floor + 0.02, bar = (p, q, y0, y1) => sheet(ctx, [l, p], [l, q], y0, y1, K.dark, 'paint', n);
    sheet(ctx, [k, d0 - 0.09], [k, d1 + 0.07], low + 0.12, top - 0.09, K.glass, 'glass', n); sheet(ctx, [e, d0], [l, d0], low, top, K.dark, 'paint', dir(F, e, 0, 0, 1));
    bar(d0, d0 - 0.1, low, top); bar(d1 + 0.08, d1, low, top); bar(d0 - 0.1, d1 + 0.08, top - 0.1, top); bar(d0 - 0.1, d1 + 0.08, low, low + 0.13); sheet(ctx, [l + 0.004 * t, d0 - 0.035], [l + 0.004 * t, d0 - 0.065], G.floor + 0.98, G.floor + 1.12, K.alu, 'paint', n);
  }
  for (const [i, [p, q]] of G.cases.entries()) {
    plate(ctx, p + 0.02, q - 0.02, c0, c1, 0.02, K.red, PAINT); const P = [[p, 0], [p + 0.22, 0.2], [q - 0.22, 0.2], [q, 0]];
    // (posters of no real film: a field of colour, a disc, two lines of type)
    plate(ctx, p + 0.36, q - 0.36, 435.2, 436.06, 0.03, i ? K.board : K.dark, PAINT); if (!near) continue; plate(ctx, p + 0.4, q - 0.4, 435.42, 436.02, 0.036, i ? rgb('#b98a4e') : rgb('#28434f'), PAINT); { const Q = local(F, (p + q) / 2), R = ringOf(0, 435.76, 0.13, 0.13, 10); B.F = Q; B.use('paint'); for (let k = 0; k < 10; k++) B.otri(Q(0, 435.76, 0.044), Q(...R[k], 0.044), Q(...R[k + 1], 0.044), i ? rgb('#5b2f2b') : rgb('#d8b45a'), Q.dir(0, 0, 1)); } for (const [y, w] of [[435.34, 0.17], [435.27, 0.11]]) plate(ctx, (p + q) / 2 - w, (p + q) / 2 + w, y - 0.014, y + 0.014, 0.036, i ? K.dark : K.board, PAINT);
    for (let k = 0; k < 3; k++) { const [e, g] = [P[k], P[k + 1]], l = Math.hypot(g[0] - e[0], g[1] - e[1]), t = 0.035 / l, mix = (v) => [e[0] + (g[0] - e[0]) * v, e[1] + (g[1] - e[1]) * v]; sheet(ctx, e, g, c0 + 0.08, c1 - 0.06, K.pane, 'pane'); sheet(ctx, e, g, c0, c0 + 0.08, K.alu); sheet(ctx, e, g, c1 - 0.06, c1, K.alu); for (const [v, w] of [[0, t], [1 - t, 1]]) sheet(ctx, mix(v), mix(w), c0 + 0.08, c1 - 0.06, K.alu); }
    B.use('paint'); for (const [y, v] of [[c0, -1], [c1, 1]]) B.oquad(...P.map(([s, d]) => at(F, s, y, d)), K.alu, [0, v, 0]);
  }
  run(ctx, b0, b1, [[WALL, h0], [0.16, h0], [0.16, h1], [WALL, h1]], K.board, { ...PAINT, ends: 'lr' });
  const lettering = (text, s0, s1, y, h, d, col, pen, mat) => { const k = (s1 - s0) / textWidth(text, h), H = Object.assign((u, v, c) => at(F, s0 + (u - s0) * k, v, c), { dir: () => dir(F, (s0 + s1) / 2, 0, 0, 1) }); B.F = F; B.use(mat); B.pat = 0; write(B, H, text, s0, y, h, d, col, pen); };
  const [name, n0, n1, ny, nh] = G.name; if (!near) { plate(ctx, n0, n1, ny + 0.1, ny + nh - 0.1, 0.06, K.tube, { mat: 'neon' }); const [, t0, t1, ty, th] = G.text; plate(ctx, t0, t1, ty + 0.08, ty + th - 0.08, 0.175, K.line, PAINT); return; }
  for (const [p, q, v0, v1] of [[b0, b1, h0, h0 + 0.022], [b0, b1, h1 - 0.022, h1], [b0, b0 + 0.022, h0, h1], [b1 - 0.022, b1, h0, h1]]) plate(ctx, p, q, v0, v1, 0.166, K.gapline, PAINT); plate(ctx, b0, b1, h0 + 0.22, h0 + 0.23, 0.166, K.line, PAINT);
  { const [text, t0, t1, ty, th] = G.text; lettering(text, t0, t1, ty, th, 0.172, K.dark, 0.075, 'paint'); }
  for (const [p, q] of [[n0 - 0.05, n1 + 0.05]]) for (const y of [ny + 0.06, ny + nh - 0.1]) plate(ctx, p, q, y, y + 0.02, 0.05, K.dark, PAINT); // (rails that carry the letters)
  lettering(name, n0, n1, ny, nh, 0.2, K.tube, 0.105, 'neon'); lettering(name, n0, n1, ny, nh, 0.206, K.stone, 0.058, 'paint');
  // grates in the risers of the steps
  for (const [out, y] of [[0.65, 433.92], [0.95, 433.75]]) plate(ctx, 15.3, 16.5, y - 0.13, y - 0.06, out + 0.006, K.dark, PAINT);
}

/** The canopy: a ring of 2.25 m before the round corner, cut off straight at both ends; its upper side lies lower behind a rim. */
function canopy({ B, F, near }) {
  const { r, west, east, y: [y0, y1], floor, rim: [r0, r1, yr] } = CI.canopy, { m, r: R } = CI.round, n = near ? 20 : 7, up = [0, 1, 0];
  // both straight ends cut every circle at their own angle; before the straight part of the front the wall takes the place of the circle
  const circle = (q) => { const a0 = Math.asin((west - m[0]) / q), a1 = Math.PI / 2 + Math.asin((m[1] - east) / q); return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [m[0] + q * Math.sin(a), q === R && a < 0 ? 0 : m[1] + q * Math.cos(a)]; }); };
  const L = [[circle(R), floor], [circle(r0), floor], [circle(r1), yr], [circle(r), y1]], V = ([P, y], i, h = y) => F(P[i][0], h, P[i][1]), edge = L.at(-1); B.F = F; B.use('paint'); B.pat = 0;
  for (let i = 0; i < n; i++) { for (let k = 0; k + 1 < L.length; k++) B.oquad(V(L[k], i), V(L[k], i + 1), V(L[k + 1], i + 1), V(L[k + 1], i), K.pale, up); B.oquad(V(L[0], i, y0), V(L[0], i + 1, y0), V(edge, i + 1, y0), V(edge, i, y0), K.canopy, [0, -1, 0]); }
  const np = B.np; B.np = (p) => { const [u, , c] = F.inv(p), l = Math.hypot(u - m[0], c - m[1]); return F.dir((u - m[0]) / l, 0, (c - m[1]) / l); }; for (let i = 0; i < n; i++) B.quad(V(edge, i, y0), V(edge, i + 1, y0), V(edge, i + 1), V(edge, i), K.white); B.np = np;
  for (const [i, e] of [[0, [-1, 0]], [n, [0, -1]]]) for (let k = 0; k + 1 < L.length; k++) B.oquad(V(L[k], i, y0), V(L[k + 1], i, y0), V(L[k + 1], i), V(L[k], i), K.white, F.dir(e[0], 0, e[1]));
}

/** Crown, scrolls and the five V over the canopy (2.5 cm thick: nothing to see from afar). */
function tubes(ctx) {
  const { crown: C, scrolls, vees: V } = CI, n = 10, d = 0.12; for (const [s, y] of C.rings) tube(ctx, ringOf(s, y, C.r, C.r, n), d, 0.013, K.yellow); tube(ctx, ringOf(C.foot[0], C.foot[1], C.foot[2], C.foot[3], n + 2), d, 0.013, K.yellow); for (const [s0, y0, s1, y1] of C.rays) tube(ctx, [[s0, y0], [s1, y1]], d, 0.013, K.yellow);
  for (const S of scrolls) tube(ctx, S, d, 0.012, K.pale);
  for (let i = 0; i < V.n; i++) { const s = V.s + i * V.step; tube(ctx, [[s - V.half, V.y[1]], [s, V.y[0]], [s + V.half, V.y[1]]], 0.2, 0.012, K.pale); for (const [e, y] of [[-V.half, V.y[1] - 0.05], [V.half, V.y[1] - 0.05], [0, V.y[0] + 0.1]]) { const Q = local(ctx.F, s + e * 0.96); rod(ctx, Q, [0, y, WALL], [0, y, 0.2], 0.008, K.gapline); } }
}

/** Plain walls to the court and beside the restaurant, up to the roof. */
function backs({ B, F, near }) {
  const wall = (p, q, col) => { const Q = subFrame(F, p[0], p[1], q[0] - p[0], q[1] - p[1]), l = Math.hypot(q[0] - p[0], q[1] - p[1]); B.F = Q; B.use('stone'); B.pat = SMOOTH; B.quad(Q(0, CI.foot, 0), Q(l, CI.foot, 0), Q(l, ciRoof(...q), 0), Q(0, ciRoof(...p), 0), col); B.pat = 0; return [Q, l]; };
  for (let i = 0; i + 1 < CI.back.length; i++) wall(CI.back[i], CI.back[i + 1], K.plain); wall(...CI.gap, K.pink); const [W, L] = wall(...CI.west, K.pink); B.F = W; B.use('stone'); B.pat = SMOOTH;
  box(B, W, 0, L + 0.02, 440.6, 440.89, 0, 0.12, K.white, near ? 'fdt' : 'f'); box(B, W, 0, L + 0.02, 442.72, 442.8, 0, 0.09, K.white, near ? 'fd' : 'f'); B.pat = 0; B.use('paint'); box(B, W, 0, L + 0.02, 440.89, 440.95, 0, 0.15, K.sheet, 'fdt');
}

/** Part of a polygon on one side of a line: u or c (k) at most or at least v. */
const clip = (P, k, v, sign) => P.flatMap((p, i) => { const q = P[(i + 1) % P.length], a = sign * (p[k] - v), b = sign * (q[k] - v), t = a / (a - b); return [...(a >= 0 ? [p] : []), ...(a >= 0 !== b >= 0 && Math.abs(a - b) > 1e-12 ? [[p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]] : [])]; });
/** The roof: gravel that rises towards the west, a rim of dark metal over the streets; what stands on it. */
function roof(ctx) {
  const { B, F, near } = ctx, S = cuts(near, -0.1, END), o = CI.over, edge = (d) => S.map((s) => { const [u, c, nu, nc] = ciStreet(s); return [u + nu * d, c + nc * d]; }), [p, q] = CI.back, l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l], [, , mu, mc] = ciStreet(END), k = 1 / (1 + mu * n[0] + mc * n[1]);
  const corner = (d) => [p[0] + (mu + n[0]) * k * d, p[1] + (mc + n[1]) * k * d], lip = edge(o), P = [...lip.slice(0, -1), corner(o), [q[0] + n[0] * o, q[1] + n[1] * o], ...CI.back.slice(1), ...CI.next.slice(1), [-0.98, -6.02], [-0.1, 0]];
  const { u: U, c: C } = CI.roof, was = B.uvp; B.F = F; B.use('stone'); B.pat = 0; B.uvp = (v) => [v[0], v[2]];
  for (let j = 0; j + 1 < C.length; j++) { let Q = P; if (j) Q = clip(Q, 1, C[j], -1); if (j + 2 < C.length) Q = clip(Q, 1, C[j + 1], 1); for (let i = 0; i + 1 < U.length; i++) { let q_ = Q; if (i) q_ = clip(q_, 0, U[i], 1); if (i + 2 < U.length) q_ = clip(q_, 0, U[i + 1], -1); const I = q_.length > 2 ? earcut(q_.flat()) : [], v = (e) => F(q_[e][0], ciRoof(...q_[e]), q_[e][1]); for (let e = 0; e < I.length; e += 3) B.otri(v(I[e]), v(I[e + 1]), v(I[e + 2]), K.gravel, [0, 1, 0]); } }
  B.uvp = was; const top = Y.eaves[1] + 0.012, [e0] = Y.eaves; run(ctx, -0.1, END, [[0.36, e0], [o, e0], [o, top], [-0.12, top]], K.sheet, { ...PAINT, ends: 'l' });
  { const N = subFrame(F, p[0], p[1], q[0] - p[0], q[1] - p[1]), [c0] = N.inv(F(corner(o)[0], 0, corner(o)[1])); B.F = N; B.use('paint'); B.quad(N(c0, e0, o), N(l, e0, o), N(l, top, o), N(c0, top, o), K.sheet); B.oquad(N(c0, e0, o), N(l, e0, o), N(l, e0, 0), N(0, e0, 0), K.white, [0, -1, 0]); B.oquad(N(c0, top, o), N(l, top, o), N(l, top, -0.12), N(0, top, -0.12), K.sheet, [0, 1, 0]); B.oquad(N(l, e0, 0), N(l, e0, o), N(l, top, o), N(l, top, 0), K.sheet, N.dir(1, 0, 0));
    const g = at(F, END, e0, o), h = at(F, END, top, o), z = N(c0, e0, o), w = N(c0, top, o); B.oquad(g, z, w, h, K.sheet, dir(F, END, 0, 0, 1)); B.oquad(h, w, at(F, END, top, -0.12), N(0, top, -0.12), K.sheet, [0, 1, 0]); B.oquad(at(F, END, e0, 0), g, z, N(0, e0, 0), K.white, [0, -1, 0]); }
  { const [W, L] = [subFrame(F, ...CI.west[0], -CI.west[0][0], -CI.west[0][1]), Math.hypot(...CI.west[0])]; B.F = W; box(B, W, 0, L, e0, top, -0.1, 0.1, K.sheet, 'ftd'); }
  things(ctx);
}
function things({ B, F, near }) {
  const put = (u0, u1, c0, c1, y, col, faces = 'fblrt') => { B.F = F; B.use('paint'); B.pat = 0; box(B, F, u0, u1, ciRoof((u0 + u1) / 2, (c0 + c1) / 2) - 0.08, y, c0, c1, col, faces); };
  { const { box: b, cap: [u0, u1, c0, c1, y0, y1], flue } = CI.chimney, m = (c0 + c1) / 2; put(...b, K.concrete); B.use('stone'); B.pat = SMOOTH; box(B, F, u0, u1, b[4], y0, c0, c1, K.concrete, 'fblr'); for (const [c, s] of [[c0, -1], [c1, 1]]) B.oquad(F(u0 - 0.04, y0 - 0.02, c + s * 0.05), F(u1 + 0.04, y0 - 0.02, c + s * 0.05), F(u1 + 0.04, y1, m), F(u0 - 0.04, y1, m), K.vent, [0, 1, 0]); for (const [u, s] of [[u0, -1], [u1, 1]]) B.otri(F(u, y0, c0), F(u, y0, c1), F(u, y1, m), K.concrete, F.dir(s, 0, 0)); B.pat = 0; rod({ B }, F, [flue[0], y1 - 0.03, flue[1]], [flue[0], flue[2], flue[1]], 0.06, K.vent); if (near) { B.F = F; B.use('paint'); box(B, F, b[0] + 0.25, b[1] - 0.12, 443.44, 443.6, b[3], b[3] + 0.012, K.dark, 'f'); for (const y of [443.48, 443.53, 443.58]) box(B, F, b[0] + 0.25, b[1] - 0.12, y - 0.012, y, b[3], b[3] + 0.03, K.vent, 'ft'); } }
  { const { base: [u0, u1, c0, c1, y], at: [u, c], rings } = CI.vent; put(u0, u1, c0, c1, y, K.hatch); const p = F(u, 0, c); B.F = F; B.use('paint'); revolve(B, p[0], p[2], rings, near ? 14 : 6, K.vent); }
  { const [u0, u1, c0, c1, y, t] = CI.skylight, e = 0.18; put(u0, u1, c0, c1, y, K.hatch, 'fblr'); const a = [[u0, c1], [u1, c1], [u1, c0], [u0, c0]], b = [[u0 + e, c1 - e], [u1 - e, c1 - e], [u1 - e, c0 + e], [u0 + e, c0 + e]]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; B.oquad(F(a[i][0], y, a[i][1]), F(a[j][0], y, a[j][1]), F(b[j][0], t, b[j][1]), F(b[i][0], t, b[i][1]), K.dome, [0, 1, 0]); } B.oquad(...b.map(([u, c]) => F(u, t, c)), K.dome, [0, 1, 0]); }
  for (const [u, c, y] of CI.hatches) { put(u - 0.33, u + 0.33, c - 0.33, c + 0.33, y, K.hatch); if (near) { B.F = F; box(B, F, u - 0.27, u + 0.27, y, y + 0.05, c - 0.27, c + 0.27, K.dome, 'fblrt'); } }
}

export function buildCinemaModerne(B, { lod = 'near' } = {}) {
  const ctx = { B, F: ciFrame(), near: lod === 'near' };
  walls(ctx); for (const d of CI.doors) door(ctx, d); gate(ctx); canopy(ctx); if (ctx.near) tubes(ctx); backs(ctx); roof(ctx);
}

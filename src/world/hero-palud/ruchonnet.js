// Avenue Louis-Ruchonnet 23 to 31 (w31): the long house of flats of the twenties over the arches of the museums' square. Owner: hero-palud. Numbers, sources and what is assumed: ruchonnet-plan.js.
// Five floors over a row of garages behind round arches. Peach fields round the windows and grey ones between them, green shutters, three columns of rounded balconies in each half: iron railings, the top one a solid cream
// parapet that swings out of the band under the last floor. On the first floor a balcony on heavy consoles runs round the house. Hipped roofs over the wings, dormers, two loggias, a small forest of chimneys.
import earcut from 'earcut';
import { box, planeFan, rgb } from './geom.js';
import { LOUVRE, PAINTED, face } from './facade.js';
import { outlineOf, wall } from './kit.js';
import { rod } from './mercerie.js';
import { level as levelOf, paint, sheet as sheetOf, sweep as sweepOf } from './centrale31.js';
import { ceBow } from './centrale31-plan.js';
import { RU, ruEaves, ruFrame, ruSide, ruTiles, ruWalls } from './ruchonnet-plan.js';

const K = {
  peach: rgb('#c4b9a2'), grey: rgb('#b1b0a5'), band: rgb('#b8b7ae'), cream: rgb('#c5baa4'), orange: rgb('#bda27c'), green: rgb('#65735d'), slats: rgb('#73826a'), seam: rgb('#4c5943'), white: rgb('#d8dbd6'), door: rgb('#afb0aa'), groove: rgb('#7d7e77'), stone: rgb('#b3b4ac'), slab: rgb('#8f938a'), foot: rgb('#8f8d84'), coping: rgb('#7a6a55'),
  awning: rgb('#c29b5a'), yellow: rgb('#b0a068'), roll: rgb('#7d6038'), dark: rgb('#2a2725'), tile: rgb('#483c35'), pipe: rgb('#3b302a'), iron: rgb('#2c2e2e'), soffit: rgb('#c3b89f'), under: rgb('#a8a79c'), chimney: rgb('#a4a598'), pot: rgb('#8a5440'), reed: rgb('#968a7b'), red: rgb('#74342e'), blue: rgb('#31497f'), lead: rgb('#6f7376'), leaf: rgb('#5b4632'),
};
// (the shared kit with the painted render of this house and of its neighbour, ruchonnet19.js)
export const sweep = (ctx, Q, P, prof, col, o) => sweepOf(ctx, Q, P, prof, col, { pat: PAINTED, ...o }), sheet = (ctx, Q, P, col, o) => sheetOf(ctx, Q, P, col, { pat: PAINTED, ...o }), level = (ctx, Q, P, y, col, o) => levelOf(ctx, Q, P, y, col, { pat: PAINTED, ...o });
const { y: Y, axis: A, floors: FLOOR, sills: SILL, heads: HEAD, balcony: BA, shutter: SH, long: LO } = RU, [P0, P1] = RU.pavilion, S = RU.out, BAR = { step: 0.12, wide: 0.012, deep: 0.02 };
const W = (col, c = 0) => ({ pat: PAINTED, col, bar: K.white, reveal: col, c }), listed = (L, k, o) => L.some(([f, m]) => f === k && Math.abs(m - (o ?? 99)) < 0.02);
const pane = { cols: 4, barW: 0.016, mid: 0.07, edge: 0.1, depth: 0.2, head: true }, FINE = (u, y) => [0.75, y * 5], // slats every 4.4 cm
  windowAt = (u, k) => ({ ...pane, u, w: RU.window, y0: SILL[k], y1: HEAD[k], rows: 4 }), doorAt = (u, k) => ({ ...pane, u, w: RU.door, y0: FLOOR[k] + 0.06, y1: HEAD[k], rows: 5 });

// ---- the faces with fields: [from, to] on the plan, number of that edge in ruWalls(), how far the balconies stand out, fields [from, to, kind, middle, metres from the axis] along it
const front = [...RU.fields.map(([a, b, k, m]) => [A - b, A - a, k, m && A - m, m && -m]).reverse(), ...RU.fields.map(([a, b, k, m]) => [A + a, A + b, k, m && A + m, m])];
const part = (u0, u1) => front.filter(([a, b]) => a > u0 - 0.1 && b < u1 + 0.1).map(([a, b, k, m, o]) => [a - u0, b - u0, k, m && m - u0, o]);
const FACES = [
  { edge: 0, out: BA.out[1], fields: part(0, P0) }, { edge: 2, out: BA.out[0], fields: part(P0, P1) }, { edge: 4, out: BA.out[1], fields: part(P1, RU.end) },
  { edge: 5, out: BA.out[2], fields: RU.side.map(([a, b, k, m]) => [S - a, S - b, k, m && S - m]) }, { edge: 11, out: BA.out[2], fields: RU.side.map(([a, b, k, m]) => [b - RU.north, a - RU.north, k, m && m - RU.north]).reverse() },
].map((f) => ({ ...f, w: [ruWalls()[f.edge], ruWalls()[(f.edge + 1) % 12]], side: f.edge > 4 }));
/** Balconies of a face: middle, half its width, middles of its doors, metres from the axis. */
const balconies = (f) => f.fields.filter((q) => q[2] === 'b').map(([a, b, , m, o]) => (b - a > 4 ? { m, half: RU.double.half, doors: RU.double.doors.map((e) => m + e), arch: 1.1 } : { m, half: f.side ? BA.sideHalf : BA.half, doors: [m], arch: f.side ? 1 : 1.25, o }));

// ---- drawing
/** A prism: outline [[c, y], …] in a plane across the wall, from u0 to u1; what lies on the wall (c ≤ back) is left open. */
export function prism({ B }, Q, u0, u1, P, col, back = 0) {
  B.F = Q; B.use('stone'); B.pat = PAINTED; const I = earcut(P.flat()), n = P.length; let s = 0; P.forEach((p, i) => { const q = P[(i + 1) % n]; s += p[0] * q[1] - q[0] * p[1]; }); s = Math.sign(s);
  for (const [u, e] of [[u0, -1], [u1, 1]]) for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => Q(u, P[I[i + k]][1], P[I[i + k]][0])); B.otri(a, b, c, col, Q.dir(e, 0, 0)); }
  P.forEach((p, i) => { const q = P[(i + 1) % n]; if (p[0] <= back + 1e-6 && q[0] <= back + 1e-6) return; B.oquad(Q(u0, p[1], p[0]), Q(u1, p[1], p[0]), Q(u1, q[1], q[0]), Q(u0, q[1], q[0]), col, Q.dir(0, (p[0] - q[0]) * s, (q[1] - p[1]) * s)); }); B.pat = 0;
}
/** Iron bars along a line at the wall Q, from y0 to y1. */
export function bars({ B }, Q, line, y0, y1, col = K.iron, { step, wide, deep } = BAR) {
  const was = B.uvp; let run = 0;
  for (let i = 0; i + 1 < line.length; i++) { const [R, l] = ruSide(Q, [line[i], line[i + 1]]), r = run; B.F = R; B.use('bars'); B.pat = 1 + wide / step; B.uvp = (p) => [(r + R.inv(p)[0]) / step, deep / step]; B.quad(R(0, y0, 0), R(l, y0, 0), R(l, y1, 0), R(0, y1, 0), col); run += l; }
  B.uvp = was; B.pat = 0;
}
/** Railing of thin iron along a line, its top at h. */
function guard(ctx, Q, line, y, h) {
  if (!ctx.near) { sweep(ctx, Q, line, [[0, h - 0.05], [0, h]], K.iron, { mat: 'paint' }); return; }
  bars(ctx, Q, line, y + 0.09, h - 0.02); sweep(ctx, Q, line, [[0.02, h - 0.03], [0.02, h], [-0.02, h]], K.iron, { mat: 'paint' }); sweep(ctx, Q, line, [[0.012, y + 0.07], [0.012, y + 0.1]], K.iron, { mat: 'paint' });
}
/** A line d m inside an outline that begins and ends at the wall. */
const inside = (P, d) => { const c = P.reduce((a, p) => a + p[0], 0) / P.length; return P.map(([u, w]) => [u + Math.sign(c - u) * Math.min(d, Math.abs(c - u)), Math.max(0, w - d)]); };
/** A line moved d m to its right. */
export const beside = (P, d) => { const N = P.slice(1).map((b, i) => { const a = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(a[1] - b[1]) / l, (b[0] - a[0]) / l]; }); return P.map((p, i) => { const a = N[i - 1] ?? N[i], b = N[i] ?? a, k = 1 + a[0] * b[0] + a[1] * b[1]; return [p[0] + ((a[0] + b[0]) / k) * d, p[1] + ((a[1] + b[1]) / k) * d]; }); };
/** What the gaps [[edge, from, to], …] leave of a closed outline, as lines. */
function between(P, gaps) {
  const n = P.length, G = [...gaps].sort((a, b) => a[0] - b[0] || a[1] - b[1]), on = (i, m) => { const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [a[0] + ((b[0] - a[0]) * m) / l, a[1] + ((b[1] - a[1]) * m) / l]; };
  return G.map(([i, , to], k) => { const [j, from] = G[(k + 1) % G.length], L = [on(i, to)]; for (let e = i; e !== j;) { e = (e + 1) % n; L.push(P[e]); } L.push(on(j, from)); return L; });
}
/** Two leaves of green slats beside an opening half m wide each side of u; closed: before it. */
function leaves(ctx, Q, u, y0, y1, half, closed = false) {
  const { B, near } = ctx;
  if (!near) { face(ctx, Q, u - half - 0.03 - SH.w, u + half + 0.03 + SH.w, y0, y1, 0.015, K.green, PAINTED); return; }
  for (const s of [-1, 1]) {
    const [a, b] = closed ? [s * 0.008, s * 0.505] : [s * (half + 0.17), s * (half + 0.17 + SH.w)], p = u + Math.min(a, b), q = u + Math.max(a, b), c = closed ? 0.02 : 0.055;
    face(ctx, Q, p, q, y0, y1, c, K.slats, LOUVRE, FINE); B.F = Q; B.use('stone'); B.pat = PAINTED; box(B, Q, p, q, y0, y1, c - 0.035, c, K.green, 'lrtd'); box(B, Q, p, q, y0 + (y1 - y0) * 0.33, y0 + (y1 - y0) * 0.33 + 0.05, c, c + 0.006, K.seam, 'f'); B.pat = 0;
  }
}
const slab = ({ B }, Q, u, y) => { B.F = Q; B.use('stone'); B.pat = PAINTED; box(B, Q, u - 0.63, u + 0.63, y - 0.1, y, 0, 0.12, K.stone, 'flrtd'); B.pat = 0; };

// ---- balconies
/** One balcony with its iron railing: rounded slab on two scrolls, a rolled awning under it, here and there let down, or a mat of reeds behind the bars. */
function balcony(ctx, Q, { m, half, o }, out, k) {
  const { near } = ctx, y = FLOOR[k], h = BA.rails[k], bow = near ? ceBow(m - half, m + half, out, [BA.round, BA.round], 0, 0, 3) : [[m - half, 0], [m - half, out], [m + half, out], [m + half, 0]];
  if (!near) { sweep(ctx, Q, bow, [[0, y - BA.thick], [0, y]], K.slab); level(ctx, Q, bow, y, K.slab); guard(ctx, Q, inside(bow, 0.05), y, h); return; }
  sweep(ctx, Q, bow, [[-0.14, y - BA.thick - 0.04], [-0.03, y - 0.2], [0, y - 0.17], [0, y]], K.slab); level(ctx, Q, inside(bow, 0.14), y - BA.thick - 0.04, K.under, { up: -1 }); level(ctx, Q, bow, y, K.slab);
  const line = inside(bow, 0.07); guard(ctx, Q, line, y, h);
  for (const s of [-1, 1]) prism(ctx, Q, m + s * (half - 0.44) - 0.1, m + s * (half - 0.44) + 0.1, [[0, y - 0.3], [out - 0.36, y - 0.3], [out - 0.3, y - 0.42], [out - 0.36, y - 0.55], [out - 0.52, y - 0.6], [0.2, y - 0.86], [0, y - 0.92]], K.slab);
  if (o === undefined) return;
  // front: a ring in the middle of the bars, awnings, mats
  { const { B } = ctx, c = out - 0.05, ym = y + 0.56, at = (i, r) => { const a = (Math.PI * i) / 4; return Q(m + r * Math.cos(a), ym + r * Math.sin(a), c); }; B.F = Q; B.use('paint'); B.pat = 0; for (let i = 0; i < 8; i++) B.oquad(at(i, 0.15), at(i, 0.185), at(i + 1, 0.185), at(i + 1, 0.15), K.iron, Q.dir(0, 0, 1)); }
  if (listed(RU.mats, k, o)) sweep(ctx, Q, inside(bow, 0.1), [[0, y + 0.06], [0, h - 0.06]], K.reed, { pat: LOUVRE, flute: 5 });
  awning(ctx, Q, m, y - 0.34, out - 0.18, listed(RU.awnings, k - 1, o) && [0.62, 0.6]);
}
/** Awning before the wall, its top at (c, y): the rolled cloth with the valance under it; open [m out, m down]: the cloth hangs out from there. */
function awning({ B }, Q, m, y, c, open) {
  const w = 1.03; B.F = Q; B.use('paint'); B.pat = 0; box(B, Q, m - w, m + w, y - 0.13, y, c - 0.14, c, K.roll, 'flrd');
  const hem = (v, d) => { box(B, Q, m - w, m + w, v - 0.03, v, d - 0.03, d + 0.02, K.lead, 'fd'); box(B, Q, m - w, m + w, v - 0.2, v - 0.03, d, d + 0.006, K.yellow, 'fb'); };
  if (!open) { hem(y - 0.112, c + 0.02); return; }
  const a = [y - 0.05, c], b = [a[0] - open[1], c + open[0]]; B.oquad(Q(m - w, ...a), Q(m + w, ...a), Q(m + w, ...b), Q(m - w, ...b), K.awning, Q.dir(0, 1, 0.8)); hem(...b);
}
/** The top balcony: its parapet swings out of the wall in a double curve. */
function crown(ctx, Q, { m, half, o }, out) {
  const { near } = ctx, r = 0.35, R = BA.round, n = 3, y = FLOOR[4], top = Y.rail - 0.03, q = (i) => (Math.PI / 2) * (i / n);
  if (!near) { const bow = [[m - half - 0.2, 0], [m - half + 0.25, out], [m + half - 0.25, out], [m + half + 0.2, 0]]; sweep(ctx, Q, bow, [[0, y - 0.36], [0, top], [-0.15, top]], K.cream); level(ctx, Q, bow, y, K.stone); level(ctx, Q, bow, y - 0.36, K.under, { up: -1 }); return; }
  const left = [...Array.from({ length: n + 1 }, (_, i) => [-half - r + r * Math.sin(q(i)), r * (1 - Math.cos(q(i)))]), ...Array.from({ length: n }, (_, i) => [-half + R * (1 - Math.cos(q(i + 1))), r + (out - r) * Math.sin(q(i + 1))])], bow = [...left.map(([u, c]) => [m + u, c]), ...left.map(([u, c]) => [m - u, c]).reverse()];
  sweep(ctx, Q, bow, [[-0.16, y - 0.4], [0, y - 0.22], [0, top - 0.1]], K.cream); sweep(ctx, Q, bow, [[0, top - 0.1], [0.035, top - 0.09], [0.035, top], [-0.15, top]], K.coping); sweep(ctx, Q, bow, [[-0.15, top], [-0.15, y]], K.cream);
  level(ctx, Q, bow, y, K.stone); level(ctx, Q, inside(bow, 0.16), y - 0.4, K.under, { up: -1 });
  if (o !== undefined) awning(ctx, Q, m, y - 0.42, out - 0.18, listed(RU.awnings, 3, o) && [0.62, 0.6]);
}

// ---- the four sides with balconies
function sides(ctx, F) {
  const { B, near } = ctx, gaps = [];
  for (const f of FACES) {
    const [Q, L] = ruSide(F, f.w), bal = balconies(f), top = Y.cornice[0];
    for (const [a, b, kind, m, o] of f.fields) {
      const doors = kind === 'b' ? bal.find((q) => q.m === m).doors : [], shut = [0, 1, 2, 3, 4].map((k) => kind === 'w' && listed(RU.shut, k, o)), ks = [0, 1, 2, 3];
      wall(ctx, Q, a, b, Y.under, top, W(kind === 'g' ? K.grey : K.peach), kind === 'w' ? ks.filter((k) => !shut[k]).map((k) => windowAt(m, k)) : ks.flatMap((k) => doors.map((u) => doorAt(u, k))));
      if (kind === 'w') for (const k of [...ks, 4]) { leaves(ctx, Q, m, SILL[k], HEAD[k], RU.window / 2, shut[k]); if (near && k < 4) slab(ctx, Q, m, SILL[k]); else if (near) slab(ctx, Q, m, SILL[4]); }
      for (const u of doors) for (const k of ks) leaves(ctx, Q, u, FLOOR[k] + 0.07, HEAD[k], RU.door / 2 - 0.1);
    }
    // one lighter band between the first two floors, broken by the balconies
    let run = null; for (const [a, b, kind] of [...f.fields, [L, L, 'b']]) { if (kind !== 'b') run = [run?.[0] ?? a, b]; else if (run) { face(ctx, Q, ...run, ...Y.band, near ? 0.012 : 0.02, K.band, PAINTED); run = null; } }
    // top floor: flat arches, behind each balcony a niche with the door
    const high = f.fields.filter((q) => q[2] === 'w' && !listed(RU.shut, 4, q[4])).map((q) => ({ ...windowAt(q[3], 4), arch: true, rise: 0.12, seg: 4, rows: 3 })), niche = bal.flatMap((b) => b.doors.map((u) => ({ u, o: b.o, w: 2 * b.arch, y0: Y.rail, y1: 475.32, arch: true, rise: 0.95, seg: 8, kind: 'open', depth: 0.22, m: b.m })));
    wall(ctx, Q, 0, L, Y.rail, Y.soffit, W(K.orange), [...high, ...niche]);
    for (const n of niche) {
      const { o } = n, door = { ...pane, u: n.u, w: RU.high.w, y0: FLOOR[4] + 0.06, y1: RU.high.y1, arch: true, rise: RU.high.rise, seg: 6, rows: 5, edge: 0.15 }; gaps.push([f.edge, n.u - n.w / 2, n.u + n.w / 2]);
      if (near) { wall(ctx, Q, n.u - n.w / 2 - 0.05, n.u + n.w / 2 + 0.05, FLOOR[4], n.y1 + 0.05, W(K.orange, -n.depth), [door]); B.F = Q; B.use('paint'); B.pat = 0; planeFan(B, Q, outlineOf({ ...door, y0: RU.high.glass }, false), -n.depth - pane.depth + 0.065, K.white); B.use('stone'); B.pat = PAINTED; for (const s of [-1, 1]) { const u = n.u + (s * n.w) / 2; B.oquad(Q(u, FLOOR[4], 0), Q(u, FLOOR[4], -n.depth), Q(u, Y.rail, -n.depth), Q(u, Y.rail, 0), K.orange, Q.dir(-s, 0, 0)); } B.pat = 0; awning(ctx, Q, n.u, 475.47, 0.26, o === undefined ? null : listed(RU.awnings, 4, o) && [0.42, 0.12]); }
      else { B.F = Q; B.use('glass'); B.pat = 1; planeFan(B, Q, outlineOf({ ...door, y0: Y.rail, arch: false, w: 1.06 }, false), 0.03, K.dark); B.pat = 0; }
    }
    for (const b of bal) { for (const k of [1, 2, 3]) balcony(ctx, Q, b, f.out, k); crown(ctx, Q, b, f.out); }
  }
  // cornice round the house, the cream band over it with its coping
  const walls = ruWalls(), [c0, c1] = Y.cornice;
  if (near) sweep(ctx, F, walls, [[0, c0], [0.05, c0 + 0.02], [0.05, c0 + 0.1], [0.09, c0 + 0.14], [0.09, c1 - 0.03], [0, c1]], K.stone, { closed: true }); else sweep(ctx, F, walls, [[0.04, c0], [0.04, c1]], K.stone, { closed: true });
  for (const line of near ? between(walls, gaps) : [walls]) { const o = { closed: !near }; sweep(ctx, F, line, [[0, near ? c0 : c1], [0, Y.rail - 0.1]], K.cream, o); sweep(ctx, F, line, near ? [[0, Y.rail - 0.1], [0.05, Y.rail - 0.1], [0.05, Y.rail - 0.03], [0, Y.rail]] : [[0, Y.rail - 0.1], [0, Y.rail]], K.coping, o); }
}

// ---- ground floor, garages
function ground(ctx, F) {
  const { B, near } = ctx, R = RU.arch.r, [s0, s1, sw] = RU.smallWindow, [t0, t1, tw] = RU.slot, both = (L) => L.flatMap((o) => [-o, o]);
  for (const f of FACES) {
    const [Q, L] = ruSide(F, f.w); if (f.side) { wall(ctx, Q, 0, L, Y.foot, Y.under, W(K.orange)); continue; }
    const u0 = f.w[0][0], here = (L2) => L2.map((o) => [o, A + o - u0]).filter(([, u]) => u > 0 && u < L), blind = (o) => RU.blind.includes(o);
    const arches = here(both(RU.arches)).map(([o, u]) => ({ o, u, w: 2 * R, y0: Y.foot, y1: RU.arch.spring + R, arch: true, seg: 10, kind: 'open', depth: blind(o) ? 0.12 : 0.3 }));
    wall(ctx, Q, 0, L, Y.foot, Y.under, W(K.orange), [...arches, ...here(both(RU.small)).map(([, u]) => ({ u, w: sw, y0: s0, y1: s1, cols: 2, rows: 2, barW: 0.016, depth: 0.18 })), ...(near ? here(both(RU.slots)).map(([, u]) => ({ u, w: tw, y0: t0, y1: t1, kind: 'dark', depth: 0.15 })) : [])]);
    for (const a of arches) {
      if (!near) { if (!blind(a.o)) { B.F = Q; B.use('paint'); planeFan(B, Q, outlineOf(a, false), 0.03, K.door); } continue; }
      const ring = (r, i) => { const t = (Math.PI * i) / 10; return Q(a.u + r * Math.cos(t), RU.arch.spring + r * Math.sin(t), 0.006); }; B.F = Q; B.use('paint'); B.pat = 0; for (let i = 0; i < 10; i++) B.oquad(ring(R, i), ring(R + 0.05, i), ring(R + 0.05, i + 1), ring(R, i + 1), K.pipe, Q.dir(0, 0, 1));
      if (blind(a.o)) { wall(ctx, Q, a.u - R - 0.05, a.u + R + 0.05, Y.foot, a.y1 + 0.05, W(K.orange, -a.depth), [{ u: a.u, w: 1.7, y0: 455.6, y1: 456.65, cols: 3, rows: 1, barW: 0.03, depth: 0.08, head: true }]); continue; }
      paint(ctx, Q, a.u - R - 0.05, a.u + R + 0.05, Y.foot, a.y1 + 0.05, -a.depth - 0.1, -a.depth, K.door);
      for (let i = -4; i < 5; i++) paint(ctx, Q, a.u + i * 0.26 - (i ? 0.005 : 0.013), a.u + i * 0.26 + (i ? 0.005 : 0.013), Y.foot, a.y1, -a.depth, -a.depth + 0.004, i ? K.groove : K.dark);
      const disc = (r, d, col) => planeFan(B, Q, Array.from({ length: 10 }, (_, i) => [a.u + 0.52 + r * Math.cos((Math.PI * i) / 5), 456.25 + r * Math.sin((Math.PI * i) / 5)]), -a.depth + d, col); disc(0.15, 0.012, K.red); disc(0.115, 0.017, K.blue);
      { const c = -a.depth + 0.022, p = (s, t) => Q(a.u + 0.52 + (s * 0.105 + t * 0.017) * Math.SQRT1_2, 456.25 + (-s * 0.105 + t * 0.017) * Math.SQRT1_2, c); B.oquad(p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), K.red, Q.dir(0, 0, 1)); }
    }
  }
  // the short returns of the pavilions, from the ground to the eaves
  for (const i of [1, 3]) { const w = ruWalls(), [Q, l] = ruSide(F, [w[i], w[i + 1]]); for (const [y0, y1, col] of [[Y.foot, Y.under, K.orange], [Y.under, Y.cornice[0], K.grey], [Y.rail, Y.soffit, K.orange]]) face(ctx, Q, 0, l, y0, y1, 0, col, PAINTED); }
}

// ---- the long balcony of the first floor
function gallery(ctx, F) {
  const { near } = ctx, L = LO.line, t = LO.thick, y = FLOOR[0], [c0, c1] = LO.coping, ring = (d) => [...beside(L, d), [RU.end, L.at(-1)[1]], [RU.end, S], [P1, S], [P1, 0], [P0, 0], [P0, S], [0, S], [0, L[0][1]]];
  level(ctx, F, ring(-t + 0.02), y, K.stone); level(ctx, F, ring(LO.slab), Y.under, K.under, { up: -1 });
  if (near) {
    sweep(ctx, F, L, [[LO.slab, Y.under], [LO.slab, y - 0.03], [0.07, y]], K.stone, { caps: 'r' }); sweep(ctx, F, L, [[0.07, y], [0, LO.foot]], K.foot); sweep(ctx, F, L, [[0, LO.foot], [0, c0]], K.cream);
    sweep(ctx, F, L, [[0, c0], [0.025, c0], [0.025, c1], [-t - 0.02, c1], [-t - 0.02, c0], [-t, c0]], K.coping, { caps: 'r' }); sweep(ctx, F, L, [[-t, c0], [-t, y]], K.cream);
    { const [Q] = ruSide(F, [L.at(-1), [RU.end, L.at(-1)[1]]]); face(ctx, Q, 0, t, y, c0, 0, K.cream, PAINTED); }
  } else { sweep(ctx, F, L, [[LO.slab, Y.under], [LO.slab, y]], K.stone); sweep(ctx, F, L, [[LO.slab, y], [0, y], [0, c0]], K.cream); sweep(ctx, F, L, [[0, c0], [0, c1], [-t, c1]], K.coping); sweep(ctx, F, L, [[-t, c1], [-t, y]], K.cream); }
  // walls between the flats
  const mid = (u) => (u < P0 || u > P1 ? S : 0), flat = (Q, s, w, p) => { prism(ctx, Q, s - 0.075, s + 0.075, [[w, y], [p, y], [p, LO.wallTop - 0.5], [w, LO.wallTop]], K.peach, w); if (near) prism(ctx, Q, s - 0.11, s + 0.11, [[w, LO.wallTop], [p + 0.03, LO.wallTop - 0.5], [p + 0.03, LO.wallTop - 0.42], [w, LO.wallTop + 0.08]], K.coping, w); };
  for (const u of LO.walls) flat(F, u, mid(u), (u < 14.6 || u > 46.5 ? 2.17 : 1.67) - 0.04);
  const [Q] = ruSide(F, [[0, RU.north], [0, S]]); for (const c of LO.westWalls) flat(Q, c - RU.north, 0, 1.62);
  // consoles
  const block = (Q, s, e, back = 0) => (near ? prism(ctx, Q, s - 0.285, s + 0.285, [[back, Y.under], [e - 0.15, Y.under], [e - 0.15, 459.35], [0.8, 459.35], [0.8, 459], [0.7, 458.84], [0.42, 458.46], [back, 458.25]], K.stone, back) : prism(ctx, Q, s - 0.285, s + 0.285, [[back, Y.under], [e - 0.15, Y.under], [back, 458.3]], K.stone, back));
  for (const s of [-1, 1]) {
    for (const o of RU.consoles) if (o || s > 0) { const out = o > 17.43, [Q] = ruSide(F, out ? (s < 0 ? FACES[0].w : FACES[2].w) : FACES[1].w); block(Q, A + s * o - (out ? (s < 0 ? 0 : P1) : P0), out ? 1.84 : 1.8); }
    for (const o of RU.twins) for (const e of near ? [-RU.twin, RU.twin] : [0]) { const [Q] = ruSide(F, s < 0 ? FACES[0].w : FACES[2].w); block(Q, A + s * o + e - (s < 0 ? 0 : P1), 1.84, o < 20 && s * e < 0 ? -S : 0); }
  }
  const [E] = ruSide(F, FACES[3].w); if (near) { for (const c of RU.sideConsoles) { block(Q, c - RU.north, 1.72); block(E, S - c, 1.64); } for (const c of RU.eastConsoles) block(E, S - c, 1.64); }
}

// ---- the sides towards the court and the street behind
function court(ctx, F) {
  const { B, near } = ctx, w = ruWalls(), J = RU.stairs, n = RU.north, k = RU.court, [i, j] = RU.inner, plain = { ...pane, w: 0.95, cols: 2, rows: 3, barW: 0.018 };
  const row = (S, from) => S.flatMap((s) => [0, 1, 2, 3].filter((f) => f >= from).map((f) => ({ ...plain, u: s, y0: SILL[f], y1: HEAD[f] }))), low = (S) => S.map((s) => ({ ...plain, u: s, w: 0.8, y0: 461.95, y1: 462.75, rows: 1 }));
  for (const [e, S, ops] of [
    [6, RU.northEast.map((u) => RU.end - u), (s) => row(s, 0)], [7, RU.innerWindows.map((c) => c - n), (s) => [...low(s), ...row(s, 1)]], [8, RU.courtWindows.flatMap((o) => [j - A - o, j - A + o]), (s) => [...low(s), ...row(s, 1)]],
    [9, RU.innerWindows.map((c) => k - c), (s) => row(s, 1)], [10, RU.northWindows.map((u) => i - u), (s) => row(s, 2)],
  ]) { const [Q, L] = ruSide(F, [w[e], w[(e + 1) % 12]]); wall(ctx, Q, 0, L, Y.under - 0.2, Y.cornice[0], W(K.peach), ops(S)); wall(ctx, Q, 0, L, Y.rail, Y.soffit, W(K.orange), S.map((s) => ({ ...plain, u: s, y0: SILL[4], y1: HEAD[4], rows: 2 }))); }
  // stair houses, their windows between the floors
  for (const [e, s, h, d] of [[8, j - J.court[0], J.court[1], J.court[2]], [9, k - J.wings[0], J.wings[1], J.wings[2]], [7, J.wings[0] - n, J.wings[1], J.wings[2]]]) {
    const [Q] = ruSide(F, [w[e], w[(e + 1) % 12]]); wall(ctx, Q, s - h, s + h, Y.under + 0.4, Y.soffit, W(K.peach, d), [...J.sills.map((y) => ({ ...plain, u: s, w: 1, y0: y, y1: y + 1.35 })), { u: s, w: 1.2, y0: Y.under + 0.4, y1: 463.5, kind: 'door', leaf: K.leaf, panes: 1, depth: 0.25 }]);
    B.F = Q; B.use('stone'); B.pat = PAINTED; box(B, Q, s - h, s + h, Y.under + 0.4, Y.soffit, 0, d, K.peach, 'lr'); if (near) box(B, Q, s - h - 0.2, s + h + 0.2, 464.8, 464.95, d, d + 1.1, K.stone, 'flrtd'); B.pat = 0;
  }
}

// ---- roof
function roof(ctx, F) {
  const { B, near } = ctx, { eaves: E, slope: M, ridge: V, loggia: G, hips: H, dormer: D } = RU, y0 = Y.eaves, [a, b, , ] = E.u, [s, m] = E.south, [n, k] = E.north, w = M.wing, half = (b - a) / 2, um = (a + b) / 2, top = y0 + w * half, vu = b - (y0 + 0.04 + M.south * (m - V) - y0) / w, tile = (P) => sheet(ctx, F, P, K.tile, { mat: 'roof' });
  const wing = (u, c) => y0 + w * Math.min(u - a, b - u, s - c, c - n), [p0, p1] = H.terrace;
  for (const X of [(u) => u, (u) => 2 * A - u]) {
    const at = (P) => P.map(([u, c]) => [X(u), wing(u, c), c]), g = G.at[0], h = G.half;
    tile(at([[a, s], [g - h, s], [g - h, G.wall], [g + h, G.wall], [g + h, s], [b, s], [um, s - half]])); tile(at([[a, n], [b, n], [um, n + half]]));
    tile(at([[a, s], [a, p1], [a + 0.95, p1], [a + 0.95, p0], [a, p0], [a, n], [um, n + half], [um, s - half]]));
    tile([...at([[b, s], [um, s - half], [um, n + half], [b, n], [b, k]]), [X(vu), top - w * (vu - um), V], ...at([[b, m]])]);
    if (near) { const cap = (p, q) => ridge(ctx, F, [X(p[0]), wing(...p), p[1]], [X(q[0]), wing(...q), q[1]]); cap([um, s - half], [um, n + half]); for (const [p, q] of [[[a, s], [um, s - half]], [[b, s], [um, s - half]], [[a, n], [um, n + half]], [[b, n], [um, n + half]]]) cap(p, q); }
    loggia(ctx, F, X, g); for (const c of H.outer) hip(ctx, F, (d) => X(a + d), [[c - H.half, H.y], [c, H.top], [c + H.half, H.y]]);
    hip(ctx, F, (d) => X(a + d), [[H.pair[0] - H.half, H.y], [H.pair[0], H.top], [(H.pair[0] + H.pair[1]) / 2, H.valley], [H.pair[1], H.top], [H.pair[1] + H.half, H.y]], [p0, p1]);
    for (const c of H.inner) hip(ctx, F, (d) => X(b - d), [[c - H.half, H.y], [c, H.top], [c + H.half, H.y]]);
  }
  const u1 = 2 * A - b, v1 = 2 * A - vu, r = y0 + 0.04 + M.south * (m - V); tile([[b, y0 + 0.04, m], [u1, y0 + 0.04, m], [v1, r, V], [vu, r, V]]); tile([[b, y0, k], [u1, y0, k], [v1, r, V], [vu, r, V]]);
  if (near) { ridge(ctx, F, [vu, r, V], [v1, r, V]); for (const [p, q] of [[b, vu], [u1, v1]]) for (const [y, c] of [[y0 + 0.04, m], [y0, k]]) ridge(ctx, F, [p, y, c], [q, r, V], K.lead, 0.02); }
  // eaves: pale boards under them, gutter
  const walls = ruWalls(), edge = ruEaves(); B.F = F; B.use('stone'); B.pat = PAINTED; walls.forEach((p, i) => { const j = (i + 1) % 12; B.oquad(F(p[0], Y.soffit, p[1]), F(walls[j][0], Y.soffit, walls[j][1]), F(edge[j][0], Y.soffit, edge[j][1]), F(edge[i][0], Y.soffit, edge[i][1]), K.soffit, [0, -1, 0]); }); B.pat = 0;
  sweep(ctx, F, edge, near ? [[-0.13, Y.soffit], [-0.13, 475.7], [-0.02, 475.74], [0.01, 475.84], [0.01, Y.gutter], [-0.1, Y.gutter]] : [[0, Y.soffit], [0, Y.gutter]], K.pipe, { mat: 'paint', closed: true });
  // dormers of the middle: a level top, dark cheeks
  const south = (y) => m - (y - y0 - 0.04) / M.south, north = (y) => k + (y - y0) / M.north, [d0, d1] = D.window;
  const box1 = (h0, h1, edge, t2, back, S2, wins, red) => {
    const u0 = h0 + D.side, u1b = h1 - D.side, c = edge - S2 * D.back, Q = ruSide(F, S2 > 0 ? [[u0, c], [u1b, c]] : [[u1b, c], [u0, c]])[0], L = u1b - u0, foot = (S2 > 0 ? y0 + M.south * (m - c) : y0 + M.north * (c - k)) - 0.03, t1 = t2 - 0.13, deep = Math.abs(back(t1) - c);
    wall(ctx, Q, 0, L, foot, t1, { ...W(K.dark), reveal: K.white }, wins.map((u) => ({ ...pane, u: S2 > 0 ? u - u0 : u1b - u, w: 1, y0: d0, y1: d1, rows: 3, depth: 0.08 }))); B.F = Q; B.use('stone'); B.pat = PAINTED;
    for (const e of [0, L]) B.otri(Q(e, foot, 0), Q(e, t1, 0), Q(e, t1, -deep), K.dark, Q.dir(e ? 1 : -1, 0, 0)); box(B, Q, -D.side, L + D.side, t1, t2, -deep - 0.2, D.back, K.dark, near ? 'flrtd' : 'ft'); B.pat = 0;
    if (near && red !== undefined) paint(ctx, Q, red - u0 - 0.5, red - u0 + 0.5, d0 + 0.17, d1 + 0.02, -0.02, 0.02, K.red, 'flrtd');
  };
  RU.dormers.forEach(([u, v], i) => { const c = (u + v) / 2, wide = v - u > 3; box1(u, v, D.edge, wide ? D.wide : D.top, south, 1, wide ? [c - D.pair, c + D.pair] : [c], i === RU.red[0] ? c + RU.red[1] * D.pair : undefined); });
  for (const [u, v] of RU.courtDormers) box1(u, v, RU.courtEdge, 478.1, north, -1, [(u + v) / 2]);
  if (near) for (const [u, c] of RU.lights) { const y = (e) => y0 + 0.04 + M.south * (m - c - e) + 0.07; for (const [h, q, col, mat] of [[0.28, 0, K.lead, 'paint'], [0.22, 0.02, K.dark, 'glass']]) { B.F = F; B.use(mat); B.pat = 0; B.oquad(F(u - h, y(h) + q, c + h), F(u + h, y(h) + q, c + h), F(u + h, y(-h) + q, c - h), F(u - h, y(-h) + q, c - h), col, [0, 1, 0]); } }
  for (const [u0, u1b, c0, c1, t] of RU.boxes) { B.F = F; B.use('stone'); B.pat = PAINTED; box(B, F, u0, u1b, Math.min(ruTiles(u0, c0), ruTiles(u1b, c0), ruTiles(u0, c1), ruTiles(u1b, c1)) - 0.1, t, c0, c1, K.dark, 'fblrt', K.lead); B.pat = 0; }
  for (const [u0, u1b, c0, c1, t] of RU.chimneys) {
    const lo = Math.min(ruTiles(u0, c0), ruTiles(u1b, c0), ruTiles(u0, c1), ruTiles(u1b, c1)) - 0.1; B.F = F; B.use('stone'); B.pat = PAINTED;
    if (!near) { box(B, F, u0, u1b, lo, t, c0, c1, K.chimney, 'fblrt', K.pot); continue; }
    box(B, F, u0, u1b, lo, t - 0.36, c0, c1, K.chimney, 'fblr'); box(B, F, u0 - 0.05, u1b + 0.05, t - 0.36, t - 0.28, c0 - 0.05, c1 + 0.05, K.chimney, 'fblrtd'); box(B, F, u0 + 0.08, u1b - 0.08, t - 0.28, t - 0.05, c0 + 0.08, c1 - 0.08, K.pot, 'fblr'); box(B, F, u0 + 0.02, u1b - 0.02, t - 0.05, t, c0 + 0.02, c1 - 0.02, K.pot, 'fblrtd');
  }
  B.pat = 0;
}
/** Ridge tiles, or a strip of lead in a valley (lift: over the tiles). */
export function ridge({ B }, F, p, q, col = K.tile, lift = 0.09, mat = lift > 0.05 ? 'roof' : 'paint', half = 0.14) {
  const d = [q[0] - p[0], q[2] - p[2]], l = Math.hypot(...d) || 1, x = (-d[1] / l) * half, z = (d[0] / l) * half, at = (v, e, h) => F(v[0] + e * x, v[1] + h, v[2] + e * z), drop = lift > 0.05 ? -0.03 : 0.05; B.F = F; B.use(mat); B.pat = 0;
  for (const e of [-1, 1]) B.oquad(at(p, 0, lift), at(q, 0, lift), at(q, e, drop + lift * 0.1), at(p, e, drop + lift * 0.1), col, [0, 1, 0]);
}
/** Dormer of a wing under tiles of its own: u(d) = place d m up the slope from the eaves, outline = its eaves, ridges and valley along c. With a terrace [c0, c1] cut into the roof before it. */
function hip(ctx, F, u, outline, terrace = null) {
  const { B, near } = ctx, w = RU.slope.wing, y0 = Y.eaves, d0 = 0.95, d1 = 1.15, d2 = 2.15, back = (y) => (y - y0) / w, side = Math.sign(u(1) - u(0)), [c0, e0] = outline[0], [c1] = outline.at(-1), P = (d, y, c) => F(u(d), y, c), up = [0, 1, 0];
  B.F = F; B.use('roof'); B.pat = 0; outline.slice(1).forEach(([c, y], i) => { const [p, yp] = outline[i], at = (v, h) => (h > RU.hips.valley + 0.1 ? d2 : d0); B.oquad(P(at(p, yp), yp, p), P(at(c, y), y, c), P(back(y), y, c), P(back(yp), yp, p), K.tile, up); });
  for (let i = 1; i < outline.length; i += 2) { const [p, yp] = outline[i - 1], [c, y] = outline[i], [q, yq] = outline[i + 1]; B.otri(P(d0, yp, p), P(d0, yq, q), P(d2, y, c), K.tile, up); }
  // front with its window or doors, cheeks
  const [Q] = ruSide(F, side > 0 ? [[u(d1), c0 + 0.12], [u(d1), c1 - 0.12]] : [[u(d1), c1 - 0.12], [u(d1), c0 + 0.12]]), L = c1 - c0 - 0.24, foot = terrace ? RU.hips.floor : y0 + w * d1 - 0.05, tops = outline.filter((_, i) => i % 2).map(([c]) => (side > 0 ? c - c0 - 0.12 : c1 - 0.12 - c));
  wall(ctx, Q, 0, L, foot, e0 - 0.02, W(terrace ? K.cream : K.dark), tops.map((s) => ({ ...pane, u: s, w: terrace ? 1.1 : 1.15, y0: terrace ? foot + 0.06 : 477.05, y1: 478.2, rows: terrace ? 4 : 2, depth: 0.1 })));
  B.F = F; B.use('stone'); B.pat = PAINTED; for (const [c, e] of [[c0 + 0.12, -1], [c1 - 0.12, 1]]) B.otri(P(d1, y0 + w * d1, c), P(d1, e0, c), P(back(e0), e0, c), K.dark, F.dir(0, 0, e)); B.pat = 0;
  if (near) { const S = ruSide(F, side > 0 ? [[u(d0), c0], [u(d0), c1]] : [[u(d0), c1], [u(d0), c0]])[0]; paint(ctx, S, 0, c1 - c0, e0 - 0.1, e0, -0.12, 0.02, K.pipe, 'fdlr'); }
  if (!terrace) return;
  const [t0, t1] = terrace, fl = RU.hips.floor; level(ctx, F, [[u(0), t0], [u(d1), t0], [u(d1), t1], [u(0), t1]], fl + 0.01, K.stone);
  B.F = F; B.use('stone'); B.pat = PAINTED; for (const [c, e] of [[t0, 1], [t1, -1]]) { B.oquad(P(0.1, fl, c), P(d1, fl, c), P(d1, y0 + w * d1 + 0.12, c), P(0.1, fl + 0.3, c), K.cream, F.dir(0, 0, e)); B.oquad(P(0.1, fl, c - e * 0.1), P(d1, fl, c - e * 0.1), P(d1, y0 + w * d1 + 0.12, c - e * 0.1), P(0.1, fl + 0.3, c - e * 0.1), K.cream, F.dir(0, 0, -e)); B.oquad(P(0.1, fl + 0.3, c), P(d1, y0 + w * d1 + 0.12, c), P(d1, y0 + w * d1 + 0.12, c - e * 0.1), P(0.1, fl + 0.3, c - e * 0.1), K.coping, up); } B.pat = 0;
  { const S = ruSide(F, side > 0 ? [[u(0.2), t0], [u(0.2), t1]] : [[u(0.2), t1], [u(0.2), t0]])[0]; guard(ctx, S, [[0.02, 0], [t1 - t0 - 0.02, 0]], fl, 476.95); }
}
/** Loggia in the south hip of a wing: two doors under a tiled roof of its own, terrace to the edge of the roof. */
function loggia(ctx, F, X, g) {
  const { B, near } = ctx, G = RU.loggia, w = RU.slope.wing, y0 = Y.eaves, s = RU.eaves.south[0], fl = y0 + 0.01, slope = (c) => y0 + w * (s - c), back = (y) => s - (y - y0) / w, F2 = X(1) > X(0) ? 1 : -1, u = (e) => X(g + e), up = [0, 1, 0], { half: h, open: q, front: f, wall: c0, y, top, apex } = G;
  B.F = F; B.use('roof'); B.pat = 0; B.otri(F(u(-h), y, f), F(u(h), y, f), F(u(0), top, apex), K.tile, up); for (const e of [-1, 1]) B.oquad(F(u(e * h), y, f), F(u(0), top, apex), F(u(0), top, back(top)), F(u(e * h), y, back(y)), K.tile, up);
  const Q = ruSide(F, F2 > 0 ? [[u(-h), c0], [u(h), c0]] : [[u(h), c0], [u(-h), c0]])[0], C = h * 2;
  wall(ctx, Q, 0, C, fl, y - 0.04, W(K.cream), [-1, 1].map((e) => ({ ...pane, u: h + e * G.doors, w: 0.95, y0: fl + 0.06, y1: 477.95, rows: 4, depth: 0.12 })));
  if (near) for (const [p, d] of [[-1.68, 0.24], [0, 0.42], [1.68, 0.24]]) face(ctx, Q, h + p - d, h + p + d, fl + 0.08, 477.95, 0.045, K.slats, LOUVRE, FINE);
  B.F = F; B.use('stone'); B.pat = PAINTED;
  for (const e of [-1, 1]) {
    const out = F.dir(e * F2, 0, 0); B.otri(F(u(e * h), slope(c0) - 0.05, c0), F(u(e * h), y, c0), F(u(e * h), y, back(y)), K.dark, out);
    // low wall beside the terrace, falling with the roof
    const c1 = 1.5, P = (d, v, c) => F(u(e * d), v, c), a = slope(c0) + 0.32, b = slope(c1) + 0.3; B.oquad(P(h, fl, c0), P(h, fl, c1), P(h, b, c1), P(h, a, c0), K.stone, out); B.oquad(P(q, fl, c0), P(q, fl, c1), P(q, b, c1), P(q, a, c0), K.cream, F.dir(-e * F2, 0, 0)); B.oquad(P(q, b, c1), P(h, b, c1), P(h, a, c0), P(q, a, c0), K.coping, up); B.oquad(P(q, fl, c1), P(h, fl, c1), P(h, b, c1), P(q, b, c1), K.cream, F.dir(0, 0, 1));
  }
  B.pat = 0; level(ctx, F, [[u(-q), c0], [u(q), c0], [u(q), 1.6], [u(-q), 1.6]], fl, K.stone); level(ctx, F, [[u(-h), c0], [u(h), c0], [u(h), f], [u(-h), f]], y - 0.05, K.soffit, { up: -1 });
  const R = ruSide(F, F2 > 0 ? [[u(-h), f], [u(h), f]] : [[u(h), f], [u(-h), f]])[0]; paint(ctx, R, -0.02, C + 0.02, y - 0.1, y + 0.01, -0.06, 0.02, K.pipe, near ? 'flrd' : 'f');
  if (near) { paint(ctx, R, 0.4, C - 0.4, y - 0.28, y - 0.13, 0.06, 0.3, K.yellow, 'fblrtd'); }
  guard(ctx, R, [[h - q + 0.02, 1.48 - f], [h + q - 0.02, 1.48 - f]], fl, 476.95);
}

/** Downpipes: from the gutter back to the wall, down behind the long balcony and on to the pavement. */
function pipes(ctx, F) {
  for (const u of RU.pipes) { const pav = u < P0 || u > P1, c = (pav ? S : 0) + 0.1, e = RU.eaves.south[pav ? 0 : 1] - 0.12; rod(ctx, F, [u, 475.72, e], [u, 475.25, c], 0.05, K.pipe); rod(ctx, F, [u, 475.27, c], [u, FLOOR[0], c], 0.05, K.pipe); rod(ctx, F, [u, Y.under, c], [u, 453.6, c], 0.05, K.pipe); }
}

export function buildRuchonnet(B, { lod = 'near' } = {}) {
  const ctx = { B, near: lod === 'near', plain: PAINTED }, F = ruFrame();
  ground(ctx, F); sides(ctx, F); gallery(ctx, F); court(ctx, F); roof(ctx, F); if (ctx.near) pipes(ctx, F); B.pat = 0;
}

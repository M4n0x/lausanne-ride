// Avenue Louis-Ruchonnet 1 (w35): the former hotel at the east end of the row over the station square and the low house with a round end at its tip. Owner: hero-palud. Numbers, sources and what is assumed: ruchonnet1-plan.js.
// Cream render over a base of squared stone in broad pale joints; the ground floor in grooves; over it three floors of brown wooden windows, the first under round hoods, the second under straight ones, a low guard of wrought iron before each. A cornice on scroll consoles
// all round. On the square the front steps forward: there a bay with leaded glass curves out, and the stairs have two columns of small windows. Along the avenue every third axis has twin doors to a balcony, of stone and of iron in turn, on big scrolls.
import { bandAlong, box, planeFan, revolve, rgb, scale, subFrame } from './geom.js';
import { GROOVED, LOUVRE, PAINTED, SQUARED, face } from './facade.js';
import { wall } from './kit.js';
import { rod } from './mercerie.js';
import { paint } from './centrale31.js';
import { ceSide } from './centrale31-plan.js';
import { beside, level, prism, sheet, sweep } from './ruchonnet.js';
import { GUARD } from '../walls/ironwork.js';
import { R1, r1Along, r1Arc, r1Edge, r1Frame, r1NorthWest, r1Round, r1TipEdge } from './ruchonnet1-plan.js';

const K = {
  field: rgb('#cfc6b5'), frame: rgb('#cbc0ab'), trim: rgb('#c8baa0'), low: rgb('#cbc0ab'), rock: rgb('#a89e84'), shut: rgb('#766d55'), foot: rgb('#b9b8ac'), block: rgb('#b9b193'), slab: rgb('#c6c6bf'), line: rgb('#a89c84'), under: rgb('#7c7362'), shutter: rgb('#ad8f70'), wood: rgb('#774b2a'), iron: rgb('#7a482d'), lead: rgb('#73797b'), hole: rgb('#2b2a28'), vent: rgb('#aaa592'), arch: rgb('#afa58b'), door: rgb('#74432b'),
  ledge: rgb('#c3c0b4'), gutter: rgb('#8c9484'), rim: rgb('#7d776d'), roof: rgb('#86847e'), tip: rgb('#8b8a86'), box: rgb('#8e908d'), stack: rgb('#4d4844'), green: rgb('#7c9788'), brick: rgb('#6d443a'), cap: rgb('#7b7d7c'), metal: rgb('#c9cac3'), milky: rgb('#a3abad'), pipe: rgb('#b9ad93'),
};
const F = r1Frame(), { y: Y, floors: FLOORS, casing: CA, groove: G, tip: T } = R1, on = (w) => ceSide(F, w), W = (col, o = {}) => ({ pat: PAINTED, col, bar: K.wood, reveal: K.trim, ...o });
const WEST = on(R1.west), EAST = on(R1.east), GABLE = on(R1.gable), AVENUE = on(R1.avenue), SOUTH = on(T.south), NORTH = on(T.north), AXES = Array.from({ length: R1.axis.n }, (_, k) => R1.axis.first + R1.axis.step * k), TOP = Y.soffit + 0.08;

// ---- small parts
export const plate = ({ B }, Q, a, b, y0, y1, c0, c1, col, faces = 'flrtd') => { B.F = Q; B.use('stone'); B.pat = PAINTED; box(B, Q, a, b, y0, y1, c0, c1, col, faces); B.pat = 0; };
/** Draws with coordinates k times as large as metres, counted from the height y. */
const scaled = ({ B }, Q, k, y, draw) => { const was = B.uvp; B.uvp = (p) => { const q = Q.inv(p); return [q[0] * k, (q[1] - y) * k]; }; draw(); B.uvp = was; };
/** Render with level grooves. */
const grooves = (ctx, Q, a, b, y0, y1) => face(ctx, Q, a, b, y0, y1, 0, K.low, GROOVED, (u, y) => [u / G.step, (y - G.y) / G.step]);
/** A thin line round a panel, on a face c m out. */
export const outline = (ctx, Q, a, b, y0, y1, t = 0.014, c = 0, col = K.line) => { for (const [p, q, h, k] of [[a, b, y0, y0 + t], [a, b, y1 - t, y1], [a, a + t, y0 + t, y1 - t], [b - t, b, y0 + t, y1 - t]]) face(ctx, Q, p, q, h, k, c + 0.004, col, PAINTED); };
/** The four inner faces of a field that lies back to c. */
const niche = ({ B }, Q, a, b, y0, y1, c, col) => { B.F = Q; B.use('stone'); B.pat = PAINTED; for (const [p, q, d] of [[[a, y0], [a, y1], [1, 0, 0]], [[b, y0], [b, y1], [-1, 0, 0]], [[a, y0], [b, y0], [0, 1, 0]], [[a, y1], [b, y1], [0, -1, 0]]]) B.oquad(Q(...p, c), Q(...q, c), Q(...q, 0), Q(...p, 0), col, Q.dir(...d)); B.pat = 0; };
/** Opening with two leaves of brown wood. */
const leaves = (s, [y0, y1], o = {}) => ({ u: s, w: 2 * R1.half, y0, y1, cols: 2, rows: 1, mid: 0.075, barW: 0.04, edge: 0.09, head: true, depth: R1.deep, trim: false, sill: false, ...o });
/** Frame round an opening, in two steps, from the height `from` up and over it; deep: so far behind the face it begins. */
function casing({ B }, Q, s, h, from, y1, { w = CA.w, deep = 0 } = {}) { B.F = Q; B.use('stone'); B.pat = PAINTED; const P = (e) => [[s - h - e, from], [s - h - e, y1 + e], [s + h + e, y1 + e], [s + h + e, from]]; bandAlong(B, Q, P(0), w - 0.08, CA.out + deep, K.frame, { c: -deep }); bandAlong(B, Q, P(w - 0.08), 0.08, CA.out + 0.035 + deep, K.trim, { c: -deep }); B.pat = 0; }
/** Low guard of wrought iron before a window, its ends bent back to the wall (the iron is drawn by the material, ironwork.js). */
function guard({ B }, Q, s, y, out = 0.16) {
  const was = B.uvp, { half: h, height } = GUARD; B.F = Q; B.use('bars'); B.pat = GUARD.kind; B.uvp = (p) => { const q = Q.inv(p); return [q[0] - s + Math.sign(q[0] - s) * (out - q[2]), q[1] - y]; };
  B.quad(Q(s - h, y, out), Q(s + h, y, out), Q(s + h, y + height, out), Q(s - h, y + height, out), K.iron); for (const e of [-1, 1]) B.oquad(Q(s + e * h, y, 0), Q(s + e * h, y, out), Q(s + e * h, y + height, out), Q(s + e * h, y + height, 0), K.iron, Q.dir(e, 0, 0));
  B.uvp = was; B.pat = 0;
}
/** Level cornice of a hood. */
const shelf = (ctx, Q, s, [half, y0, y1, out]) => { if (ctx.near) prism(ctx, Q, s - half, s + half, [[0, y0 - 0.03], [out * 0.5, y0], [out * 0.7, y0 + 0.045], [out, y0 + 0.055], [out, y1], [0, y1]], K.trim); else plate(ctx, Q, s - half, s + half, y0, y1, 0, out, K.trim, 'fd'); };
/** Low arch on it: half span, crown, thickness, m out; the field under it lies `back` m before the wall. */
function arched({ B }, Q, s, y, [half, crown, ring, out], back, n = 7) {
  const h = crown - y, r = (half * half + h * h) / (2 * h), m = crown - r, i = r - ring, a = Math.asin(half / r), b = Math.acos((y - m) / i), P = (R, w, k, c) => { const e = w * ((2 * k) / n - 1); return Q(s + R * Math.sin(e), m + R * Math.cos(e), c); }, front = Q.dir(0, 0, 1);
  B.F = Q; B.use('stone'); B.pat = PAINTED;
  for (let k = 0; k < n; k++) { const e = (2 * (k + 0.5)) / n - 1, up = Q.dir(Math.sin(a * e), Math.cos(a * e), 0); B.oquad(P(i, b, k, out), P(i, b, k + 1, out), P(r, a, k + 1, out), P(r, a, k, out), K.trim, front); B.oquad(P(r, a, k, out), P(r, a, k + 1, out), P(r, a, k + 1, 0), P(r, a, k, 0), K.trim, up); B.oquad(P(i, b, k, out), P(i, b, k + 1, out), P(i, b, k + 1, back), P(i, b, k, back), K.trim, up.map((v) => -v)); }
  planeFan(B, Q, Array.from({ length: n + 1 }, (_, k) => { const e = b * ((2 * k) / n - 1); return [s + i * Math.sin(e), m + i * Math.cos(e)]; }), back, K.trim); B.pat = 0;
}
/** Lead between the small panes of a window. */
function leaded(ctx, Q, s, w, [y0, y1], c) { const n = Math.max(2, Math.round((y1 - y0) / 0.36)), t = 0.007; for (const e of [-1, 1]) paint(ctx, Q, s + (e * w) / 6 - t, s + (e * w) / 6 + t, y0, y1, c, c + 0.012, K.lead); for (let i = 1; i < n; i++) { const y = y0 + ((y1 - y0) * i) / n; paint(ctx, Q, s - w / 2, s + w / 2, y - t, y + t, c, c + 0.014, K.lead); } }
/** Iron or stone console under a cornice, and the small block over it. */
const corbel = (ctx, Q, s, P, half) => prism(ctx, Q, s - half, s + half, P, K.trim);

// ---- walls
/** What stands round a window of the floor k. */
function dressed(ctx, Q, s, k, { hood = true } = {}) {
  const { near } = ctx, [y0, y1] = FLOORS[k], H = R1.hood;
  if (hood && k === 0) { shelf(ctx, Q, s, H.level); if (near) arched(ctx, Q, s, H.level[2], H.arch, 0.1); } if (hood && k === 1) shelf(ctx, Q, s, H.straight);
  if (!near) return; casing(ctx, Q, s, R1.half, [Y.strip, H.level[2], H.block[1]][k], y1); plate(ctx, Q, s - R1.sill.half, s + R1.sill.half, y0 - R1.sill.h, y0, 0, R1.sill.out, K.trim); guard(ctx, Q, s, y0);
  if (hood && k === 1) plate(ctx, Q, s - H.block[0], s + H.block[0], H.straight[2], H.block[1], 0, H.block[2], K.trim, 'flrt'); if (k === 2) plate(ctx, Q, s - H.apron[0], s + H.apron[0], H.apron[1], H.apron[2], 0, 0.03, K.trim);
}
/** The floors over the ground floor, from s0 to s1. */
function floors(ctx, Q, s0, s1, axes, { from = 0, y0 = Y.band[0], extra = [] } = {}) {
  const N = [0, 1, 2].slice(from); wall(ctx, Q, s0, s1, y0, TOP, W(K.field), [...axes.flatMap((s) => N.map((k) => leaves(s, FLOORS[k]))), ...extra]); for (const s of axes) for (const k of N) dressed(ctx, Q, s, k);
}
/** Ground floor in grooves: round every window a smooth field that lies back. */
function ground(ctx, Q, s0, s1, axes, y1 = Y.band[0]) {
  if (!ctx.near) { scaled(ctx, Q, 1 / G.step, G.y, () => wall(ctx, Q, s0, s1, Y.base, y1, W(K.low, { pat: GROOVED }), axes.map((s) => leaves(s, R1.ground)))); return; }
  let a = s0; for (const s of [...axes, null]) { const b = s === null ? s1 : s - R1.field; grooves(ctx, Q, a, b, Y.base, G.top); face(ctx, Q, a, b, G.top, y1, 0, K.low, PAINTED); if (s === null) break; a = s + R1.field;
    const [y0, y2] = R1.ground, c = -R1.back, [h, t, out] = R1.sill.low; wall(ctx, Q, b, a, Y.base, y1, W(K.low, { c }), [leaves(s, R1.ground, { depth: R1.deep + c })]); niche(ctx, Q, b, a, Y.plinth + 0.02, y1 - 0.03, c, K.low);
    outline(ctx, Q, s - R1.half, s + R1.half, Y.plinth + 0.05, y0 - t - 0.02, 0.014, c); outline(ctx, Q, s - 0.5, s + 0.5, y2 + 0.16, y2 + 0.33, 0.014, c); plate(ctx, Q, s - h, s + h, y0 - t, y0, c, out, K.trim, 'flrtd'); }
}
/** Base of squared stone over a rendered foot, with its arched openings; run: place of s = 0 along the whole wall, so that the stones go on from one piece to the next. */
function base(ctx, Q, s0, s1, list = [], { y1 = Y.base, foot = Y.stone, run = 0 } = {}) {
  const { near, B } = ctx, rise = R1.arch, was = B.uvp, O = list.map(([s, w, y0, top, kind]) => { const o = { ...leaves(s, [y0, top]), w, arch: true, rise, seg: 5, mid: 0.05, edge: 0.07, depth: 0.3, drape: 0, bar: K.wood }; return kind === 'd' ? { ...o, kind: 'door', leaf: K.door, bar: K.door, panes: 1 } : kind === 's' ? { ...o, kind: near ? 'dark' : 'door', leaf: K.shutter } : kind === 'c' ? { ...o, kind: near ? 'dark' : 'door', leaf: K.shut, rise: 0.12 } : o; });
  B.uvp = (p) => { const q = Q.inv(p); return [q[0] + run, q[1] - R1.joint]; }; wall(ctx, Q, s0, s1, Y.foot, y1, { pat: SQUARED, col: K.rock, reveal: K.block }, O); B.uvp = was;
  if (foot) { let a = s0; for (const d of [...list.filter((o) => o[4] === 'd').sort((p, q) => p[0] - q[0]), null]) { const b = d ? d[0] - d[1] / 2 : s1; plate(ctx, Q, a, b, Y.foot, foot, 0, 0.03, K.foot, near ? 'flrt' : 'f'); if (!d) break; a = d[0] + d[1] / 2; } }
  if (!near) return;
  for (const [s, w, y0, top, kind] of list) {
    const a = s - w / 2, b = s + w / 2, y = top - rise; if (kind === 's') for (const [p, q] of [[a, s - 0.006], [s + 0.006, b]]) face(ctx, Q, p, q, y0, y, -0.07, K.shutter, LOUVRE, (u, h) => [0.75, h * 5]);
    if (kind === 'c') face(ctx, Q, a, b, y0, top, -0.09, K.shut, PAINTED); if (kind === 'd') { const [p, q] = R1.pane; paint(ctx, Q, a, b, q, top, -0.3, -0.2, K.door, 'fd'); paint(ctx, Q, a, b, y0, p, -0.3, -0.2, K.door, 'ft'); }
    if (kind === 'w') for (const [p, q, f] of [[a, a + 0.07, 'fr'], [b - 0.07, b, 'fl']]) plate(ctx, Q, p, q, y0, y, -0.22, -0.03, K.shutter, f);
    if (kind === 'w' || kind === 's') plate(ctx, Q, a - 0.05, b + 0.05, y0 - 0.38, y0, 0, 0.06, K.block);
    if (kind !== 'c') for (let i = 0; i < 5; i++) { const x = s + (i - 2) * w * 0.21, e = (i - 2) * 0.045, h = y + rise * Math.sqrt(Math.max(0, 1 - ((x - s) / (w / 2 + 0.03)) ** 2)) + 0.03, m = w * 0.095; B.F = Q; B.use('stone'); B.pat = PAINTED; B.quad(Q(x - m, h, 0.012), Q(x + m, h, 0.012), Q(x + m + e + 0.015, h + 0.27, 0.012), Q(x - m + e - 0.015, h + 0.27, 0.012), K.arch); B.pat = 0; }
  }
}
/** String course over the ground floor and the plinth under it, along a line of the plan. */
const course = (ctx, P, o) => sweep(ctx, F, P, ctx.near ? [[0, Y.band[0] - 0.03], [0.07, Y.band[0]], [0.12, Y.band[0] + 0.07], [0.12, Y.band[1]], [0, Y.band[1]]] : [[0, Y.band[0]], [0.12, Y.band[0]], [0.12, Y.band[1]]], K.trim, { caps: ctx.near ? 'lr' : '', ...o });
const plinth = (ctx, P, o) => sweep(ctx, F, P, ctx.near ? [[0, Y.base - 0.02], [0.06, Y.base], [0.06, Y.plinth], [0, Y.plinth + 0.02]] : [[0.05, Y.base], [0.05, Y.plinth]], K.trim, { caps: ctx.near ? 'lr' : '', ...o });

function south(ctx) {
  const { near } = ctx, [Q] = WEST, [E, L] = EAST, st = R1.stairs, [z0, z1] = st.zone, b = R1.bay.from, run = (w, s0, s1) => [r1Along(w, s0), r1Along(w, s1)], wide = R1.west[1][0];
  base(ctx, Q, -R1.past, wide, R1.base.west); ground(ctx, Q, -R1.past, wide, R1.windows.west); floors(ctx, Q, -R1.past, wide, R1.windows.west);
  const D = R1.base.east, part = (s0, s1) => D.filter((o) => o[0] > s0 && o[0] < s1); base(ctx, E, b, z0, part(b, z0)); base(ctx, E, z0, z1, part(z0, z1), { y1: st.sill }); base(ctx, E, z1, L, part(z1, L));
  const A = R1.windows.east; ground(ctx, E, b, z0, A.filter((s) => s < z0)); ground(ctx, E, z1, L, A.filter((s) => s > z1)); floors(ctx, E, b, z0, A.filter((s) => s < z0)); floors(ctx, E, z1, L, A.filter((s) => s > z1));
  const [P0, P1, P2] = R1.bay.line, W0 = r1Along(R1.west, -R1.past); course(ctx, [W0, P0, P1]); plinth(ctx, [W0, P0, P1, P2]); course(ctx, run(R1.east, b - 0.25, z0 + 0.2)); plinth(ctx, run(R1.east, b - 0.22, z0 + 0.2)); course(ctx, run(R1.east, z1 - 0.05, L)); plinth(ctx, run(R1.east, z1 - 0.05, L));
  // the small windows of the stairs, each with a sill; hoods over some of them
  const O = st.columns.flatMap(([s, w, rows]) => rows.map((r) => leaves(s, r, { w, cols: 1, edge: 0.07, drape: near ? 3 : 0 }))); wall(ctx, E, z0, z1, st.sill, TOP, W(K.field), O); plate(ctx, E, z0 - 0.03, z1 + 0.03, st.sill, st.sill + 0.25, 0, 0.13, K.trim, near ? 'flrtd' : 'f');
  for (const [s, y0, y1, crown] of st.hoods) { shelf(ctx, E, s, [0.64, y0, y1, 0.2]); if (near && crown) arched(ctx, E, s, y1, [0.58, crown, 0.13, 0.22], 0.13, 5); }
  if (near) for (const [s, w, rows] of st.columns) for (const [i, r] of rows.entries()) { leaded(ctx, E, s, w - 0.1, r, -R1.deep); casing(ctx, E, s, w / 2, r[0], r[1], { w: 0.14 }); if (i) plate(ctx, E, s - w / 2 - 0.1, s + w / 2 + 0.1, r[0] - 0.1, r[0], 0, 0.1, K.trim); }
  // slab under the last window of the base, holes of the cellar in the foot
  if (near) { plate(ctx, E, 9.46, 10.51, 448.3, 448.74, 0, 0.05, K.slab); for (const [q, list] of [[Q, R1.base.west], [E, R1.base.east]]) for (const [s, , , , kind] of list) if (kind === 'w' || kind === 's') face(ctx, q, s - 0.12, s + 0.12, 448.0, 448.22, 0.034, K.vent, PAINTED); }
}
/** The bay: facets, three of them with leaded glass on every floor, sills under these, two hoods, a flat arch over the middle light of the first floor. The first facet still belongs to the wall beside it. */
function bay(ctx) {
  const { near } = ctx, { line: P, lights, rows, sills, sill, hoods, arch, bracket, block, panel } = R1.bay, low = sills[0][0], first = lights[0], last = lights.at(-1); let s = P[0][0];
  for (let i = 0; i + 1 < P.length; i++) {
    const [Q, l] = on([P[i], P[i + 1]]), lit = lights.includes(i), w = l - 0.06, y0 = i < first || i > last ? Y.base : low; base(ctx, Q, 0, l, i === 4 ? [[l / 2, 0.92, 448.75, 449.23, 'c']] : [], { y1: y0, run: s }); s += l;
    if (!i) { grooves(ctx, Q, 0, l, Y.base, G.top); face(ctx, Q, 0, l, G.top, Y.band[0], 0, K.low, PAINTED); face(ctx, Q, 0, l, Y.band[0], TOP, 0, K.field, PAINTED); if (near) face(ctx, Q, l - 0.022, l, Y.plinth, TOP, 0.004, K.line, PAINTED); continue; }
    wall(ctx, Q, 0, l, y0, TOP, W(K.trim), lit ? rows.map((r) => leaves(l / 2, r, { w, cols: 1, edge: 0.045, drape: near ? 3 : 0 })) : []); if (!near) continue;
    if (lit) { for (const r of rows) leaded(ctx, Q, l / 2, w - 0.08, r, -R1.deep); plate(ctx, Q, 0.02, l - 0.02, block[0], sills[1][0] + 0.02, 0, block[1], K.trim, 'flrd'); outline(ctx, Q, 0.05, l - 0.05, ...panel); } else if (i > first && i < last) plate(ctx, Q, 0.02, l - 0.02, bracket[0], hoods[0][0] + 0.03, 0, bracket[1], K.trim, 'flrd');
  }
  const along = (a, u) => [a, ...P.filter((p) => p[0] > a[0] + 0.01 && p[0] < u - 0.01), [u, 0.9545]];
  for (const [y0, y1, out, a = sill[0], u = sill[1]] of [...sills, ...hoods]) sweep(ctx, F, along(a, u), near ? [[0, y0 - 0.02], [out * 0.55, y0], [out, y0 + (y1 - y0) * 0.35], [out, y1], [0, y1]] : [[0, y0], [out, y0], [out, y1]], K.trim, { caps: near ? 'lr' : '' });
  if (!near) return; const { B } = ctx, [u0, half, crown, t] = arch, y = hoods[0][1], h = crown - y, r = (half * half + h * h) / (2 * h), m = crown - r, n = 10, out = 0.24;
  const place = (u, d) => { let i = 0; while (i + 2 < P.length && u > P[i + 1][0]) i++; const [a, b] = [P[i], P[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = (u - a[0]) / (b[0] - a[0]); return [u + ((a[1] - b[1]) / l) * d, a[1] + (b[1] - a[1]) * k + ((b[0] - a[0]) / l) * d]; };
  const V = (R, k, d) => { const w = Math.asin(Math.min(1, half / r)) * (R === r ? 1 : 0.86), e = w * ((2 * k) / n - 1), [u, c] = place(u0 + R * Math.sin(e), d); return F(u, m + R * Math.cos(e), c); };
  B.F = F; B.use('stone'); B.pat = PAINTED; for (let k = 0; k < n; k++) { const i = r - t; B.oquad(V(i, k, out), V(i, k + 1, out), V(r, k + 1, out), V(r, k, out), K.trim, F.dir(0, 0, 1)); B.oquad(V(r, k, out), V(r, k + 1, out), V(r, k + 1, 0), V(r, k, 0), K.trim, [0, 1, 0]); B.oquad(V(i, k, out), V(i, k + 1, out), V(i, k + 1, 0), V(i, k, 0), K.trim, [0, -1, 0]); } B.pat = 0;
}
/** The wall over the low house: fine joints beside its windows. */
function gable(ctx) {
  const [Q, L] = GABLE, A = R1.windows.gable; wall(ctx, Q, 0, L, T.y.eave - 0.1, TOP, W(K.field), A.flatMap((s) => [1, 2].map((k) => leaves(s, FLOORS[k])))); for (const s of A) for (const k of [1, 2]) dressed(ctx, Q, s, k); if (!ctx.near) return;
  const e = R1.half + CA.w + 0.03; for (let y = 459; y < 463.6; y += 0.33) for (const [a, b] of [[0, A[0] - e], [A[1] + e, L]]) face(ctx, Q, a, b, y, y + 0.014, 0.004, K.line, PAINTED);
}

// ---- the avenue
/** A big scroll under the end of a balcony. */
const scroll = (ctx, Q, s, y, top) => { const { half, line } = R1.balcony.scroll; prism(ctx, Q, s - half, s + half, [[0, y - top], [line[0][0], y - top], ...line.slice(1).map(([d, v]) => [d, y - v])], K.trim); };
function stoneBalcony(ctx, Q, a, b, y) {
  const { near } = ctx, B2 = R1.balcony, out = R1.out - 0.04, t = 0.16, y0 = y - B2.slab, y1 = y + B2.solid, [r0, r1] = B2.rail.map((v) => y + v), P = [[a, 0], [a, out], [b, out], [b, 0]];
  if (!near) { plate(ctx, Q, a, b, y0, y + 0.98, 0, out, K.trim, 'flr'); level(ctx, Q, [[a, 0], [a, out], [b, out], [b, 0]], y0, K.under, { up: -1 }); level(ctx, Q, [[a, 0], [a, out], [b, out], [b, 0]], y, K.trim); return; }
  sweep(ctx, Q, P, [[-0.1, y0], [0, y0 + 0.1], [0, y1], [-t, y1], [-t, y]], K.trim); level(ctx, Q, [[a + 0.1, 0], [a + 0.1, out - 0.1], [b - 0.1, out - 0.1], [b - 0.1, 0]], y0, K.under, { up: -1 }); level(ctx, Q, [[a + t, 0], [a + t, out - t], [b - t, out - t], [b - t, 0]], y, K.block);
  plate(ctx, Q, a, b, y1, r0, out - t - 0.04, out, K.trim, 'flrb'); outline3(ctx, Q, a + 0.3, b - 0.3, y - 0.05, r0 - 0.12, out); for (const s of [a, b - t]) plate(ctx, Q, s, s + t, y1, r0, 0, 0.2, K.trim, 'flr');
  for (const s of [a + t / 2, b - t / 2]) for (const d of B2.balusters) { const p = Q(s, 0, d); ctx.B.F = Q; ctx.B.use('stone'); ctx.B.pat = PAINTED; revolve(ctx.B, p[0], p[2], [[0.045, y1], [0.075, y1 + 0.18], [0.04, r0]], 6, K.trim, { cap: false }); ctx.B.pat = 0; }
  sweep(ctx, Q, P, [[-t - 0.03, r0], [0.02, r0], [0.05, r0 + 0.05], [0.05, r1], [-t - 0.03, r1], [-t - 0.03, r0]], K.trim); for (const [s, e] of [[a, -1], [b, 1]]) { const R = on2(Q, s, e); face(ctx, R, 0.35, 1.05, y + 0.08, y + 0.1, 0.004, K.line, PAINTED); }
}
/** The side of a balcony at s, seen from outside: frame along it. */
const on2 = (Q, s, e) => { const [a, b] = e < 0 ? [[s, 0], [s, R1.out - 0.04]] : [[s, R1.out - 0.04], [s, 0]]; return ceSide(Q, [a, b])[0]; };
const outline3 = (ctx, Q, a, b, y0, y1, c) => { const t = 0.03; for (const [p, q, h, k] of [[a, b, y0, y0 + t], [a, b, y1 - t, y1], [a, a + t, y0 + t, y1 - t], [b - t, b, y0 + t, y1 - t]]) plate(ctx, Q, p, q, h, k, c, c + 0.018, K.trim, 'ft'); };
function ironBalcony(ctx, Q, a, b, y) {
  const { near, B } = ctx, out = R1.out - 0.04, y0 = y - 0.17, P = [[a, 0], [a, out], [b, out], [b, 0]];
  sweep(ctx, Q, P, near ? [[-0.1, y0], [-0.02, y0 + 0.03], [0.02, y0 + 0.09], [0.04, y0 + 0.11], [0.04, y]] : [[0, y0], [0.04, y]], K.trim); level(ctx, Q, [[a, 0], [a, out - 0.08], [b, out - 0.08], [b, 0]], y0, K.under, { up: -1 }); level(ctx, Q, [[a - 0.04, 0], [a - 0.04, out + 0.04], [b + 0.04, out + 0.04], [b + 0.04, 0]], y, K.block);
  sweep(ctx, Q, P, [[0.022, y + 0.965], [0.022, y + 1], [-0.022, y + 1]], K.iron, { mat: 'paint' }); if (!near) return;
  const was = B.uvp; let run = 0; for (let i = 0; i < 3; i++) { const [R, l] = ceSide(Q, [P[i], P[i + 1]]), r = run; B.F = R; B.use('bars'); B.pat = 4; B.uvp = (p) => { const q = R.inv(p); return [r + q[0], q[1] - y]; }; B.quad(R(0, y, 0), R(l, y, 0), R(l, y + 1, 0), R(0, y + 1, 0), K.iron); run += l; } B.uvp = was; B.pat = 0;
}
function avenue(ctx) {
  const { near } = ctx, [Q, L] = AVENUE, SH = R1.shop, tw = R1.twin, end = L + R1.past, twin = (k) => k % 3 === 0, foot = (s) => SH.plinth[s < AXES[4] - 1.565 ? 0 : s < AXES[8] - 1.565 ? 1 : 2], street = (s) => SH.street(s);
  const singles = AXES.filter((_, k) => !twin(k)), doors = AXES.filter((_, k) => twin(k)), leaf = (s, k) => [-1, 1].map((e) => leaves(s + e * tw.at, [R1.tops[k], FLOORS[k][1]], { w: tw.w, mid: 0.05 }));
  floors(ctx, Q, 0, end, singles, { extra: doors.flatMap((s) => [0, 1, 2].flatMap((k) => leaf(s, k))) });
  if (near) for (const s of doors) for (const k of [0, 1, 2]) {
    const y0 = R1.tops[k], y1 = FLOORS[k][1]; casing(ctx, Q, s, tw.at + tw.w / 2, y0, y1); if (k > 1) continue;
    const p = Q(s, 0, tw.out), r = tw.column; ctx.B.F = Q; ctx.B.use('stone'); ctx.B.pat = PAINTED; revolve(ctx.B, p[0], p[2], [[r + 0.05, y0], [r + 0.05, y0 + 0.12], [r, y0 + 0.2], [r - 0.012, y1 - 0.36], [r + 0.06, y1 - 0.12], [r + 0.06, y1 + 0.02]], 8, K.trim); ctx.B.pat = 0;
  }
  for (const [list, draw, top] of [[R1.stone, stoneBalcony, R1.balcony.scroll.stone], [R1.iron, ironBalcony, R1.balcony.scroll.iron]]) for (const [, a, b] of list) for (const y of R1.tops) { draw(ctx, Q, a, b, y); if (near) for (const s of [a + R1.balcony.scroll.in, b - R1.balcony.scroll.in]) scroll(ctx, Q, s, y, top); }
  // string course between the balconies
  const gaps = [...R1.stone, ...R1.iron].map((o) => o.slice(1)).sort((p, q) => p[0] - q[0]); let s = 0; for (const [a, b] of [...gaps, [end, end]]) { if (a - s > 0.05) course(ctx, [r1Along(R1.avenue, s), r1Along(R1.avenue, a)], { caps: '' }); s = b; }
  // ground floor: shops between grooved piers, a door in the middle
  const h = SH.w / 2, e = 0.08; let a = 0; for (const [k, m] of [...AXES.entries(), [-1, end + h + e]]) {
    const b = Math.min(m - h - e, end); if (b > a + 0.01) { const f = foot((a + b) / 2); if (near) { grooves(ctx, Q, a, b, f, G.top); face(ctx, Q, a, b, G.top, Y.band[0], 0, K.low, PAINTED); } else scaled(ctx, Q, 1 / G.step, G.y, () => wall(ctx, Q, a, b, f, Y.band[0], W(K.low, { pat: GROOVED }))); plate(ctx, Q, a, b, Y.foot, f, 0, 0.05, K.block, near ? 'flrt' : 'f'); }
    if (k < 0) break; const door = k === SH.door, y0 = door ? street(m) - 0.06 : foot(m), o = { ...leaves(m, [y0, SH.head], { w: SH.w, depth: SH.deep, mid: 0.06, edge: 0.1, drape: 0 }), ...(door ? { kind: 'door', leaf: K.wood, panes: 1 } : {}) };
    wall(ctx, Q, m - h - e, m + h + e, Y.foot, Y.band[0], W(K.low), [o]); if (!door) plate(ctx, Q, m - h - e, m + h + e, y0 - 0.12, y0, 0, 0.08, K.trim, near ? 'flrtd' : 'f'); else if (near) paint(ctx, Q, m - h, m + h, 453.55, 453.67, -SH.deep, -SH.deep + 0.07, K.wood, 'ftd'); if (near && !door) paint(ctx, Q, m - h, m + h, 453.5, 453.57, -SH.deep, -SH.deep + 0.06, K.wood, 'fd'); a = m + h + e;
  }
}

// ---- cornice, roof and what stands on it
function cornice(ctx) {
  const { near } = ctx, L = r1Edge(near ? 8 : 3), E = R1.edge, [s0, ...rest] = E.fascia; sweep(ctx, F, L, [s0, rest[0]], K.under); sweep(ctx, F, L, near ? rest : [rest[0], rest.at(-1)], K.trim); sweep(ctx, F, L, E.gutter.slice(0, 2), K.gutter); sweep(ctx, F, L, E.gutter.slice(1), K.rim);
  { const [d, y] = E.gutter.at(-1), at = ([u, c, h = y]) => [u, h, c], O = beside(L, d).map(at), [[w0, w1], [e0, e1]] = E.low.map((l) => l.map(at)), [s0, s1] = E.saddle.map(at), [end, se, ne, nw] = O.slice(-4), arc = O.slice(1, -3);
    for (const P of [[O[0], arc[0], w1], [O[0], w1, w0, nw], [nw, s0, w0], [nw, ne, s0], [w0, w1, s1, s0], [w1, arc[0], s1], ...arc.slice(1).map((p, i) => [s1, arc[i], p]), [s1, end, e1], [e1, end, se], [e1, se, ne, e0], [e0, ne, s0], [s0, s1, e1, e0]]) sheet(ctx, F, P, K.roof); }
  const { B } = ctx; if (near) for (const [i, e] of [[0, -1], [L.length - 1, 1]]) { const a = L[i], b = L[i - e], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [((a[0] - b[0]) / l) * e * e, (a[1] - b[1]) / l], n = e < 0 ? [t[1], -t[0]] : [-t[1], t[0]]; B.F = F; B.use('stone'); B.pat = PAINTED; const P = [[-0.67, Y.soffit], E.fascia[1], [0, 464.94], [0, 465], [-0.6, 464.76], [-0.67, 464.75]].map(([d, y]) => F(a[0] + n[0] * d, y, a[1] + n[1] * d)); for (let k = 1; k + 1 < P.length; k++) B.otri(P[0], P[k], P[k + 1], K.trim, F.dir(t[0], 0, t[1])); B.pat = 0; }
  if (!near) return; const C = R1.console, S = R1.consoles, [bh, by, bo] = C.block, block = (Q, s) => plate(ctx, Q, s - bh, s + bh, by, Y.soffit + 0.01, 0, bo, K.trim, 'flrd'), long = (Q, s) => { corbel(ctx, Q, s, C.long, C.half); block(Q, s); }, key = (Q, s) => { corbel(ctx, Q, s, C.short, C.half); block(Q, s); };
  const between = (Q, a, b) => face(ctx, Q, a, b, Y.string - 0.02, Y.string + 0.03, 0.02, K.trim, PAINTED), row = (Q, L2) => { const A = [...L2].sort((p, q) => p - q); for (let i = 0; i + 1 < A.length; i++) if (A[i + 1] - A[i] < 1) { between(Q, A[i] + C.half, A[i + 1] - C.half); const a = A[i] + 0.2, b = A[i + 1] - 0.2; if (b - a > 0.08) outline(ctx, Q, a, b, 464.06, 464.4, 0.02); } };
  { const [Q] = WEST, A = R1.windows.west, all = [...A.flatMap((s) => S.west.map((e) => s + e)).filter((s) => s > 0 && s < 15.9), S.last]; for (const s of all) long(Q, s); for (const s of A) { key(Q, s); for (const e of [-0.48, 0.48]) block(Q, s + e); block(Q, s + 1.35); } row(Q, A.slice(1).map((s) => s - 1.75).concat(A.map((s) => s + 0.95))); }
  { const [Q] = EAST; for (const s of S.east) long(Q, s); for (const s of S.eastKeys) { key(Q, s); for (const e of [-0.5, 0.5]) block(Q, s + e); } row(Q, S.east); }
  { const [Q] = GABLE; for (const s of S.gable) long(Q, s); for (const s of R1.windows.gable) { key(Q, s); for (const e of [-0.5, 0.5]) block(Q, s + e); } row(Q, S.gable); }
  { const [Q, len] = AVENUE, step = R1.axis.step / 5; for (let i = -3; ; i++) { const s = R1.axis.first + step * i; if (s > len + 0.2) break; const k = Math.round((s - R1.axis.first) / R1.axis.step), d = Math.abs(s - R1.axis.first - k * R1.axis.step), wide = k % 3 === 0 ? 1.4 : 0.8; (d < wide ? key : long)(Q, s); } }
  for (let i = 1; i < R1.bay.line.length - 1; i++) { const a = R1.bay.line[i], b = R1.bay.line[i + 1], [Q, l] = on([a, b]), n = Math.max(1, Math.round(l / 0.45)); for (let j = 0; j < n; j++) block(Q, (l * (j + 0.5)) / n); }
}
function things(ctx) {
  for (const [u0, u1, c0, c1, top, kind, deg = 0] of R1.things) {
    const a = (deg * Math.PI) / 180, Q = subFrame(F, (u0 + u1) / 2, (c0 + c1) / 2, Math.cos(a), Math.sin(a)), h = (u1 - u0) / 2, k = (c1 - c0) / 2, y = (u0 > 45 ? T.y.edge : Y.roof) - 0.05, b = (y0, y1, e, col, f = 'fblrt') => plate(ctx, Q, -h - e, h + e, y0, y1, -k - e, k + e, col, f);
    if (kind === 'light') { b(y, top - 0.02, 0, K.metal); level(ctx, Q, [[0.06 - h, 0.06 - k], [h - 0.06, 0.06 - k], [h - 0.06, k - 0.06], [0.06 - h, k - 0.06]], top, K.milky); }
    else if (kind === 'brick') { const e = top - (u0 > 45 ? 0.66 : 0.14); b(y, e, 0, K.brick, 'fblr'); b(e, top, 0.05, K.cap, 'fblrtd'); }
    else if (kind === 'green') { b(y, top - 0.05, 0, K.green, 'fblr'); b(top - 0.05, top, 0.06, K.green, 'fblrtd'); } else { b(y, top - 0.06, 0, kind === 'stack' ? K.stack : K.box, 'fblr'); b(top - 0.06, top, 0.04, kind === 'stack' ? K.cap : K.rim, 'fblrtd'); }
  }
}

// ---- the low house at the tip
const cut = (a, b, n) => Array.from({ length: n }, (_, i) => [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n]);
function tip(ctx) {
  const { near } = ctx, [S, ls] = SOUTH, [N, ln] = NORTH, y = T.y, up = T.floor, A = T.at, hw = T.half, r = T.round, wy = [Y.band[0], y.eave + 0.15], O = T.open, all = [T.south[0], ...r1Arc(0, r, near ? 14 : 7), T.north[1]];
  const upper = (Q, L, axes) => wall(ctx, Q, 0, L, ...wy, W(K.field, { reveal: K.frame }), axes.map((s) => leaves(s, up, { w: 2 * hw }))), dress = (Q, s, deep = 0) => { if (!near) return; casing(ctx, Q, s, hw, y.ledge[1], up[1], { w: T.casing, deep }); guard(ctx, Q, s, up[0]); corbel(ctx, Q, s, T.short, 0.1); };
  upper(S, ls, A.south); upper(N, ln, A.north); for (const s of A.south) dress(S, s); for (const s of A.north) dress(N, s);
  let a = 0; for (const s of [...A.round, null]) { const b = s === null ? r : s - hw - 0.01; for (const [p, q] of cut(a, b, near ? Math.max(2, Math.round((b - a) / 0.42)) : 1)) { const [Q, l] = on([r1Round(p), r1Round(q)]); wall(ctx, Q, 0, l, ...wy, W(K.field)); } if (s === null) break; a = s + hw + 0.01; const [Q, l] = on([r1Round(b), r1Round(a)]); upper(Q, l, [l / 2]); dress(Q, l / 2, 0.08); }
  // ledge, consoles, cornice, roof
  const [y0, y1] = y.ledge, d = T.ledge; sweep(ctx, F, all, near ? [[0, y0 - 0.05], [d * 0.55, y0 - 0.01], [d, y0 + 0.04], [d, y1 - 0.09], [d * 0.5, y1 - 0.05], [0, y1 - 0.03]] : [[0, y0], [d, y0], [d, y1 - 0.09], [0, y1 - 0.03]], K.ledge, { caps: 'lr' });
  const E = r1TipEdge(near ? 14 : 6), e1 = y.edge; sweep(ctx, F, E, [[-0.95, y.eave], [-0.06, y.eave]], K.under); sweep(ctx, F, E, near ? [[-0.06, y.eave], [-0.06, y.eave + 0.05], [-0.02, y.eave + 0.08], [-0.02, e1 - 0.05], [0, e1 - 0.03]] : [[-0.06, y.eave], [0, e1 - 0.03]], K.trim); sweep(ctx, F, E, [[0, e1 - 0.03], [0, e1], T.slope[0]], K.rim);
  { const { B } = ctx; for (const [i, e] of [[0, 1], [E.length - 1, -1]]) { const [p, q] = [E[i], E[i + e]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(p[0] - q[0]) / l, (p[1] - q[1]) / l], n = e > 0 ? [t[1], -t[0]] : [-t[1], t[0]]; B.F = F; B.use('stone'); B.pat = PAINTED; const P = [[-0.95, y.eave], [-0.06, y.eave], [0, e1 - 0.03], [0, e1], T.slope[0]].map(([c, h]) => F(p[0] + n[0] * c, h, p[1] + n[1] * c)); for (let k = 1; k + 1 < P.length; k++) B.otri(P[0], P[k], P[k + 1], K.trim, F.dir(t[0], 0, t[1])); B.pat = 0; } }
  { const [d, h] = T.slope.at(-1), O = beside(E, d).map(([u, c]) => [u, h, c]), [a, b] = T.ridge.map(([u, c]) => [u, y.roof, c]), k = O.length - 1; for (const P of [[O[0], O[1], b, a], ...O.slice(1, k - 1).map((p, i) => [p, O[i + 2], b]), [O[k - 1], O[k], a, b]]) sheet(ctx, F, P, K.tip); }
  if (near) {
    const pair = (Q, s) => { for (const e of [-1, 1]) corbel(ctx, Q, s + e * T.pair, T.long, 0.1); const [h, c0, c1] = T.cartouche; plate(ctx, Q, s - h, s + h, c0, c1, 0, 0.045, K.trim); }, small = (Q, s) => corbel(ctx, Q, s, T.small.line, T.small.half), mid = A.north.slice(1).map((s, i) => (s + A.north[i]) / 2);
    for (const s of mid) pair(N, s); const facet = (s) => { const w = 0.5, [Q, l] = on([r1Round(s - w), r1Round(s + w)]); return [Q, l / 2]; }; for (const s of [(A.round[0] + A.round[1]) / 2, (A.round[1] + A.round[2]) / 2, 7.4]) pair(...facet(s)); pair(...facet(0.5));
    for (let s = 0.4; s < ls - 0.1; s += T.small.step) if (!A.south.some((m) => Math.abs(m - s) < 0.17)) small(S, s); for (let s = 0.6; s < ln; s += 0.55) if (![...A.north, ...mid].some((m) => Math.abs(m - s) < 0.5)) small(N, s); rod(ctx, S, [T.pipe, 447.4, 0.1], [T.pipe, y.eave, 0.1], 0.05, K.pipe);
  }
  // ground floor: windows in grooves to the square, shops to the avenue, the wide opening with its two columns in the round end
  base(ctx, S, 0, ls, T.base, { run: 60 }); ground(ctx, S, 0, ls, A.south, wy[0]); base(ctx, N, 0, ln, [], { foot: 0, run: 60 + ls + r });
  const [w, h0, h1] = T.shop, e = 0.08; let b = 0; for (const s of [...A.north, null]) { const c = s === null ? ln : s - w / 2 - e; if (near) { grooves(ctx, N, b, c, Y.base, G.top); face(ctx, N, b, c, G.top, wy[0], 0, K.low, PAINTED); } else scaled(ctx, N, 1 / G.step, G.y, () => wall(ctx, N, b, c, Y.base, wy[0], W(K.low, { pat: GROOVED }))); if (s === null) break; b = s + w / 2 + e; wall(ctx, N, c, b, Y.base, wy[0], W(K.low), [leaves(s, [h0, h1], { w, depth: 0.3, mid: 0.055, drape: 0 })]); if (near) paint(ctx, N, s - w / 2, s + w / 2, 453.5, 453.57, -0.3, -0.24, K.wood, 'fd'); }
  plinth(ctx, all, { caps: '' });
  for (const [p, q] of cut(0, r, near ? 14 : 7)) { const [Q, l] = on([r1Round(p), r1Round(q)]); base(ctx, Q, 0, l, [], { foot: 0, run: 60 + ls + p }); }
  const [o0, o1] = O.s, [h2, h3] = O.y, round = (p, q, g0, g1, pat) => { const [Q, l] = on([r1Round(p), r1Round(q)]); if (pat) face(ctx, Q, 0, l, g0, g1, 0, K.low, GROOVED, (u, v) => [(p + u) / G.step, (v - G.y) / G.step]); else face(ctx, Q, 0, l, g0, g1, 0, K.low, PAINTED); };
  for (const [p, q] of [...cut(0, o0, near ? 4 : 2), ...cut(o1, r, near ? 4 : 2)]) { round(p, q, Y.base, G.top, true); round(p, q, G.top, wy[0], false); } for (const [p, q] of cut(o0, o1, near ? 6 : 3)) { round(p, q, h3, wy[0], false); round(p, q, Y.base, h2, false); }
  const back = -O.deep, B0 = [o0, 3.17, 4.85, o1], at = (s, c) => r1Round(s, c), glass = (p, q, o) => { const [Q, l] = on([at(p, back), at(q, back)]); wall(ctx, Q, 0, l, h2, h3, W(K.metal), [leaves(l / 2, [h2 + 0.03, h3 - 0.05], { w: l - 0.08, depth: 0.06, drape: 0, bar: o.bar ?? K.wood, ...o })]); };
  if (!near) { for (const [p, q] of cut(o0, o1, 3)) { const [Q, l] = on([at(p), at(q)]); paint(ctx, Q, 0, l, h2, h3, -0.05, 0, K.hole); } return; }
  glass(B0[0], B0[1], { cols: 1 }); glass(B0[1], B0[2], { cols: 2, mid: 0.05, bar: K.metal }); glass(B0[2], B0[3], { cols: 1 });
  for (const [s, k] of [[o0, 1], [o1, -1]]) { const [Q, l] = on(k > 0 ? [at(s), at(s, back)] : [at(s, back), at(s)]); face(ctx, Q, 0, l, h2, h3, 0, K.low, PAINTED); } const front = r1Arc(o0, o1, 6), rear = [B0[3], B0[2], B0[1], B0[0]].map((s) => at(s, back)); level(ctx, F, [...front, ...rear], h2, K.block); level(ctx, F, [...front, ...rear], h3, K.under, { up: -1 });
  for (const s of O.columns) { const [u, c] = at(s, -O.back), p = F(u, 0, c), n = O.bands, H = h3 - h2, q = Array.from({ length: n }, (_, i) => { const g = h2 + (H * i) / n, k = h2 + (H * (i + 1)) / n; return [[O.r, g + 0.03], [O.r, k - 0.01], [O.r - 0.04, k]]; }).flat(), { B } = ctx; B.F = F; B.use('stone'); B.pat = PAINTED; revolve(B, p[0], p[2], [[O.r - 0.04, h2], ...q], 9, K.trim, { cap: false }); B.pat = 0; const [Q, l] = on([at(s - 0.3), at(s + 0.3)]); plate(ctx, Q, 0, l, h3 - 0.03, wy[0] - 0.1, -0.05, 0.05, K.trim); }
}

/** The former hotel and the low house at its tip. */
export function buildRuchonnet1(B, { lod = 'near' } = {}) {
  const ctx = { B, near: lod === 'near', plain: PAINTED }; south(ctx); bay(ctx); gable(ctx); avenue(ctx); cornice(ctx); things(ctx); tip(ctx);
  const [Q, l] = on([r1NorthWest(), [-R1.past, 0]]); face(ctx, Q, 0, l, Y.foot, R1.edge.gutter.at(-1)[1], 0, scale(K.low, 0.8), PAINTED); // (behind number 3)
}

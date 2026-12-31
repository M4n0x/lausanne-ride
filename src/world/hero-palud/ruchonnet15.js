// Avenue Louis-Ruchonnet 15 and 17 (w33): the yellow corner house with the mansard roof over the museums' square. Owner: hero-palud. Numbers, sources and what is assumed: ruchonnet15-plan.js.
// Two wings round a corner over a grey base. Yellow fields and pale strips with white windows, green blinds and low guards of iron rings; broad eaves, a brown tiled mansard curved like a bell, dormers with round heads set into it. Over the yard a middle
// part without eaves and with a low gable, on the avenue a bay with a balcony. The end to the west is newer and plain. Between the wings a low annex with bands of windows; towards the yard the terrace of a café under a glass roof.
import earcut from 'earcut';
import { archOutline, box, hash, planeFan, rgb, scale } from './geom.js';
import { LOUVRE, PAINTED, TILES, face } from './facade.js';
import { band, wall } from './kit.js';
import { rod } from './mercerie.js';
import { paint } from './centrale31.js';
import { ceSide } from './centrale31-plan.js';
import { bars, level, prism, ridge, sheet, sweep } from './ruchonnet.js';
import { RF, RF_NORTH as NW, RF_WIDE as WIDE, rfAlong as at, rfCurve, rfFrame, rfN, rfNorth, rfWalls } from './ruchonnet15-plan.js';

const K = {
  field: rgb('#bea983'), strip: rgb('#acab9a'), frieze: rgb('#b4b09c'), stone: rgb('#918b77'), joint: rgb('#79745f'), base: rgb('#9b9a88'), slab: rgb('#a3a292'), plain: rgb('#bdb9a6'), dormer: rgb('#969e8d'), white: rgb('#d3d6d2'), board: rgb('#b6b9a9'), soffit: rgb('#c5bb9c'), seam: rgb('#8b8066'), line: rgb('#8f8d7c'), niche: rgb('#96917f'),
  blind: rgb('#1f4340'), guard: rgb('#76927a'), wood: rgb('#5d3f29'), frame: rgb('#474b4a'), leaf: rgb('#4c3a2b'), blue: rgb('#4f7f8e'), orange: rgb('#b5763c'), red: rgb('#7d231d'), cloth: rgb('#c9b98a'), cream: rgb('#c4bda0'), deep: rgb('#2c2a27'), iron: rgb('#3a3f3e'),
  tile: rgb('#443932'), hips: rgb('#4a3e36'), cheek: rgb('#393029'), sheet: rgb('#52514c'), apron: rgb('#535148'), metal: rgb('#7f7d72'), gutter: rgb('#3c382f'), pipe: rgb('#5e4e44'), olive: rgb('#74715f'), lead: rgb('#5d605f'), cross: rgb('#6b5f58'), hip: rgb('#7f8575'), brick: rgb('#5e4948'), cap: rgb('#625851'), stack: rgb('#8a8c84'), grey: rgb('#87827a'), cover: rgb('#7c7e7c'), flue: rgb('#55585a'), dish: rgb('#aeb1b0'),
  annex: rgb('#9c9c8f'), low: rgb('#6f7469'), side: rgb('#595751'), arch: rgb('#7e9098'), box: rgb('#404349'), small: rgb('#65727a'), post: rgb('#989a90'), edge: rgb('#3e4045'), eave: rgb('#383835'), under: rgb('#7c7b70'), gravel: rgb('#9c9992'), plates: rgb('#686460'), milky: rgb('#76797c'), dark: rgb('#565b5e'), light: rgb('#b0bac1'), slats: rgb('#484e54'), panel: rgb('#aca996'), floor: rgb('#8a8781'), steel: rgb('#4b5154'), glass: rgb('#3c454d'), shade: rgb('#4c5158'),
};
const { y: Y, window: WI, guard: GU, dormer: D, middle: M, bay: BY, end: E, annex: A, terrace: TE, canopy: CA, mansard: MA, upper: UP } = RF, P = rfWalls(), N8 = P.length, H = WI.w / 2, FINE = (u, y) => [0.75, y * 5]; // slats every 4.4 cm
const W = (col, o = {}) => ({ pat: PAINTED, col, bar: K.white, reveal: col, ...o });
/** Outside of every wall. Lines d0 m before the wall that ends at corner i and d1 m before the one that begins there: how far they run on beyond the corner to meet [the first, the second], and where. */
const OUTSIDE = P.map((a, i) => { const b = P[(i + 1) % N8], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(a[1] - b[1]) / l, (b[0] - a[0]) / l]; });
const meet = (i, d0, d1) => { const a = OUTSIDE[(i + N8 - 1) % N8], b = OUTSIDE[i % N8], k = a[0] * b[0] + a[1] * b[1], x = a[1] * b[0] - a[0] * b[1], s = (d1 - d0 * k) / x, r = (d1 * k - d0) / x, p = P[i % N8]; return [s, r, [p[0] + d0 * a[0] + s * a[1], p[1] + d0 * a[1] - s * a[0]]]; };
/** The place s m along wall i, d m before it. */
const before = (i, s, d) => { const p = P[i], n = OUTSIDE[i]; return [p[0] + n[1] * s + n[0] * d, p[1] - n[0] * s + n[1] * d]; };

// ---- small parts
const plate = (ctx, Q, a, b, y0, y1, c0, c1, col, faces = 'flrtd') => { const { B } = ctx; B.F = Q; B.use('stone'); B.pat = PAINTED; box(B, Q, a, b, y0, y1, c0, c1, col, faces); B.pat = 0; };
/** A thin flat bar along the wall, turned a little downwards, for it is seen from the street. */
const wire = ({ B }, Q, u0, u1, y, c, r, col) => { B.F = Q; B.use('paint'); B.pat = 0; B.oquad(Q(u0, y - r, c - r * 0.4), Q(u1, y - r, c - r * 0.4), Q(u1, y + r, c + r * 0.4), Q(u0, y + r, c + r * 0.4), col, Q.dir(0, -0.4, 1)); };
/** A flat face across the wall at s: outline [[m out, height], …], seen from the side e. */
function section({ B }, Q, s, O, e, col) { const I = earcut(O.flat()), v = (i) => Q(s, O[i][1], O[i][0]); B.F = Q; B.use('stone'); B.pat = PAINTED; for (let i = 0; i < I.length; i += 3) B.otri(v(I[i]), v(I[i + 1]), v(I[i + 2]), col, Q.dir(e, 0, 0)); B.pat = 0; }
/** Low guard before a window: two bars with a row of rings between them, its ends bent back to the wall. */
function guard(ctx, Q, s, y, c, half = GU.half) {
  const { B } = ctx, f = c + GU.out - 0.035, n = Math.round((GU.rings * half) / GU.half), ym = y + 0.155, r0 = GU.r - 0.02;
  for (const h of [0.02, GU.h - 0.01]) { wire(ctx, Q, s - half, s + half, y + h, f, 0.011, K.guard); for (const e of [-half, half]) B.oquad(Q(s + e, y + h - 0.011, c), Q(s + e, y + h - 0.011, f), Q(s + e, y + h + 0.011, f), Q(s + e, y + h + 0.011, c), K.guard, Q.dir(e, 0, 0)); }
  B.F = Q; B.use('paint'); const front = Q.dir(0, 0, 1), p = (m, i, r) => { const a = (Math.PI * i) / 3; return Q(m + r * Math.cos(a), ym + r * Math.sin(a), f); };
  for (let k = 0; k < n; k++) { const m = s - half + ((2 * k + 1) * half) / n; for (let i = 0; i < 6; i++) B.oquad(p(m, i, r0), p(m, i, GU.r), p(m, i + 1, GU.r), p(m, i + 1, r0), K.guard, front); }
}
/** Opening of a window with its middle at s; storey k of the old house, or [sill, head]. */
const opening = (s, k, o = {}) => { const [y0, y1] = Array.isArray(k) ? k : WI.y[k]; return { u: s, w: WI.w, y0, y1, cols: 2, rows: 1, mid: 0.07, barW: 0.04, edge: 0.075, head: true, depth: WI.deep + WI.proud, trim: false, sill: false, ...o }; };
/** What belongs to a window of the old house: transom with small panes over it, slab, guard of rings, green blind over a share of it. */
function dress(ctx, Q, o, c, { share = 0, slab = true, transom = true, panel = false } = {}) {
  if (!ctx.near) return; const { u: s, y0, y1 } = o, a = s - o.w / 2, b = s + o.w / 2, d = c - o.depth, cut = y1 - Math.max(RF.box, (y1 - y0) * share), yt = y1 - WI.transom;
  if (transom && cut > yt + 0.05) { paint(ctx, Q, a, b, yt - 0.025, yt + 0.025, d, d + 0.045, K.white); for (const e of [-1, 1]) paint(ctx, Q, s + (e * o.w) / 4 - 0.012, s + (e * o.w) / 4 + 0.012, yt, y1, d, d + 0.03, K.white); }
  if (panel) { const [h0, h1, e] = WI.panel, t = 0.014; for (const [p, q, y, z] of [[s - e, s + e, h0 - t, h0 + t], [s - e, s + e, h1 - t, h1 + t], [s - e - t, s - e + t, h0 + t, h1 - t], [s + e - t, s + e + t, h0 + t, h1 - t]]) face(ctx, Q, p, q, y, z, c + 0.004, K.line, PAINTED); }
  if (slab) { const [h0, h1, out] = WI.slab; plate(ctx, Q, a - 0.075, b + 0.075, y0 + h0, y0 + h1, c, c + out, K.slab); guard(ctx, Q, s, y0, c, o.w / 2 + 0.05); }
  if (share > 0.2) face(ctx, Q, a, b, cut, y1, c - 0.07, K.blind, LOUVRE, FINE); else plate(ctx, Q, a, b, cut, y1, c - 0.09, c - 0.03, K.blind, 'fd'); if (share > 0.2) paint(ctx, Q, a, b, cut - 0.03, cut, c - 0.085, c - 0.055, K.blind, 'fd');
}
/** Stone pilaster at a corner: a shaft with fine joints, a broader head under the frieze. */
function pilaster(ctx, Q, a, b) {
  const { out, head: [h0, h1, hd], joint } = RF.pilaster; if (!ctx.near) { face(ctx, Q, a, b, Y.base, Y.frieze, 0.03, K.stone, PAINTED); return; }
  plate(ctx, Q, a, b, Y.base, Y.soffit, 0, out, K.stone, 'flr'); plate(ctx, Q, a, b, h0, h1, out, hd, K.stone); for (let y = Y.base + joint; y < h0 - 0.1; y += joint) face(ctx, Q, a, b, y - 0.007, y + 0.007, out + 0.004, K.joint, PAINTED);
}

// ---- walls of the old house
/** A stretch of wall over the base from s0 to s1: yellow fields, a pale strip round every column of windows, the frieze over them. columns: [middle, [[storey or [sill, head], share of the blind, {opening}, {dress}] …], half the width of the strip]. */
function stretch(ctx, Q, s0, s1, columns, { c = 0, y1 = Y.soffit, frieze = Y.frieze, col = K.field } = {}) {
  const { near } = ctx, C = [...columns].sort((a, b) => a[0] - b[0]), half = (k) => k[2] ?? H + WI.strip;
  if (!near) { wall(ctx, Q, s0, s1, Y.base, y1, W(col, { c })); for (const k of C) wall(ctx, Q, k[0] - half(k), k[0] + half(k), Y.base, y1, W(K.strip, { c: c + 0.03 }), k[1].map(([y, , o]) => opening(k[0], y, o))); if (frieze) face(ctx, Q, s0, s1, frieze, y1, c + 0.034, K.frieze, PAINTED); return; }
  let s = s0; for (const k of [...C, null]) {
    const e = k ? k[0] - half(k) : s1; if (e > s + 0.01) { wall(ctx, Q, s, e, Y.base, frieze ?? y1, W(col, { c })); if (frieze) plate(ctx, Q, s, e, frieze, y1, c, c + 0.02, K.frieze, 'fd'); } if (!k) break;
    const f = c + WI.proud, O = k[1].map(([y, share, o, q]) => [opening(k[0], y, o), share, q]); wall(ctx, Q, e, k[0] + half(k), Y.base, y1, W(K.strip, { c: f }), O.map((o) => o[0])); plate(ctx, Q, e, k[0] + half(k), Y.base, y1, c, f, K.strip, 'lr'); for (const [o, share, q] of O) dress(ctx, Q, o, f, { share, ...q }); s = k[0] + half(k);
  }
}
/** The grey base from s0 to s1 with its openings. */
const plinth = (ctx, Q, s0, s1, ops = [], c = ctx.near ? 0.03 : 0, y1 = Y.base) => { wall(ctx, Q, s0, s1, Y.foot, y1, W(K.base, { c }), ops); if (ctx.near) { const { B } = ctx; B.F = Q; B.use('stone'); B.pat = PAINTED; B.oquad(Q(s0, y1, c), Q(s1, y1, c), Q(s1, y1, 0), Q(s0, y1, 0), K.base, [0, 1, 0]); B.pat = 0; } };
const twice = (s, a, b) => [s, [[1, a], [2, b, {}, { panel: true }]]];

function old(ctx, S) {
  const { near } = ctx, blue = (Q, o) => { if (near) plate(ctx, Q, o.u - o.w / 2, o.u + o.w / 2, ...RF.base.awning, K.blue, 'fd'); };
  { // west side: windows, among them the ones of the stairs, half a floor lower
    const [Q, L] = S[0], [a, b] = RF.pilaster.west.map(at[0]), x = RF.stairs, wood = { bar: K.wood, mid: 0.06, edge: 0.09 }, s = at[0](x.w);
    stretch(ctx, Q, 0, L, [...RF.west.map(([w, p, q]) => twice(at[0](w), p, q)), [s, [[x.y[2], 0, {}, { transom: false }], [x.y[1], 0, wood]]]]); pilaster(ctx, Q, b, a);
    plinth(ctx, Q, 0, L, [opening(at[0](19.95), 0), opening(s, x.y[0], { bar: K.wood })]);
  }
  { // south front
    const [Q, L] = S[1], o = RF.base.at.map((u) => opening(u, 0, { w: RF.base.w, depth: RF.base.deep + 0.03, mid: 0.06 }));
    stretch(ctx, Q, 0, L, RF.south.map(([u, p, q]) => twice(u, p, q))); for (const p of RF.pilaster.south) pilaster(ctx, Q, ...p); plinth(ctx, Q, 0, L, o); for (const p of o) blue(Q, p); if (near) { const [h, y0, y1] = RF.base.niche; for (const u of RF.base.niches) { face(ctx, Q, u - h, u + h, y0, y1, 0.034, K.niche, PAINTED); face(ctx, Q, u - h, u + h, y1, y1 + 0.02, 0.034, K.line, PAINTED); } }
  }
  { // towards the yard, both sides of the middle part
    const [Q, L] = S[2], [m0, m1] = M.w.map(at[2]), C = RF.east.map(([w, p, q]) => twice(at[2](w), p, q)), cellar = RF.cellar.east.map((w) => opening(at[2](w), RF.cellar.y, { w: RF.cellar.w })), low = RF.east.map(([w]) => opening(at[2](w), 0)), inn = (o, a, b) => o.filter((q) => q.u > a && q.u < b);
    for (const [a, b] of [[0, m0], [m1, L]]) { stretch(ctx, Q, a, b, C.filter((k) => k[0] > a && k[0] < b)); plinth(ctx, Q, a, b, [...inn(low, a, b), ...inn(cellar, a, b)]); } pilaster(ctx, Q, 0.2, 1.1); pilaster(ctx, Q, L - 1.1, L - 0.2); middle(ctx, Q, m0, m1, inn(cellar, m0, m1));
  }
  { // along the avenue, from the corner to the bay
    const [Q] = S[3], [b1, b0] = BY.u.map(at[3]); stretch(ctx, Q, 0, b0, RF.avenue.map(([u, p, q]) => twice(at[3](u), p, q))); pilaster(ctx, Q, 0.2, 1.1); bay(ctx, Q, b0, b1);
  }
  { const [Q, L] = S[7], s = at[7](RF.recess.at), o = [1, 2].map((k) => opening(s, k)); wall(ctx, Q, 0, L, Y.foot, Y.soffit, W(K.frieze), [opening(s, 0), ...o]); for (const q of o) dress(ctx, Q, q, 0); } // corner between the wings
  { const [Q, L] = S[6]; face(ctx, Q, 0, L, Y.foot, Y.soffit, 0, K.plain, PAINTED); }
}
/** Middle part over the yard: up to its parapet without eaves, pilasters between the windows, a low gable. */
function middle(ctx, Q, s0, s1, cellar) {
  const { near } = ctx, c = M.out, [k0, k1, kd] = M.cornice, [b0, b1, bd] = M.band, U = M.at.map(at[2]), [g0, g1, gm] = M.gable.slice(0, 3).map(at[2]), [gy, gd] = M.gable.slice(3), in_ = c - M.thick, floor = TE.floor[0][1] + 0.05;
  plinth(ctx, Q, s0, s1, [...U.map((s, i) => opening(s, i ? [floor, WI.y[0][1]] : 0, i ? { depth: 0.3 } : {})), ...cellar], near ? c + 0.03 : c); plate(ctx, Q, s0, s1, Y.foot, k0, in_, c, K.field, 'lr');
  stretch(ctx, Q, s0, s1, U.map((s) => [s, [[1, 0], [2, 0], [3, 0]]]), { c, y1: k0, frieze: null });
  // cornice, parapet, gable: two raking slabs over a tympanum
  if (near) { for (const w of M.pilasters) { const s = at[2](w); plate(ctx, Q, s - M.half, s + M.half, Y.base, k0, c, c + 0.06, K.stone, 'flr'); } band(ctx, Q, s0, s1, b0, b1, bd, K.strip, c); for (const s of U) plate(ctx, Q, s - H - 0.2, s + H + 0.2, M.hood[0], M.hood[1], c, c + M.hood[2], K.strip); band(ctx, Q, s0 - 0.1, s1 + 0.1, k0 + 0.1, k1, kd, K.strip, c); band(ctx, Q, s0 - 0.05, s1 + 0.05, k0, k0 + 0.1, kd / 2, K.strip, c); }
  else plate(ctx, Q, s0, s1, k0, k1, c, c + kd, K.strip);
  plate(ctx, Q, s0, s1, k0, M.top, in_, c, K.frieze, 'ftlr'); if (near) plate(ctx, Q, s0, s1, M.top - 0.6, M.top, in_, c, K.metal, 'b');
  { const { B } = ctx, t = 0.17, k = (M.top - gy) / (gm - g0), y = (s) => gy + k * Math.abs(s - gm); B.F = Q; B.use('stone'); B.pat = PAINTED;
    for (const [a, b] of [[g0, gm], [gm, g1]]) { B.oquad(Q(a, y(a), gd), Q(b, y(b), gd), Q(b, y(b), in_), Q(a, y(a), in_), K.metal, [0, 1, 0]); B.oquad(Q(a, y(a) - t, gd), Q(b, y(b) - t, gd), Q(b, y(b), gd), Q(a, y(a), gd), K.strip, Q.dir(0, 0, 1)); if (near) B.oquad(Q(a, y(a) - t, gd), Q(b, y(b) - t, gd), Q(b, y(b) - t, c), Q(a, y(a) - t, c), K.strip, [0, -1, 0]); }
    B.otri(Q(g0, M.top, c + 0.01), Q(g1, M.top, c + 0.01), Q(gm, gy, c + 0.01), K.frieze, Q.dir(0, 0, 1)); B.otri(Q(g0, M.top, in_), Q(g1, M.top, in_), Q(gm, gy, in_), K.metal, Q.dir(0, 0, -1)); for (const [s, e] of [[g0, -1], [g1, 1]]) B.oquad(Q(s, M.top - t, c), Q(s, M.top - t, gd), Q(s, M.top, gd), Q(s, M.top, c), K.strip, Q.dir(e, 0, 0)); B.pat = 0; }
}
/** Bay on the avenue: it goes up through the mansard; before it only half the eaves, on the second floor a balcony. */
function bay(ctx, Q, s0, s1) {
  const { near } = ctx, c = BY.out, s = at[3](BY.at), [k0, k1] = M.cornice, in_ = c - 0.5, [r1, r0] = BY.raised.slice(0, 2).map(at[3]), top = BY.raised[2], L = BY.balcony, [a1, a0] = L.u.map(at[3]), wide = { w: BY.w, cols: 3 };
  stretch(ctx, Q, s0, s1, [[s, [[1, 0, wide], [[L.y + 0.08, WI.y[2][1]], 0, { ...wide, w: 1.5, cols: 2 }, { slab: false }], [3, 0, { ...wide, w: 1.6 }]], BY.w / 2 + 0.3]], { c, y1: k0, frieze: null }); plate(ctx, Q, s0, s1, Y.base, BY.top, in_, c, K.field, 'lr'); plate(ctx, Q, s0, s1, Y.base + 0.004, Y.base + 0.1, near ? 0.03 : 0, c, K.field, 'd');
  plate(ctx, Q, s0, s1, k0, BY.top, in_, c, K.frieze, 'ft'); plate(ctx, Q, r0, r1, BY.top, top, in_, c, K.frieze, 'fblrt'); if (near) { plate(ctx, Q, s0, s1, BY.top - 0.4, BY.top, in_, c, K.metal, 'b'); band(ctx, Q, s0 - 0.08, s1 + 0.08, k0 + 0.1, k1, 0.28, K.strip, c); band(ctx, Q, r0 - 0.05, r1 + 0.05, top - 0.1, top - 0.005, 0.08, K.strip, c); }
  // the eaves run on before it, flat, with a scroll of stone on either side of its window and a block in the middle
  { const r = CURVES[3][0][0] - 0.03; level(ctx, Q, [[s0, c], [s1, c], [s1, r], [s0, r]], BY.ledge, K.sheet); plate(ctx, Q, s0, s1, Y.board[1] - 0.02, BY.ledge, r - 0.02, r, K.sheet, 'f'); for (const [a, b] of BY.scrolls) { const p = [[c, BY.ledge], [0.85, BY.ledge], [0.85, 468.72], [0.74, 469.02], [0.52, 469.3], [0.45, 469.98], [c, 470.2]]; if (near) prism(ctx, Q, at[3](b), at[3](a), p, K.strip, c); }
    const { u: [a, b], p } = BY.block, y = BY.ledge - 0.02; prism(ctx, Q, at[3](b), at[3](a), [[p.at(-1)[0], y], ...[...p].reverse(), [p[0][0], y]], K.strip); }
  // balcony
  plate(ctx, Q, a0, a1, L.y - L.thick, L.y, 0, L.out, K.slab); if (near) for (const e of [a0 + 0.45, a1 - 0.45]) { plate(ctx, Q, e - 0.12, e + 0.12, L.y - L.thick - 0.3, L.y - L.thick, c, L.out - 0.45, K.slab, 'flrd'); plate(ctx, Q, e - 0.12, e + 0.12, L.y - L.thick - 0.62, L.y - L.thick - 0.3, c, L.out - 0.75, K.slab, 'flrd'); }
  rail(ctx, Q, [[a0 + 0.04, c], [a0 + 0.04, L.out - 0.04], [a1 - 0.04, L.out - 0.04], [a1 - 0.04, c]], L.y, L.rail);
}
/** Railing of thin bars along a line, h high. */
function rail(ctx, Q, line, y, h, col = K.iron) { if (ctx.near) bars(ctx, Q, line, y + 0.06, y + h - 0.02); sweep(ctx, Q, line, [[0.02, y + h - 0.035], [0.02, y + h], [-0.02, y + h]], col, { mat: 'paint' }); if (ctx.near) sweep(ctx, Q, line, [[0.01, y + 0.05], [0.01, y + 0.08]], col, { mat: 'paint' }); }
/** Shop windows and doors along the whole avenue, the band over them, the box of a rolled awning over the café. */
function shops(ctx, S) {
  const [Q, L] = S[3], { near } = ctx, O = RF.shops.map(([a, b, y0, y1, kind]) => ({ u: at[3]((a + b) / 2), w: b - a, y0, y1, trim: false, sill: false, head: true, depth: 0.3, ...(kind === 'd' ? { kind: 'door', leaf: K.leaf, panes: 1 } : { bar: K.frame, cols: Math.max(1, Math.round((b - a) / 1.15)), rows: 1, mid: 0.025, barW: 0.025, edge: 0.06 }) }));
  plinth(ctx, Q, 0, L, O); if (!near) return; const [y0, y1, d] = RF.fascia; band(ctx, Q, 0.3, L - 0.3, y0, y1, d, K.slab, 0.03); { const [a, b, h0, h1, out] = RF.cassette; paint(ctx, Q, at[3](b), at[3](a), h0, h1, 0.05, out, K.metal, 'flrtd'); }
}

// ---- roof
/** The curves before all walls (8: the newer end along the avenue, which wall 4 meets), and which one runs before and after wall i. */
const CURVES = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (i === 6 ? null : rfCurve(i))), BEFORE = [7, 0, 1, 2, 8, 4, null, null, null], AFTER = [1, 2, 3, null, 5, null, null, 0, 4];
/** A curve with the way along it and its slope [up, out] at every point. */
const profile = (C) => { const run = [0], n = C.slice(1).map(([d, y], k) => { const [e, h] = C[k], l = Math.hypot(d - e, y - h); run.push(run[k] + l); return [(e - d) / l, (y - h) / l]; }); return { C, run, N: C.map((_, k) => { const p = n[k - 1] ?? n[k], q = n[k] ?? p, l = Math.hypot(p[0] + q[0], p[1] + q[1]); return [(p[0] + q[0]) / l, (p[1] + q[1]) / l]; }) }; };
const TILED = CURVES.map((C) => C && profile(C)), few = (C) => (C.length < 10 ? [0, 3, 8] : [0, 3, 6, 9]).map((k) => C[k]), COARSE = CURVES.map((C) => C && profile(few(C)));
/** Faces of flat tiles, laid out along the eaves and up the slope; corners from point() or slope(). */
function tiled({ B }, Q, put) { const { uvp, np } = B; B.F = Q; B.use('stone'); B.pat = TILES; B.uvp = (p) => p.uv; B.np = (p) => p.n; put((a, b, c, d) => B.oquad(a, b, c, d, K.tile, Q.dir(0, 0.3, 1))); B.uvp = uvp; B.np = np; B.pat = 0; }
const corner = (Q, s, [d, y], run, [up, out]) => { const v = Q(s, y, d); v.uv = [s, run]; v.n = Q.dir(0, up, out); return v; };
/** The place on the tiles of curve j at s and the height y. */
const point = (Q, j, s, y) => { const { C, run, N } = TILED[j], k = Math.max(1, C.findIndex(([, h]) => h >= y)), t = (y - C[k - 1][1]) / (C[k][1] - C[k - 1][1]), m = (a, b) => a + (b - a) * t, up = m(N[k - 1][0], N[k][0]), out = m(N[k - 1][1], N[k][1]), l = Math.hypot(up, out); return corner(Q, s, [m(C[k - 1][0], C[k][0]), y], m(run[k - 1], run[k]), [up / l, out / l]); };
/** Tiles of the mansard before wall i from s0 to s1 (null: up to the corner, where they meet those of the next wall); cuts: [from, to, first and last (or null) stretch of the curve they are cut out of]; j: which curve. */
function slope(ctx, Q, L, i, s0, s1, cuts = [], j = i) {
  const { near } = ctx, T = near ? TILED : COARSE, { C, run, N } = T[j], first = s0 == null && T[BEFORE[j]].C, next = s1 == null && T[AFTER[j]].C, a = (k) => s0 ?? meet(i, first[k][0], C[k][0])[1], b = (k) => s1 ?? L + meet(i + 1, C[k][0], next[k][0])[0], V = (s, k) => corner(Q, s, C[k], run[k], N[k]);
  tiled(ctx, Q, (quad) => { for (let k = 0; k + 1 < C.length; k++) { const X = near ? cuts.filter((c) => k >= c[2] && k < (c[3] ?? 99)).sort((p, q) => p[0] - q[0]) : [], E = [null, ...X.flatMap((c) => [c[0], c[1]]), null]; for (let g = 0; g < E.length; g += 2) { const [p, q] = [E[g], E[g + 1]], e = (m) => { const l = p ?? Math.min(a(m), q ?? 1e9); return [l, q ?? Math.max(b(m), l)]; }, [l0, r0] = e(k), [l1, r1] = e(k + 1); quad(V(l0, k), V(r0, k), V(r1, k + 1), V(l1, k + 1)); } } });
}
/** Round tiles in a row over a corner of the mansard, each with its lower end on the one below: corner i, curves before and after it. */
function hips({ B }, F, i, jb, ja) {
  const A = CURVES[jb], Z = CURVES[ja], P = A.map((a, k) => { const p = meet(i, a[0], Z[k][0])[2]; return [p[0], a[1], p[1]]; }), run = [0]; for (let k = 1; k < P.length; k++) run.push(run[k - 1] + Math.hypot(...P[k].map((v, m) => v - P[k - 1][m])));
  const a = OUTSIDE[(i + N8 - 1) % N8], b = OUTSIDE[i % N8], l = Math.hypot(a[0] + b[0], a[1] + b[1]), out = [(a[0] + b[0]) / l, 0, (a[1] + b[1]) / l], n = Math.round(run.at(-1) / 0.31), at = (r) => { const k = Math.max(1, run.findIndex((v) => v >= r - 1e-9)), t = (r - run[k - 1]) / (run[k] - run[k - 1]); return P[k].map((v, m) => P[k - 1][m] + (v - P[k - 1][m]) * t); }, unit = (v) => { const h = Math.hypot(...v); return v.map((x) => x / h); }, cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  B.F = F; B.use('stone'); B.pat = PAINTED; const seg = 5;
  for (let k = 0; k < n; k++) { const p = at((run.at(-1) * k) / n), q = at((run.at(-1) * (k + 1)) / n), T = unit(q.map((v, m) => v - p[m])), d = out[0] * T[0] + out[2] * T[2], O = unit(out.map((v, m) => v - d * T[m])), S = cross(T, O), col = scale(K.hips, 0.78 + 0.44 * hash(i, k, 5)), ring = (c, r, up) => Array.from({ length: seg + 1 }, (_, g) => { const w = ((g / seg) * 2 - 1) * 1.9, x = Math.cos(w) * r + up, y = Math.sin(w) * r; return c.map((v, m) => v + O[m] * x + S[m] * y); }), low = ring(p, 0.115, 0.015), high = ring(q, 0.095, -0.015), dir = (v) => F.dir(v[0], v[1], v[2]);
    for (let g = 0; g < seg; g++) { const w = (((g + 0.5) / seg) * 2 - 1) * 1.9; B.oquad(F(...low[g]), F(...low[g + 1]), F(...high[g + 1]), F(...high[g]), col, dir(O.map((v, m) => v * Math.cos(w) + S[m] * Math.sin(w)))); B.otri(F(...low[g]), F(...low[g + 1]), F(...p), K.cheek, dir(T.map((v) => -v))); } }
  B.pat = 0;
}
/** m before wall i the tiles lie at the height y. */
const depth = (i, y) => { const C = CURVES[i], k = Math.max(1, C.findIndex(([, h]) => h >= y)), [d0, y0] = C[k - 1], [d1, y1] = C[k]; return d0 + ((d1 - d0) * (y - y0)) / (y1 - y0); };
/** Tiles between the round head of a dormer and the sides of the place cut out for it, up to the upper edge of the mansard. arc: points of the head [m beside its middle, height]. */
function around(ctx, Q, s, j, arc) {
  const X = D.cut, top = CURVES[j].at(-1)[1], H1 = arc.slice(0, Math.floor(arc.length / 2) + 1), L = []; H1.forEach((p, i) => { const o = H1[i - 1]; if (o) for (const [, y] of CURVES[j]) if (y > o[1] + 0.01 && y < p[1] - 0.01) L.push([o[0] + ((p[0] - o[0]) * (y - o[1])) / (p[1] - o[1]), y]); L.push(p); });
  tiled(ctx, Q, (quad) => { const P = (e, y) => point(Q, j, s + e, y); for (const g of [-1, 1]) for (let i = 0; i + 1 < L.length; i++) { const [[e0, y0], [e1, y1]] = [L[i], L[i + 1]]; if (y1 - y0 > 1e-4) quad(P(g * e0, y0), P(g * X, y0), P(g * X, y1), P(g * e1, y1)); } const y = L.at(-1)[1]; if (top - y > 0.005) quad(P(-X, y), P(X, y), P(X, top), P(-X, top)); });
}
/** Dormer with a round head: a pale front, broader at the head, under a barrel of sheet; cheeks of grey sheet that slant back to the tiles, the side of the tiles cut out round it. */
function dormer(ctx, Q, s, share = 0, wallOf = 0) {
  const { B, near } = ctx, c = D.out, h = D.half, R = D.head, rise = D.crown - D.spring, op = { u: s, w: D.w, y0: D.sill, y1: D.top, arch: true, rise: D.rise, cols: 2, rows: 1, mid: 0.065, barW: 0.04, edge: 0.07, depth: 0.2, trim: false, sill: false, seg: 8 }, n = near ? 10 : 4;
  const arc = Array.from({ length: n + 1 }, (_, i) => { const a = (Math.PI * i) / n; return [s + R * Math.cos(a), D.spring + rise * Math.sin(a)]; }), O = [[s - h, D.foot], [s + h, D.foot], [s + h, D.spring], ...arc, [s - h, D.spring]];
  if (!near) { wall(ctx, Q, s - R, s + R, D.foot, D.crown, W(K.dormer, { c }), [{ ...op, arch: false }], O); B.F = Q; B.use('stone'); B.pat = PAINTED; for (let i = 0; i < n; i++) { const [p, q] = [arc[i], arc[i + 1]]; B.oquad(Q(p[0], p[1], c), Q(q[0], q[1], c), Q(q[0], q[1], -0.35), Q(p[0], p[1], -0.35), K.sheet, Q.dir((p[0] + q[0]) / 2 - s, 0.4, 0)); } B.pat = 0; return; }
  wall(ctx, Q, s - R, s + R, D.foot, D.crown, W(K.dormer, { c }), [op], O);
  // the barrel, its thin edge a little before the front
  B.F = Q; B.use('stone'); B.pat = PAINTED; const e = c + 0.05, lip = (p) => [s + (p[0] - s) * 1.02, D.spring + (p[1] - D.spring) * 1.025]; for (let i = 0; i < n; i++) { const [p, q] = [lip(arc[i]), lip(arc[i + 1])], w = Q.dir((p[0] + q[0]) / 2 - s, (p[1] + q[1]) / 2 - D.spring + 0.05, 0); B.oquad(Q(p[0], p[1], e), Q(q[0], q[1], e), Q(q[0], q[1], -0.45), Q(p[0], p[1], -0.45), K.sheet, w); B.oquad(Q(...arc[i], c), Q(...arc[i + 1], c), Q(q[0], q[1], e), Q(p[0], p[1], e), K.sheet, Q.dir(0, 0, 1)); } B.pat = 0;
  around(ctx, Q, s, wallOf, arc.map((p) => [Math.abs(lip(p)[0] - s), lip(p)[1]]));
  B.F = Q; B.use('stone'); B.pat = PAINTED;
  // behind the front: undersides of the head, cheeks, sides of the cut in the tiles, sill of sheet on them
  const back = (y) => depth(wallOf, y), X = D.cut, Yc = [D.foot, 469.0, 469.4, 469.9, D.spring], z = (y) => Math.min(0.05, back(y) - 0.01), tiles = CURVES[wallOf].slice(MA.under), [d1, y1] = tiles[0], ya = D.apron + (d1 - 1.02) / 2, free = tiles.filter(([d]) => d > 0.06);
  for (const g of [-1, 1]) {
    B.oquad(Q(s + g * h, D.spring, c), Q(s + g * R, D.spring, c), Q(s + g * R, D.spring, -0.2), Q(s + g * h, D.spring, -0.2), K.cheek, [0, -1, 0]);
    for (let i = 0; i + 1 < Yc.length; i++) { const [y0, y1] = [Yc[i], Yc[i + 1]]; B.oquad(Q(s + g * h, y0, c), Q(s + g * X, y0, z(y0)), Q(s + g * X, y1, z(y1)), Q(s + g * h, y1, c), K.side, Q.dir(g, 0, 0.6)); }
    section(ctx, Q, s + g * X, [[0.05, ya + 0.03], ...free, [0.05, free.at(-1)[1] + 0.15]], -g, K.side); B.F = Q; B.use('stone'); B.pat = PAINTED;
  }
  B.oquad(Q(s - X, y1, d1), Q(s + X, y1, d1), Q(s + X, ya + 0.04, 0.04), Q(s - X, ya + 0.04, 0.04), K.apron, Q.dir(0, 1, 0.5)); B.pat = 0;
  // window: board under its arch, transom, blind, sill, guard
  const d = c - op.depth, T = archOutline(s - D.w / 2, s + D.w / 2, D.board, D.top - D.rise, 8, D.rise); B.F = Q; B.use('paint'); planeFan(B, Q, T, d + 0.075, K.arch); plate(ctx, Q, s - 0.6, s + 0.6, D.sill - 0.11, D.sill - 0.02, c, c + 0.06, K.dormer);
  { const y = D.board - Math.max(0.1, (D.board - D.sill) * share); face(ctx, Q, s - D.w / 2, s + D.w / 2, y, D.board, c - 0.09, K.blind, LOUVRE, FINE); paint(ctx, Q, s - D.w / 2, s + D.w / 2, y - 0.03, y, c - 0.105, c - 0.075, K.blind, 'fd'); }
  if (share < 0.3) { paint(ctx, Q, s - D.w / 2, s + D.w / 2, D.transom - 0.025, D.transom + 0.025, d, d + 0.045, K.white); for (const g of [-0.25, 0.25]) paint(ctx, Q, s + g - 0.012, s + g + 0.012, D.transom, D.board, d, d + 0.03, K.white); }
  guard(ctx, Q, s, D.sill, c, 0.55);
}
/** Front of a flat dormer of the newer end: a pale frame in the plane of the wall, its cheeks, an apron of sheet under it. */
function flat(ctx, Q, s, half, y0, y1, w, front, { op, door, blind } = {}) {
  const { near } = ctx, G = E.flat, foot = door ? E.door.floor : G.foot, top = near ? G.head : G.edge[0]; wall(ctx, Q, s - half, s + half, foot, top, W(K.plain, { c: front }), [{ u: s, w: 2 * w, y0, y1, cols: 2, rows: 1, mid: 0.05, edge: 0.07, head: true, depth: 0.14, trim: false, sill: false, ...op }]); if (!near) return;
  plate(ctx, Q, s - half, s + half, foot, top, -0.3, front, K.plain, 'lr'); if (!door) { face(ctx, Q, s - half, s + half, G.apron, foot, front, K.sheet, PAINTED); plate(ctx, Q, s - half - 0.04, s + half + 0.04, foot - 0.03, foot + 0.02, front, front + 0.07, K.sheet); } if (blind) face(ctx, Q, s - w, s + w, y1 - (y1 - y0) * blind[0], y1, front - 0.05, blind[1], PAINTED);
}
/** Its roof from a to b before wall i with the curve j: level as far as the wall, its edge `out` m before it, then rising to the strip of sheet on the edge of the mansard; at its ends a cheek closes what is open between it and the tiles. */
function lid(ctx, Q, j, a, b, out) {
  const { B, near } = ctx, [y0, y1] = E.flat.edge, C = CURVES[j], c = C.at(-1)[0], t = C.at(-1)[1], m = c * 0.5 - 0.05, P = near ? [[out, y1], [-0.02, y1], [m, 471.06], [c - 0.1, t + 0.05]] : [[out, y1], [-0.02, y1], [c - 0.05, t + 0.02]]; B.F = Q; B.use('stone'); B.pat = PAINTED;
  for (let k = 0; k + 1 < P.length; k++) { const [[d0, h0], [d1, h1]] = [P[k], P[k + 1]]; B.oquad(Q(a, h0, d0), Q(b, h0, d0), Q(b, h1, d1), Q(a, h1, d1), K.metal, Q.dir(0, 1, 0.5)); } B.pat = 0;
  plate(ctx, Q, a, b, y0, y1, 0, out, K.metal, near ? 'fd' : 'f'); if (!near) return;
  const lidAt = (y) => (y < 471.06 ? -0.02 + ((m + 0.02) * (y - y1)) / (471.06 - y1) : m + ((c - 0.1 - m) * (y - 471.06)) / (t + 0.05 - 471.06)), edge = [y1 + 0.01, 471.06, ...C.map(([, y]) => y).filter((y) => y > 471.06)].map((y) => [Math.max(lidAt(y), depth(j, y)) + 0.004, y]);
  for (const [u, e] of [[a, -1], [b, 1]]) section(ctx, Q, u, [[-0.02, y0], [out, y0], [out, y1], [-0.02, y1], ...edge, [c - 0.1, t + 0.05], [c - 0.1, y0]], e, K.metal);
}
/** Stretches of the mansard: wall, from, to, cuts, whose curve. */
const RUNS = (() => { const j = (i, x) => at[i](x), cut = (i, R) => R.map(([x]) => [j(i, x) - D.cut, j(i, x) + D.cut, MA.under]), pair = (i, a, b, ...k) => { const [p, q] = [j(i, a), j(i, b)]; return [Math.min(p, q), Math.max(p, q), ...k]; }, wide = (i, R, [, , L]) => [...R.map(([x, h]) => [j(i, x) - h, j(i, x) + h, MA.cut, MA.lid]), ...L.map(([a, b]) => pair(i, a, b, MA.lid))], G = RF.dormers, F = E.dormers, U = E.door, L = E.flat;
  return [[7, 0, null, cut(7, G.recess)], [0, null, null, cut(0, G.west)], [1, null, null, cut(1, G.south)], [2, null, j(2, M.w[0]), cut(2, G.east.slice(0, 2))], [2, j(2, M.w[1]), null, cut(2, G.east.slice(2))], [3, null, j(3, BY.u[1]), cut(3, G.avenue)], [3, j(3, BY.u[0]), null, wide(3, F.north, L.north), 8], [4, null, null, wide(4, F.west, L.west)], [5, null, j(5, NW.step), [...wide(5, [...F.south, [U.at, U.half]], L.south), pair(5, ...U.balcony, 0, MA.cut)]]]; })();

function roof(ctx, F, S) {
  const { B, near } = ctx, G = RF.dormers, [y0, y1] = Y.board, rim = (i) => CURVES[i][0][0] - 0.02, last = rim(5), [inset, ye] = MA.sheet;
  for (const [i, a, b, cuts, j] of RUNS) slope(ctx, S[i][0], S[i][1], i, a, b, cuts, j); if (near) for (const [i, a, b] of [[1, 0, 1], [2, 1, 2], [3, 2, 3], [4, 8, 4], [5, 4, 5]]) hips(ctx, F, i, a, b);
  // where the eaves end beside the middle part one sees their section
  for (const [w, e] of [[M.w[0], 1], [M.w[1], -1]]) section(ctx, S[2][0], at[2](w), [...CURVES[2].filter(([d]) => d > 0.1), [0.1, 469.3], [0.1, Y.soffit], [rim(2), y0]], e, K.board);
  // soffit, white board, gutter in two lines round the house; the strip of sheet on the upper edge of the tiles
  const W0 = CURVES[0][0][0] + 0.02, L = [[before(7, 0, rim(7)), meet(0, rim(7), rim(0))[2], meet(1, rim(0), rim(1))[2], meet(2, rim(1), rim(2))[2], before(2, at[2](M.w[0]), rim(2))], [before(2, at[2](M.w[1]), rim(2)), meet(3, rim(2), rim(3))[2], meet(4, rim(8), rim(4))[2], meet(5, rim(4), last)[2], before(5, at[5](NW.step), last)]];
  for (const line of L) { sweep(ctx, F, line, [[-W0, Y.soffit], [0, y0]], K.soffit); if (near) for (const d of [0.16, 0.41, 0.66, 0.91, 1.16]) { const h = y0 - ((y0 - Y.soffit) * d) / W0 - 0.004; sweep(ctx, F, line, [[-d - 0.012, h], [-d + 0.012, h]], K.seam); } sweep(ctx, F, line, [[0, y0], [0, y1 - 0.02]], K.board); sweep(ctx, F, line, near ? [[0, y1 - 0.02], [0.05, y1], [0.05, y1 + 0.05], [-0.03, y1 + 0.05]] : [[0, y1 - 0.02], [0.03, y1 + 0.02]], K.gutter, { mat: 'paint' }); }
  for (const [i, a, b, , j = i] of RUNS) { const g = (n) => { const d = CURVES[n].at(-1)[0]; return [d, d - inset]; }, o = g(j), Q = S[i][0], y = CURVES[j].at(-1)[1], s0 = (k) => a ?? meet(i, g(BEFORE[j])[k], o[k])[1], s1 = (k) => b ?? S[i][1] + meet(i + 1, o[k], g(AFTER[j])[k])[0]; sheet(ctx, Q, [[s0(0), y, o[0]], [s1(0), y, o[0]], [s1(1), ye, o[1]], [s0(1), ye, o[1]]], K.hip); }
  // the end of the newer mansard over the corner between the wings: a wall of sheet with a border round the curve
  { const [Q, len] = S[5], C = CURVES[5], c = (v) => v - NW.deep; section(ctx, Q, len, [...C, [C.at(-1)[0] - inset, ye], [c(UP.top[2]), UP.top[3]], [c(UP.avenue), UP.top[3]], [c(UP.avenue) - 0.3, UP.top[3] - 0.1], [-2.6, 471.4], [-2.3, 470], [-2, Y.soffit], [0, Y.soffit], [last, y0]], 1, K.metal);
    if (near) { B.F = Q; B.use('stone'); B.pat = PAINTED; const q = C.map(([x, y], k) => { const [p, r] = [C[Math.max(0, k - 1)], C[Math.min(C.length - 1, k + 1)]], l = Math.hypot(r[0] - p[0], r[1] - p[1]); return [x + ((r[1] - p[1]) / l) * 0.04, y - ((r[0] - p[0]) / l) * 0.04]; }); for (let k = 0; k + 1 < q.length; k++) B.oquad(Q(len - 0.2, q[k][1], q[k][0]), Q(len + 0.02, q[k][1], q[k][0]), Q(len + 0.02, q[k + 1][1], q[k + 1][0]), Q(len - 0.2, q[k + 1][1], q[k + 1][0]), K.metal, Q.dir(0, 0.4, 1)); B.pat = 0; } }
  upper(ctx, F);
  // dormers
  for (const [i, R] of [[0, G.west], [1, G.south], [2, G.east], [3, G.avenue], [7, G.recess]]) for (const [x, share] of R) dormer(ctx, S[i][0], at[i](x), share, i);
  for (const [i, k, j] of [[3, 'north', 8], [4, 'west', 4], [5, 'south', 5]]) { const [front, out, L] = E.flat[k]; for (const [x, half, h0, h1, w] of E.dormers[k]) flat(ctx, S[i][0], at[i](x), half, h0, h1, w, front, { blind: i === 5 ? [0.76, K.orange] : i === 4 ? [0.75, K.red] : null }); for (const [a, b] of L) lid(ctx, S[i][0], j, Math.min(at[i](a), at[i](b)), Math.max(at[i](a), at[i](b)), out); }
  if (near) { const { w, half: h, y: [a, b] } = RF.hatch, Q = S[0][0], s = at[0](w), d0 = depth(0, a) + 0.05, d1 = depth(0, b) + 0.05; plate(ctx, Q, s - h, s + h, a, b, -0.2, d0, K.metal, 'lrtd'); B.F = Q; for (const [m, e, col, z] of [['paint', 0, K.metal, 0], ['glass', 0.05, K.glass, 0.01]]) { B.use(m); B.pat = m === 'glass' ? 3 : 0; B.oquad(Q(s - h + e, a + e, d0 + z), Q(s + h - e, a + e, d0 + z), Q(s + h - e, b - e, d1 + z), Q(s - h + e, b - e, d1 + z), col, Q.dir(0, 0.3, 1)); } B.pat = 0; }
}
/** Upper roof: low slopes of weathered olive sheet over both wings, the newer end grey with a flat top, a coping between them; chimneys, flues, two dishes. */
function upper(ctx, F) {
  const { B, near } = ctx, yr = Y.ridge, [inset, ye] = MA.sheet, g = (i) => CURVES[i].at(-1)[0] - inset, v = (p, y) => [p[0], y, p[1]], T = (Q, col) => sheet(ctx, F, Q, col), [tu, t0, t1, yt] = UP.top, X = 9.6, R = UP.south, J = UP.north;
  const inn = meet(0, g(7), g(0))[2], sw = meet(1, g(0), g(1))[2], se = meet(2, g(1), g(2))[2], ne = meet(3, g(2), g(3))[2], nw = meet(4, g(8), g(4))[2], pw = meet(5, g(4), g(5))[2], a0 = rfN(X, -g(3)), a1 = rfN(X, -g(8)), s0 = rfN(NW.step, NW.deep + g(5)), rb = rfN(NW.step, NW.back + g(7)), rx = rfN(X, UP.avenue), rs = rfN(NW.step, UP.avenue), n0 = rfN(tu, t0), n1 = rfN(tu, t1), n2 = rfN(NW.step, t1), n3 = rfN(NW.step, t0);
  T([v(sw, ye), v(R, yr), v(J, yr), v(inn, ye)], K.olive); T([v(sw, ye), v(se, ye), v(R, yr)], K.olive); T([v(se, ye), v(ne, ye), v(J, yr), v(R, yr)], K.olive); T([v(ne, ye), v(a0, ye), v(rx, yr), v(J, yr)], K.olive); T([v(rb, ye), v(inn, ye), v(J, yr), v(rs, yr)], K.olive);
  T([v(a1, ye), v(nw, ye), v(n0, yt), v(rx, yr)], K.lead); T([v(nw, ye), v(pw, ye), v(n1, yt), v(n0, yt)], K.lead); T([v(pw, ye), v(s0, ye), v(n2, yt), v(n1, yt)], K.lead); T([v(n0, yt), v(n1, yt), v(n2, yt), v(n3, yt)], K.lead);
  { const [h, k] = UP.cross, w = M.gable[2], x = WIDE + M.out - M.thick + 0.02, b = 2.2; for (const e of [-1, 1]) T([[x, h - k * b, -w + e * b], [x, h, -w], [R[0] + 0.3, h - 0.02, -w]], K.cross); } // (over the middle part)
  for (const c of RF.chimneys) chimney(ctx, F, c, ye); for (const c of RF.northChimneys) chimney(ctx, ctx.N, c, ye); little(ctx, ctx.N, RF.small, UP.top[3]); if (!near) return;
  for (const [p, q, h] of [[sw, R, ye], [se, R, ye], [ne, J, ye], [R, J, yr], [inn, J, ye], [rx, J, yr]]) ridge(ctx, F, v(p, h), v(q, yr), K.hip, 0.04); for (const [p, q, h] of [[nw, n0, ye], [pw, n1, ye], [n0, n1, yt]]) ridge(ctx, F, v(p, h), v(q, yt), K.hip, 0.04); ridge(ctx, F, [WIDE - 0.4, UP.cross[0], -M.gable[2]], [R[0], UP.cross[0] - 0.02, -M.gable[2]], K.hip, 0.03);
  { const N = ctx.N, C = UP.coping, r = 0.22; B.F = N; B.use('stone'); B.pat = PAINTED; for (let i = 0; i + 1 < C.length; i++) { const [[u, c, y], [u1, c1, h]] = [C[i], C[i + 1]]; B.oquad(N(u - r, y, c), N(u + r, y, c), N(u1 + r, h, c1), N(u1 - r, h, c1), K.hip, [0, 1, 0]); for (const e of [-r, r]) B.oquad(N(u + e, y - 0.5, c), N(u1 + e, h - 0.5, c1), N(u1 + e, h, c1), N(u + e, y, c), K.hip, N.dir(e, 0, 0)); } B.pat = 0; }
  { const [a, b, c, d, h] = UP.light, y = (u) => ye + ((yr - ye) * (u - 0.46)) / (R[0] - 0.46) + h; B.F = F; B.use('stone'); B.pat = PAINTED; B.oquad(F(a, y(a), c), F(b, y(b), c), F(b, y(b), d), F(a, y(a), d), K.hip, [0, 1, 0]); for (const [p, q, n] of [[[a, c], [b, c], [0, 0, -1]], [[a, d], [b, d], [0, 0, 1]], [[a, c], [a, d], [-1, 0, 0]], [[b, c], [b, d], [1, 0, 0]]]) B.oquad(F(p[0], y(p[0]) - 0.5, p[1]), F(q[0], y(q[0]) - 0.5, q[1]), F(q[0], y(q[0]), q[1]), F(p[0], y(p[0]), p[1]), K.metal, F.dir(...n)); B.pat = 0; }
  { const [u, c, y, t] = RF.rod; rod(ctx, F, [u, y, c], [u, t, c], 0.012, K.iron); }
  for (const [k, u, c, y, r] of RF.dishes) { const Q = k === 'N' ? ctx.N : F, n = 10, tilt = 0.55, p = (i, s) => { const a = (2 * Math.PI * i) / n; return Q(u + s * r * Math.cos(a), y + s * r * Math.sin(a) * Math.cos(tilt), c + 0.12 - s * r * Math.sin(a) * Math.sin(tilt) - (1 - s) * 0.12); }; rod(ctx, Q, [u, 471.6, c - 0.1], [u, y, c - 0.1], 0.03, K.steel); B.F = Q; B.use('paint'); B.pat = 0; for (let i = 0; i < n; i++) for (const e of [1, -1]) B.otri(p(i, 1), p(i + 1, 1), Q(u, y, c + (e > 0 ? 0 : -0.01)), K.dish, Q.dir(0, 0.5 * e, e)); }
}
/** Chimney: a rendered stack, on it a head of red brick with dark openings under a steep little roof of tiles, in some a metal flue. Far off the stack and that roof. */
function chimney(ctx, F, [u0, u1, c0, c1, t, way, flue, plain], y0) {
  const { B, near } = ctx, { roof: h, head: d, eave: o } = RF.chimney, along = way === 'u', [p0, p1, q0, q1] = along ? [u0, u1, c0, c1] : [c0, c1, u0, u1], G = (p, y, q) => (along ? F(p, y, q) : F(q, y, p)), D3 = (p, y, q) => (along ? F.dir(p, y, q) : F.dir(q, y, p)), qm = (q0 + q1) / 2, e0 = t - h, b0 = e0 - d, pot = 'stone', T = (m) => { B.F = F; B.use(m); B.pat = m === pot ? PAINTED : 0; };
  const [x0, x1, z0, z1] = [u0 + o, u1 - o, c0 + o, c1 - o]; T(pot);
  if (plain) { box(B, F, x0, x1, y0 - 0.05, e0 + 0.02, z0, z1, K.grey, 'fblr'); for (const [q, e] of [[q0, -1], [q1, 1]]) B.oquad(G(p0, e0, q), G(p1, e0, q), G(p1, t, qm), G(p0, t, qm), K.grey, D3(0, 1, e)); for (const [p, e] of [[p0, -1], [p1, 1]]) B.otri(G(p, e0, q0), G(p, e0, q1), G(p, t, qm), K.grey, D3(e, 0, 0)); if (near) box(B, F, u0, u1, e0 - 0.06, e0, c0, c1, K.grey, 'fblrd'); B.pat = 0; return; }
  if (near) { box(B, F, x0 + 0.05, x1 - 0.05, y0 - 0.05, b0, z0 + 0.05, z1 - 0.05, K.stack, 'fblr'); box(B, F, x0, x1, b0, e0 + 0.02, z0, z1, K.brick, 'fblrd'); } else box(B, F, x0, x1, y0 - 0.05, e0 + 0.05, z0, z1, K.stack, 'fblr');
  T('roof'); for (const [q, e] of [[q0, -1], [q1, 1]]) B.oquad(G(p0, e0, q), G(p1, e0, q), G(p1, t, qm), G(p0, t, qm), K.cap, D3(0, 1, e)); T(pot); for (const [p, e] of [[p0 + (near ? o : 0), -1], [p1 - (near ? o : 0), 1]]) B.otri(G(p, e0 + 0.02, q0 + o), G(p, e0 + 0.02, q1 - o), G(p, t - 0.03, qm), K.brick, D3(e, 0, 0));
  if (near) { T(pot); for (const [q, e] of [[q0, -1], [q1, 1]]) { B.oquad(G(p0, e0 - 0.05, q), G(p1, e0 - 0.05, q), G(p1, e0, q), G(p0, e0, q), K.cap, D3(0, 0, e)); B.oquad(G(p0, e0 - 0.05, q), G(p1, e0 - 0.05, q), G(p1, e0 - 0.05, q - e * o), G(p0, e0 - 0.05, q - e * o), K.brick, D3(0, -1, 0)); for (const [p, w] of [[p0, -1], [p1, 1]]) { B.oquad(G(p, e0 - 0.05, q), G(p, e0, q), G(p, t, qm), G(p, t - 0.07, qm), K.cap, D3(w, 0, 0)); B.oquad(G(p, e0 - 0.05, q), G(p, t - 0.07, qm), G(p - w * o, t - 0.07, qm), G(p - w * o, e0 - 0.05, q), K.brick, D3(0, -1, -e)); } }
    const holes = (a, b, put, dir) => { const n = Math.max(1, Math.round((b - a) / 0.42)); for (let i = 0; i < n; i++) { const m = a + ((i + 0.5) * (b - a)) / n; B.oquad(put(m - 0.11, b0 + 0.17), put(m + 0.11, b0 + 0.17), put(m + 0.11, e0 - 0.09), put(m - 0.11, e0 - 0.09), K.deep, dir); } }, z = 0.004; holes(x0 + 0.05, x1 - 0.05, (m, y) => F(m, y, z0 - z), F.dir(0, 0, -1)); holes(x0 + 0.05, x1 - 0.05, (m, y) => F(m, y, z1 + z), F.dir(0, 0, 1)); holes(z0 + 0.05, z1 - 0.05, (m, y) => F(x0 - z, y, m), F.dir(-1, 0, 0)); holes(z0 + 0.05, z1 - 0.05, (m, y) => F(x1 + z, y, m), F.dir(1, 0, 0));
    box(B, F, x0 - 0.03, x1 + 0.03, b0 + 0.02, b0 + 0.1, z0 - 0.03, z1 + 0.03, K.brick, 'fblrtd'); }
  B.pat = 0; if (flue && (near || flue > 475.2)) { const u = u0 + (u1 - u0) * 0.5, c = c0 + (c1 - c0) * 0.3; rod(ctx, F, [u, t - 0.5, c], [u, flue - 0.14, c], 0.055, K.flue); if (near) T('paint'), box(B, F, u - 0.09, u + 0.09, flue - 0.16, flue, c - 0.09, c + 0.09, K.flue, 'fblrtd'); else T('paint'), box(B, F, u - 0.06, u + 0.06, flue - 0.16, flue, c - 0.06, c + 0.06, K.flue, 'fblrt'); }
}

/** Small chimney: a pale block whose long sides open between posts, a thin cover on it, a flue. */
function little(ctx, N, [u0, u1, c0, c1, y1, ym, y0, fu, fc, ft], foot) {
  const { B, near } = ctx, o = 0.06, [a, b, c, d] = [u0 + o, u1 - o, c0 + o, c1 - o], um = (u0 + u1) / 2, T = () => { B.F = N; B.use('stone'); B.pat = PAINTED; }; T(); if (!near) { box(B, N, a, b, foot - 0.3, y1, c, d, K.stack, 'fblr'); }
  else { box(B, N, a, b, foot - 0.3, y0, c + 0.12, d - 0.12, K.brick, 'lr'); for (const z of [c, d - 0.12]) box(B, N, a, b, foot - 0.3, y1, z, z + 0.12, K.stack, 'fblr'); box(B, N, a + 0.1, b - 0.1, y0, y1, c + 0.1, d - 0.1, K.deep, 'lr'); const n = 3; for (let i = 1; i <= n; i++) { const z = c + 0.12 + ((d - c - 0.24) * i) / (n + 1) - 0.05; box(B, N, a, b, y0, y1, z, z + 0.1, K.stack, 'fblr'); } }
  for (const [p, h0, q, h1] of [[u0, y1, um, ym], [um, ym, u1, y1]]) B.oquad(N(p, h0, c0), N(q, h1, c0), N(q, h1, c1), N(p, h0, c1), K.cover, [0, 1, 0]); if (near) { for (const [z, e] of [[c0, -1], [c1, 1]]) B.oquad(N(u0, y1 - 0.05, z), N(u1, y1 - 0.05, z), N(u1, y1 + 0.02, z), N(u0, y1 + 0.02, z), K.cover, N.dir(0, 0, e)), B.otri(N(u0, y1, z + e * 0.002), N(u1, y1, z + e * 0.002), N(um, ym, z + e * 0.002), K.cover, N.dir(0, 0, e)); for (const [u, e] of [[u0, -1], [u1, 1]]) B.oquad(N(u, y1 - 0.05, c0), N(u, y1 - 0.05, c1), N(u, y1, c1), N(u, y1, c0), K.cover, N.dir(e, 0, 0)); B.oquad(N(u0, y1 - 0.05, c0), N(u1, y1 - 0.05, c0), N(u1, y1 - 0.05, c1), N(u0, y1 - 0.05, c1), K.cover, [0, -1, 0]); rod(ctx, N, [fu, ym - 0.1, fc], [fu, ft - 0.08, fc], 0.05, K.flue); B.F = N; B.use('paint'); box(B, N, fu - 0.09, fu + 0.09, ft - 0.1, ft, fc - 0.09, fc + 0.09, K.flue, 'fblrtd'); }
  B.pat = 0;
}

// ---- the newer end
function newer(ctx, S) {
  const { near } = ctx, U = E.door, ops = (i, L, ks = [1, 2]) => L.flatMap(([x, w, n]) => ks.map((k) => opening(at[i](x), k, { w, cols: n, mid: n > 2 ? 0.05 : 0.07, barW: 0.06, depth: 0.2 }))), sills = (Q, O) => { if (near) for (const o of O) plate(ctx, Q, o.u - o.w / 2 - 0.05, o.u + o.w / 2 + 0.05, o.y0 - 0.07, o.y0 - 0.01, 0, 0.09, K.slab); };
  { const [Q, L] = S[5], O = ops(5, E.south, [0, 1, 2]); wall(ctx, Q, 0, L, Y.foot, Y.soffit, W(K.plain), O); sills(Q, O); if (near) { face(ctx, Q, O[2].u - O[2].w / 2, O[2].u + O[2].w / 2, 465.6, O[2].y1, -0.06, K.orange, PAINTED); const [a, b] = E.awning.map(at[5]); paint(ctx, Q, a, b, 467.52, 467.64, 0.04, 0.3, K.cream, 'flrd'); } }
  { const [Q, L] = S[4], O = ops(4, E.west, [0, 1, 2]); wall(ctx, Q, 0, L, Y.foot, Y.soffit, W(K.plain), O); sills(Q, O); }
  { const [Q, L] = S[3], O = ops(3, E.north), s = at[3](BY.u[0]); wall(ctx, Q, s, L, Y.base, Y.soffit, W(K.plain), O); sills(Q, O); }
  // door of the attic with its balcony in the slope: solid sides, glass and rails between two posts, the awning let down over it
  const { B } = ctx, [Q] = S[5], s = at[5](U.at), c = E.flat.south[0], [a, b] = U.balcony.map(at[5]), y = U.floor, [y0, y1] = U.slab, t = U.side, p = U.post; flat(ctx, Q, s, U.half, y, U.head, U.w, c, { door: true, op: { cols: 3, mid: 0.05, barW: 0.05 } });
  plate(ctx, Q, a, b, y0, y1, 0.3, U.out, K.plain, 'flrd'); level(ctx, Q, [[a, 0], [b, 0], [b, U.out - 0.06], [a, U.out - 0.06]], y, K.slab); for (const [e, u] of [[-1, a], [1, b - t]]) plate(ctx, Q, u, u + t, y0, U.top, -0.12, U.out - 0.1, K.plain, 'lrt'); face(ctx, Q, a, b, y, 468.62, 0.004, K.plain, PAINTED);
  if (!near) { sweep(ctx, Q, [[a, U.out], [b, U.out]], [[0, y1], [0, U.top]], K.light); return; }
  level(ctx, Q, [[a, U.out - 0.06], [b, U.out - 0.06], [b, U.out], [a, U.out]], y1, K.plain); plate(ctx, Q, a, b, y, y1, U.out - 0.06, U.out, K.plain, 'b'); for (const u of [a, b - p]) plate(ctx, Q, u, u + p, y, U.top + 0.03, U.out - 0.16, U.out, K.plain, 'fblrt');
  const [r0, r1] = U.rails, f = U.out - 0.05; B.F = Q; B.use('pane'); B.pat = -1; B.oquad(Q(a + p, r0, f), Q(b - p, r0, f), Q(b - p, r1, f), Q(a + p, r1, f), K.light, Q.dir(0, 0, 1)); B.pat = 0; for (const h of [r0, r1]) wire(ctx, Q, a + p, b - p, h, f + 0.02, 0.022, K.steel); for (const k of [1 / 3, 2 / 3]) { const u = a + p + (b - a - 2 * p) * k; paint(ctx, Q, u - 0.018, u + 0.018, y, r1, f - 0.02, f + 0.02, K.steel, 'fblr'); }
  const [w, h, o, dn] = U.cloth; B.F = Q; B.use('paint'); B.pat = 0; B.oquad(Q(s - w, h, c + 0.05), Q(s + w, h, c + 0.05), Q(s + w, dn, o), Q(s - w, dn, o), K.cloth, Q.dir(0, 1, 0.5)); paint(ctx, Q, s - w, s + w, dn - 0.1, dn, o, o + 0.02, K.white, 'fb'); face(ctx, Q, s - U.w + 0.07, s + U.w - 0.07, U.blind, U.head - 0.05, c - 0.07, K.red, PAINTED);
}

// ---- annex between the wings
/** An outside blind let down and closed: slats of grey metal, 8.5 cm high. */
const slats = (ctx, Q, a, b, y0, y1, c = -0.05) => face(ctx, Q, a, b, y0, y1, c, K.slats, LOUVRE, (u, y) => [0.75, (y * 0.22) / A.slat]);
function annex(ctx, F) {
  const { B, near } = ctx, [n0, n1, w1, s1] = A.line, [oW, oS, oN] = A.over, y = A.roof, [e0, e1, e2] = A.edge, top = e0 + 0.12, { u: [xn, xs], y: ys, panes } = A.strip, S = [ceSide(F, [n0, n1]), ceSide(F, [n1, w1]), ceSide(F, [w1, s1])], [l0, l1, ld] = A.ledge, [b0, b1] = A.box;
  /** a band of windows between a and b: pale double posts [middle, half width] that go on down over the panels, dark boxes [from, to] of the height bh over it; before every bay a blind, let down and closed, but for the one with the number `open`: a dark frame with a stile and a transom */
  const bandOf = (Q, a, b, posts, boxes, bh, open = -1) => {
    if (!near) return; const all = [[a, 0.07], ...posts, [b, 0.07]], g = 0.012; for (const [m, h] of all) for (const [p, q] of h < 0.1 ? [[m - h, m + h]] : [[m - h, m - g], [m + g, m + h]]) plate(ctx, Q, p, q, A.sill, A.head, -0.12, -0.02, K.post, 'flr'); for (const [m, h] of posts) face(ctx, Q, m - h, m + h, l1, A.sill - 0.06, 0.016, K.annex, PAINTED);
    for (const [p, q] of boxes) paint(ctx, Q, p, q, b0, bh, 0, 0.09, K.box, 'flrtd'); paint(ctx, Q, a, b, A.sill - 0.05, A.sill, 0, 0.05, K.frame, 'ftd');
    all.slice(1).forEach(([m, h], i) => { const p = all[i][0] + all[i][1], q = m - h; if (i !== open) return slats(ctx, Q, p, q, A.sill, A.head); const x = q - (q - p) * 0.42; paint(ctx, Q, p, q, A.transom - 0.04, A.transom + 0.04, -0.15, -0.1, K.frame); paint(ctx, Q, x - 0.05, x + 0.05, A.sill, A.head, -0.15, -0.1, K.frame); });
  };
  const long = (a, b, y0 = A.sill, y1 = A.head) => ({ u: (a + b) / 2, w: b - a, y0, y1, cols: 1, rows: 1, edge: 0.05, depth: 0.16, trim: false, sill: false });
  { const [Q, L] = S[2], [a, b] = A.south.band, m = A.south.small, e = L + xs; wall(ctx, Q, 0, L, l1, top, W(K.annex), [long(a, b), long(...m.u, ...m.y)]); wall(ctx, Q, 0, e, Y.foot, l1, W(K.low), A.south.low.map(([m, n]) => ({ u: (m + n) / 2, w: n - m, y0: 453.4, y1: A.south.lowHead, kind: 'dark', depth: 0.3, trim: false, sill: false }))); face(ctx, Q, e, L, Y.foot, l1, 0, K.annex, PAINTED); bandOf(Q, a, b, A.south.posts, A.south.boxes, b1); plate(ctx, Q, L - 0.02, L, Y.foot, top, -0.1, 0, K.annex, 'r');
    if (near) { band(ctx, Q, 0, e, l0, l1, ld, K.annex); face(ctx, Q, a - 0.1, b + 0.1, l1, A.sill - 0.06, 0.012, K.panel, PAINTED); const x = (A.south.boxes[0][1] + A.south.boxes[1][0]) / 2; rod(ctx, Q, [x, b1 + 0.08, 0.05], [x, A.sill, 0.05], 0.018, K.steel);
      const [p, q] = m.u, [h0, h1] = m.y, [x0, x1, y0, y1] = m.box; for (const v of m.posts) paint(ctx, Q, v - 0.06, v + 0.06, h0, h1, -0.15, -0.1, K.white); paint(ctx, Q, p, q, m.transom - 0.05, m.transom + 0.05, -0.15, -0.09, K.white); paint(ctx, Q, x0, x1, y0, y1, 0, 0.09, K.small, 'flrtd'); slats(ctx, Q, p, q, m.transom - 0.05, h1); } }
  { const [Q, L] = S[1], { from: f, bay: w, n, low } = A.west, a = L - f - n * w, b = L - f; wall(ctx, Q, 0, L, l1, top, W(K.annex), [long(a, b)]); wall(ctx, Q, 0, L, Y.foot, l1, W(K.low), [{ u: L - (low[0] + low[1]) / 2, w: low[1] - low[0], y0: low[2], y1: low[3], cols: 3, depth: 0.15, trim: false, sill: false }]); bandOf(Q, a, b, Array.from({ length: n - 1 }, (_, i) => [a + (i + 1) * w, 0.12]), [[a - 0.12, b + 0.1]], A.boxWest, n - 1); if (near) { band(ctx, Q, 0, L, l0, l1, ld, K.annex); face(ctx, Q, a - 0.1, b + 0.1, l1, A.sill - 0.06, 0.012, K.panel, PAINTED); } }
  { const [Q, L] = S[0]; wall(ctx, Q, 0, L, Y.foot, top, W(K.annex), [2.4, 5.6, 8.8].map((u) => ({ u, w: 1.6, y0: A.sill, y1: A.head, cols: 2, depth: 0.16, trim: false, sill: false }))); }
  // roof: gravel inside a thin light edge, under that the soffit slants back to the wall; beside the house a strip of sheet with raised panes
  const nw = [n1[0] - oW, n1[1] - oN - 0.07], sw = [w1[0] - oW, w1[1] + oS], north = (u) => n0[1] + ((n1[1] - n0[1]) * (u - n0[0])) / (n1[0] - n0[0]), south = (u) => w1[1] + ((s1[1] - w1[1]) * (u - w1[0])) / (s1[0] - w1[0]), a = [xs, south(xs) + oS], b = [xn, north(xn) - oN], ring = [b, nw, sw, a], line = (c) => xs + ((xn - xs) * (c - a[1])) / (b[1] - a[1]);
  sweep(ctx, F, ring, near ? [[0, e1], [0, e2], [-0.1, e2], [-0.12, y]] : [[0, e1 - 0.06], [0, y]], K.edge); level(ctx, F, near ? [[b[0], b[1] + 0.12], [nw[0] + 0.14, nw[1] + 0.12], [sw[0] + 0.12, sw[1] - 0.12], [a[0], a[1] - 0.12]] : ring, y, K.gravel);
  if (near) { const inner = [[xn, north(xn)], n1, w1, [xs, south(xs)]]; for (let i = 0; i < 3; i++) sheet(ctx, F, [[ring[i][0], e1, ring[i][1]], [ring[i + 1][0], e1, ring[i + 1][1]], [inner[i + 1][0], e0, inner[i + 1][1]], [inner[i][0], e0, inner[i][1]]], K.eave, { up: -1 }); } else level(ctx, F, ring, e1 - 0.06, K.eave, { up: -1 });
  for (const [c0, c1, k] of near ? panes : [[-15.1, -0.16, 0]]) { const up = ys + (k === 2 ? 0.14 : 0), col = [K.plates, K.milky, K.milky][k], first = c0 < -15, Q = [first ? b : [line(c0), c0], [line(c1), c1], [0.02, c1], [0.02, first ? north(0) - oN : c0]]; level(ctx, F, Q, up, col); if (k === 2) for (const [p, q, n] of [[Q[0], Q[1], [-1, 0, 0]], [Q[1], Q[2], [0, 0, 1]], [Q[0], Q[3], [0, 0, -1]]]) { B.F = F; B.use('stone'); B.pat = PAINTED; B.oquad(F(p[0], ys, p[1]), F(q[0], ys, q[1]), F(q[0], up, q[1]), F(p[0], up, p[1]), K.dark, F.dir(...n)); B.pat = 0; } }
  { const [Q] = ceSide(F, [a, b]), l = a[1] - b[1]; plate(ctx, Q, 0, l, y - 0.05, ys, -0.02, 0, K.edge, 'b'); } { const [Q, L] = S[2]; plate(ctx, Q, L + xs, L, e0 + 0.1, ys - 0.01, 0, 0.05, K.edge, 'flrtd'); if (near) section(ctx, Q, L + xs, [[0, e0], [oS, e1], [oS, e2], [0, e2]], 1, K.edge); else plate(ctx, Q, L + xs - 0.02, L + xs, e1 - 0.06, y, 0, oS, K.edge, 'r'); }
}

// ---- the yard: terrace, glass roof, umbrellas
function yard(ctx, S) {
  const { B, near } = ctx, [Q] = S[2], s = at[2], T = TE.floor, o = TE.out, c = 0.02;
  for (let i = 0; i + 1 < T.length; i++) { const [[a, y0], [b, y1]] = [T[i], T[i + 1]]; B.F = Q; B.use('stone'); B.pat = PAINTED; const v = (w, y, d) => Q(s(w), y, d); B.oquad(v(a, y0, c), v(b, y1, c), v(b, y1, o), v(a, y0, o), K.floor, [0, 1, 0]); B.oquad(v(a, y0 - TE.thick, o), v(b, y1 - TE.thick, o), v(b, y1, o), v(a, y0, o), K.steel, Q.dir(0, 0, 1)); if (near) B.oquad(v(a, y0 - TE.thick, c), v(b, y1 - TE.thick, c), v(b, y1 - TE.thick, o), v(a, y0 - TE.thick, o), K.under, [0, -1, 0]); if (!i) B.oquad(v(a, y0 - TE.thick, c), v(a, y0 - TE.thick, o), v(a, y0, o), v(a, y0, c), K.steel, Q.dir(-1, 0, 0)); B.pat = 0; }
  { const [a, b] = CA.w, [y0, y1] = CA.y, d = CA.out; B.F = Q; if (near) { B.use('pane'); B.pat = -1; } else { B.use('stone'); B.pat = PAINTED; } B.oquad(Q(s(a), y0, 0.14), Q(s(b), y0, 0.14), Q(s(b), y1, d), Q(s(a), y1, d), K.glass, Q.dir(0, 1, -0.1)); B.pat = 0; }
  { const [a, b] = RF.parapet.u, w = s(RF.parapet.w), t = RF.parapet.top; plate(ctx, Q, w - 0.12, w + 0.12, 453, t, a, b, K.base, near ? 'fblrt' : 'lrt'); }
  if (!near) return;
  const [r0, r1] = [T[0][0], RF.parapet.w], y = (w) => { const k = Math.max(1, T.findIndex(([a]) => a >= w)), [a, b] = [T[k - 1], T[k]]; return a[1] + ((b[1] - a[1]) * (w - a[0])) / (b[0] - a[0]); };
  rail(ctx, Q, [[s(r0) + 0.03, 0.1], [s(r0) + 0.03, o - 0.04], [s(20), o - 0.04]], y(r0), TE.rail, K.steel); for (const [a, b] of [[20, 22], [22, 24], [24, 26], [26, r1]]) rail(ctx, Q, [[s(a), o - 0.04], [s(b), o - 0.04]], y((a + b) / 2), TE.rail, K.steel);
  for (const w of [10.7, 13.9, 17.1, 20.3, 23.4]) rod(ctx, Q, [s(w), y(w) - TE.thick, o - 0.12], [s(w), 452.3, o - 0.12], 0.05, K.steel);
  { const [a, b] = CA.w, [y0, y1] = CA.y, d = CA.out, k = (y1 - y0) / (d - 0.14); for (let i = 0; i <= CA.bays; i++) { const u = s(a + ((b - a) * i) / CA.bays); B.F = Q; B.use('paint'); B.pat = 0; for (const e of [-0.025, 0.025]) B.oquad(Q(u + e, y0 - 0.09, 0.14), Q(u + e, y1 - 0.09, d), Q(u + e, y1 - 0.01, d), Q(u + e, y0 - 0.01, 0.14), K.steel, Q.dir(e, 0, 0)); B.oquad(Q(u - 0.025, y0 - 0.09, 0.14), Q(u + 0.025, y0 - 0.09, 0.14), Q(u + 0.025, y1 - 0.09, d), Q(u - 0.025, y1 - 0.09, d), K.steel, [0, -1, 0]); B.oquad(Q(u - 0.03, y0 + 0.015, 0.14), Q(u + 0.03, y0 + 0.015, 0.14), Q(u + 0.03, y0 + 0.015 + k * (d - 0.14), d), Q(u - 0.03, y0 + 0.015 + k * (d - 0.14), d), K.steel, [0, 1, 0]); if (i % 2 === 0) rod(ctx, Q, [u, y1 - 0.09, d - 0.1], [u, y(a + ((b - a) * i) / CA.bays), d - 0.1], 0.035, K.steel); } paint(ctx, Q, s(a), s(b), y1 - 0.1, y1 + 0.02, d, d + 0.05, K.steel, 'fblrtd'); }
  for (const [w, d] of TE.umbrellas) { const [h0, h1] = TE.umbrella, r = TE.half, u = s(w), C = [[-r, -r], [r, -r], [r, r], [-r, r]].map(([i, j]) => [u + i, d + j * 0.98]); rod(ctx, Q, [u, y(w), d], [u, h1 - 0.02, d], 0.025, K.steel); B.F = Q; B.use('paint'); B.pat = 0; C.forEach((p, i) => { const q = C[(i + 1) % 4], n = Q.dir((p[0] + q[0]) / 2 - u, 0, (p[1] + q[1]) / 2 - d); B.otri(Q(p[0], h0, p[1]), Q(q[0], h0, q[1]), Q(u, h1, d), K.shade, [n[0], r * 2, n[2]]); B.oquad(Q(p[0], h0 - 0.16, p[1]), Q(q[0], h0 - 0.16, q[1]), Q(q[0], h0, q[1]), Q(p[0], h0, p[1]), K.shade, n); }); }
}
/** Downpipes: from the gutter slanting back to the wall, then down. */
function pipes(ctx, S) {
  const go = (Q, a, b, h, foot, c = 0.1) => { rod(ctx, Q, [a, Y.board[1] - 0.1, 1.34], [a, Y.board[0] - 0.08, 1.34], 0.045, K.pipe); rod(ctx, Q, [a, Y.board[0] - 0.08, 1.34], [b, h, c], 0.045, K.pipe); rod(ctx, Q, [b, h + 0.02, c], [b, foot, c], 0.05, K.pipe); };
  { const [a, b, h] = RF.pipes.south, [u, y0, y1, y2] = RF.pipes.annex, Q = S[1][0]; go(Q, a, b, h, 457.5, 0.22); plate(ctx, Q, u - 0.3, u + 0.07, y0 - 0.02, y0 + 0.1, 0.07, 0.24, K.pipe, 'fblrtd'); rod(ctx, Q, [u, y0, 0.16], [u, y1, 0.16], 0.04, K.pipe); rod(ctx, Q, [u, y1 + 0.02, 0.16], [b, y2, 0.22], 0.04, K.pipe); } { const [a, b, h] = RF.pipes.west; go(S[0][0], at[0](a), at[0](b), h, 454.8); } { const [a, b, h] = RF.pipes.end; go(S[5][0], at[5](a), at[5](b), h, 454.8, 0.07); }
}

export function buildRuchonnet15(B, { lod = 'near' } = {}) {
  const F = rfFrame(), ctx = { B, near: lod === 'near', plain: PAINTED, N: rfNorth() }, S = P.map((p, i) => ceSide(F, [p, P[(i + 1) % N8]]));
  old(ctx, S); shops(ctx, S); newer(ctx, S); roof(ctx, F, S); annex(ctx, F); yard(ctx, S); if (ctx.near) pipes(ctx, S); B.pat = 0;
}

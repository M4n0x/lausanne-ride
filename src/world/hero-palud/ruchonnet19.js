// Avenue Louis-Ruchonnet 19 (w32): the pale block of flats beside the long house over the museums' square. Owner: hero-palud. Numbers, sources and what is assumed: ruchonnet19-plan.js.
// Five floors over a darker ground storey. To the square two closed bays with windows of four leaves and between them long balconies behind blue-grey sheets, the outer ones round the corners. In the middle of the west and the east
// side a column of loggias behind rounded parapets. Pale frames, slabs and low guards at every window, grey blinds. A low hipped roof with a flat middle and a skylight.
import { box, rgb } from './geom.js';
import { LOUVRE, PAINTED, face } from './facade.js';
import { band, wall } from './kit.js';
import { rod } from './mercerie.js';
import { paint } from './centrale31.js';
import { ceBow, ceSide } from './centrale31-plan.js';
import { bars, beside, level, ridge, sheet, sweep } from './ruchonnet.js';
import { RN, rnEaves, rnFrame, rnTiles, rnWalls } from './ruchonnet19-plan.js';

const K = {
  wall: rgb('#b9b8b5'), low: rgb('#918f8d'), frame: rgb('#bebdb5'), slab: rgb('#95948f'), cap: rgb('#908f8b'), strip: rgb('#848380'), mould: rgb('#aeada8'), cover: rgb('#8f8e8a'), band: rgb('#b0afac'), cream: rgb('#a5a496'), white: rgb('#d3d6d6'), board: rgb('#c5c6bc'), soffit: rgb('#a9a8a4'), blind: rgb('#6b6d71'), deep: rgb('#3b3a3b'), iron: rgb('#3f4142'), plate: rgb('#7a7978'),
  sheet: rgb('#69727a'), screen: rgb('#757d82'), post: rgb('#747e85'), edge: rgb('#7b848a'), rail: rgb('#565c61'), notch: rgb('#3b3f42'), bar: rgb('#807d7e'), under: rgb('#5d5e60'), floor: rgb('#a3a2a0'), between: rgb('#5e6161'), rib: rgb('#77746f'), red: rgb('#743b44'), cloth: rgb('#8f303b'), roll: rgb('#7f7f7f'), lead: rgb('#94979a'), pipe: rgb('#3b302a'),
  tile: rgb('#6c6259'), rim: rgb('#8b8f93'), flat: rgb('#585a5e'), glass: rgb('#3c444d'), light: rgb('#9ca0a5'), chimney: rgb('#a09e97'), stone: rgb('#b3b6b8'), hood: rgb('#2b2b2d'), gutter: rgb('#3d3836'),
};
const { floors: FL, y: Y, window: WI, loggia: LG, bay: BY, northBay: NB, sheet: SH, band: BD, north: N, long: LONG } = RN, S = rnWalls(), FINE = (u, y) => [0.75, y * 5]; // slats every 4.4 cm
const W = (col, o = {}) => ({ pat: PAINTED, col, bar: K.white, trim: K.frame, reveal: col, ...o });
/** Opening of a window whose middle is at u, on the floor f. */
const opening = (u, f, o = {}) => ({ u, w: WI.w, y0: f + WI.sill, y1: f + WI.head, cols: 2, rows: 1, mid: 0.083, barW: 0.075, edge: 0.12, head: true, depth: WI.depth, trimW: WI.frame, sill: false, ...o });
const door = (u, f, w, o = {}) => opening(u, f, { w, y0: f + 0.05, ...o });

/** A bar as thin as a finger along u: one face, turned a little downwards, for it is seen from the street. */
const wire = ({ B }, F, u0, u1, y, c, r, col) => { const dy = r * 0.9, dc = r * 0.42; B.F = F; B.use('paint'); B.pat = 0; B.oquad(F(u0, y - dy, c - dc), F(u1, y - dy, c - dc), F(u1, y + dy, c + dc), F(u0, y + dy, c + dc), col, F.dir(0, -0.42, 0.9)); };
/** What belongs to a window: slab under it as wide as its frame, low guard of three thin bars between two plates on that frame, blind let down over a share of it. */
function dress(ctx, Q, o, { c = 0, slab = true, share = 0 } = {}) {
  const { B, near } = ctx, a = o.u - o.w / 2, b = o.u + o.w / 2, [p0, p1, pw] = WI.plate; if (!near) return;
  if (slab) { B.F = Q; B.use('stone'); B.pat = PAINTED; box(B, Q, a - WI.frame, b + WI.frame, o.y0 + WI.slab[0], o.y0 + WI.slab[1], c, c + WI.slabOut, K.slab, 'flrtd'); B.pat = 0; }
  for (const h of WI.bars) wire(ctx, Q, a, b, o.y0 + h, c + 0.085, WI.bar, K.iron);
  for (const s of [a - WI.frame / 2, b + WI.frame / 2]) paint(ctx, Q, s - pw / 2, s + pw / 2, o.y0 + p0, o.y0 + p1, c + 0.06, c + 0.095, K.plate, 'flrtd');
  if (share) { const y = o.y1 - (o.y1 - o.y0 - 0.036) * share; face(ctx, Q, a, b, y, o.y1, c - 0.022, K.blind, LOUVRE, FINE); paint(ctx, Q, a, b, y - 0.03, y, c - 0.04, c - 0.012, K.plate, 'fdt'); }
}

/** Cornice along the line P (outside on the right hand): a moulding, over it a sloping cover with a thin edge. Its two ends are closed, unless they run against something. */
function cornice(ctx, Q, P, { mould: [m0, m1], cover: [w, e0, e1], mouldOut: m, out }, ends = [true, true]) {
  if (!ctx.near) { sweep(ctx, Q, P, [[0, m0], [out, e0], [out, e1], [0, w]], K.cover); return; }
  sweep(ctx, Q, P, [[0, m0], [m, m0], [m, m1]], K.mould); sweep(ctx, Q, P, [[m - 0.02, e0], [out, e0], [out, e1], [0, w]], K.cover);
  const { B } = ctx; B.F = Q; B.use('stone'); B.pat = PAINTED;
  for (const [i, j] of [[0, 1], [P.length - 1, P.length - 2]].filter((_, k) => ends[k])) { const [a, b] = [P[i], P[j]], l = Math.hypot(a[0] - b[0], a[1] - b[1]), t = [(a[0] - b[0]) / l, (a[1] - b[1]) / l], n = i ? [-t[1], t[0]] : [t[1], -t[0]], v = (d, y) => Q(a[0] + n[0] * d, y, a[1] + n[1] * d), to = Q.dir(t[0], 0, t[1]); B.oquad(v(0, m0), v(m, m0), v(m, e0), v(0, e0), K.mould, to); B.oquad(v(0, e0), v(out, e0), v(out, e1), v(0, w), K.cover, to); }
  B.pat = 0;
}

// ---- west and east side
function flanks(ctx, F) {
  const { near } = ctx, [a, b] = LG.at, e = 0.2, share = (k, c) => RN.blinds.find(([f, m]) => f === k && m === c)?.[2] ?? 0;
  for (const west of [true, false]) {
    const [Q, L] = ceSide(F, west ? [S[3], S[0]] : [S[1], S[2]]), s = west ? (c) => c - N : (c) => -c, span = (p, q) => (west ? [s(p), s(q)] : [s(q), s(p)]);      // (p further north than q)
    const low = [...RN.columns.map((c) => [c, opening(s(c), 0, { y0: RN.low.y[0], y1: RN.low.y[1] })]), ...RN.low.at.map((c) => [c, opening(s(c), 0, { w: RN.low.w, y0: RN.low.y[0], y1: RN.low.y[1] })])];
    wall(ctx, Q, 0, L, Y.foot, Y.low, W(K.low), low.map((o) => o[1])); for (const [c, o] of low) dress(ctx, Q, o, { share: share(0, c) });
    for (const [p, q] of [[N, a - e], [b + e, 0]]) {
      const here = RN.columns.filter((c) => c > p && c < q), ops = here.flatMap((c) => FL.slice(1).map((f, i) => [i + 1, c, opening(s(c), f)]));
      wall(ctx, Q, ...span(p, q), Y.low, Y.soffit, W(K.wall), ops.map((o) => o[2])); for (const [k, c, o] of ops) dress(ctx, Q, o, { share: share(k, c), slab: k < 5 });
      if (near) band(ctx, Q, ...span(p, Math.min(q, RN.ends)), ...BD.y, BD.out, K.band);
    }
    const [r0, r1] = span(a, b), top = (k) => (k < 5 ? FL[k + 1] + LG.foot : Y.soffit - 0.02);
    wall(ctx, Q, r0 - e, r1 + e, Y.low, Y.soffit, W(K.wall, { reveal: K.cream }), near ? FL.slice(1).map((f, i) => ({ u: (r0 + r1) / 2, w: r1 - r0, y0: f, y1: top(i + 1), kind: 'open', depth: LG.deep, trim: false, sill: false })) : []);
    for (let k = 1; k < 6; k++) loggia(ctx, Q, k, { r0, r1, line: span(...LG.line), mid: s(LG.mid), doors: LG.doors.map(s), top: top(k), red: [0, 1].map((j) => RN.loggia.red.some(([f, m]) => f === k + 1 && m === j)), halves: [span(a, LG.mid), span(LG.mid, b)] });
    cornice(ctx, Q, [[west ? 0 : s(RN.ends), 0], [west ? s(RN.ends) : L, 0]], RN.cornice);
  }
}
/** One storey of the loggias: back wall with the doors of the two flats, a sheet between them, the parapet with its slab, bars over it, rolled awnings under the next one. */
function loggia(ctx, Q, k, { r0, r1, line: [l0, l1], mid, doors, top, red, halves }) {
  const { B, near } = ctx, y = FL[k], [c0, c1] = LG.slab.map((h) => y + h), lowest = k === 1, foot = lowest ? RN.loggiaCornice.mould[0] : y + LG.foot, n = 3, bow = (e) => (near ? ceBow(l0 - e, l1 + e, LG.out + e, [LG.round + e, LG.round + e], 0, 0, n) : [[l0 - e, 0], [l0 - e, LG.out + e], [l1 + e, LG.out + e], [l1 + e, 0]]);
  const P = bow(0), C = bow(LG.over), G = bow(0.05);
  if (!near) { face(ctx, Q, r0, r1, c1, top, 0.02, K.deep, PAINTED); sweep(ctx, Q, P, [[0, foot], [0, c0]], K.wall); sweep(ctx, Q, C, [[0, c0], [0, c1]], K.cap); level(ctx, Q, C, c1, K.cap); level(ctx, Q, C, foot, K.under, { up: -1 }); return; }
  wall(ctx, Q, r0 - 0.02, r1 + 0.02, y, top, W(K.cream, { c: -LG.deep }), doors.map((u) => door(u, y, WI.w, { depth: 0.1 })));
  if (lowest) { sweep(ctx, Q, P, [[0, foot], [0, c0]], K.wall); level(ctx, Q, P, foot, K.soffit, { up: -1 }); cornice(ctx, Q, P, RN.loggiaCornice, [false, false]); }
  else { sweep(ctx, Q, G, [[0, foot], [0, y + LG.face - 0.02], [-0.05, y + LG.face]], K.strip); sweep(ctx, Q, P, [[0, y + LG.face], [0, c0]], K.wall); level(ctx, Q, G, foot, K.soffit, { up: -1 }); }
  sweep(ctx, Q, C, [[0, c0], [0, c1]], K.cap); level(ctx, Q, [...C, ...[...P].reverse()], c0, K.cap, { up: -1 }); level(ctx, Q, [...C, [r1, 0], [r1, LG.back], [r0, LG.back], [r0, 0]], c1, K.cap);
  B.F = Q; B.use('stone'); B.pat = PAINTED; box(B, Q, r0, r1, y, c1, LG.back, LG.back + 0.01, K.wall, 'b'); B.pat = 0; level(ctx, Q, [[r0, 0], [r1, 0], [r1, LG.back], [r0, LG.back]], y, K.cream);
  paint(ctx, Q, mid - 0.02, mid + 0.02, y, top, -LG.deep, LG.back, K.between, 'lr'); paint(ctx, Q, mid - 0.02, mid + 0.02, c1, top, LG.back, 0.36, K.between, 'flr');
  const R = [[l0 + 0.06, 0.03], [l0 + 0.12, LG.out - 0.07], [l1 - 0.12, LG.out - 0.07], [l1 - 0.06, 0.03]]; for (const h of LG.rails) for (let i = 0; i < 3; i++) rod(ctx, Q, [R[i][0], y + h, R[i][1]], [R[i + 1][0], y + h, R[i + 1][1]], 0.008, K.iron);
  for (const u of [l0 + 0.16, l1 - 0.16]) paint(ctx, Q, u - 0.07, u + 0.07, c1, y + LG.rails[2], LG.out - 0.09, LG.out - 0.05, K.plate, 'fblrt');
  if (k < 5) halves.forEach(([a, b], j) => { paint(ctx, Q, a + 0.05, b - 0.05, top - 0.17, top - 0.02, 0.12, 0.3, red[j] ? K.red : K.roll, 'flrd'); });
}

// ---- south front
function front(ctx, F) {
  const { near } = ctx, B1 = RN.back, share = (k, i) => RN.bayBlinds.find(([f, m]) => f === k && m === i)?.[2] ?? 0, inner = (u) => RN.bays.some(([a, b]) => u > a && u < b);
  const behind = (f, u0, u1, top) => [...B1.windows.map(([u, w, n]) => opening(u, f, { w, cols: n, mid: n > 2 ? 0.05 : 0.08, barW: 0.05 })), ...B1.doors.map((u) => door(u, f, B1.door - 0.02, { cols: 1, trimW: 0.05, y1: Math.min(f + WI.head, top - 0.1) }))].filter((o) => o.u > u0 && o.u < u1);
  // the wall behind the balconies: basement and ground storey, four floors between the bays, the top floor over them
  wall(ctx, F, 0, LONG, Y.foot, Y.low, W(K.low), [...B1.windows, ...B1.under].map(([u, w, n]) => opening(u, FL[0], { w, cols: n, mid: n > 2 ? 0.05 : 0.08, barW: 0.05 })));
  const [[a0, a1], [b0, b1]] = RN.bays; for (const [p, q] of [[0, a0], [a1, b0], [b1, LONG]]) wall(ctx, F, p, q, Y.low, FL[5], W(K.wall), FL.slice(1, 5).flatMap((f) => behind(f, p, q, f + 2.6)));
  wall(ctx, F, 0, LONG, FL[5], Y.soffit, W(K.wall), behind(FL[5], 0, LONG, Y.soffit));
  if (near) for (const u of B1.ribs) for (const [k, f] of FL.entries()) { const top = k < 5 ? FL[k + 1] + SH.slab : Y.soffit; paint(ctx, F, u - 0.07, u + 0.07, f, top, 0, 0.2, K.rib, 'flr', 'stone'); if (k < 5) paint(ctx, F, u - 0.07, u + 0.07, top - 0.12, top, 0.2, 1.5, K.rib, 'flrd', 'stone'); }
  for (const [i, [a, b, m]] of RN.bays.entries()) {
    const ring = [[a, 0], [a, BY.out], [b, BY.out], [b, 0]], [Q, L] = ceSide(F, [ring[1], ring[2]]), [c0, c1] = BY.cap, ops = FL.slice(1, 5).map((f) => opening(m - a, f, { w: BY.window, cols: 4, mid: 0.075, barW: 0.075 }));
    wall(ctx, Q, 0, L, BY.y0, c0, W(K.wall), ops); ops.forEach((o, k) => dress(ctx, Q, o, { share: share(k + 1, i), slab: k > 0 }));
    for (const j of [0, 2]) { const [P, l] = ceSide(F, [ring[j], ring[j + 1]]); face(ctx, P, 0, l, BY.y0, c0, 0, K.wall, PAINTED); }
    level(ctx, F, ring, BY.y0, K.wall, { up: -1 }); level(ctx, F, [[a, 0], [b, 0], [b, BY.back], [a, BY.back]], FL[5], K.floor);
    sweep(ctx, F, ring, [[0, c0], [BY.over, c0], [BY.over, c1], [BY.back - BY.out, c1], [BY.back - BY.out, FL[5]]], K.cap);
    if (!near) continue;
    cornice(ctx, F, ring, { mould: BY.mould, cover: BY.cover, mouldOut: BY.mouldOut, out: BY.coverOut }, [false, false]); band(ctx, Q, 0, L, ...WI.slab.map((h) => FL[1] + WI.sill + h), WI.slabOut, K.slab); // (under the lowest window the slab runs along the whole bay)
    for (const h of [BY.rail - 0.27, BY.rail - 0.14, BY.rail - 0.01]) rod(ctx, F, [a + 0.05, h, BY.out - 0.03], [b - 0.05, h, BY.out - 0.03], 0.012, K.lead); for (let j = 0; j < 5; j++) { const u = a + 0.05 + ((b - a - 0.1) * j) / 4; rod(ctx, F, [u, c1, BY.out - 0.03], [u, BY.rail, BY.out - 0.03], 0.013, K.lead); }
  }
  if (near) for (const u of RN.sheets) paint(ctx, F, u - 0.02, u + 0.02, FL[5], Y.soffit, 0, 1.1, K.screen, 'flr');
  balcony(ctx, F, RN.terrace, FL[0]); for (const f of FL.slice(1)) for (const b of RN.balconies) balcony(ctx, F, b, f);
  if (!near) return;
  for (const [k, a, b, red, low] of RN.awnings) { const [r0, r1, r2] = RN.roll.map((h, i) => FL[k] + SH.slab - h - (i && low)); paint(ctx, F, a, b, r1, r0, 2.12, 2.32, red ? K.red : K.roll, 'flr'); paint(ctx, F, a, b, r2, r1, 2.1, 2.34, K.bar, 'fdlr'); paint(ctx, F, a - 0.09, a - 0.005, r2 - 0.03, r0, 2.11, 2.35, K.bar, 'fdl'); }
  for (const [k, u, l] of RN.cranks) { const y = FL[k] + SH.slab - 0.12; rod(ctx, F, [u, y, 2.25], [u, y - l, 2.25], 0.014, K.lead); }
  for (const [k, a, b, out, dn] of RN.cloths) cloth(ctx, F, a, b, FL[k] + SH.slab, out, dn);
}
/** A balcony: edge of the slab, a dark slot over it, closed by a fixing at every post, sheets from the floor up, posts of nearly the same tone with a dark mark under each, a darker rail. */
function balcony(ctx, F, { line: P, wall: back }, y) {
  const { near } = ctx, I = [...beside(P, -0.04), ...back]; level(ctx, F, I, y, K.floor); level(ctx, F, I, y + SH.slab, K.under, { up: -1 });
  if (!near) { sweep(ctx, F, P, [[0, y + SH.slab], [0, y + SH.edge]], K.edge); sweep(ctx, F, P, [[0, y + SH.edge], [0, y + SH.rail[1]]], K.sheet); return; }
  sweep(ctx, F, P, [[-0.04, y + SH.slab], [-0.04, y + SH.edge], [-0.12, y + SH.edge]], K.edge); sweep(ctx, F, P, [[-0.12, y + SH.edge], [-0.12, y]], K.notch);
  sweep(ctx, F, P, [[-0.02, y + SH.foot], [0, y + SH.foot], [0, y + SH.top], [-0.02, y + SH.top], [-0.02, y + SH.foot]], K.sheet, { mat: 'paint' });
  sweep(ctx, F, P, [[0.005, y + SH.rail[0]], [0.005, y + SH.rail[1]], [-0.045, y + SH.rail[1]], [-0.045, y + SH.rail[0]], [0.005, y + SH.rail[0]]], K.rail, { mat: 'paint' });
  P.slice(1).forEach((q, i) => { const [R, l] = ceSide(F, [P[i], q]), n = Math.max(1, Math.round(l / SH.post)); for (let j = 0; j < n + (i === P.length - 2); j++) { const u = Math.min(l - 0.02, Math.max(0.02, (l * j) / n)); paint(ctx, R, u - 0.018, u + 0.018, y + SH.edge - 0.03, y + SH.rail[0], 0.002, 0.02, K.post, 'flr'); paint(ctx, R, u - 0.03, u + 0.03, y + SH.slab + 0.01, y + SH.slab + 0.07, -0.04, -0.03, K.notch, 'f'); if (u > 0.1 && u < l - 0.1) paint(ctx, R, u - 0.07, u + 0.07, y + SH.edge, y + SH.foot, -0.05, -0.025, K.edge, 'f'); } });
}
/** An awning let down from under a balcony's edge: cassette, cloth, bar and valance. */
function cloth(ctx, F, a, b, y, out, dn) {
  const { B } = ctx, p = [y - 0.05, 2.33], q = [y - 0.05 - dn, 2.33 + out]; paint(ctx, F, a, b, y - 0.16, y - 0.02, 2.12, 2.31, K.lead, 'flrd');
  B.F = F; B.use('paint'); B.pat = 0; B.oquad(F(a, ...p), F(b, ...p), F(b, ...q), F(a, ...q), K.cloth, F.dir(0, out, dn)); paint(ctx, F, a, b, q[0] - 0.03, q[0], q[1] - 0.02, q[1] + 0.02, K.lead, 'fbdlr'); paint(ctx, F, a, b, q[0] - 0.2, q[0] - 0.03, q[1], q[1] + 0.006, K.cloth, 'fb');
}

// ---- side to the street behind
function rear(ctx, F) {
  const { near } = ctx, [Q, L] = ceSide(F, [S[2], S[3]]), s = (u) => LONG - u, D = RN.door, [[a0, a1], [b0, b1]] = RN.northBays, mids = RN.northBays.map(([a, b]) => (a + b) / 2);
  const row = (U, f, o) => U.map((u) => opening(s(u), f, o)), put = (u0, u1, y0, y1, col, ops, slab = true) => { wall(ctx, Q, s(u1), s(u0), y0, y1, W(col), ops); for (const o of ops) if (o.guard !== false) dress(ctx, Q, o, { slab }); };
  put(0, LONG, Y.foot, Y.low, K.low, [...row(RN.groundWindows, FL[0], { y0: RN.low.y[0] + 0.04, y1: RN.low.y[1] }), { ...opening(s(D.u), 0, { w: D.w, y0: D.y0, y1: D.y1, mid: 0.05, trim: false, depth: 0.3 }), guard: false }]);
  const base = RN.northCornice.mould[1]; put(0, LONG, Y.low, base, K.low, row([...RN.northWindows, ...RN.underBays], FL[1])); // (the darker base has two storeys here)
  for (const [p, q] of [[0, a0], [a1, b0], [b1, LONG]]) {
    put(p, q, base, FL[5], K.wall, FL.slice(2, 5).flatMap((f) => row(RN.northWindows.filter((u) => u > p && u < q), f))); const first = p === 0, last = q === LONG;
    cornice(ctx, Q, [[s(q), 0], [s(p), 0]], RN.northCornice, [last, first]); if (near) band(ctx, Q, s(q) - (last ? BD.out : 0), s(p) + (first ? BD.out : 0), ...BD.y, BD.out, K.band);
  }
  put(0, LONG, FL[5], Y.soffit, K.wall, [...row(RN.northWindows, FL[5]), ...mids.map((u) => ({ ...door(s(u), FL[5] + 0.05, WI.w), guard: false }))], false);
  for (const [a, b] of RN.northBays) {
    const c = N - NB.out, ring = [[b, N], [b, c], [a, c], [a, N]], [P, l] = ceSide(F, [ring[1], ring[2]]), m = l / 2, h = NB.window / 2 + 0.12, [c0, c1] = NB.cap;
    wall(ctx, P, 0, l, NB.y0, c0, W(K.wall), FL.slice(2, 5).map((f) => opening(m, f, { w: NB.window, y0: f + 0.03, cols: 4, mid: 0.075, barW: 0.075 })));
    for (const j of [0, 2]) { const [E, e] = ceSide(F, [ring[j], ring[j + 1]]); face(ctx, E, 0, e, NB.y0, c0, 0, K.wall, PAINTED); }
    level(ctx, F, ring, NB.y0, K.wall, { up: -1 }); level(ctx, F, [[b, N], [b, N - NB.back], [a, N - NB.back], [a, N]], NB.floor, K.floor); sweep(ctx, F, ring, [[0, c0], [NB.over, c0], [NB.over, c1], [NB.back - NB.out, c1], [NB.back - NB.out, NB.floor]], K.cap);
    if (!near) continue;
    cornice(ctx, Q, [[s(b), 0.3], [s(b), NB.out], [s(a), NB.out], [s(a), 0.3]], { mould: NB.mould, cover: NB.cover, mouldOut: NB.mouldOut, out: NB.coverOut }, [false, false]);
    for (const f of FL.slice(2, 5)) { const e = NB.ledgeOut - NB.out, g = [[m - h + 0.03, 0.02], [m - h + 0.03, e - 0.03], [m + h - 0.03, e - 0.03], [m + h - 0.03, 0.02]], { B } = ctx; B.F = P; B.use('stone'); B.pat = PAINTED; box(B, P, m - h, m + h, f + NB.ledge[0], f + NB.ledge[1], 0, e, K.slab, 'flrtd'); B.pat = 0; bars(ctx, P, g, f + 0.08, f + NB.rail - 0.02); sweep(ctx, P, g, [[0.02, f + NB.rail - 0.03], [0.02, f + NB.rail], [-0.02, f + NB.rail]], K.iron, { mat: 'paint' }); }
  }
}

// ---- roof
function roof(ctx, F) {
  const { B, near } = ctx, { eaves: E, middle: M, light: G } = RN, out = rnEaves(), inn = rnEaves(-M.in), yi = E.y + RN.slope * M.in, board = rnEaves(-(0.6 - E.board)), next = (i) => (i + 1) % 4, up = [0, 1, 0];
  out.forEach((p, i) => { const q = out[next(i)], r = inn[next(i)], t = inn[i]; sheet(ctx, F, [[p[0], E.y, p[1]], [q[0], E.y, q[1]], [r[0], yi, r[1]], [t[0], yi, t[1]]], K.tile, { mat: 'roof' }); if (near) ridge(ctx, F, [p[0], E.y, p[1]], [t[0], yi, t[1]], K.tile, 0.07); });
  // flat middle in its metal rim, skylight
  sweep(ctx, F, inn, [[0.06, yi - 0.06], [0.06, M.rim], [-M.wide, M.rim], [-M.wide, M.y]], K.rim, { mat: near ? 'paint' : 'stone', closed: true }); level(ctx, F, rnEaves(-M.in - M.wide + 0.02), M.y, K.flat);
  const [u0, u1] = G.u, [c0, c1] = G.c, um = (u0 + u1) / 2, n = near ? G.panes : 1, at = (i) => c0 + ((c1 - c0) * i) / n; sweep(ctx, F, [[u0, c1], [u1, c1], [u1, c0], [u0, c0]], [[0.06, M.y], [0.06, G.edge + 0.03], [-0.05, G.edge + 0.03]], K.light, { mat: near ? 'paint' : 'stone', closed: true });
  for (const s of [u0, u1]) for (let i = 0; i < n; i++) { B.F = F; B.use(near ? 'glass' : 'stone'); B.pat = near ? 3 : PAINTED; B.oquad(F(s, G.edge, at(i)), F(um, G.ridge, at(i)), F(um, G.ridge, at(i + 1)), F(s, G.edge, at(i + 1)), K.glass, up); }
  B.pat = 0;
  if (near) { B.F = F; B.use('paint'); const bar = (p, q, w) => { const d = [q[0] - p[0], q[2] - p[2]], l = Math.hypot(...d), x = (-d[1] / l) * w, z = (d[0] / l) * w, v = (a, e) => F(a[0] + e * x, a[1] + 0.03, a[2] + e * z); B.oquad(v(p, -1), v(q, -1), v(q, 1), v(p, 1), K.light, up); }; bar([um, G.ridge + 0.01, c0], [um, G.ridge + 0.01, c1], 0.05); for (const s of [u0, u1]) for (let i = 0; i <= n; i++) bar([s, G.edge, at(i)], [um, G.ridge, at(i)], 0.045); }
  // eaves: pale boards, dark gutter with a pale rim
  B.F = F; B.use('stone'); B.pat = PAINTED; S.forEach((p, i) => { const q = S[next(i)], r = board[next(i)], t = board[i]; B.oquad(F(p[0], Y.soffit, p[1]), F(q[0], Y.soffit, q[1]), F(r[0], Y.soffit, r[1]), F(t[0], Y.soffit, t[1]), K.soffit, [0, -1, 0]); }); B.pat = 0;
  sweep(ctx, F, board, [[0, Y.soffit], [0, E.gutter]], K.board, { closed: true });
  sweep(ctx, F, out, near ? [[-0.1, E.gutter], [0, E.gutter + 0.02], [0.02, E.gutter + 0.08], [0.02, E.y]] : [[-0.1, E.gutter], [0.02, E.gutter], [0.02, E.y]], K.gutter, { mat: 'paint', closed: true }); sweep(ctx, F, out, [[0.02, E.y], [-0.07, E.y + 0.005]], K.rim, { mat: 'paint', closed: true });
  // chimney, hood of the lift, vents, roof windows
  const low = (a, b, c, d) => Math.min(rnTiles(a, c), rnTiles(b, c), rnTiles(a, d), rnTiles(b, d)) - 0.05, block = (a, b, c, d, t, col, top = col) => { B.F = F; B.use('stone'); B.pat = PAINTED; box(B, F, a, b, low(a, b, c, d), t, c, d, col, 'fblrt', top); B.pat = 0; };
  { const [a, b, c, d, t] = RN.chimney; block(a + 0.06, b - 0.06, c + 0.06, d - 0.06, t - 0.1, K.chimney); B.F = F; B.use('stone'); B.pat = PAINTED; box(B, F, a, b, t - 0.1, t, c, d, K.stone, near ? 'fblrtd' : 'fblrt'); B.pat = 0; }
  { const [u, c, t] = RN.hood; if (near) { rod(ctx, F, [u, M.y, c], [u, t - 0.2, c], 0.17, K.hood); rod(ctx, F, [u, t - 0.2, c], [u, t, c], 0.3, K.hood); B.F = F; B.use('paint'); paint(ctx, F, u - 0.3, u + 0.3, t - 0.01, t, c - 0.3, c + 0.3, K.hood, 't'); } else block(u - 0.3, u + 0.3, c - 0.3, c + 0.3, t, K.hood); }
  if (!near) return;
  for (const [i, [a, b, c, d, t]] of RN.boxes.entries()) block(a, b, c, d, t, i ? K.lead : K.pipe);
  for (const [u, c] of RN.vents) { block(u - 0.42, u + 0.42, c - 0.18, c + 0.18, RN.ventTop - 0.06, K.hood); paint(ctx, F, u - 0.48, u + 0.48, RN.ventTop - 0.06, RN.ventTop, c - 0.24, c + 0.24, K.hood, 'fblrtd'); }
  for (const [u, c, h, l] of RN.windows) for (const [e, q, col, mat] of [[0.06, 0.05, K.rim, 'paint'], [0, 0.07, K.glass, 'glass']]) { const y = (z) => rnTiles(u, z) + q; B.F = F; B.use(mat); B.pat = mat === 'glass' ? 3 : 0; B.oquad(F(u - h - e, y(c + l + e), c + l + e), F(u + h + e, y(c + l + e), c + l + e), F(u + h + e, y(c - l - e), c - l - e), F(u - h - e, y(c - l - e), c - l - e), col, up); B.pat = 0; }
}
/** Downpipes from the gutter, or from the height given with them. */
function pipes(ctx, F) {
  for (const [u, c, top] of RN.pipes) { if (!top) rod(ctx, F, [u < 0 ? -0.36 : LONG + 0.36, 474.75, c], [u, 474.2, c], 0.045, K.pipe); rod(ctx, F, [u, top ?? 474.22, c], [u, 453.4, c], 0.05, K.pipe); }
}

export function buildRuchonnet19(B, { lod = 'near' } = {}) {
  const ctx = { B, near: lod === 'near', plain: PAINTED }, F = rnFrame();
  flanks(ctx, F); front(ctx, F); rear(ctx, F); roof(ctx, F); if (ctx.near) pipes(ctx, F); B.pat = 0;
}

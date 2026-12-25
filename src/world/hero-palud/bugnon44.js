// Rue du Bugnon 44 (w19, report 58): the long building of the hospital on the street with the two helicopter decks on its roof, its north wing and its stair tower. Owner: hero-palud.
// Plan, roofs, decks, the glass storey that hangs out over the pavement and the thin roof over it: laser survey of 2025. Glass, piers, entrance, colours: free street photos of 2017 and 2024
// (trees hide the storeys between the piers and the soffit: their height is estimated). No photo shows the south end (plain) and the yard sides (white slabs, plain rows of windows).
// Frame: u along the street front from its north end to the south, y up, c outward to the street (west); c = 0 is the edge of the hanging storey.
import { subFrame, box, planeFan, rectOutline, makeFrame, rgb } from './geom.js';
import { world, face, windows, deck, sides, rect, blockOf, PANEL, SLAB, CURTAIN, STRIP } from './facade.js';
import { K } from './chuv.js';

export const BU = {
  frame: { o: [549.7, -1212.5], t: [-0.24938, 0.96841], n: [-0.96841, -0.24938] }, len: 96.2,
  box: { c: -0.3, y0: 571.95, y1: 575.7 }, canopy: { c: 0.35, y: 575.98 }, attic: -2.85, roof: { c: -1.2, y: 580.1 }, wall: -2.35, sill: 565.3,
  entrance: { u0: 52, u1: 60.5, c: -6.2 }, pads: [[549.8, -1169], [544.2, -1147]], pad: { r: 7.35, y: 581.05, net: 9.4 },
  // roof outline without its street side: south end, yard side with its steps, north end
  back: [[538.8, -1115.6], [540.2, -1116.2], [547.4, -1116.2], [547.4, -1134.7], [552.6, -1134.7], [552.6, -1155.7], [558.1, -1155.7], [558.1, -1181.5], [562.4, -1181.5], [562.4, -1204.6], [559.4, -1204.6], [560.2, -1207.4], [556.4, -1208.6], [556.8, -1210.2]],
  wing: { r: [562.4, 637.4, -1204.4, -1181.5], top: 580.3 }, tower: { r: [540.2, 547.6, -1130.2, -1112.4], y: 580.1, top: 583, cap: [542.6, 547.4, -1130, -1121.5, 585.1] },
};
export const buFrame = () => makeFrame(BU.frame.o, BU.frame.t, BU.frame.n);
const C = { soffit: rgb('#a49a8c'), edge: rgb('#8f9294'), glass: rgb('#4f6a78'), green: rgb('#34453f'), fin: rgb('#a7a299'), recess: rgb('#3a3936'), pad: rgb('#d6d3cb'), cross: rgb('#bb5a50'), path: rgb('#b3afa5'), net: rgb('#c4c7c8'), slab: rgb('#bdbab1'), metal: rgb('#7f868b'), metalLight: rgb('#a5abae') };
const xz = (F, u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; };

function street(ctx) {
  const { B, near } = ctx, F = buFrame(), L = BU.len, X = BU.box, up = [0, 1, 0], down = [0, -1, 0], w = BU.wall, base = 556;
  // the glass storey over the pavement: panes of 1.25 m, ends of glass, soffit, maintenance ledge
  windows(ctx, F, 0, L, X.y0, X.y1, X.c, 77, C.glass, CURTAIN);
  for (const [u, dc] of [[0, 1], [L, -1]]) { const Q = dc > 0 ? subFrame(F, 0, BU.attic - 0.2, 0, 1) : subFrame(F, L, X.c, 0, -1); windows(ctx, Q, 0, X.c - BU.attic + 0.2, X.y0, X.y1, 0, 2, C.glass, CURTAIN); }
  B.F = F; B.use('paint'); B.pat = 0;
  box(B, F, 0, L, X.y0 - 0.22, X.y0, -7, 0.35, C.soffit, 'fdlr'); B.quad(F(0, X.y0, 0.35), F(L, X.y0, 0.35), F(L, X.y0, X.c), F(0, X.y0, X.c), C.edge);
  box(B, F, 0, L, X.y1, BU.canopy.y, BU.attic, BU.canopy.c, C.soffit, 'fdlr'); B.oquad(F(0, BU.canopy.y, BU.canopy.c), F(L, BU.canopy.y, BU.canopy.c), F(L, BU.canopy.y, BU.attic), F(0, BU.canopy.y, BU.attic), C.metalLight, up);
  if (near) for (let i = 0; i <= 77; i++) { const u = (L * i) / 77; box(B, F, u - 0.02, u + 0.02, 575.35, 575.45, X.c, 0.3, C.edge, 'lrd'); }
  // storey set back under the roof, the thin roof itself
  const Q = subFrame(F, 0, BU.attic, 1, 0); face(ctx, Q, 0, L, BU.canopy.y, 579.7, 0, C.soffit, PANEL); windows(ctx, Q, 1, L - 1, 576.6, 578.9, 0.03, 60, C.metal, STRIP);
  B.F = F; B.use('paint'); B.oquad(F(0, 579.7, BU.attic), F(L, 579.7, BU.attic), F(L, 579.95, BU.roof.c), F(0, 579.95, BU.roof.c), C.soffit, down); box(B, F, 0, L, 579.95, BU.roof.y, BU.roof.c - 0.6, BU.roof.c, C.edge, 'ft');
  // two storeys of glass behind the trees, on a band of concrete; the ground falls 7 m along the front, the piers under the band grow with it
  const E = BU.entrance, s = BU.sill, q = subFrame(F, 0, w, 1, 0), v = 567.3, back = (u0, u1, c, y0, y1, n, col) => { const Z = subFrame(F, 0, c, 1, 0); windows(ctx, Z, u0, u1, y0, y1, 0, n, col, CURTAIN); };
  face(ctx, q, 0, 30, base, v, 0, K.concrete, 0); windows(ctx, q, 0.6, 29.8, v, 568.5, 0, 23, K.panel, STRIP); back(0, 30, w, 568.8, 571.8, 24, C.green);
  for (const [a, b] of [[30, E.u0], [E.u1, L]]) { back(a, b, w, s, 568.5, Math.round((b - a) / 1.25), C.green); back(a, b, w, 568.8, 571.8, Math.round((b - a) / 1.25), C.green); B.F = F; B.use('stone'); B.pat = 0; box(B, F, a, b, 564.2, s, w - 0.9, w + 0.12, C.fin, 'fdt'); face(ctx, subFrame(F, 0, w - 0.9, 1, 0), a, b, base, 564.2, 0, C.recess, 0); B.use('stone'); const n = Math.round((b - a) / 2.6); for (let i = 0; i <= n; i++) { const u = Math.min(b - 0.55, a + ((b - a) * i) / n); box(B, F, u, u + 0.55, base, 564.2, w - 0.9, w + 0.06, C.fin, near ? 'flr' : 'fr'); } }
  B.F = F; B.use('stone'); B.pat = 0; box(B, F, 0, L, 568.5, 568.8, w - 0.3, w + 0.08, C.fin, 'ftd');
  // entrance: five columns, steps, glass doors at the back
  back(E.u0, E.u1, E.c, s - 1.7, 568.5, 7, C.green); B.F = F; B.use('stone'); B.pat = 0;
  box(B, F, E.u0, E.u1, base, s, E.c, w, C.recess, 'r'); box(B, F, E.u0 - 0.3, E.u0, base, 568.5, E.c, w, C.fin, 'fr'); box(B, F, E.u1, E.u1 + 0.3, base, 568.5, E.c, w, C.fin, 'fl');
  for (const [e, y] of [[0, 563.6], [0.33, 563.43], [0.66, 563.26], [0.99, 563.09], [1.32, 562.92], [1.65, 562.75]]) box(B, F, E.u0, E.u1, base, y, E.c, w - 2 + e, C.fin, 'ft');
  B.use('paint'); for (let i = 0; i < 5; i++) { const u = E.u0 + 0.9 + i * 1.68; box(B, F, u - 0.2, u + 0.2, 560, 568.5, w - 0.35, w + 0.05, C.fin, 'fblr'); } if (near) for (const u of [E.u0 + 2.6, E.u0 + 6]) box(B, F, u - 0.03, u + 0.03, 563.6, 564.5, w - 2, w - 1.94, K.steel, 'flr');
}

function body(ctx) {
  const { B, near } = ctx, W = world(), F = buFrame(), L = BU.len, y = BU.roof.y, A = [xz(F, L, BU.attic), ...BU.back, xz(F, 0, BU.attic)], R = [xz(F, L, BU.roof.c), ...BU.back, xz(F, 0, BU.roof.c)], S = sides(W, A);
  // the street side has its own front
  S.forEach((side, i) => {
    if (i === S.length - 1) return; const { F: Q, L: l } = side; face(ctx, Q, 0, l, 554, y, 0, C.slab, SLAB);
    if (l > 8 && i > 0) for (const h of [577, 573.1, 569.2, 565.3]) windows(ctx, Q, 0.8, l - 0.8, h, h + 1.7, 0.03, Math.max(1, Math.round((l - 1.6) / 1.25)), C.slab, STRIP);
    B.F = Q; B.use('paint'); box(B, Q, 0, l, y - 0.15, y + 0.25, -0.35, 0.05, C.metalLight, near ? 'fbt' : 'ft');
  });
  deck(ctx, W, R, y + 0.2, K.sedum);
  // concrete paths to the lifts, landing decks with their nets
  for (const [u0, u1, c, w, h0, h1] of [[14, 36, -9.6, 1.9, 580.3, 581.05], [94, 76, -9.2, 1.9, 580.3, 581.05], [50, 58, -9.6, 2, 581.05, 581.05]]) { B.F = F; B.use('stone'); B.pat = 0; B.oquad(F(u0, h0 + 0.02, c - w), F(u1, h1 - 0.01, c - w), F(u1, h1 - 0.01, c + w), F(u0, h0 + 0.02, c + w), C.path, [0, 1, 0]); for (const e of [-w, w]) B.oquad(F(u0, y, c + e), F(u1, y, c + e), F(u1, h1 - 0.01, c + e), F(u0, h0 + 0.02, c + e), C.path, F.dir(0, 0, e)); }
  const P = BU.pad, n = near ? 32 : 12, T = (u, v, c, h) => { const d = F.dir(u, 0, v); return [c[0] + d[0], h, c[1] + d[2]]; };
  for (const c of BU.pads) {
    const at = (r, a, h) => T(r * Math.cos(a), r * Math.sin(a), c, h), step = (Math.PI * 2) / n; B.F = F; B.use('stone'); B.pat = 0;
    for (let k = 0; k < n; k++) { const a = k * step, b = a + step; B.otri([c[0], P.y, c[1]], at(P.r, a, P.y), at(P.r, b, P.y), C.pad, [0, 1, 0]); B.oquad(at(P.r, a, y - 0.1), at(P.r, b, y - 0.1), at(P.r, b, P.y), at(P.r, a, P.y), C.path, [at(1, a, 0)[0] - c[0], 0, at(1, a, 0)[2] - c[1]]); }
    const Z = P.y + 0.02, q = (u0, u1, v0, v1, col, h = Z) => B.oquad(T(u0, v0, c, h), T(u1, v0, c, h), T(u1, v1, c, h), T(u0, v1, c, h), col, [0, 1, 0]);
    B.use('paint'); q(-6.2, 6.2, -2.1, 2.1, C.cross); q(-2.1, 2.1, 2.1, 6.2, C.cross); q(-2.1, 2.1, -6.2, -2.1, C.cross); q(-1.6, 1.6, -1.1, 1.1, C.pad, Z + 0.01); q(-1.3, -0.1, -0.8, 0.8, C.metal, Z + 0.02); q(0.1, 1.3, -0.8, 0.8, C.metal, Z + 0.02);
    for (let k = 0; k < (near ? 24 : 12); k++) { const a = (k * Math.PI * 2) / (near ? 24 : 12), b = a + (Math.PI * 2) / (near ? 24 : 12), t = 0.05 / P.net; B.oquad(at(P.r, a - t, 580.75), at(P.r, a + t, 580.75), at(P.net, a + t, 581.0), at(P.net, a - t, 581.0), C.net, [0, 1, 0]); B.oquad(at(P.net - 0.08, a, 581.0), at(P.net - 0.08, b, 581.0), at(P.net, b, 581.0), at(P.net, a, 581.0), C.net, [0, 1, 0]); B.oquad(at(P.net, a, 580.92), at(P.net, b, 580.92), at(P.net, b, 581.0), at(P.net, a, 581.0), C.net, [at(1, a, 0)[0] - c[0], 0, at(1, a, 0)[2] - c[1]]); }
  }
}

/** Stair and lift tower at the south end, north wing along the yard. */
function rest(ctx) {
  const F = world(), T = BU.tower, G = BU.wing, col = { ...K, white: C.slab }, [x0, x1, z0, z1] = T.r;
  blockOf(ctx, F, { r: T.r, y0: 552, top: T.y, layers: [['slab', 9]], col }); blockOf(ctx, F, { r: [x0, x1, z0, z1 - 6.6], y0: T.y, top: T.top, layers: [['louvre', 9, { col: C.metal }]], roof: { col: C.metalLight }, col });
  deck(ctx, F, rect([x0, x1, z1 - 6.6, z1]), T.y, K.gravel); const [a, b, c, d, y] = T.cap; blockOf(ctx, F, { r: [a, b, c, d], y0: T.top, top: y, layers: [['louvre', 9, { col: C.metal }]], roof: { col: C.metalLight }, col });
  { const S = sides(F, rect(T.r)), Q = S[0].F; ctx.B.F = Q; ctx.B.use('paint'); for (let y1 = 560; y1 < 579; y1 += 0.62) planeFan(ctx.B, Q, rectOutline(4.1, 5.5, y1, y1 + 0.42), 0.03, C.recess); }      // openings of the stairs, south
  const five = { n: 5, w: 1.25, gap: 1.0 };
  blockOf(ctx, F, { r: G.r, y0: 558, top: G.top, layers: [['slab', 1.5], ['win', 1.9, five], ['slab', 2], ['win', 1.9, five], ['slab', 2], ['win', 1.9, five], ['slab', 9]], roof: { col: K.sedum }, skip: [3], col });
  for (const r of [[562.4, 570.9, -1200.2, -1188.6], [583.9, 592.5, -1196, -1188.3], [602, 610.5, -1196, -1188.3], [623.4, 632.1, -1200.2, -1188.6]]) blockOf(ctx, F, { r, y0: G.top - 0.1, top: 583.2, layers: [['louvre', 9, { col: C.metalLight }]], roof: { col: K.roofGrey }, col });
  blockOf(ctx, F, { r: [563.6, 568.6, -1187.6, -1181.6], y0: G.top - 0.1, top: 585.9, layers: [['louvre', 9, { col: C.metalLight }]], roof: { col: C.metal }, col });
}

export function buildBugnon44(B, { lod = 'near' } = {}) { const ctx = { B, near: lod === 'near' }; street(ctx); body(ctx); rest(ctx); B.F = null; B.pat = 0; return B; }

/** The pavement runs on under the hanging storey (the surveyed outline is cut back to the piers, collider_patches.json): steps of the entrance as a deck, its columns and its doors. */
export function buColliders() {
  const F = buFrame(), E = BU.entrance, um = (E.u0 + E.u1) / 2, at = (c, y) => { const [x, z] = xz(F, um, c); return { x, z, y }; }, w = BU.wall, ring = (a, b, c, d) => [[a, c], [b, c], [b, d], [a, d]].map(([u, v]) => xz(F, u, v));
  return {
    decks: [{ pts: [at(w - 0.2, 562.0), at(w - 2, 563.6), at(E.c, 563.6)], width: E.u1 - E.u0 }],
    circles: Array.from({ length: 5 }, (_, i) => ({ p: xz(F, E.u0 + 0.9 + i * 1.68, w - 0.15), r: 0.24, y0: 560, y1: 568.5 })),
    solids: [{ ring: ring(E.u0, E.u1, E.c - 0.4, E.c), y0: 560, y1: 580 }, { ring: ring(E.u0 - 0.3, E.u0, E.c, w), y0: 556, y1: 580 }, { ring: ring(E.u1, E.u1 + 0.3, E.c, w), y0: 556, y1: 580 }],
  };
}

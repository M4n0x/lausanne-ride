// Avenue d'Ouchy 6, below the tower of the Rasude (w19, report 103): what looked like a bare wall 8 m high is a deck on columns over the pavement, with the two storeys of the sports shop
// Bächli set back under it. Owner: hero-palud. The top of the deck stays the ground of the terrain; the walls layer only cuts it along the edge ('ouchy-deck', h: 1).
// Laser 2025: edge of the deck, top of its parapet 456.0 and underside 454.4, pavement seen up to 4 m under the edge, four columns 0.9 m behind it, landing of the entrance at 445.0. Street photos (KartaView,
// 2016 to 2018, looked at only): leaning concrete parapet with a steel rail, concrete fins from floor to ceiling before dark glass, show windows and entrance with a stair at the south end, BÄCHLI on the parapet.
// ASSUMED: the line of the front north of the entrance (parallel to the tower, 1 m before it), the width of a bay, the wall that closes the north end.
// Frame: u along the edge of the deck from its south to its north (as seen from the street, left to right), c outward over the street.
import { box, makeFrame, rgb, hash, mix, scale } from './geom.js';
import { room } from './etraz.js';

const T = [0.214075, -0.976817];
export const RS = {
  o: [-70.6, -186.6], t: T, u: [-17.2, 66], end: 70.6, front: [[-17.2, -4.0], [66, -12.9]], bays: 57, under: 454.35, floor: 445.0, storey: [449.0, 449.9],
  // pavement at the edge, parapet (top, lower edge)
  ground: [[-17.2, 442.65], [-8, 443.2], [0, 443.85], [8, 444.45], [16, 445.05], [24, 445.7], [32, 446.35], [40, 447.05], [48, 447.75], [56, 448.45], [66, 449.3], [70.6, 449.6]],
  edge: [[-17.2, 456.0, 454.4], [55, 456.0, 454.4], [63, 455.8, 454.1], [70.6, 455.4, 453.8]],
  columns: [5.3, 25.4, 42.2, 61.6], column: { c: [-1.5, -0.75], w: 0.75 }, landing: [-9.4, -3.2], stairs: [-3.2, 0.4], reach: 1.9, shop: [1, 12], door: 7,
};
const lerp = (P, u, k = 1) => { let i = 0; while (i + 2 < P.length && u > P[i + 1][0]) i++; const [a, b] = [P[i], P[i + 1]]; return a[k] + ((b[k] - a[k]) * (u - a[0])) / (b[0] - a[0]); };
export const rsGround = (u) => lerp(RS.ground, u);
export const rsFront = (u) => lerp(RS.front, u);
export const rsFrame = () => makeFrame(RS.o, RS.t, [-RS.t[1], RS.t[0]]);
/** The front's own frame: u from its south end, and its length. */
export function rsFrontFrame() {
  const F = rsFrame(), [a, b] = RS.front.map(([u, c]) => F(u, 0, c)), L = Math.hypot(b[0] - a[0], b[2] - a[2]), t = [(b[0] - a[0]) / L, (b[2] - a[2]) / L];
  return { Q: makeFrame([a[0], a[2]], t, [-t[1], t[0]]), L, k: L / (RS.u[1] - RS.u[0]) };
}
const K = { conc: rgb('#aca698'), concD: rgb('#8b867b'), soffit: rgb('#918c81'), fin: rgb('#8a8378'), panel: rgb('#3a3835'), frame: rgb('#d8d6cf'), steel: rgb('#6d7072'), floor: rgb('#777572'), dark: rgb('#1b1c1d'), tint: rgb('#8c3b2a') };
const PANE = [rgb('#222b30'), rgb('#2c373d'), rgb('#1a2125'), rgb('#33393b')];

export function buildRasude(B, { lod = 'near' } = {}) {
  const near = lod !== 'far', F = rsFrame(), [U0, U1] = RS.u, y1 = RS.under, paint = () => { B.use('paint'); B.pat = -1; }; B.F = F; paint();
  // parapet of the deck: it leans out towards its lower edge; the rail on it
  for (let i = 0; i + 1 < RS.edge.length; i++) {
    const [a, b] = [RS.edge[i], RS.edge[i + 1]], q = (c0, k0, c1, k1, col, n) => B.oquad(F(a[0], a[k0], c0), F(b[0], b[k0], c0), F(b[0], b[k1], c1), F(a[0], a[k1], c1), col, F.dir(...n));
    q(1.02, 2, 0.6, 1, K.conc, [0, 0.2, 1]); q(0.6, 1, 0.3, 1, scale(K.conc, 1.05), [0, 1, 0]); q(1.02, 2, 0.7, 2, K.soffit, [0, -1, 0]);
    B.oquad(F(a[0], a[1] - 1.1, 0.3), F(b[0], b[1] - 1.1, 0.3), F(b[0], b[1], 0.3), F(a[0], a[1], 0.3), K.conc, F.dir(0, 0, -1));
    B.oquad(F(a[0], a[2], 0.7), F(b[0], b[2], 0.7), F(b[0], b[2] - 0.05, 0.7), F(a[0], a[2] - 0.05, 0.7), K.concD, F.dir(0, 0, 1));
    const rail = (y, w) => { B.oquad(F(a[0], a[1] + y, 0.48), F(b[0], b[1] + y, 0.48), F(b[0], b[1] + y + w, 0.48), F(a[0], a[1] + y + w, 0.48), K.steel, F.dir(0, 0, 1)); B.oquad(F(a[0], a[1] + y, 0.44), F(b[0], b[1] + y, 0.44), F(b[0], b[1] + y + w, 0.44), F(a[0], a[1] + y + w, 0.44), K.steel, F.dir(0, 0, -1)); };
    rail(0.27, 0.05); if (near) for (let u = a[0] + 0.2; u < b[0]; u += 2.4) { const y = lerp(RS.edge, u); box(B, F, u - 0.02, u + 0.02, y, y + 0.28, 0.44, 0.48, K.steel, 'fblr'); }
  }
  if (near) for (let u = U0 + 5.2; u < RS.end; u += 5.2) { const t = lerp(RS.edge, u), b = lerp(RS.edge, u, 2), e = (d) => [F(u - 0.012 + d, b, 1.025), F(u - 0.012 + d, t, 0.605)], [p, q] = e(0), [r, s] = e(0.024); B.oquad(p, r, s, q, K.concD, F.dir(0, 0.2, 1)); } // joints
  // south end of the deck, underside, floor
  B.oquad(F(U0, y1 - 0.0, rsFront(U0)), F(U0, y1, 1.0), F(U0, 456, 0.6), F(U0, 456, rsFront(U0)), K.conc, F.dir(-1, 0, 0));
  B.oquad(F(U0, y1, 0.75), F(55, y1, 0.75), F(55, y1, rsFront(55)), F(U0, y1, rsFront(U0)), K.soffit, [0, -1, 0]); B.oquad(F(55, y1, 0.75), F(RS.end, 453.75, 0.75), F(RS.end, 453.75, rsFront(RS.end)), F(55, y1, rsFront(55)), K.soffit, [0, -1, 0]);
  if (near) for (let i = 0; i + 2 < RS.ground.length; i++) { const [a, g] = RS.ground[i], [b, h] = [Math.min(U1, RS.ground[i + 1][0]), rsGround(Math.min(U1, RS.ground[i + 1][0]))]; B.oquad(F(a, g, 0.75), F(b, h, 0.75), F(b, h, rsFront(b)), F(a, g, rsFront(a)), K.floor, [0, 1, 0]); }
  else B.oquad(F(U0, rsGround(U0), 0.75), F(U1, rsGround(U1), 0.75), F(U1, rsGround(U1), rsFront(U1)), F(U0, rsGround(U0), rsFront(U0)), K.floor, [0, 1, 0]);
  // (its south end stands 0.4 m over the pavement: closed down into the ground; under the edge of the floor one saw the sky, w19)
  { const g = rsGround(U0), low = g - 1.2, side = F.dir(-1, 0, 0); B.oquad(F(U0, low, rsFront(U0)), F(U0, low, 0.75), F(U0, g, 0.75), F(U0, g, rsFront(U0)), K.concD, side); B.oquad(F(U0, low, 0.75), F(U0, low, 1.7), F(U0, g - 0.5, 1.7), F(U0, g, 0.75), K.concD, side); }
  // (its outer rim goes under the pavement: no gap where the terrain is cut)
  for (let i = 0; i + 2 < RS.ground.length; i++) { const [a, g] = RS.ground[i], b = Math.min(U1, RS.ground[i + 1][0]), h = rsGround(b); B.oquad(F(a, g, 0.75), F(b, h, 0.75), F(b, h - 0.5, 1.7), F(a, g - 0.5, 1.7), K.floor, [0, 1, 0]); }
  // columns, the wall at the north end and along the closed rest of the edge
  for (const u of RS.columns) box(B, F, u - RS.column.w / 2, u + RS.column.w / 2, rsGround(u) - 0.3, y1, ...RS.column.c, K.conc, near ? 'fblr' : 'flr');
  box(B, F, U1, U1 + 0.3, rsGround(U1) - 0.5, y1, rsFront(U1), 0.02, K.concD, 'fl'); box(B, F, U1, RS.end, rsGround(U1) - 0.6, 454.3, -0.3, 0.02, K.concD, 'f');
  // the front: fins, dark glass in two storeys, the band between them, concrete base
  const { Q, L, k } = rsFrontFrame(), n = RS.bays, w = L / n, at = (s) => rsGround(U0 + s / k), [s0, s1] = RS.storey; B.F = Q;
  if (!near) { for (let i = 0; i < 6; i++) { const a = (i * L) / 6, b = ((i + 1) * L) / 6, y0 = Math.max(RS.floor, at(b) + 0.4); box(B, Q, a, b, at(a) - 0.5, y0, -0.2, 0, K.concD, 'f'); box(B, Q, a, b, y0, y1, -0.2, 0, mix(K.fin, K.dark, 0.6), 'f'); } }
  for (let i = 0; near && i < n; i++) {
    const a = i * w, b = a + w, g = Math.min(at(a), at(b)), y0 = Math.max(RS.floor, Math.max(at(a), at(b)) + 0.4), show = i >= RS.shop[0] && i < RS.shop[1], door = i === RS.door || i === RS.door + 1; paint();
    if (y0 < s0 && !door) box(B, Q, a, b, g - 0.5, y0, -0.3, 0.02, K.concD, 'ft'); else if (door) box(B, Q, a, b, g - 0.5, RS.floor, -0.3, 0.02, K.concD, 'ft'); else box(B, Q, a, b, g - 0.5, y0, -0.3, 0.02, K.concD, 'ft');
    if (y0 < s0) box(B, Q, a, b, s0, s1, -0.3, -0.12, K.panel, 'fd');
    // fins stand on the base; between two show windows every other one ends over them
    const short = show && (i - RS.shop[0]) % 2 === 1 || i === RS.door + 1; box(B, Q, a - 0.09, a + 0.09, short ? 448.2 : y0, y1, -0.3, 0.16, hash(i, 5) < 0.3 ? scale(K.fin, 0.93) : K.fin, near ? 'flr' + (short ? 'd' : '') : 'f');
    const pane = (p, q, h) => { B.use('glass'); B.pat = -1; box(B, Q, a + 0.09, b - 0.09, p, q, -0.3, -0.18, PANE[Math.floor(h * 4)], 'f'); paint(); };
    pane(Math.max(s1, y0), y1, hash(i, 1)); if (hash(i, 9) < 0.35) box(B, Q, a + 0.09, b - 0.09, y1 - 0.5 - hash(i, 3) * 1.6, y1, -0.2, -0.17, K.concD, 'f');
    if (y0 >= s0 - 0.3) continue;
    if (!show) { pane(y0, s0, hash(i, 2)); continue; }
    if (short) continue; // two bays at a time: a lit window in a pale frame, or the doors
    const c = b + w, base = door ? RS.floor : y0 + 0.02, top = 448.2; room(B, Q, a + 0.1, c - 0.1, base, top, -0.2, 2.6, i + 41, K.tint); B.use('pane'); B.pat = -1; box(B, Q, a + 0.1, c - 0.1, base, top, -0.16, -0.16, PANE[0], 'f'); paint();
    for (const [p, q] of [[a + 0.09, a + 0.17], [c - 0.17, c - 0.09]]) box(B, Q, p, q, base, top, -0.16, 0.06, K.frame, 'flr'); box(B, Q, a + 0.09, c - 0.09, top - 0.08, top, -0.16, 0.06, K.frame, 'fd'); if (!door) box(B, Q, a + 0.09, c - 0.09, base, base + 0.08, -0.16, 0.08, K.frame, 'ft');
    box(B, Q, a + 0.09, c - 0.09, top, s0, -0.3, -0.1, K.panel, 'f');
    if (door) { for (const u of [a + w * 0.98, a + w * 1.02 + 0.03, a + w * 0.35, c - w * 0.35]) box(B, Q, u - 0.03, u + 0.03, base, 447.3, -0.16, -0.08, K.steel, 'flr'); box(B, Q, a + 0.17, c - 0.17, 447.3, 447.38, -0.16, -0.08, K.steel, 'fd'); for (const u of [b - 0.16, b + 0.16]) box(B, Q, u - 0.015, u + 0.015, base + 0.7, base + 1.5, -0.08, -0.03, K.frame, 'flr'); }
  }
  if (!near) return;
  // landing and stair of the entrance, their rails
  B.F = F; const [l0, l1] = RS.landing, [, t1] = RS.stairs, out = rsFront(l1) + RS.reach, m = 7, foot = rsGround(t1), h = (RS.floor - foot) / m;
  box(B, F, l0, l1, rsGround(l0) - 0.4, RS.floor, rsFront(l0) - 0.3, out, K.concD, 'flrt', K.conc);
  for (let i = 1; i < m; i++) { const a = l1 + ((i - 1) * (t1 - l1)) / (m - 1); box(B, F, a, a + (t1 - l1) / (m - 1), foot - 0.4, RS.floor - i * h, rsFront(a) - 0.3, out, K.concD, 'frt', K.conc); }
  const post = (u, y) => box(B, F, u - 0.02, u + 0.02, y, y + 0.95, out - 0.07, out - 0.03, K.steel, 'fblr'), bar = (a, ya, b, yb) => { for (const [d, e] of [[0.9, 0.96], [0.45, 0.48]]) for (const s of [-1, 1]) B.oquad(F(a, ya + d, out - 0.05 + s * 0.02), F(b, yb + d, out - 0.05 + s * 0.02), F(b, yb + e, out - 0.05 + s * 0.02), F(a, ya + e, out - 0.05 + s * 0.02), K.steel, F.dir(0, 0, s)); };
  bar(l0, RS.floor, l1, RS.floor); bar(l1, RS.floor, t1, foot + h); for (let i = 0; i <= 14; i++) { const u = l0 + ((t1 - l0) * i) / 14; post(u, u < l1 ? RS.floor : RS.floor - ((u - l1) / (t1 - l1)) * (RS.floor - foot - h)); }
  for (const [y, e] of [[0.9, 0.96], [0.45, 0.48]]) box(B, F, l0 - 0.02, l0 + 0.02, RS.floor + y, RS.floor + e, rsFront(l0), out - 0.05, K.steel, 'lrt');
  B.pat = 0;
}

/** Pavement under the deck to ride on (strips of floor under the terrain), its front, columns, stair and parapet. */
export function rsColliders() {
  const F = rsFrame(), P = (u, c, y) => { const p = F(u, 0, c); return { x: p[0], z: p[2], y }; }, ring = (a, b, c, d) => [[a, c], [b, c], [b, d], [a, d]].map(([u, v]) => { const p = F(u, 0, v); return [p[0], p[2]]; }), poly = (q) => q.map(([u, v]) => { const p = F(u, 0, v); return [p[0], p[2]]; });
  const [U0, U1] = RS.u, strips = [], step = 1.2, slope = (U1 - U0) / (rsFront(U0) - rsFront(U1));
  for (let c = 1.8; c > rsFront(U1); c -= step) {
    const a = c > rsFront(U0) ? U0 : U0 + (rsFront(U0) - c) * slope, us = [a, ...RS.ground.map((g) => g[0]).filter((u) => u > a + 0.5 && u < U1 - 0.5), U1]; if (U1 - a < 3) break;
    strips.push({ pts: us.map((u) => ({ ...P(u, c, rsGround(u)), top: RS.under })), width: step + 0.15 });
  }
  const [l0, l1] = RS.landing, [, t1] = RS.stairs, cm = (rsFront(l1) * 2 + RS.reach) / 2, out = rsFront(l1) + RS.reach - 0.05, rail = (a, b, y0, y1) => { const [p, q] = poly([a, b]); return { a: p, b: q, y0, y1 }; };
  return {
    strips, decks: [{ pts: [P(l0, cm, RS.floor), P(l1, cm, RS.floor), P(t1, cm, rsGround(t1))], width: RS.reach }],
    circles: RS.columns.map((u) => { const p = F(u, 0, (RS.column.c[0] + RS.column.c[1]) / 2); return { p: [p[0], p[2]], r: 0.45, y0: rsGround(u) - 1, y1: RS.under }; }),
    solids: [{ ring: poly([[U0, rsFront(U0)], [U1, rsFront(U1)], [U1, rsFront(U1) - 0.6], [U0, rsFront(U0) - 0.6]]), y0: 440, y1: RS.under }, { ring: ring(U1, U1 + 0.4, rsFront(U1), 0), y0: 447, y1: RS.under }, { ring: ring(U1, RS.end, -0.4, 0.02), y0: 447, y1: RS.under }, { ring: ring(U0, RS.end, 0.3, 0.7), y0: RS.under, y1: 456.2, kind: 'wall' }],
    rails: [rail([l0, out], [l1, out], 442, RS.floor + 0.95), rail([l1, out], [t1, out], 442, RS.floor + 0.6), rail([l0, rsFront(l0)], [l0, out], 442, RS.floor + 0.95)],
  };
}

// Avenue de Rhodanie 2 (w19, report 134): the brown stone house with the round front to the crossing, its low wing to the west. One block of the survey with the tall houses behind it, which stay.
// Owner: hero-palud. The surveyed roofs and colliders stay, only the walls to the avenue, over the wing and round the corner are new.
// Laser 2025: ground 375.8, roof edge 386.4, roof of the wing 380.6, line of the walls (RH.line). Aerial photo: pairs of piers with a slit between them every 5.5 m round the front.
// Free photos of 2023-24 along the avenue: panels, windows, spandrels, clock, M, boards, wing. ASSUMED: the rooms behind the glass, the last three bays at ground level, the plants on the wing.
// The words on the boards, the M and "swixim" are hung by pipeline/signs (places.json); the boards under them are drawn here.
// Position on the front: s metres from the bend over the wing, negative along the wall above the wing, positive to the east round the corner.
import { box, makeFrame, rgb, hash, mix, scale, revolve } from './geom.js';
import { room } from './etraz.js';
import { strips, DETAIL } from './fronts.js';

export const RH = {
  o: [-730.5, 683.5],
  line: [[-733, 669.7], [-730.5, 683.5], [-717.8, 692.1], [-715.3, 692.95], [-713.2, 693.4], [-711.1, 693.6], [-709, 693.6], [-707, 693.35], [-705.1, 692.75], [-703.2, 692], [-701.4, 691], [-699.7, 689.75], [-698.2, 688.25], [-696.7, 686.5], [-695.5, 684.8], [-694.6, 683.4]],
  slits: [-11.5, -6.2, -0.9, 1.2, 6.7, 12.2, 17.7, 23.2, 28.7, 34.2, 39.7], half: 0.35, pier: 0.5,
  ground: 375.7, head: 379.5, sill1: 380.35, top1: 382.55, sill2: 383.65, top2: 385.0, slit2: 383.3, roof: 386.35, top: 386.52, back: 0.95,
  wing: { a: [-744.5, 674.8], b: [-732.2, 683.2], c: 0.1, soffit: 378.9, top: 380.62, boards: [[-10.1, -5.9], [-5.7, -1.5]] },
  board2: { y: [385.12, 386.02], w: 3.7, c: 0.09, round: 0.26 }, board0: { y: [378.75, 379.25], w: 2.9, c: -0.06 }, clock: { s: 7.3, out: 0.75, y: 379.2, r: 0.45 }, m: { s: 12.8, out: 0.72, y: 379.1 },
  lamps: [[-725.5, 692.7], [-720.5, 696], [-694.03, 690.8], [-699.85, 695.5]],
};
// ------------------------------------------------------------------ the line of the front
const LEN = RH.line.slice(1).map((p, i) => Math.hypot(p[0] - RH.line[i][0], p[1] - RH.line[i][1])), WEST = LEN[0];
export const rhLength = LEN.slice(1).reduce((a, b) => a + b, 0);
export function rhPoint(s) { let r = s + WEST; for (let i = 0; i < LEN.length; i++) { if (r <= LEN[i] || i === LEN.length - 1) { const [a, b] = [RH.line[i], RH.line[i + 1]], t = r / LEN[i]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; } r -= LEN[i]; } return null; }
/** Frame of the flat piece between two positions, and its length. */
export function rhPiece(s0, s1) { const a = rhPoint(s0), b = rhPoint(s1), l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return [makeFrame(a, t, [-t[1], t[0]]), l]; }
export const rhFrame = () => rhPiece(0, 15)[0];
const wingFrame = () => { const { a, b } = RH.wing, l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return [makeFrame(a, t, [-t[1], t[0]]), l]; };
export const rhWing = wingFrame;
const flat = (F) => ([a, b]) => { const q = (p) => { const r = F.inv([p[0], 0, p[1]]); return [r[0], r[2]]; }; return [q(a), q(b)]; };
const SURVEY = [[[-733, 669.7], [-730.5, 683.5]], [[-730.5, 683.5], [-717.8, 692.2]], [[-717.8, 692.2], [-712.8, 693.5]], [[-712.8, 693.5], [-707.1, 693.5]], [[-707.1, 693.5], [-702.1, 691.3]], [[-702.1, 691.3], [-697.5, 687.5]], [[-697.5, 687.5], [-694.6, 683.4]]];
const LOW = [[RH.wing.a, RH.wing.b], [RH.wing.b, [-730.5, 683.5]]];
export const rhHide = () => { const F = rhFrame(), q = flat(F); return [...strips(F, SURVEY.map(q), 0.6, 0.3), ...strips(F, LOW.map(q), 0.3, 0.3)]; };
export const rhDetails = () => { const F = rhFrame(), q = flat(F); return strips(F, [...SURVEY, ...LOW].map(q), DETAIL, 0.6); };
export const rhColliders = () => ({ decks: [], solids: [], circles: RH.lamps.map((p) => ({ p, r: 0.12, y0: 375, y1: 379 })) });

const K = {
  stone: rgb('#99796a'), stoneB: rgb('#907163'), joint: rgb('#bba697'), rev: rgb('#745a4d'), cap: rgb('#a9a39b'), metal: rgb('#22262c'), span: rgb('#2a2d33'), spanL: rgb('#3a3e46'), glass: rgb('#22303f'), glassD: rgb('#171c23'), purple: rgb('#2b1b2b'),
  white: rgb('#e9e9e6'), dark: rgb('#17181a'), orange: rgb('#ff6600'), blue: rgb('#2f62a6'), red: rgb('#c5232b'), globe: rgb('#e9dcc0'), green: rgb('#4a6231'), box: rgb('#8d8a84'), roof: rgb('#8f8a80'), tint: rgb('#c9622a'), pave: rgb('#8a7f77'),
};
const st = (B) => { B.use('stone'); B.pat = -1; }, pt = (B) => { B.use('paint'); B.pat = 0; }, gl = (B) => { B.use('glass'); B.pat = B.near ? 3 : 0; };

/** Wide piece of plain stone with its joints. */
function slab(B, F, u0, u1, y0, y1, near, seed) {
  st(B); box(B, F, u0, u1, y0, y1, 0, 0, mix(K.stone, K.stoneB, hash(seed, Math.round(y0 * 4))), 'f');
  if (near) { pt(B); for (let y = Math.ceil((y0 - 375.95) / 1.5) * 1.5 + 375.95; y < y1 - 0.05; y += 1.5) if (y > y0 + 0.05) box(B, F, u0, u1, y - 0.008, y + 0.008, 0, 0.003, K.joint, 'f'); }
}
const reveal = (B, F, u, y0, y1, d, side) => { st(B); B.oquad(F(u, y0, 0), F(u, y1, 0), F(u, y1, -d), F(u, y0, -d), K.rev, F.dir(side, 0, 0)); };
const shelf = (B, F, u0, u1, y, d, up, col = K.rev) => { st(B); B.oquad(F(u0, y, 0), F(u1, y, 0), F(u1, y, -d), F(u0, y, -d), col, [0, up, 0]); };

/** Pair of piers with the slit between them; the piers are bevelled below the first floor. low: from the ground (not over the wing). */
function pair(B, s, i, low, near) {
  const w = RH.half + RH.pier, [F, L] = rhPiece(s - w, s + w), a = L / 2 - RH.half, b = L / 2 + RH.half, y0 = low ? RH.ground : RH.wing.top - 0.2, foot = RH.head - 0.15, e = 0.16; B.F = F;
  for (const [p, q, out] of [[0, a, 0], [b, L, 1]]) {
    slab(B, F, p, q, low ? foot : y0, RH.roof, near, i * 3 + out);
    if (low) { const u0 = out ? p : p + e, u1 = out ? q - e : q; slab(B, F, u0, u1, y0, foot, near, i * 3 + out);
      const m = out ? u1 : u0, n = out ? q : p, side = out ? 1 : -1; st(B); B.oquad(F(m, y0, 0), F(m, foot, 0), F(n, foot, -0.22), F(n, y0, -0.22), K.stoneB, F.dir(side, 0, 0.8)); B.otri(F(m, foot, 0), F(n, foot, 0), F(n, foot, -0.22), K.rev, [0, -1, 0]);
      if (near) for (const [u, k] of [[n, side]]) B.oquad(F(u, y0, -0.22), F(u, foot, -0.22), F(u, foot, -RH.back), F(u, y0, -RH.back), K.rev, F.dir(k, 0, 0)); }
  }
  for (const [p, q] of [[RH.top1, RH.slit2], [RH.top2, RH.roof]]) slab(B, F, a, b, p, q, near, i * 3 + 2);
  const lowSlit = low ? [y0, RH.top1, 0.45] : [RH.sill1 + 0.5, RH.top1, 0.25], holes = [lowSlit, [RH.slit2, RH.top2, 0.25]]; if (!low) slab(B, F, a, b, y0, lowSlit[0], near, i * 3 + 2);
  for (const [p, q, d] of holes) {
    gl(B); box(B, F, a, b, p, q, near ? -d : -0.02, near ? -d : -0.02, q > 383 ? K.glass : K.glassD, 'f'); if (!near) continue;
    for (const [u, k] of [[a, 1], [b, -1]]) reveal(B, F, u, p, q, d, k); shelf(B, F, a, b, q, d, -1); if (p > RH.ground) shelf(B, F, a, b, p, d, 1, K.cap);
    pt(B); for (const u of [a, b - 0.05]) box(B, F, u, u + 0.05, p, q, -d, -d + 0.05, K.metal, 'flr'); for (const y of [p, q - 0.05, ...(low && p === y0 ? [RH.sill1, RH.head] : [])]) box(B, F, a, b, y, y + 0.05, -d, -d + 0.05, K.metal, 'ftd');
  }
}

/** Three windows between two pairs of piers, on every floor; g: number of the bay from the bend to the east. */
function bay(B, s0, s1, g, low, near) {
  const n = near ? 3 : s0 < 15 ? 1 : 2;
  for (let j = 0; j < n; j++) {
    const [F, L] = rhPiece(s0 + ((s1 - s0) * j) / n, s0 + ((s1 - s0) * (j + 1)) / n), y1 = low ? RH.sill1 : RH.sill1 + 0.5, d = near ? 0.28 : 0.02, h = hash(g + 9, j); B.F = F;
    slab(B, F, 0, L, RH.top1, RH.sill2, near, g * 5 + 40); slab(B, F, 0, L, RH.top2, RH.roof, near, g * 5 + 41); if (!low) slab(B, F, 0, L, RH.wing.top - 0.2, y1, near, g * 5 + 42);
    for (const [p, q] of [[y1, RH.top1], [RH.sill2, RH.top2]]) {
      gl(B); box(B, F, 0, L, p, q, -d, -d, mix(K.glass, K.glassD, h * 0.8), 'f'); if (!near) continue;
      shelf(B, F, 0, L, q, d, -1); shelf(B, F, 0, L, p, d, 1, K.cap); if (!j) reveal(B, F, 0, p, q, d, 1); if (j === n - 1) reveal(B, F, L, p, q, d, -1);
      pt(B); for (const u of [0, L - 0.07]) box(B, F, u, u + 0.07, p, q, -d, -d + 0.07, K.metal, 'flr'); for (const y of [p, q - 0.07]) box(B, F, 0, L, y, y + 0.07, -d, -d + 0.07, K.metal, 'ftd');
      if (q < 383 && low) box(B, F, 0, L, p + 0.62, p + 0.67, -d, -d + 0.06, K.metal, 'ftd');
      if (q > 383 && h > 0.7) { box(B, F, 0.1, L - 0.1, p + 0.1, p + 0.16, -d, -d + 0.14, K.metal, 'ftd'); } // (a light that stands ajar)
    }
    if (!low) continue;
    // the dark box of the spandrel, its top slopes back to the glass; under it the shop front stands back
    pt(B); box(B, F, 0, L, RH.head, RH.sill1 - 0.14, -0.1, -0.06, K.span, near ? 'fd' : 'f'); B.oquad(F(0, RH.sill1 - 0.14, -0.06), F(L, RH.sill1 - 0.14, -0.06), F(L, RH.sill1, -d), F(0, RH.sill1, -d), K.spanL, F.dir(0, 1, 0.6));
    if (!near) { gl(B); box(B, F, 0, L, RH.ground, RH.head, -0.3, -0.3, g === 0 ? K.purple : K.glassD, 'f'); continue; }
    box(B, F, 0.0, 0.015, RH.head, RH.sill1 - 0.14, -0.07, -0.055, K.metal, 'f'); shelf(B, F, 0, L, RH.head, RH.back, -1, K.span);
    const c = -RH.back + 0.12, door = g === 2 && j === 0; pt(B);
    for (const u of [0, L - 0.07]) box(B, F, u, u + 0.07, RH.ground, RH.head, c - 0.04, c + 0.05, K.metal, 'flr'); box(B, F, 0, L, RH.ground, RH.ground + (door ? 0.24 : 0.42), c - 0.04, c + 0.05, g > 0 && g < 3 && !door ? K.blue : K.metal, 'ft');
    box(B, F, 0, L, 378.35, 378.43, c - 0.04, c + 0.05, K.metal, 'ftd'); if (door) { box(B, F, L / 2 - 0.03, L / 2 + 0.03, RH.ground, 378.35, c, c + 0.06, K.metal, 'flr'); for (const u of [L / 2 - 0.14, L / 2 + 0.11]) box(B, F, u, u + 0.03, 376.7, 377.4, c + 0.06, c + 0.1, K.cap, 'flr'); }
    if (g > 0 && g < 4) { B.use('pane'); B.pat = -1; box(B, F, 0, L, RH.ground, RH.head, c, c, K.glassD, 'f'); } else { gl(B); box(B, F, 0, L, RH.ground, RH.head, c, c, g === 0 ? K.purple : K.glassD, 'f'); }
  }
  if (near && low && g > 0 && g < 4) { const [F, L] = rhPiece(s0, s1); B.F = F; room(B, F, 0.02, L - 0.02, 375.95, RH.head - 0.05, -RH.back + 0.06, 2.2, g + 21, K.tint); }
}

/** A white board on the front over bay g: [y0, y1], width, distance from the wall (`round`: from its chord, on the round part). */
function board(B, g, { y, w, c, round }) { const low = g > 1 && round ? 0 : c - 0.08; if (!low) c = round; const m = rhBay(g), [F, L] = rhPiece(m - w / 2, m + w / 2); B.F = F; pt(B); box(B, F, 0, L, y[0], y[1], low, c, K.white, 'flrtd'); return [F, L]; }
/** Middle of bay g (0: the first east of the bend). */
export const rhBay = (g) => (RH.slits[g + 3] + RH.slits[g + 4]) / 2;

function clock(B) {
  const { s, out, y, r } = RH.clock, [F, L] = rhPiece(s - 0.1, s + 0.1), u = L / 2; B.F = F; pt(B); box(B, F, u - 0.03, u + 0.03, y - 0.04, y + 0.04, 0, out - r, K.metal, 'flrtd'); box(B, F, u - 0.06, u + 0.06, y - 0.2, y + 0.2, 0, 0.03, K.metal, 'flrtd');
  const n = 18, p = (k, q, d) => F(u + d, y + q * Math.sin((2 * Math.PI * k) / n), out + q * Math.cos((2 * Math.PI * k) / n));
  for (let k = 0; k < n; k++) { const a = (2 * Math.PI * (k + 0.5)) / n; B.oquad(p(k, r, -0.07), p(k + 1, r, -0.07), p(k + 1, r, 0.07), p(k, r, 0.07), K.metal, F.dir(0, Math.sin(a), Math.cos(a)));
    for (const e of [-1, 1]) { B.otri(F(u + e * 0.07, y, out), p(k, r - 0.04, e * 0.07), p(k + 1, r - 0.04, e * 0.07), K.white, F.dir(e, 0, 0)); B.oquad(p(k, r - 0.04, e * 0.07), p(k + 1, r - 0.04, e * 0.07), p(k + 1, r, e * 0.07), p(k, r, e * 0.07), K.metal, F.dir(e, 0, 0)); } }
  for (const e of [-1, 1]) { const x = u + e * 0.075, bar = (a, l0, l1, w) => { const q = (l, v) => F(x, y + l * Math.cos(a) - v * Math.sin(a), out + (l * Math.sin(a) + v * Math.cos(a)) * -e); B.oquad(q(l0, -w), q(l0, w), q(l1, w), q(l1, -w), K.dark, F.dir(e, 0, 0)); };
    for (let k = 0; k < 12; k++) bar((k * Math.PI) / 6, r - (k % 3 ? 0.09 : 0.12), r - 0.055, k % 3 ? 0.008 : 0.014); bar((10.15 * Math.PI) / 6, -0.05, 0.22, 0.018); bar((2 * Math.PI) / 6, -0.06, 0.32, 0.012); }
}

function wing(B, near) {
  const [F, L] = wingFrame(), W = RH.wing, c = W.c, y0 = RH.ground, d = near ? 0.9 : 0.05, r = 1.74; B.F = F;
  // (return to the house: from the corner of the wing back to the bend)
  const p = F(L, 0, c), q = rhPoint(0.02), l = Math.hypot(q[0] - p[0], q[1] - p[2]), t = [(q[0] - p[0]) / l, (q[1] - p[2]) / l], G = makeFrame([p[0], p[2]], t, [-t[1], t[0]]);
  st(B); box(B, F, 0, L, W.soffit, W.top, -0.25, c, K.stone, near ? 'fblt' : 'fb'); B.F = G; box(B, G, 0, r, y0, W.top, -0.25, 0, K.stoneB, 'fb'); B.F = F;
  if (near) { pt(B); for (let u = 1.6; u < L; u += 2.2) box(B, F, u - 0.008, u + 0.008, W.soffit, W.top, c, c + 0.003, K.joint, 'f'); }
  pt(B); box(B, F, -0.02, L + 0.05, W.top, W.top + 0.09, -0.32, c + 0.06, K.cap, 'fbtlrd'); B.F = G; box(B, G, -0.05, r, W.top, W.top + 0.09, -0.3, 0.06, K.cap, 'fbtd'); B.F = F;
  st(B); for (const [a, b] of [[0, 0.7], [L - 0.45, L]]) box(B, F, a, b, y0, W.soffit, -d, c - 0.02, K.stoneB, 'flr'); B.oquad(F(0, W.soffit, c), F(L, W.soffit, c), F(L, W.soffit, -d), F(0, W.soffit, -d), K.span, [0, -1, 0]);
  gl(B); box(B, F, 0.7, L - 0.45, y0, W.soffit, -d, -d, K.glassD, 'f'); pt(B);
  for (const [a, b] of W.boards) box(B, F, L + a, L + b, W.soffit - 0.82, W.soffit - 0.02, -0.16, -0.08, K.white, near ? 'flrd' : 'f');
  if (!near) return;
  for (let k = 0; k <= 9; k++) { const u = 0.7 + ((L - 1.15) * k) / 9; box(B, F, u - 0.035, u + 0.035, y0, W.soffit, -d, -d + 0.08, K.metal, 'flr'); } for (const y of [y0, 378.0]) box(B, F, 0.7, L - 0.45, y, y + (y > 377 ? 0.07 : 0.3), -d, -d + 0.06, K.metal, 'ft');
  for (const u of [3.1, 6.0]) box(B, F, u, u + 0.75, 376.6, 377.7, -d + 0.01, -d + 0.015, K.white, 'f'); // (sheets on the glass of the agency)
  { const m = L - 2.62, y = 379.62; box(B, F, m, m + 0.5, y, y + 0.5, c, c + 0.05, K.red, 'flrtd'); for (const [a, b] of [[0.08, 0.1], [0.3, 0.1], [0.08, 0.3], [0.3, 0.3]]) box(B, F, m + a, m + a + 0.12, y + b, y + b + 0.12, c + 0.05, c + 0.055, K.white, 'f'); } // mark of the estate agents behind their name
  for (const [u, h] of [[1.6, 0.9], [4.1, 0.65], [6.5, 1.0], [9.3, 0.6]]) { box(B, F, u - 0.6, u + 0.6, 380.6, 381.05, -1.15, -0.5, K.box, 'fblrt'); const [x, , z] = F(u, 0, -0.82); revolve(B, x, z, [[0.42, 381], [0.52, 381 + h * 0.35], [0.36, 381 + h * 0.8], [0, 381 + h]], 7, K.green, { rot: u }); }
}

export function buildRhodanie2(B, { lod = 'near' } = {}) {
  const near = B.near = lod === 'near', S = RH.slits, w = RH.half + RH.pier, end = rhLength;
  S.forEach((s, i) => pair(B, s, i, s > 0, near));
  for (let i = 0; i + 1 < S.length; i++) if (i !== 2) bay(B, S[i] + w, S[i + 1] - w, i - 3, S[i] > 0, near);
  // plain stone: the north end of the wall over the wing, both sides of the bend, the east end
  for (const [a, b, low] of [[-WEST, S[0] - w, false], [S[2] + w, 0, false], [0, S[3] - w, true], [S[10] + w, end, true]]) { if (b - a < 0.02) continue; const [F, L] = rhPiece(a, b); B.F = F; slab(B, F, 0, L, low ? RH.ground : RH.wing.top - 0.2, RH.roof, near, Math.round(a) + 77); }
  // coping, over the edge of the surveyed roof
  const cuts = [-WEST, 0, ...(near ? [15.4, 18, 20.6, 23.2, 25.8, 28.4, 31, 33.6, 36.2, 38.8] : [15.4, 20.6, 25.8, 31, 36.2]), end];
  for (let i = 0; i + 1 < cuts.length; i++) { const [F, L] = rhPiece(cuts[i], cuts[i + 1]); B.F = F; pt(B); box(B, F, -0.03, L + 0.03, RH.roof - 0.02, RH.top, -0.45, 0.07, K.cap, near ? 'fbtd' : 'fbt'); }
  wing(B, near);
  for (const g of [0, 1, 2]) board(B, g, RH.board2); if (near) for (const g of [1, 2]) board(B, g, RH.board0);
  { const [F] = board(B, 2, RH.board2), c = RH.board2.round + 0.006, y = 385.3, P = [[0.36, 0.02], [0.5, 0.2], [0.66, 0.4], [0.67, 0.5], [0.58, 0.56], [0.49, 0.5], [0.5, 0.4], [0.66, 0.2], [0.8, 0.02]], w = 0.022; pt(B); for (let i = 0; i + 1 < P.length; i++) { const [a, b] = P[i], [p, q] = P[i + 1], l = Math.hypot(p - a, q - b), e = [(-(q - b) / l) * w, ((p - a) / l) * w]; B.oquad(F(a - e[0], y + b - e[1], c), F(p - e[0], y + q - e[1], c), F(p + e[0], y + q + e[1], c), F(a + e[0], y + b + e[1], c), K.blue, F.dir(0, 0, 1)); } } // (the ribbon of Lausanne Région)
  if (near) { clock(B); const { s, out, y } = RH.m, [F] = rhPiece(s - 0.1, s + 0.1); B.F = F; pt(B); for (const h of [y - 0.3, y + 0.3]) box(B, F, 0.08, 0.12, h - 0.02, h + 0.02, 0, out - 0.4, K.metal, 'flrtd');
    B.F = null; for (const [i, [x, z]] of RH.lamps.entries()) { pt(B); revolve(B, x, z, [[0.09, 375.4], [0.09, 376.4], [0.045, 376.5], [0.045, 378.6], [0.12, 378.65]], 8, K.metal); revolve(B, x, z, Array.from({ length: 7 }, (_, k) => [0.24 * Math.sin((Math.PI * (k + 0.6)) / 6.6), 378.88 - 0.24 * Math.cos((Math.PI * (k + 0.6)) / 6.6)]), 10, scale(K.globe, 1 - i * 0.01)); } }
  B.F = null; return B;
}

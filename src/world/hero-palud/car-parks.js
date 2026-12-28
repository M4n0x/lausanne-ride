// Draws the mouths of car-parks-plan.js (what they are, what is measured and what is guessed: there) and gives them their walls to run into. Node-safe. Owner: hero-palud.
import earcut from 'earcut';
import { box, makeFrame, subFrame, rgb, scale, planeFan, revolve } from './geom.js';
import { letters, centred } from './etraz.js';
import { write, textWidth } from './capitole-text.js';
import { pSign } from './parking-repos.js';
import { PARKS, at, parkFrame, within } from './car-parks-plan.js';

const K = {
  conc: rgb('#a39c8f'), concD: rgb('#7f796e'), warm: rgb('#a08672'), warmD: rgb('#83705f'), grey: rgb('#9b9a94'), greyD: rgb('#55585a'), white: rgb('#ebe9e3'), off: rgb('#cfcdc5'), ceil: rgb('#a9a7a0'), beam: rgb('#96948d'), floor: rgb('#6d6c68'), dark: rgb('#242526'), black: rgb('#17181a'),
  rim: rgb('#a8584a'), red: rgb('#cf2a22'), yellow: rgb('#efc51e'), orange: rgb('#eea433'), blue: rgb('#1c3f9e'), blueL: rgb('#3566c4'), blueD: rgb('#152f78'), navy: rgb('#26304f'), sky: rgb('#4c93cf'), skyL: rgb('#7cc0ee'), pale: rgb('#b7b3a8'), stone: rgb('#5f5c55'), lamp: rgb('#d6d7cd'), warmLamp: rgb('#e6d29a'), green: rgb('#2fae5a'), rail: rgb('#7c2f2a'), washed: rgb('#8d8377'), washedD: rgb('#6f675d'), azure: rgb('#58b0dc'), royal: rgb('#1f4fb0'), cream: rgb('#d8ccb0'), bp: rgb('#0a8a43'), bpL: rgb('#8cc63f'), door: rgb('#8c8f90'), curtain: rgb('#c9bfa6'), leaf: rgb('#4d6a35'), steel: rgb('#8b9093'),
};
const plane = (B, F, u0, u1, y0, y1, c, col) => box(B, F, u0, u1, y0, y1, c - 0.01, c, col, 'f');
const disc = (B, F, u, y, r, c, col, n = 14) => planeFan(B, F, Array.from({ length: n }, (_, i) => [u + r * Math.cos((2 * Math.PI * i) / n), y + r * Math.sin((2 * Math.PI * i) / n)]), c, col);
/** Round signs: a limit (red rim, white field, a word), no entry, the blue arrow. */
const limit = (B, F, u, y, r, c, word = '') => { disc(B, F, u, y, r, c, K.red); disc(B, F, u, y, r * 0.74, c + 0.006, K.white); if (word) centred(B, F, word, u, y - r * 0.27, r * 0.54, c + 0.012, K.black, 0.17); else box(B, F, u - r * 0.4, u + r * 0.4, y - r * 0.2, y + r * 0.16, c, c + 0.012, K.black, 'f'); };
const noEntry = (B, F, u, y, r, c) => { disc(B, F, u, y, r, c, K.red, 18); plane(B, F, u - r * 0.72, u + r * 0.72, y - r * 0.15, y + r * 0.15, c + 0.012, K.white); };
const arrow = (B, F, u, y, r, c, s) => { disc(B, F, u, y, r, c, K.blueL); planeFan(B, F, [[u - s * 0.6 * r, y + 0.5 * r], [u - s * 0.42 * r, y + 0.68 * r], [u + s * 0.4 * r, y - 0.14 * r], [u + s * 0.22 * r, y - 0.32 * r]], c + 0.008, K.white); planeFan(B, F, [[u + s * 0.62 * r, y - 0.6 * r], [u + s * 0.58 * r, y + 0.12 * r], [u - s * 0.12 * r, y - 0.52 * r]], c + 0.008, K.white); };
/** Red and white, in n fields from (u0, c0) to (u1, c1): bars, arms, kerbs. */
function stripes({ B }, F, [u0, c0], [u1, c1], y0, y1, w, step = 0.5, faces = 'fbtd', y2 = y0) {
  const L = Math.hypot(u1 - u0, c1 - c0), Q = subFrame(F, u0, c0, u1 - u0, c1 - c0), n = Math.max(2, Math.round(L / step)), was = B.F; B.F = Q;
  for (let i = 0; i < n; i++) { const a = (L * i) / n, b = (L * (i + 1)) / n, d = ((y2 - y0) * i) / Math.max(1, n - 1); box(B, Q, a, b, y0 + d, y1 + d, -w / 2, w / 2, i % 2 ? K.red : K.white, faces + (i ? '' : 'l') + (i === n - 1 ? 'r' : '')); } B.F = was;
}
const post = ({ B }, F, u, c, y0, y1, col = K.steel, r = 0.035) => box(B, F, u - r, u + r, y0, y1, c - r, c + r, col, 'fblr');
/** Ticket column: blue with a white side, as they stand in the first four. */
const ticket = ({ B }, F, u, c, y, col = K.blue) => { box(B, F, u - 0.17, u + 0.17, y, y + 1.25, c - 0.25, c + 0.25, col, 'fblrt'); box(B, F, u - 0.1, u + 0.1, y + 0.1, y + 1.2, c + 0.25, c + 0.262, K.white, 'f'); plane(B, F, u - 0.07, u + 0.07, y + 0.82, y + 1.02, c + 0.27, K.yellow); };
const light = ({ B }, F, u, y, c) => { box(B, F, u - 0.13, u + 0.13, y, y + 0.62, c, c + 0.18, K.black, 'fblrtd'); disc(B, F, u, y + 0.45, 0.085, c + 0.186, scale(K.red, 0.3), 10); B.use('neon'); disc(B, F, u, y + 0.17, 0.085, c + 0.186, K.green, 10); B.use('paint'); };
const neonLine = ({ B }, F, u0, u1, y, c, col = K.lamp) => { B.use('neon'); box(B, F, u0, u1, y - 0.09, y - 0.03, c - 0.06, c + 0.06, col, 'fbd'); B.use('paint'); };

/** The hall: floor and ceiling over the ring, its walls; the back wall is dark over a pale base, as if it went on. */
function hall(ctx, P, { side = K.off, lamps = [] } = {}) {
  const { B, F, near } = ctx, R = P.ring, flat = R.flat(), T = earcut(flat), y0 = Math.min(...R.map(([u, c]) => P.floor(u, c))) - 0.3;
  // a floor that bends in two strips; a plane needs no more than its corners
  if (P.strips) for (let i = 0; i + 1 < P.strips.length; i++) { const [a, b, c] = [P.strips[i], P.strips[i + 1], R[2][1]], p = (u, c) => F(u, P.floor(u, c) + 0.02, c); B.oquad(p(a, 0.25), p(b, 0.25), p(b, c), p(a, c), K.floor, [0, 1, 0]); }
  else if ((P.house && !P.houseless && !P.fill) || P.bend) for (const [c1, c0] of [[0.05, -5], [-5, R[2][1]]]) { const [a, b] = [R[0][0], R[1][0]], p = (u, c) => F(u, P.floor(u, c) + 0.02, c); B.oquad(p(a, c1), p(b, c1), p(b, c0), p(a, c0), K.floor, [0, 1, 0]); }
  else for (let i = 0; i < T.length; i += 3) { const v = [0, 1, 2].map((k) => { const [u, c] = R[T[i + k]]; return F(u, P.floor(u, c) + 0.02, c); }); B.otri(...v, K.floor, [0, 1, 0]); }
  for (let i = 0; i < T.length; i += 3) { const v = [0, 1, 2].map((k) => { const [u, c] = R[T[i + k]]; return F(u, P.ceil, c); }); B.otri(...v, K.ceil, [0, -1, 0]); }
  const m = [0, 1].map((k) => R.reduce((s, p) => s + p[k], 0) / R.length);
  for (const i of P.shut) {
    const a = R[i], b = R[(i + 1) % R.length], n = [-(b[1] - a[1]), b[0] - a[0]], s = n[0] * (m[0] - a[0]) + n[1] * (m[1] - a[1]) > 0 ? 1 : -1, want = F.dir(n[0] * s, 0, n[1] * s), back = P.dark?.includes(i) || (Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) && Math.min(a[1], b[1]) < (P.fill ? -6 : -5)), w = (l, h, col) => B.oquad(F(a[0], l, a[1]), F(b[0], l, b[1]), F(b[0], h, b[1]), F(a[0], h, a[1]), col, want);
    if (back) { const y = P.floor(m[0], a[1]) + 0.9; w(y0, y, K.greyD); w(y, P.ceil, K.dark); } else w(y0, P.ceil, side);
  }
  for (const [a, b, c0, c1] of [...(P.aprons ?? []), ...(P.fill ?? [])]) { const p = (u, c) => F(u, P.floor(u, c) + 0.02, c); B.oquad(p(a, c1), p(b, c1), p(b, c0), p(a, c0), K.floor, [0, 1, 0]); }
  for (const [a, b, c0, c1] of P.lid ?? []) { const y = P.ceil + 0.2; B.oquad(F(a, y, c1), F(b, y, c1), F(b, y, c0), F(a, y, c0), K.off, [0, 1, 0]); }
  if (!near) return;
  const back = Math.min(...R.map((p) => p[1]));
  for (let c = back + 1.6; c < (P.front ?? (P.curve ? -4 : 0)) - 1.2; c += 2.6) { const us = []; for (let u = 0.02; u < 14; u += 0.1) if (within(R, u, c + 0.15) && within(R, u, c - 0.15)) us.push(u); const a = us[0], b = us.at(-1); box(B, F, a, b, P.ceil - 0.16, P.ceil, c - 0.13, c + 0.13, K.beam, 'fbd'); }
  for (const [u0, u1, c, col] of lamps) neonLine(ctx, F, u0, u1, P.ceil - 0.14, c, col);
}
const pillarsOf = (ctx, P, draw) => { for (const [i, [u, c, r]] of P.pillars.entries()) { const y = P.floor(u, c) - 0.1; draw(ctx.B, ctx.F, u, c, r, y, P.ceil, i); } };

function bellefontaine(ctx, P) {
  const { B, F, near } = ctx, S = subFrame(F, ...P.corner, P.end[0] - P.corner[0], P.end[1] - P.corner[1]), L = P.corner[0], M = Math.hypot(P.end[0] - L, P.end[1]), E = subFrame(F, -0.5, 4.2, 0.5, -4.2), { soffit: lo, top: hi } = P;
  hall(ctx, P, { side: K.off, lamps: [[1.5, 3.1, -2], [5, 6.6, -2], [9, 10.6, -2], [1.5, 3.1, -6.6], [5, 6.6, -6.6], [9, 10.6, -6.6], [-3.6, -2, 1.8]] });
  // the band of washed concrete round the corner with its red rim, joints every 5 m
  for (const [Q, a, b] of [[F, -0.05, L + 0.14], [S, 0, M], [E, 0, 4.25]]) {
    B.F = Q; box(B, Q, a, b, lo, hi - 0.1, -0.22, 0.14, K.conc, near ? 'fblrd' : 'fbd'); box(B, Q, a - 0.02, b + 0.02, hi - 0.1, hi, -0.24, 0.18, K.rim, near ? 'fbtlr' : 'ft');
    if (near) for (let u = a + 5; u < b - 1; u += 5) plane(B, Q, u - 0.012, u + 0.012, lo, hi - 0.1, 0.145, K.concD);
  } B.F = F;
  pillarsOf(ctx, P, (_, __, u, c, r, y0, y1, i) => { box(B, F, u - r, u + r, y0, y1, c - r, c + r, K.white, 'fblr'); if (i < 4 && near) { box(B, F, u + r - 0.02, u + r + 0.012, y0, y1, c - r - 0.01, c + r + 0.012, i === 3 ? K.white : K.yellow, 'fbr'); box(B, F, u + r - 0.14, u + r + 0.012, y0, y1, c + r, c + r + 0.012, K.yellow, 'f'); } });
  // boards over the two lanes in
  for (const [text, a, b] of [['TICKETS', 1.0, 2.75], ['ABONNES', 4.2, 5.85]]) { B.F = S; box(B, S, a, b, lo + 0.12, lo + 0.6, 0.14, 0.18, K.white, near ? 'flrtd' : 'f'); if (near) centred(B, S, text, (a + b) / 2, lo + 0.25, 0.23, 0.187, K.black, 0.15); }
  if (near) for (const [a, b] of [[0.75, 3.2], [3.75, 6.6]]) { stripes(ctx, S, [a, -0.1], [b, -0.1], lo - 0.3, lo - 0.04, 0.05, 0.35); for (let u = a + 0.45; u < b - 0.2; u += 0.42) limit(B, S, u, lo - 0.17, 0.115, -0.07); }
  B.F = F; if (!near) return;
  const y = P.floor(...P.corner), [i0, i1, ic] = P.island; // kerb along the drive, island between the lanes with its ticket columns, bars up
  stripes(ctx, F, [0.6, 0.16], [12.4, 0.16], y - 0.1, P.floor(11, 0) + 0.12, 0.26, 1, 'fbt', P.floor(0.6, 0) - 0.1); stripes(ctx, F, [i0, ic], [i1, ic], y - 0.1, y + 0.18, 0.4, 0.8, 'fbt');
  stripes(ctx, S, [7.4, 0.1], [9.3, 0.1], y - 0.1, y + 0.36, 0.26, 0.95, 'fbt');
  for (const u of [12.4, 13.5]) ticket(ctx, F, u, ic, y + 0.18, u > 13 ? K.blue : K.red); post(ctx, F, 11.7, ic, y + 0.18, y + 1.05, K.red, 0.1); for (const s of [1, -1]) stripes(ctx, F, [11.7, ic + s * 0.16], [11.7, ic + s * 0.75], y + 1.1, y + 1.2, 0.06, 0.3);
  { const [u, c, r] = P.pillars[0], q = u + r + 0.02; const Q = subFrame(F, q, c + r, 0, -1); B.F = Q; for (const [G, w] of [[Q, r]]) { plane(B, G, w - 0.3, w + 0.3, y + 1.45, y + 1.9, 0.01, K.orange); write(B, G, 'ENTREE PIETONS', w, y + 1.72, 0.075, 0.02, K.black, 0.013, true); write(B, G, 'CAISSE', w, y + 1.52, 0.1, 0.02, K.black, 0.016, true); } light(ctx, Q, r + 0.18, y + 2.05, 0.02); B.F = F; plane(B, F, u - 0.3, u + 0.2, y + 1.45, y + 1.9, c + r + 0.02, K.orange); write(B, F, 'CAISSE', u - 0.05, y + 1.6, 0.11, c + r + 0.03, K.black, 0.018, true); }
  B.F = S; light(ctx, S, 7.5, y + 2.0, 0.05); B.F = F; // no way in at the way out
  { const Q = E; B.F = Q; noEntry(B, Q, 3.75, y + 2.05, 0.24, 0.17); limit(B, Q, 2.1, lo + 0.62, 0.24, 0.16, '10'); B.F = F; }
}

function hopitaux(ctx, P) {
  const { B, F, near } = ctx, U = P.upper, S = subFrame(F, ...P.corner, P.end[0] - P.corner[0], P.end[1] - P.corner[1]), L = P.corner[0], M = Math.hypot(P.end[0] - L, P.end[1]), y = P.floor(3, 0);
  { const p = (u, c, e) => F(u + 0.7 * e, P.floor(u, c) + 0.02, c + 0.71 * e), [a, b] = [P.corner, P.end]; B.oquad(p(...a, 0.6), p(...b, 0.6), p(...b, 0), p(...a, 0), K.floor, [0, 1, 0]); }   // where the step of the grid is cut away before the front
  for (const [p, q] of [[[-0.75, 2.4], [-1.3, 0.4]], [[-1.3, 0.4], [-0.3, -1.1]]]) B.oquad(F(p[0], 578.8, p[1]), F(q[0], 578.8, q[1]), F(q[0], 583, q[1]), F(p[0], 583, p[1]), K.stone, F.dir(1, 0, 0));   // the foot of the old wall beside it, where the heap before it is cut away
  hall(ctx, P, { side: K.off, lamps: [[0.8, 2.3, -1.9, K.warmLamp], [3.6, 5.1, -1.9, K.warmLamp], [6.3, 7.8, -2.6, K.warmLamp], [0.8, 2.3, -4.5, K.warmLamp], [3.8, 5.3, -4.5, K.warmLamp], [7, 8.5, -4.6, K.warmLamp]] });
  // lower band with the letters, upper band under the deck, both of brown render; the deck's strip behind it
  for (const [Q, a, b] of [[F, -0.3, L], [S, 0, M + 0.35]]) { B.F = Q; for (const [y0, y1] of [[P.soffit, U.sill], [U.ceil, P.top]]) box(B, Q, a, b, y0, y1, -0.25, 0.2, K.warm, near ? 'fblrtd' : 'fbtd'); }
  B.F = F; const up = [[-0.3, 0], [L, 0], [10.4, -3.45], [10.4, U.deep], [-0.3, U.deep]], T = earcut(up.flat()); for (const [h, col, d] of [[U.floor, K.floor, 1], [U.ceil, K.beam, -1], [U.roof, K.floor, 1]]) for (let i = 0; i < T.length; i += 3) B.otri(...[0, 1, 2].map((k) => { const [u, c] = up[T[i + k]]; return F(u, h, h === U.roof ? Math.max(c, -1.7 - (u > 8 ? 2.6 : 0)) : c); }), col, [0, d, 0]);
  plane(B, F, -0.3, 10.4, U.floor, U.ceil, U.deep, K.dark); for (const [u, d] of [[-0.3, 1], [10.4, -1]]) B.oquad(F(u, U.floor, U.deep), F(u, U.floor, u < 0 ? 0 : -3.45), F(u, U.ceil, u < 0 ? 0 : -3.45), F(u, U.ceil, U.deep), K.warmD, F.dir(d, 0, 0));
  pillarsOf(ctx, P, (_, __, u, c, r, y0, y1, i) => { box(B, F, u - r, u + r, y0, y1, c - r, c + r, K.white, 'fblr'); if (i < 4) box(B, F, u - r, u + r, U.floor, U.ceil, c - r, c + r, K.white, 'fblr'); });
  // letters: blue (their pale sides are left out: at this size they closed the gaps), the mark before them
  { const w = letters(B, F, 'PARKING DES HOPITAUX', 0, 0, 0.36, 0, null, 0.2, false), k = (6.6 - 1.75) / w, o = F(1.75, 0, 0), Q = makeFrame([o[0], o[2]], [F.t[0] * k, F.t[1] * k], F.n); B.F = Q; letters(B, Q, 'PARKING DES HOPITAUX', 0, 582.06, 0.36, 0.23, K.skyL, 0.2); }
  B.F = F; box(B, F, 1.0, 1.6, 581.92, 582.55, 0.2, 0.25, K.sky, near ? 'flrtd' : 'f'); if (near) { for (const u of [1.1, 1.4]) plane(B, F, u, u + 0.1, 581.98, 582.32, 0.256, K.white); plane(B, F, 1.1, 1.5, 582.1, 582.18, 0.257, K.white); centred(B, F, 'P', 1.2, 582.36, 0.14, 0.256, K.white, 0.18); centred(B, F, 'I', 1.45, 582.36, 0.14, 0.256, K.white, 0.18); }
  B.F = S; if (near) { centred(B, S, 'ENTREE', 1.35, 582.14, 0.3, 0.215, K.white, 0.2); planeFan(B, S, [[1.05, 582.06], [1.35, 581.84], [1.65, 582.06]], 0.22, K.white); }
  // railing on the parapet
  for (const [Q, b] of [[F, L], [S, M]]) { B.F = Q; box(B, Q, 0, b, P.top + 0.42, P.top + 0.48, -0.05, 0.01, K.rail, near ? 'fbtd' : 'f'); for (let u = 0.15; u < b; u += near ? 1.7 : 3.4) box(B, Q, u - 0.025, u + 0.025, P.top, P.top + 0.42, -0.045, 0.005, K.rail, near ? 'fblr' : 'f'); } B.F = F;
  if (!near) { stripes(ctx, F, [0.4, P.arms[0]], [5.2, P.arms[0]], y + 0.9, y + 1, 0.06, 0.8, 'f'); return; }
  // bars with the height over the way in, the two arms of the lanes out, their islands
  stripes(ctx, F, [5.8, 0.12], [6.85, 0.12], 581.5, 581.75, 0.05, 0.3); for (let u = 6.02; u < 6.8; u += 0.28) limit(B, F, u, 581.625, 0.1, 0.15); B.F = S; stripes(ctx, S, [0.25, 0.12], [1.5, 0.12], 581.52, 581.76, 0.05, 0.3); stripes(ctx, S, [2.0, 0.12], [4.3, 0.12], 581.52, 581.76, 0.05, 0.3); for (let u = 0.5; u < 1.4; u += 0.3) limit(B, S, u, 581.64, 0.1, 0.15); limit(B, S, 2.6, 581.64, 0.1, 0.15, '1.9'); B.F = F;
  const [c, p, q] = P.arms; box(B, F, 2.85, 3.15, y, y + 1.15, c - 0.45, c + 0.2, K.greyD, 'fblrt'); for (const [a, b] of [p, q]) stripes(ctx, F, [a, c], [b, c], y + 0.9, y + 1.0, 0.06, 0.45);
  stripes(ctx, F, [3.0, 1.15], [3.0, -3.4], y - 0.1, y + 0.13, 0.36, 0.7, 'fbt'); stripes(ctx, F, [5.5, 0.6], [5.5, -3.4], y, y + 0.26, 0.36, 0.7, 'fbt'); for (const e of [0.95, -2.8]) for (let i = 0; i < 4; i++) box(B, F, 2.94, 3.06, y + 0.13 + i * 0.2, y + 0.33 + i * 0.2, e - 0.06, e + 0.06, i % 2 ? K.white : K.red, 'fblrt');
  post(ctx, F, 3.3, 0.75, y, y + 1.0); noEntry(B, F, 3.3, y + 1.22, 0.27, 0.8); light(ctx, F, 5.72, y + 1.35, -0.05); { const [u, k, r] = P.pillars[2]; arrow(B, F, u, y + 1.55, 0.2, k + r + 0.02, -1); } ticket(ctx, F, 5.5, -2.6, y + 0.2, K.greyD);
  // arrows on the ground: one out, one in
  for (const [u, k, s] of [[1.6, 0.3, 1], [6.9, -1.6, -1]]) { const h = P.floor(u, k) + 0.032, up = [0, 1, 0]; B.oquad(F(u - 0.07, h, k), F(u + 0.07, h, k), F(u + 0.07, h, k + s * 1.2), F(u - 0.07, h, k + s * 1.2), K.white, up); B.otri(F(u - 0.24, h, k + s * 1.2), F(u + 0.24, h, k + s * 1.2), F(u, h, k + s * 1.9), K.white, up); }
}

function chauderon(ctx, P) {
  const { B, F, near } = ctx, c = P.front, [a, b] = [0.95, 12.25], G = P.planter, y = P.floor(), [p0, p1] = [7.73, 8.27];
  hall(ctx, P, { side: K.white, lamps: [[1.5, 3, -2.6], [4.6, 6.1, -2.6], [9.2, 10.7, -2.6], [1.5, 3, -5.2], [4.6, 6.1, -5.2], [9.2, 10.7, -5.2], [1.5, 3, -8], [4.6, 6.1, -8], [9.2, 10.7, -8]] });
  // the planter over it: rough concrete, its underside in two flat vaults; the ledge back to the terrace
  box(B, F, 0.1, 12.45, G.soffit + 0.75, P.top, c - 1.4, G.c, K.concD, near ? 'flrt' : 'ft'); for (const [u0, u1] of [[0.1, a], [p0, p1], [b - 0.1, 12.45]]) box(B, F, u0, u1, G.soffit, G.soffit + 0.75, c, G.c, K.concD, near ? 'flrd' : 'f');
  for (const [u0, u1] of [[a, p0], [p1, b - 0.1]]) { const n = near ? 12 : 3, h = (i) => G.soffit + 0.72 * Math.sin((Math.PI * i) / n) ** 0.7; for (let i = 0; i < n; i++) { const [p, q] = [i, i + 1].map((k) => u0 + ((u1 - u0) * k) / n), [e, f] = [h(i), h(i + 1)]; B.oquad(F(p, e, G.c), F(q, f, G.c), F(q, G.soffit + 0.75, G.c), F(p, G.soffit + 0.75, G.c), K.concD, F.dir(0, 0, 1)); B.oquad(F(p, G.soffit, c), F(q, G.soffit, c), F(q, f, G.c), F(p, e, G.c), scale(K.concD, 0.8), F.dir(0, -1, 0)); } }
  // windows of the storey between, curtains drawn; the board, the dark band under it
  B.use('glass'); plane(B, F, a, b, 486.8, 488.66, c - 0.1, rgb('#4a4a42')); B.use('paint'); box(B, F, a, b, 488.6, G.soffit + 0.02, c - 0.15, c, K.off, 'fd'); box(B, F, a, b, 486.68, 486.82, c - 0.15, c + 0.05, K.off, 'ft');
  if (near) { for (const [u0, u1, n] of [[a, p0, 5], [p1, b, 3]]) for (let i = 0; i <= n; i++) { const u = u0 + ((u1 - u0) * i) / n; box(B, F, Math.max(a, u - 0.05), Math.min(b, u + 0.05), 486.82, 488.6, c - 0.1, c, K.off, 'flr'); if (i < n && (i + n) % 4) plane(B, F, u + 0.12, u + (u1 - u0) / n - 0.12, 487.25 + (i % 2) * 0.35, 488.58, c - 0.09, K.curtain); } }
  for (const [u0, u1] of [[a, p0], [p1, b]]) { box(B, F, u0, u1, 485.6, 486.68, c - 0.15, c + 0.1, K.blue, near ? 'flrtd' : 'f'); box(B, F, u0 + 0.12, u1 - 0.1, P.soffit, 485.6, c - 0.12, c, K.navy, near ? 'fbd' : 'f'); }
  for (const [u, r, y0, y1, col] of [[8, 0.27, y - 0.1, 485.7, K.white], [8, 0.27, 485.7, G.soffit + 0.1, K.conc]]) box(B, F, u - r, u + r, y0, y1, c - 0.35, c + 0.2, col, 'fblr'); box(B, F, 8 - 0.22, 8.22, y, P.ceil, -5.8, -5.4, K.white, 'fblr');
  for (const [u0, u1, col] of [[0.1, a, K.conc], [b, 12.6, K.conc]]) box(B, F, u0, u1, y - 0.3, G.soffit + 0.1, c - 0.3, c + 0.15, col, 'flr'); plane(B, F, 0.35, a, y, 485.5, c + 0.16, K.white);
  for (let i = 0; i < (near ? 26 : 3); i++) { const u = 0.5 + (11.7 * (i + 0.5)) / (near ? 26 : 3), h = 0.16 + 0.3 * Math.abs(Math.sin(i * 2.4)), w = near ? 0.34 : 2; planeFan(B, F, [[u - w, P.top - 0.12], [u + w, P.top - 0.1], [u + w * 0.6, P.top + h], [u - w * 0.5, P.top + h * 0.8]], G.c - 0.08 + 0.05 * (i % 3), scale(K.leaf, 0.8 + 0.12 * (i % 4))); } // green over the edge
  // the words
  const f = c + 0.107; if (near) for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { const k = (i * 7 + j * 5) % 4; if (k) plane(B, F, 5.0 + i * 0.29, 5.29 + i * 0.29, 485.62 + j * 0.35, 485.97 + j * 0.35, c + 0.104, [0, K.blueD, K.blueL, scale(K.blueL, 0.8)][k]); }
  write(B, F, 'Parking', 1.55, 486.24, 0.33, f, K.white, 0.055); write(B, F, 'de Chauderon', 1.55, 485.72, 0.33, f, K.white, 0.055);
  plane(B, F, 6.75, 7.6, 485.66, 486.62, f, K.blueL); write(B, F, 'P', 7.03, 485.75, 0.46, f + 0.006, K.white, 0.1); for (const s of [-1, 1]) B.oquad(F(7.17, 486.42, f + 0.008), F(7.17 + s * 0.4, 486.26, f + 0.008), F(7.17 + s * 0.4, 486.34, f + 0.008), F(7.17, 486.52, f + 0.008), K.white, F.dir(0, 0, 1));
  for (const [text, u, h] of near ? [['Sortie', 2.55, 0.2], ['Sortie', 6.2, 0.2], ['Entrée', 9.4, 0.27]] : []) write(B, F, text, u, 485.12, h, c + 0.012, K.white, h * 0.16, true);
  if (!near) { stripes(ctx, F, [1.6, P.arms[0]], [7.7, P.arms[0]], y + 0.95, y + 1.05, 0.06, 1.1, 'f'); return; }
  for (const [i, w] of ['20', '2.05', '2.1', '', ''].entries()) limit(B, F, 8.95 + i * 0.6, 486.02, 0.21, f, w); box(B, F, 10.5, 11.35, 485.02, 485.34, c, c + 0.03, K.steel, 'flrtd'); B.use('neon'); centred(B, F, 'LIBRE', 10.92, 485.1, 0.15, c + 0.036, K.green, 0.16); B.use('paint');
  stripes(ctx, F, [8.4, c - 0.2], [11.6, c - 0.2], P.soffit - 0.16, P.soffit - 0.02, 0.05, 0.4);
  // islands, ticket columns, arms of the two ways out; signs beside the way in
  const [ac, p, q] = P.arms, island = (u, c0, c1, w) => { box(B, F, u - w, u + w, y - 0.1, y + 0.15, c0, c1, K.white, 'fblr'); B.oquad(F(u - w + 0.08, y + 0.151, c0), F(u + w - 0.08, y + 0.151, c0), F(u + w - 0.08, y + 0.151, c1 - 0.08), F(u - w + 0.08, y + 0.151, c1 - 0.08), K.floor, [0, 1, 0]); box(B, F, u - w, u + w, y + 0.14, y + 0.15, c0, c1, K.white, 't'); };
  island(4.0, -4.6, 0.9, 0.3); island(8.0, -4.2, 1.1, 0.34); island(10.95, -4.4, -0.2, 0.28); for (const [u, e] of [[4.0, 0.2], [4.0, -2.1], [7.95, -2.1], [8.05, -3.4]]) ticket(ctx, F, u, e, y + 0.15);
  for (const [k, l] of [p, q]) stripes(ctx, F, [k, ac], [l, ac], y + 0.95, y + 1.05, 0.06, 0.45); noEntry(B, F, 4.4, y + 1.6, 0.18, -2.4); post(ctx, F, 4.4, -2.45, y + 0.1, y + 1.5);
  post(ctx, F, 10.95, -0.5, y + 0.15, y + 1.0); limit(B, F, 10.95, y + 1.22, 0.24, -0.46, 'GPL'); post(ctx, F, 10.8, -2.4, y + 0.15, y + 1.3); noEntry(B, F, 10.8, y + 1.4, 0.16, -2.36); for (const h of [0.55, 1.0]) box(B, F, 10.93, 10.97, y + h, y + h + 0.04, -4.2, -0.6, K.steel, 'lrt');
  for (let i = 0; i < 16; i++) B.oquad(F(b - 0.012, y + 0.25, -1.6 - i * 0.12), F(b - 0.012, y + 0.25, -1.66 - i * 0.12), F(b - 0.012, y + 1.25, -1.66 - i * 0.12), F(b - 0.012, y + 1.25, -1.6 - i * 0.12), K.greyD, F.dir(-1, 0, 0));
}

function rotillon(ctx, P) {
  const { B, F, near } = ctx, [a, b, lo, hi] = P.board, [u0, u1] = [P.ring[0][0], P.ring[1][0]], y = P.floor(4.5, 0);
  hall(ctx, P, { side: K.grey, lamps: [[1.4, 3, -2.2], [4.2, 5.8, -2.2], [6.8, 8.2, -2.2], [1.4, 3, -7], [4.2, 5.8, -7], [6.8, 8.2, -7]] });
  pillarsOf(ctx, P, (_, __, u, c, r, y0, y1) => box(B, F, u - r, u + r, y0, y1, c - r, c + r, K.white, 'fblr'));
  // the slab over the mouth with the long blue board on its edge
  box(B, F, a, b, P.soffit, P.top, -0.4, 0.22, K.grey, near ? 'flrtd' : 'ftd'); box(B, F, a, b, lo, hi, 0.22, 0.34, K.blue, near ? 'fblrtd' : 'fd');
  { const h = 0.3, w = textWidth('parking rôtillon', h); write(B, F, 'parking rôtillon', (a + b) / 2 - w / 2, lo + 0.2, h, 0.347, K.white, 0.045); } if (near) for (const [u, s] of [[a + 0.1, 0], [b - 0.65, 0]]) pSign(B, F, u, u + 0.55, lo + 0.06, hi - 0.06, 0.346 + s);
  // the jambs, so that no gap stays between hall and houses
  for (const [p, q, f] of [[u0 - 0.3, u0, 'fr'], [u1, u1 + 0.3, 'fl']]) box(B, F, p, q, y - 0.5, P.ceil, -0.35, 0.03, K.grey, f);
  if (!near) { box(B, F, P.mast[0] - 0.05, P.mast[0] + 0.05, y - 0.4, y + 3.9, P.mast[1] - 0.05, P.mast[1] + 0.05, K.steel, 'fblr'); box(B, F, P.mast[0] - 0.95, P.mast[0] - 0.05, y + 2.6, y + 3.85, P.mast[1] - 0.06, P.mast[1] + 0.06, K.blue, 'fb'); return; }
  stripes(ctx, F, [5.2, 0.12], [8.1, 0.12], lo - 0.24, lo - 0.02, 0.05, 0.42); for (let u = 5.6; u < 7.9; u += 0.42) limit(B, F, u, lo - 0.13, 0.1, 0.15); box(B, F, 1.3, 2.6, lo - 0.2, lo - 0.02, 0.05, 0.12, K.red, 'fblrd');
  // low wall along the left lane, kerbs in red and white, the two round signs on their post, ticket column with its arm up
  box(B, F, 1.35, 1.55, y - 0.3, y + 1.05, -9.5, -0.9, K.grey, 'fblrt'); stripes(ctx, F, [1.75, -0.6], [1.75, -9.5], y, y + 0.16, 0.26, 0.9, 'fbt', P.floor(1.7, -6)); stripes(ctx, F, [8.3, -0.3], [8.3, -9.5], y - 0.05, y + 0.14, 0.26, 0.9, 'fbt', P.floor(8.3, -6));
  post(ctx, F, 1.75, 0.0, y, y + 1.9); limit(B, F, 1.75, y + 1.62, 0.22, 0.05, '2.0'); arrow(B, F, 1.75, y + 1.12, 0.2, 0.05, 1);
  { const h = P.floor(7.6, -5.6); ticket(ctx, F, 7.6, -5.6, h); for (let i = 0; i < 4; i++) box(B, F, 7.37, 7.43, h + 0.95 + i * 0.25, h + 1.2 + i * 0.25, -5.98, -5.92, i % 2 ? K.white : K.red, 'fblrt'); }
  // the tall sign at the kerb, across the street, read from both sides
  const [m, k] = P.mast, g = y - 0.4; box(B, F, m - 0.06, m + 0.06, g, g + 4.3, k - 0.06, k + 0.06, K.steel, 'fblrt'); for (const s of [1, -1]) { const o = F(m - 0.06, 0, k + s * 0.07), Q = makeFrame([o[0], o[2]], [F.t[0] * s, F.t[1] * s], [F.n[0] * s, F.n[1] * s]), z = s > 0 ? -0.95 : 0; B.F = Q; box(B, Q, z, z + 0.95, g + 2.75, g + 4.2, -0.07, 0, K.blue, 'flrtd'); write(B, Q, 'P', z + 0.12, g + 3.5, 0.52, 0.007, K.white, 0.1); box(B, Q, z + 0.1, z + 0.85, g + 3.12, g + 3.4, 0, 0.004, K.black, 'f'); B.use('neon'); centred(B, Q, 'LIBRE', z + 0.475, g + 3.18, 0.16, 0.01, K.green, 0.15); B.use('paint'); write(B, Q, 'parking rôtillon', z + 0.475, g + 2.88, 0.09, 0.007, K.white, 0.014, true); } B.F = F;
}

function centre(ctx, P) {
  const { B, F, near } = ctx, [a, b] = [P.ring[0][0], P.inner], [e, f] = [0.04, 5.12], R = P.ramp, [g, gy] = P.gantry, up = [0, 1, 0];
  hall(ctx, P, { side: K.off, lamps: [-1.4, -3.2, -4.8, -6.6].map((c) => [1.1, 4, c, K.warmLamp]) });
  // the square over the hall, up to the wall over the mouth, and beside the parapet: the grid sags there
  for (const [u0, u1, c0, c1] of [[-0.3, 5.7, -4.7, 0], [f, 5.7, 0, 7]]) B.oquad(F(u0, P.square, c1), F(u1, P.square, c1), F(u1, P.square, c0), F(u0, P.square, c0), K.floor, up);
  box(B, F, e, f, P.soffit, P.top, -0.3, 0, K.pale, near ? 'fbtd' : 'fbt'); for (const [u0, u1] of [[e, a], [b, f]]) box(B, F, u0, u1, 476.6, P.top, 0, R, K.pale, near ? 'flrt' : 'flrt');
  // handrail of steel tube round all three sides
  for (const u of [(e + a) / 2, (b + f) / 2]) { box(B, F, u - 0.055, u + 0.055, P.top + 0.1, P.top + 0.21, -0.2, R - 0.2, K.steel, near ? 'fblrtd' : 'lrt'); if (near) for (let c = 0; c < R; c += 2) post(ctx, F, u, c, P.top, P.top + 0.1, K.steel, 0.025); }
  box(B, F, (e + a) / 2, (b + f) / 2, P.top + 0.1, P.top + 0.21, -0.25, -0.14, K.steel, near ? 'fbtd' : 'ft');
  // the gantry: two leaning tubes, a third across them, the board, the white bar with the limits under it
  for (const u of [(e + a) / 2, (b + f) / 2]) { const q = 0.085, p = (s, y, c) => F(u + s * q, y, c), [c0, y0, c1] = [g - 1.1, P.top - 0.1, g]; for (const s of [-1, 1]) B.oquad(p(s, y0, c0 - q), p(s, y0, c0 + q), p(s, gy, c1 + q), p(s, gy, c1 - q), K.steel, F.dir(s, 0, 0)); for (const s of [-1, 1]) B.oquad(p(-1, y0, c0 + s * q), p(1, y0, c0 + s * q), p(1, gy, c1 + s * q), p(-1, gy, c1 + s * q), K.steel, F.dir(0, 0, s)); }
  box(B, F, 0.12, 5.02, gy - 0.1, gy + 0.07, g - 0.085, g + 0.085, K.steel, 'fblrtd');
  const [u0, u1, c] = [0.95, 4.35, g + 0.15]; box(B, F, u0, u1, gy - 0.44, gy + 0.05, g + 0.085, c, K.blue, near ? 'fblrtd' : 'fb'); box(B, F, u0, u1, gy - 0.74, gy - 0.44, g + 0.085, c, K.white, near ? 'fblrd' : 'fb');
  centred(B, F, 'PARKING DU CENTRE', 2.95, gy - 0.29, 0.17, c + 0.007, K.white, 0.17); pSign(B, F, u0 + 0.04, u0 + 0.46, gy - 0.42, gy + 0.03, c + 0.004);
  if (!near) return;
  for (const [i, w] of ['', '10', '2.0', '', '', ''].entries()) limit(B, F, 1.55 + i * 0.44, gy - 0.59, 0.12, c + 0.005, w);
  for (const s of [0, 1]) for (let i = 0; i < 2; i++) { const p = s ? u1 - 0.32 + i * 0.16 : u0 + 0.02 + i * 0.16; B.oquad(F(p, gy - 0.73, c + 0.005), F(p + 0.08, gy - 0.73, c + 0.005), F(p + 0.14, gy - 0.45, c + 0.005), F(p + 0.06, gy - 0.45, c + 0.005), K.red, F.dir(0, 0, 1)); }
  plane(B, F, 2.3, 2.84, 479.52, 480.06, 0.02, K.blue); limit(B, F, 2.57, 479.79, 0.22, 0.026, '10');
}

/** A sign with the P in its house, a name under it and the lamp LIBRE: u0..u1, y0..y1. */
const board = ({ B }, F, u0, u1, y0, y1, c, name, h = 0.16) => { box(B, F, u0, u1, y0, y1, c - 0.12, c, K.white, 'fblrtd'); const w = u1 - u0; pSign(B, F, u0 + 0.06, u1 - 0.06, y0 + 0.52 * (y1 - y0) - 0.1, y1 - 0.06, c + 0.004); write(B, F, name, u0 + w / 2, y0 + 0.3 * (y1 - y0) - 0.02, h, c + 0.006, K.black, h * 0.13, true); box(B, F, u0 + 0.12, u1 - 0.12, y0 + 0.05, y0 + 0.25 * (y1 - y0) - 0.02, c, c + 0.004, K.black, 'f'); B.use('neon'); centred(B, F, 'LIBRE', u0 + w / 2, y0 + 0.08, 0.13, c + 0.01, K.green, 0.15); B.use('paint'); };
const kerb = (ctx, F, u, c0, c1, y, w = 0.15) => { box(ctx.B, F, u - w, u + w, y - 0.1, y + 0.15, c0, c1, K.white, 'fblr'); box(ctx.B, F, u - w, u + w, y + 0.14, y + 0.15, c0, c1, K.pale, 't'); };
const bollard = ({ B }, F, u, c, y) => { for (let i = 0; i < 4; i++) box(B, F, u - 0.05, u + 0.05, y + i * 0.2, y + (i + 1) * 0.2, c - 0.05, c + 0.05, i % 2 ? K.white : K.red, i === 3 ? 'fblrt' : 'fblr'); };

function borde(ctx, P) {
  const { B, F, near } = ctx, y = P.floor(), lo = P.soffit, hi = P.top, L = 7.4, d = -3;
  hall(ctx, P, { side: K.concD });
  // band of washed concrete with its joints and a rim, the edge of the park behind it, posts at both ends
  box(B, F, -0.15, L, lo, hi - 0.35, -0.35, 0, K.washed, near ? 'flrd' : 'fld'); box(B, F, -0.2, L + 0.05, hi - 0.35, hi, -0.5, 0.12, K.washedD, near ? 'flrtd' : 'ft'); box(B, F, -0.15, L, hi - 0.25, hi - 0.1, -3.4, -0.4, K.pale, 't');
  for (const [a, b] of [[-0.25, 0.15], [7.0, 7.4]]) box(B, F, a, b, y - 0.3, lo, -3.1, 0, K.washed, 'flr');
  // beam with the boards 3 m inside, the ceiling lower behind it
  box(B, F, 0.15, 7, P.inner, P.ceil, d - 0.2, d, K.greyD, 'fd'); B.oquad(F(0.15, P.inner, d), F(7, P.inner, d), F(7, P.inner, -10), F(0.15, P.inner, -10), K.beam, [0, -1, 0]);
  box(B, F, 3.7, 4.1, y - 0.1, P.inner, -3.3, -2.9, K.yellow, 'fblr');
  stripes(ctx, F, [4.2, d + 0.12], [6.9, d + 0.12], P.inner - 0.3, P.inner - 0.08, 0.05, 0.4, near ? 'fbtd' : 'f'); box(B, F, 0.4, 3.4, P.inner + 0.25, P.inner + 1.5, d, d + 0.06, K.off, 'f'); write(B, F, 'PARKING', 1.9, P.inner + 0.98, 0.34, d + 0.07, K.royal, 0.055, true); write(B, F, 'DE LA BORDE', 1.9, P.inner + 0.45, 0.3, d + 0.07, K.royal, 0.048, true);
  if (!near) return;
  for (let u = 1.2; u < L; u += 1.2) plane(B, F, u - 0.015, u + 0.015, lo, hi - 0.35, 0.006, K.washedD); plane(B, F, -0.15, L, lo + 2.1, lo + 2.14, 0.006, K.washedD);
  board(ctx, F, 5.4, 6.85, P.inner + 0.15, P.inner + 1.75, d + 0.14, 'La Borde', 0.17); for (const [i, w] of ['2.0', '10', ''].entries()) limit(B, F, 4.75, P.inner + 1.5 - i * 0.5, 0.2, d + 0.05, w);
  for (const c of [-4.4, -6.6, -8.8]) for (const [a, b] of [[1, 2.8], [4.8, 6.5]]) neonLine(ctx, F, a, b, P.inner, c, K.warmLamp); for (const c of [-1, -2.2]) neonLine(ctx, F, 4.7, 6.4, P.ceil, c);
  const [iu, c0, c1] = P.isle; kerb(ctx, F, iu, c0 - 2.2, c1, y, 0.22); ticket(ctx, F, iu, -1.2, y + 0.15); post(ctx, F, iu, 0.35, y + 0.15, y + 1.25); arrow(B, F, iu, y + 1.42, 0.2, 0.4, 1); light(ctx, F, 6.95, y + 2.1, 0.02);
}

function navigation(ctx, P) {
  const { B, F, near } = ctx, [lo, hi, L] = [P.soffit, P.top, 9.35], g = (u) => P.floor(u, 0), py = P.pergola;
  hall(ctx, P, { side: K.pale });
  box(B, F, -0.9, L, lo, hi, -0.3, 0, K.conc, near ? 'fblrtd' : 'ftd'); box(B, F, -0.9, L, lo, lo + 0.25, -2.7, -0.3, K.conc, 't'); // the band, and the top of the wall behind it
  for (const [a, b] of [[-0.9, 0.2], [8.7, L]]) box(B, F, a + 0.02, b + (a < 0 ? 0.02 : 0), g(b) - 0.5, lo, -2.5, 0, K.conc, 'flr');
  // the board
  const [u0, u1, y0, y1, c] = [2.05, 8.1, lo + 0.3, hi - 0.2, 0.1]; box(B, F, u0, u1, y0, y1, 0, c, K.white, near ? 'flrtd' : 'f'); if (near) pSign(B, F, u0 + 0.05, u0 + 0.95, y0 + 0.05, y1 - 0.05, c + 0.004); else plane(B, F, u0 + 0.05, u0 + 0.95, y0 + 0.05, y1 - 0.05, c + 0.004, K.royal);
  const fit = (t, y, h, w) => { const k = Math.min(1, w / textWidth(t, h)); write(B, F, t, u0 + 1.0 + (u1 - u0 - 1.0) / 2, y, h * k, c + 0.006, K.navy, h * k * 0.15, true); };
  if (near) { fit('PARKING DE LA PLACE DE LA NAVIGATION', y0 + 0.52, 0.29, 4.8); fit('OUVERT 24H/24 - 7J/7', y0 + 0.13, 0.28, 4.8); } else fit('PARKING NAVIGATION', y0 + 0.3, 0.36, 4.8);
  // the pergola: posts of concrete, two beams, slats across them, vines
  const us = [-0.7, 2.35, 5.4, 8.6]; for (const u of us) for (const e of near ? [-0.2, -2.9] : [-0.2]) box(B, F, u - 0.16, u + 0.16, e < -1 ? 375.2 : hi, py - 0.15, e - 0.13, e + 0.13, K.conc, near ? 'fblr' : 'f');
  for (const e of [-0.2, -2.9]) box(B, F, -4.6, L, py - 0.17, py - 0.04, e - 0.06, e + 0.06, K.steel, near ? 'fbtd' : 'ft');
  if (!near) { B.oquad(F(-4.6, py, 0.15), F(L, py, 0.15), F(L, py, -3.4), F(-4.6, py, -3.4), scale(K.leaf, 0.9), [0, 1, 0]); return; }
  for (const u of [-4.3]) for (const e of [-0.2, -2.9]) box(B, F, u - 0.16, u + 0.16, 375, py - 0.15, e - 0.13, e + 0.13, K.conc, 'fblr');
  for (let e = 0.1; e > -3.4; e -= 0.29) box(B, F, -4.6, L, py - 0.04, py + 0.02, e - 0.03, e + 0.03, K.steel, 'fbtd');
  // vines: a mat of leaves over the slats, strands that hang down before the beam and at both ends
  const r = (i, k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); }, leaf = (u, y, e, s, n, col, a) => { const [x, z] = [Math.cos(a) * s, Math.sin(a) * s], p = (i, j) => (n[1] ? F(u + i, y, e + j) : F(u + i, y + j, e)); B.oquad(p(-x, -z), p(z * 0.7, -x * 0.7), p(x, z), p(-z * 0.7, x * 0.7), col, n); };
  for (let i = 0; i < 520; i++) leaf(-4.7 + 14.1 * r(i, 1), py + 0.04 + 0.22 * r(i, 3), 0.2 - 3.5 * r(i, 2), 0.14 + 0.2 * r(i, 4), [0, 1, 0], scale(K.leaf, 0.7 + 0.6 * r(i, 6)), 6.3 * r(i, 5));
  for (let i = 0; i < 95; i++) { const u = -4.6 + 13.9 * r(i, 11), n = 2 + Math.floor(5 * r(i, 12) ** 2); for (let k = 0; k < n; k++) leaf(u + 0.12 * (r(i, 20 + k) - 0.5), py + 0.12 - 0.13 * k, 0.13 + 0.06 * r(i, 13 + k), 0.09 + 0.05 * r(i, 30 + k), F.dir(0, 0, 1).map((v, m) => (m === 1 ? 0 : v)), scale(K.leaf, 0.65 + 0.6 * r(i, 40 + k)), 6.3 * r(i, 50 + k)); }
  for (const s of [0.6, 5.9]) for (let c = -0.6; c > -9.4; c -= 1.7) neonLine(ctx, F, s, s + 1.6, P.ceil, c, K.warmLamp);   // the two yellow rows of lamps
  stripes(ctx, F, [3.0, -0.35], [8.5, -0.35], lo - 0.2, lo - 0.05, 0.05, 0.45);
  for (const u of [3.15, 5.9]) { const p = (a, c) => F(u + a, P.floor(u + a, c) + 0.034, c); B.oquad(p(-0.06, 0.3), p(0.06, 0.3), p(0.06, -9.5), p(-0.06, -9.5), K.white, [0, 1, 0]); }
}

function valentin(ctx, P) {
  const { B, F, near } = ctx, [r0, r1, rc] = P.roof, lo = P.soffit, hi = P.top, y = (u) => P.floor(u, 0);
  hall(ctx, P, { side: K.white, lamps: [-1.8, -5.6].flatMap((c) => [[1.6, 3.2], [5.0, 6.6], [9.2, 10.8], [13.4, 15.0]].map(([a, b]) => [a, b, c])) });
  // the roof: white underside, blue edge on three sides, white beam over the pillars
  box(B, F, r0, r1, hi - 0.72, hi, -0.6, rc, K.azure, near ? 'flrt' : 'flt'); B.oquad(F(r0, hi - 0.72, rc), F(r1, hi - 0.72, rc), F(r1, hi - 0.72, -0.4), F(r0, hi - 0.72, -0.4), K.off, [0, -1, 0]); box(B, F, r0 + 0.2, r1 - 0.2, hi, hi + 0.01, -0.6, rc - 0.2, K.off, 't'); box(B, F, 0.05, 17.5, lo, hi - 0.72, -0.35, 0.2, K.white, 'fbd');
  for (const [i, [u, c, r]] of P.pillars.entries()) { const g = y(u); if (i > 2) { box(B, F, u - r, u + r, g - 0.1, P.ceil, c - r, c + r, i === 4 ? K.cream : K.white, 'fblr'); continue; } box(B, F, u - r, u + r, g - 0.3, g + 0.95, c - r, c + r, K.white, 'fblr'); box(B, F, u - r, u + r, g + 0.95, lo, c - r, c + r, K.royal, 'fblr'); }
  for (const [a, b] of [[-0.35, 0.1], [17.4, 17.9]]) box(B, F, a, b, y(b) - 0.4, lo + 0.1, -0.9, 0.1, K.off, 'flr');
  // boards on the edge, the sign on the roof
  for (const [a, b] of near ? [[1.9, 4.3], [8.5, 12.1], [15.3, 17.7]] : [[8.5, 12.1]]) { plane(B, F, a, b, hi - 0.64, hi - 0.1, rc + 0.015, K.white); const h = Math.min(0.27, (0.27 * (b - a - 0.2)) / textWidth('PARKING DU VALENTIN', 0.27)); write(B, F, 'PARKING DU VALENTIN', (a + b) / 2, hi - 0.37 - h / 2, h, rc + 0.022, K.royal, h * 0.16, true); }
  { const [a, b, c] = [5.6, 7.3, 1.2]; box(B, F, a - 0.02, a + 0.08, hi, hi + 2.75, c - 0.05, c + 0.05, K.royal, 'fblr'); box(B, F, a, b, hi + 0.85, hi + 2.7, c - 0.09, c + 0.09, K.royal, 'fblrtd'); box(B, F, a, b, hi + 0.3, hi + 0.78, c - 0.09, c + 0.09, K.royal, 'fblrtd');
    for (const s of near ? [1, -1] : [1]) { const o = F(s > 0 ? a : b, 0, c + s * 0.095), Q = makeFrame([o[0], o[2]], [F.t[0] * s, F.t[1] * s], [F.n[0] * s, F.n[1] * s]); B.F = Q; if (near) pSign(B, Q, 0.05, 1.65, hi + 0.9, hi + 2.65, 0.004); else write(B, Q, 'P', 0.45, hi + 1.0, 1.1, 0.004, K.white, 0.2); write(B, Q, 'VALENTIN', 0.85, hi + 0.42, 0.22, 0.006, K.white, 0.036, true); } B.F = F; }
  if (!near) return;
  limit(B, F, 17.1, y(17) + 2.2, 0.24, 0.31, '2.5'); limit(B, F, 17.1, y(17) + 1.62, 0.24, 0.31, 'GPL'); box(B, F, 7.0, 7.4, y(7) + 1.45, y(7) + 2.9, 0.25, 0.4, K.white, 'flrtd'); pSign(B, F, 7.02, 7.38, y(7) + 2.45, y(7) + 2.88, 0.405);
  // inside: board, blue cabin with the pay machines, the way up with its round white wall, tiled pier, hoops
  box(B, F, 3.2, 5.6, lo - 0.7, lo - 0.1, -1.6, -1.56, K.royal, 'fb'); centred(B, F, 'CAISSE', 4.4, lo - 0.52, 0.24, -1.55, K.white, 0.16);
  { const g = y(7), c = -8.95; box(B, F, 5.6, 9.2, g, g + 2.5, c, c + 0.35, K.royal, 'flrt'); for (const u of [6.0, 7.6]) { box(B, F, u, u + 0.9, g + 0.6, g + 1.9, c + 0.35, c + 0.7, K.red, 'flrtd'); plane(B, F, u + 0.08, u + 0.82, g + 1.62, g + 1.82, c + 0.71, K.white); plane(B, F, u + 0.15, u + 0.5, g + 1.2, g + 1.45, c + 0.71, K.greyD); } box(B, F, 5.75, 5.95, g + 1, g + 1.7, c + 0.35, c + 0.37, K.white, 'f'); noEntry(B, F, 9.7, g + 2.3, 0.24, c + 0.1);
    for (let i = 0; i < 9; i++) box(B, F, 10.1, 11.4, g + 0.25 + i * 0.18, g + 0.43 + i * 0.18, c - 0.02 + (9 - i) * -0.0, c + 0.9 - i * 0.1, K.concD, 'ft'); for (const u of [10.0, 11.42]) box(B, F, u, u + 0.08, g, g + 2.6, c, c + 0.95, K.white, 'flrt'); plane(B, F, 0.15, 5.6, y(0.2) - 0.2, P.ceil, c + 0.03, K.white); plane(B, F, 1.2, 4.6, g + 0.75, g + 2.2, c + 0.05, K.navy); }
  { const [u, c] = P.pillars[4], g = y(u); for (const s of [-0.23, 0.17]) box(B, F, u + s, u + s + 0.06, g, g + 2.4, c + 0.2, c + 0.235, K.royal, 'f'); plane(B, F, u - 0.14, u + 0.14, g + 1, g + 1.7, c + 0.236, K.white); }
  for (const [u, c] of [[2.6, -0.4], [4.4, -0.4], [9.0, -0.5], [14.2, -0.5]]) bollard(ctx, F, u, c, y(u)); for (const [a, b] of [[4.9, 6.2], [15.0, 16.2]]) { const g = y(a), c = -1.4; for (const u of [a, b]) post(ctx, F, u, c, g, g + 0.75, K.royal, 0.04); box(B, F, a, b, g + 0.7, g + 0.78, c - 0.04, c + 0.04, K.royal, 'fbtd'); }
  stripes(ctx, F, [9.6, -5], [13.2, -5], lo - 0.35, lo - 0.12, 0.05, 0.4);
}

function centreOuest(ctx, P) {
  const { B, F, near } = ctx, R = P.ring, [lo, hi] = [P.soffit, P.top], up = [0, 1, 0];
  hall(ctx, P, { side: K.off, lamps: [-4.4, -6.2, -8, -9.8].map((c) => [1.3, 3.3, c, K.warmLamp]) });
  // the parapets, pale concrete, and the rounded end over the mouth
  const [L, Q] = P.walls; for (const [u0, u1, c0, c1] of P.walls) { box(B, F, u0, u1, P.floor(0, c0) - 0.5, hi, c0, c1, K.pale, near ? 'fblrt' : 'flrt'); }
  const out = [[L[0], L[2]], ...[[0.2, -2.55], [1.02, -3.32], [2.05, -3.68], [3.1, -3.68]], [Q[1], Q[2]]], inn = [[L[1], L[2]], [0.5, -2.3], [1.2, -3.0], [2.1, -3.3], [3.0, -3.3], [Q[0], Q[2] + 0.5]];
  for (let i = 0; i + 1 < inn.length; i++) { const [a, b, c, d] = [inn[i], inn[i + 1], out[i + 1], out[i]], n = F.dir(-(b[1] - a[1]), 0, b[0] - a[0]), p = (q, y) => F(q[0], y, q[1]); B.oquad(p(a, lo), p(b, lo), p(b, hi), p(a, hi), K.pale, n); B.oquad(p(a, hi), p(b, hi), p(c, hi), p(d, hi), K.off, up); B.oquad(p(d, 479), p(c, 479), p(c, hi), p(d, hi), K.pale, n.map((v) => -v)); B.oquad(p(a, lo), p(b, lo), p(c, lo), p(d, lo), K.conc, [0, -1, 0]); }
  // the pavement between the rounded end and the edge of the cut in the ground
  { const y = P.square ?? 479.34, p = ([u, c]) => F(u, y, c), e = -3.8; for (const [k, corner] of [[[1, 2, 3], [0.1, e]], [[4, 5], [4.85, e]]]) { const q = k.map((i) => out[i]); q.unshift(k[0] === 1 ? out[0] : [3.1, e]); for (let i = 0; i + 1 < q.length; i++) B.otri(p(q[i]), p(q[i + 1]), p(corner), K.floor, up); } B.oquad(p([2.05, -3.68]), p([3.1, -3.68]), p([3.1, e]), p([2.05, e]), K.floor, up); }
  // give way to the ramp, painted (photo): white with a red rim, the tip downhill
  for (const [k, col, e] of [[1, K.red, 0.03], [0.72, K.white, 0.036]]) { const p = (u, c) => F(u, P.floor(u, c) + e + 0.03, c), m = [2.3, 3.0]; B.otri(p(m[0] - 1.25 * k, m[1] - 1.5 * k), p(m[0] + 1.25 * k, m[1] - 1.5 * k), p(m[0], m[1] + 3.0 * k), col, up); }
  box(B, F, 1.15, 3.55, lo + 0.45, lo + 1.05, -3.1, -2.72, K.royal, 'flrtd'); centred(B, F, 'PARKING DU CENTRE', 2.35, lo + 0.68, 0.14, -2.712, K.white, 0.17);
  if (!near) return;
  noEntry(B, F, 0.62, lo + 0.75, 0.24, -1.98); limit(B, F, 4.1, lo + 0.75, 0.24, -2.1, '2.0');
  for (const [u0, u1, c0, c1] of P.walls) for (const c of [c1 - 0.25]) { stripes(ctx, F, [(u0 + u1) / 2, c], [(u0 + u1) / 2 + 0.001, c], hi, hi + 0.02, 0.2, 0.2); for (let i = 0; i < 4; i++) box(B, F, (u0 + u1) / 2 - 0.05, (u0 + u1) / 2 + 0.05, hi + i * 0.25, hi + 0.25 + i * 0.25, c - 0.05, c + 0.05, i % 2 ? K.black : K.yellow, i === 3 ? 'fblrt' : 'fblr'); }
}

// Filling station: frame along the front of its roof (u to the right as seen from the street, c outward), and what stands under it: [u, c, half width, half depth, height]
const stationWide = ({ roof: [a, b] }) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const onStation = (S, u, c) => { const [a, b] = S.roof, w = stationWide(S), t = [(b[0] - a[0]) / w, (b[1] - a[1]) / w]; return [a[0] + t[0] * u - t[1] * c, a[1] + t[1] * u + t[0] * c]; };
const stationPosts = (S) => [0.35, stationWide(S) - 0.35].flatMap((u) => [[u, -0.4], [u, -3.4]]), PUMPS = [1.0, 4.3];
const stationThings = (S) => [...stationPosts(S).map((p) => [...p, 0.07, 0.07, 2.6]), ...PUMPS.map((u) => [u, -1.55, 0.36, 0.3, 2.2]), [2.65, -1.45, 0.6, 0.45, 1.9], ...[-1.5, stationWide(S) + 1.4].flatMap((u) => [-0.7, 0.7].map((d) => [u + d, 0, 0.05, 0.05, 2.8]))];

function saintFrancois(ctx, P) {
  const { B, F, near } = ctx, S = P.station, R = S.roof, g = S.ground, [lo, hi] = [P.soffit, P.top], up = [0, 1, 0];
  hall(ctx, P, { side: K.off, lamps: [-1.6, -3.4, -5.2, -7].map((c) => [0.9, 2.6, c, K.warmLamp]) });
  box(B, F, -0.1, 3.6, lo, hi, -0.3, 0.06, K.conc, near ? 'flrtd' : 'fd'); for (const [a, b] of [[-0.15, 0.1], [3.35, 3.65]]) box(B, F, a, b, 494, hi, -0.5, 0.06, K.conc, 'flr');
  box(B, F, 0.5, 3.0, lo + 0.08, hi + 0.35, 0.06, 0.4, K.royal, near ? 'flrtd' : 'f'); if (near) pSign(B, F, 0.55, 1.3, lo + 0.13, hi + 0.3, 0.405); write(B, F, 'St-François', near ? 2.12 : 1.75, lo + 0.4, 0.23, 0.407, K.white, 0.036, true); if (near) { stripes(ctx, F, [0.4, 0.12], [3.1, 0.12], lo - 0.24, lo - 0.06, 0.05, 0.4); limit(B, F, 1.72, lo - 0.15, 0.16, 0.2, '2.0'); }
  // roof of the filling station: green edge, white underside, posts
  const m = [0, 1].map((k) => R.reduce((s, p) => s + p[k], 0) / 4);
  for (let i = 0; i < 4; i++) { const a = R[i], b = R[(i + 1) % 4], n = [-(b[1] - a[1]), b[0] - a[0]], s = n[0] * (a[0] - m[0]) + n[1] * (a[1] - m[1]) > 0 ? 1 : -1; B.oquad(F(a[0], S.y, a[1]), F(b[0], S.y, b[1]), F(b[0], S.top, b[1]), F(a[0], S.top, a[1]), K.bp, F.dir(n[0] * s, 0, n[1] * s)); }
  B.oquad(...R.map(([u, c]) => F(u, S.y, c)), K.white, [0, -1, 0]); B.oquad(...R.map(([u, c]) => F(u, S.top, c)), K.pale, up);
  // along the front of the roof, towards the street
  const W = subFrame(F, ...R[0], R[1][0] - R[0][0], R[1][1] - R[0][1]), w = Math.hypot(R[1][0] - R[0][0], R[1][1] - R[0][1]), D = 3.7; B.F = W;
  write(B, W, 'Bienvenue', 1.75, S.y + 0.2, 0.3, 0.012, K.yellow, 0.05, true); { const [u, y] = [w - 0.55, S.y + 0.36]; disc(B, W, u, y, 0.42, 0.014, K.white, 16); for (const [k, col] of [[0.38, K.bp], [0.29, K.bpL], [0.19, K.yellow], [0.1, K.white]]) planeFan(B, W, Array.from({ length: 24 }, (_, i) => { const a = (Math.PI * i) / 12, r = k * (i % 2 ? 0.78 : 1); return [u + r * Math.cos(a), y + r * Math.sin(a)]; }), 0.02 + (0.4 - k) * 0.02, col); }
  for (const [u, c] of stationPosts(S)) box(B, W, u - 0.07, u + 0.07, g - 0.3, S.y, c - 0.07, c + 0.07, K.white, 'fblr');
  box(B, W, 0.1, w - 0.1, g - 0.2, S.y, -D - 0.35, -D - 0.2, K.off, 'f');   // closes the passage to the stairs behind it
  box(B, W, 0.2, w - 0.2, g - 0.3, g + 0.14, -2.4, -0.7, K.conc, near ? 'fblrt' : 'f'); const t = g + 0.14;
  for (const u of PUMPS) { box(B, W, u - 0.36, u + 0.36, t, t + 1.05, -1.85, -1.25, K.bp, near ? 'fblrt' : 'f'); box(B, W, u - 0.36, u + 0.36, t + 1.05, t + 1.75, -1.85, -1.25, K.white, near ? 'fblrt' : 'f'); if (!near) continue; box(B, W, u - 0.36, u + 0.36, t + 1.75, t + 2.05, -1.85, -1.25, K.bp, 'fblrt'); plane(B, W, u - 0.24, u + 0.24, t + 1.2, t + 1.6, -1.24, K.black); plane(B, W, u - 0.2, u + 0.2, t + 0.3, t + 0.75, -1.24, K.bpL); for (const s of [-1, 1]) { box(B, W, u + s * 0.4 - 0.04, u + s * 0.4 + 0.04, t + 0.6, t + 0.9, -1.6, -1.45, K.black, 'fblrt'); box(B, W, u + s * 0.42 - 0.015, u + s * 0.42 + 0.015, t + 0.1, t + 1.6, -1.42, -1.39, K.black, 'fblr'); } }
  // red pay point of the car park between the pumps
  box(B, W, 2.05, 3.25, t, t + 1.75, -1.9, -1.0, K.red, near ? 'fblrt' : 'f'); if (near) { write(B, W, 'CAISSE', 2.65, t + 1.42, 0.2, -0.99, K.white, 0.032, true); write(B, W, 'PARKING', 2.65, t + 1.15, 0.2, -0.99, K.white, 0.032, true); plane(B, W, 2.3, 2.75, t + 0.6, t + 1.0, -0.99, K.greyD); }
  // the two boards on posts beside it (laser: 499.75)
  for (const [u, col] of near ? [[-1.5, K.greyD], [w + 1.4, K.bp]] : []) { for (const s of [-0.7, 0.7]) box(B, W, u + s - 0.05, u + s + 0.05, g - 0.2, 499.3, -0.05, 0.05, K.steel, 'fblr'); box(B, W, u - 0.95, u + 0.95, 499.2, 499.75, -0.1, 0.1, col, 'fblrtd'); write(B, W, u < 0 ? 'SORTIE' : 'ENTREE', u, 499.37, 0.24, 0.107, K.white, 0.04, true); }
  B.F = F; // mast with the sign at the head of the ramp
  { const [u, c] = P.mast, y = g - 0.3; box(B, F, u - 0.07, u + 0.07, y, y + 4.6, c - 0.07, c + 0.07, K.steel, near ? 'fblrt' : 'fb'); if (near) { board(ctx, F, u + 0.08, u + 1.18, y + 2.9, y + 4.5, c + 0.06, 'St-François', 0.15); box(B, F, u + 0.08, u + 1.18, y + 2.05, y + 2.8, c - 0.06, c + 0.06, K.red, 'fblrtd'); write(B, F, 'Entrée', u + 0.63, y + 2.5, 0.18, c + 0.067, K.white, 0.026, true); planeFan(B, F, [[u + 0.4, y + 2.38], [u + 0.63, y + 2.12], [u + 0.86, y + 2.38]], c + 0.067, K.white); } else box(B, F, u + 0.08, u + 1.18, y + 2.9, y + 4.5, c - 0.06, c + 0.06, K.royal, 'fb'); }
}

function metropole(ctx, P) {
  const { B, F, near } = ctx, y = P.floor(), [lo, hi] = [P.soffit, P.top], L = 29.7, e = -4.95;
  hall(ctx, P, { side: K.cream, lamps: [[1.6, 3.4], [7, 8.8], [15, 16.8], [19, 20.8], [24, 25.8]].map(([a, b]) => [a, b, -2.6]).concat([[5, 6.8, -7.4], [9, 10.8, -7.4], [5, 6.8, -10], [9, 10.8, -10]]) });
  box(B, F, 0.1, L, lo, hi, -0.3, 0.14, K.cream, near ? 'flrtd' : 'fd'); if (near) for (let u = 1.6; u < L; u += 1.55) plane(B, F, u - 0.03, u + 0.03, lo, hi, 0.146, K.pale);
  for (const [u, c, r] of P.pillars) { const o = F(u, 0, c); revolve(B, o[0], o[2], [[r, y - 0.3], [r, lo]], near ? 18 : 7, K.off, { cap: false }); }
  for (const [a, b] of [[0.2, 0.5], [29.3, 29.6]]) box(B, F, a, b, y - 0.3, lo, -5, 0, K.cream, 'f');
  // the way in: beam with its boards, bar with the height; the wide folding door to the right of it
  box(B, F, 3.5, 12.5, lo - 1.2, lo, e - 0.2, e + 0.05, K.greyD, 'fd'); stripes(ctx, F, [6.6, e + 0.12], [12.2, e + 0.12], lo - 1.5, lo - 1.28, 0.05, 0.45, near ? 'fbtd' : 'f');
  write(B, F, 'ENTREE PARKING', 9.4, lo - 0.75, 0.38, e + 0.06, K.white, 0.06, true);
  if (!near) { plane(B, F, 18.2, 27.4, y, y + 3.4, e + 0.03, K.door); box(B, F, 5.5, 7.1, lo - 1.1, lo - 0.1, 0.16, 0.24, K.royal, 'f'); return; }
  box(B, F, 18.0, 27.6, y, y + 3.6, e, e + 0.08, K.greyD, 'ft'); for (let i = 0; i < 9; i++) { const u = 18.15 + i * 1.03; plane(B, F, u + 0.02, u + 1.0, y + 0.06, y + 2.75, e + 0.1, scale(K.door, i % 2 ? 1 : 0.92)); } plane(B, F, 18.15, 27.4, y + 2.85, y + 3.5, e + 0.1, K.dark);
  box(B, F, 5.5, 7.6, lo - 1.0, lo - 0.05, -0.2, -0.05, K.white, 'fblrd'); pSign(B, F, 5.55, 6.35, lo - 0.95, lo - 0.1, -0.045); write(B, F, 'Métropole', 6.98, lo - 0.42, 0.17, -0.04, K.black, 0.025, true); box(B, F, 6.45, 7.5, lo - 0.9, lo - 0.56, -0.05, -0.046, K.black, 'f'); B.use('neon'); centred(B, F, 'LIBRE', 6.98, lo - 0.82, 0.17, -0.04, K.green, 0.15); B.use('paint');
  { const c = e + 0.5; kerb(ctx, F, 6.2, -7.5, -1.6, y, 0.22); ticket(ctx, F, 6.2, -4, y + 0.15); post(ctx, F, 6.2, -2.1, y + 0.15, y + 1.3); arrow(B, F, 6.2, y + 1.45, 0.2, -2.05, 1); stripes(ctx, F, [3.7, c - 0.3], [5.9, c - 0.3], y + 0.95, y + 1.05, 0.06, 0.45); noEntry(B, F, 4.8, lo - 0.6, 0.27, e + 0.06); limit(B, F, 12.0, lo - 0.6, 0.24, e + 0.06, '1.9'); light(ctx, F, 5.0, y + 1.6, -0.21); }
  plane(B, F, 13.8, 16.4, y + 0.9, y + 1.75, e + 0.06, K.white); write(B, F, 'accès piétons', 15.1, y + 1.42, 0.22, e + 0.07, K.red, 0.032, true); for (let i = 0; i < 8; i++) { const u = 14 + i * 0.28; planeFan(B, F, [[u, y + 1.0], [u + 0.12, y + 1.0], [u + 0.24, y + 1.12], [u + 0.12, y + 1.24], [u, y + 1.24], [u + 0.12, y + 1.12]], e + 0.07, K.red); }
}

const DRAW = { parkBorde: borde, parkNavigation: navigation, parkValentin: valentin, parkCentreOuest: centreOuest, parkSaintFrancois: saintFrancois, parkMetropole: metropole, parkBellefontaine: bellefontaine, parkHopitaux: hopitaux, parkChauderon: chauderon, parkRotillon: rotillon, parkCentre: centre };
export function buildPark(B, key, { lod = 'near' } = {}) {
  const ctx = { B, F: parkFrame(key), near: lod !== 'far' }; B.F = ctx.F; B.use('paint'); B.pat = -1; DRAW[key](ctx, PARKS[key]); B.pat = 0; B.F = null;
}
/** Lowest ceiling over (x, z) for the camera, or null. */
export const parkCeiling = () => { const L = Object.keys(PARKS).map((k) => [PARKS[k], parkFrame(k)]); return (x, z) => { for (const [P, F] of L) { const [u, , c] = F.inv([x, 0, z]); if (Math.abs(u) > 20 || Math.abs(c) > 15) continue; if (within(P.ring, u, c)) return P.soffit - 0.1; if (P.station && within(P.station.roof, u, c)) return P.station.y - 0.1; } return null; }; };

/** What a rider rides on and runs into. Inside, only walls with `own` count (physics/collision.js): the houses and retaining walls over the hall reach down through it. */
export function parkColliders(world) {
  const count = { parks: 0 };
  for (const [id, P] of Object.entries(PARKS)) {
    const wall = (a, b, y0, y1, own = true) => world.addWall(...at(P, ...a), ...at(P, ...b), { yMin: y0, yMax: y1, kind: 'wall', id, own }), low = P.floor(...P.ring[0]) - 1.5, square = (u, c, r, s, y1) => { const q = [[u - r, c - s], [u + r, c - s], [u + r, c + s], [u - r, c + s]]; q.forEach((p, i) => wall(p, q[(i + 1) % 4], low, y1)); };
    for (const [u0, u1, c0, c1] of P.rects) { // strips of about 1.7 m, side by side
      const n = Math.ceil((u1 - u0) / 1.7), w = (u1 - u0) / n; for (let i = 0; i < n; i++) { const u = u0 + (i + 0.5) * w, e = typeof c1 === 'function' ? c1(u) : c1, cs = [e, ...[0, -5].filter((c) => c < e - 0.2 && c > c0 + 0.2), c0]; world.addTunnel(cs.map((c) => { const [x, z] = at(P, u, c); return { x, z, y: P.floor(u, c) + 0.02, top: P.ceil }; }), w + 0.06, { id, walls: false, own: true, reach: P.reach ?? 2.3 }); }
    }
    for (const [a, b, c0, c1] of P.aprons ?? []) world.addTunnel([c1, c0 - 0.4].map((c) => { const [x, z] = at(P, (a + b) / 2, c); return { x, z, y: P.floor((a + b) / 2, c) + 0.02, top: P.ceil }; }), b - a, { id, walls: false, own: true, reach: 2.3 });
    for (const i of P.shut) wall(P.ring[i], P.ring[(i + 1) % P.ring.length], low, P.ceil);
    for (const [u, c, r] of P.pillars) square(u, c, r, r, P.ceil);
    for (const [u0, u1, c0, c1] of P.walls ?? []) for (const u of [u0, u1]) wall([u, c0], [u, c1], low, P.top, false);
    if (P.curve) for (let i = 0; i < P.curve; i++) wall(P.ring[i], P.ring[i + 1], P.soffit, P.top, false);
    for (const [u, c, r, h] of P.things ?? []) square(u, c, r, r, P.floor(u, c) + h);
    if (P.mast && id === 'parkSaintFrancois') world.addCircle(...at(P, ...P.mast), 0.1, { yMin: 496, yMax: 502, kind: 'prop', id });
    if (P.station) for (const [u, c, r, s, h] of stationThings(P.station)) { const q = [[-r, -s], [r, -s], [r, s], [-r, s]].map(([a, b]) => at(P, ...onStation(P.station, u + a, c + b))); world.addPolygon(q, { yMin: P.station.ground - 1, yMax: P.station.ground + h, kind: 'prop', id }); }
    if (P.arms) { const [c, p, q] = P.arms; for (const [a, b] of [p, q]) wall([a, c], [b, c], P.floor(a, c) + 0.85, P.floor(a, c) + 1.1); }
    if (P.island) for (const u of [12.4, 13.5]) square(u, P.island[2], 0.2, 0.28, P.floor(u, -3) + 1.4);
    if (id === 'parkHopitaux') { square(3, -1.2, 0.18, 0.36, 580.9); square(5.5, -2.6, 0.2, 0.28, 581); } if (id === 'parkChauderon') { for (const [u, c] of [[4, 0.2], [4, -2.1], [7.95, -2.1], [8.05, -3.4]]) square(u, c, 0.2, 0.28, 484.3); wall([10.95, -4.2], [10.95, -0.5], low, 484); }
    if (id === 'parkRotillon') { square(1.45, -5.2, 0.12, 4.3, 488.7); square(7.6, -5.6, 0.2, 0.28, 489.3); world.addCircle(...at(P, ...P.mast), 0.1, { yMin: 486, yMax: 491, kind: 'prop', id }); }
    // on the roof: nobody rides over the edge
    if (P.open.length && !P.curve) for (const [a, b] of P.open) wall(a, b, P.planter?.soffit ?? P.upper?.ceil ?? P.soffit, P.top + (P.upper ? 0.45 : 0) + (P.planter ? 0.2 : 0), false);
    if (P.ramp) { // the parapets of the ramp down to it, the square over its hall
      for (const [i, j] of [[0, -0.38], [1, 0.4]]) { const u = i ? P.inner : P.ring[0][0]; wall([u, 0], [u, P.ramp], low, P.top + 0.2, false); wall([u, P.ramp], [u + j, P.ramp], low, P.top + 0.2, false); }
      for (const [u, c0, c1, w] of [[2.7, -4.7, 0, 6], [5.42, 0, 7, 0.58]]) world.addDeck([c1, c0].map((c) => { const [x, z] = at(P, u, c); return { x, z, y: P.square }; }), w, { kind: 'deck', id });
    }
    count.parks++;
  }
  return count;
}

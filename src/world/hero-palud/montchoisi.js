// Piscine et patinoire de Montchoisi (opened 1942, w24). Owner: hero-palud. Plan and levels: montchoisi-plan.js; the water: src/world/water/pools.js.
// From photos (badi-info.ch, Wikimedia Commons, only looked at): the stand under its hanging roof with thin posts, benches, blue awnings and the restaurant below, white fences round the basins, the white
// wing of the changing rooms with its painted wall, front to the car park with both names and the blue doors.
// GUESSED: windows of the street front beyond the chimney and of the east end, all of the back of the wing, number of benches, height of the light masts, what the wall painting shows (a sea in stripes).
import { box, subFrame, revolve, inscription, rgb, hash, mix, scale } from './geom.js';
import { wall, railing } from './kit.js';
import { MO, moFrame, deckY } from './montchoisi-plan.js';

const K = {
  wall: rgb('#d3dadd'), trim: rgb('#e4e7e6'), white: rgb('#eceeec'), letters: rgb('#33558c'), door: rgb('#2b4d8f'), glass: rgb('#26323a'), dark: rgb('#1b1e20'), deck: rgb('#a9a59b'), walk: rgb('#a39d91'), wet: rgb('#8b8478'), joint: rgb('#8c887f'),
  kerb: rgb('#b5b2aa'), rim: rgb('#3fa6bf'), edge: rgb('#b9c3c2'), blue: rgb('#2f79c4'), awning: rgb('#2458a8'), roof: rgb('#98938a'), rib: rgb('#bdbab1'), soffit: rgb('#b9c3bb'), beam: rgb('#aab4ad'), concrete: rgb('#b3b3ad'), bench: rgb('#a9b7bd'), post: rgb('#dfe3e1'),
  steel: rgb('#8f979b'), pole: rgb('#5b6165'), chair: rgb('#2f4b43'), copper: rgb('#6f8178'), slab: rgb('#8d8d87'), sheet: rgb('#c3c5c4'), wood: rgb('#9a7148'), trunk: rgb('#85705a'), frond: rgb('#5a7a3e'), frond2: rgb('#76924b'), red: rgb('#b23a36'), flower: rgb('#b84a56'), leaf: rgb('#4d6b3a'), sea: rgb('#4fa9b8'), foam: rgb('#a8d3d3'), weed: rgb('#3f8f86'), sand: rgb('#d8cf9f'),
};
const up = [0, 1, 0], down = [0, -1, 0];
/** Level piece [u0, u1] x [c0, c1] at the height of the deck there. */
function floor(B, F, u0, u1, c0, c1, col, dy = 0) { const e = 1e-3, y = (u, c) => deckY(Math.min(u1 - e, Math.max(u0 + e, u)), Math.min(c1 - e, Math.max(c0 + e, c))) + dy; B.oquad(F(u0, y(u0, c0), c0), F(u1, y(u1, c0), c0), F(u1, y(u1, c1), c1), F(u0, y(u0, c1), c1), col, up); }
/** Vertical face from (u0, c0) to (u1, c1), heights by functions of u. */
function face(B, F, u0, c0, u1, c1, lo, hi, col) { B.quad(F(u0, lo(u0), c0), F(u1, lo(u1), c1), F(u1, hi(u1), c1), F(u0, hi(u0), c0), col); }

function decks(B, F, near) {
  const M = MO.field, S = MO.basins, small = S.small.at, big = S.big.at, W = MO.water, flat = (y) => () => y; B.F = F; B.use('stone'); B.pat = -1;      // (smooth: poured concrete)
  floor(B, F, MO.west, M.u0, -2, 51.2, K.walk); floor(B, F, M.u1, MO.east, 1.7, 51.2, K.walk); floor(B, F, M.u0, MO.link.u0, MO.stand.glass, M.c0, K.walk);
  floor(B, F, M.u0, M.u1, M.c0, small[2], K.wet); floor(B, F, M.u0, M.u1, big[3], 27.2, K.wet); floor(B, F, M.u0, small[0], small[2], small[3], K.wet); floor(B, F, big[1], M.u1, big[2], big[3], K.wet);
  floor(B, F, M.u0, M.u1, 27.2, M.c1, K.deck);
  // steps up from the sunk field to the walks round it, kerb along the street
  const yN = (u) => deckY(u, 0), yF = (u) => deckY(u, 3) - 0.02; face(B, F, M.u0, M.c0, M.u1, M.c0, yF, yN, K.kerb);
  for (const [u, s] of [[M.u0, -1], [M.u1, 1]]) face(B, F, u, M.c0, u, M.c1, flat(deckY(u, 3) - 0.1), flat(deckY(u + s * 0.01, 3)), K.kerb);
  box(B, F, MO.west, MO.east, 415.2, MO.kerb[2], MO.kerb[0], MO.kerb[1], K.kerb, 'fbt');
  box(B, F, MO.east - 0.02, MO.east, 414, 417.78, 1.7, 51.2, K.kerb, 'r');
  // walls of the basins, their light edge, the bridge between them
  B.use('paint'); B.pat = 0;
  for (const [a, b, c, d] of [small, big]) {
    const y = (u) => deckY(u, 10) + 0.005, lo = flat(W - 0.3); face(B, F, a, c, b, c, lo, y, K.rim); face(B, F, a, d, b, d, lo, y, K.rim); face(B, F, a, c, a, d, lo, y, K.rim); face(B, F, b, c, b, d, lo, y, K.rim);
    if (near) for (const [p, q, r, s] of [[a - 0.3, b + 0.3, c - 0.3, c], [a - 0.3, b + 0.3, d, d + 0.3], [a - 0.3, a, c, d], [b, b + 0.3, c, d]]) B.oquad(F(p, y(p) + 0.012, r), F(q, y(q) + 0.012, r), F(q, y(q) + 0.012, s), F(p, y(p) + 0.012, s), K.edge, up);
  }
  B.use('stone'); const p = deckY(9.7, 10) + 0.12; box(B, F, small[1], big[0], W - 0.3, p, small[2] - 0.2, small[3] + 0.2, K.edge, 'fblrt'); B.use('paint'); box(B, F, small[1] - 0.02, big[0] + 0.02, W - 0.3, p - 0.06, small[2], small[3], K.rim, 'lr');
  if (!near) return;
  B.use('stone'); for (const c of [32.6, 38.8, 45.2]) floor(B, F, M.u0, M.u1, c - 0.02, c + 0.02, K.joint, 0.006); for (let u = 4; u < 62; u += 6) floor(B, F, u - 0.02, u + 0.02, M.fence, M.c1, K.joint, 0.006);
  B.use('paint'); floor(B, F, M.u0, M.u1, 27.12, 27.22, K.red, 0.008);
  for (const [u, c] of [[-2.9, 3.2], [-2.9, 28.1], [64.6, 28.1]]) { const y = deckY(u, 10) + 0.05; box(B, F, u - 0.55, u + 0.55, 417.4, y, c - 1.3, c + 1.3, K.edge, 'fblrt'); box(B, F, u - 0.45, u + 0.45, y, y + 0.004, c - 1.2, c + 1.2, K.blue, 't'); }      // foot baths at the gates
}

/** White pickets on two rails between dark posts, from a to b ([u, c]). */
function pickets(B, F, a, b, near) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], Q = subFrame(F, a[0], a[1], ...t), y = (s) => deckY(a[0] + t[0] * s, a[1] + t[1] * s); B.F = Q; B.use('paint'); B.pat = 0;
  const strip = (s0, s1, lo, hi, c, col) => B.quad(Q(s0, y(s0) + lo, c), Q(s1, y(s1) + lo, c), Q(s1, y(s1) + hi, c), Q(s0, y(s0) + hi, c), col);
  if (!near) { strip(0, L, 0.1, 1.05, 0, mix(K.white, K.deck, 0.35)); return; }
  const n = Math.round(L / 0.15); for (let i = 0; i < n; i++) { const s = ((i + 0.5) * L) / n; strip(s - 0.045, s + 0.045, 0.08, 1.08, 0.03, K.white); }
  for (const h of [0.25, 0.9]) strip(0, L, h - 0.03, h + 0.03, 0, K.steel);
  const m = Math.max(1, Math.round(L / 2.2)); for (let i = 0; i <= m; i++) { const s = Math.min(L - 0.04, Math.max(0.04, (i * L) / m)); box(B, Q, s - 0.04, s + 0.04, y(s), y(s) + 1.1, -0.07, 0.01, K.pole, 'fblrt'); }
}
/** The runs of fence between the gates: [[a, b], ...]. */
export function moFences() {
  const M = MO.field, G = MO.gates; return [[[G.south[0][1], M.fence], [G.south[1][0], M.fence]], [[M.u0, G.west[0][1]], [M.u0, G.west[1][0]]], [[M.u1, G.east[0][1]], [M.u1, G.east[1][0]]]];
}

function furniture(B, F, near) {
  const M = MO.field; for (const [a, b] of moFences()) pickets(B, F, a, b, near);
  // boards between the terrace of the restaurant and the basins
  B.F = F; B.use('paint'); B.pat = 0; const yT = (u) => deckY(u, 0); for (const c of near ? [M.c0 - 0.03, M.c0 + 0.03] : [M.c0]) face(B, F, 0, c, M.u1 - 0.6, c, yT, (u) => yT(u) + 1.05, K.white);
  if (near) for (let u = 0.4; u < M.u1 - 0.7; u += 0.4) box(B, F, u - 0.012, u + 0.012, yT(u) + 0.04, yT(u) + 1.05, M.c0 + 0.03, M.c0 + 0.034, K.sheet, 'f');
  parasols(B, F, near);
  // tent of the kiosk
  { const [a, b, c, d] = MO.tent, y = deckY(a, c), P = [[a, c], [b, c], [b, d], [a, d]], top = F((a + b) / 2, y + 3.5, (c + d) / 2); P.forEach((p, i) => { const q = P[(i + 1) % 4], out = F.dir((p[0] + q[0]) / 2 - (a + b) / 2, 1, (p[1] + q[1]) / 2 - (c + d) / 2); B.otri(F(p[0], y + 2.4, p[1]), F(q[0], y + 2.4, q[1]), top, K.white, out); if (near) B.oquad(F(p[0], y + 2.4, p[1]), F(q[0], y + 2.4, q[1]), F(q[0], y + 2.12, q[1]), F(p[0], y + 2.12, p[1]), K.white, out); box(B, F, p[0] - 0.04, p[0] + 0.04, y, y + 2.4, p[1] - 0.04, p[1] + 0.04, K.steel, 'fblr'); }); if (near) { box(B, F, a + 0.2, b - 0.2, y, y + 1.05, c + 0.5, c + 1.1, K.white, 'fblrt'); box(B, F, a + 0.4, a + 1.2, y, y + 1.9, d - 1, d - 0.3, K.blue, 'fblrt'); } }
  for (const [u, c] of MO.palms) palm(B, F, u, c, near);
  if (!near) return;
  for (const [c, runs] of MO.chairs) for (const [a, b] of runs) for (let u = a + 0.4, i = 0; u < b; u += 0.85, i++) {      // deck chairs, their backs to the fence or to the street
    const y = deckY(u, c), s = c < 40 ? 1 : -1, C = c < 40 ? c : c + 1.9, w = 0.31; box(B, F, u - w, u + w, y + 0.28, y + 0.34, Math.min(C + s * 0.65, C + s * 1.9), Math.max(C + s * 0.65, C + s * 1.9), K.chair, 'fblrt');
    B.oquad(F(u - w, y + 0.32, C + s * 0.65), F(u + w, y + 0.32, C + s * 0.65), F(u + w, y + 0.62, C), F(u - w, y + 0.62, C), K.chair, up); for (const k of [0.25, 1.75]) box(B, F, u - w, u + w, y, y + 0.3, C + s * k - 0.025, C + s * k + 0.025, K.chair, 'fb');
  }
  // spring board on the bridge, posts with a chain along the basins
  { const y = deckY(9.7, 10) + 0.12; box(B, F, 9.3, 13, y + 0.36, y + 0.42, 21.45, 21.95, rgb('#a9d6d8'), 'fblrtd'); box(B, F, 9.4, 9.6, y, y + 0.36, 21.45, 21.95, K.steel, 'fblr'); box(B, F, 10.2, 10.4, y, y + 0.36, 21.45, 21.95, K.steel, 'fblr'); }
  const chain = (P) => P.forEach(([u, c], i) => { const y = deckY(u, 10); box(B, F, u - 0.03, u + 0.03, y, y + 0.95, c - 0.03, c + 0.03, K.steel, 'fblrt'); const q = P[i + 1]; if (!q) return; const z = deckY(q[0], 10), m = [(u + q[0]) / 2, (c + q[1]) / 2]; for (const [s, r, h0, h1] of [[[u, c], m, 0.8, 0.55], [m, q, 0.55, 0.8]]) B.quad(F(s[0], y + h0, s[1]), F(r[0], z + h1, r[1]), F(r[0], z + h1 + 0.025, r[1]), F(s[0], y + h0 + 0.025, s[1]), K.steel); });
  const line = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]); for (const [a, b, n] of moRims()) chain(line(a, b, n));
  // light masts on the street side, cables with lamps over the basins to the edge of the roof
  for (const u of MO.masts) { const p = F(u, 0, 50.7); revolve(B, p[0], p[2], [[0.11, 417.6], [0.07, 427.6]], 6, K.post, { cap: false }); const z = (k) => 427.4 + 1.0 * k - 5.2 * k * (1 - k), n = 10; for (let i = 0; i < n; i++) { const k = i / n, l = (i + 1) / n, c = 50.7 - 50.3 * k, d = 50.7 - 50.3 * l; B.quad(F(u, z(k), c), F(u, z(l), d), F(u, z(l) + 0.025, d), F(u, z(k) + 0.025, c), K.pole); if (i % 2) box(B, F, u - 0.16, u + 0.16, z(k) - 0.3, z(k) - 0.02, c - 0.16, c + 0.16, K.steel, 'fblrtd'); } }
}
/** Posts with a chain round the water: [from, to, number of pieces]. */
export function moRims() { const [a, b, c, d] = MO.basins.big.at, s = MO.basins.small.at, e = 0.35; return [[[a, d + e], [b + e, d + e], 18], [[b + e, d + e], [b + e, c - e], 8], [[b + e, c - e], [s[0] - e, c - e], 22], [[s[0] - e, c - e], [s[0] - e, d + e], 8], [[s[0] - e, d + e], [a, d + e], 5]]; }

function parasols(B, F, near) {
  const one = (u, c, r, h, a, b) => { const y = deckY(u, c), n = 8, at = (k) => { const w = ((k + 0.5) * Math.PI) / 4; return F(u + r * Math.cos(w), y + h, c + r * Math.sin(w)); }, top = F(u, y + h + 0.42 * r, c); for (let k = 0; k < n; k++) { const p = at(k), q = at(k + 1); B.otri(p, q, top, k % 2 ? a : b, up); if (near) B.oquad(p, q, [q[0], q[1] - 0.14, q[2]], [p[0], p[1] - 0.14, p[2]], k % 2 ? a : b, [p[0] + q[0] - 2 * top[0], 0, p[2] + q[2] - 2 * top[2]]); } if (near) box(B, F, u - 0.025, u + 0.025, y, y + h + 0.3, c - 0.025, c + 0.025, K.steel, 'fblr'); };
  for (const [u, c, k] of MO.parasols) one(u, c, 1.25, 2.1, k === 'blue' ? K.blue : K.white, k === 'blue' ? mix(K.blue, K.white, 0.25) : K.white);
  for (let i = 0; i < 14; i++) { const u = 25.6 + i * 2.65, red = i % 3 === 1; if (!near && i % 2) continue; one(u, 0.45, 1.1, 2.05, red ? K.red : K.blue, red ? K.white : mix(K.blue, K.white, 0.25)); if (near) { const y = deckY(u, 0); box(B, F, u + 0.35, u + 1.15, y + 0.7, y + 0.74, 0.05, 0.85, K.white, 'fblrtd'); box(B, F, u + 0.7, u + 0.8, y, y + 0.7, 0.4, 0.5, K.steel, 'fblr'); for (const c of [-0.35, 1.05]) { box(B, F, u + 0.53, u + 0.97, y + 0.42, y + 0.46, c - 0.2, c + 0.2, K.sheet, 'fblrt'); box(B, F, u + 0.55, u + 0.95, y, y + 0.42, c - 0.16, c + 0.16, K.steel, 'lr'); } } }
}
/** Palm in a wooden tub: short thick trunk, arching fronds with their leaflets. */
function palm(B, F, u, c, near) {
  const y = deckY(u, c), s = hash(Math.round(u * 7), Math.round(c * 5)), h = 0.95 + 0.55 * s, y1 = y + 0.8 + h, w = 0.6; B.F = F; B.use('paint'); B.pat = 0;
  box(B, F, u - w, u + w, y + 0.06, y + 0.82, c - w, c + w, K.wood, near ? 'fblr' : 'fblrt'); if (near) { box(B, F, u - w + 0.06, u + w - 0.06, y + 0.72, y + 0.74, c - w + 0.06, c + w - 0.06, K.trunk, 't'); for (const e of [0.32, 0.58]) for (const [a, b, p, q, k] of [[u - w, u + w, c + w, c + w + 0.012, 'f'], [u - w, u + w, c - w - 0.012, c - w, 'b'], [u - w - 0.012, u - w, c - w, c + w, 'l'], [u + w, u + w + 0.012, c - w, c + w, 'r']]) box(B, F, a, b, y + e - 0.012, y + e + 0.012, p, q, K.trunk, k); }
  const p = F(u, 0, c); revolve(B, p[0], p[2], [[0.3, y + 0.7], [0.34, y + 0.8 + h * 0.5], [0.24, y1]], near ? 8 : 4, K.trunk, { cap: false });
  const n = near ? 24 : 7; for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + s * 6, lift = near ? 0.4 + 1.2 * ((i * 0.618) % 1) : 0.8, R = (1.55 + 0.35 * hash(i, Math.round(u))) * (1.1 - 0.25 * lift), dir = [Math.cos(a), Math.sin(a)], col = i % 3 ? K.frond : K.frond2, m = near ? 5 : 2;
    const at = (k, side, w0) => F(u + dir[0] * R * k - dir[1] * side * w0, y1 + 0.05 + lift * 1.5 * k - (0.65 + lift * 0.95) * k * k - (side ? 0.1 * w0 : 0), c + dir[1] * R * k + dir[0] * side * w0);
    for (let j = 0; j < m; j++) { const k = j / m, l = (j + 1) / m, mid = (k + l) / 2, wd = (near ? 0.42 : 0.24) * Math.sin(Math.PI * (0.12 + 0.8 * mid)); if (!near) { B.oquad(at(k, -1, wd), at(k, 1, wd), at(l, 1, wd), at(l, -1, wd), col, up); continue; } B.oquad(at(k, -1, 0.018), at(k, 1, 0.018), at(l, 1, 0.012), at(l, -1, 0.012), K.frond2, up); for (const side of [-1, 1]) for (const e of [0, 0.5]) { const q = k + (l - k) * e; const t = [at(q, 0, 0), at(q + 0.07, 0, 0), at(q + 0.17, side, wd)]; B.otri(...t, col, up); B.otri(...t, col, down); } }
  }
}

const roofY = (c) => MO.roof.y + MO.roof.fall * c;
/** Underside of the roof: thin at its edge, deeper towards the back. */
const under = (c) => roofY(c) - (0.26 + 0.05 * Math.min(8.5, 0.5 - c));
function roof(B, F, near) {
  const R = MO.roof, P = R.ring, back = (u) => { for (let i = 0; i < 3; i++) if (u <= P[i + 1][0] || i === 2) return P[i][1] + ((P[i + 1][1] - P[i][1]) * (u - P[i][0])) / (P[i + 1][0] - P[i][0]); }; B.F = F; B.use('stone'); B.pat = 0;
  const U = [P[0][0], P[1][0], P[2][0], P[3][0]], u0 = U[0], u1 = U[3];
  for (let i = 0; i < 3; i++) { const [a, b] = [U[i], U[i + 1]]; B.oquad(F(a, roofY(back(a)), back(a)), F(b, roofY(back(b)), back(b)), F(b, roofY(0.5), 0.5), F(a, roofY(0.5), 0.5), K.roof, up); B.pat = -1; for (const [c, d] of [[0.5, -8], [-8, -11.5]]) B.oquad(F(a, under(c), c), F(b, under(c), c), F(b, under(d), d), F(a, under(d), d), K.soffit, [0, -1, 0]); B.pat = 0; }
  B.pat = -1; B.quad(F(u0, under(0.5), 0.5), F(u1, under(0.5), 0.5), F(u1, roofY(0.5) + 0.04, 0.5), F(u0, roofY(0.5) + 0.04, 0.5), K.trim); for (const u of [u0, u1]) for (const [c, d] of [[0.5, -8], [-8, back(u)]]) B.quad(F(u, under(c), c), F(u, under(d), d), F(u, roofY(d) + 0.04, d), F(u, roofY(c) + 0.04, c), K.trim);
  for (const u of R.ribs) { const w = 0.17, h = 0.14, b = back(u) + 0.15, q = (v, c, e) => F(v, roofY(c) + e, c); B.oquad(q(u - w, b, h), q(u + w, b, h), q(u + w, 0.4, h), q(u - w, 0.4, h), K.rib, up); if (near) for (const s of [-1, 1]) B.oquad(q(u + s * w, b, 0), q(u + s * w, 0.4, 0), q(u + s * w, 0.4, h), q(u + s * w, b, h), K.rib, F.dir(s, 0, 0)); }
  if (!near) return;
  // roof lights behind a cross beam over the first bays, thin beam behind the middle
  for (let i = 0; i < 7; i++) { const a = R.ribs[i] + 0.3, b = R.ribs[i + 1] - 0.3, y = roofY(-12.5); B.use('glass'); for (const [c, d] of [[-13.6, -12.2], [-11.6, -10.8]]) B.oquad(F(a, y + 0.1, c), F(b, y + 0.1, c), F(b, y + 0.12, d), F(a, y + 0.12, d), K.glass, up); B.use('stone'); box(B, F, a - 0.3, b + 0.3, y - 0.05, y + 0.72, -12.0, -11.75, K.rib, 'fbt'); }
  for (const [a, b] of [[R.ribs[0], R.ribs[7]], [R.ribs[8], R.ribs[10]], [R.ribs[12], R.ribs[15]]]) box(B, F, a, b, roofY(-7) - 0.02, roofY(-7) + 0.12, -7.1, -6.9, K.rib, 'fbt');
  B.pat = -1; for (const u of R.ribs) for (const [c, d] of [[0.2, -8], [-8, -11.4]]) for (const s of [-1, 1]) { const w = 0.13, g = (k) => under(k) - 0.02 - 0.024 * (0.5 - k); B.quad(F(u + s * w, g(c), c), F(u + s * w, g(d), d), F(u + s * w, under(d), d), F(u + s * w, under(c), c), K.beam); if (s > 0) B.oquad(F(u - w, g(c), c), F(u + w, g(c), c), F(u + w, g(d), d), F(u - w, g(d), d), K.beam, [0, -1, 0]); }
}

function stand(B, F, near) {
  const S = MO.stand, n = S.rows, run = (S.c1 - 0.15 - S.c0) / n, rise = 0.42, y0 = S.foot + 0.45; B.F = F; B.use('stone'); B.pat = -1;
  // parapet over the restaurant, rows of benches with stairs between them
  box(B, F, S.u0, S.u1, S.foot, S.top, S.c1 - 0.15, S.c1, K.concrete, 'fbt'); B.oquad(F(S.u0, S.foot, S.glass), F(65.2, S.foot, S.glass), F(65.2, S.foot, S.c1), F(S.u0, S.foot, S.c1), K.soffit, [0, -1, 0]);
  const aisle = [12.6, 28.9, 40.6];
  if (!near) B.oquad(F(S.u0, y0, S.c1 - 0.15), F(S.u1, y0, S.c1 - 0.15), F(S.u1, y0 + n * rise, S.c0), F(S.u0, y0 + n * rise, S.c0), mix(K.concrete, K.bench, 0.5), F.dir(0, 1, 0.5));
  else for (let i = 0; i < n; i++) {
    const c1 = S.c1 - 0.15 - i * run, y = y0 + i * rise; B.use('stone'); box(B, F, S.u0, S.u1, y - rise, y, c1 - run, c1, K.concrete, 'ft');
    B.use('paint'); let a = S.u0 + 0.4; for (const b of [...aisle, S.u1 + 0.3]) { box(B, F, a, b - 0.7, y + 0.36, y + 0.42, c1 - run + 0.08, c1 - run + 0.46, K.bench, 'fblrt'); box(B, F, a, b - 0.7, y + 0.02, y + 0.36, c1 - run + 0.18, c1 - run + 0.24, scale(K.concrete, 0.7), 'f'); a = b + 0.7; }
    B.use('stone'); for (const b of aisle) box(B, F, b - 0.6, b + 0.6, y, y + rise / 2, c1 - run, c1 - run + 0.4, K.trim, 'flrt');
  }
  // back wall with its band of windows, side walls, thin posts under the roof
  const top = y0 + n * rise; B.use('stone'); box(B, F, S.u0, S.u1, top - 0.5, 427.9, S.c0 - 0.02, S.c0, K.wall, 'f'); B.use('glass'); box(B, F, S.u0 + 0.6, S.u1 - 0.6, 425.55, 427.0, S.c0, S.c0 + 0.02, K.glass, 'f'); B.use('paint'); for (const u of MO.roof.ribs) if (u < S.u1) { if (near) box(B, F, u - 0.12, u + 0.12, 425.5, 427.05, S.c0, S.c0 + 0.07, K.trim, 'flr'); const i = Math.floor((S.c1 - 0.15 + 7.6) / run); box(B, F, u - 0.055, u + 0.055, y0 + i * rise, under(-7.6), -7.66, -7.54, K.post, near ? 'fblr' : 'fl'); }
  B.use('stone'); for (const u of [S.u0, S.u1]) { const P = [[S.c1, S.foot], [S.c1, S.top], [S.c1 - 1.2, S.top + 0.5], [S.c0, 425.9], [S.c0, 427.6], [S.c0 - 2, 427.6], [S.c0 - 2, S.foot]]; for (let i = 1; i + 1 < P.length; i++) B.tri(F(u, P[0][1], P[0][0]), F(u, P[i][1], P[i][0]), F(u, P[i + 1][1], P[i + 1][0]), K.wall); }
  // the closed end under the same roof
  box(B, F, S.u1, 65.2, S.foot, under(-6), -11.5, -6, K.wall, 'flr'); box(B, F, S.u1, 65.2, S.foot - 0.01, S.foot + 0.25, -6, S.c1, K.concrete, 'ftr'); if (near) { B.F = F; railing({ B, near }, F, [[S.u1, S.c1 - 0.1], [65.1, S.c1 - 0.1]], S.foot + 0.25, 1.0, K.steel, 1.2); B.use('paint'); box(B, F, 55, 62.5, 422.6, 425.6, -6, -5.94, K.white, 'fblrt'); }
  // restaurant: glass between white posts, plain wall at both ends
  B.use('glass'); B.pat = 0; box(B, F, 3, 56, 417.95, 420.2, S.glass, S.glass + 0.02, K.glass, 'f'); B.use('stone'); B.pat = -1; for (const [a, b] of [[-1, 3], [56, 65.2]]) box(B, F, a, b, 417.4, S.foot, S.glass - 0.1, S.glass, K.wall, 'f'); box(B, F, 3, 56, 417.4, 417.95, S.glass, S.glass + 0.06, K.wall, 'ft'); box(B, F, 3, 56, 420.2, S.foot, S.glass, S.glass + 0.06, K.wall, 'fd');
  B.use('paint'); if (near) for (let u = 3; u <= 56.01; u += 53 / 24) box(B, F, u - 0.06, u + 0.06, 417.95, 420.2, S.glass, S.glass + 0.09, K.trim, 'flr');
  for (let i = 0; i < 14; i++) { const a = 2 + i * 3.9, b = a + 3.8, C = [S.c1 + 0.05, -0.35], Y = [420.45, 419.8]; if (!near && i) break; const e = near ? b : 56.5; for (const h of near ? [0, -0.02] : [0]) B.oquad(F(a, Y[0] + h, C[0]), F(e, Y[0] + h, C[0]), F(e, Y[1] + h, C[1]), F(a, Y[1] + h, C[1]), K.awning, h ? [0, -1, 0] : up); B.quad(F(a, Y[1] - 0.2, C[1]), F(e, Y[1] - 0.2, C[1]), F(e, Y[1], C[1]), F(a, Y[1], C[1]), K.awning); }
  if (near) { for (const h of [0.32, 0.62]) box(B, F, S.u0, S.u1, S.top + h - 0.02, S.top + h + 0.02, S.c1 - 0.1, S.c1 - 0.06, K.steel, 'fbtd'); for (let u = S.u0 + 0.05; u < S.u1; u += 2) box(B, F, u - 0.02, u + 0.02, S.top, S.top + 0.62, S.c1 - 0.1, S.c1 - 0.06, K.steel, 'fblr'); }
}

function street(B, F, near) {
  const ctx = { B, near, plain: -1 }, E = MO.entrance, T = MO.tower, L = MO.low, P = MO.roof.ring, s = { pat: -1, col: K.wall, trim: K.trim, bar: K.white, reveal: scale(K.wall, 0.85) }, lo = 417.2;
  const side = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [subFrame(F, a[0], a[1], (b[0] - a[0]) / L, (b[1] - a[1]) / L), L]; }, win = (u, w, y0, y1, cols) => ({ u, w, y0, y1, cols, rows: 1, trim: false, sill: true, depth: 0.14 });
  // main wall from the changing rooms to the entrance, both names on it
  for (const [i, j] of [[3, 2], [2, 1], [1, 0]]) {
    const [Q, len] = side(P[i], P[j]), ops = [], at = (u) => (P[i][0] - u); if (i === 1) { ops.push(win(at(6.9), 3.1, 424.05, 425.05, 4), win(at(11.1), 2.7, 424.05, 425.05, 3), win(at(14.6), 2.2, 424.05, 425.05, 3)); for (const u of [20.4, 23.9, 27.4, 30.9]) for (const y of [420.6, 424.05]) ops.push(win(at(u), 1.7, y, y + 0.95, 3)); } else for (let u = 2; u < len - 1.2; u += 3.5) for (const y of [420.6, 424.05]) if (!(i === 2 && y < 422)) ops.push(win(u, 1.7, y, y + 0.95, 3));
    wall(ctx, Q, 0, len, lo, roofY(-13), s, ops); if (near) box(B, Q, 0, len, roofY(-13) - 0.12, roofY(-13) + 0.05, 0, 0.12, K.trim, 'ftd');
    if (i === 1 && near) { B.use('paint'); inscription(B, Q, 'PARC DE MONTCHOISI', at(7.4), 425.95, 0.78, 0.05, K.letters); inscription(B, Q, 'PATINOIRE & PISCINE', at(0.35), 423.82, 0.56, 0.05, K.letters); }
  }
  // chimney with its steel pipe
  B.F = F; B.use('stone'); B.pat = -1; box(B, F, 16.35, 17.45, lo, 428.65, -14.75, -14, K.wall, 'blr'); box(B, F, 16.2, 17.6, 428.65, 428.85, -14.9, -13.6, K.trim, 'fblrt'); if (near) { B.use('paint'); const p = F(16.9, 0, -14.4); revolve(B, p[0], p[2], [[0.24, 428.8], [0.24, 430.1]], 8, K.steel, {}); }
  // low hall of the entrance: recess with blue doors, board with the prices, cash desk, flat roof with flowers
  const len = E.u1 - E.u0, Q = subFrame(F, E.u1, E.c0, -1, 0), x = (u) => E.u1 - u, [r0, r1] = [x(E.recess[1]), x(E.recess[0])], d = -1.4, yt = 421.35;
  const W = [win(x(-0.4), 2.8, 419.95, 421.3, 6), win(x(-3.7), 1.5, 419.95, 421.3, 3)].map((o) => ({ ...o, rows: 2 })); wall(ctx, Q, r1, len, lo, 421.95, s, W); wall(ctx, Q, 0, r0, lo, 421.95, s, []); B.F = Q; B.use('stone'); B.pat = -1; box(B, Q, r0, r1, yt, 421.95, d, 0, K.wall, 'fd'); for (const [u, k] of [[r0, 'r'], [r1, 'l']]) box(B, Q, u, u, lo, yt, d, 0, K.wall, k);
  B.pat = 0; box(B, Q, r0, r1, 418, 418.72, d, 0.35, K.kerb, 'ft'); B.pat = -1; box(B, Q, r0, r1, 418.7, yt, d - 0.05, d, K.wall, 'f');
  B.use('paint'); for (const [a, b, shut] of [[7.0, 5.0, 0], [4.9, 3.8, 1], [3.6, 1.6, 0]]) { const p = x(a), q = x(b); box(B, Q, p, q, 418.72, 421.2, d, d + 0.05, K.door, 'f'); if (shut) { if (near) for (let y = 418.85; y < 421; y += 0.16) box(B, Q, p + 0.05, q - 0.05, y, y + 0.02, d + 0.05, d + 0.055, scale(K.door, 0.6), 'f'); continue; } B.use('glass'); const m = near ? 4 : 1, w = (q - p) / m; for (let i = 0; i < m; i++) for (const [y0, y1] of [[419.0, 420.75], [420.83, 421.12]]) box(B, Q, p + i * w + 0.07, p + (i + 1) * w - 0.07, y0, y1, d + 0.05, d + 0.06, K.glass, 'f'); B.use('paint'); }
  B.F = F; B.use('stone'); box(B, F, E.u0 - 0.1, E.u1 + 0.1, 421.95, E.y, E.c0 - 0.55, E.c1, K.trim, 'blr'); B.pat = 0; box(B, F, E.u0 - 0.1, E.u1 + 0.1, E.y, E.y, E.c0 - 0.55, E.c1, K.slab, 't'); B.oquad(F(E.u0 - 0.1, 421.95, E.c0 - 0.55), F(E.u1 + 0.1, 421.95, E.c0 - 0.55), F(E.u1 + 0.1, 421.95, E.c0), F(E.u0 - 0.1, 421.95, E.c0), K.trim, [0, -1, 0]); B.pat = -1; box(B, F, E.u0, E.u1, lo, 421.95, E.c0, E.c1, K.wall, 'lr');
  if (near) {
    B.F = Q; B.use('paint'); for (let i = 0; i < 3; i++) box(B, Q, x(10.3) + i * 0.88, x(10.3) + i * 0.88 + 0.82, 419.55, 421.15, 0.02, 0.06, i === 2 ? mix(K.white, K.sea, 0.3) : K.white, 'flrtb'); box(B, Q, x(3.75), x(1.35), 421.42, 421.93, 0.5, 0.6, K.white, 'fblrtd'); inscription(B, Q, 'PATINOIRE-PISCINE', x(2.55), 421.62, 0.17, 0.605, K.letters);
    B.F = F; for (let u = E.u0 + 0.2, i = 0; u < E.u1 - 0.3; u += 0.42, i++) { const h = 0.16 + 0.12 * hash(i, 3), w = 0.24; box(B, F, u - w + 0.2, u + w + 0.2, E.y, E.y + h, E.c0 - 0.5, E.c0 - 0.2, hash(i, 9) > 0.3 ? mix(K.flower, K.red, hash(i, 5)) : K.leaf, 'fbtlr'); }
  }
  // the higher house beside it with the round bay over the basins, the low one towards the lawn
  B.F = F; B.use('stone'); B.pat = -1; { const [Q2, l2] = side([T.u1, T.c0], [T.u0, T.c0]); wall(ctx, Q2, 0, l2, lo, T.parapet, s, []); const [Q3, l3] = side([T.u0, T.c1], [T.u1, T.c1]); wall(ctx, Q3, 0, l3, lo, T.parapet, s, [win(1.4, 1.5, 418.4, 420.1, 2), win(1.3, 1.5, 421.3, 422.7, 3)]); const [Q4, l4] = side([T.u0, T.c0], [T.u0, T.c1]); wall(ctx, Q4, 0, l4, lo, T.parapet, s, [win(3, 1.6, 421, 422.3, 3), win(7, 1.6, 421, 422.3, 3)]); }
  B.F = F; B.use('stone'); B.pat = -1; box(B, F, T.u1 - 0.02, T.u1, lo, T.parapet, T.c0, T.c1, K.wall, 'r'); B.pat = 0; box(B, F, T.u0, T.u1, T.y, T.y, T.c0, T.c1, K.slab, 't'); if (near) { B.pat = -1; for (const k of [[T.u0, T.u1, T.c0, T.c0 + 0.2, 'ft'], [T.u0, T.u1, T.c1 - 0.2, T.c1, 'bt'], [T.u0, T.u0 + 0.2, T.c0, T.c1, 'rt']]) box(B, F, k[0], k[1], T.y, T.parapet, k[2], k[3], K.trim, k[4]); }
  { const uc = T.u1 - 1.9, r = 1.75, m = near ? 10 : 4, at = (i, y, q = r) => { const a = Math.PI * (1 - i / m); return F(uc + q * Math.cos(a), y, T.c1 + q * 0.8 * Math.sin(a)); }; for (let i = 0; i < m; i++) { const strip = (y0, y1, col, q) => B.quad(at(i, y0, q), at(i + 1, y0, q), at(i + 1, y1, q), at(i, y1, q), col); B.use('stone'); B.pat = -1; strip(420.3, 421.3, K.wall); strip(422.65, 423.3, K.wall); B.use('glass'); B.pat = 0; strip(421.3, 422.65, K.glass, r - 0.04); B.use('stone'); B.pat = -1; for (const [y, o] of [[420.3, [0, -1, 0]], [423.3, up]]) B.otri(at(i, y), at(i + 1, y), F(uc, y, T.c1), K.trim, o); if (near && i) { B.use('paint'); const p = at(i, 0), q = F.inv(p); box(B, F, q[0] - 0.05, q[0] + 0.05, 421.3, 422.65, q[2] - 0.05, q[2] + 0.02, K.white, 'flr'); } } }
  B.F = F; B.use('stone'); B.pat = -1; box(B, F, L.u0, L.u1, 417, L.y, L.c0, L.c1, K.wall, 'fbl'); B.use('paint'); box(B, F, L.u0 - 0.25, L.u1, L.y - 0.14, L.y + 0.02, L.c0 - 0.25, L.c1 + 0.25, K.copper, 'fblt');
  B.use('stone'); B.pat = -1; { const R = MO.annex.ring, y = MO.annex.y; for (let i = 0; i < 4; i++) { const a = R[i], b = R[(i + 1) % 4]; B.quad(F(b[0], 415, b[1]), F(a[0], 415, a[1]), F(a[0], y, a[1]), F(b[0], y, b[1]), K.wall); } B.pat = 0; B.oquad(...R.map(([u, c]) => F(u, y, c)), K.slab, up); }
}

function east(B, F, near) {
  const ctx = { B, near, plain: -1 }, C = MO.copper, N = MO.link, W = MO.wing, s = { pat: -1, col: K.wall, trim: K.trim, bar: K.white, reveal: scale(K.wall, 0.85) }, win = (u, w, y0, y1, cols) => ({ u, w, y0, y1, cols, rows: 1, trim: false, sill: false, depth: 0.12 });
  // high end under its copper roof, lower house with a flat roof beside it
  for (const [a, b, l] of [[[C.u1, C.c0], [C.u0, C.c0], 0], [[C.u1, C.c1], [C.u1, C.c0], 1], [[C.u0, C.c1], [C.u1, C.c1], 2]]) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), Q = subFrame(F, ...a, (b[0] - a[0]) / L, (b[1] - a[1]) / L); wall(ctx, Q, 0, L, l === 2 ? 417.4 : 416.2, C.y - 0.1, s, l === 2 ? [win(6.5, 1.6, 425.2, 426.4, 3)] : [win(2, 1.6, 424.2, 425.3, 3), win(5, 1.6, 424.2, 425.3, 3)]); }
  B.F = F; B.use('paint'); B.pat = 0; box(B, F, C.u0 - 0.1, C.u1 + 0.35, C.y - 0.16, C.y, C.c0 - 0.35, C.c1 + 0.35, K.copper, 'fblrt'); if (near) for (let u = C.u0 + 0.5; u < C.u1; u += 0.6) box(B, F, u - 0.015, u + 0.015, C.y, C.y + 0.03, C.c0 - 0.3, C.c1 + 0.3, scale(K.copper, 0.8), 'lrt');
  B.use('stone'); B.pat = -1; box(B, F, N.u0, N.u1, 416, N.y, N.c0, N.c1, K.wall, 'flr'); B.pat = 0; box(B, F, N.u0, N.u1, N.y, N.y, N.c0, N.c1, K.slab, 't'); if (near) { railing({ B, near }, F, [[N.u0 + 0.1, N.c0 + 0.4], [N.u0 + 0.1, N.c1 - 0.1], [N.u1 - 0.1, N.c1 - 0.1]], N.y, 1.0, K.steel, 0.9); B.F = F; B.use('glass'); B.pat = 0; for (const [a, b, y0, y1] of [[-0.6, 2.0, 418.5, 420.6], [3.6, 5.8, 418, 420.6], [-0.6, 5.8, 422.2, 423.6]]) box(B, F, N.u0 - 0.03, N.u0, y0, y1, a, b, K.glass, 'l'); }
  // stair up to the stand's end
  B.use('stone'); B.pat = 0; const n = near ? 12 : 1; for (let i = 0; i < n; i++) box(B, F, 65.3 + (i * 1.7) / n, N.u0, 417.7, 417.8 + (2.9 * (i + 1)) / n, -4.9, -3.2, K.concrete, 'lft');
  // changing rooms: white wall under a light sheet roof, band of windows below the eaves, doors, the painted wall towards the street
  const Q = subFrame(F, W.u0, W.c0, 0, 1), len = W.c1 - W.c0, O = [], y = 417.6; B.F = Q;      // (seen from the basins its u runs from the street to the stand: mirrored by using c as it is)
  for (let c = 1.6; c < len - 1; c += 2.6) O.push(win(c, 2.1, 420.95, 421.55, 3)); for (const c of [3.2, 8.5, 11, 16.5]) O.push({ ...win(c, 1.2, 417.8, 420.1, 1), kind: 'door', leaf: K.door });
  const Fw = subFrame(F, W.u0, W.c1, 0, -1); wall(ctx, Fw, 0, len, y - 0.5, W.y - 0.15, s, O.map((o) => ({ ...o, u: len - o.u })));
  B.F = Fw; B.use('paint'); B.pat = 0; const m0 = 0.6, m1 = 21.5; box(B, Fw, m0, m1, 418.35, 420.75, 0, 0.02, K.sea, 'f'); if (near) for (let i = 0; i < 36; i++) { const u = m0 + 0.3 + (m1 - m0 - 3.2) * hash(i, 1), w = 0.8 + 2.0 * hash(i, 2), v = 418.5 + 1.9 * hash(i, 3), h = 0.05 + 0.14 * hash(i, 4), col = [K.foam, K.weed, K.sand, K.foam][i % 4]; B.quad(Fw(u, v, 0.025), Fw(u + w * 0.5, v - h, 0.025), Fw(u + w, v + h * 0.4, 0.025), Fw(u + w * 0.45, v + h, 0.025), col); }
  B.F = F; B.use('stone'); B.pat = -1; box(B, F, W.u0, W.u1, 413.6, W.back - 0.1, W.c0, W.c1, K.wall, 'fr'); B.use('paint'); B.pat = 0; const a = W.u0 - 0.45, b = W.u1 + 0.15, r = (u) => W.y + ((W.back - W.y) * (u - W.u0)) / (W.u1 - W.u0), c0 = W.c0, c1 = W.c1 + 0.2;
  B.oquad(F(a, r(a), c0), F(b, r(b), c0), F(b, r(b), c1), F(a, r(a), c1), K.sheet, up); B.oquad(F(a, r(a) - 0.18, c0), F(W.u0, r(a) - 0.18, c0), F(W.u0, r(a) - 0.18, c1), F(a, r(a) - 0.18, c1), K.trim, [0, -1, 0]); for (const u of [a, b]) box(B, F, u, u, r(u) - 0.18, r(u) + 0.02, c0, c1, K.trim, u === a ? 'l' : 'r'); B.quad(F(a, r(a) - 0.18, c1), F(b, r(b) - 0.18, c1), F(b, r(b), c1), F(a, r(a), c1), K.trim);
  if (near) for (let c = c0 + 0.5; c < c1; c += 1) B.oquad(F(a, r(a) + 0.03, c - 0.02), F(b, r(b) + 0.03, c - 0.02), F(b, r(b) + 0.03, c + 0.02), F(a, r(a) + 0.03, c + 0.02), scale(K.sheet, 0.8), up);
}

export function buildMontchoisi(B, { lod = 'near' } = {}) {
  const near = lod !== 'far', F = moFrame(); B.pat = 0;
  decks(B, F, near); furniture(B, F, near); roof(B, F, near); stand(B, F, near); street(B, F, near); east(B, F, near);
  B.use('stone'); B.pat = 0; B.F = null; return B;
}

/** What carries and stops the bicycle (as pmColliders). The surveyed block of the stand and the changing rooms stays solid. */
export function moColliders() {
  const F = moFrame(), M = MO.field, S = MO.basins.small.at, G = MO.basins.big.at, xz = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; }, e = 1e-3;
  const deck = (u0, u1, c0, c1) => { const m = (c0 + c1) / 2, at = (u, v) => { const [x, z] = xz(u, m); return { x, z, y: deckY(v, m) }; }; return { pts: [at(u0, u0 + e), at(u1, u1 - e)], width: c1 - c0 }; }, rect = (a, b, c, d) => [xz(a, c), xz(b, c), xz(b, d), xz(a, d)];
  const strips = (u0, u1, c0, c1) => { const n = Math.ceil((c1 - c0) / 5), w = (c1 - c0) / n; return Array.from({ length: n }, (_, i) => deck(u0, u1, c0 + i * w, c0 + (i + 1) * w)); };   // (what keeps clear of a deck rounds its ends off by half its width)
  const rail = (a, b, up = 1.1) => { const y = Math.min(deckY(...a), deckY(...b)); return { a: xz(...a), b: xz(...b), y0: y - 0.4, y1: y + up }; }, [t0, t1, t2, t3] = MO.tent;
  return {
    decks: [...strips(MO.west, M.u0, -2, 51.2), ...strips(M.u1, MO.east, M.c0, 51.2), deck(M.u0, M.u1, M.c0, S[2] + 0.05), deck(M.u0, M.u1, G[3] - 0.05, 27.2), deck(M.u0, M.u1, 27.2, M.c1), ...strips(M.u0, S[0], S[2], S[3]), ...strips(G[1], M.u1, G[2], G[3])],
    circles: MO.palms.map((p) => ({ p: xz(...p), r: 0.7, y0: 416.5, y1: 420 })),
    solids: [...MO.chairs.flatMap(([c, R]) => R.map(([a, b]) => ({ ring: rect(a, b, c, c + 1.9), y0: 416.5, y1: 418, kind: 'prop' }))), { ring: rect(t0, t1, t2 + 0.4, t3), y0: 416.5, y1: 419.8, kind: 'prop' }],
    rails: [...moRims().map(([a, b]) => rail(a, b)), ...moFences().map(([a, b]) => rail(a, b)), rail([0, M.c0 - 0.02], [M.u1 - 0.6, M.c0 - 0.02])],
  };
}

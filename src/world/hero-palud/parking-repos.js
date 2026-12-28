// The front of the car park Mon-Repos, Avenue Mon-Repos 5 (w19, report 145 "parking is missing"): two storeys of windows behind steel fins over an open ground floor with the entrance of the car park,
// three bays of the Shell station and a garage. Owner: hero-palud. The park lies on its roof and stays; the strip of hill that stood in the hall is cut out of the picture (HOLES, terrain/ground-shader.js).
// Laser 2025: line of the front, parapet 512.03, railing 512.98, tops of the fins 510.6, sills 506.45 and 509.35, top of the yellow band 504.9, white board 505.1, blue board 505.6, floor inside the first 1.5 m.
// Photo of the city, its camera fitted to those points (5 cm): fins 0.58 m and windows 5.28 m apart, pillars 10.55 m apart, letters, boards, pumps, low white wall 7.5 m behind the front.
// ASSUMED: everything deeper in the hall (the second photo shows the car park's lanes, not where they lie: here they open behind the entrance), front of the shop, exit bay, the bay west of it, prices. The name of the
// garage's owner is left out: nobody knows whether it is still there. Frame: u along the front from its north-west end, seen left to right from the street, c outward.
import { box, makeFrame, rgb, hash, mix } from './geom.js';
import { strips, DETAIL } from './fronts.js';
import { letters } from './etraz.js';
import { write, textWidth } from './capitole-text.js';

const PITCH = 5.276, bay = (k) => 93.4 - 2 * PITCH * k;
export const RP = {
  o: [428.8, -605.3], t: [0.85205, 0.52346], L: 104.69, face: 0.15,
  roof: 512.03, rail: 512.98, soffit: 504.15, ceil: 504.62, rows: [[506.45, 507.62], [509.35, 510.45]],
  modules: 19, windows: [99.1, 103.55], fins: { u: 103.9, step: 0.5794, n: 9, y0: 506.3, y1: 510.6, c: 0.45 },
  pillars: [bay(0), bay(1), bay(2), bay(3), bay(4), bay(5)], pillar: 0.27, pillarC: -0.08,       // 93.4, 82.85, 72.3, 61.74, 51.19, 40.64
  east: 104.3, west: 40.64, back: -7.4, kiosk: [51.19, 61.74], shop: { u1: 70.4, c: -2.8 }, ramp: { u: [95.2, 103.2], deep: -12, rise: 1 },
  band: [51.0, 93.55, 504.3, 504.92], board: [96.17, 104.33, 504.25, 505.08], pumps: [82.85, 72.3], island: [-3.3, 0.25, 0.55], garage: [84, 92.5],
  letters: [['PARKING', 73.4, 84.3], ['MON', 88.1, 93.7], ['REPOS', 95.6, 103.8]], letterY: [510.86, 511.74],
  // [u, height] of the street at the front; the floor of the hall goes on from it
  floor: [[30, 502.02], [34, 501.8], [38, 501.57], [42, 501.36], [46, 501.12], [50, 500.99], [54, 500.88], [58, 500.8], [62, 500.72], [66, 500.66], [70, 500.62], [78, 500.6], [90, 500.63], [98, 500.68], [104.69, 500.74]],
};
export const rpFrame = () => makeFrame(RP.o, RP.t, [-RP.t[1], RP.t[0]]);
export const rpFloor = (u) => { const G = RP.floor; let i = 0; while (i < G.length - 2 && u > G[i + 1][0]) i++; const t = Math.max(0, (u - G[i][0]) / (G[i + 1][0] - G[i][0])); return G[i][1] + (G[i + 1][1] - G[i][1]) * t + 0.02; };
const at = (u, c) => [RP.o[0] + RP.t[0] * u - RP.t[1] * c, RP.o[1] + RP.t[1] * u + RP.t[0] * c];
/** Ground that must not be seen: the slope from the street up to the park, which stood in the hall: [x, z, x, z, half width, top, bottom] (terrain/ground-shader.js). */
export const HOLES = [[RP.west - 0.2, RP.L - 0.05, 0.05, RP.back - 0.3], [RP.ramp.u[0] - 0.2, RP.L - 0.05, RP.back - 0.3, RP.ramp.deep - 0.3]].map(([a, b, c0, c1]) => [...at(a, (c0 + c1) / 2), ...at(b, (c0 + c1) / 2), (c0 - c1) / 2, 511.35, 498]);

const K = {
  wall: rgb('#d9cb98'), wallD: rgb('#b7a978'), joint: rgb('#8f845f'), fin: rgb('#b9bcbd'), finD: rgb('#8d9193'), frame: rgb('#c9cccc'), blue: rgb('#1f86c8'), blueD: rgb('#cfd6d8'), sign: rgb('#1b3f9a'), white: rgb('#eceae4'), off: rgb('#d2d0c8'), foot: rgb('#58657a'),
  yellow: rgb('#f3c312'), red: rgb('#d42a1c'), redD: rgb('#a81f16'), black: rgb('#17181a'), dark: rgb('#26282a'), grey: rgb('#6d747a'), greyD: rgb('#454a50'), conc: rgb('#a7a49b'), ceil: rgb('#b7b5ae'), floor: rgb('#83817b'), green: rgb('#2f8f57'),
  lamp: rgb('#cfd2cc'), paint: rgb('#d8d6cc'), rail: rgb('#7d8588'), tank: rgb('#2d6cab'), ramp: rgb('#8b8982'), roof: rgb('#7b7a78'),
};
const PANE = [rgb('#1f262b'), rgb('#2b343a'), rgb('#171c20'), rgb('#39434a')];

export function buildParkingRepos(B, { lod = 'near' } = {}) {
  const near = lod !== 'far', F = rpFrame(), ctx = { B, F, near }; B.F = F; B.use('paint'); B.pat = -1;
  storeys(ctx); ground(ctx); hall(ctx); boards(ctx); if (near) { station(ctx); carpark(ctx); garage(ctx); }
  B.pat = 0;
}
const plane = (B, F, u0, u1, y0, y1, c, col) => box(B, F, u0, u1, y0, y1, c - 0.01, c, col, 'f');

/** The two storeys: rendered wall, windows in groups of eight, steel fins from the lower sill to over the upper head, parapet with its railing, the blue letters. */
function storeys({ B, F, near }) {
  const { L, face: c, rows: [[a, b], [d, e]], roof, soffit, windows: [w0, w1], modules: n } = RP, X = RP.fins, wins = Array.from({ length: n }, (_, k) => [w0 - k * PITCH, w1 - k * PITCH]).reverse();
  for (const [y0, y1] of [[soffit, a], [b, d], [e, roof]]) plane(B, F, 0, L, y0, y1, c, K.wall);
  box(B, F, 0, L, soffit, roof, -0.05, c, K.wall, 'lr'); box(B, F, 0, L, roof - 0.5, roof, -0.4, c, K.wallD, near ? 'tb' : 't');
  for (const [y0, y1] of [[a, b], [d, e]]) {
    let u = 0; for (const [p, q] of [...wins, [L, L]]) { plane(B, F, u, p, y0, y1, c, K.wall); u = q; }
    for (const [k, [p, q]] of wins.entries()) {
      if (!near) { B.use('glass'); plane(B, F, p, q, y0, y1, c - 0.02, PANE[k % 3]); B.use('paint'); continue; }
      const g = c - 0.16, m = (q - p) / 8; for (const [s, f] of [[p, 'r'], [q, 'l']]) box(B, F, s, s, y0, y1, g, c, K.wallD, f); box(B, F, p, q, y0, y0, g, c + 0.06, K.frame, 't'); box(B, F, p, q, y1, y1, g, c, K.wallD, 'd');
      B.use('glass'); for (let i = 0; i < 8; i++) plane(B, F, p + i * m + 0.03, p + (i + 1) * m - 0.03, y0 + 0.04, y1 - 0.03, g + 0.01, PANE[Math.floor(hash(k * 9 + i, Math.round(y0)) * 4)]); B.use('paint');
      for (let i = 0; i <= 8; i++) box(B, F, p + i * m - 0.03, p + i * m + 0.03, y0, y1, g, g + 0.05, K.frame, 'f'); plane(B, F, p, q, y0 + 0.2, y0 + 0.25, g + 0.055, K.frame); box(B, F, p, q, y0 - 0.05, y0, c, c + 0.06, K.frame, 'fd');
    }
  }
  if (near) { // joints of the slabs
    for (let k = 0; k <= n; k++) { const u = (w0 + w1 - PITCH) / 2 - (k - 1) * PITCH; if (u > 0.3 && u < L - 0.2) plane(B, F, u - 0.012, u + 0.012, soffit, roof - 0.02, c + 0.004, K.joint); } for (const y of [505.55, 508.45, 510.72]) plane(B, F, 0, L, y - 0.01, y + 0.01, c + 0.003, K.joint);
  }
  if (near) for (let k = 0; k < n; k++) for (let i = 0; i < X.n; i++) { const u = X.u - k * PITCH - i * X.step; box(B, F, u - 0.035, u + 0.035, X.y0, X.y1, c + 0.08, X.c, K.fin, 'flrt'); }
  else for (let k = 0; k < n; k++) for (let i = 0; i < 3; i++) { const u = X.u - k * PITCH - (1 + 3 * i) * X.step; plane(B, F, u - 0.1, u + 0.1, X.y0, X.y1, X.c - 0.1, mix(K.fin, K.wall, 0.35)); }
  // railing at the edge of the park
  for (const y of near ? [512.5, RP.rail - 0.05] : [RP.rail - 0.05]) box(B, F, 0, L, y, y + 0.05, -0.45, -0.4, K.rail, near ? 'fbt' : 'ft'); for (let u = 0.3; u < L; u += near ? PITCH / 2 : PITCH * 2) box(B, F, u - 0.03, u + 0.03, roof, RP.rail - 0.05, -0.46, -0.4, K.rail, near ? 'fblr' : 'f');
  // the blue letters, standing off the wall on their pale sides
  const [y0, y1] = RP.letterY, h = y1 - y0; for (const [text, p, q] of RP.letters) {
    const k = (q - p) / letters(B, F, text, 0, 0, h, 0, null, 0.2, false), S = (z) => { const o = F(p, 0, z); return makeFrame([o[0], o[2]], [F.t[0] * k, F.t[1] * k], F.n); };
    if (near) letters(B, S(0.34), text, 0.02, y0 - 0.03, h, 0, K.blueD, 0.24); letters(B, S(0.4), text, 0, y0, h, 0, K.blue, 0.2); B.F = F;
  }
}

/** Street level: pillars, closed walls at both ends, the bay with bars. */
function ground({ B, F, near }) {
  const { soffit: s, west, face: c, pillars, pillar: r, pillarC: m, L, east } = RP, low = 500, bars = west - 2 * PITCH;
  plane(B, F, 0, bars, low, s, c, K.wall); box(B, F, east, L, low, s, -0.6, c, K.wall, 'flr'); // (the street climbs along the closed part)
  plane(B, F, bars, west, low, rpFloor(bars) + 0.75, c, K.wall); plane(B, F, bars, west, low, s, -0.25, K.black); if (near) for (let u = bars + 0.25; u < west - 0.2; u += 0.3) box(B, F, u - 0.02, u + 0.02, 502, s, 0.02, 0.07, K.finD, 'flr');
  for (const u of [...pillars, bars]) { const y = rpFloor(u), h = near ? y + 0.5 : y; box(B, F, u - r, u + r, h, s + 0.05, m - r, m + r, K.white, 'fblr'); if (near) box(B, F, u - r - 0.01, u + r + 0.01, y - 0.4, h, m - r - 0.01, m + r + 0.01, K.foot, 'fblrt'); }
}

/** The hall: floor, ceiling with beams and lamps, walls. */
function hall({ B, F, near }) {
  const { west, east, back, ceil, soffit, kiosk: [k0, k1], shop, ramp, face } = RP, us = near ? [west, ...RP.floor.map((g) => g[0]).filter((u) => u > west + 0.5 && u < east - 0.5), east] : [west, 50, 62, east];
  const up = [0, 1, 0]; for (let i = 0; i + 1 < us.length; i++) { const [a, b] = [us[i], us[i + 1]], ya = rpFloor(a), yb = rpFloor(b); B.oquad(F(a, ya, 0.12), F(b, yb, 0.12), F(b, yb, back), F(a, ya, back), K.floor, up); }
  B.oquad(F(west, ceil, face), F(east, ceil, face), F(east, ceil, back), F(west, ceil, back), K.ceil, [0, -1, 0]); box(B, F, west, east, soffit, ceil, -0.35, face, K.wall, 'bd');
  const lo = 500.3, wall = (a, b) => plane(B, F, a, b, lo, ceil, back, K.off); wall(west, k0); wall(k1, ramp.u[0]); wall(ramp.u[1], east); plane(B, F, ...ramp.u, 503.6, ceil, back, K.off);
  for (const [u, d] of [[west, 1], [east, -1]]) B.oquad(F(u, lo, back), F(u, lo, -0.3), F(u, ceil, -0.3), F(u, ceil, back), K.off, F.dir(d, 0, 0));
  // the closed block of the station: its white front stands between the pillars, the shop further back
  plane(B, F, k0, k1, lo, soffit, 0.1, K.white); B.oquad(F(k0, lo, back), F(k0, lo, 0.1), F(k0, ceil, 0.1), F(k0, ceil, back), K.off, F.dir(-1, 0, 0)); B.oquad(F(k1, lo, shop.c), F(k1, lo, 0.1), F(k1, ceil, 0.1), F(k1, ceil, shop.c), K.off, F.dir(1, 0, 0));
  plane(B, F, k1, shop.u1, lo, ceil, shop.c, near ? K.white : K.greyD); B.oquad(F(shop.u1, lo, back), F(shop.u1, lo, shop.c), F(shop.u1, ceil, shop.c), F(shop.u1, ceil, back), K.off, F.dir(1, 0, 0));
  // lanes of the car park behind the entrance: they climb away into the dark
  { const [a, b] = ramp.u, y = rpFloor(99), d = ramp.deep, q = (u, s) => B.oquad(F(u, y - 0.3, back), F(u, y - 0.3, d), F(u, 503.6, d), F(u, 503.6, back), K.off, F.dir(s, 0, 0)); B.oquad(F(a, y, back), F(b, y, back), F(b, y + ramp.rise, d), F(a, y + ramp.rise, d), K.ramp, up); B.oquad(F(a, 503.6, back), F(b, 503.6, back), F(b, 503.6, d), F(a, 503.6, d), K.ceil, [0, -1, 0]); plane(B, F, a, b, y, 503.6, d, K.dark); q(a, 1); q(b, -1); }
  if (!near) return;
  for (let u = 98.65; u > west + 1; u -= PITCH) if (u < k0 - 0.3 || u > k1 + 0.3) box(B, F, u - 0.17, u + 0.17, 504.3, ceil, back, -0.35, K.ceil, 'lrd');
  B.use('neon'); for (let u = 101.3; u > west + 1; u -= PITCH) if (u < k0 - 0.3 || u > k1 + 0.3) for (const c of u > k1 && u < shop.u1 ? [-1.6] : [-2, -5]) box(B, F, u - 0.65, u + 0.65, ceil - 0.09, ceil - 0.03, c - 0.06, c + 0.06, K.lamp, 'fbd'); for (const c of [-8.6, -10.6]) for (const u of [97.2, 101.2]) box(B, F, u - 0.65, u + 0.65, 503.5, 503.56, c - 0.06, c + 0.06, K.lamp, 'fbd'); B.use('paint');
}

const roundSign = (B, F, u, y, c, r) => { for (const [q, col, e] of [[r, K.red, 0], [r * 0.72, K.white, 0.006]]) { const P = Array.from({ length: 14 }, (_, i) => F(u + q * Math.cos((i * Math.PI) / 7), y + q * Math.sin((i * Math.PI) / 7), c + e)); for (let i = 1; i < 13; i++) B.otri(P[0], P[i], P[i + 1], col, F.dir(0, 0, 1)); } plane(B, F, u - r * 0.42, u + r * 0.42, y - r * 0.12, y + r * 0.12, c + 0.022, K.black); };
/** The blue square with the P under its roof, for a covered car park. */
export const pSign = (B, F, u0, u1, y0, y1, c) => { plane(B, F, u0, u1, y0, y1, c, K.sign); const w = u1 - u0, h = y1 - y0, m = (u0 + u1) / 2, t = 0.05 * h; write(B, F, 'P', m - 0.15 * h, y0 + 0.13 * h, 0.5 * h, c + 0.006, K.white, 0.11 * h); for (const s of [-1, 1]) B.oquad(F(m, y0 + 0.88 * h - t, c + 0.006), F(m + s * 0.4 * w, y0 + 0.71 * h - t, c + 0.006), F(m + s * 0.4 * w, y0 + 0.71 * h + t, c + 0.006), F(m, y0 + 0.88 * h + t, c + 0.006), K.white, F.dir(0, 0, 1)); };
/** A board that stands out from the wall at u, written on both sides: draw(B, frame) with u from 0 to its width. */
function blade(B, F, u, c0, c1, y0, y1, col, draw) {
  box(B, F, u - 0.09, u + 0.09, y0, y1, c0, c1, col, 'fblrtd');
  for (const s of [1, -1]) { const o = F(u + s * 0.095, 0, s > 0 ? c1 : c0), Q = makeFrame([o[0], o[2]], [-F.n[0] * s, -F.n[1] * s], [F.t[0] * s, F.t[1] * s]); B.F = Q; draw(B, Q); } B.F = F;
}
/** The shell, drawn by hand: red rim, yellow field, seven red ribs. (m, y): middle of its foot, h its height. */
function shell(B, F, m, y, h, c) {
  const fan = (k, col, e) => { const P = [[-0.2, 0], [0.2, 0], [0.24, 0.17], [0.44, 0.24], ...Array.from({ length: 13 }, (_, i) => { const a = -0.1 + ((Math.PI + 0.2) * i) / 12; return [0.56 * Math.cos(a), 0.47 + 0.53 * Math.sin(a)]; }), [-0.44, 0.24], [-0.24, 0.17]].map(([p, q]) => F(m + p * h * k, y + (0.45 + (q - 0.45) * k) * h, c + e)), o = F(m, y + 0.45 * h, c + e); P.forEach((p, i) => B.otri(o, p, P[(i + 1) % P.length], col, F.dir(0, 0, 1))); };
  fan(1, K.red, 0); fan(0.86, K.yellow, 0.005);
  for (let i = -3; i <= 3; i++) { const a = Math.PI / 2 - i * 0.4, p = [m + 0.03 * i * h, y + 0.16 * h], q = [m + 0.47 * h * Math.cos(a), y + (0.45 + 0.46 * Math.sin(a)) * h], w = 0.018 * h; B.oquad(F(p[0] - w * 0.6, p[1], c + 0.01), F(p[0] + w * 0.6, p[1], c + 0.01), F(q[0] + w, q[1], c + 0.01), F(q[0] - w, q[1], c + 0.01), K.red, F.dir(0, 0, 1)); }
}

/** Boards on the front: yellow band with the red line, white board of the car park, blue board, sign of the station, board of the garage. */
function boards({ B, F, near }) {
  const c = RP.face, [a, b, y0, y1] = RP.band; box(B, F, a, b, y0 + 0.13, y1, c, 0.42, K.yellow, near ? 'flrt' : 'ft'); box(B, F, a, b, y0, y0 + 0.13, c, 0.44, K.red, near ? 'flrd' : 'f');
  const [p, q, z0, z1] = RP.board; box(B, F, p, q, z0, z1, c, 0.3, K.white, near ? 'flrtd' : 'f');
  if (!near) { box(B, F, 82.7, 93, 505.35, 506.05, c, 0.35, mix(K.yellow, K.white, 0.4), 'f'); for (const u of [p + 0.05, q - 0.75]) plane(B, F, u, u + 0.7, z0 + 0.06, z1 - 0.06, 0.31, K.sign); box(B, F, 82.35, 82.45, 505.1, 507.2, 0.3, 1.7, K.white, 'flr'); box(B, F, 95.5, 95.7, 504.35, 505.65, 0.3, 1.45, K.sign, 'flr'); return; }
  pSign(B, F, p + 0.06, p + 0.76, z0 + 0.06, z1 - 0.06, 0.31); pSign(B, F, q - 0.76, q - 0.06, z0 + 0.06, z1 - 0.06, 0.31); write(B, F, 'OUVERT', (p + q) / 2, z0 + 0.46, 0.29, 0.31, K.black, 0.062, true); write(B, F, '24 h sur 24 h / 7 jours sur 7', (p + q) / 2, z0 + 0.13, 0.21, 0.31, K.black, 0.036, true);
  write(B, F, 'Shell', 83.6, y0 + 0.02, 0.56, 0.45, K.red, 0.11);
  box(B, F, 82.7, 93, 505.35, 506.05, c, 0.33, K.white, 'flrtd'); plane(B, F, 86, 92.95, 505.4, 506, 0.34, K.yellow); write(B, F, 'GARAGE', 84.3, 505.55, 0.32, 0.345, K.sign, 0.06, true); write(B, F, 'Vente service et réparation toutes marques', 89.45, 505.6, 0.24, 0.35, K.sign, 0.03, true);
  blade(B, F, 82.4, 0.3, 1.7, 505.05, 507.25, K.white, (_, Q) => { shell(B, Q, 0.7, 506, 1.05, 0.005); plane(B, Q, 0, 1.4, 505.05, 505.75, 0.006, K.grey); write(B, Q, 'Self Service', 0.7, 505.33, 0.17, 0.012, K.white, 0.026, true); });
  blade(B, F, 95.6, 0.3, 1.45, 504.35, 505.65, K.sign, (_, Q) => { pSign(B, Q, 0.06, 0.62, 505.0, 505.6, 0.005); write(B, Q, '24 h', 0.68, 505.36, 0.15, 0.012, K.white, 0.022); plane(B, Q, 0.3, 0.85, 504.36, 504.52, 0.006, K.green); letters(B, Q, 'LIBRE', 0.36, 504.39, 0.1, 0.012, K.white, 0.16); const k = Q.dir(0, 0, 1); B.oquad(Q(0.35, 504.95, 0.012), Q(0.41, 505, 0.012), Q(0.88, 504.68, 0.012), Q(0.82, 504.63, 0.012), K.white, k); B.otri(Q(0.99, 504.58, 0.012), Q(0.93, 504.8, 0.012), Q(0.76, 504.57, 0.012), K.white, k); });
  for (const u of RP.pillars.slice(0, 4)) roundSign(B, F, u, 503.75, RP.pillarC + RP.pillar + 0.012, 0.2);
}

/** The station: islands with their pumps at two pillars, white front with its windows, price board, shop with gas bottles. */
function station({ B, F }) {
  const [c0, c1, r] = RP.island;
  for (const u of RP.pumps) {
    const y = rpFloor(u), t = y + 0.14; box(B, F, u - r, u + r, y - 0.2, t, c0, c1, K.conc, 'fblrt'); for (const [a, b] of [[c0, c0 + 0.12], [c1 - 0.12, c1]]) box(B, F, u - r, u + r, t, t + 0.004, a, b, K.yellow, 't');
    // cabinet with the card reader behind the pillar, then the pump with its head and hoses
    box(B, F, u - 0.3, u + 0.3, t, t + 1.35, -1.0, -0.42, K.grey, 'fblrt'); for (const s of [-1, 1]) { box(B, F, u + s * 0.3, u + s * 0.312, t + 0.75, t + 1.2, -0.85, -0.57, K.red, s > 0 ? 'r' : 'l'); }
    box(B, F, u - 0.34, u + 0.34, t, t + 1.0, -2.45, -1.35, K.greyD, 'fblrt'); box(B, F, u - 0.3, u + 0.3, t + 1.0, t + 1.65, -2.4, -1.4, K.white, 'fblrt'); box(B, F, u - 0.26, u + 0.26, t + 1.65, t + 2.15, -2.35, -1.45, K.grey, 'fblr'); box(B, F, u - 0.4, u + 0.4, t + 2.15, t + 2.65, -2.5, -1.3, K.red, 'fblrtd');
    for (const s of [-1, 1]) {
      const f = s > 0 ? 'r' : 'l'; box(B, F, u + s * 0.3, u + s * 0.31, t + 1.2, t + 1.52, -2.2, -1.6, K.black, f); box(B, F, u + s * 0.4, u + s * 0.41, t + 2.3, t + 2.5, -2.3, -1.5, K.yellow, f);
      for (let i = 0; i < 4; i++) { const c = -2.28 + i * 0.26, col = [K.green, K.green, K.black, K.yellow][i]; box(B, F, u + s * 0.34, u + s * 0.42, t + 0.62, t + 0.92, c, c + 0.12, col, s > 0 ? 'fbrtd' : 'fbltd'); box(B, F, u + s * 0.38, u + s * 0.41, t + 0.12, t + 0.64, c + 0.04, c + 0.07, K.black, s > 0 ? 'fbr' : 'fbl'); }
    }
    box(B, F, u - 0.2, u + 0.2, t, t + 0.75, -3.1, -2.75, K.tank, 'fblrt');
  }
  // white front between the pillars: two tall windows of the machines, the small yellow board over the slot, a grey door
  const [k0, k1] = RP.kiosk, y = rpFloor(57), c = 0.1; box(B, F, k0 + 0.27, k1 - 0.27, 500.4, y + 0.3, c, 0.14, K.grey, 'ft');
  for (const [a, b] of [[53.9, 54.7], [57.9, 58.6]]) { box(B, F, a, b, y + 1.0, y + 2.1, c, c + 0.06, K.yellow, 'flrtd'); B.use('glass'); plane(B, F, a + 0.1, b - 0.1, y + 1.1, y + 2, c + 0.07, rgb('#24507e')); B.use('paint'); }
  box(B, F, 55.4, 57.2, y + 1.95, y + 2.3, c, 0.25, K.yellow, 'flrtd'); write(B, F, 'Shell', 56.3, y + 2.04, 0.18, 0.256, K.red, 0.034, true); box(B, F, 55.95, 56.65, y + 0.95, y + 1.75, c, 0.16, K.grey, 'flrtd'); plane(B, F, 56.05, 56.55, y + 1.35, y + 1.65, 0.166, K.tank); box(B, F, 59.7, 60.7, y, y + 2.05, c, 0.13, K.off, 'flrt'); plane(B, F, 60.5, 60.56, y + 0.95, y + 1.1, 0.16, K.greyD);
  // price board beside the pillar, then the shop: red and yellow head, glass, bottles in their racks
  { const u0 = k1 + 0.35, f = rpFloor(u0); box(B, F, u0, u0 + 1.05, f + 0.2, f + 2.35, -0.35, -0.2, K.sign, 'fblrt'); plane(B, F, u0, u0 + 1.05, f + 1.98, f + 2.35, -0.194, K.yellow); shell(B, F, u0 + 0.52, f + 2.01, 0.3, -0.19); for (const [i, [name, col]] of [['95', K.green], ['98', K.green], ['D', K.black]].entries()) { const v = f + 1.5 - i * 0.5; plane(B, F, u0 + 0.06, u0 + 0.99, v, v + 0.38, -0.194, K.greyD); plane(B, F, u0 + 0.1, u0 + 0.38, v + 0.06, v + 0.32, -0.188, col); digits(B, F, name, u0 + 0.13, v + 0.1, 0.17, -0.18, K.white); digits(B, F, ['1.79', '1.89', '1.88'][i], u0 + 0.46, v + 0.08, 0.22, -0.18, K.yellow); } }
  const S = RP.shop, a = k1 + 1.6, g = rpFloor(66); box(B, F, k1, S.u1, g + 2.5, g + 2.85, S.c, S.c + 0.12, K.yellow, 'fd'); box(B, F, k1, S.u1, g + 2.38, g + 2.5, S.c, S.c + 0.13, K.red, 'fd'); write(B, F, 'Shop', 66, g + 2.56, 0.22, S.c + 0.126, K.red, 0.04, true);
  B.use('glass'); for (let i = 0; i < 4; i++) plane(B, F, a + i * 1.7 + 0.05, a + (i + 1) * 1.7 - 0.05, g + (i === 2 ? 0.05 : 0.7), g + 2.35, S.c + 0.02, PANE[i % 3]); B.use('paint'); for (let i = 0; i <= 4; i++) box(B, F, a + i * 1.7 - 0.05, a + i * 1.7 + 0.05, g, g + 2.38, S.c, S.c + 0.07, K.red, 'flr');
  for (const [u, n] of [[a + 0.1, 4], [a + 1.85, 4]]) { box(B, F, u, u + 1.5, g, g + 0.1, S.c + 0.1, S.c + 0.65, K.greyD, 'flrt'); for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) box(B, F, u + 0.05 + i * 0.36, u + 0.36 + i * 0.36, g + 0.1 + j * 0.62, g + 0.66 + j * 0.62, S.c + 0.18, S.c + 0.5, [K.tank, K.yellow, K.red, K.off][Math.floor(hash(i, j, Math.round(u)) * 4)], 'flrt'); }
}
const SEG = { 0: 'abcdef', 1: 'bc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', 5: 'acdfg', D: 'abcdef' };
/** Numbers of the price board: seven strokes. */
function digits(B, F, text, u, y, h, c, col) {
  const w = h * 0.5, t = h * 0.13; for (const ch of text) { if (ch === '.') { plane(B, F, u, u + t, y, y + t, c, col); u += 2 * t; continue; }
    const S = { a: [0, w, h - t, h], b: [w - t, w, h / 2, h], c: [w - t, w, 0, h / 2], d: [0, w, 0, t], e: [0, t, 0, h / 2], f: [0, t, h / 2, h], g: [0, w, (h - t) / 2, (h + t) / 2] }; for (const s of SEG[ch]) { const [p, q, r, v] = S[s]; plane(B, F, u + p, u + q, y + r, y + v, c, col); } u += w + 1.6 * t; }
}

/** Entrance of the car park: kerb and red post between the lanes, ticket columns, red and white bars, arrows; the raised bar of the exit. */
function carpark({ B, F }) {
  const [a, b] = RP.ramp.u, m = (a + b) / 2, y = rpFloor(m), c = RP.back, bar = (u0, u1, v, z) => { const n = Math.max(2, Math.round(Math.abs(u1 - u0) / 0.45)); for (let i = 0; i < n; i++) box(B, F, Math.min(u0 + ((u1 - u0) * i) / n, u0 + ((u1 - u0) * (i + 1)) / n), Math.max(u0 + ((u1 - u0) * i) / n, u0 + ((u1 - u0) * (i + 1)) / n), v, v + 0.1, z, z + 0.05, i % 2 ? K.red : K.white, 'fbtd'); };
  box(B, F, m - 0.18, m + 0.18, y - 0.1, y + 0.15, c - 1, c + 1.2, K.paint, 'fblrt'); box(B, F, m - 0.05, m + 0.05, y + 0.15, y + 2.3, c - 0.05, c + 0.05, K.red, 'fblr'); for (let i = 0; i < 4; i++) box(B, F, m - 0.12, m + 0.12, y + 0.15 + i * 0.16, y + 0.31 + i * 0.16, c - 0.12, c + 0.12, i % 2 ? K.white : K.red, 'fblrt');
  for (const [s, e] of [[a, m - 0.2], [b, m + 0.2]]) { const d = Math.sign(e - s); box(B, F, s + d * 0.4 - 0.17, s + d * 0.4 + 0.17, y, y + 1.2, c + 0.1, c + 0.45, K.tank, 'fblrt'); plane(B, F, s + d * 0.4 - 0.11, s + d * 0.4 + 0.11, y + 0.8, y + 1.05, c + 0.456, K.yellow); bar(s + d * 0.6, e, y + 0.95, c + 0.2); for (let i = 0; i < 4; i++) box(B, F, s + d * 0.1 - 0.06, s + d * 0.1 + 0.06, y + i * 0.3, y + (i + 1) * 0.3, c, c + 0.06, i % 2 ? K.white : K.red, 'flr'); }
  const arrow = (u, c0) => { const v = rpFloor(u) + 0.012, up = [0, 1, 0]; B.oquad(F(u - 0.08, v, c0), F(u + 0.08, v, c0), F(u + 0.08, v, c0 - 1.6), F(u - 0.08, v, c0 - 1.6), K.paint, up); B.otri(F(u - 0.28, v, c0 - 1.6), F(u + 0.28, v, c0 - 1.6), F(u, v, c0 - 2.4), K.paint, up); }; for (const u of [m - 2, m + 2]) arrow(u, -4);
  plane(B, F, a, b, 503.6, 503.95, c + 0.01, K.sign); write(B, F, 'P', a + 0.5, 503.66, 0.22, c + 0.02, K.white, 0.04); write(B, F, 'ENTREE', m, 503.67, 0.2, c + 0.02, K.white, 0.035, true);
  // the exit, two bays further on beyond the white front: the bar is up
  const u = RP.kiosk[0] - 0.75, v = rpFloor(u); box(B, F, u - 0.17, u + 0.17, v, v + 1.1, -5.9, -5.55, K.tank, 'fblrt'); for (let i = 0; i < 6; i++) box(B, F, u - 0.03, u + 0.03, v + 1.1 + i * 0.35, v + 1.45 + i * 0.35, -5.75, -5.69, i % 2 ? K.white : K.red, 'fblr');
  { const w = 45.4; plane(B, F, w - 2, w + 2, rpFloor(w), 503.7, RP.back + 0.02, K.dark); for (let i = 1; i < 9; i++) plane(B, F, w - 2, w + 2, rpFloor(w) + i * 0.28, rpFloor(w) + i * 0.28 + 0.02, RP.back + 0.03, K.greyD); plane(B, F, w - 1.1, w + 1.1, 503.78, 504.1, RP.back + 0.02, K.sign); write(B, F, 'SORTIE', w, 503.85, 0.18, RP.back + 0.03, K.white, 0.032, true); }
}

/** The garage behind the pumps: low white wall, windows, the yellow band with its writing, two gates. */
function garage({ B, F }) {
  const c = RP.back, [g0, g1] = RP.garage, u0 = RP.shop.u1 + 0.4, u1 = RP.ramp.u[0] - 0.6, y = rpFloor(80), W = (g1 - g0 - 0.6) / 2;
  plane(B, F, u0, u1, 503.3, 503.75, c + 0.03, K.yellow); write(B, F, 'Garage   Mécanique   Pneus', (u0 + u1) / 2, 503.43, 0.2, c + 0.036, K.black, 0.03, true);
  for (let u = u0; u + 1.8 < g0; u += 1.9) { B.use('glass'); for (const [a, b] of [[y + 1.15, y + 1.85], [y + 1.92, y + 2.5]]) plane(B, F, u + 0.05, u + 1.85, a, b, c + 0.02, PANE[Math.floor(hash(Math.round(u), Math.round(a)) * 4)]); B.use('paint'); box(B, F, u - 0.03, u + 0.05, y + 1.1, y + 2.55, c, c + 0.05, K.white, 'flr'); }
  box(B, F, u0, g0 - 0.2, y, y + 1.1, c, c + 0.12, K.white, 'flrt');
  for (const a of [g0, g0 + W + 0.6]) { box(B, F, a, a + W, y, 503.2, c, c + 0.05, K.finD, 'flrt'); for (let i = 1; i < 6; i++) plane(B, F, a, a + W, y + i * 0.42, y + i * 0.42 + 0.025, c + 0.055, K.greyD); B.use('glass'); for (let i = 0; i < 4; i++) plane(B, F, a + 0.2 + (i * (W - 0.2)) / 4, a + ((i + 1) * (W - 0.2)) / 4, y + 1.3, y + 1.64, c + 0.06, PANE[i % 4]); B.use('paint'); }
}

const run = () => [[[0, 0], [RP.L, 0]]];
/** Rings of the strip with the surveyed front. The roof under the park stays. */
export const rpHide = () => strips(rpFrame(), run(), 0.75, 0.45), rpDetails = () => strips(rpFrame(), run(), DETAIL, 0.8);
/** Lowest ceiling over (x, z) for the camera, or null. */
export const rpCeiling = () => { const F = rpFrame(); return (x, z) => { const [u, , c] = F.inv([x, 0, z]); return u > RP.west && u < RP.east && c > RP.back && c < 0.4 ? RP.soffit - 0.1 : null; }; };
/** The block has no outline in the collider (it lies under the park): only the hill stopped a rider. The floor of the hall runs under it (addTunnel), what closes the hall stands here. */
export function rpColliders() {
  const { west, east, back, ceil, kiosk: [k0, k1], shop, pillars, pillar: r, pillarC: m, pumps, island: [c0, c1, w] } = RP, ring = (a, b, c, d) => [[a, c], [b, c], [b, d], [a, d]].map(([u, v]) => at(u, v)), solid = (a, b, c, d, y1 = ceil, kind = 'building') => ({ ring: ring(a, b, c, d), y0: 499.5, y1, kind });
  const us = [west, ...RP.floor.map((g) => g[0]).filter((u) => u > west + 0.5 && u < east - 0.5), east], strips = [-0.5, -2.45, -4.4, -6.35].map((c) => ({ pts: us.map((u) => { const [x, z] = at(u, c); return { x, z, y: rpFloor(u), top: ceil }; }), width: 2.1 }));
  return {
    strips, decks: [],
    solids: [{ ...solid(0, west, -0.4, 0.15), y1: RP.roof }, solid(k0, k1, back, 0.12), solid(k1 - 0.1, shop.u1, back, shop.c), solid(k1, k1 + 1.5, -0.4, -0.15, 503.2), solid(k1 + 1.6, shop.u1, shop.c - 0.1, shop.c + 0.7, 502), solid(west - 0.4, east + 0.4, back - 0.4, back), solid(east, RP.L, back, 0.15), solid(west - 0.4, west, back, 0.15),
      solid((RP.ramp.u[0] + RP.ramp.u[1]) / 2 - 0.18, (RP.ramp.u[0] + RP.ramp.u[1]) / 2 + 0.18, back, back + 1.2, 503), solid(k0 - 0.95, k0 - 0.55, -5.95, -5.5, 503.5),
      ...pumps.map((u) => solid(u - 0.45, u + 0.45, c0 + 0.1, -0.35, 503.4, 'prop')), ...pillars.map((u) => solid(u - r, u + r, m - r, m + r, ceil, 'prop'))],
  };
}

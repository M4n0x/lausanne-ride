// The deck, the frames, the paling and the lamps of the Place de la Riponne as one mesh: pure geometry, Node-safe. Owner: riponne.
import earcut from 'earcut';
import { kiosk } from './kiosk.js';
import { tier, T, N, TOPS, DECK, FOOT, BACK, STAGE, RAISED, FRAMES, DRUM, TABLE, RUNS, PALING_H, BENCH, LAMPS, LAMP_H, circle } from './plan.js';

/** Kinds of surface (aMat.x); aMat.yz: metres across and along the boards. */
export const K = { PLAIN: 0, BOARDS: 1, STAGE: 2, STEEL: 3 };
const WOOD = [0.27, 0.175, 0.105], SIDE = [0.24, 0.135, 0.07], PLY = [0.3, 0.145, 0.065], BEAM = [0.42, 0.25, 0.11], DARK = [0.05, 0.035, 0.025], STEEL = [0.4, 0.41, 0.42], STONE = [0.36, 0.35, 0.33], STAKE = [0.2, 0.135, 0.085], RUST = [0.2, 0.075, 0.035], LAMP = [0.09, 0.095, 0.1], WATER = [0.12, 0.2, 0.22];

export class Kit {
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.mat = []; this.idx = []; }
  get triangles() { return this.idx.length / 3; }
  /** Flat face with corners P [x, y, z] turned towards n; M: [across, along] per corner */
  face(P, n, c, k = K.PLAIN, M = P.map(() => [0, 0])) {
    const [a, b, q] = P, u = b.map((v, i) => v - a[i]), v = q.map((w, i) => w - a[i]), m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const s = m[0] * n[0] + m[1] * n[1] + m[2] * n[2] >= 0 ? 1 : -1, l = (Math.hypot(...m) || 1) * s, i0 = this.pos.length / 3;
    P.forEach((p, i) => { this.pos.push(...p); this.nrm.push(m[0] / l, m[1] / l, m[2] / l); this.col.push(...c); this.mat.push(k, ...M[i]); });
    for (let i = 1; i + 1 < P.length; i++) this.idx.push(i0, ...(s > 0 ? [i0 + i, i0 + i + 1] : [i0 + i + 1, i0 + i]));
  }
  /** Level surface of any outline, boards along d */
  level(ring, y, c, k, d, o = [0, 0]) {
    const t = earcut(ring.flat()), at = ([x, z]) => [(x - o[0]) * -d[1] + (z - o[1]) * d[0], (x - o[0]) * d[0] + (z - o[1]) * d[1]];
    for (let i = 0; i < t.length; i += 3) { const p = [t[i], t[i + 1], t[i + 2]].map((j) => ring[j]); this.face(p.map(([x, z]) => [x, y, z]), [0, 1, 0], c, k, p.map(at)); }
  }
  /** Upright boards from a to b, seen from the side n */
  side(a, b, y0, y1, n, c, k = K.BOARDS) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); this.face([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], [n[0], 0, n[1]], c, k, [[0, y0], [l, y0], [l, y1], [0, y1]]); }
  /** Beam from p to q (metres), w wide, h high */
  beam(p, q, w, h, c, k = K.PLAIN) {
    const d = q.map((v, i) => v - p[i]), l = Math.hypot(...d), u = d.map((v) => v / l), up = Math.abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let s = [u[1] * up[2] - u[2] * up[1], u[2] * up[0] - u[0] * up[2], u[0] * up[1] - u[1] * up[0]]; const sl = Math.hypot(...s); s = s.map((v) => v / sl);
    const r = [s[1] * u[2] - s[2] * u[1], s[2] * u[0] - s[0] * u[2], s[0] * u[1] - s[1] * u[0]], at = (o, i, j) => o.map((v, m) => v + (s[m] * i * w) / 2 + (r[m] * j * h) / 2);
    for (const [i, j, i2, j2, n] of [[1, -1, 1, 1, s], [-1, -1, -1, 1, s.map((v) => -v)], [-1, 1, 1, 1, r], [-1, -1, 1, -1, r.map((v) => -v)]]) this.face([at(p, i, j), at(q, i, j), at(q, i2, j2), at(p, i2, j2)], n, c, k, [[0, 0], [0, l], [0.1, l], [0.1, 0]]);
    this.face([at(p, -1, -1), at(p, 1, -1), at(p, 1, 1), at(p, -1, 1)], u.map((v) => -v), c, k); this.face([at(q, -1, -1), at(q, 1, -1), at(q, 1, 1), at(q, -1, 1)], u, c, k);
  }
  tube(x, z, y0, y1, r0, r1, c, k, sides, cap = true) {
    const A = circle(x, z, r0, sides), B = circle(x, z, r1, sides);
    for (let i = 0; i < sides; i++) { const j = (i + 1) % sides, w = ((2 * i + 1) * Math.PI) / sides; this.face([[A[i][0], y0, A[i][1]], [A[j][0], y0, A[j][1]], [B[j][0], y1, B[j][1]], [B[i][0], y1, B[i][1]]], [Math.cos(w), 0, Math.sin(w)], c, k); }
    if (cap) this.level(B, y1, c, k, [1, 0]);
  }
}
const rnd = (i) => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

/** ground(x, z): height of the ground */
export function buildRiponne(ground) {
  const kit = new Kit();
  tiers(kit); stage(kit); raised(kit, ground); frames(kit); paling(kit, ground); lamps(kit, ground); kiosk(kit, K.STEEL);
  return kit;
}

function tiers(kit) {
  for (let k = 0; k < 4; k++) {
    const [a, b] = tier(k), y0 = k ? TOPS[k - 1] : FOOT, y1 = TOPS[k];
    kit.side(a, b, y0, y1, [-N[0], -N[1]], SIDE, K.PLAIN);
    if (k === 3) { kit.level([a, b, ...BACK], y1, WOOD, K.BOARDS, N); continue; }
    const [c, d] = tier(k + 1);
    kit.level([a, b, d, c], y1, WOOD, K.BOARDS, T);
    kit.side(b, d, FOOT, y1, T, SIDE); kit.side(a, c, FOOT, y1, [-T[0], -T[1]], SIDE);
  }
  const ring = [tier(3)[1], ...BACK, tier(3)[0]];
  for (let i = 0; i + 1 < ring.length; i++) { const [a, b] = [ring[i], ring[i + 1]]; kit.side(a, b, FOOT, DECK, [b[1] - a[1], a[0] - b[0]].map((v) => -v), SIDE); }
}

function stage(kit) {
  const { x, z, r, top, sides } = STAGE, P = circle(x, z, r, sides), Q = circle(x, z, r - 0.09, sides);
  kit.level(P, top, WOOD, K.STAGE, [1, 0], [x, z]);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides, w = ((2 * i + 1) * Math.PI) / sides, n = [Math.cos(w), Math.sin(w)];
    kit.side(P[i], P[j], top - 0.06, top, n, SIDE, K.PLAIN); kit.side(Q[i], Q[j], FOOT, top - 0.06, n, PLY, K.PLAIN);   // (plywood under a rim of boards, a post every fourth side)
    if (i % 4 === 0) kit.beam([Q[i][0], FOOT, Q[i][1]], [Q[i][0], top - 0.06, Q[i][1]], 0.12, 0.12, BEAM);
  }
}

function raised(kit, ground) {
  const [F, R, W, S, E] = RAISED.eaves, [P, Q] = RAISED.ridge;
  for (const f of [[F, R, P], [R, W, Q, P], [W, S, Q], [S, E, P, Q], [E, F, P]]) {
    // (a face of four corners need not be flat: in triangles)
    for (let i = 1; i + 1 < f.length; i++) {
      const p = [f[0], f[i], f[i + 1]], a = f[0], b = f[1], l = Math.hypot(b[0] - a[0], b[2] - a[2]), d = [(b[0] - a[0]) / l, (b[2] - a[2]) / l];
      kit.face(p, [0, 1, 0], WOOD, K.BOARDS, p.map((q) => [(q[0] - a[0]) * -d[1] + (q[2] - a[2]) * d[0], (q[0] - a[0]) * d[0] + (q[2] - a[2]) * d[1]]));
    }
  }
  const E5 = RAISED.eaves, c = [-81.4, -1002];
  E5.forEach((a, i) => {
    const b = E5[(i + 1) % 5], l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = [(b[2] - a[2]) / l, (a[0] - b[0]) / l], s = n[0] * (a[0] - c[0]) + n[1] * (a[2] - c[1]) > 0 ? 1 : -1, out = [n[0] * s, n[1] * s];
    kit.face([[a[0], a[1] - 0.14, a[2]], [b[0], b[1] - 0.14, b[2]], b, a], [out[0], 0, out[1]], SIDE);
    // in the shade under the boards; short posts
    const back = (p) => [p[0] - out[0] * 0.35, p[2] - out[1] * 0.35], [a2, b2] = [back(a), back(b)];
    kit.face([[a2[0], FOOT, a2[1]], [b2[0], FOOT, b2[1]], [b2[0], b[1] - 0.05, b2[1]], [a2[0], a[1] - 0.05, a2[1]]], [out[0], 0, out[1]], DARK);
    for (let t = 0.5; t < l; t += 1.1) { const x = a[0] + ((b[0] - a[0]) * t) / l - out[0] * 0.12, z = a[2] + ((b[2] - a[2]) * t) / l - out[1] * 0.12, y = a[1] + ((b[1] - a[1]) * t) / l - 0.1; kit.beam([x, ground(x, z) - 0.05, z], [x, y, z], 0.1, 0.1, BEAM); }
  });
  const u = RAISED.along, v = [-u[1], u[0]];
  for (const { x, z, l, w, y } of RAISED.slabs) {
    const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + (u[0] * i * l) / 2 + (v[0] * j * w) / 2, z + (u[1] * i * l) / 2 + (v[1] * j * w) / 2]);
    kit.level(C, y, WOOD, K.BOARDS, u); C.forEach((a, i) => { const b = C[(i + 1) % 4], m = [(a[0] + b[0]) / 2 - x, (a[1] + b[1]) / 2 - z]; kit.side(a, b, y - 0.1, y, m, SIDE, K.PLAIN); const s = (p) => [p[0] - m[0] * 0.12, p[1] - m[1] * 0.12]; kit.side(s(a), s(b), y - 0.75, y - 0.1, m, DARK, K.PLAIN); });
  }
}

function frames(kit) {
  const { from: a, to: b, n, h } = FRAMES, l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], s = [-d[1], d[0]], at = (t, o, y) => [a[0] + d[0] * t + s[0] * o, DECK + y, a[1] + d[1] * t + s[1] * o];
  for (let i = 0; i < n; i++) { const t = (l * i) / (n - 1); kit.beam(at(t, 0, 0), at(t, 0, h), 0.12, 0.12, BEAM); kit.beam(at(t, 0.55, 0), at(t, 0.05, 0.95), 0.06, 0.1, BEAM); for (const y of [0.36, 1.0]) kit.beam(at(t, -0.2, y - 0.1), at(t, 0.24, y - 0.1), 0.1, 0.1, BEAM); }
  kit.beam(at(-0.6, 0.12, 0.34), at(l + 0.3, 0.12, 0.38), 0.07, 0.13, BEAM);
  // the channel: a trough that falls from the drum to the table
  for (const o of [-0.17, -0.03]) kit.beam(at(-0.9, o, 0.93), at(l + 0.35, o, 1.03), 0.035, 0.15, BEAM);
  const w = [at(-0.9, -0.15, 0.95), at(l + 0.35, -0.15, 1.05), at(l + 0.35, -0.05, 1.05), at(-0.9, -0.05, 0.95)]; kit.face(w, [0, 1, 0], WATER, K.STEEL);
  kit.tube(DRUM.x, DRUM.z, DECK, DECK + DRUM.h, DRUM.r, DRUM.r, STEEL, K.STEEL, 14);
  const p = [DRUM.x + 0.25, DECK + DRUM.h, DRUM.z]; kit.beam(p, [p[0], p[1] + 0.3, p[2]], 0.04, 0.04, STEEL, K.STEEL); kit.beam([p[0], p[1] + 0.3, p[2]], [p[0] + 0.25, p[1] + 0.27, p[2] + 0.12], 0.04, 0.04, STEEL, K.STEEL);
  const { x, z, top } = TABLE;
  kit.beam([x - T[0] * 0.4, DECK + 0.2, z - T[1] * 0.4], [x + T[0] * 0.4, DECK + 0.2, z + T[1] * 0.4], 0.8, 0.4, BEAM);
  kit.beam([x, DECK + 0.4, z], [x, top - 0.1, z], 0.16, 0.16, BEAM); for (const q of [-1, 1]) kit.beam([x, DECK + 0.45, z], [x + T[0] * 0.36 * q, top - 0.12, z + T[1] * 0.36 * q], 0.07, 0.07, BEAM);
  kit.beam([x - T[0] * 0.5, top - 0.05, z - T[1] * 0.5], [x + T[0] * 0.5, top - 0.05, z + T[1] * 0.5], 0.8, 0.1, STONE);
}

function paling(kit, ground) {
  let i = 0;
  for (const [a, b] of RUNS) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [d[1], -d[0]], m = Math.round(l / 0.1);
    for (let j = 0; j < m; j++, i++) {
      const t = ((j + 0.5) * l) / m, x = a[0] + d[0] * t, z = a[1] + d[1] * t, y = ground(x, z), h = PALING_H * (0.86 + 0.24 * rnd(i)), w = 0.026 + 0.012 * rnd(i + 0.5), q = (rnd(i + 0.3) - 0.5) * 0.09, c = STAKE.map((v) => v * (0.7 + 0.6 * rnd(i + 0.7)));
      for (const s of [1, -1]) kit.face([[x - d[0] * w, y - 0.05, z - d[1] * w], [x + d[0] * w, y - 0.05, z + d[1] * w], [x + d[0] * (w * 0.6 + q), y + h, z + d[1] * (w * 0.6 + q)], [x + d[0] * (q - w * 0.6), y + h, z + d[1] * (q - w * 0.6)]], [n[0] * s, 0, n[1] * s], c);
    }
    for (const h of [0.3, 0.85]) kit.beam([a[0], ground(...a) + h, a[1]], [b[0], ground(...b) + h, b[1]], 0.03, 0.03, STAKE);
  }
  const { x, z, l, dir } = BENCH, y = ground(x, z), e = (s, o, h) => [x + dir[0] * s - dir[1] * o, y + h, z + dir[1] * s + dir[0] * o];
  for (const o of [-0.17, 0, 0.17]) kit.beam(e(-l / 2, o, 0.45), e(l / 2, o, 0.45), 0.15, 0.05, BEAM);
  for (const s of [-0.8, 0.8]) kit.beam(e(s, 0, -0.05), e(s, 0, 0.42), 0.4, 0.08, RUST);
}

function lamps(kit, ground) {
  for (const [x, z] of LAMPS) {
    const y = ground(x, z);
    kit.tube(x, z, y - 0.1, y + 4.2, 0.11, 0.07, LAMP, K.STEEL, 8, false);
    // both arms bend away from each other; on the photos the pair stands across the square
    for (const s of [-1, 1]) {
      let p = [x, y + 4.2, z];
      for (const [o, h] of [[0.15, 5.1], [0.42, 6], [0.85, 6.8], [1.45, LAMP_H]]) { const q = [x + s * o * 0.906, y + h, z + s * o * 0.423]; kit.beam(p, q, 0.07, 0.07, LAMP, K.STEEL); p = q; }
      kit.beam(p, [p[0] + s * 0.4, p[1] + 0.02, p[2] + s * 0.19], 0.16, 0.06, LAMP, K.STEEL);
    }
  }
}

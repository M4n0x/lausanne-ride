// Pavillon thaïlandais in the Parc du Denantou (gift of Thailand, put up in 2007, opened 2009), Node-safe. Owner: hero-lakeside agent.
// Frame, eaves and ridges: laser survey 2025 (eave 4.0 m, ridges 7.1 and 8.0 m over the court; the thin spire is hit up to 12.3 m). Plan of the twelve
// columns, steps, railings, ornaments and the tip of the spire (15.35 m): free photos on Wikimedia Commons, scaled by the eaves.
// Plan: a Greek cross. Arm frame of arm k: s across the arm, h over the court, r from the centre outwards. Arm 0 = front (south-west, rounded steps),
// arms 1 and 3 = straight steps between sloping cheeks, arm 2 = back, closed by its railing.
import { hex, mix, mul, rnd, localFrame } from './kit.js';

export const TH = {
  floor: 0.7, a: 1.6, e: 2.8, col: 0.12, plinth: [2.0, 3.2], stair: 4.45,
  eave: { a: 2.5, e: 3.75, h: 4.02 }, top: { a: 1.25, e: 2.5, h: 5.0 },
  outer: { e: 3.35, r0: 1.45, up: 0.3, prof: [[0, 7.05], [0.45, 6.38], [0.95, 5.82], [1.55, 5.42]] },
  inner: { e: 1.85, r0: 0, up: 0.22, prof: [[0, 8.0], [0.42, 7.12], [0.92, 6.35], [1.6, 5.78]] },
  spire: 15.35,
};
const GOLD = hex('#bd9646'), GOLD_D = hex('#8d6a2c'), GOLD_L = hex('#d3b26a'), RED = hex('#8e2b22'), RED_D = hex('#581a15'), TILE = hex('#d1842f'), TILE_D = hex('#aa621d'),
  WHITE = hex('#cfcec9'), BLACK = hex('#17150f'), STONE = hex('#8b8a87'), STONE_L = hex('#9b9a96'), FLOOR = hex('#8f897f'), SILVER = hex('#b9c4bd'), GREEN = hex('#24563a'), LEAF = hex('#2c4527'), GLASS = hex('#c9c6b8');
const SMOOTH = [0.31, 0.27];

const lerp = (a, b, t) => a + (b - a) * t;
/** Outline of the cross with arms of half width a and length e, as twelve plan points. */
export const cross = (a, e) => [0, 1, 2, 3].flatMap((k) => [[-a, e], [a, e], [a, a]].map(([s, r]) => turn(k, s, r)));
const turn = (k, s, r) => (k === 0 ? [s, r] : k === 1 ? [r, -s] : k === 2 ? [-s, -r] : [-r, s]);
/** The twelve columns: eight at the ends of the arms, four in the corners between them. */
export const thaiColumns = () => cross(TH.a, TH.e);

export function buildThai(kit, site, lod) {
  const near = lod === 'near', LF = localFrame(site.frame.ox, site.frame.oz, site.frame.deg), g = site.g;
  const at = (p, h) => { const [x, z] = LF.W(p[0], p[1]); return [x, g + h, z]; }, dir = (p, h) => { const [x, z] = LF.D(p[0], p[1]); return [x, h, z]; };
  const arm = (k) => ({ P: (s, h, r) => at(turn(k, s, r), h), N: (s, h, r) => dir(turn(k, s, r), h) });
  const paint = (fn) => { kit.uvConst = SMOOTH; fn(); kit.uvConst = null; };
  /** Box in an arm frame. */
  const box = (m, A, s0, s1, h0, h1, r0, r1, col, bottom = true, top = true) => {
    const { P, N } = A;
    kit.quad(m, P(s0, h0, r1), P(s1, h0, r1), P(s1, h1, r1), P(s0, h1, r1), col, N(0, 0, 1)); kit.quad(m, P(s0, h0, r0), P(s1, h0, r0), P(s1, h1, r0), P(s0, h1, r0), col, N(0, 0, -1));
    kit.quad(m, P(s0, h0, r0), P(s0, h0, r1), P(s0, h1, r1), P(s0, h1, r0), col, N(-1, 0, 0)); kit.quad(m, P(s1, h0, r0), P(s1, h0, r1), P(s1, h1, r1), P(s1, h1, r0), col, N(1, 0, 0));
    if (top) kit.quad(m, P(s0, h1, r0), P(s1, h1, r0), P(s1, h1, r1), P(s0, h1, r1), col, [0, 1, 0]); if (bottom) kit.quad(m, P(s0, h0, r0), P(s1, h0, r0), P(s1, h0, r1), P(s0, h0, r1), col, [0, -1, 0]);
  };
  /** Band along the cross from (a, h0) to (a + d, h1): wall, moulding or slope of the same depth all round. */
  const ringBand = (m, a, e, h0, d, h1, col) => { const A = cross(a, e), B = cross(a + d, e + d); for (let i = 0; i < 12; i++) { const j = (i + 1) % 12, dx = A[j][0] - A[i][0], dz = A[j][1] - A[i][1], L = Math.hypot(dx, dz); kit.quad(m, at(A[i], h0), at(A[j], h0), at(B[j], h1), at(B[i], h1), col, dir([-dz / L * (h1 - h0 || 1e-3), dx / L * (h1 - h0 || 1e-3)], -d)); } };
  const slab = (m, a, e, h, col, up = 1) => { for (const [a0, a1, b0, b1] of [[-a, a, -e, e], [-e, -a, -a, a], [a, e, -a, a]]) kit.quad(m, at([a0, b0], h), at([a1, b0], h), at([a1, b1], h), at([a0, b1], h), col, [0, up, 0]); };
  /** Curved horn: points [s, h, r] of an arm with a width each, four sided. */
  const horn = (A, pts, col = GOLD) => { for (let i = 0; i + 1 < pts.length; i++) { const [p, w] = pts[i], [q, v] = pts[i + 1], c = (o, t) => [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([x, y]) => A.P(o[0] + x * t, o[1] + (Math.abs(q[1] - p[1]) < Math.abs(q[2] - p[2]) + Math.abs(q[0] - p[0]) ? y * t : 0), o[2] + (Math.abs(q[1] - p[1]) < Math.abs(q[2] - p[2]) + Math.abs(q[0] - p[0]) ? 0 : y * t))), a = c(p, w), b = c(q, v), m = A.P((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2); for (let j = 0; j < 4; j++) { const l = (j + 1) % 4, f = [0, 1, 2].map((x) => (a[j][x] + a[l][x] + b[j][x] + b[l][x]) / 4 - m[x]); kit.quad('metal', a[j], a[l], b[l], b[j], col, f); } } };
  const lathe = (p, prof, seg, col, m = 'metal') => { const [x, , z] = at(p, 0); kit.lathe(m, x, z, prof.map(([r, h]) => [r, g + h]), seg, col); };

  // base of pale granite: plinth, body, cover slab; rounded steps in front, straight ones between cheeks at the sides
  const [pa, pe] = TH.plinth;
  ringBand('granite', pa + 0.08, pe + 0.08, -0.5, 0, 0.16, STONE); ringBand('granite', pa + 0.08, pe + 0.08, 0.16, -0.08, 0.22, STONE_L); ringBand('granite', pa, pe, 0.2, 0, 0.56, STONE); ringBand('granite', pa, pe, 0.56, 0.06, 0.6, STONE_L); ringBand('granite', pa + 0.06, pe + 0.06, 0.6, 0, TH.floor, STONE_L);
  slab('granite', pa + 0.06, pe + 0.06, TH.floor, FLOOR);
  const F = arm(0), nStep = 4, rise = TH.floor / (nStep + 1);
  for (let i = 0; i < nStep; i++) {
    const h = rise * (nStep - i), r1 = 3.55 + i * 0.3, w = 1.25 + i * 0.16, n = near ? 10 : 3, pt = (j) => { const t = (j / n) * 2 - 1; return [w * t, 3.2 + (r1 - 3.2) * (1 - Math.abs(t) ** 6 * 0.8)]; };
    for (let j = 0; j < n; j++) { const [s0, q0] = pt(j), [s1, q1] = pt(j + 1), nn = F.N(-(q1 - q0), 0, s1 - s0); kit.quad('granite', F.P(s0, i === nStep - 1 ? -0.3 : h - rise, q0), F.P(s1, i === nStep - 1 ? -0.3 : h - rise, q1), F.P(s1, h, q1), F.P(s0, h, q0), STONE, nn); kit.quad('granite', F.P(s0, h, 3.2), F.P(s1, h, 3.2), F.P(s1, h, q1), F.P(s0, h, q0), STONE_L, [0, 1, 0]); }
    for (const j of [0, n]) { const [s, q] = pt(j); kit.quad('granite', F.P(s, -0.3, 3.2), F.P(s, -0.3, q), F.P(s, h, q), F.P(s, h, 3.2), STONE, F.N(Math.sign(s), 0, 0)); }
  }
  for (const k of [1, 3]) {
    const A = arm(k); for (let i = 0; i < nStep; i++) { const h = rise * (nStep - i), r1 = 3.5 + i * 0.3; box('granite', A, -1.25, 1.25, h - rise - (i === nStep - 1 ? 0.3 : 0), h, 3.2, r1, i % 2 ? STONE : STONE_L, false); }
    for (const s of [-1, 1]) { const s0 = s * 1.25, s1 = s * 1.65, p = [[3.2, 0.74], [3.45, 0.74], [4.55, 0.26], [4.6, -0.3], [3.2, -0.3]]; for (const q of [s0, s1]) kit.poly('granite', p.map(([r, h]) => A.P(q, h, r)), STONE, A.N(q === s1 ? s : -s, 0, 0)); for (let i = 0; i < 3; i++) kit.quad('granite', A.P(s0, p[i][1], p[i][0]), A.P(s1, p[i][1], p[i][0]), A.P(s1, p[i + 1][1], p[i + 1][0]), A.P(s0, p[i + 1][1], p[i + 1][0]), STONE_L, A.N(0, i === 2 ? 0.01 : 1, 0.45)); }
  }

  // columns: black foot, fine lattice of gold and black, gold capital
  const C0 = arm(0), c = TH.col, capY = 3.3, colTop = 3.86;
  thaiColumns().forEach(([u, v]) => {
    const b = (w, h0, h1, col, m = 'metal', top = false) => box(m, C0, u - w, u + w, h0, h1, v - w, v + w, col, false, top);
    if (!near) { b(c, TH.floor, colTop, mix(GOLD_D, BLACK, 0.35)); return; }
    paint(() => b(c, TH.floor, 0.88, BLACK, 'marble')); b(c, 0.88, capY, mul(GOLD_D, 0.8)); for (const [h, t, w] of [[0.86, 0.05, 0.012], [1.02, 0.04, 0.01], [1.2, 0.05, 0.012], [3.02, 0.05, 0.014], [3.2, 0.05, 0.02]]) b(c + w, h, h + t, GOLD, 'metal', true);
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const q = (s, h) => at([u + nx * (c + 0.004) - nz * s, v + nz * (c + 0.004) + nx * s], h), N = dir([nx, nz], 0), d = 0.033, hh = 0.052;
      for (let j = 0, h = 1.32; h < 3.0; j++, h += 0.092) for (const s of j % 2 ? [0] : [-0.066, 0.066]) kit.quad('metal', q(s - d, h), q(s, h - hh), q(s + d, h), q(s, h + hh), mix(BLACK, GOLD_D, 0.12 + 0.2 * rnd(j, 3)), N);
      for (const s of [-0.08, 0, 0.08]) kit.tri('metal', q(s - 0.04, 0.92), q(s + 0.04, 0.92), q(s, 1.01), GOLD, N);
    }
    for (const [h, w, h1, w1] of [[3.25, c + 0.01, 3.42, c + 0.03], [3.42, c + 0.03, 3.6, c + 0.09]]) for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let j = 0; j < 3; j++) { const e = (t, ww) => [u + nx * ww - nz * ww * t, v + nz * ww + nx * ww * t], t0 = -1 + (j * 2) / 3, t1 = t0 + 2 / 3; kit.poly('metal', [at(e(t0, w), h), at(e(t1, w), h), at(e(t1, w1), h1), at(e((t0 + t1) / 2, w1 + 0.03), h1 + 0.05), at(e(t0, w1), h1)], j === 1 ? GOLD_L : GOLD, dir([nx, nz], 0)); }
    b(c, 3.6, colTop, GOLD_D);
  });

  // carved brackets from the outer columns to the eaves
  if (near) for (let k = 0; k < 4; k++) for (const s of [-1, 1]) for (const out of [true, false]) {
    const A = arm(k), curve = [[0.02, 2.72, 0.05], [0.13, 2.86, 0.12], [0.16, 3.05, 0.14], [0.14, 3.24, 0.13], [0.24, 3.46, 0.16], [0.44, 3.66, 0.15], [0.68, 3.84, 0.08]], q = (d, h, t) => (out ? A.P(s * TH.a + t, h, TH.e + c + d) : A.P(s * (TH.a + c + d), h, TH.e + t)), nrm = (d, h) => (out ? A.N(0, h, d) : A.N(s * d, h, 0)), sd = (t) => (out ? A.N(t, 0, 0) : A.N(0, 0, t));
    for (let i = 0; i + 1 < curve.length; i++) { const [d0, h0, w0] = curve[i], [d1, h1, w1] = curve[i + 1]; for (const t of [-0.035, 0.035]) kit.quad('metal', q(d0 - w0 / 2, h0 + w0 / 2, t), q(d0 + w0 / 2, h0 - w0 / 2, t), q(d1 + w1 / 2, h1 - w1 / 2, t), q(d1 - w1 / 2, h1 + w1 / 2, t), i % 2 ? GOLD : GOLD_L, sd(t)); kit.quad('metal', q(d0 + w0 / 2, h0 - w0 / 2, -0.035), q(d0 + w0 / 2, h0 - w0 / 2, 0.035), q(d1 + w1 / 2, h1 - w1 / 2, 0.035), q(d1 + w1 / 2, h1 - w1 / 2, -0.035), GOLD, nrm(1, -0.6)); }
  }

  // carved arches between the columns: gold rim, silver field; and the red beam over them
  const bays = [0, 1, 2, 3].flatMap((k) => [{ k, front: true }, { k, side: 1 }, { k, side: -1 }]);
  for (const { k, front, side } of bays) {
    const A = arm(k), L = front ? 2 * (TH.a - c) : TH.e - TH.a - 2 * c, Q = front ? (u, h, w = 0) => A.P(-TH.a + c + u, h, TH.e + w) : (u, h, w = 0) => A.P(side * (TH.a + w), h, TH.a + c + u), N = front ? A.N(0, 0, 1) : A.N(side, 0, 0), Ni = N.map((x) => -x);
    // half profile: foot on the column, belly into the opening, notch, rise to the crown
    const half = front ? [[0, 2.62], [0.07, 2.78], [0.2, 2.92], [0.3, 3.08], [0.24, 3.2], [0.2, 3.3], [0.36, 3.4], [0.62, 3.43], [0.95, 3.42], [L / 2, 3.52]] : [[0, 2.66], [0.05, 2.8], [0.14, 2.94], [0.2, 3.06], [0.17, 3.18], [0.14, 3.28], [0.22, 3.4], [L / 2, 3.52]];
    const low = near ? [...half, ...half.slice(0, -1).reverse().map(([u, h]) => [L - u, h])] : [[0, 3.0], [front ? 0.4 : 0.2, 3.42], [front ? L - 0.4 : L - 0.2, 3.42], [L, 3.0]];
    for (let i = 0; i + 1 < low.length; i++) {
      const [u0, h0] = low[i], [u1, h1] = low[i + 1], e = 0.07;
      if (u1 > u0) for (const [w, n] of [[0.03, N], [-0.03, Ni]]) kit.quad('metal', Q(u0, h0, w), Q(u1, h1, w), Q(u1, 3.7, w), Q(u0, 3.7, w), front ? mix(mul(SILVER, 0.75), GOLD_D, 0.45) : GOLD, n);
      else if (near) for (const [w, n] of [[0.03, N], [-0.03, Ni]]) kit.quad('metal', Q(u0, h0, w), Q(u1, h1, w), Q(u1 < L / 2 ? 0 : L, h1, w), Q(u0 < L / 2 ? 0 : L, h0, w), GOLD, n);
      if (near) { const du = u1 - u0, dh = h1 - h0, D = Math.hypot(du, dh), nu = (-dh / D) * e, nh = (du / D) * e; for (const [w, n] of [[0.05, N], [-0.05, Ni]]) kit.quad('metal', Q(u0, h0, w), Q(u1, h1, w), Q(u1 + nu, h1 + nh, w), Q(u0 + nu, h0 + nh, w), GOLD_L, n); kit.quad('metal', Q(u0, h0, -0.05), Q(u1, h1, -0.05), Q(u1, h1, 0.05), Q(u0, h0, 0.05), GOLD, [-nu, -nh - 0.01, 0]); }
    }
    if (near && front) for (let j = 0; j < 9; j++) { const u = 0.42 + ((L - 0.84) * (j + 0.5)) / 9; for (const w of [0.036, -0.036]) kit.quad('metal', Q(u - 0.07, 3.6, w), Q(u, 3.51, w), Q(u + 0.07, 3.6, w), Q(u, 3.69, w), GOLD, w > 0 ? N : Ni); }
    paint(() => { for (const [w, n] of [[0.07, N], [-0.07, Ni]]) kit.quad('marble', Q(0, 3.68, w), Q(L, 3.68, w), Q(L, 3.9, w), Q(0, 3.9, w), RED, n); });
    if (near) for (const w of [0.075, -0.075]) for (const [h, t] of [[3.68, 0.03], [3.85, 0.03]]) kit.quad('metal', Q(0, h, w), Q(L, h, w), Q(L, h + t, w), Q(0, h + t, w), GOLD, w > 0 ? N : Ni);
  }

  // red railings with gold panels; posts with gold buds at the three entrances
  const rail = (A, map, L, y = TH.floor) => {
    const q = (u, h, w) => map(A, u, y + h, w), n = (w) => { const a = map(A, 0, 0, 0), b = map(A, 0, 0, w); return [b[0] - a[0], 0, b[2] - a[2]]; };
    const face = (m, u0, u1, h0, h1, w, col) => kit.quad(m, q(u0, h0, w), q(u1, h0, w), q(u1, h1, w), q(u0, h1, w), col, n(w));
    paint(() => { for (const w of [0.035, -0.035]) { if (near) { for (const [u0, u1, h0, h1] of [[0, L, 0.07, 0.17], [0, L, 0.56, 0.62], [0, L, 0.74, 0.84], [0, 0.07, 0.17, 0.74], [L - 0.07, L, 0.17, 0.74]]) face('marble', u0, u1, h0, h1, w, RED); face('marble', 0.07, L - 0.07, 0.17, 0.56, w * 0.6, RED_D); } else face('marble', 0, L, 0.07, 0.84, w, RED); } kit.quad('marble', q(0, 0.84, -0.035), q(L, 0.84, -0.035), q(L, 0.84, 0.035), q(0, 0.84, 0.035), RED, [0, 1, 0]); });
    if (!near) return;
    for (const w of [0.034, -0.034]) {
      const u0 = 0.13, u1 = L - 0.13, h0 = 0.22, h1 = 0.51; for (const [a, b, d, e] of [[u0, u1, h0, h0 + 0.025], [u0, u1, h1 - 0.025, h1], [u0, u0 + 0.025, h0, h1], [u1 - 0.025, u1, h0, h1]]) face('metal', a, b, d, e, w, GOLD_L);
      const m = Math.max(2, Math.round((u1 - u0) / 0.1)), dw = (u1 - u0) / m; for (let i = 0; i < m; i++) for (let j = 0; j < 3; j++) { const cu = u0 + (i + 0.5) * dw, ch = h0 + ((j + 0.5) * (h1 - h0)) / 3, r = dw * 0.4, t = 0.041; kit.quad('metal', q(cu - r, ch, w), q(cu, ch - t, w), q(cu + r, ch, w), q(cu, ch + t, w), GOLD, n(w)); }
      const o = Math.max(2, Math.round(L / 0.16)); for (let i = 0; i < o; i++) { const cu = ((i + 0.5) * L) / o; kit.quad('metal', q(cu - 0.055, 0.68, w), q(cu, 0.635, w), q(cu + 0.055, 0.68, w), q(cu, 0.725, w), GOLD_L, n(w)); }
    }
  };
  for (let k = 0; k < 4; k++) {
    const A = arm(k); for (const s of [-1, 1]) rail(A, (B, u, h, w) => B.P(s * (TH.a + w), h, TH.a + c + u), TH.e - TH.a - 2 * c);
    if (k === 2) { rail(A, (B, u, h, w) => B.P(-TH.a + c + u, h, TH.e + w), 2 * (TH.a - c)); continue; }
    for (const s of [-1, 1]) {
      rail(A, (B, u, h, w) => B.P(s * (TH.a - c - u), h, TH.e + w), 0.72); const p = turn(k, s * 0.68, TH.e), y = TH.floor;
      paint(() => lathe(p, [[0.06, y + 0.16], [0.06, y + 0.98]], near ? 7 : 4, RED, 'marble')); lathe(p, near ? [[0.13, y], [0.13, y + 0.06], [0.09, y + 0.1], [0.11, y + 0.14], [0.065, y + 0.24]] : [[0.12, y], [0.07, y + 0.24]], near ? 7 : 4, GOLD); lathe(p, near ? [[0.065, y + 0.93], [0.1, y + 0.97], [0.07, y + 1.01], [0.115, y + 1.09], [0.09, y + 1.17], [0.035, y + 1.22], [0.045, y + 1.25], [0.004, y + 1.36]] : [[0.07, y + 0.95], [0.11, y + 1.08], [0.005, y + 1.34]], near ? 7 : 4, GOLD_L);
    }
  }

  // red ceiling with gold frames, rosettes and lamps
  paint(() => { slab('marble', TH.eave.a - 0.05, TH.eave.e - 0.05, 3.9, RED_D, -1); });
  if (near) {
    ringBand('metal', TH.eave.a - 0.28, TH.eave.e - 0.28, 3.885, 0.06, 3.884, GOLD); ringBand('metal', TH.a + 0.2, TH.e + 0.2, 3.885, 0.05, 3.884, GOLD);
    const o = (r, i) => { const w = (Math.PI / 4) * (i + 0.5); return [Math.cos(w) * r, Math.sin(w) * r]; }; for (const [r0, r1, h0, h1, col] of [[1.35, 1.42, 3.8, 3.8, GOLD_L], [1.2, 1.35, 3.84, 3.8, GOLD], [1.1, 1.2, 3.8, 3.84, GOLD_L]]) for (let i = 0; i < 8; i++) kit.quad('metal', at(o(r0, i), h0), at(o(r0, i + 1), h0), at(o(r1, i + 1), h1), at(o(r1, i), h1), col, [0, -1, 0]);
    const ros = (p, r) => { for (let i = 0; i < 8; i++) { const w = (Math.PI / 4) * i, q = (a, R) => at([p[0] + Math.cos(a) * R, p[1] + Math.sin(a) * R], R < r * 0.5 ? 3.84 : 3.88); kit.poly('metal', [q(w, 0.001), q(w - 0.3, r * 0.6), q(w, r), q(w + 0.3, r * 0.6)], i % 2 ? GOLD : GOLD_L, [0, -1, 0]); } };
    ros([0, 0], 0.32); for (let i = 0; i < 8; i++) ros([Math.cos((Math.PI / 4) * i) * 0.8, Math.sin((Math.PI / 4) * i) * 0.8], 0.14);
    const lamp = (p, h) => { lathe(p, [[0.008, h + 0.3], [0.008, 3.88]], 3, GOLD_D); paint(() => lathe(p, [[0.005, h - 0.14], [0.06, h - 0.02], [0.075, h + 0.12], [0.05, h + 0.24]], 6, GLASS, 'marble')); lathe(p, [[0.055, h + 0.23], [0.05, h + 0.28], [0.01, h + 0.34]], 6, GOLD); };
    for (let i = 0; i < 5; i++) { const w = (Math.PI * 2 * i) / 5; lamp([Math.cos(w) * 0.36, Math.sin(w) * 0.36], 3.3); } for (let k = 0; k < 4; k++) { lamp(turn(k, 0, 2.2), 3.25); ros(turn(k, 0, 2.2), 0.16); }
  }

  // roofs: an even skin, and on it (near) diamond tiles, each a little lifted at its lower tip
  /** S(u, v): point of the roof, v = metres down the slope; ok(u, v): inside its outline. */
  const tiles = (S, u0, u1, v1, ok, seed) => {
    if (!near) return; const w = 0.22, h = 0.26; for (let j = 0; j * h * 0.5 < v1; j++) for (let u = u0 + (j % 2 ? w / 2 : 0); u <= u1; u += w) {
      const v = j * h * 0.5; if (!ok(u, v)) continue; const a = S(u, v - h * 0.47, 0.004), b = S(u - w * 0.46, v, 0.008), d = S(u + w * 0.46, v, 0.008), e = S(u, v + h * 0.49, 0.03), t = mul(mix(TILE, TILE_D, 0.45 * rnd(Math.round(u * 50), j, seed)), 0.92 + 0.2 * rnd(j, Math.round(u * 50), seed + 7)); kit.tri('marble', a, b, d, t, [0, 1, 0]); kit.tri('marble', b, e, d, t, [0, 1, 0]);
    }
  };
  const E = TH.eave, U = TH.top, run = E.a - U.a, fall = E.h - U.h, sl = Math.hypot(run, fall), up = [run / sl, -fall / sl]; // up: normal (height, out)
  paint(() => ringBand('marble', E.a, E.e, E.h, -run, U.h, TILE_D));
  ringBand('metal', E.a - 0.06, E.e - 0.06, 3.84, 0.06, 3.9, GOLD_D); ringBand('metal', E.a, E.e, 3.9, 0, 4.0, GOLD_L); ringBand('metal', E.a, E.e, 4.0, 0.03, E.h + 0.02, GOLD);
  paint(() => {
    for (let k = 0; k < 4; k++) {
      const A = arm(k), low = (r0, a0) => (u, v, l) => { const f = v / sl; return A.P(u * (a0 ? 1 : 1), U.h + fall * f + l * up[0], r0 + run * f + l * up[1]); };
      tiles(low(U.e), -E.a + 0.1, E.a - 0.1, sl, (u, v) => Math.abs(u) < U.a + (run * v) / sl - 0.1 && v > 0.1 && v < sl - 0.08, k);
      for (const s of [-1, 1]) tiles((u, v, l) => { const f = v / sl; return A.P(s * (U.a + run * f + l * up[1]), U.h + fall * f + l * up[0], u); }, U.a, E.e, sl, (u, v) => u > U.a + (run * v) / sl + 0.08 && u < U.e + (run * v) / sl - 0.1 && v > 0.1 && v < sl - 0.08, 10 + k + s);
      // white ridges on the hips and in the corners
      const t = near ? 0.13 : 0.16; for (const s of [-1, 1]) { kit.strut('marble', A.P(s * U.a, U.h + 0.03, U.e), A.P(s * E.a, E.h + 0.04, E.e), t, WHITE); if (s > 0) kit.strut('marble', A.P(U.a, U.h, U.a), A.P(E.a, E.h + 0.01, E.a), t * 0.8, WHITE); }
      kit.strut('marble', A.P(-U.a, U.h + 0.02, U.e), A.P(U.a, U.h + 0.02, U.e), t, WHITE);
    }
  });
  // red wall between the roofs
  paint(() => ringBand('marble', U.a - 0.08, U.e - 0.08, 4.9, 0, 5.55, RED_D)); if (near) { ringBand('metal', U.a - 0.06, U.e - 0.06, 5.08, 0, 5.14, GOLD); ringBand('metal', U.a - 0.06, U.e - 0.06, 5.3, 0.03, 5.36, GOLD); }

  /** Gabled roof over the four arms: height of the slope at s, swept up towards the end of the ridge. */
  const gable = (T, tier) => {
    const pf = T.prof, S1 = pf[pf.length - 1][0], cum = [0]; for (let i = 1; i < pf.length; i++) cum.push(cum[i - 1] + Math.hypot(pf[i][0] - pf[i - 1][0], pf[i][1] - pf[i - 1][1]));
    const Hs = (s) => { let i = 0; while (i + 2 < pf.length && s > pf[i + 1][0]) i++; return lerp(pf[i][1], pf[i + 1][1], (s - pf[i][0]) / (pf[i + 1][0] - pf[i][0])); }, sOf = (v) => { let i = 0; while (i + 2 < pf.length && v > cum[i + 1]) i++; return lerp(pf[i][0], pf[i + 1][0], (v - cum[i]) / (cum[i + 1] - cum[i])); };
    const H = (s, r) => Hs(s) + T.up * Math.max(0, (r - T.e + 1.3) / 1.3) ** 2 * (1 - s / S1) ** 1.5, rs = near ? [0.25, 0.5, 0.75, 1] : [1];
    for (let k = 0; k < 4; k++) {
      const A = arm(k); for (const sg of [-1, 1]) {
        paint(() => {
          for (let i = 0; i + 1 < pf.length; i++) { const s0 = pf[i][0], s1 = pf[i + 1][0], a0 = Math.max(T.r0, s0), a1 = Math.max(T.r0, s1); let p = 0; for (const f of rs) { const q = (s, a, t) => { const r = lerp(a, T.e, t); return A.P(sg * s, H(s, r), r); }; kit.quad('marble', q(s0, a0, p), q(s0, a0, f), q(s1, a1, f), q(s1, a1, p), TILE_D, A.N(sg * 0.7, 0.7, 0)); p = f; } }
          tiles((u, v, l) => { const s = Math.max(0, sOf(v)); return A.P(sg * (s + l * 0.6), H(Math.min(S1, s), u) + l * 0.8, u); }, T.r0 + 0.05, T.e - 0.2, cum[cum.length - 1], (u, v) => v > 0.14 && v < cum[cum.length - 1] - 0.06 && u > sOf(v) + 0.1 && u < T.e - 0.22, 30 + k * 2 + sg + tier * 40);
          // white border along the gable, dark red soffit of the verge
          for (let i = 0; i + 1 < pf.length; i++) { const [s0, s1] = [pf[i][0], pf[i + 1][0]], q = (s, r, l) => A.P(sg * (s + l * 0.5), H(s, r) + l, r); kit.quad('marble', q(s0, T.e - 0.22, 0.035), q(s0, T.e, 0.045), q(s1, T.e, 0.045), q(s1, T.e - 0.22, 0.035), WHITE, A.N(sg * 0.7, 0.7, 0)); kit.quad('marble', q(s0, T.e - 0.45, -0.05), q(s0, T.e, -0.05), q(s1, T.e, -0.05), q(s1, T.e - 0.45, -0.05), RED, A.N(-sg * 0.7, -0.7, 0)); }
          if (sg > 0 && tier) kit.strut('marble', A.P(0.05, H(0.05, 0.05), 0.05), A.P(S1, H(S1, S1) + 0.02, S1), 0.13, WHITE);
        });
        // gold eave, carved board with its row of flames, horn at its foot
        kit.quad('metal', A.P(sg * S1, H(S1, S1) - 0.09, Math.max(T.r0, S1)), A.P(sg * S1, H(S1, S1) - 0.09, T.e), A.P(sg * (S1 + 0.02), H(S1, S1) + 0.03, T.e), A.P(sg * (S1 + 0.02), H(S1, S1) + 0.03, Math.max(T.r0, S1)), GOLD_L, A.N(sg, 0, 0));
        kit.quad('metal', A.P(sg * S1, H(S1, S1) - 0.09, S1), A.P(sg * S1, H(S1, S1) - 0.09, T.e), A.P(sg * (S1 - 0.4), H(S1, S1) - 0.09, T.e), A.P(sg * (S1 - 0.4), H(S1, S1) - 0.09, S1), GOLD_D, [0, -1, 0]);
        const n = near ? 9 : 3, V = cum[cum.length - 1], w = 0.15, bp = (i, d, r) => { const s = sOf((V * i) / n), t = Math.min(S1, s + 0.02), dh = (Hs(Math.min(S1, s + 0.05)) - Hs(Math.max(0, s - 0.05))) / (Math.min(S1, s + 0.05) - Math.max(0, s - 0.05)), l = Math.hypot(1, dh); return A.P(sg * (t + (-dh / l) * d), H(Math.min(S1, s), T.e) + d / l, r); };
        for (let i = 0; i < n; i++) {
          const f = T.e + 0.05, b = T.e - 0.03; kit.quad('metal', bp(i, -w, f), bp(i + 1, -w, f), bp(i + 1, 0.06, f), bp(i, 0.06, f), i % 2 ? GOLD : GOLD_L, A.N(0, 0, 1)); kit.quad('metal', bp(i, 0.06, b), bp(i + 1, 0.06, b), bp(i + 1, 0.06, f), bp(i, 0.06, f), GOLD_L, A.N(sg, 1, 0)); kit.quad('metal', bp(i, -w, b), bp(i + 1, -w, b), bp(i + 1, -w, f), bp(i, -w, f), GOLD_D, A.N(-sg, -1, 0)); kit.quad('metal', bp(i, -w, b), bp(i + 1, -w, b), bp(i + 1, 0.06, b), bp(i, 0.06, b), GOLD_D, A.N(0, 0, -1));
          if (near && i < n - 1) for (const j of [0, 0.5]) for (const r of [f - 0.01, b]) kit.poly('metal', [bp(i + 0.02 + j, 0.05, r), bp(i + 0.48 + j, 0.05, r), bp(i + 0.3 + j, 0.13, r), bp(Math.max(0, i + j - 0.12), 0.21, r)], GOLD, A.N(0, 0, r > T.e ? 1 : -1));
        }
        const hf = H(S1, T.e); if (near) for (const [d, z] of [[0, 1], [-0.26, 0.72]]) horn(A, [[[sg * (S1 + d - 0.05), hf - 0.05 - d * 0.7, T.e + 0.01], 0.075 * z], [[sg * (S1 + d + 0.14), hf + 0.02 - d * 0.7, T.e + 0.01], 0.07 * z], [[sg * (S1 + d + 0.2), hf + 0.2 * z - d * 0.7, T.e + 0.01], 0.05 * z], [[sg * (S1 + d + 0.13), hf + 0.36 * z - d * 0.7, T.e + 0.01], 0.035 * z], [[sg * (S1 + d + 0.19), hf + 0.52 * z - d * 0.7, T.e + 0.01], 0.006]]);
      }
      // white ridge and the slender horn (chofa) at its end
      paint(() => { let p = null; for (const f of near ? [0, 0.4, 0.6, 0.8, 1] : [0, 1]) { const r = lerp(T.r0, T.e, f), q = A.P(0, H(0, r) + 0.04, r); if (p) kit.strut('marble', p, q, 0.15, WHITE); p = q; } });
      const h = H(0, T.e); horn(A, near ? [[[0, h - 0.12, T.e], 0.09], [[0, h + 0.1, T.e + 0.09], 0.085], [[0, h + 0.24, T.e + 0.13], 0.05], [[0, h + 0.42, T.e + 0.06], 0.035], [[0, h + 0.58, T.e + 0.05], 0.026], [[0, h + 0.7, T.e + 0.14], 0.006]] : [[[0, h - 0.1, T.e], 0.09], [[0, h + 0.65, T.e + 0.08], 0.01]]);
      // pediment: silver field under gold carving; hanging points below
      const fr = T.e - (tier ? 0.3 : 0.42), base = tier ? Hs(S1) + 0.1 : 5.5, wide = (y) => { let s = 0; while (s < S1 && Hs(s) > y + 0.12) s += 0.02; return s; }, ys = Array.from({ length: near ? 7 : 3 }, (_, i) => lerp(base, Hs(0) - 0.13, i / (near ? 6 : 2)));
      for (let i = 0; i + 1 < ys.length; i++) { const a = wide(ys[i]), b = i + 2 === ys.length ? 0 : wide(ys[i + 1]); kit.quad('metal', A.P(-a, ys[i], fr), A.P(a, ys[i], fr), A.P(b, ys[i + 1], fr), A.P(-b, ys[i + 1], fr), near ? mix(SILVER, GREEN, tier ? 0.05 : 0.18) : mix(GOLD, SILVER, 0.3), A.N(0, 0, 1)); }
      if (tier) continue;
      box('metal', A, -1.4, 1.4, 5.38, 5.5, fr - 0.15, fr + 0.1, GOLD_L); if (!near) continue;
      const bump = (s, y, w, hh, col) => { const t = A.P(s, y + hh * 0.15, fr + 0.05), q = [[s - w, y], [s, y - hh * 0.7], [s + w, y], [s, y + hh]].map(([a, b]) => A.P(a, b, fr + 0.004)); for (let i = 0; i < 4; i++) kit.tri('metal', q[i], q[(i + 1) % 4], t, col, A.N(0, 0, 1)); };
      for (let j = 0, y = 5.6; y < 6.75; j++, y += 0.13) { const a = wide(y) - 0.05; for (let s = j % 2 ? 0.07 : 0; s < a; s += 0.14) for (const q of s ? [-s, s] : [0]) if (Math.hypot(q / 0.17, (y - 6.12) / 0.26) > 1) bump(q, y, 0.062, 0.085, rnd(j, Math.round(s * 50)) > 0.3 ? GOLD_L : GOLD); }
      bump(0, 6.1, 0.13, 0.25, GOLD_L); bump(0, 6.12, 0.06, 0.32, SILVER);
      for (let i = 0; i < 14; i++) { const s = -1.3 + (2.6 * (i + 0.5)) / 14, d = 0.1 + 0.09 * Math.abs(Math.cos(((i + 0.5) / 14) * Math.PI * 3)); for (const r of [fr + 0.05, fr + 0.02]) kit.tri('metal', A.P(s - 0.092, 5.38, r), A.P(s + 0.092, 5.38, r), A.P(s, 5.38 - d, r), i % 2 ? GOLD : GOLD_L, A.N(0, 0, r > fr + 0.03 ? 1 : -1)); }
      for (const s of [-1.22, 1.22]) box('metal', A, s - 0.07, s + 0.07, 4.92, 5.4, fr - 0.1, fr + 0.04, GOLD);
    }
  };
  gable(TH.outer, 0); gable(TH.inner, 1);
  // gold birds on the corners of the lower eave
  if (near) for (let k = 0; k < 4; k++) for (const s of [-1, 1]) { const A = arm(k), x = E.a - 0.12, z = E.e - 0.12, o = (d, h, w) => [[s * (x + d), E.h + h, z + d], w]; horn(A, [o(-0.08, 0.04, 0.09), o(0.05, 0.16, 0.1), o(0.04, 0.3, 0.07), o(-0.02, 0.4, 0.045), o(0.05, 0.56, 0.006)]); horn(A, [o(-0.2, 0.1, 0.06), o(-0.13, 0.26, 0.05), o(-0.1, 0.42, 0.006)], GOLD_L); }

  // spire: five stepped storeys with small gables, a bell with green glass, rings, needle and bud
  const tiers = near ? 6 : 2, y0 = 7.75, y1 = 9.55;
  if (near) for (const [x, z] of cross(0.42, 0.62)) box('metal', C0, x - 0.05, x + 0.05, 7.0, 7.85, z - 0.05, z + 0.05, GOLD_L, false);
  for (let i = 0; i < tiers; i++) {
    const f = i / tiers, w = lerp(1.0, 0.42, f ** 0.9), h = lerp(y0, y1, f), d = (y1 - y0) / tiers, a = w * 0.72;
    ringBand('metal', a - 0.12, w - 0.12, h, 0.12, h + d * 0.28, GOLD); ringBand('metal', a, w, h + d * 0.28, 0, h + d * 0.42, GOLD_L); ringBand('metal', a, w, h + d * 0.42, -0.14, h + d * 0.62, GOLD_D); ringBand('metal', a - 0.14, w - 0.14, h + d * 0.62, -0.01, h + d * 1.05, GOLD_D); if (!i) slab('metal', a - 0.12, w - 0.12, h, GOLD_D, -1);
    if (near) for (let k = 0; k < 4; k++) { const A = arm(k), leaf = (s, r, q) => { const z = r + 0.012, ww = q * 0.55; kit.poly('metal', [A.P(s - ww, h + d * 0.4, z), A.P(s + ww, h + d * 0.4, z), A.P(s + ww * 0.7, h + d * 0.4 + q * 0.7, z), A.P(s, h + d * 0.4 + q * 1.5, z - 0.02), A.P(s - ww * 0.7, h + d * 0.4 + q * 0.7, z)], GOLD_L, A.N(0, 0, 1)); }; for (const t of [-0.82, -0.42, 0, 0.42, 0.82]) leaf(a * t, w, t ? 0.09 : 0.15); for (const s of [-1, 1]) { const x = s * a; kit.poly('metal', [A.P(x, h + d * 0.4, w), A.P(x, h + d * 0.4, w - 0.13), A.P(x * 1.03, h + d * 0.4 + 0.2, w - 0.02)], GOLD_L, A.N(s, 0, 0)); } }
  }
  ringBand('metal', 0.27, 0.36, y1, 0.04, 9.72, GOLD_L); ringBand('metal', 0.31, 0.4, 9.72, -0.08, 9.85, GOLD); ringBand('metal', 0.2, 0.29, 9.85, -0.09, 10.75, GOLD);
  if (near) for (let k = 0; k < 4; k++) { const A = arm(k); paint(() => kit.quad('marble', A.P(-0.13, 9.95, 0.292), A.P(0.13, 9.95, 0.292), A.P(0.07, 10.55, 0.232), A.P(-0.07, 10.55, 0.232), GREEN, A.N(0, 0.1, 1))); }
  const rings = near ? Array.from({ length: 9 }, (_, i) => { const h = lerp(10.72, 12.2, i / 9), r = lerp(0.17, 0.065, i / 9); return [[r, h], [r * 1.18, h + 0.05], [r * 0.82, h + 0.12]]; }).flat() : [[0.17, 10.7], [0.06, 12.2]];
  lathe([0, 0], [...rings, [0.05, 12.25], [0.034, 13.5], [0.026, 14.55]], near ? 8 : 4, GOLD_L); lathe([0, 0], near ? [[0.026, 14.5], [0.07, 14.56], [0.03, 14.62], [0.05, 14.68], [0.11, 14.8], [0.08, 14.92], [0.03, 15.0], [0.045, 15.06], [0.004, TH.spire]] : [[0.026, 14.5], [0.1, 14.8], [0.004, TH.spire]], near ? 8 : 4, GOLD);

  if (near) { // the slanting plate beside the steps, two small conifers in their beds of gravel
    const [s, r] = [2.45, 3.75]; box('metal', F, s - 0.02, s + 0.02, -0.2, 0.75, r - 0.02, r + 0.02, hex('#3a3833')); kit.quad('metal', F.P(s - 0.22, 0.72, r + 0.14), F.P(s + 0.22, 0.72, r + 0.14), F.P(s + 0.22, 0.92, r - 0.14), F.P(s - 0.22, 0.92, r - 0.14), hex('#77613c'), F.N(0, 1, 0.6)); kit.quad('metal', F.P(s - 0.22, 0.71, r + 0.14), F.P(s + 0.22, 0.71, r + 0.14), F.P(s + 0.22, 0.91, r - 0.14), F.P(s - 0.22, 0.91, r - 0.14), hex('#3a3833'), F.N(0, -1, -0.6));
    kit.uvScale = 3; for (const x of [-1, 1]) { lathe([x * 2.55, 2.75], [[0.14, 0.0], [0.19, 0.18], [0.13, 0.42], [0.14, 0.46], [0.07, 0.68], [0.01, 0.86]], 9, LEAF, 'rubble'); lathe([x * 2.55, 2.75], [[0.55, -0.1], [0.5, 0.04], [0.01, 0.06]], 10, STONE_L, 'rubble'); } kit.uvScale = 1;
  }
}

/** Solid parts: the base with its columns and railings (one steps up on foot, not on a bicycle), the three flights of steps, the plate. */
export function thaiColliders(site) {
  const LF = localFrame(site.frame.ox, site.frame.oz, site.frame.deg), ring = (P) => P.flatMap(([a, b]) => LF.W(a, b)), y0 = site.g - 1, y1 = site.g + 5, [a, e] = TH.plinth, out = [{ id: 'base', ring: ring(cross(a + 0.08, e + 0.08)), yMin: y0, yMax: y1 }];
  for (const [k, w, r] of [[0, 1.73, TH.stair], [1, 1.65, 4.6], [3, 1.65, 4.6]]) out.push({ id: `steps${k}`, ring: ring([[-w, e], [w, e], [w * (k ? 1 : 0.62), r], [-w * (k ? 1 : 0.62), r]].map(([s, q]) => turn(k, s, q))), yMin: y0, yMax: site.g + TH.floor });
  out.push({ id: 'plate', circle: [...LF.W(2.45, 3.75), 0.2], yMin: y0, yMax: site.g + 0.95 });
  return out;
}

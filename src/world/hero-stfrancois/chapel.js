// Chapelle de Guillaume Tell (Esplanade de Montbenon, 1902; visual QA flon-w12-14): a small hand-built model
// that replaces the generic block of its footprint. Yellow-ochre freestone (Hauterive-type) ashlar on a darker
// plinth, a steep pyramidal red-brown tile roof with a green copper finial, the front avant-corps with its
// gable, round-arched open porch, iron gate and steps (Mercié's Tell statue in the dark behind), barred
// windows on the sides and back and the fountain against the east wall.
// Reference: Wikimedia Commons File:Chapelle_de_Guillaume_Tell.JPG (CC BY-SA 3.0, Sissssou), see
// reports/hero-stfrancois/README.md. Frame and heights come from stfrancois.json → chapel (pipeline: the
// swissBUILDINGS3D footprint and LOD2 roof). Node-safe, same Builder/material parts as the other heroes; one
// code path for both LODs (≈ 2 k triangles).
import { Builder, rgb, cyl } from './geom.js';
import { roofUv } from './build.js';

const COL = {
  wall: '#a59475', plinth: '#867b65', cornice: '#ae9f82', inside: '#4a4235', roof: '#6d443a', hip: '#573830',
  copper: '#4f7f6a', iron: '#262624', dark: '#141414', water: '#34444a', bronze: '#3b3328',
};

/** c: stfrancois.json chapel → { builder, triangles } */
export function buildChapel(c, B = new Builder('stone')) {
  const t0 = B.triangles;
  const [ox, oz] = c.o, [nx, nz] = c.n, tx = nz, tz = -nx; // T: right when facing the front from outside
  const F = (a, y, k) => [ox + a * tx + k * nx, y, oz + a * tz + k * nz];
  const dT = [tx, 0, tz], dN = [nx, 0, nz], UP = [0, 1, 0], neg = (v) => [-v[0], -v[1], -v[2]];
  const triN = (a, b, d, col, n) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    const s = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2];
    if (s < 0) B.tri(a, d, b, col); else B.tri(a, b, d, col);
  };
  const quadN = (a, b, d, e, col, n) => { triN(a, b, d, col, n); triN(a, d, e, col, n); };
  /** Box in the chapel frame (a across the front, y up, k out of the front). */
  const box = (a0, a1, y0, y1, k0, k1, col, { top = col, bottom = false, front = true, back = true } = {}) => {
    const P = (a, y, k) => F(a, y, k);
    quadN(P(a1, y0, k0), P(a1, y0, k1), P(a1, y1, k1), P(a1, y1, k0), col, dT);
    quadN(P(a0, y0, k0), P(a0, y0, k1), P(a0, y1, k1), P(a0, y1, k0), col, neg(dT));
    if (front) quadN(P(a0, y0, k1), P(a1, y0, k1), P(a1, y1, k1), P(a0, y1, k1), col, dN);
    if (back) quadN(P(a0, y0, k0), P(a1, y0, k0), P(a1, y1, k0), P(a0, y1, k0), col, neg(dN));
    if (top) quadN(P(a0, y1, k0), P(a1, y1, k0), P(a1, y1, k1), P(a0, y1, k1), top, UP);
    if (bottom) quadN(P(a0, y0, k0), P(a1, y0, k0), P(a1, y0, k1), P(a0, y0, k1), col, neg(UP));
  };

  const h = c.h, p = c.p, kf = h + p; // body half size, porch projection, porch front plane
  const g = c.ground, gb = Math.min(c.base, g) - 0.4; // front ground (steps), foundation bottom
  const E = c.eave, A = c.apex; // cornice top, roof apex
  const wa = Math.min(1.95, h * 0.55), r = 0.95; // avant-corps half width, arch radius
  const fl = g + 0.5, sp = fl + 1.6; // porch floor, arch springing
  const base = rgb(COL.wall);
  const wcol = (y) => { const m = 0.8 + 0.2 * Math.min(1, Math.max(0, (y - g) / 2.2)); return [base[0] * m, base[1] * m, base[2] * m]; };
  const wall = (a0, a1, y0, y1, k, n) => {
    const ym = Math.min(y1, Math.max(y0, g + 2.2));
    for (const [u0, u1] of [[y0, ym], [ym, y1]]) if (u1 - u0 > 0.01) {
      const pts = Math.abs(n[1]) < 1e-9 && Math.abs(n[0] * tx + n[2] * tz) > 0.5
        ? [F(k, u0, a0), F(k, u0, a1), F(k, u1, a1), F(k, u1, a0)] // side wall (n = ±T): k is its a, a0..a1 the depth
        : [F(a0, u0, k), F(a1, u0, k), F(a1, u1, k), F(a0, u1, k)];
      const m = (wcol(u0)[0] + wcol(u1)[0]) / 2 / base[0];
      quadN(...pts, base.map((q) => q * m), n);
    }
  };

  // ---- body walls: sides (a = ±h), back (k = −h), front beside the avant-corps (k = h)
  B.use('stone');
  wall(-h, h, gb, E, h, dT);
  wall(-h, h, gb, E, -h, neg(dT));
  wall(-h, h, gb, E, -h, neg(dN));
  wall(-h, -wa, gb, E, h, dN);
  wall(wa, h, gb, E, h, dN);
  // ---- avant-corps: its sides and the front with the round-arched opening
  wall(h, kf, gb, E, wa, dT);
  wall(h, kf, gb, E, -wa, neg(dT));
  wall(-wa, -r, gb, E, kf, dN);
  wall(r, wa, gb, E, kf, dN);
  wall(-r, r, gb, fl, kf, dN);
  const SEG = 12, arc = (i, rad = r) => { const t = Math.PI - (Math.PI * i) / SEG; return [rad * Math.cos(t), sp + rad * Math.sin(t)]; };
  const top = wcol(E);
  for (let i = 0; i < SEG; i++) {
    const [a0, y0] = arc(i), [a1, y1] = arc(i + 1);
    quadN(F(a0, y0, kf), F(a1, y1, kf), F(a1, E, kf), F(a0, E, kf), top, dN);
  }
  // archivolt (a raised band around the arch) and the keystone
  const av = rgb(COL.cornice);
  for (let i = 0; i < SEG; i++) {
    const [a0, y0] = arc(i), [a1, y1] = arc(i + 1), [b0, z0] = arc(i, r + 0.2), [b1, z1] = arc(i + 1, r + 0.2);
    quadN(F(a0, y0, kf + 0.05), F(a1, y1, kf + 0.05), F(b1, z1, kf + 0.05), F(b0, z0, kf + 0.05), av, dN);
    const [m0, m1] = [(b0 + b1) / 2, (z0 + z1) / 2];
    quadN(F(b0, z0, kf), F(b1, z1, kf), F(b1, z1, kf + 0.05), F(b0, z0, kf + 0.05), av, [m0 * tx, m1 - sp, m0 * tz]);
  }
  box(-0.16, 0.16, sp + r - 0.05, sp + r + 0.32, kf, kf + 0.09, av);
  // pilasters at the avant-corps corners, with capitals and bases
  for (const s of [-1, 1]) {
    const a0 = s < 0 ? -wa - 0.02 : wa - 0.38, a1 = s < 0 ? -wa + 0.38 : wa + 0.02;
    box(a0, a1, fl, E - 0.35, kf, kf + 0.07, wcol(g + 2));
    box(a0 - 0.04, a1 + 0.04, E - 0.55, E - 0.35, kf, kf + 0.12, av);
  }
  // porch: the arch tunnel reveals, vault, floor and the dark back wall (cb)
  const cb = h - 1.7, dim = rgb(COL.inside);
  const shade = (k) => { const m = 0.55 + 0.45 * Math.min(1, Math.max(0, (k - cb) / (kf - cb))); return dim.map((q) => q * m * 2.2); };
  for (const s of [-1, 1]) quadN(F(s * r, fl, cb), F(s * r, fl, kf), F(s * r, sp, kf), F(s * r, sp, cb), shade(h), s < 0 ? dT : neg(dT));
  for (let i = 0; i < SEG; i++) {
    const [a0, y0] = arc(i), [a1, y1] = arc(i + 1), am = (a0 + a1) / 2, ym = (y0 + y1) / 2;
    quadN(F(a0, y0, cb), F(a1, y1, cb), F(a1, y1, kf), F(a0, y0, kf), shade(h - 0.5), [-am * tx, sp - ym, -am * tz]);
  }
  quadN(F(-r, fl, cb), F(r, fl, cb), F(r, fl, kf), F(-r, fl, kf), rgb(COL.plinth, 0.8), UP);
  const back = [[-r, fl], [r, fl], ...Array.from({ length: SEG + 1 }, (_, i) => arc(SEG - i))];
  for (let i = 1; i + 1 < back.length; i++) triN(F(back[0][0], back[0][1], cb), F(back[i][0], back[i][1], cb), F(back[i + 1][0], back[i + 1][1], cb), dim, dN);
  // Mercié's Tell and his son, a dim bronze silhouette on a pedestal at the back of the porch
  const bz = rgb(COL.bronze), [sx, , sz] = F(0, 0, cb + 0.55);
  box(-0.45, 0.45, fl, fl + 0.7, cb, cb + 1.0, rgb(COL.inside, 1.4));
  B.use('paint');
  cyl(B, sx, sz, fl + 0.7, fl + 2.15, 0.3, 0.2, 8, bz);
  cyl(B, sx, sz, fl + 2.15, fl + 2.45, 0.12, 0.1, 6, bz);
  const [s2x, , s2z] = F(0.32, 0, cb + 0.6);
  cyl(B, s2x, s2z, fl + 0.7, fl + 1.65, 0.16, 0.12, 6, bz);
  // iron gate: bars, rails, and the tympanum grille
  const iron = rgb(COL.iron), kg = kf - 0.3;
  const bar = (a, y0, y1, w = 0.028) => box(a - w / 2, a + w / 2, y0, y1, kg - w / 2, kg + w / 2, iron, { top: false });
  for (let a = -r + 0.1; a < r - 0.05; a += 0.14) bar(a, fl, sp + 0.08);
  for (const y of [fl + 0.12, fl + 0.95, sp + 0.04]) box(-r, r, y - 0.03, y + 0.03, kg - 0.02, kg + 0.02, iron);
  for (let i = 1; i < 6; i++) {
    const t = Math.PI - (Math.PI * i) / 6, ca = Math.cos(t), sa = Math.sin(t);
    const q0 = F(0.12 * ca, sp + 0.12 * sa, kg), q1 = F(0.9 * ca, sp + 0.9 * sa, kg);
    const w = [0.014 * -sa * tx, 0.014 * ca, 0.014 * -sa * tz];
    quadN([q0[0] - w[0], q0[1] - w[1], q0[2] - w[2]], [q1[0] - w[0], q1[1] - w[1], q1[2] - w[2]], [q1[0] + w[0], q1[1] + w[1], q1[2] + w[2]], [q0[0] + w[0], q0[1] + w[1], q0[2] + w[2]], iron, dN);
  }

  // ---- plinth, cornice
  B.use('stone');
  const pl = rgb(COL.plinth), cor = rgb(COL.cornice), cbot = E - 0.32;
  box(-h - 0.06, h + 0.06, gb, g + 0.42, -h - 0.06, h, pl);
  box(-wa - 0.06, wa + 0.06, gb, g + 0.42, h, kf + 0.06, pl, { top: false });
  box(-h - 0.13, h + 0.13, cbot, E, -h - 0.13, -h + 0.02, cor);
  box(-h - 0.13, -h + 0.02, cbot, E, -h, h + 0.13, cor);
  box(h - 0.02, h + 0.13, cbot, E, -h, h + 0.13, cor);
  box(-h, -wa, cbot, E, h - 0.02, h + 0.13, cor);
  box(wa, h, cbot, E, h - 0.02, h + 0.13, cor);
  box(-wa - 0.13, wa + 0.13, cbot, E, h, kf + 0.13, cor);
  // steps up to the porch floor
  for (let i = 1; i <= 3; i++) box(-wa + 0.05, wa - 0.05, gb + 0.3, g + (i * (fl - g)) / 3, kf, kf + 0.06 + 0.32 * (4 - i), pl);

  // ---- windows: a barred pair on each side and on the back, in stone frames
  const dark = rgb(COL.dark);
  const wins = [[dT, h], [neg(dT), -h], [neg(dN), -h]];
  for (const [n, d] of wins) {
    const side = n === wins[0][0] || n === wins[1][0];
    // W(u, y, o): u along the wall (right when facing it), o out of the wall
    const W = side
      ? (u, y, o) => F(d + Math.sign(d) * o, y, Math.sign(d) * -u)
      : (u, y, o) => F(-u, y, d - o);
    for (const uc of [-0.75, 0.75]) {
      const u0 = uc - 0.34, u1 = uc + 0.34, y0 = g + 2.15, y1 = g + 2.95;
      quadN(W(u0, y0, 0.01), W(u1, y0, 0.01), W(u1, y1, 0.01), W(u0, y1, 0.01), dark, n);
      const fr = (a0, a1, b0, b1) => {
        const P = [W(a0, b0, 0), W(a1, b0, 0), W(a1, b1, 0), W(a0, b1, 0)], Q = [W(a0, b0, 0.07), W(a1, b0, 0.07), W(a1, b1, 0.07), W(a0, b1, 0.07)];
        quadN(...Q, cor, n);
        for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; const m = [(P[k][0] + P[j][0]) / 2 - (P[0][0] + P[2][0]) / 2, (P[k][1] + P[j][1]) / 2 - (P[0][1] + P[2][1]) / 2, (P[k][2] + P[j][2]) / 2 - (P[0][2] + P[2][2]) / 2]; quadN(P[k], P[j], Q[j], Q[k], cor, m); }
      };
      fr(u0 - 0.1, u1 + 0.1, y0 - 0.14, y0); fr(u0 - 0.1, u1 + 0.1, y1, y1 + 0.12);
      fr(u0 - 0.1, u0, y0, y1); fr(u1, u1 + 0.1, y0, y1);
      B.use('paint');
      for (let k = 1; k < 5; k++) { const u = u0 + ((u1 - u0) * k) / 5; quadN(W(u - 0.015, y0, 0.04), W(u + 0.015, y0, 0.04), W(u + 0.015, y1, 0.04), W(u - 0.015, y1, 0.04), iron, n); }
      quadN(W(u0, y0 + 0.4, 0.045), W(u1, y0 + 0.4, 0.045), W(u1, y0 + 0.43, 0.045), W(u0, y0 + 0.43, 0.045), iron, n);
      B.use('stone');
    }
  }

  // ---- the fountain against the east wall (a = +h): back slab, upper bowl and spout, trough on a step
  {
    const S = (u, y, o) => F(h + o, y, u); // u along the wall depth, o out of the wall
    const sbox = (u0, u1, y0, y1, o0, o1, col) => {
      const P = (u, y, o) => S(u, y, o);
      quadN(P(u0, y0, o1), P(u1, y0, o1), P(u1, y1, o1), P(u0, y1, o1), col, dT);
      quadN(P(u0, y0, o0), P(u0, y0, o1), P(u0, y1, o1), P(u0, y1, o0), col, neg(dN));
      quadN(P(u1, y0, o0), P(u1, y0, o1), P(u1, y1, o1), P(u1, y1, o0), col, dN);
      quadN(P(u0, y1, o0), P(u1, y1, o0), P(u1, y1, o1), P(u0, y1, o1), col, UP);
    };
    sbox(-0.6, 0.6, g + 0.4, g + 1.75, 0, 0.12, cor);
    sbox(-0.75, 0.75, g + 1.75, g + 1.9, 0, 0.18, cor);
    sbox(-1.05, 1.05, gb + 0.3, g + 0.08, 0, 0.9, pl);
    sbox(-0.85, 0.85, g + 0.08, g + 0.5, 0, 0.62, cor);
    quadN(S(-0.75, g + 0.505, 0.06), S(0.75, g + 0.505, 0.06), S(0.75, g + 0.505, 0.54), S(-0.75, g + 0.505, 0.54), rgb(COL.water), UP);
    const [bx, , bz] = S(0, 0, 0.32);
    cyl(B, bx, bz, g + 0.95, g + 1.2, 0.12, 0.3, 10, cor);
    B.use('paint');
    const [px, , pz] = S(0, 0, 0.16);
    cyl(B, px, pz, g + 1.38, g + 1.44, 0.03, 0.03, 6, rgb(COL.copper));
    B.use('stone');
  }

  // ---- roofs: the pyramid (eave overhang ov) with hip ridges, the front gable roof, soffits and fascias
  B.use('tiles');
  const ov = Math.max(0.05, p - 0.08), H = h + ov, Ep = E + 0.01, Ef = Ep + 0.12;
  const tile = rgb(COL.roof), hip = rgb(COL.hip), apex = F(0, A, 0);
  const corners = [F(-H, Ef, -H), F(H, Ef, -H), F(H, Ef, H), F(-H, Ef, H)];
  const ctr = F(0, (Ef + A) / 2, 0);
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4];
    const m = [(a[0] + b[0] + apex[0]) / 3 - ctr[0], (a[1] + b[1] + apex[1]) / 3 - ctr[1], (a[2] + b[2] + apex[2]) / 3 - ctr[2]];
    B.uvp = roofUv(a, b, apex);
    triN(a, b, apex, tile.map((q) => q * (0.95 + 0.04 * i)), m);
  }
  B.uvp = null;
  for (const a of corners) { // hip ridges: a low ridge-tile prism along each hip
    const ax = apex[0] - a[0], az = apex[2] - a[2], L = Math.hypot(ax, az), wx = (-az / L) * 0.09, wz = (ax / L) * 0.09;
    const up = 0.07;
    const l0 = [a[0] + wx, a[1] + 0.01, a[2] + wz], r0 = [a[0] - wx, a[1] + 0.01, a[2] - wz], t0 = [a[0], a[1] + up, a[2]];
    const l1 = [apex[0] + wx, apex[1] - 0.04, apex[2] + wz], r1 = [apex[0] - wx, apex[1] - 0.04, apex[2] - wz], t1 = [apex[0], apex[1] + up, apex[2]];
    quadN(l0, l1, t1, t0, hip, [wx, 0.2, wz]);
    quadN(r0, r1, t1, t0, hip, [-wx, 0.2, -wz]);
  }
  // front gable roof (ridge out over the porch, into the pyramid)
  const gp = 1.25, ga = wa + 0.3, Yr = Ef + ga * gp, kg0 = kf + 0.3;
  const kIn = Math.max(0, (H * (A - Yr)) / (A - Ef) - 0.4);
  for (const s of [-1, 1]) {
    const a = F(0, Yr, kg0), b = F(0, Yr, kIn), d = F(s * ga, Ef, kIn), e = F(s * ga, Ef, kg0);
    B.uvp = roofUv(e, d, a);
    quadN(a, b, d, e, tile.map((q) => q * (s < 0 ? 0.92 : 1.02)), [s * tx * gp, 1, s * tz * gp]);
    B.uvp = null;
    // underside and the raking fascia
    quadN(F(0, Yr - 0.12, kg0), F(0, Yr - 0.12, kIn), F(s * ga, Ef - 0.12, kIn), F(s * ga, Ef - 0.12, kg0), rgb(COL.inside, 1.6), [-s * tx * gp, -1, -s * tz * gp]);
    quadN(F(0, Yr - 0.12, kg0), F(s * ga, Ef - 0.12, kg0), F(s * ga, Ef, kg0), F(0, Yr, kg0), rgb(COL.cornice), dN);
  }
  // ridge tile on the gable roof
  quadN(F(-0.08, Yr - 0.06, kg0), F(-0.08, Yr - 0.06, kIn), F(0, Yr + 0.07, kIn), F(0, Yr + 0.07, kg0), hip, [-tx, 1, -tz]);
  quadN(F(0.08, Yr - 0.06, kg0), F(0.08, Yr - 0.06, kIn), F(0, Yr + 0.07, kIn), F(0, Yr + 0.07, kg0), hip, [tx, 1, tz]);
  // pyramid soffit (between the wall line and the eave) and fascia
  B.use('stone');
  const soff = rgb(COL.cornice, 0.75);
  const ring = (q) => [F(-q, Ep, -q), F(q, Ep, -q), F(q, Ep, q), F(-q, Ep, q)];
  const inner = ring(h + 0.13), outer = ring(H);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    quadN(inner[i], inner[j], outer[j], outer[i], soff, neg(UP));
    const fa = outer[i], fb = outer[j];
    const m = [(fa[0] + fb[0]) / 2 - ox, 0, (fa[2] + fb[2]) / 2 - oz];
    quadN(fa, fb, [fb[0], Ef, fb[2]], [fa[0], Ef, fa[2]], cor, m);
  }
  // gable face (tympanum) above the porch cornice, with a round medallion
  const yt = (a) => Yr - 0.12 - Math.abs(a) * gp, tym = [[-wa, E], [wa, E], [wa, yt(wa)], [0, yt(0)], [-wa, yt(wa)]];
  for (let i = 1; i + 1 < tym.length; i++) triN(F(tym[0][0], tym[0][1], kf), F(tym[i][0], tym[i][1], kf), F(tym[i + 1][0], tym[i + 1][1], kf), wcol(E + 1), dN);
  const mY = E + (Yr - E) * 0.42;
  for (let i = 0; i < 10; i++) {
    const t0 = (Math.PI * 2 * i) / 10, t1 = (Math.PI * 2 * (i + 1)) / 10;
    triN(F(0, mY, kf + 0.06), F(0.42 * Math.cos(t0), mY + 0.42 * Math.sin(t0), kf + 0.03), F(0.42 * Math.cos(t1), mY + 0.42 * Math.sin(t1), kf + 0.03), av, dN);
  }

  // ---- copper: finial and the downpipe at the avant-corps corner
  B.use('paint');
  const cu = rgb(COL.copper), [fx, , fz] = apex;
  cyl(B, fx, fz, A - 0.3, A + 0.25, 0.16, 0.1, 8, cu);
  cyl(B, fx, fz, A + 0.25, A + 0.42, 0.1, 0.17, 8, cu, { cap: false });
  cyl(B, fx, fz, A + 0.42, A + 0.6, 0.17, 0.05, 8, cu, { cap: false });
  cyl(B, fx, fz, A + 0.6, A + 1.25, 0.04, 0, 6, cu);
  const [dx, , dz] = F(wa + 0.14, 0, h + 0.1);
  cyl(B, dx, dz, g, Ef, 0.05, 0.05, 6, cu);
  B.use('stone');
  return { builder: B, triangles: B.triangles - t0 };
}

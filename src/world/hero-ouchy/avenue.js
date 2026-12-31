// Avenue d'Ouchy side of the Navigation block (survey building 2656): the survey lumps four houses into one id, so
// this file tells them apart (photo av-ouchy-2, SWISSIMAGE for the roofs) and draws what only these fronts have:
//   - the Aulac's own avenue front: beige, pilaster strips, a deep cove under the eaves, iron balconies on consoles,
//     shops with awnings, a pale zinc upper roof with rows of clay chimney pots,
//   - the low grey corner shop between the two houses (Coop),
//   - the White Horse: white rusticated piers, pale yellow bays, light blue-grey shutters, pediments, balconies on
//     big consoles, red shop fronts under dark awnings, plain clay-tile roof,
//   - the house on Rue du Lac (its walls were blank).
// The walls themselves stay where the survey has them (colliders, signs). Node-safe. Owner: hero-ouchy.
import { rgb, scale3 } from './geom.js';

/** The walls drawn here, by the plane they stand in: normal (x, z), its distance d, from and to along it, foot. Their numbers in the data move
 *  whenever the houses are built anew: picked by number, the Aulac's cornice hung in the air over the pub beside it (w19, report 74). */
const WALLS = {
  front: [1, -0.037, -551.4, 703.9, 752.8, 372], north: [0.027, -1, -737.8, -521.9, -505.2, 372], shop: [1, -0.032, -549.8, 694.1, 706.3, 372],
  horse: [0.998, 0.06, -483.1, 718.6, 744.8, 372], horseN: [0.06, -0.998, -718.4, -496.4, -483.4, 372], horseW: [-0.998, -0.061, 495.9, -739, -718.8, 380.9], horseS: [-0.06, 0.998, 738.7, 483.2, 496.3, 380.9],
  lac1: [-0.461, 0.887, 946.7, 186.9, 215.3, 372], lac2: [-0.887, -0.461, 215.3, -946.7, -934.9, 372], lac3: [0.461, -0.888, -934.8, -215.7, -187.2, 372], lac4: [0.888, 0.459, -188.7, 934.5, 946.3, 372],
};
const REGION = { whitehorse: ['horse', 'horseN', 'horseW', 'horseS'], aulac: ['front', 'north'], corner: ['shop'], dulac: ['lac1', 'lac2', 'lac3', 'lac4'] };
/** → { name: number of that wall in b.facets }, and how far the worst of them is off. */
export function wallsOf(b) {
  const at = {};
  let off = 0;
  for (const [name, [nx, nz, d, u0, u1, y0]] of Object.entries(WALLS)) {
    let best = Infinity;
    b.facets.forEach((f, i) => {
      const e = 20 * Math.hypot(f.n[0] - nx, f.n[1] - nz) + Math.abs(f.d - d) + Math.abs(f.u[0] - u0) + Math.abs(f.u[1] - u1) + Math.abs(f.y[0] - y0);
      if (e < best) { best = e; at[name] = i; }
    });
    off = Math.max(off, best);
  }
  return { at, off };
}
/** Styles per region, over the building's own (see STYLES in build.js). */
export const REGIONS = {
  riviera: { wall: rgb('#c4b080'), trim: rgb('#cbc5b4'), frame: rgb('#dcd9d0'), shutter: rgb('#b0904a'), depth: 0.18, surround: 0.12 },
  whitehorse: { wall: rgb('#c6bfa8'), trim: rgb('#c6c5c1'), frame: rgb('#d9d7d0'), shutter: rgb('#8e949c'), depth: 0.2, surround: 0.15 },
  aulac: { wall: rgb('#b6a48a'), trim: rgb('#c2b59d'), frame: rgb('#d5cbb8'), depth: 0.24, surround: 0.12 },
  corner: { wall: rgb('#9c9b95'), trim: rgb('#a8a69f'), frame: rgb('#c9c8c2'), awning: rgb('#c98a2c'), depth: 0.18, surround: 0.08 },
  dulac: { wall: rgb('#c3b79d'), trim: rgb('#b5b0a4'), frame: rgb('#dcd9d0'), shutter: rgb('#5d6f63'), depth: 0.18, surround: 0.12 },
};
const C = {
  iron: rgb('#3b2f2c'), red: rgb('#8a2318'), redDark: rgb('#5e1812'), navy: rgb('#20242b'), stripe: rgb('#a7a9a8'), dark: rgb('#33373a'),
  orange: rgb('#c4502a'), cream: rgb('#c9bfa8'), yellow: rgb('#c98f2c'), pot: rgb('#8d4a33'), stack: rgb('#a89f8f'), fascia: rgb('#4a3a33'), glass: rgb('#20262b', 0.6),
};
// Aulac avenue front: 16 axes, every third one with a balcony; five storeys above the shops' floor
const A0 = { n: 16, u0: 705.75, step: 3.06, sills: [379.7, 383.1, 386.5, 389.9], balcony: (k) => k % 3 === 2, shopTop: 379.0, cove: 392.75, eave: 394.35, out: 1.15 };
const aU = (k) => A0.u0 + k * A0.step;
// White Horse avenue front: 6 axes; balconies on the outer ones, pediments between
const WH = { us: [720.5, 723.75, 726.95, 730.15, 733.35, 736.8], shopTop: 383.1, sills: [384.2, 387.3, 390.5, 393.8] };

/** Region of a facet, windows and roofs of the four houses. Runs once, right after decoding. */
export function dressAvenue(b) {
  if (b.key !== 'navigation' || b.avenue) return;
  b.avenue = true;
  const at = (b.at = wallsOf(b).at);
  for (const [r, list] of Object.entries(REGION)) for (const name of list) b.facets[at[name]].r = r;
  // the survey's wall triangle that never made it into the data: 122 m² of the avenue front stood open
  const o = b.origin, add = [[-524.24, 383.32, 748.16], [-524.85, 380.11, 731.59], [-525.14, 394.6, 723.76]];
  const pos = new Int16Array(b.pos.length + 9);
  pos.set(b.pos);
  add.forEach((p, i) => p.forEach((v, j) => { pos[b.pos.length + 3 * i + j] = Math.round((v - o[j]) * 100); }));
  b.pos = pos;
  b.tri = [...b.tri, 2, at.front, 0];

  const mine = new Set(Object.values(at));
  const W = b.windows.filter((w) => !mine.has(w[0])), D = b.dormers.filter((d) => d[0] !== at.front);
  const dormer = b.dormers.find((d) => d[0] === at.front);
  for (let k = 0; k < A0.n; k++) {
    const u = aU(k), bal = A0.balcony(k);
    W.push([at.front, u, 375.75, 2.2, 2.5, 'plain', 0]);
    A0.sills.forEach((s, i) => {
      const top = i === A0.sills.length - 1, door = bal && i > 0;
      W.push([at.front, u, door ? s - 0.35 : s, door ? 1.35 : 1.1, (door ? 2.55 : 2.1) + (top ? 0.25 : 0), top ? 'arch' : 'plain', door ? 0 : 2]);
    });
    if (dormer) D.push([at.front, u, ...dormer.slice(2)]);
  }
  // north side above the corner shop: one axis of windows in an otherwise plain wall
  A0.sills.slice(1).forEach((s, i) => W.push([at.north, -516.3, s, 1.1, i === 2 ? 2.35 : 2.1, i === 2 ? 'arch' : 'plain', 2]));
  for (let k = 0; k < 4; k++) W.push([at.shop, 696.4 + k * 2.75, 381.9, 1.25, 1.7, 'plain', k === 1 || k === 2 ? 2 : 0]);
  WH.us.forEach((u, k) => WH.sills.forEach((s, i) => {
    const door = (k === 0 || k === 5) && (i === 1 || i === 2);
    W.push([at.horse, u, door ? s - 0.3 : s, 1.1, (i === 0 ? 1.8 : i === 3 ? 1.75 : 2.05) + (door ? 0.3 : 0), 'plain', 32]);
  }));
  for (const [f, us, y0] of [[at.horseN, [-494.6, -491.4, -488.2, -485.1], 380], [at.horseS, [485.1, 488.2, 491.4, 494.6], 384], [at.horseW, [-738.2, -734.9, -731.6, -728.3, -725, -721.9], 386]])
    for (const u of us) for (const [i, s] of WH.sills.entries()) if (s > y0) W.push([f, u, s, 1.1, i === 0 ? 1.8 : i === 3 ? 1.75 : 2.05, 'plain', 32]);
  for (const f of REGION.dulac.map((name) => at[name])) {
    const [ua, ub] = b.facets[f].u, n = Math.floor((ub - ua - 1) / 3.1);
    for (let k = 0; k < n; k++) for (const s of [376.7, 379.7, 382.6]) if (s > b.facets[f].y[0] + 0.3) W.push([f, ua + ((k + 0.5) * (ub - ua)) / n, s, 1.05, 1.7, 'plain', 32]);
  }
  b.windows = W; b.dormers = D;
  b.courses = b.courses.filter((c) => c[0] !== at.front && c[0] !== at.north);
  // roofs: only the steep skirt of the Aulac has the zigzag tiles, its upper roof is pale zinc; the others clay tiles
  for (const t of roofTris(b)) {
    const P = b.planes[t.ref];
    if (P.kind !== 'tile') continue;
    if ((t.x > -545 && t.z < 712) || t.x < -603) Object.assign(P, { pat: 'terracotta', clay: t.x < -603 ? '#b49075' : '#a0745c' });
    else if (P.slope < 40 && t.y > 396) P.kind = 'flat';
  }
}
function roofTris(b) {
  const o = b.origin, out = [];
  for (let t = 0; t < b.tri.length / 3; t++) {
    if (b.tri[3 * t] !== 9) continue;
    const m = [0, 1, 2].map((j) => (b.pos[9 * t + j] + b.pos[9 * t + 3 + j] + b.pos[9 * t + 6 + j]) / 300 + o[j]);
    out.push({ ref: b.tri[3 * t + 1], x: m[0], y: m[1], z: m[2] });
  }
  return out;
}

/** The parts that only these fronts have. K = { STONE, C } of build.js. */
export function* avenue(B, b, X, near, K) {
  if (b.key !== 'navigation') return;
  const { STONE } = K, { whitehorse: R5, aulac: R0, corner: R29 } = REGIONS;
  const stone = (c, k = STONE.trim) => B.set('stone', c, k), paint = (c) => B.set('paint', c, 0);
  const slab = (P, a0, a1, y0, y1, c0, c1, skip = ['c0']) => B.box(P, a0, a1, y0, y1, c0, c1, skip);
  const awning = (F, u0, u1, y, out, drop, col, val = col) => {
    const P = F.P;
    paint(col);
    B.quad(P(u0, y, 0.08), P(u1, y, 0.08), P(u1, y - drop, out), P(u0, y - drop, out), [F.N[0], 1, F.N[2]]);
    paint(scale3(col, 0.45));
    B.quad(P(u0, y - 0.03, 0.08), P(u1, y - 0.03, 0.08), P(u1, y - drop - 0.03, out), P(u0, y - drop - 0.03, out), [0, -1, 0]);
    paint(val);
    slab(P, u0, u1, y - drop - 0.28, y - drop, out - 0.03, out, []);
  };
  const rail = (F, u0, u1, y, out) => { // wrought-iron balustrade round a balcony slab
    const P = F.P;
    paint(C.iron);
    slab(P, u0, u1, y + 0.94, y + 1.0, out - 0.05, out, []);
    slab(P, u0, u1, y + 0.1, y + 0.14, out - 0.04, out - 0.01, []);
    for (const a of [u0, u1 - 0.04]) for (const yy of [0.12, 0.96]) slab(P, a, a + 0.04, y + yy - 0.03, y + yy + 0.03, 0, out, []);
    for (let a = u0; a <= u1 + 0.01; a += 0.17) B.quad(P(a - 0.014, y, out - 0.02), P(a + 0.014, y, out - 0.02), P(a + 0.014, y + 0.95, out - 0.02), P(a - 0.014, y + 0.95, out - 0.02), F.N);
    for (const a of [u0 + 0.02, u1 - 0.02]) for (let c = 0.15; c < out - 0.05; c += 0.17) B.quad(P(a, y, c - 0.014), P(a, y, c + 0.014), P(a, y + 0.95, c + 0.014), P(a, y + 0.95, c - 0.014), [F.T[0] * (a < (u0 + u1) / 2 ? -1 : 1), 0, F.T[2] * (a < (u0 + u1) / 2 ? -1 : 1)]);
  };
  const balcony = (F, u, hw, y, out, col, big) => {
    stone(col);
    slab(F.P, u - hw, u + hw, y - 0.17, y, 0, out);
    if (near) slab(F.P, u - hw + 0.06, u + hw - 0.06, y - 0.27, y - 0.17, 0, out - 0.12);
    const h = big ? 0.85 : 0.6;
    for (const s of near ? [-1, 1] : []) { // scrolled consoles: three shrinking blocks
      const a = u + s * (hw - 0.3);
      for (let i = 0; i < 3; i++) slab(F.P, a - 0.12, a + 0.12, y - 0.27 - (h * (i + 1)) / 3, y - 0.27 - (h * i) / 3, 0, (out - 0.2) * (1 - i * 0.32));
    }
    if (near) rail(F, u - hw + 0.03, u + hw - 0.03, y, out - 0.03);
    else { paint(C.iron); slab(F.P, u - hw, u + hw, y + 0.85, y + 1, out - 0.05, out, []); }
  };

  // ---------------------------------------------------------------- the Aulac's avenue front and north side
  const side = b.at;
  for (const fi of [side.front, side.north]) {
    const F = X.frames[fi], P = F.P, [ua, ub] = b.facets[fi].u;
    const L = fi === side.front ? ua - A0.out : ua, Rr = fi === side.front ? ub : ub + A0.out; // the shared corner is a mitre
    const at = (u, c) => (fi === side.front ? Math.max(u, ua - c) : Math.min(u, ub + c));
    // cove: a quarter ellipse from the wall out to the eave, brown fascia board, zinc edge
    const seg = near ? 6 : 2, pr = [];
    for (let i = 0; i <= seg; i++) { const t = (i / seg) * (Math.PI / 2); pr.push([A0.cove + (A0.eave - A0.cove) * Math.sin(t), A0.out * (1 - Math.cos(t))]); }
    stone(R0.trim, STONE.plaster);
    for (let i = 0; i < seg; i++) {
      const [y0, c0] = pr[i], [y1, c1] = pr[i + 1];
      B.quad(P(at(L, c0), y0, c0), P(at(Rr, c0), y0, c0), P(at(Rr, c1), y1, c1), P(at(L, c1), y1, c1), [F.N[0], -0.6, F.N[2]]);
    }
    paint(C.fascia);
    B.quad(P(L, A0.eave, A0.out), P(Rr, A0.eave, A0.out), P(Rr, A0.eave + 0.28, A0.out), P(L, A0.eave + 0.28, A0.out), F.N);
    B.set('roof', K.C.zinc, 2, 0);
    B.quad(P(L, A0.eave + 0.28, A0.out), P(Rr, A0.eave + 0.28, A0.out), P(at(Rr, -0.3), A0.eave + 0.6, -0.3), P(at(L, -0.3), A0.eave + 0.6, -0.3), [0, 1, 0]);
    // pilaster strips with capitals; string course over the shops
    const strips = [];
    if (fi === side.front) { strips.push(ua + 0.3); for (let k = 0; k < A0.n - 1; k++) if (k % 3 !== 0) strips.push(aU(k) + A0.step / 2); strips.push(ub - 0.3); }
    else strips.push(ua + 0.3, -517.9, -514.7, -509.9, ub - 0.3);
    const foot = fi === side.front ? A0.shopTop : 380.2;
    for (const u of strips) {
      stone(R0.wall, STONE.plaster);
      slab(P, u - 0.26, u + 0.26, foot, A0.cove + 0.1, 0, 0.13);
      stone(R0.trim);
      if (near) { slab(P, u - 0.33, u + 0.33, 391.55, 391.8, 0, 0.22); slab(P, u - 0.29, u + 0.29, 391.3, 391.42, 0, 0.17); }
    }
    if (near) { // the arches the cove rises from, between the strips
      stone(R0.trim);
      for (let i = 0; i + 1 < strips.length; i++) {
        const a = strips[i] + 0.26, c = strips[i + 1] - 0.26, r = (c - a) / 2, m = (a + c) / 2, rise = Math.min(r, 1.0), n = 10;
        for (let j = 0; j < n; j++) {
          const q = (t, d) => [m - (r - d) * Math.cos(t), 391.8 + (rise - d * 0.6) * Math.sin(t)];
          const t0 = (Math.PI * j) / n, t1 = (Math.PI * (j + 1)) / n, p0 = q(t0, 0), p1 = q(t1, 0), p2 = q(t1, 0.16), p3 = q(t0, 0.16);
          B.quad(P(p0[0], p0[1], 0.1), P(p1[0], p1[1], 0.1), P(p2[0], p2[1], 0.1), P(p3[0], p3[1], 0.1), F.N);
          B.quad(P(p2[0], p2[1], 0.1), P(p3[0], p3[1], 0.1), P(p3[0], p3[1], 0), P(p2[0], p2[1], 0), [0, -1, 0]);
        }
      }
    }
    yield;
  }
  {
    const F = X.frames[side.front], P = F.P, [ua, ub] = b.facets[side.front].u;
    stone(R0.trim);
    slab(P, ua, ub, A0.shopTop - 0.3, A0.shopTop, 0, 0.22);
    slab(P, ua, ub, A0.shopTop - 0.75, A0.shopTop - 0.3, 0, 0.08);
    for (let k = 0; k < A0.n; k++) if (A0.balcony(k)) for (let i = 1; i < 4; i++) balcony(F, aU(k), 1.25, A0.sills[i] - 0.37, 0.95, R0.trim, false);
    // awnings over the shops (photo: cream, orange-red)
    [[1, 2, C.cream], [4, 5, C.orange], [7, 7, C.cream], [9, 11, C.orange], [13, 14, C.orange]].forEach(([a, c, col]) => awning(F, aU(a) - 1.35, aU(c) + 1.35, 378.75, 1.5, 0.75, col));
    yield;
  }
  // rows of clay chimney pots on low stacks along the zinc roof (SWISSIMAGE)
  for (const [x, z, n] of [[-529.4, 727.4, 6], [-534.2, 728.2, 7], [-534, 735.2, 6], [-529.2, 742, 5], [-534.6, 749.2, 7], [-535, 756.5, 6], [-530.5, 763, 6], [-537.5, 771.5, 6], [-549.5, 779.5, 6], [-568.5, 775.5, 5]]) {
    const y = roofY(b, x, z);
    if (y === null) continue;
    const L = n * 0.36 + 0.3, G = (a, h, c) => [x + a, y + h, z + c];
    stone(C.stack, STONE.plaster);
    B.box(G, -L / 2, L / 2, -0.5, 1.0, -0.32, 0.32, ['b0']);
    B.set('paint', C.pot, 0);
    if (near) for (let i = 0; i < n; i++) B.cyl(x - L / 2 + 0.33 + i * 0.36, z, y + 1.0, y + 1.95 + 0.25 * ((i * 7) % 3), 0.13, 0.11, 6, { cap: true });
    else B.box(G, -L / 2 + 0.15, L / 2 - 0.15, 1.0, 1.9, -0.12, 0.12, ['b0']);
  }
  yield;

  // ---------------------------------------------------------------- the low corner shop (29)
  {
    const F = X.frames[side.shop], P = F.P, [ua, ub] = b.facets[side.shop].u, off = Math.max(0, X.wallOff(side.shop, 700, 380));
    const Q = (u, y, c) => P(u, y, c + off);
    paint(C.dark);
    slab(Q, ua, ub, 380.15, 381.3, 0, 0.14);
    B.set('glass', C.glass, 0);
    B.quad(Q(ua + 0.4, 377, 0.03), Q(ub - 0.4, 377, 0.03), Q(ub - 0.4, 380.15, 0.03), Q(ua + 0.4, 380.15, 0.03), F.N);
    paint(C.dark);
    for (let u = ua + 0.4; u < ub; u += 2.35) slab(Q, u - 0.12, u + 0.12, 376.8, 380.15, 0, 0.1);
    if (near) for (const u of [699.15, 701.9]) awning({ ...F, P: Q }, u - 0.7, u + 0.7, 383.5, 0.8, 1.1, R29.awning);
    awning({ ...F, P: Q }, ub - 4.4, ub - 0.3, 380.6, 1.5, 0.7, C.yellow);
    yield;
  }

  // ---------------------------------------------------------------- the White Horse
  for (const fi of [side.horse, side.horseN]) {
    const F = X.frames[fi], P = F.P;
    const us = fi === side.horse ? WH.us : [-494.6, -491.4, -488.2, -485.1], [ua, ub] = fi === side.horse ? [718.56, 738.81] : b.facets[side.horseN].u;
    // rusticated white piers at the ends and between the outer and the inner bays; white ground and first floor
    const wide = 1.25, piers = [[ua, us[0] - wide], [us[us.length - 1] + wide, ub]].filter(([a, c]) => c > a + 0.1);
    if (fi === side.horse) piers.push([us[0] + wide, us[1] - wide], [us[4] + wide, us[5] - wide]);
    for (const [a, c] of piers) for (let y = WH.shopTop + 0.6; y < 396.2; y += near ? 0.46 : 12.5) {
      stone(R5.trim);
      slab(P, a, c, y, Math.min(396.3, y + (near ? 0.42 : 12.5)), 0, 0.07);
    }
    stone(R5.trim);
    slab(P, ua, ub, WH.shopTop, WH.shopTop + 0.62, 0, 0.03); // flat fascia: the sign hangs on it
    slab(P, ua, ub, WH.shopTop + 0.62, WH.shopTop + 0.78, 0, 0.2);
    slab(P, ua, ub, 386.55, 386.8, 0, 0.12);
    if (near) slab(P, ua, ub, 393.2, 393.36, 0, 0.09);
    for (let k = 0; k < us.length; k++) {
      const u = us[k], outer = fi === side.horse && (k === 0 || k === us.length - 1);
      if (outer) { for (const i of [1, 2]) balcony(F, u, 1.3, WH.sills[i] - 0.32, 1.05, R5.trim, true); continue; }
      if (!near) continue;
      // pediment on brackets over the first-floor window
      const y = WH.sills[1] + 2.05 + 0.22, hw = 1.0;
      stone(R5.trim);
      slab(P, u - hw, u + hw, y, y + 0.14, 0, 0.3);
      B.tri(P(u - hw, y + 0.14, 0.12), P(u + hw, y + 0.14, 0.12), P(u, y + 0.72, 0.12), F.N);
      for (const s of [-1, 1]) {
        const e = [u + s * hw, y + 0.14], t = [u, y + 0.72];
        B.quad(P(e[0], e[1], 0.32), P(t[0], t[1], 0.32), P(t[0], t[1] + 0.15, 0.32), P(e[0], e[1] + 0.15, 0.32), F.N);
        B.quad(P(e[0], e[1] + 0.15, 0.32), P(t[0], t[1] + 0.15, 0.32), P(t[0], t[1] + 0.15, 0), P(e[0], e[1] + 0.15, 0), [F.T[0] * s, 1, F.T[2] * s]);
        B.quad(P(e[0], e[1], 0.32), P(t[0], t[1], 0.32), P(t[0], t[1], 0.12), P(e[0], e[1], 0.12), [0, -1, 0]);
        slab(P, u + s * 0.82 - 0.09, u + s * 0.82 + 0.09, y - 0.35, y, 0, 0.2);
      }
      const w = WH.sills[2] + 2.05 + 0.2;
      slab(P, u - 0.95, u + 0.95, w, w + 0.13, 0, 0.22);
    }
    // ground floor: white rusticated piers, red shop fronts, dark awnings
    for (let k = 0; k < us.length - 1 + (fi === side.horse ? 0 : 0); k++) {
      const a = us[k] + 0.35, c = us[k + 1] - 0.35, g = b.facets[fi].g - 0.6, y1 = WH.shopTop - 0.25;
      paint(C.red);
      slab(P, a, c, g, y1, 0, 0.05);
      const n = 4, w = (c - a) / n;
      for (let i = 0; near && i < n; i++) {
        paint(C.redDark);
        slab(P, a + i * w + 0.08, a + (i + 1) * w - 0.08, y1 - 1.0, y1 - 0.12, 0.05, 0.07);
        B.set('glass', C.glass, 0);
        B.quad(P(a + i * w + 0.14, y1 - 2.4, 0.08), P(a + (i + 1) * w - 0.14, y1 - 2.4, 0.08), P(a + (i + 1) * w - 0.14, y1 - 0.18, 0.08), P(a + i * w + 0.14, y1 - 0.18, 0.08), F.N);
      }
    }
    stone(R5.trim);
    for (const u of us) for (let y = b.facets[fi].g - 0.6; y < WH.shopTop - 0.05; y += near ? 0.46 : 6) slab(P, u - 0.4, u + 0.4, y, Math.min(WH.shopTop, y + (near ? 0.42 : 6)), 0, 0.1);
    if (fi === side.horse) for (const k of [0, 2, 4]) awning(F, us[k] - 0.2, us[k + 1] + 0.2, WH.shopTop - 0.95, 1.5, 0.6, C.stripe, C.navy); // the sign hangs above
    yield;
  }
}

/** Height of the roof at (x, z), or null. */
function roofY(b, x, z) {
  let best = null;
  const o = b.origin, V = (i) => [o[0] + b.pos[3 * i] / 100, o[1] + b.pos[3 * i + 1] / 100, o[2] + b.pos[3 * i + 2] / 100];
  for (let t = 0; t < b.tri.length / 3; t++) {
    if (b.tri[3 * t] !== 9) continue;
    const [p, q, r] = [V(3 * t), V(3 * t + 1), V(3 * t + 2)];
    const d = (q[2] - r[2]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[2] - r[2]);
    if (Math.abs(d) < 1e-6) continue;
    const l1 = ((q[2] - r[2]) * (x - r[0]) + (r[0] - q[0]) * (z - r[2])) / d, l2 = ((r[2] - p[2]) * (x - r[0]) + (p[0] - r[0]) * (z - r[2])) / d;
    if (l1 < 0 || l2 < 0 || l1 + l2 > 1) continue;
    const y = l1 * p[1] + l2 * q[1] + (1 - l1 - l2) * r[1];
    if (best === null || y > best) best = y;
  }
  return best;
}

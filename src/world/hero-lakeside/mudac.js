// mudac / Photo Élysée (Plateforme 10, Aires Mateus 2022): a white concrete cube split all the way round by one
// zigzag slit of glass. Node-safe. Owner: hero-lakeside.
// swissBUILDINGS3D id 2778 still has the building pit; the plan here is the roof edge in SWISSIMAGE (43 × 44 m, its
// south-west and north-west corners are the survey's). Heights come from a camera fitted to a Commons photo of the
// south-east corner ("PHOTO ELYSÉE MUDAC Juin 2022", residual ~1.5 px, scale from the 43 m sides): the cube stands
// 15.7 m above the forecourt; the slit's edges are read off with the same camera. The north and west faces stand
// against the retaining walls and are not on any photo: their slit just closes the ring.
import { hex, mix, rnd, localFrame } from './kit.js';

const C = {
  wall: hex('#bdb9af'), wallLow: hex('#b6b2a8'), soffit: hex('#8f8c85'), glass: hex('#7e898c'), glassLow: hex('#3c423f'), frame: hex('#2a2d2f'),
  letter: hex('#c6c2b8'), letterSide: hex('#85827b'), roof: hex('#b4b2ac'), pv: hex('#1e252e'), slot: hex('#1d1e1f'),
  side: hex('#96938b'), step: hex('#8d8a84'), riser: hex('#77746e'), rail: hex('#5b5650'), lock: hex('#a9a9a6'),
};
export const MUDAC = {
  A: 43, B: 44.1, h: 15.6, foot: 7.2,   // (foot: down to the sunken garden in the north-east, 6.6 m under the forecourt)
  recess: 1.2, deep: 3.4,
  // per face, u from its first corner: slit's upper edge, its lower edge (0 = the forecourt), metres above it
  faces: {
    east: { up: [[0, 5.2], [14.5, 2.85], [44.1, 6.1]], low: [[0, 4.0], [13.9, 0.05], [25.0, 0.05], [44.1, 4.8]] },
    south: { up: [[0, 5.2], [21, 3.0], [43, 8.95]], low: [[0, 4.0], [18.2, 0.05], [28.6, 0.05], [43, 7.3]] },
    north: { up: [[0, 6.1], [22, 3.6], [43, 7]], low: [[0, 4.8], [22, 2.2], [43, 5.6]] },
    west: { up: [[0, 8.95], [22, 3.6], [44.1, 7]], low: [[0, 7.3], [22, 2.2], [44.1, 5.6]] },
  },
};
// The sunken garden (w19, report 87), measured on the laser points of 2025 and the photo of 2023: u metres west of the garden's east edge
// line, v metres south along it. Its walls and lawn are ground (pipeline/terrain/tops_places.json `mudac-g`); here is what stands in it: the
// stair along the east wall, four flights of ten steps that widen towards the top, and the railing of upright bars round the edge. The stair's
// head is behind a gate with a lock (photo "Mudac & Photo Elysée-03"): nobody rides or walks down.
export const GARDEN = {
  o: [-744.2, -509.0], d: [-0.3219, 0.9468], floor: 440.5, top: 447.12,
  edge: 0.45, south: 22.38, west: 20.0,        // face of the east wall, face of the south wall, where the cube closes it
  rail: 1.13, flights: [8.6, 12.3, 16.0, 19.7], run: 2.4, steps: 10,
  outer: (v) => 1.05 + (v - 8.6) * 0.1256,     // outer edge of the stair
  glass: 442.9,                                // the storey of glass at the level of the garden
};
export const gardenAt = (u, v) => { const G = GARDEN; return [G.o[0] - G.d[1] * u + G.d[0] * v, G.o[1] + G.d[0] * u + G.d[1] * v]; };
/** Height of the stair's treads at v (the line over their edges). */
export function stairAt(v) {
  const G = GARDEN, rise = (G.top - G.floor) / G.flights.length;
  let y = G.floor;
  for (const s of G.flights) y += rise * Math.min(1, Math.max(0, (v - s) / G.run));
  return y;
}
/** The railing's three runs, each a list of [x, z, height of the ground under it]: east edge, south edge with the gate, outer side of the stair. */
export function gardenRails() {
  const G = GARDEN, R = (u, v, y) => [...gardenAt(u, v), y], end = G.south + 0.08, v0 = G.flights[0];
  const knots = [v0, ...G.flights.flatMap((s) => [s, s + G.run]), G.south].filter((v, i, a) => !i || v > a[i - 1]);
  return [[R(0.25, -0.75, G.top), R(0.25, end, G.top)], [R(0.25, end, G.top), R(G.west, end, G.top)], knots.map((v) => R(G.outer(v) - 0.1, v, stairAt(v) + 0.15))];
}
const at = (pl, u) => { for (let i = 0; i + 1 < pl.length; i++) if (u <= pl[i + 1][0] + 1e-9) { const [a, ya] = pl[i], [b, yb] = pl[i + 1]; return ya + ((yb - ya) * (u - a)) / (b - a); } return pl[pl.length - 1][1]; };

// raised letters as strokes on a 1 × 1.4 grid
const GLYPH = {
  m: [[0, 0, 0, 0.9], [0, 0.9, 0.45, 0.9], [0.45, 0.9, 0.45, 0], [0.45, 0.9, 0.9, 0.9], [0.9, 0.9, 0.9, 0]], u: [[0, 0.9, 0, 0], [0, 0, 0.6, 0], [0.6, 0, 0.6, 0.9]],
  d: [[0.6, 1.4, 0.6, 0], [0.6, 0, 0, 0], [0, 0, 0, 0.9], [0, 0.9, 0.6, 0.9]], a: [[0, 0.9, 0.6, 0.9], [0.6, 0.9, 0.6, 0], [0.6, 0, 0, 0], [0, 0, 0, 0.5], [0, 0.5, 0.6, 0.5]], c: [[0.6, 0.9, 0, 0.9], [0, 0.9, 0, 0], [0, 0, 0.6, 0]],
  P: [[0, 0, 0, 1.4], [0, 1.4, 0.7, 1.4], [0.7, 1.4, 0.7, 0.7], [0.7, 0.7, 0, 0.7]], H: [[0, 0, 0, 1.4], [0.7, 0, 0.7, 1.4], [0, 0.7, 0.7, 0.7]], O: [[0, 0, 0, 1.4], [0, 1.4, 0.8, 1.4], [0.8, 1.4, 0.8, 0], [0.8, 0, 0, 0]],
  T: [[0.35, 0, 0.35, 1.4], [0, 1.4, 0.7, 1.4]], E: [[0, 0, 0, 1.4], [0, 1.4, 0.65, 1.4], [0, 0.7, 0.55, 0.7], [0, 0, 0.65, 0]], L: [[0, 1.4, 0, 0], [0, 0, 0.6, 0]], Y: [[0, 1.4, 0.35, 0.75], [0.7, 1.4, 0.35, 0.75], [0.35, 0.75, 0.35, 0]],
  S: [[0.65, 1.4, 0, 1.4], [0, 1.4, 0, 0.7], [0, 0.7, 0.65, 0.7], [0.65, 0.7, 0.65, 0], [0.65, 0, 0, 0]],
};

export function buildMudac(kit, site, lod) {
  const near = lod === 'near', M = MUDAC, g = site.g, top = g + M.h;
  const LF = localFrame(site.frame.ox, site.frame.oz, site.frame.deg);
  const fac = (a0, b0, a1, b1, na, nb) => kit.frame(LF.W(a0, b0), LF.W(a1, b1), LF.D(na, nb), g);
  const F = { east: fac(M.A, M.B, M.A, 0, 1, 0), south: fac(M.A, M.B, 0, M.B, 0, 1), north: fac(M.A, 0, 0, 0, 0, -1), west: fac(0, M.B, 0, 0, -1, 0) };
  kit.uvConst = [0.37, 0.61]; // cast concrete: one smooth patch of the stone set
  for (const [name, f] of Object.entries(F)) {
    const { up, low } = M.faces[name], L = f.len, um = up[1][0];
    const cuts = new Set([0, L, um, ...low.map((p) => Math.min(L, p[0]))]);
    if (near) for (let u = 2.7; u < L - 1; u += 2.7) cuts.add(u);
    for (const u of [L - GLASS.east, GLASS.north]) cuts.add(u);
    const us = [...cuts].sort((a, b) => a - b);
    const mat = 'marble', N = f.n;
    const strip = (u0, u1, y0a, y0b, y1a, y1b, col) => kit.quad(mat, f.P(u0, y0a), f.P(u1, y0b), f.P(u1, y1b), f.P(u0, y1a), col, N);
    // recessed glass line: 1.2 m behind the corners, 3.4 m at the slit's low point (the doors)
    const inner = [[M.recess, M.recess], [um, M.deep], [L - M.recess, M.recess]];
    const back = (u) => { // point of the glass line that belongs to face position u
      const t = u <= um ? u / um : (L - u) / (L - um), e = u <= um ? inner[0] : inner[2];
      return [e[0] + (um - e[0]) * t, e[1] + (M.deep - e[1]) * t];
    };
    for (let i = 0; i + 1 < us.length; i++) {
      const u0 = us[i], u1 = us[i + 1], U0 = at(up, u0), U1 = at(up, u1), L0 = at(low, u0), L1 = at(low, u1);
      // the formwork panels differ a little in tone
      const tone = (k, c) => (near ? mix(c, C.soffit, rnd(Math.round(u0 * 7), k, name.length) * 0.16) : c);
      if (near) { const ym = 10.4; strip(u0, u1, U0, U1, ym, ym, tone(1, C.wall)); strip(u0, u1, ym, ym, M.h, M.h, tone(2, C.wall)); } else strip(u0, u1, U0, U1, M.h, M.h, C.wall);
      const yb = storey(name, (u0 + u1) / 2, L) ? GARDEN.glass - g : -M.foot;
      strip(u0, u1, yb, yb, L0, L1, tone(3, C.wallLow));
      const [b0, d0] = back(u0), [b1, d1] = back(u1);
      kit.quad(mat, f.P(u0, U0), f.P(u1, U1), f.P(b1, U1, -d1), f.P(b0, U0, -d0), C.soffit, [0, -1, 0]);
      kit.quad(mat, f.P(u0, L0), f.P(u1, L1), f.P(b1, L1, -d1), f.P(b0, L0, -d0), C.wallLow, [0, 1, 0]);
      const tint = (y) => mix(C.glassLow, C.glass, Math.min(1, y / 5));
      kit.tri('glass', f.P(b0, L0, -d0), f.P(b1, L1, -d1), f.P(b1, U1, -d1), [tint(L0), tint(L1), tint(U1)], N);
      kit.tri('glass', f.P(b0, L0, -d0), f.P(b1, U1, -d1), f.P(b0, U0, -d0), [tint(L0), tint(U1), tint(U0)], N);
    }
    if (near) for (let u = 0; u <= L + 0.01; u += L / Math.round(L / 1.45)) { // mullions
      const [b, d] = back(u);
      f.box('metal', b - 0.035, b + 0.035, at(low, u), at(up, u), -d - 0.02, -d + 0.1, C.frame, false, false, false);
    }
  }
  garden(kit, F, g, near);
  // sign on the south face by the corner: raised letters in the wall's own concrete
  if (near) {
    const f = F.south, d = 0.16;
    const word = (s, uEnd, y, k) => {
      const adv = (c) => (c === 'm' ? 1.2 : 0.95) * k;
      let u = uEnd + [...s].reduce((t, c) => t + adv(c), 0); // u runs from the corner to the left: text starts at the far end
      for (const c of s) {
        for (const [x0, y0, x1, y1] of GLYPH[c]) {
          const p = [u - x0 * k, y + y0 * k], q = [u - x1 * k, y + y1 * k], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
          const w = 0.075 * k, tx = ((q[0] - p[0]) / l) * w, ty = ((q[1] - p[1]) / l) * w;
          const r = [[p[0] - tx - ty, p[1] - ty + tx], [q[0] + tx - ty, q[1] + ty + tx], [q[0] + tx + ty, q[1] + ty - tx], [p[0] - tx + ty, p[1] - ty - tx]];
          kit.quad('marble', ...r.map(([a, b]) => f.P(a, b, d)), C.letter, f.n);
          for (let i = 0; i < 4; i++) { const a = r[i], b = r[(i + 1) % 4], cu = (p[0] + q[0]) / 2, cy = (p[1] + q[1]) / 2, mu = (a[0] + b[0]) / 2 - cu, my = (a[1] + b[1]) / 2 - cy; kit.quad('marble', f.P(...a, 0), f.P(...b, 0), f.P(...b, d), f.P(...a, d), C.letterSide, [f.t[0] * mu, my, f.t[2] * mu]); }
        }
        u -= adv(c);
      }
    };
    word('PHOTO', 3.0, 12.1, 0.95); word('ELYSEE', 3.0, 10.4, 0.95); word('mudac', 9.6, 10.4, 0.95);
    f.rect('marble', 0.7, 1.9, 13.3, 13.65, 0.02, C.slot);
  }
  // roof behind the parapet: rows of north lights with solar panels (SWISSIMAGE)
  const W = (a, b, y) => { const p = LF.W(a, b); return [p[0], y, p[1]]; };
  kit.flat('marble', [[0, 0], [M.A, 0], [M.A, M.B], [0, M.B]].map(([a, b]) => LF.W(a, b)), top - 0.7, C.roof);
  const up = [0, 1, 0], rows = 21, pitch = (M.B - 2.6) / rows;
  for (let i = 0; i < rows; i++) {
    const b0 = 1.3 + i * pitch, a0 = 1.6, a1 = M.A - 1.6;
    kit.quad('metal', W(a0, b0 + pitch * 0.42, top - 0.12), W(a1, b0 + pitch * 0.42, top - 0.12), W(a1, b0 + pitch * 0.98, top - 0.5), W(a0, b0 + pitch * 0.98, top - 0.5), C.pv, up);
    if (near) kit.quad('marble', W(a0, b0, top - 0.6), W(a1, b0, top - 0.6), W(a1, b0 + pitch * 0.42, top - 0.12), W(a0, b0 + pitch * 0.42, top - 0.12), C.wall, up);
  }
  for (const [p, q] of [[[0.2, 0.2], [M.A - 0.2, 0.2]], [[M.A - 0.2, 0.2], [M.A - 0.2, M.B - 0.2]], [[M.A - 0.2, M.B - 0.2], [0.2, M.B - 0.2]], [[0.2, M.B - 0.2], [0.2, 0.2]]]) kit.beam('marble', LF.W(...p), LF.W(...q), 0.4, top - 0.7, top, C.wall, false);
  kit.uvConst = null;
}

// the storey of glass: the whole east face above the garden, round the corner on the north face (how far: not seen on any photo)
const GLASS = { east: 18.2, north: 4.0 };
const storey = (name, u, L) => (name === 'east' && u > L - GLASS.east) || (name === 'north' && u < GLASS.north);

function garden(kit, F, g, near) {
  const G = GARDEN, up = [0, 1, 0], y0 = G.floor - 0.25 - g, y1 = G.glass - g, d = 0.3;
  for (const [f, a, b] of [[F.east, F.east.len - GLASS.east, F.east.len], [F.north, 0, GLASS.north]]) {
    const e0 = f === F.north ? d : 0, e1 = f === F.east ? d : 0;       // the panes meet at the corner
    kit.quad('glass', f.P(a + e0, y0, -d), f.P(b - e1, y0, -d), f.P(b - e1, y1, -d), f.P(a + e0, y1, -d), C.glassLow, f.n);
    kit.quad('marble', f.P(a, y1), f.P(b, y1), f.P(b - e1, y1, -d), f.P(a + e0, y1, -d), C.soffit, [0, -1, 0]);
    if (near) for (let u = a + e0; u < b - e1 + 0.01; u += (b - a - d) / Math.round((b - a) / 1.45)) f.box('metal', u - 0.03, u + 0.03, y0, y1, -d - 0.02, -d + 0.08, C.frame, false, false, false);
  }
  { const f = F.north; kit.quad('marble', f.P(GLASS.north, y0), f.P(GLASS.north, y0, -d), f.P(GLASS.north, y1, -d), f.P(GLASS.north, y1), C.wallLow, [-f.t[0], 0, -f.t[2]]); }
  // the stair: treads and risers, and the low wall along its outer side
  const P = (u, v, y) => { const p = gardenAt(u, v); return [p[0], y, p[1]]; }, down = [-G.d[0], 0, -G.d[1]], west = [-G.d[1], 0, G.d[0]], east = [G.d[1], 0, -G.d[0]];
  const n = near ? G.steps : 1, rise = (G.top - G.floor) / G.flights.length / n, run = G.run / n, IN = 0.22, in0 = G.edge - 0.1, inn = (v) => Math.max(in0, G.outer(v) - IN);
  let y = G.floor;
  const tread = (a, b, h) => kit.quad('marble', P(in0, a, h), P(inn(a), a, h), P(inn(b), b, h), P(in0, b, h), C.step, up);
  G.flights.forEach((s, k) => {
    for (let i = 0; i < n; i++) {
      const v = s + i * run, h = y + rise;
      kit.quad('marble', P(in0, v, y - 0.05), P(inn(v), v, y - 0.05), P(inn(v), v, h), P(in0, v, h), C.riser, down);
      if (i < n - 1) tread(v, v + run, h);
      y = h;
    }
    tread(s + G.run - run, G.flights[k + 1] ?? G.south + 0.05, y);
  });
  const K = [...G.flights.flatMap((s) => [s, s + G.run]), G.south];
  for (let i = 0; i + 1 < K.length; i++) {
    const a = K[i], b = K[i + 1], ha = Math.min(stairAt(a) + 0.15, G.top), hb = Math.min(stairAt(b) + 0.15, G.top), o = G.outer, lo = G.floor - 0.3;
    if (b - a < 0.01) continue;
    kit.quad('marble', P(o(a), a, lo), P(o(b), b, lo), P(o(b), b, hb), P(o(a), a, ha), C.side, west);
    kit.quad('marble', P(inn(a), a, ha - 0.4), P(inn(b), b, hb - 0.4), P(inn(b), b, hb), P(inn(a), a, ha), C.wallLow, east);
    kit.quad('marble', P(inn(a), a, ha), P(o(a), a, ha), P(o(b), b, hb), P(inn(b), b, hb), C.wall, up);
    if (!i) kit.quad('marble', P(inn(a), a, lo), P(o(a), a, lo), P(o(a), a, ha), P(inn(a), a, ha), C.wallLow, down);
  }
  // the railing: flat upright bars under a slim rail
  for (const line of gardenRails()) for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az, ha] = line[i], [bx, bz, hb] = line[i + 1], l = Math.hypot(bx - ax, bz - az), t = [(bx - ax) / l, (bz - az) / l], q = [-t[1], t[0]];
    const at3 = (s, w, dy) => [ax + t[0] * s + q[0] * w, ha + ((hb - ha) * s) / l + dy, az + t[1] * s + q[1] * w];
    const bar = (s0, s1, w0, w1, lo, hi) => {                          // six faces less the two ends that nobody sees
      const c = [[s0, w0], [s1, w0], [s1, w1], [s0, w1]], N = [[-q[0], 0, -q[1]], [t[0], 0, t[1]], [q[0], 0, q[1]], [-t[0], 0, -t[1]]];
      for (let j = 0; j < 4; j++) { const [a, b] = [c[j], c[(j + 1) % 4]]; kit.quad('metal', at3(...a, lo), at3(...b, lo), at3(...b, hi), at3(...a, hi), C.rail, N[j]); }
      if (s1 - s0 > 0.5) for (const [h, m] of [[lo, [0, -1, 0]], [hi, up]]) kit.quad('metal', at3(s0, w0, h), at3(s1, w0, h), at3(s1, w1, h), at3(s0, w1, h), C.rail, m);
    };
    bar(0, l, -0.025, 0.025, G.rail - 0.035, G.rail);
    const m = Math.max(1, Math.round(l / (near ? 0.125 : 1.0)));
    for (let j = 0; j < m; j++) {                                       // each bar as two crossed blades, 12 × 40 mm (the material shows both sides)
      const c = ((j + 0.5) * l) / m, lo = -0.02, hi = G.rail - 0.035;
      kit.quad('metal', at3(c - 0.006, 0, lo), at3(c + 0.006, 0, lo), at3(c + 0.006, 0, hi), at3(c - 0.006, 0, hi), C.rail, [q[0], 0, q[1]]);
      kit.quad('metal', at3(c, -0.02, lo), at3(c, 0.02, lo), at3(c, 0.02, hi), at3(c, -0.02, hi), C.rail, [t[0], 0, t[1]]);
    }
  }
  if (near) {                                                          // the gate at the stair's head: its two posts and the box of its lock
    const e = G.south + 0.08, Q = (u) => gardenAt(u, e), y2 = G.top + G.rail;
    for (const u of [G.edge + 0.1, G.outer(G.south) - 0.12]) kit.beam('metal', Q(u - 0.03), Q(u + 0.03), 0.06, G.top - 0.02, y2 + 0.02, C.rail, false);
    kit.beam('metal', Q(G.outer(G.south) - 0.45), Q(G.outer(G.south) - 0.2), 0.12, y2 - 0.42, y2 - 0.06, C.lock, false);
  }
}

/** The cube is one solid block (the recess under the slit is not rideable). */
export function mudacColliders(site) {
  const LF = localFrame(site.frame.ox, site.frame.oz, site.frame.deg), M = MUDAC;
  const rails = gardenRails().slice(0, 2).map(([a, b], i) => {         // (the railing round the garden, its gate closed)
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), q = [(-(b[1] - a[1]) / l) * 0.05, ((b[0] - a[0]) / l) * 0.05];
    return { id: `rail${i}`, ring: [a[0] - q[0], a[1] - q[1], b[0] - q[0], b[1] - q[1], b[0] + q[0], b[1] + q[1], a[0] + q[0], a[1] + q[1]], yMin: GARDEN.top - 0.5, yMax: GARDEN.top + GARDEN.rail };
  });
  return [{ id: 'cube', ring: [[0, 0], [M.A, 0], [M.A, M.B], [0, M.B]].flatMap(([a, b]) => LF.W(a, b)), yMin: site.g - M.foot, yMax: site.g + M.h }, ...rails];
}

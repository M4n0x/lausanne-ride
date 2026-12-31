// Maison Panchaud, the Résidence of the Hôtel d'Angleterre (mon1), Node-safe: drawn whole, the federal 3D model has three storeys where the house has two and a mansard, and its bow has no windows.
// Laser 2025: plan, bow (an arc of 4.43 m radius), sills, eaves, ridge, the flat-topped rows of dormers on the long sides, the attic and the balcony on the garden front, the lower street in the south.
// Photos of 2013 (Commons, "Maison Panchaud 1" and "2"): five bays in the south, two + bow of three + two in the east, two + two + two in the west; segmental heads with key stones on the first floor, balusters,
// louvred shutters, corner strips, cornice, tiled hip, zinc dormers, arched garden doors on a flight of steps.
// ASSUMED: the north wall has the bays of the south wall (seen only at a sharp angle), its dormer three windows; the southern half of the garden front mirrors the northern (behind a tree).
// Plan axes: u to the east, v to the north from the middle of the house. Walls run with the house on their left seen from above, so that a runs to the right for who looks at the wall.
import { clay, rgb, subtractRects } from './geom.js';
import { wallOf } from './port.js';

const A = 0.2618, ca = Math.cos(A), sa = Math.sin(A), O = [-396.7, 747.5];
export const at = (u, v) => [O[0] + ca * u - sa * v, O[1] - sa * u - ca * v];
export const PN = {
  w: -7.35, e: 7.65, s: -9.35, n: 9.2, bow: { half: 3.9, r: 4.43, u: 5.55, cuts: [-61.7, -49, -31, -20, -9, 9, 20, 31, 49, 61.7] },
  street: 374.3, garden: 375.4,                                  // the walls go down to here
  low: { sill: 377.85, h: 2.2 }, up: { sill: 381.12, h: 2.4 },   // both storeys
  top: 384.95, eave: 385.12, over: 0.6, ridge: { u: 0.2, v: 5.95, y: 391.55 }, kick: { v: 9.0, y: 385.95 }, flat: 387.2,
  side: [-7.05, -4.9, 4.9, 7.05], five: [-5.2, -2.2, 0.15, 2.5, 5.45],
  row: 7.7,                                                      // half length of the rows of dormers in the east and west
  north: { half: 3.85, u: 0.15 }, attic: { half: 3.4, top: 388.2 }, garden2: [-1.4, 1.4],
  balcony: { half: 3.2, out: 1.5, y: 380.65 }, steps: { half: 3.3, out: 2.9, y: 377.0, n: 7 },
};
const K = {
  wall: rgb('#d3d2cd'), trim: rgb('#aaa598'), plinth: rgb('#9d988b'), frame: rgb('#e8e6e0'), shutter: rgb('#6f746b'), zinc: rgb('#433b37'), gutter: rgb('#3a2d28'), iron: rgb('#23282a'), gold: rgb('#b08a3a'),
  tile: clay('#b98f75'), tileOld: clay('#785d4c'), glass: rgb('#20262b', 0.55), step: rgb('#8e8c86'), lead: rgb('#8d8c88'), lamp: rgb('#d9d6cc'), door: rgb('#2d302f'),
};

/** The walls: [name, a, b, foot, windows]. The bow is cut into nine flat pieces, three of them with a window. */
export function panchaudWalls() {
  const P = PN, b = P.bow, arc = b.cuts.map((d) => at(b.u + b.r * Math.cos((d * Math.PI) / 180), b.r * Math.sin((d * Math.PI) / 180))), W = [];
  const south = P.five.map((u) => u - P.w), side = P.side.map((v) => v - P.s);
  W.push(['south', at(P.w, P.s), at(P.e, P.s), P.street, south]);
  W.push(['east', at(P.e, P.s), at(P.e, -b.half), P.garden, side.slice(0, 2)]);
  arc.slice(1).forEach((q, i) => W.push(['bow', i ? arc[i] : at(P.e, -b.half), i === arc.length - 2 ? at(P.e, b.half) : q, P.garden, [1, 4, 7].includes(i) ? [0.5] : []]));
  W.push(['east', at(P.e, b.half), at(P.e, P.n), P.garden, side.slice(2).map((q) => q - (b.half - P.s))]);
  W.push(['north', at(P.e, P.n), at(P.w, P.n), P.garden, P.five.map((u) => P.e - u)]);
  W.push(['west', at(P.w, P.n), at(P.w, P.s), P.garden, P.side.map((v) => P.n + v).sort((x, y) => x - y)]);
  for (const w of W) if (w[0] === 'bow') { const L = Math.hypot(w[2][0] - w[1][0], w[2][1] - w[1][1]); w[4] = w[4].map((q) => q * L); }
  return W;
}

/** Steps to the garden doors: solid for a rider. */
export function panchaudColliders() {
  const { half, out, y } = PN.steps, q = [[PN.w, half], [PN.w, -half], [PN.w - out, -half], [PN.w - out, half]].flatMap(([u, v]) => at(u, v)).map((v) => Math.round(v * 100) / 100);
  return [{ ring: q, yMax: y }];
}

/** Generator: the house. lib: { STONE, ROOF, PAT, windows } of build.js. */
export function* panchaud(B, b, near, { STONE, ROOF, PAT, windows }) {
  const P = PN, walls = panchaudWalls().map(([name, a, c, y0, us]) => ({ name, y0, us, ...wallOf(a, c) }));
  const stone = (c, k = STONE.trim) => B.set('stone', c, k), paint = (c) => B.set('paint', c, 0);
  const bar = (w, u0, u1, y0, y1, o0, o1, skip = ['c0']) => B.box(w.P, u0, u1, y0, y1, o0, o1, skip);
  const p3 = (u, v, y) => { const q = at(u, v); return [q[0], y, q[1]]; };
  const dir = (u, v, y = 0) => [ca * u - sa * v, y, -sa * u - ca * v];

  // ---------------------------------------------------------------- windows with their stone, sills, shutters
  function* openings(w, list) {
    const fake = { key: 'panchaud', facets: [{ r: '' }], windows: list.map((q) => [0, q.u, q.y, q.w, q.h, 'plain', 0]) };
    yield* windows(B, fake, { S: { trim: K.trim, frame: K.frame, wall: K.wall, depth: 0.22, surround: 0.16 }, frames: [w], wallOff: () => 0 }, near);
    for (const q of list) {
      const hw = q.w / 2, y1 = q.y + q.h;
      if (q.arch && near) { // segmental head: a low arch of stone over the lintel, key stone in its middle
        stone(K.trim);
        const m = 6, hs = hw + 0.18, y = y1 + 0.12, top = (t) => y + 0.05 + 0.2 * (1 - (2 * t - 1) ** 2);
        for (let i = 0; i < m; i++) {
          const ta = i / m, tb = (i + 1) / m, ua = q.u - hs + 2 * hs * ta, ub = q.u - hs + 2 * hs * tb;
          B.quad(w.P(ua, y - 0.02, 0.05), w.P(ub, y - 0.02, 0.05), w.P(ub, top(tb), 0.05), w.P(ua, top(ta), 0.05), w.N);
          B.quad(w.P(ua, top(ta), 0), w.P(ub, top(tb), 0), w.P(ub, top(tb), 0.05), w.P(ua, top(ta), 0.05), [0, 1, 0]);
        }
        bar(w, q.u - 0.12, q.u + 0.12, y1 + 0.02, y1 + 0.4, 0, 0.09);
      }
      if (q.sill) { stone(K.trim); bar(w, q.u - hw - 0.3, q.u + hw + 0.3, q.y - 0.17, q.y, 0, 0.17); if (near && q.arch) for (const s of [-1, 1]) bar(w, q.u + s * (hw + 0.08) - 0.1, q.u + s * (hw + 0.08) + 0.1, q.y - 0.4, q.y - 0.17, 0, 0.12); }
      if (q.rail && near) { // low iron rail with crossed bars
        paint(K.iron); const h = 0.52, n = 4, st = q.w / n;
        bar(w, q.u - hw, q.u + hw, q.y + h, q.y + h + 0.035, 0.0, 0.035, []); bar(w, q.u - hw, q.u + hw, q.y + 0.06, q.y + 0.085, 0.0, 0.03, []);
        for (let i = 0; i < n; i++) for (const s of [0, 1]) { const a = q.u - hw + i * st, x0 = a + s * st, x1 = a + (1 - s) * st, e = 0.014; B.quad(w.P(x0 - e, q.y + 0.08, 0.02), w.P(x0 + e, q.y + 0.08, 0.02), w.P(x1 + e, q.y + h, 0.02), w.P(x1 - e, q.y + h, 0.02), w.N); }
      }
      if (q.sh) {
        const lw = q.sh, o = 0.09, y0 = q.y + 0.01, s1 = y1 + (q.arch ? 0.06 : 0);
        for (const s of [-1, 1]) {
          const a = q.u + s * (hw + 0.1), ua = Math.min(a, a + s * lw), ub = Math.max(a, a + s * lw);
          paint(K.shutter);
          if (!near) { B.quad(w.P(ua, y0, o), w.P(ub, y0, o), w.P(ub, s1, o), w.P(ua, s1, o), w.N); continue; }
          bar(w, ua, ub, y0, s1, o - 0.045, o, []);
          B.set('paint', K.shutter.map((v) => v * 0.72), 0); // louvres in the upper half, plain board with a rim below
          for (let y = y0 + q.h * 0.5; y < s1 - 0.2; y += 0.09) bar(w, ua + 0.08, ub - 0.08, y, y + 0.035, o - 0.001, o + 0.012);
          for (const [e0, e1] of [[ua + 0.06, ua + 0.075], [ub - 0.075, ub - 0.06]]) bar(w, e0, e1, y0 + 0.08, y0 + q.h * 0.46, o - 0.001, o + 0.01);
        }
      }
    }
  }

  // ---------------------------------------------------------------- walls
  for (const w of walls) {
    const list = [], sh = w.name === 'bow' ? 0.5 : w.name === 'south' || w.name === 'north' ? 0.5 : 0.54, wd = 1.12;
    for (const u of w.us) { list.push({ u, y: P.low.sill, w: wd, h: P.low.h, sill: 1, sh }); list.push({ u, y: P.up.sill, w: wd, h: P.up.h, arch: 1, sill: 1, rail: 1, sh }); }
    const extra = []; // cellar windows and doors: [u, y0, y1, half width]
    if (w.name === 'south') P.five.forEach((u, i) => { if (i !== 3) extra.push({ u: u - P.w, y: 375.05, w: 0.85, h: 1.1, sh: 0.4, arch: 1 }); });
    if (w.name === 'west') for (const v of P.side) extra.push({ u: P.n + v, y: 376.1, w: 1.0, h: 0.42 });
    let mid = null;
    if (w.name === 'west') { // the middle: two arched doors, two windows to the balcony
      mid = [P.n - P.attic.half, P.n + P.attic.half];
      for (const v of P.garden2) { list.push({ u: P.n - v, y: P.steps.y, w: 1.25, h: 2.75, door: 1 }); list.push({ u: P.n - v, y: P.balcony.y + 0.08, w: 1.12, h: P.up.sill + P.up.h - P.balcony.y - 0.08, sh }); }
    }
    const all = [...list, ...extra], holes = near ? all.map((q) => [q.u - q.w / 2, q.u + q.w / 2, q.y, q.y + q.h]) : [];
    if (w.name === 'south') holes.push([P.five[3] - P.w - 0.5, P.five[3] - P.w + 0.5, 374.75, 377.0]);
    stone(K.wall, STONE.plaster); B.uvf = (p) => [p[0] * w.tx + p[2] * w.tz, p[1]];
    for (const pc of subtractRects([[0, w.y0], [w.L, w.y0], [w.L, P.top], [0, P.top]], holes)) B.poly(pc.map(([u, y]) => w.P(u, y, 0)), w.N);
    B.uvf = null;
    yield* openings(w, all.filter((q) => !q.door));
    // stone base, strips at the corners, moulding over the first floor
    const foot = w.name === 'south' ? 376.35 : 376.05, cut = extra.map((q) => [q.u - q.w / 2 - 0.15, q.u + q.w / 2 + 0.15]).concat(w.name === 'south' ? [[P.five[3] - P.w - 0.62, P.five[3] - P.w + 0.62]] : [], mid ? [mid] : []).sort((x, y) => x[0] - y[0]);
    stone(K.plinth); let x = 0; for (const [c0, c1] of [...cut, [w.L, w.L]]) { if (c0 > x) bar(w, x, c0, w.y0, foot, 0, 0.05, ['c0', 'b0']); x = c1; }
    if (w.name !== 'bow') {
      stone(K.trim); const cs = 0.95;
      if (w.name !== 'east' || w.us[0] < 4) { if (!(w.name === 'east' && w === walls.filter((q) => q.name === 'east')[1])) bar(w, 0, cs, foot, 384.2, 0, 0.04); }
      if (!(w.name === 'east' && w === walls.filter((q) => q.name === 'east')[0])) bar(w, w.L - cs, w.L, foot, 384.2, 0, 0.04);
    }
    if (w.name === 'south') { // cellar door
      const u = P.five[3] - P.w, o = near ? -0.2 : 0.02; paint(K.lead); B.quad(w.P(u - 0.5, 374.75, o), w.P(u + 0.5, 374.75, o), w.P(u + 0.5, 377, o), w.P(u - 0.5, 377, o), w.N);
      stone(K.trim); for (const s of [-1, 1]) bar(w, u + s * 0.56 - 0.07, u + s * 0.56 + 0.07, 374.6, 377, -0.2, 0.06); bar(w, u - 0.63, u + 0.63, 377, 377.16, -0.2, 0.06);
    }
    if (mid) yield* garden(w, mid);
    yield;
  }

  // ---------------------------------------------------------------- the middle of the garden front
  function* garden(w, [m0, m1]) {
    // rusticated ground floor and pilasters, a hand before the wall
    const o = 0.12, y1 = P.balcony.y - 0.2, doors = P.garden2.map((v) => P.n - v), r = 0.625, spring = P.steps.y + 2.75 - r;
    stone(K.trim, STONE.ashlar); B.uvf = (p) => [p[0] * w.tx + p[2] * w.tz, p[1]];
    for (const pc of subtractRects([[m0, w.y0], [m1, w.y0], [m1, y1], [m0, y1]], doors.map((u) => [u - r, u + r, P.steps.y, spring + r]))) B.poly(pc.map(([u, y]) => w.P(u, y, o)), w.N);
    B.uvf = null;
    for (const [u, s] of [[m0, -1], [m1, 1]]) { B.quad(w.P(u, w.y0, 0), w.P(u, w.y0, o), w.P(u, 384.2, o), w.P(u, 384.2, 0), [w.T[0] * s, 0, w.T[2] * s]); bar(w, s < 0 ? u : u - 0.45, s < 0 ? u + 0.45 : u, y1, 384.2, 0, o); }
    const n = near ? 8 : 4;
    for (const u of doors) {
      const arc = Array.from({ length: n + 1 }, (_, i) => { const t = Math.PI * (1 - i / n); return [u + r * Math.cos(t), spring + r * Math.sin(t)]; }), c = near ? -0.18 : o + 0.01;
      stone(K.trim, STONE.ashlar);
      for (let i = 0; i < n; i++) { // spandrels, soffit
        const k = i < n / 2 ? u - r : u + r; B.tri(w.P(k, spring + r, o), w.P(...arc[i], o), w.P(...arc[i + 1], o), w.N);
        if (near) B.quad(w.P(...arc[i], o), w.P(...arc[i + 1], o), w.P(...arc[i + 1], c), w.P(...arc[i], c), [0, -1, 0]);
      }
      if (near) for (const s of [-1, 1]) B.quad(w.P(u + s * r, P.steps.y, o), w.P(u + s * r, spring, o), w.P(u + s * r, spring, c), w.P(u + s * r, P.steps.y, c), [-w.T[0] * s, 0, -w.T[2] * s]);
      B.set('glass', K.glass, 0); B.poly([w.P(u - r, P.steps.y, c), w.P(u + r, P.steps.y, c), ...arc.slice().reverse().map(([a, y]) => w.P(a, y, c))], w.N);
      if (near) { paint(K.door); for (const a of [-r + 0.05, 0, r - 0.05]) bar(w, u + a - 0.045, u + a + 0.045, P.steps.y, spring + (a ? 0.1 : r - 0.02), c, c + 0.06); bar(w, u - r, u + r, spring - 0.04, spring + 0.04, c, c + 0.06); bar(w, u - r, u + r, P.steps.y, P.steps.y + 0.3, c, c + 0.05); }
    }
    // balcony on four consoles, iron rail with gilt knobs
    const Q = P.balcony, b0 = P.n - Q.half, b1 = P.n + Q.half;
    stone(K.trim); bar(w, b0, b1, Q.y - 0.2, Q.y, 0, Q.out); bar(w, b0 + 0.06, b1 - 0.06, Q.y - 0.3, Q.y - 0.2, 0, Q.out - 0.08);
    for (const s of [b0 + 0.25, b1 - 0.55]) for (const [l, y] of near ? [[1.25, 0.55], [0.95, 0.85], [0.6, 1.2], [0.3, 1.55]] : [[1.1, 0.7]]) bar(w, s, s + 0.3, Q.y - y, Q.y - 0.3, o - 0.02, l);
    paint(K.iron); const top = Q.y + 0.95, o1 = Q.out - 0.08;
    const run = (a, c, f) => { const l = Math.abs(c - a), k = Math.round(l / (near ? 0.13 : 0.6)); for (let i = 0; i <= k; i++) f(a + ((c - a) * i) / k, i); };
    bar(w, b0 + 0.05, b1 - 0.05, top - 0.04, top, o1 - 0.03, o1 + 0.01, []); bar(w, b0 + 0.05, b1 - 0.05, Q.y + 0.1, Q.y + 0.13, o1 - 0.02, o1, []); if (near) bar(w, b0 + 0.05, b1 - 0.05, top - 0.22, top - 0.2, o1 - 0.02, o1, []);
    run(b0 + 0.06, b1 - 0.06, (u) => bar(w, u - 0.009, u + 0.009, Q.y, top, o1 - 0.018, o1, ['b0', 'b1']));
    for (const u of [b0 + 0.05, b1 - 0.07]) { bar(w, u, u + 0.03, top - 0.04, top, 0.1, o1, []); bar(w, u, u + 0.03, Q.y + 0.1, Q.y + 0.13, 0.1, o1, []); run(0.2, o1, (c) => bar(w, u, u + 0.018, Q.y, top, c - 0.009, c + 0.009, ['b0', 'b1'])); }
    if (near) { paint(K.gold); run(b0 + 0.32, b1 - 0.32, (u, i) => { if (i % 3 === 0) bar(w, u - 0.03, u + 0.03, Q.y + 0.5, Q.y + 0.56, o1 - 0.03, o1 + 0.02, []); }); }
    // flight of steps along the whole middle, rails beside it, two lanterns
    const S = P.steps, s0 = P.n - S.half, s1 = P.n + S.half, y0 = 375.55, rise = (S.y - y0) / S.n;
    stone(K.step); for (let i = 0; i < S.n; i++) { const e = S.out - i * 0.3; bar(w, s0 + i * 0.09, s1 - i * 0.09, y0 + i * rise - (i ? 0 : 0.4), y0 + (i + 1) * rise, 0, e, ['c0', 'b0']); }
    if (near) {
      paint(K.iron); for (const u of [s0 + 0.75, s1 - 0.8]) { bar(w, u, u + 0.03, 375.6, 376.6, S.out - 0.1, S.out - 0.06, []); bar(w, u, u + 0.03, S.y, S.y + 0.95, 0.9, 0.94, []); const h = (c, y) => w.P(u + 0.015, y, c); for (const e of [0, 0.05]) B.quad(h(S.out - 0.08, 376.6 + e), h(0.92, S.y + 0.95 + e), w.P(u + 0.05, S.y + 0.95 + e, 0.92), w.P(u + 0.05, 376.6 + e, S.out - 0.08), [0, e ? 1 : -1, 0]); }
      { const u = P.n - 0.09; paint(K.iron); bar(w, u, u + 0.18, 379.0, 379.05, o, o + 0.3, []); bar(w, u, u + 0.18, 379.45, 379.5, o + 0.08, o + 0.3, []); paint(K.lamp); bar(w, u + 0.02, u + 0.16, 379.05, 379.45, o + 0.1, o + 0.27); }
    }
    yield;
  }

  // ---------------------------------------------------------------- cornice, gutter: one profile round the whole outline
  const ring = walls.map((w) => w.P(0, 0, 0)), N = ring.length;
  const mitre = (i, o) => { const a = walls[(i + N - 1) % N], c = walls[i % N], k = 1 + a.nx * c.nx + a.nz * c.nz; return [ring[i % N][0] + ((a.nx + c.nx) * o) / k, ring[i % N][2] + ((a.nz + c.nz) * o) / k]; };
  const strip = (o0, y0, o1, y1, up) => { for (let i = 0; i < N; i++) { const [a, c] = [mitre(i, o0), mitre(i + 1, o0)], [d, e] = [mitre(i, o1), mitre(i + 1, o1)], w = walls[i]; B.quad([a[0], y0, a[1]], [c[0], y0, c[1]], [e[0], y1, e[1]], [d[0], y1, d[1]], [w.N[0] * 0.5, up, w.N[2] * 0.5]); } };
  stone(K.trim);
  const prof = near ? [[0, 384.05], [0.09, 384.08], [0.09, 384.2], [0.13, 384.24], [0.13, 384.3], [0.03, 384.32], [0.03, 384.58], [0.14, 384.66], [0.2, 384.72], [0.38, 384.8], [0.38, 384.94], [0.48, 385.02]] : [[0.03, 384.1], [0.05, 384.58], [0.38, 384.8], [0.48, 385.02]];
  for (let i = 1; i < prof.length; i++) strip(...prof[i - 1], ...prof[i], prof[i][1] - prof[i - 1][1] < 0.05 ? (prof[i][0] > prof[i - 1][0] ? -1 : 1) : -0.1);
  paint(K.gutter); strip(0.48, 385.0, P.over, 385.0, -1); strip(P.over, 385.0, P.over + 0.02, 385.16, 0); strip(P.over + 0.02, 385.16, 0.4, 385.17, 2);
  if (near) { // dentils in the frieze, rain pipes
    stone(K.trim); for (const w of walls) if (w.name !== 'bow') for (let u = 0.2; u < w.L - 0.1; u += 0.26) bar(w, u, u + 0.13, 384.6, 384.7, 0, 0.17, ['c0', 'b1']);
    paint(K.gutter); for (const w of walls) for (const u of w.name === 'south' ? [0.3, w.L - 0.3] : w.name === 'west' ? [0.35, P.n - P.attic.half - 0.2] : w.name === 'east' ? [w.us[0] < 2.5 && w === walls[1] ? w.L - 0.12 : 0.12] : []) { const p = w.P(u, 0, 0.12); B.cyl(p[0], p[2], w.y0 + 0.4, 384.6, 0.05, 0.05, 6); const q = w.P(u, 0, 0.4); B.cyl(q[0], q[2], 384.5, 385.0, 0.06, 0.06, 6); }
  }
  yield;

  // ---------------------------------------------------------------- roof
  const R = P.ridge, ov = P.over - 0.05, E = P.e + ov, W = P.w - ov, NN = P.n + ov, SS = P.s - ov, y = P.eave + 0.03;
  // the slopes to the north and the west are the brown ones, the others bright (aerial photo of 2023)
  const roof = (pts, fall, kind = ROOF.tile, col = fall[0] - fall[1] > 0 ? K.tile : K.tileOld, pat = PAT.terracotta) => { B.set('roof', col, kind, kind === ROOF.tile ? pat : 0); const d = dir(...fall); B.uvf = (p) => [p[0] * -d[2] + p[2] * d[0], p[1] - 380 + (kind === ROOF.tile ? 0 : p[0] * d[0] + p[2] * d[2])]; B.poly(pts, [d[0], 1, d[2]]); B.uvf = null; };
  const s = p3(R.u, -R.v, R.y), n = p3(R.u, R.v, R.y);
    const surf = (u) => (u > R.u ? R.y - ((u - R.u) * (R.y - y)) / (E - R.u) : R.y - ((R.u - u) * (R.y - y)) / (R.u - W)); // height of the long planes
  const inner = (h, sd) => (sd > 0 ? R.u + ((R.y - h) * (E - R.u)) / (R.y - y) : R.u - ((R.y - h) * (R.u - W)) / (R.y - y));
  const kE = inner(P.kick.y, 1), kW = inner(P.kick.y, -1), kp = (u, sg) => p3(u, sg * P.kick.v, P.kick.y); // the hipped ends flatten towards the eaves
  for (const [sg, v, q] of [[-1, SS, s], [1, NN, n]]) { roof([p3(W, v, y), p3(E, v, y), kp(kE, sg), kp(kW, sg)], [0, sg]); roof([kp(kW, sg), kp(kE, sg), q], [0, sg]); }
  roof([p3(E, SS, y), p3(E, NN, y), kp(kE, 1), n, s, kp(kE, -1)], [1, 0]); roof([p3(W, NN, y), p3(W, SS, y), kp(kW, -1), s, n, kp(kW, 1)], [-1, 0]);
  if (near) { // lead on the hips and the ridge, ball and spike at both ends
    paint(K.lead);
    const rib = (a, c, d) => { const w = 0.12; B.quad([a[0] - d[0] * w, a[1] + 0.05, a[2] - d[2] * w], [a[0] + d[0] * w, a[1] + 0.05, a[2] + d[2] * w], [c[0] + d[0] * w, c[1] + 0.05, c[2] + d[2] * w], [c[0] - d[0] * w, c[1] + 0.05, c[2] - d[2] * w], [0, 1, 0]); };
    for (const [u, k, v, sg, q] of [[W, kW, SS, -1, s], [E, kE, SS, -1, s], [E, kE, NN, 1, n], [W, kW, NN, 1, n]]) for (const [a, c] of [[p3(u, v, y), kp(k, sg)], [kp(k, sg), q]]) { const l = Math.hypot(c[0] - a[0], c[2] - a[2]); rib(a, c, [-(c[2] - a[2]) / l, 0, (c[0] - a[0]) / l]); }
    rib(s, n, dir(1, 0));
  }
  for (const q of [s, n]) { paint(K.zinc); B.cyl(q[0], q[2], R.y - 0.1, R.y + 0.5, 0.12, 0.04, 6); B.cyl(q[0], q[2], R.y + 0.5, R.y + 0.62, 0.05, 0.12, 6); B.cyl(q[0], q[2], R.y + 0.62, R.y + 0.74, 0.12, 0.04, 6); B.cyl(q[0], q[2], R.y + 0.74, R.y + 1.15, 0.025, 0.005, 5); }
  { const q = p3(-1.1, 4.6, 0); paint(K.zinc); B.cyl(q[0], q[2], surf(-1.1) - 0.2, 392.5, 0.14, 0.14, 8, { cap: true }); }
  yield;

  // rows of dormers: a flat zinc roof, steep scalloped tiles between the dormers, triangular cheeks
  const row = (pts, sd, dorm) => { // pts: foot of the steep part, in the order of the walls; the top lies `lean` further in
    const lean = 0.42, F = P.flat - 0.03, ends = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const w = wallOf(pts[i], pts[i + 1]), a = w.P(0, y, 0), c = w.P(w.L, y, 0), a1 = w.P(0, F, -lean), c1 = w.P(w.L, F, -lean);
      B.set('roof', K.tile, ROOF.tile, PAT.terracotta); B.uvf = (p) => [p[0] * w.tx + p[2] * w.tz, p[1] - 380]; B.quad(a, c, c1, a1, [w.N[0], 0.2, w.N[2]]); B.uvf = null;
      const q0 = [w.P(0, F, -lean + 0.12), w.P(w.L, F, -lean + 0.12)], back = [w.P(0, 0, 0), w.P(w.L, 0, 0)].map((p) => { const dv = -(p[0] - O[0]) * sa - (p[2] - O[1]) * ca; return p3(inner(F + 0.12, sd), dv, F + 0.12); });
      B.set('roof', K.zinc, ROOF.zinc, 0); B.poly([q0[0], q0[1], back[1], back[0]], [0, 1, 0]);
      paint(K.zinc); B.quad(w.P(0, F - 0.12, -lean + 0.12), w.P(w.L, F - 0.12, -lean + 0.12), q0[1], q0[0], w.N);
      if (!i) ends.push([a, a1, back[0], -1, w]); if (i + 2 === pts.length) ends.push([c, c1, back[1], 1, w]);
    }
    for (const [a, a1, bk, sg, w] of ends) { paint(K.zinc); B.poly([a, a1, bk], [w.T[0] * sg, 0, w.T[2] * sg]); }
    for (const [i, u] of dorm) dormer(wallOf(pts[i], pts[i + 1]), u);
  };
  const dormer = (w, u) => {
    const hw = 0.72, y1 = P.flat, gw = 0.46, y0 = P.eave + 0.12, o = 0.1;
    paint(K.zinc); bar(w, u - hw, u + hw, y0 - 0.1, y1 - 0.18, -0.5, o, ['c0', 'c1', 'b0']); bar(w, u - hw - 0.1, u + hw + 0.1, y1 - 0.18, y1 + 0.02, -0.7, o + 0.12, ['c0']);
    const wy = [y0 + 0.02, y1 - 0.3], c = near ? o - 0.1 : o;
    for (const [a, e] of [[u - hw, u - gw], [u + gw, u + hw]]) bar(w, a, e, y0 - 0.1, y1 - 0.18, c - 0.02, o, ['c0', 'b0', 'b1']); bar(w, u - gw, u + gw, wy[1], y1 - 0.18, c - 0.02, o, ['c0', 'a0', 'a1', 'b1']);
    B.set('glass', K.glass, 0); B.quad(w.P(u - gw, wy[0], c), w.P(u + gw, wy[0], c), w.P(u + gw, wy[1], c), w.P(u - gw, wy[1], c), w.N);
    paint(K.frame); for (const a of near ? [-gw + 0.03, 0, gw - 0.03] : [0]) bar(w, u + a - 0.04, u + a + 0.04, wy[0], wy[1], c, c + 0.04); if (near) for (const k of [0, 0.36, 0.7, 0.97]) { const h = wy[0] + (wy[1] - wy[0]) * k; bar(w, u - gw, u + gw, h, h + 0.035, c, c + 0.03); }
  };
  const eu = P.e + 0.12, wu = P.w - 0.12, bw = P.bow;
  const flatBow = [-61.7, -49, -31, -9, 9, 31, 49, 61.7].map((d) => at(bw.u + (bw.r + 0.12) * Math.cos((d * Math.PI) / 180), (bw.r + 0.12) * Math.sin((d * Math.PI) / 180)));
  const lb = (i) => { const [a, c] = [flatBow[i], flatBow[i + 1]]; return Math.hypot(c[0] - a[0], c[1] - a[1]) / 2; };
  row([at(eu, -P.row), ...flatBow, at(eu, P.row)], 1, [[0, P.side[0] + P.row], [0, P.side[1] + P.row], [2, lb(1)], [4, lb(3)], [6, lb(5)], [8, P.side[2] - bw.half], [8, P.side[3] - bw.half]]);
  row([at(wu, P.row), at(wu, P.attic.half)], -1, [[0, P.row - P.side[3]], [0, P.row - P.side[2]]]);
  row([at(wu, -P.attic.half), at(wu, -P.row)], -1, [[0, -P.side[1] - P.attic.half], [0, -P.side[0] - P.attic.half]]);
  yield;

  // attic over the middle of the garden front, dormer of the north side: plastered, with windows and a small cornice
  const box = function* (w, us, top, deep, sh, ped) {
    const list = us.map((u) => ({ u, y: P.eave + 0.2, w: 0.95, h: 1.5, sh: sh ? 0.42 : 0 })), hs = near ? list.map((q) => [q.u - q.w / 2, q.u + q.w / 2, q.y, q.y + q.h]) : [];
    stone(K.wall, STONE.plaster); for (const pc of subtractRects([[0, y - 0.1], [w.L, y - 0.1], [w.L, top - 0.2], [0, top - 0.2]], hs)) B.poly(pc.map(([u, h]) => w.P(u, h, 0)), w.N);
    for (const [u, sg] of [[0, -1], [w.L, 1]]) B.quad(w.P(u, y - 0.1, 0), w.P(u, y - 0.1, -deep), w.P(u, top - 0.2, -deep), w.P(u, top - 0.2, 0), [w.T[0] * sg, 0, w.T[2] * sg]);
    stone(K.trim); bar(w, -0.08, w.L + 0.08, top - 0.5, top - 0.38, 0, 0.08); bar(w, -0.16, w.L + 0.16, top - 0.3, top - 0.12, -deep, 0.2, ['c0']);
    paint(K.zinc); bar(w, -0.1, w.L + 0.1, top - 0.12, top, -deep, 0.14, ['c0']);
    if (ped) { const m = w.L / 2; stone(K.trim); B.tri(w.P(m - 1.3, top - 0.12, 0.2), w.P(m + 1.3, top - 0.12, 0.2), w.P(m, top + 0.38, 0.2), w.N); paint(K.zinc); for (const sg of [-1, 1]) B.quad(w.P(m + sg * 1.35, top - 0.12, 0.24), w.P(m, top + 0.42, 0.24), w.P(m, top + 0.42, -0.6), w.P(m + sg * 1.35, top - 0.12, -0.6), [w.T[0] * sg * 0.4, 1, w.T[2] * sg * 0.4]); }
    yield* openings(w, list);
  };
  const aw = wallOf(at(P.w + 0.02, P.attic.half), at(P.w + 0.02, -P.attic.half)); yield* box(aw, P.garden2.map((v) => P.attic.half - v), P.attic.top, inner(P.attic.top, -1) - P.w, true, false);
  const nw = wallOf(at(P.north.u + P.north.half, P.n + 0.35), at(P.north.u - P.north.half, P.n + 0.35)); yield* box(nw, [1.4, P.north.half, 2 * P.north.half - 1.4], P.flat, 1.9, false, true);
}

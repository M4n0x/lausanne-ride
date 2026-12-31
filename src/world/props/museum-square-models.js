// The things of the museums' square (museum-square.js) as geometry. Same conventions as geometry.js: metres, facing -z (its right hand is +x), origin on the ground, k = kit(hi).
import * as THREE from 'three';
import { SLABS, slabOf, LAMP, ENGINE as E, SERPENT, EDGING } from './museum-square.js';

/** [hex, roughness, metalness, layer, emissive]: the concrete a little paler than that of the floor, its rim and the earth under it as dark as their shade makes them (the evening light of the game
 *  gives upright faces more than level ones); grey larch in four tones. */
export const SQUARE_MATERIALS = {
  slabTop: ['#bbbab8', 0.8, 0], slabRim: ['#989794', 0.85, 0], slabMark: ['#aaa9a6', 0.7, 0], slabGap: ['#2b2622', 0.95, 0],
  slabWoodA: ['#ab9a90', 0.75, 0], slabWoodB: ['#a08f84', 0.75, 0], slabWoodC: ['#b5a497', 0.75, 0], slabWoodD: ['#968577', 0.75, 0],
  slabEarthA: ['#3b3932', 1, 0], slabEarthB: ['#48453b', 1, 0], slabEarthC: ['#302e28', 1, 0], slabStoneA: ['#5f5e5a', 0.9, 0], slabStoneB: ['#6e6658', 0.9, 0],
  engineGreen: ['#25463c', 0.45, 0], engineDark: ['#131f1b', 0.7, 0], engineSeam: ['#16291f', 0.7, 0],
  slabGreenA: ['#333b1c', 0.95, 0], slabGreenB: ['#3b4421', 0.95, 0], slabGreenC: ['#2a3118', 0.95, 0],
  tileRed: ['#6e2226', 0.35, 0], tileRose: ['#a35a5c', 0.35, 0], tileDark: ['#33322a', 0.4, 0], tileOlive: ['#5f6236', 0.38, 0], tileTan: ['#8e7b52', 0.38, 0], tileBrown: ['#5a4431', 0.4, 0], tileSlate: ['#53605d', 0.38, 0],
  tileLime: ['#8b9b45', 0.35, 0], tileMint: ['#a3b09a', 0.35, 0], bedEdge: ['#57544d', 0.75, 0],
  lampDark: ['#37424d', 0.5, 0], lampPane: ['#e9e4d6', 0.35, 0, 0, 0.35],
};
const TAU = 2 * Math.PI, rnd = (i, s) => { const q = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return q - Math.floor(q); };

/** Triangles of one material, each with the side it is seen from. */
class Faces {
  constructor() { this.P = []; this.N = []; }
  /** A flat outline (convex), seen from the side n points to; without n: from its own right side. Its normal is the true one. */
  add(pts, n) {
    let m = [0, 0, 0];
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; m[0] += (a[1] - b[1]) * (a[2] + b[2]); m[1] += (a[2] - b[2]) * (a[0] + b[0]); m[2] += (a[0] - b[0]) * (a[1] + b[1]); }
    const l = Math.hypot(...m); if (l < 1e-9) return; m = m.map((v) => v / l); let q = pts;
    if (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0) { m = m.map((v) => -v); q = [...pts].reverse(); }
    for (let i = 1; i + 1 < q.length; i++) { this.P.push(...q[0], ...q[i], ...q[i + 1]); this.N.push(...m, ...m, ...m); }
  }
  /** Four corners with a normal of their own each (a curved sheet), in the order in which they are seen anticlockwise. */
  soft(a, b, c, d, na, nb, nc, nd) { this.P.push(...a, ...b, ...c, ...a, ...c, ...d); this.N.push(...na, ...nb, ...nc, ...na, ...nc, ...nd); }
  to(k, mat) { if (!this.P.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); k.add(g, mat); }
}

// ------------------------------------------------------------------ a slab
const PLANK = 0.135, SLIT = 0.009, THICK = 0.045;
/** how deep the concrete reaches down at the rim, m: waves of three lengths and a ragged edge */
const depth = (a, i, seed) => Math.min(0.47, Math.max(0.13, 0.29 + 0.08 * Math.sin(2 * a + seed) + 0.065 * Math.sin(5 * a + 2.3 * seed) + 0.045 * Math.sin(11 * a + 4.1 * seed) + 0.08 * (rnd(i, seed) - 0.5)));
function slab(k, spec, seed) {
  const { r, top, slope, rise, reach, green } = spec, wood = reach !== null, n = k.hi ? Math.round(Math.min(56, Math.max(34, (TAU * r) / 0.31))) : 16;
  const Y = (x, z) => top + slope * (x * Math.sin(rise) - z * Math.cos(rise)), at = (a, q = 1) => [q * r * Math.sin(a), -q * r * Math.cos(a)];
  // corners of the rim, the two ends of the planks' straight edge among them
  const edge = wood ? Math.acos(-reach) : 0, A = Array.from({ length: n }, (_, i) => (i * TAU) / n);
  if (wood) for (const e of [edge, TAU - edge]) { const i = Math.round((e * n) / TAU) % n; A[i] = e; }
  const under = (a) => wood && Math.cos(a) > -reach + 1e-9, foot = (a, i) => Math.max(-0.03, Y(...at(a)) - (k.hi ? depth(a, i, seed) : 0.3)), low = A.map(foot);
  const rim = new Faces(), pale = new Faces(), gap = new Faces(), earth = [new Faces(), new Faces(), new Faces()];
  const p3 = ([x, z], y) => [x, y, z], over = (a, q, drop = 0) => { const p = at(a, q); return p3(p, Y(...p) - drop); };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = A[i], b = j ? A[j] : A[0] + TAU, mid = (a + b) / 2, out = [Math.sin(mid), 0, -Math.cos(mid)], drop = k.hi && under(mid) ? THICK : 0, na = [Math.sin(a), 0, -Math.cos(a)], nb = [Math.sin(b), 0, -Math.cos(b)];
    if (k.hi) { const m = p3(at(mid), foot(mid, i + 0.5)), nm = out; rim.soft(over(a, 1, drop), over(b, 1, drop), p3(at(b), low[j]), m, na, nb, nb, nm); rim.P.push(...over(a, 1, drop), ...m, ...p3(at(a), low[i])); rim.N.push(...na, ...nm, ...na); }
    else rim.soft(over(a, 1, drop), over(b, 1, drop), p3(at(b), low[j]), p3(at(a), low[i]), na, nb, nb, na);
    if (low[i] < 0.01 && low[j] < 0.01) continue;
    // the earth: from behind the rim inwards, down to the ground
    if (!k.hi) { earth[0].add([p3(at(a, 0.98), low[i] + 0.02), p3(at(b, 0.98), low[j] + 0.02), p3(at(b, 0.6), -0.05), p3(at(a, 0.6), -0.05)], [out[0], -0.6, out[2]]); continue; }
    const R = [1 - 0.022 / r, 0.93, 0.79, 0.58], H = [1, 0.62, 0.22, 0], ring = (e, m, l) => R.map((q, s) => p3(at(m, s ? q + 0.05 * (rnd(e * 7 + s, seed + 1) - 0.5) : q), s === 3 ? -0.05 : s ? l * (H[s] + 0.22 * (rnd(e * 5 + s, seed + 2) - 0.5)) - 0.01 : l + 0.1));
    const [f, g] = [ring(i, a, low[i]), ring(j, b, low[j])];
    for (let s = 0; s < 3; s++) { const t = earth[Math.floor(3 * rnd(i * 3 + s, seed + 3))], q = [out[0], s ? -1 : -0.3, out[2]]; t.add([f[s], g[s], g[s + 1]], q); earth[Math.floor(3 * rnd(i * 3 + s, seed + 4))].add([f[s], g[s + 1], f[s + 1]], q); }
  }
  const top_ = (fc, list, drop = 0) => fc.add(list.map((a) => over(a, 1, drop)), [0, 1, 0]);
  if (green) cushion(k, r, over, seed);
  else if (wood) { const e = 1e-9; top_(pale, A.filter((a) => a >= edge - e && a <= TAU - edge + e)); if (k.hi) top_(gap, [...A.filter((a) => a >= TAU - edge - e), ...A.filter((a) => a <= edge + e)], THICK); } else top_(pale, A);
  rim.to(k, 'slabRim'); pale.to(k, 'slabTop'); gap.to(k, 'slabGap'); earth.forEach((t, i) => t.to(k, ['slabEarthA', 'slabEarthB', 'slabEarthC'][i]));
  if (wood) planks(k, r, reach, (x, z) => p3([x, z], Y(x, z)));
  if (!k.hi) return;
  // three plates let into the top; stones in the earth, one of them big, where the slab stands high
  for (let i = 0; i < (green ? 0 : 3); i++) { const a = rise + 0.9 + (i * TAU) / 3 + 0.5 * rnd(i, seed), [x, z] = at(a, 0.5); if (wood && Math.cos(a) * 0.5 > -reach - 0.13 / r) continue; const m = new Faces(); m.add(Array.from({ length: 10 }, (_, q) => { const u = x + 0.11 * Math.cos((q * TAU) / 10), v = z + 0.11 * Math.sin((q * TAU) / 10); return p3([u, v], Y(u, v) + 0.004); }), [0, 1, 0]); m.to(k, 'slabMark'); }
  const high = A.map((a, i) => [low[i], a]).filter(([y]) => y > 0.1).sort((p, q) => q[0] - p[0]);
  if (high.length) for (let i = 0; i < 6; i++) {
    const [y, a] = high[i ? Math.floor(rnd(i, seed + 5) * high.length) : Math.floor(rnd(9, seed) * Math.min(5, high.length))], s = i ? 0.04 + 0.05 * rnd(i, seed + 6) : Math.min(0.2, 0.8 * y), [x, z] = at(a, 1 - (i ? 0.05 + 0.1 * rnd(i, seed + 7) : 1.35 * s) / r);
    const g = new THREE.IcosahedronGeometry(1, 0).scale(s * 1.3, s, s).rotateY(rnd(i, seed + 8) * 3).translate(x, y * (i ? 0.75 : 0.6), z); g.computeVertexNormals(); k.add(g, i % 2 ? 'slabStoneB' : 'slabStoneA');
  }
}
/** Under the leaves of a planted slab (slabPlants) a dark green cushion that hangs over its edge. over(a, q, drop): the place at the angle a, q of the radius out, `drop` m under the top. */
function cushion(k, r, over, seed) {
  const n = k.hi ? 26 : 12, Q = k.hi ? [[1.045, 0.15], [1.05, -0.02], [0.93, -0.13], [0.62, -0.17], [0.3, -0.19]] : [[1.045, 0.13], [0.95, -0.12]], F = ['slabGreenA', 'slabGreenB', 'slabGreenC'].map((m) => [m, new Faces()]);
  const at = (i, s) => over((((i + 0.5 * (s % 2)) % n) * TAU) / n, Q[s][0] + (k.hi && s > 1 ? 0.05 * (rnd(i % n, seed + s) - 0.5) : 0), Q[s][1] + (k.hi ? 0.05 * (rnd((i % n) * 3 + s, seed + 9) - 0.5) : 0)), some = (i) => F[Math.floor(3 * rnd(i, seed + 5))][1];
  for (let s = 0; s + 1 < Q.length; s++) for (let i = 0; i < n; i++) {
    const m = ((i + 0.5) * TAU) / n, out = [Math.sin(m), s ? 6 : 0.6, -Math.cos(m)], a = at(i, s), b = at(i + 1, s), c = at(i, s + 1), d = at(i + 1, s + 1);
    if (s % 2) { some(i * 7 + s).add([a, b, d], out); some(i * 11 + s).add([a, d, c], out); } else { some(i * 7 + s).add([a, b, c], out); some(i * 11 + s).add([b, d, c], out); }
  }
  const e = Q.length - 1, mid = over(0, 0, Q[e][1]); for (let i = 0; i < n; i++) some(i * 5 + 3).add([at(i, e), at(i + 1, e), mid], [0, 1, 0]);
  F.forEach(([m, f]) => f.to(k, m));
}
/** Planks side by side from the straight edge to the rim, whose curve their ends follow. */
function planks(k, r, reach, on) {
  const half = (d) => Math.sqrt(Math.max(0, r * r - d * d)), from = -reach * r, count = Math.round((r - from) / PLANK), wide = (r - from) / count, T = k.hi ? ['slabWoodA', 'slabWoodB', 'slabWoodC', 'slabWoodD'].map((m) => [m, new Faces()]) : [['slabWoodA', new Faces()]];
  const down = ([x, y, z]) => [x, y - THICK, z];
  if (!k.hi) { const m = 7, L = Array.from({ length: m + 1 }, (_, i) => from + ((r - from) * i) / m); T[0][1].add([...L.map((d) => on(half(d), -d)), ...L.slice(0, -1).reverse().map((d) => on(-half(d), -d))], [0, 1, 0]); T[0][1].to(k, 'slabWoodA'); return; }
  for (let i = 0; i < count; i++) {
    const d0 = from + i * wide, d1 = i === count - 1 ? r : d0 + wide - SLIT, F = T[Math.floor(4 * rnd(i, 3.7 * r))][1], R = 0.004, m = Math.max(1, Math.min(6, Math.round(Math.abs(half(d0) - half(d1)) / 0.12)));
    const E = Array.from({ length: m + 1 }, (_, q) => { const a0 = Math.acos(d0 / r), a1 = Math.acos(Math.min(1, d1 / r)), t = a0 + ((a1 - a0) * q) / m; return [(r + R) * Math.sin(t), (r + R) * Math.cos(t)]; });      // its end, along the rim
    F.add([...E.map(([x, d]) => on(x, -d)), ...[...E].reverse().map(([x, d]) => on(-x, -d))], [0, 1, 0]);
    for (const s of [-1, 1]) for (let q = 0; q < m; q++) { const [u, v] = [E[q], E[q + 1]], a = on(s * u[0], -u[1]), b = on(s * v[0], -v[1]); F.add([a, b, down(b), down(a)], [s * (u[0] + v[0]), 0, -(u[1] + v[1])]); }
  }
  T.forEach(([m, f]) => f.to(k, m));
}

// ------------------------------------------------------------------ the green engine
function greenEngine(k) {
  const G = new Faces(), D = new Faces(), S = new Faces(), { bevel: b, nose: o, cab: c, body: y, drum: d, keel: w } = E, [[x1, t1], [x2, t2]] = o.top, xs = y.x - b;
  for (const m of [-1, 1]) {                                     // to both sides
    const z = m * o.z, zi = m * y.z, cz = m * c.z, ci = m * (c.z - b), cx = c.x - b;
    G.add([[-y.x, y.y[0], zi], [y.x, y.y[0], zi], [y.x, y.y[1], zi], [-y.x, y.y[1], zi]], [0, 0, m]);
    D.add([[-d.x[0], w.y[0], m * w.z], [d.x[0], w.y[0], m * w.z], [d.x[0], w.y[1], m * w.z], [-d.x[0], w.y[1], m * w.z]], [0, 0, m]);
    D.add([[-y.x, y.y[0], zi], [y.x, y.y[0], zi], [y.x, y.y[0], m * w.z], [-y.x, y.y[0], m * w.z]], [0, -1, 0]);
    G.add([[-cx, y.y[1], cz], [cx, y.y[1], cz], [cx, c.top - b, cz], [-cx, c.top - b, cz]], [0, 0, m]);                  // the cab: its side, the slope over it
    G.add([[-cx, c.top - b, cz], [cx, c.top - b, cz], [cx, c.top, ci], [-cx, c.top, ci]], [0, 1, m]);
    D.add([[-c.x, y.y[1], cz], [c.x, y.y[1], cz], [c.x, y.y[1], zi], [-c.x, y.y[1], zi]], [0, -1, 0]);
    for (const e of [-1, 1]) {                                   // to both ends
      const X = (x) => e * x;
      G.add([[X(c.x), y.y[1], z], [X(xs), y.y[1], z], [X(xs), o.corner, z], [X(x1), t1 - b, z], [X(c.x), t1 - b, z]], [0, 0, m]);
      G.add([[X(c.x), t1 - b, z], [X(x1), t1 - b, z], [X(x1), t1, zi], [X(c.x), t1, zi]], [0, 1, m]);
      G.add([[X(x1), t1 - b, z], [X(xs), o.corner, z], [X(x2), t2, zi]], [0, 1, m]); G.add([[X(x1), t1 - b, z], [X(x2), t2, zi], [X(x1), t1, zi]], [0, 1, m]);
      G.add([[X(xs), o.corner, z], [X(y.x), o.front, zi], [X(x2), t2, zi]], [e, 1, m]);
      G.add([[X(xs), y.y[1], z], [X(y.x), y.y[1], zi], [X(y.x), o.front, zi], [X(xs), o.corner, z]], [e, 0, m]);
      D.add([[X(c.x), y.y[1], z], [X(xs), y.y[1], z], [X(y.x), y.y[1], zi], [X(c.x), y.y[1], zi]], [0, -1, 0]);
      G.add([[X(cx), y.y[1], cz], [X(c.x), y.y[1], ci], [X(c.x), c.top - b, ci], [X(cx), c.top - b, cz]], [e, 0, m]);
      G.add([[X(cx), c.top - b, cz], [X(c.x), c.top - b, ci], [X(cx), c.top, ci]], [e, 1, m]);
    }
  }
  for (const e of [-1, 1]) {
    const X = (x) => e * x, W = (x, h, z) => [[X(x), h, -z], [X(x), h, z]], ci = c.z - b;
    G.add([...W(c.x, t1, y.z), ...W(x1, t1, y.z).reverse()], [0, 1, 0]); G.add([...W(x1, t1, y.z), ...W(x2, t2, y.z).reverse()], [e, 6, 0]); G.add([...W(x2, t2, y.z), ...W(y.x, o.front, y.z).reverse()], [e, 1, 0]);
    G.add([...W(y.x, d.r, y.z), ...W(y.x, o.front, y.z).reverse()], [e, 0, 0]); G.add([...W(c.x, y.y[1], ci), ...W(c.x, c.top - b, ci).reverse()], [e, 0, 0]); G.add([...W(c.x, c.top - b, ci), ...W(c.x - b, c.top, ci).reverse()], [e, 1, 0]);
  }
  G.add([[-c.x + b, c.top, -c.z + b], [c.x - b, c.top, -c.z + b], [c.x - b, c.top, c.z - b], [-c.x + b, c.top, c.z - b]], [0, 1, 0]);
  // the drums: those at the ends run through from side to side (the front rounds off with them), the others end at the dark keel
  const n = k.hi ? 24 : 8, ring = Array.from({ length: n }, (_, i) => [Math.sin((i * TAU) / n), Math.cos((i * TAU) / n)]);
  for (const e of [-1, 1]) d.x.forEach((x, i) => { for (const m of [-1, 1]) {
    const z0 = i ? m * w.z : 0, z1 = m * d.z, P = ring.map(([u, v]) => [e * x + d.r * u, d.r + d.r * v]);
    for (let q = 0; q < n; q++) { const p = (q + 1) % n, [A, B] = m > 0 ? [q, p] : [p, q], N = (t) => [ring[t][0], ring[t][1], 0]; G.soft([...P[A], z1], [...P[B], z1], [...P[B], z0], [...P[A], z0], N(A), N(B), N(B), N(A)); }
    G.add(P.map((p) => [...p, z1]), [0, 0, m]);
  } });
  if (k.hi) for (const m of [-1, 1]) {
    const line = (x, y0, y1, z0, z1) => S.add([[x - 0.004, y0, m * z0], [x + 0.004, y0, m * z0], [x + 0.004, y1, m * z1], [x - 0.004, y1, m * z1]], [0, z0 === z1 ? 0 : 1, m]), up = 0.002;
    for (const x of c.seams) { line(x, y.y[1], c.top - b, c.z + up, c.z + up); line(x, c.top - b + up, c.top + up, c.z + up, c.z - b + up); }
    for (const x of c.plates) S.add([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [x + 0.0875 * u, c.top - 0.076 + 0.018 * v + up, m * (c.z - 0.076 - 0.018 * v + up)]), [0, 1, m]);
    for (const e of [-1, 1]) for (const x of o.seams) { line(e * x, y.y[1], (x < x1 ? t1 : t1 - 0.002) - b, o.z + up, o.z + up); line(e * x, t1 - b + up, t1 + up, o.z + up, y.z + up); }
  }
  G.to(k, 'engineGreen'); D.to(k, 'engineDark'); S.to(k, 'engineSeam');
}

// ------------------------------------------------------------------ a lamp
function squareLamp(k) {
  const { r, high, light: [a, b] } = LAMP, n = k.hi ? 12 : 6, tube = (mat, y0, y1, f0, f1, m, q = r) => { const F = new Faces(); for (let i = 0; i < m; i++) { const [s, t] = [i, i + 1].map((j) => f0 + ((f1 - f0) * j) / m), N = (v) => [Math.sin(v), 0, -Math.cos(v)], P = (v, y) => [q * Math.sin(v), y, -q * Math.cos(v)]; F.soft(P(s, y1), P(t, y1), P(t, y0), P(s, y0), N(s), N(t), N(t), N(s)); } F.to(k, mat); };
  tube('lampDark', -0.3, a, 0, TAU, n); tube('lampPane', a, b, 0, TAU, n, r - 0.012); tube('lampDark', b, high, 0, TAU, n);
  if (k.hi) for (let i = 0; i < 3; i++) tube('lampDark', a, b, 0.6 + (i * TAU) / 3 - 0.06, 0.6 + (i * TAU) / 3 + 0.06, 1);      // three thin rods hold the cap
  k.disc('lampDark', r, high, k.hi ? 12 : 24);
  if (k.hi) { tube('lampDark', 0, 0.02, 0, TAU, 10, 0.15); k.disc('lampDark', 0.15, 0.02, 10); }
}

// ------------------------------------------------------------------ the serpent of mosaics
/** Its section: a [across], b [up]; flat on top, narrower towards the ground. t: 0 on top, a quarter of a turn to the side. Point and the way it looks to. */
function section(t, a, b, flat) {
  const [s, c] = [Math.sin(t), Math.cos(t)], p = c > 0 ? (flat ? 3 : 2) : flat ? 1.7 : 2, f = (v) => Math.sign(v) * Math.abs(v) ** (2 / p), g = (v) => Math.sign(v) * Math.abs(v) ** (2 - 2 / p);
  return [f(s) * a, f(c) * b, g(s) / a, g(c) / b];
}
/** Tiles of one size round a section: the turn at which the share u of the way round is reached. */
function evenly(a, b, flat, n = 96) {
  const L = [0]; let p = section(0, a, b, flat);
  for (let i = 1; i <= n; i++) { const q = section((TAU * i) / n, a, b, flat); L.push(L[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1])); p = q; }
  return (u) => { const w = (u - Math.floor(u)) * L[n]; let i = 1; while (L[i] < w) i++; return (TAU * (i - 1 + (w - L[i - 1]) / (L[i] - L[i - 1]))) / n; };
}
/** A body along points [x, height, z, half its breadth, half its height], covered with n by m tiles; pick(along 0…1, turn round it, tile): the tile's material. */
function body(k, pts, n, m, pick, { ring = false } = {}) {
  const at = (t, d = 0) => { const N = ring ? pts.length : pts.length - 1, q = Math.min(t * N, ring ? Infinity : N - 1e-9), i = Math.floor(q), u = q - i, P = (j) => (ring ? pts[(j + N) % N] : pts[Math.max(0, Math.min(N, j))]), [a, b, c, e] = [P(i - 1), P(i), P(i + 1), P(i + 2)];     // Catmull-Rom; d = 1: its direction
    return b.map((_, j) => 0.5 * (d ? c[j] - a[j] + 2 * u * (2 * a[j] - 5 * b[j] + 4 * c[j] - e[j]) + 3 * u * u * (3 * b[j] - a[j] - 3 * c[j] + e[j]) : 2 * b[j] + u * (c[j] - a[j]) + u * u * (2 * a[j] - 5 * b[j] + 4 * c[j] - e[j]) + u ** 3 * (3 * b[j] - a[j] - 3 * c[j] + e[j]))); };
  const rings = Array.from({ length: n + 1 }, (_, i) => {
    const t = (i % (ring ? n : n + 1)) / n, c = at(t), d = at(t, 1).slice(0, 3), l = Math.hypot(...d) || 1, T = d.map((v) => v / l), h = Math.hypot(T[0], T[2]) || 1, S = [-T[2] / h, 0, T[0] / h], U = [T[1] * S[2] - T[2] * S[1], T[2] * S[0] - T[0] * S[2], T[0] * S[1] - T[1] * S[0]].map((v, _, q) => (q[1] > 0 ? v : -v));
    const [a, b] = [Math.max(0.01, c[3]), Math.max(0.01, c[4])], turn = evenly(a, b, ring);
    return Array.from({ length: m }, (__, j) => { const [x, y, nx, ny] = section(turn((j + 0.5 * (i % 2) * (ring ? 0 : 1)) / m), a, b, ring), N = [0, 1, 2].map((q) => S[q] * nx + U[q] * ny), L = Math.hypot(...N) || 1; return [[0, 1, 2].map((q) => c[q] + S[q] * x + U[q] * y), N.map((v) => v / L)]; });
  });
  const F = {}, half = evenly(pts[pts.length >> 1][3], pts[pts.length >> 1][4], ring), turns = Array.from({ length: m }, (_, j) => half((j + 0.5) / m));
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    let Q = [rings[i][j], rings[i][(j + 1) % m], rings[i + 1][(j + 1) % m], rings[i + 1][j]]; if (Q.every(([p]) => p[1] < 0.004)) continue;                                                  // what lies in the ground
    const [a, b, , d] = Q.map(([p]) => p), e = b.map((v, q) => v - a[q]), f = Q[2][0].map((v, q) => v - a[q]), w = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], N = Q.reduce((s, [, v]) => s + v[0] * w[0] + v[1] * w[1] + v[2] * w[2], 0); if (N < 0) Q = [Q[0], Q[3], Q[2], Q[1]]; if (!d) continue;
    const across = (i, j) => Math.hypot(...Q[i][0].map((v, q) => v - Q[j][0][q])); if (across(0, 2) > across(1, 3)) Q = [Q[1], Q[2], Q[3], Q[0]];                                        // two tiles, parted along the shorter way across
    (F[pick((i + 0.5) / n, turns[j], i * 61 + j)] ??= new Faces()).soft(...Q.map(([p]) => p), ...Q.map(([, v]) => v));
  }
  for (const [mat, f] of Object.entries(F)) f.to(k, mat);
}
const of = (list, seed) => list[Math.floor(list.length * rnd(seed, 3.7))];
function mosaicSnake(k) {
  const { coil: O, tail, neck } = SERPENT, side = (a) => Math.min(a, TAU - a), ring = Array.from({ length: 12 }, (_, i) => { const a = (i * TAU) / 12; return [O.x + O.r * Math.sin(a), O.y, O.z - O.r * Math.cos(a), O.a, O.b]; });   // from the north round by the east
  const outer = (a) => a > Math.PI;                                                                          // (the ring runs with the sun: the right side of its way is the inside)
  // the seat: dark red round its outside, more olive in the west, dark at the foot, grey and green on top
  body(k, ring, k.hi ? 56 : 20, k.hi ? 14 : 6, (t, a, i) => { const s = side(a); return s < 0.75 ? of(['tileSlate', 'tileOlive', 'tileSlate', 'tileMint', 'tileBrown', 'tileSlate'], i) : s > 1.9 ? of(['tileDark', 'tileDark', 'tileDark', 'tileOlive'], i) : !outer(a) ? of(['tileSlate', 'tileDark', 'tileBrown'], i) : t > 0.62 && t < 0.88 ? of(['tileOlive', 'tileBrown', 'tileRed', 'tileDark', 'tileTan'], i) : of(['tileRed', 'tileRed', 'tileRed', 'tileRed', 'tileRose'], i); }, { ring: true });
  body(k, tail, k.hi ? 13 : 5, k.hi ? 10 : 5, (t, a, i) => (t > 0.85 ? of(['tileMint', 'tileSlate'], i) : of(['tileSlate', 'tileDark', 'tileBrown', 'tileSlate', 'tileOlive'], i)));
  body(k, neck, k.hi ? 40 : 14, k.hi ? 11 : 6, (t, a, i) => { const s = side(a);
    if (t > 0.72) return t > 0.97 ? 'tileMint' : s < 1.3 ? of(['tileLime', 'tileLime', 'tileOlive', 'tileLime', 'tileMint'], i) : of(['tileRed', 'tileRed', 'tileDark', 'tileBrown'], i);
    return t > 0.55 ? of(['tileDark', 'tileSlate', 'tileBrown', 'tileOlive', 'tileRed'], i) : t > 0.33 ? of(['tileBrown', 'tileTan', 'tileSlate', 'tileOlive', 'tileDark'], i) : of(['tileTan', 'tileOlive', 'tileBrown', 'tileTan', 'tileRose', 'tileOlive'], i); });
}
// ------------------------------------------------------------------ the edging of a tree's bed
function treeBed(k) {
  const { half: h, top: y, thick: d } = EDGING, F = new Faces(), i = h - d, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  C.forEach(([x, z], n) => { const [u, w] = C[(n + 1) % 4], o = [(x + u) / 2, 0, (z + w) / 2]; F.add([[x * h, -0.12, z * h], [u * h, -0.12, w * h], [u * h, y, w * h], [x * h, y, z * h]], o); if (!k.hi) return;
    F.add([[x * i, -0.12, z * i], [u * i, -0.12, w * i], [u * i, y, w * i], [x * i, y, z * i]], o.map((v) => -v)); F.add([[x * h, y, z * h], [u * h, y, w * h], [u * i, y, w * i], [x * i, y, z * i]], [0, 1, 0]); });
  F.to(k, 'bedEdge');
}

export const SQUARE_MODELS = { ...Object.fromEntries(SLABS.map((q, i) => [`seatSlab${i + 1}`, (k) => slab(k, slabOf(q), 1.7 * i + 0.6)])), squareLamp, mosaicSnake, treeBed, greenEngine };

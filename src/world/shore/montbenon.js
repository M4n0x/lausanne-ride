// The water mirror of the Esplanade de Montbenon and the south edge of the esplanade (report 157). Node-safe. Lines and heights: montbenon-plan.js.
// The old basin was taken away; since May 2024 a flat dish of concrete lies there, let into the lawn, with low steps towards the gravel, a film of water, 24 jets and a fine mist
// (press; the laser of 2025 has its shape). South of it, from the years of the car park: beams of concrete on feet to sit on, the ramp behind them, a bank of concrete planks with
// low plants between them, wide steps to the square before the car park. Assumed: level of the water, places of the jets, joints of the slab, the door in the bank.
import { MB, at, depth, dir, jets, mirror, rampAt, slabAt } from './montbenon-plan.js';
import { hex, mix, mul, rnd } from '../hero-lakeside/kit.js';

const C = {
  slab: hex('#b3b1a8'), wet: hex('#918f86'), step: hex('#aaa89f'), beam: hex('#989489'), stain: hex('#605c53'), wall: hex('#a09c91'), foot: hex('#6d695f'), joint: hex('#55524a'), tread: hex('#b7b2a6'),
  floor: mul(hex('#918f86'), 1), leaf: [0.092, 0.168, 0.046], plank: hex('#868781'), steel: hex('#34383a'), door: hex('#5b6063'), band: hex('#8d8a83'), rust: hex('#5a4334'),
};
const p3 = (u, v, y) => { const [x, z] = at(u, v); return [x, y, z]; }, pair = (y) => (Array.isArray(y) ? y : [y, y]);

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], minus = (a, b) => a.map((q, m) => q - b[m]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); };

/** A quad with a colour at every corner. */
function shaded(k, mat, P, c, n) { k.tri(mat, P[0], P[1], P[2], [c[0], c[1], c[2]], n); k.tri(mat, P[0], P[2], P[3], [c[0], c[2], c[3]], n); }

/** A block along the esplanade: foot and top as one level or [at u0, at u1]; sides: s n w e, t = top, b = underneath. Its sides grow darker downwards (`low`). */
function block(k, mat, [u0, u1], [v0, v1], foot, top, col, sides = 'snwet', low = 0.78) {
  const [f0, f1] = pair(foot), [t0, t1] = pair(top), L = mul(col, low);
  if (sides.includes('t')) k.quad(mat, p3(u0, v0, t0), p3(u1, v0, t1), p3(u1, v1, t1), p3(u0, v1, t0), col, [0, 1, 0]);
  if (sides.includes('b')) k.quad(mat, p3(u0, v0, f0), p3(u1, v0, f1), p3(u1, v1, f1), p3(u0, v1, f0), L, [0, -1, 0]);
  for (const [s, v, n] of [['s', v0, -1], ['n', v1, 1]]) if (sides.includes(s)) shaded(k, mat, [p3(u0, v, f0), p3(u1, v, f1), p3(u1, v, t1), p3(u0, v, t0)], [L, L, col, col], dir(0, n));
  for (const [s, u, f, t, n] of [['w', u0, f0, t0, -1], ['e', u1, f1, t1, 1]]) if (sides.includes(s)) shaded(k, mat, [p3(u, v0, f), p3(u, v1, f), p3(u, v1, t), p3(u, v0, t)], [L, L, col, col], dir(n, 0));
}
const cuts = (L) => [...new Set(L.map((v) => Math.round(v * 1000) / 1000))].sort((a, b) => a - b);

/** The dish, its steps, the wall to sit on beside it, the water. */
function slab(k, near) {
  const S = MB.slab, [w, e] = S.u, [s, n] = S.v, st = S.step, [m0, m1, q0, q1] = mirror, G = MB.seat;
  const U = cuts([w, st.u[0], 0, m0, ...(near ? [3, 8, 13, 18, 23, 28, 33] : []), st.u[1], m1, 35.5, e]), V = cuts([s, st.v[0], 1.2, q0, ...(near ? [3.7, 4.2, 6.5] : []), st.v[1], q1, 10.5, n]);
  const tint = (u, v) => { const d = Math.hypot(Math.max(m0 - u, 0, u - m1), Math.max(q0 - v, 0, v - q1)); return mul(mix(C.slab, C.wet, 0.75 * Math.max(0, 1 - d / 1.1)), 0.97 + 0.06 * rnd(Math.floor((u + 1.15) / 6.2), v > 5 ? 1 : 0, 3)); };
  for (let i = 0; i + 1 < U.length; i++) for (let j = 0; j + 1 < V.length; j++) {
    const a = U[i], b = U[i + 1], c = V[j], d = V[j + 1], u = (a + b) / 2, v = (c + d) / 2;
    if ((u > m0 && u < m1 && v > q0 && v < q1) || slabAt(u, v) === st.y) continue;                                  // (under the water the water draws the floor)
    const y = (p, q) => Math.max(slabAt(u + (p - u) * 0.999, v + (q - v) * 0.999), st.y), P = [[a, c], [b, c], [b, d], [a, d]];
    shaded(k, 'concrete', P.map(([p, q]) => p3(p, q, y(p, q))), P.map(([p, q]) => tint(p, q)), [0, 1, 0]);
  }
  const film = near ? 6 : 1; for (let i = 0; i < film; i++) k.quad('film', p3(m0 + (m1 - m0) * i / film, q0, MB.water), p3(m0 + (m1 - m0) * (i + 1) / film, q0, MB.water), p3(m0 + (m1 - m0) * (i + 1) / film, q1, MB.water), p3(m0 + (m1 - m0) * i / film, q1, MB.water), C.floor, [0, 1, 0]);
  const rim = slabAt(5, 0.5), low = 486.3;
  block(k, 'concrete', [w, st.u[1]], [s, st.v[0]], low, st.y, C.step, 'swt'); block(k, 'concrete', [w, st.u[0]], [st.v[0], st.v[1]], low, st.y, C.step, 'wt');
  const face = (a, b, y0, y1, n, col = C.slab) => shaded(k, 'concrete', [p3(...a, y0), p3(...b, y0), p3(...b, pair(y1)[1]), p3(...a, pair(y1)[0])], [mul(col, 0.74), mul(col, 0.74), col, col], n);
  face([st.u[0], st.v[0]], [st.u[1], st.v[0]], st.y, rim, dir(0, -1)); face([st.u[1], s], [st.u[1], st.v[0]], st.y, rim, dir(-1, 0)); face([st.u[1], s], [e, s], low, rim, dir(0, -1));
  const W = [st.v[0], 1.2, 3.7, 4.2, st.v[1]]; for (let i = 0; i + 1 < W.length; i++) face([st.u[0], W[i]], [st.u[0], W[i + 1]], st.y, [W[i], W[i + 1]].map((v) => slabAt(st.u[0] + 1e-3, v + 1e-6)), dir(-1, 0));
  face([w, st.v[1]], [st.u[0], st.v[1]], st.y, slabAt(-0.7, st.v[1] + 0.01), dir(0, -1)); face([w, st.v[1]], [w, n], 486.8, [st.v[1], n].map((v) => slabAt(w, v + 1e-6)), dir(-1, 0));
  face([w, n], [e, n], 487.0, slabAt(18, n), dir(0, 1)); face([e, G.v[2]], [e, n], 487.0, [slabAt(e, 1), slabAt(e, n)], dir(1, 0));
  // the wall to sit on, the low step beside it in the east and round the corner
  block(k, 'concrete', [G.u[0], G.u[1]], [G.v[0], G.v[2]], low, G.y, C.slab, 'stne');
  block(k, 'concrete', [G.u[1], G.u[3]], [G.v[0], G.v[1]], low, G.step, C.step, 'ste'); block(k, 'concrete', [G.u[2], G.u[3]], [G.v[1], G.v[3]], 486.5, G.step, C.step, 'ent');
  block(k, 'concrete', [G.u[1], G.u[2]], [G.v[1], G.v[1] + 0.16], G.step - 0.02, G.y, C.slab, 'snte'); block(k, 'concrete', [G.u[2] - 0.16, G.u[2]], [G.v[1] + 0.16, G.v[3]], G.step - 0.02, G.y, C.slab, 'ewnt');
  if (!near) return;
  const line = (a, b, y0, y1 = y0) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), o = [-(b[1] - a[1]) / L * 0.008, (b[0] - a[0]) / L * 0.008]; k.quad('concrete', p3(a[0] - o[0], a[1] - o[1], y0 + 0.003), p3(b[0] - o[0], b[1] - o[1], y1 + 0.003), p3(b[0] + o[0], b[1] + o[1], y1 + 0.003), p3(a[0] + o[0], a[1] + o[1], y0 + 0.003), C.joint, [0, 1, 0]); };
  for (let u = 5.05; u < 34; u += 6.2) { line([u, st.v[0]], [u, 1.2], rim); line([u, 1.2], [u, q0], rim, MB.water); line([u, q1], [u, 10.5], MB.water, slabAt(u, 10.5)); line([u, 10.5], [u, n], slabAt(u, 10.5), slabAt(u, n)); if (u < st.u[1]) line([u, s], [u, st.v[0]], st.y); }
}

/** A beam on its feet: bay by bay, a joint over every foot, dark where the water runs off it. */
function beam(k, { u: [u0, u1], v: [v0, v1], y: [y0, y1], foot0, foot }, near) {
  const top = (u) => y0 + (y1 - y0) * (u - u0) / (u1 - u0), [f0, f1] = pair(foot), base = (u) => f0 + (f1 - f0) * (u - u0) / (u1 - u0), J = []; for (let u = foot0; u < u1 - 0.1; u += MB.bay) J.push(u);
  const ends = near ? [u0, ...J.filter((u) => u > u0 + 0.1), u1] : [u0, u1], under = (u) => top(u) - MB.thick;
  for (let i = 0; i + 1 < ends.length; i++) { const a = ends[i], b = ends[i + 1], c = mul(C.beam, near ? 0.92 + 0.16 * rnd(Math.round(a * 7), Math.round(v0 * 3), 5) : 1); block(k, 'concrete', [a, b], [v0, v1], [under(a), under(b)], [top(a), top(b)], c, `snt${near ? 'b' : ''}${i === 0 ? 'w' : ''}${i + 2 === ends.length ? 'e' : ''}`, 0.62); }
  if (!near) { block(k, 'concrete', [u0 + 0.3, u1 - 0.3], [v0 + 0.2, v1 - 0.2], [base(u0 + 0.3) - 0.3, base(u1 - 0.3) - 0.3], [under(u0 + 0.3), under(u1 - 0.3)], C.stain, 'snwe', 0.8); return; }
  for (const u of J) {
    block(k, 'concrete', [u - 0.23, u + 0.23], [v0 + 0.13, v1 - 0.13], [base(u) - 0.35, base(u) - 0.35], [under(u - 0.23), under(u + 0.23)], C.foot, 'snwe', 0.8);
    const j = [u - 0.009, u + 0.009], q = (v, n) => k.quad('concrete', p3(j[0], v, under(u)), p3(j[1], v, under(u)), p3(j[1], v, top(u) + 0.002), p3(j[0], v, top(u) + 0.002), C.stain, dir(0, n));
    q(v0 - 0.003, -1); q(v1 + 0.003, 1); k.quad('concrete', p3(j[0], v0, top(j[0]) + 0.003), p3(j[1], v0, top(j[1]) + 0.003), p3(j[1], v1, top(j[1]) + 0.003), p3(j[0], v1, top(j[0]) + 0.003), C.stain, [0, 1, 0]);
  }
}

/** Faces of the walls that hold the esplanade, in the panels of their formwork. */
function walls(k, near) {
  const W = MB.wall, E = W.east, F = MB.steps, panel = near ? MB.bay : 12;
  const run = (u0, u1, v0, v1, foot, top, sides, seed) => { const n = Math.max(1, Math.round((u1 - u0) / panel)); for (let i = 0; i < n; i++) { const a = u0 + (u1 - u0) * i / n, b = u0 + (u1 - u0) * (i + 1) / n; block(k, 'concrete', [a, b], [v0, v1], [foot(a), foot(b)], [top(a), top(b)], mul(C.wall, near ? 0.94 + 0.12 * rnd(i, seed, 2) : 1), sides, 0.84); } };
  const flat = (y) => () => y;
  run(W.from, W.end, W.v, -7.95, (u) => rampAt(u) - 0.4, flat(W.top), 'st', 1);                                    // under the first beam: its foot is the ramp
  block(k, 'concrete', [W.end - 0.4, W.end], [W.v, W.v2], 483.5, W.endTop, C.wall, 'ewnst', 0.84);
  run(W.end, F.u[0], W.v2, -4.1, flat(483.5), flat(W.top), 'st', 2); run(F.u[0], F.u[3], F.v[1], -4.1, flat(483.5), flat(W.top), 'ste', 3);
  const lift = (u) => (u < F.u[3] ? Math.max(F.y[1] + 0.06, F.y[1] + (F.y[2] - F.y[1]) * (u - F.u[2]) / (F.u[3] - F.u[2]) + 0.12) : E.top);
  run(E.u[0], F.u[3], E.v, E.v + 0.42, flat(483.3), lift, 'stnw', 4); run(F.u[3], E.u[1], E.v, -13.2, flat(483.3), flat(E.top), 'ste', 5); run(E.u[1], E.u[2], E.v2, -13.2, flat(483.3), flat(E.top), 'stw', 6);
}

/** Two flights of ten with the landing between them, the wall and the ledge beside them in the south, a handrail in the middle. */
function steps(k, near) {
  const { u: [a0, a1, b0, b1], v: [s, n], low, y: [y0, y1, y2], n: N, ledge: [le, ls] } = MB.steps, c = (i) => mul(C.tread, 0.96 + 0.08 * rnd(i, 4, 9));
  for (const [u0, u1, h0, h1, v0, o] of [[a0, a1, y0, y1, low, 0], [b0, b1, y1, y2, s, 20]]) {
    if (!near) { k.quad('concrete', p3(u0, v0, h0 + 0.07), p3(u1, v0, h1), p3(u1, n, h1), p3(u0, n, h0 + 0.07), mul(C.tread, 0.9), [0, 1, 0]); continue; }
    for (let i = 0; i < N; i++) { const u = (j) => u0 + (u1 - u0) * j / N, h = (j) => h0 + (h1 - h0) * j / N; k.quad('concrete', p3(u(i), v0, h(i) - 0.02), p3(u(i), n, h(i) - 0.02), p3(u(i), n, h(i + 1)), p3(u(i), v0, h(i + 1)), mul(C.tread, 0.66), dir(-1, 0)); k.quad('concrete', p3(u(i), v0, h(i + 1)), p3(u(i + 1), v0, h(i + 1)), p3(u(i + 1), n, h(i + 1)), p3(u(i), n, h(i + 1)), c(i + o), [0, 1, 0]); }
  }
  k.quad('concrete', p3(a1, low, y1), p3(b0, low, y1), p3(b0, n, y1), p3(a1, n, y1), c(40), [0, 1, 0]);
  block(k, 'concrete', [a0, a1], [ls, low], 483.5, [y0 + 0.3, y1], C.wall, 'swt', 0.84); block(k, 'concrete', [a1, b0], [ls, low], 483.5, y1, C.wall, 'st', 0.84); block(k, 'concrete', [b0, le], [ls, s], 483.5, y1, C.wall, 'est', 0.84);
  if (!near) return;
  for (const [u0, u1, h0, h1] of [[a0 - 0.1, a1 + 0.1, y0, y1], [b0 - 0.05, b1 + 0.1, y1, y2]]) for (const o of [-0.14, 0.14]) {
    const v = MB.handrail + o, h = (t) => h0 + (h1 - h0) * t, P = (t, y) => p3(u0 + (u1 - u0) * t, v, h(t) + y);
    for (const t of [0.04, 0.5, 0.96]) k.strut('paint', P(t, 0), P(t, 0.94), 0.045, C.steel);
    k.strut('paint', P(0, 0.94), P(1, 0.94), 0.05, C.steel); k.strut('paint', P(0, 0.5), P(1, 0.5), 0.03, C.steel);
  }
}

/** The bank: planks of concrete at 45 degrees with low plants between them, in the east nearly all plants; the way into the car park; the kerb along its upper edge. */
function bank(k, near, ground) {
  const B = MB.bank, [A0, A1, D0, D1, D2] = B.crest, up = B.foot;
  const edge = (u) => (u < D1[0] ? D0[1] : D1[1] + (D2[1] - D1[1]) * (u - D1[0]) / (D2[0] - D1[0])), level = (u) => (u < MB.ramp[0][0] ? A0[2] : rampAt(u) + 0.15);
  // one piece of the slope between two lines [upper, lower], as [u, v, y]; green: overgrown (tones of plants and planks: aerial photo of 2023)
  const piece = (P, Q, P1, Q1, green, seed) => {
    const n = [0, 1, 0]; shaded(k, 'concrete', [P, P1, Q1, Q].map((q) => p3(...q)), [C.plank, C.plank, mul(C.plank, 0.8), mul(C.plank, 0.8)].map((q) => mul(q, 0.9 + 0.2 * rnd(seed, 1, 6))), n);
    if (!green) return;
    // the plants: one closed surface with a ragged edge; their leaves are in the material (walls/leaves.js)
    const L = Math.hypot(Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]), W0 = Math.hypot(P1[0] - P[0], P1[1] - P[1]), W1 = Math.hypot(Q1[0] - Q[0], Q1[1] - Q[1]), W = Math.max(W0, W1), nl = near ? Math.max(1, Math.round(L / 0.5)) : 1, nw = near ? Math.max(2, Math.round(W / 0.45)) : 1, out = [P1[1] - P[1], -(P1[0] - P[0])], ol = Math.hypot(...out) || 1;
    const rag = near ? Math.min(0.16, W * 0.3) : 0, r = (i, j, c) => rnd(seed * 31 + i, j, c), U = seed * 3.7 % 50, wide = (j) => Math.max(0.05, W0 + (W1 - W0) * j / nl);
    const share = (i, j) => (i === 0 || i === nw ? i / nw + (i ? 1 : -1) * Math.min(rag, wide(j) * 0.3) * (r(i, j, 21) - 0.3) / wide(j) : i / nw), point = (i, j) => {
      const s = share(i, j), t = j / nl, f = (a) => (P[a] + (P1[a] - P[a]) * s) * (1 - t) + (Q[a] + (Q1[a] - Q[a]) * s) * t, h = near ? (i === 0 || i === nw || j === nl ? 0.02 : j === 0 ? 0.05 : 0.09 + 0.15 * r(i, j, 8)) : 0.08;
      return p3(f(0) + out[0] / ol * h * 0.7, f(1) + out[1] / ol * h * 0.7, f(2) + h * 0.7);
    };
    const G = Array.from({ length: nl + 1 }, (_, j) => Array.from({ length: nw + 1 }, (_, i) => point(i, j))), clip = (v, m) => Math.max(0, Math.min(m, v));
    const N = G.map((row, j) => row.map((_, i) => { const a = G[j][clip(i + 1, nw)], b = G[j][clip(i - 1, nw)], c = G[clip(j + 1, nl)][i], d = G[clip(j - 1, nl)][i], x = minus(a, b), y = minus(c, d), v = cross(x, y); return v[1] < 0 ? v.map((q) => -q) : v; }));
    const tone = (i, j) => mul(C.leaf, 0.8 + 0.4 * r(i, j, 3));
    const O = p3(...P), F = unit(cross(minus(p3(...Q1), O), minus(p3(...Q), p3(...P1)))), E = unit([-F[2], 0, F[0]]), D = cross(F, E), uvs = (i, j) => { const q = minus(G[j][i], O); return [U + dot(q, E), dot(q, D)]; };      // metres on the slope
    for (let i = 0; i < nw; i++) for (let j = 0; j < nl; j++) for (const T of [[[i, j], [i + 1, j], [i + 1, j + 1]], [[i, j], [i + 1, j + 1], [i, j + 1]]]) k.tri('leaves', ...T.map(([a, b]) => G[b][a]), T.map((q) => tone(...q)), n, T.map(([a, b]) => N[b][a]), T.map((q) => uvs(...q)));
  };
  const PITCH = 1.17, GREEN = 0.36, run = (u0, u1, top, foot, share, seed) => { // planks and plants side by side along u
    for (let u = u0, i = 0; u < u1 - 0.02; i++) { const g = share < 1 ? i % 2 === 1 : (seed + i) % 5 !== 0, w = share < 1 ? (g ? GREEN * (0.7 + 0.6 * rnd(i, seed, 4)) : PITCH - GREEN) : g ? 2.1 : 0.35, e = Math.min(u1, u + w); piece(top(u), foot(u), top(e), foot(e), g ? 1 : 0, seed * 100 + i); u = e; }
  };
  const yc = A0[2], toeA = A0[1] - (yc - up) / B.slope, hip = A1[0] + (yc - up) / B.slope;
  run(A0[0], A1[0], (u) => [u, A0[1], yc], (u) => [u, toeA, up], 0.3, 1);                                                                 // west block
  piece([A1[0], A1[1], yc], [A1[0], toeA, up], [A1[0] + 0.01, A1[1], yc], [hip, toeA, up], 1, 91);
  piece([D0[0], A1[1], yc], [hip, toeA, up], [D0[0], D0[1], yc], [hip, B.toe, up], 1, 92);                                                // its end, turned to the east
  piece([D0[0], D0[1], yc], [hip, B.toe, up], [hip, D0[1], yc], [hip + 0.01, B.toe, up], 0, 93);
  run(hip, B.door[0], (u) => [u, edge(u), level(u)], (u) => [u, B.toe, up], 0.3, 2);
  run(B.door[1], D2[0], (u) => [u, edge(u), level(u)], (u) => [u, Math.min(B.toe, edge(u) - 0.1), up - 0.05], 1, 3);
  // west edge, falling to the lawn beside it, lower and lower to the north
  const G = B.west, at0 = (v) => { let i = 0; while (i + 2 < G.length && v > G[i + 1][0]) i++; const t = (v - G[i][0]) / (G[i + 1][0] - G[i][0]); return G[i][1] + (G[i + 1][1] - G[i][1]) * t; };
  for (let v = G[0][0], i = 0; v < G.at(-1)[0] - 0.02; i++) { const e = Math.min(G.at(-1)[0], v + (i % 2 ? GREEN * 1.2 : PITCH - GREEN)), f = (q) => [A0[0] - Math.max(0.05, (yc - at0(q)) / B.slope), q, at0(q)]; piece([A0[0], e, yc], f(e), [A0[0], v, yc], f(v), i % 2, 300 + i); v = e; }
  const cw = [A0[0] - (yc - G[0][1]) / B.slope, A0[1], G[0][1]]; piece([A0[0], A0[1], yc], cw, [A0[0], A0[1] - 0.01, yc], [cw[0] - 0.6, toeA, up + 0.1], 1, 401); piece([A0[0], A0[1], yc], [cw[0] - 0.6, toeA, up + 0.1], [A0[0] + 0.01, A0[1], yc], [A0[0], toeA, up], 1, 402);
  // the door of the car park: cheeks, back wall, lintel
  const [d0, d1] = B.door, back = edge(-6.3) - 0.12, over = level(d0), m = (d0 + d1) / 2;
  for (const [u, n] of [[d0, 1], [d1, -1]]) k.poly('concrete', [p3(u, edge(u), 483.5), p3(u, B.toe, 483.5), p3(u, B.toe, up + 0.03), p3(u, edge(u), level(u))], mul(C.wall, 0.8), dir(n, 0));
  k.quad('concrete', p3(d0, back, 483.5), p3(d1, back, 483.5), p3(d1, back, over - 0.2), p3(d0, back, over), mul(C.wall, 0.7), dir(0, -1)); k.quad('paint', p3(m - 1.2, back - 0.02, 483.5), p3(m + 1.2, back - 0.02, 483.5), p3(m + 1.2, back - 0.02, 485.9), p3(m - 1.2, back - 0.02, 485.9), C.door, dir(0, -1));
  // the kerb along the upper edge, 15 cm over the ramp
  const kerb = (a, b, ya, yb, side) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), o = [-(b[1] - a[1]) / L * side, (b[0] - a[0]) / L * side], w = 0.26, q = (p, d, y) => p3(p[0] + o[0] * d, p[1] + o[1] * d, y); k.quad('concrete', q(a, 0, ya), q(b, 0, yb), q(b, w, yb), q(a, w, ya), C.slab, [0, 1, 0]); k.quad('concrete', q(a, w, ya), q(b, w, yb), q(b, w, yb - 0.4), q(a, w, ya - 0.4), mul(C.slab, 0.8), dir(o[0], o[1])); k.quad('concrete', q(a, 0, ya), q(b, 0, yb), q(b, 0, yb - 0.25), q(a, 0, ya - 0.25), mul(C.slab, 0.8), dir(-o[0], -o[1])); };
  kerb([A0[0], A0[1]], [A0[0], 9.2], yc, yc, -1); kerb([A0[0], A0[1]], [A1[0], A1[1]], yc, yc, 1); kerb([A1[0], A1[1]], [D0[0], D0[1]], yc, yc, 1); kerb([D0[0], D0[1]], [D1[0], D1[1]], yc, yc, 1); kerb([D1[0], D1[1]], [D2[0], D2[1]], yc, level(D2[0]), 1);
  if (near) block(k, 'concrete', [11.5, 26.6], [-15.75, -15.12], 483.6, up + 0.05, C.band, 'swet');
  for (const [u, v] of MB.posts) block(k, 'paint', [u - 0.06, u + 0.06], [v - 0.06, v + 0.06], 483.7, MB.post, C.steel, 'snwet', 0.9);
  if (!near) return;
  // pale bands across the ramp and the path below it: strips let into the asphalt over the joints of the car park's roof
  const strip = (u, w, v0, v1, col) => { const n = Math.ceil(Math.abs(v1 - v0) / 1.0); for (let i = 0; i < n; i++) { const a = v0 + (v1 - v0) * i / n, b = v0 + (v1 - v0) * (i + 1) / n, q = (p, v) => { const [x, z] = at(p, v); return [x, ground(x, z) + 0.012, z]; }; k.quad('pave', q(u - w / 2, a), q(u + w / 2, a), q(u + w / 2, b), q(u - w / 2, b), col, [0, 1, 0]); } };
  for (const [u, w] of [[-8.1, 0.38], [-4.6, 0.38], [4.9, 0.3], [8.5, 0.3], [17.9, 0.34], [21.4, 0.3], [24.2, 0.68], [30.8, 0.34], [34.3, 0.34]]) strip(u, w, -9.3, edge(u) + 0.3, C.band);
  for (const u of [-29.9, -20.7, -17.2, 4.9, 8.5, 17.9, 21.4, 30.8, 34.3]) strip(u, 0.2, u < 15 ? -20.1 : -18.2, u < -17 ? -16.35 : u > 11 && u < 27 ? -15.8 : -15.25, mul(C.band, 0.8));
  strip(35.5, 0.12, -9.3, -14.6, C.rust);
}

/** k: a kit of the shore layer; near: with joints, feet, steps, uneven plants and bands; ground: height of the ground at (x, z). */
export function buildMontbenon(k, near, ground) {
  slab(k, near); for (const b of MB.beams) beam(k, b, near); walls(k, near); steps(k, near); bank(k, near, ground);
  k.jets = jets();
  return k;
}
export const FILM = depth();

// The street side of the Château d'Ouchy (report 121), Node-safe: what the federal 3D model does not show and the facet-based plan of
// pipeline/hero-ouchy cannot say. Drawn after photos of 2014 and February 2026, set on the laser of 2025:
//   - the entrance between the two houses: portal with its stepped arch, glass doors and canopy, the hotel's name, triple arched windows,
//     the two small doors, balustrade of the terrace on top;
//   - the stone gable of the north-west house between its two chimneys; rain pipes.
// Owner: hero-ouchy agent. chateauColliders() is read by pipeline/hero-ouchy/build.mjs.
import { frame, rgb, subtractRects, hash } from './geom.js';
import { strokes, strokeQuad, textWidth } from '../../core/letters.js';

/** Measures. The entrance runs from `a` (east, at the north-east house) to `b`; positions along it are metres from the middle of the portal, west positive. */
export const LINK = {
  a: [-501.8, 801.1], b: [-514.7, 799.6], mid: 6.35, ground: 374.6, wall: 0.25, front: 0.7, terrace: 378.62,
  half: 2.5,                             // half the width of the portal
  arch: [[1.55, 2.95], [1.47, 3.04], [1.47, 3.14], [1.35, 3.2], [1.33, 3.34], [1.2, 3.42], [1.17, 3.55], [1.05, 3.64], [0.12, 3.66], [0, 3.74]], // right half: [from the middle, above the ground]
  glass: 0.02,                           // the glass doors stand this far before the plane of the surveyed wall
};
/** The gable of the north-west house: its front from `a` (east) to `b`, middle, half width, shoulders and tip. */
export const GABLE = { a: [-514.6, 799.0], b: [-524.8, 797.9], u: 5.07, hw: 1.62, eave: 381.99, shoulder: 383.0, tip: 385.4 };

const along = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L; return { L, tx, tz }; };
/** Frame of a front seen from the street (from east to west): F(metres to the right, height, outward). */
export function frontFrame({ a, b, mid = 0 }) {
  const { L, tx, tz } = along(a, b), nx = -tz, nz = tx;       // outward: north
  return { L, N: [nx, 0, nz], T: [tx, 0, tz], F: frame([a[0] + tx * mid, 0, a[1] + tz * mid], tx, tz, nx, nz) };
}

const K = { door: rgb('#8a5a2c'), doorIron: rgb('#3f4449'), metal: rgb('#2c2a2b'), relief: rgb('#6f6046'), letter: rgb('#ded7c8'), plaque: rgb('#cfc7b2'), steel: rgb('#9a9c9e'), pot: rgb('#26282b'),
  pane: rgb('#20262b', 0.5), shade: rgb('#6f6b64'), pipe: rgb('#84878a'), box: rgb('#3c5426'), grass: rgb('#7f8a4c') };

/** Generator: the street side; `H` = shared pieces of build.js { STONE, ROOF, PAT, C, wall, trim, planeY }. */
export function* chateauStreet(B, b, near, H) {
  yield* entrance(B, near, H);
  yield* gable(B, b, near, H);
  if (near) pipes(B);
}

function* entrance(B, near, { STONE, wall, trim }) {
  const { F: F0, N, T, L } = frontFrame(LINK), G = LINK.ground, F = (a, y, c) => F0(a, G + y, c), W = LINK.wall, P = LINK.front;
  const uvw = (p) => [p[0] * T[0] + p[2] * T[2], p[1]];
  const ash = () => { B.set('stone', wall, STONE.ashlar); B.uvf = uvw; }, dressed = (col = trim) => { B.uvf = null; B.set('stone', col, STONE.trim); }, paint = (c) => { B.uvf = null; B.set('paint', c, 0); }, glass = (c = K.pane) => { B.uvf = null; B.set('glass', c, 0); };
  const plate = (a0, a1, y0, y1, c, holes = []) => { for (const q of subtractRects([[a0, y0], [a1, y0], [a1, y1], [a0, y1]], holes)) B.poly(q.map(([a, y]) => F(a, y, c)), N); };
  const pane = (a0, a1, y0, y1, c) => B.quad(F(a0, y0, c), F(a1, y0, c), F(a1, y1, c), F(a0, y1, c), N);
  const box = (a0, a1, y0, y1, c0, c1, skip = ['c0', 'b0']) => B.box(F, a0, a1, y0, y1, c0, c1, skip);
  const E0 = -LINK.mid - 0.1, E1 = L - LINK.mid + 0.1, H = LINK.half, top = LINK.terrace - G;   // the wall ends in the walls of the two houses

  // ---- wall on both sides of the portal, with its openings
  const r = 0.26, seg = near ? 8 : 4, arches = [2.98, 3.69, 4.4], doorW = 0.47, doorH = 2.18, doorAt = [-5.8, 5.88];
  const holes = [];
  for (const s of [-1, 1]) {
    for (const a of arches) holes.push([s * a - r, s * a + r, 1.2, 2.66]);
    const d = doorAt[s < 0 ? 0 : 1]; holes.push([d - doorW, d + doorW, -0.7, doorH]);
  }
  ash();
  plate(E0, -H + 0.05, -0.7, top, W, near ? holes : []); plate(H - 0.05, E1, -0.7, top, W, near ? holes : []);
  const half = (a, y, rad, c, n = seg) => Array.from({ length: n + 1 }, (_, i) => { const t = Math.PI * (1 - i / n); return [a + rad * Math.cos(t), y + rad * Math.sin(t), c]; });
  for (const s of [-1, 1]) {
    for (const a0 of arches) {
      const a = s * a0, arc = half(a, 2.4, r, W), back = near ? W - 0.22 : W + 0.02;
      glass(); B.poly([F(a - r, 1.2, back), F(a + r, 1.2, back), ...arc.slice().reverse().map(([x, y]) => F(x, y, back))], N);
      if (!near) continue;
      ash(); // spandrels
      for (let i = 0; i < arc.length - 1; i++) B.tri(F(a + (i < seg / 2 ? -r : r), 2.66, W), F(...arc[i]), F(...arc[i + 1]), N);
      dressed();
      for (let i = 0; i < arc.length - 1; i++) {
        const [p, q] = [arc[i], arc[i + 1]], m = [a - (p[0] + q[0]) / 2, 2.4 - (p[1] + q[1]) / 2];
        B.quad(F(p[0], p[1], W), F(q[0], q[1], W), F(q[0], q[1], back), F(p[0], p[1], back), [T[0] * m[0], m[1], T[2] * m[0]]);
        const o = half(a, 2.4, r + 0.1, W + 0.05), o2 = [o[i], o[i + 1]]; // moulding round the arch
        B.quad(F(p[0], p[1], W + 0.05), F(q[0], q[1], W + 0.05), F(...o2[1]), F(...o2[0]), N);
        B.quad(F(o2[0][0], o2[0][1], W), F(o2[1][0], o2[1][1], W), F(...o2[1]), F(...o2[0]), [-T[0] * m[0], -m[1], -T[2] * m[0]]);
      }
      B.box(F, a - r, a - r + 0.02, 1.2, 2.4, back, W, ['c0', 'a0', 'b0', 'b1']); B.box(F, a + r - 0.02, a + r, 1.2, 2.4, back, W, ['c0', 'a1', 'b0', 'b1']);
      paint(K.metal); box(a - 0.02, a + 0.02, 1.2, 2.64, back, back + 0.03, ['c0', 'b0', 'b1']);
    }
    const m = s * arches[1];
    dressed();
    for (const k of near ? [-1.5, -0.5, 0.5, 1.5] : []) { // colonnettes between and beside the arches
      const a = m + k * 0.71, p = F(a, 0, W + 0.05);
      B.cyl(p[0], p[2], G + 1.3, G + 2.3, 0.075, 0.075, 8); box(a - 0.1, a + 0.1, 1.2, 1.3, W - 0.05, W + 0.15); box(a - 0.11, a + 0.11, 2.3, 2.42, W - 0.05, W + 0.15, ['c0']);
    }
    box(m - 1.2, m + 1.2, 1.06, 1.2, W, W + 0.16, ['c0']); // sill
    // small round-headed door
    const d = doorAt[s < 0 ? 0 : 1], bw = doorW + 0.14, dc = near ? W - 0.18 : W + 0.02;
    dressed(K.shade); box(d - bw, d + bw, -0.7, 0.1, W - 0.2, W + 0.1); // threshold
    dressed(); box(d - bw, d - doorW, 0, doorH, W - 0.18, W + 0.05); box(d + doorW, d + bw, 0, doorH, W - 0.18, W + 0.05); box(d - bw, d + bw, doorH, doorH + 0.2, W - 0.18, W + 0.06, ['c0']);
    if (near) for (const e of [-1, 1]) { const q = [[doorW, doorH], [doorW, doorH - 0.24], [doorW - 0.09, doorH - 0.08], [doorW - 0.24, doorH]].map(([a, y]) => F(d + e * a, y, W + 0.045)); B.poly(q, N); } // rounded shoulders
    paint(K.door); pane(d - doorW, d + doorW, 0.3, doorH, dc); paint(K.doorIron); pane(d - doorW, d + doorW, 0.1, 0.3, dc);
    if (near) {
      paint(K.metal); for (let k = 1; k < 6; k++) { const a = d - doorW + (2 * doorW * k) / 6; pane(a - 0.006, a + 0.006, 0.3, doorH, dc + 0.004); }
      for (const y of [0.42, 1.78]) { pane(d - doorW, d + doorW * 0.75, y, y + 0.05, dc + 0.008); for (const e of [-1, 1]) for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI, u = ((i + 1) / 6) * Math.PI, c = (v) => [d + s * 0.18 + 0.2 * Math.cos(v), y + 0.025 + e * 0.2 * Math.sin(v)]; const [p, q] = [c(t), c(u)]; B.quad(F(p[0] - 0.015, p[1], dc + 0.008), F(p[0] + 0.015, p[1], dc + 0.008), F(q[0] + 0.015, q[1], dc + 0.008), F(q[0] - 0.015, q[1], dc + 0.008), N); } }
    }
    // pillars with round heads, balustrade between them
    dressed();
    for (const [a, w, y0] of [[s * 5.1, 0.27, -0.7], [s < 0 ? -6.28 : 6.5, 0.2, 2.9]]) {
      box(a - w, a + w, y0, 4.1, W - 0.35, W + 0.16, ['b0']);
      const hd = half(a, 4.1, w, W + 0.16, near ? 8 : 4); B.poly(hd.map((p) => F(...p)).reverse(), N);
      for (let i = 0; i < hd.length - 1; i++) B.quad(F(...hd[i]), F(...hd[i + 1]), F(hd[i + 1][0], hd[i + 1][1], W - 0.35), F(hd[i][0], hd[i][1], W - 0.35), [0, 1, 0]);
    }
    for (const [a0, a1, n] of [[H, 4.83, 6], [5.37, 6.28, 3]]) {
      const [p, q] = s < 0 ? [-a1, -a0] : [a0, a1];
      box(p, q, 2.95, 3.17, W - 0.3, W + 0.18, ['c0']); box(p, q, 4.0, 4.13, W - 0.32, W + 0.18, []); // foot and rail
      const st = (q - p) / n, hl = Array.from({ length: n }, (_, k) => { const a = p + (k + 0.5) * st; return [a - 0.1, a + 0.1, 3.3, 3.84]; });
      plate(p, q, 3.17, 4.0, W + 0.1, near ? hl : []);
      if (!near) { dressed(K.shade); for (const h of hl) pane(...h, W + 0.12); dressed(); continue; }
      dressed(K.shade); pane(p, q, 3.17, 4.0, W - 0.08); dressed();
      for (const [h0, h1, y0, y1] of hl) {
        const c = (h0 + h1) / 2; for (const e of [-1, 1]) B.poly([[0.1, 0], [0.1, -0.1], [0.07, -0.03], [0, 0]].map(([a, y]) => F(c + e * a, y1 + y, W + 0.099)), N); // round heads
        B.quad(F(h0, y0, W + 0.1), F(h0, y0, W - 0.08), F(h0, y1, W - 0.08), F(h0, y1, W + 0.1), T); B.quad(F(h1, y0, W + 0.1), F(h1, y0, W - 0.08), F(h1, y1, W - 0.08), F(h1, y1, W + 0.1), [-T[0], 0, -T[2]]);
      }
      B.quad(F(p, 3.17, W - 0.32), F(q, 3.17, W - 0.32), F(q, 4.0, W - 0.32), F(p, 4.0, W - 0.32), [-N[0], 0, -N[2]]);
    }
    yield;
  }

  // ---- portal
  const A = LINK.arch, wTop = 4.38, w = A[0][0], prof = [...A.map(([a, y]) => [-a, y]), ...A.slice(0, -1).reverse()], gc = LINK.glass;
  B.set('stone', trim, STONE.retaining); B.uvf = uvw; // large dressed blocks
  pane(-H, -w, -0.7, wTop, P); pane(w, H, -0.7, wTop, P);
  for (let i = 0; i < prof.length - 1; i++) if (prof[i + 1][0] > prof[i][0]) B.quad(F(prof[i][0], prof[i][1], P), F(prof[i + 1][0], prof[i + 1][1], P), F(prof[i + 1][0], wTop, P), F(prof[i][0], wTop, P), N);
  B.uvf = null; dressed();
  for (const s of [-1, 1]) {
    B.quad(F(s * H, -0.7, P), F(s * H, wTop, P), F(s * H, wTop, 0), F(s * H, -0.7, 0), [s * T[0], 0, s * T[2]]);
    B.quad(F(s * w, -0.7, P), F(s * w, A[0][1], P), F(s * w, A[0][1], 0), F(s * w, -0.7, 0), [-s * T[0], 0, -s * T[2]]);
    // end posts higher than the lintel, each with its sloped cap
    const p0 = Math.min(s * 1.56, s * 2.38), p1 = Math.max(s * 1.56, s * 2.38);
    box(p0, p1, wTop, 4.72, P - 0.75, P, []); box(p0 - 0.06, p1 + 0.06, 4.72, 4.8, P - 0.8, P + 0.07, []); box(p0, p1, 4.8, 4.93, P - 0.72, P - 0.05, ['b0']);
    if (near) { const q = F(s * 1.62, 0, P - 0.02); B.cyl(q[0], q[2], G - 0.1, G + 0.55, 0.23, 0.13, 10, { cap: true }); } // guard stones at the feet
  }
  for (let i = 0; i < prof.length - 1; i++) { const [p, q] = [prof[i], prof[i + 1]]; B.quad(F(p[0], p[1], P), F(q[0], q[1], P), F(q[0], q[1], 0), F(p[0], p[1], 0), [0, -1, 0]); }
  box(-1.56, 1.56, wTop, 4.5, P - 0.7, P + 0.1, []); box(-1.5, 1.5, 4.5, 4.6, P - 0.6, P, ['b0']);  // lintel cap
  B.quad(F(-H, wTop, P), F(H, wTop, P), F(H, wTop, -0.1), F(-H, wTop, -0.1), [0, 1, 0]);
  B.quad(F(-H, top - 0.1, -0.1), F(H, top - 0.1, -0.1), F(H, wTop, -0.1), F(-H, wTop, -0.1), [-N[0], 0, -N[2]]);
  box(-w, w, -0.7, 0.04, -0.1, P + 0.02, ['c0', 'a0', 'a1', 'b0']); // threshold
  // tympanum with the spread eagle as a flat relief, canopy, glass doors
  paint(K.metal); pane(-w, w, 2.6, 3.76, gc + 0.12); box(-w - 0.1, w + 0.1, 2.56, 2.7, gc, P + 0.16, ['c0']);
  if (near) {
    paint(K.relief);
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const t = -0.12 + i * 0.17, l = 0.86 - i * 0.055, c = Math.cos(t), q = Math.sin(t), k = 0.05; B.poly([[0.06, 3.02], [0.06 + c * l * 0.7 + q * k, 3.02 + q * l * 0.75 - c * k], [0.06 + c * l, 3.02 + q * l * 0.75], [0.06 + c * l * 0.7 - q * k, 3.02 + q * l * 0.75 + c * k]].map(([a, y]) => F(s * a, Math.min(y, 3.6), gc + 0.15 + i * 0.002)), N); }
    box(-0.1, 0.1, 2.85, 3.35, gc + 0.12, gc + 0.2, ['c0']); box(-0.05, 0.07, 3.35, 3.5, gc + 0.12, gc + 0.2, ['c0']); box(-0.32, 0.32, 2.8, 2.84, gc + 0.12, gc + 0.2, ['c0']);
  }
  const posts = [-w, -0.6, 0.36, w];
  for (let i = 0; i < 3; i++) { glass(); pane(posts[i], posts[i + 1], 0.04, 2.56, gc); }
  paint(K.metal);
  for (const a of posts) box(Math.max(-w, a - 0.07), Math.min(w, a + 0.07), 0.04, 2.56, gc, gc + 0.08, ['c0', 'b0', 'b1']);
  box(-w, w, 0.04, 0.12, gc, gc + 0.07, ['c0', 'b0']); box(-w, w, 2.44, 2.56, gc, gc + 0.07, ['c0', 'b1']);
  if (near) {
    paint(K.steel); box(0.22, 0.26, 0.15, 2.4, gc + 0.1, gc + 0.14, []);
    paint(K.plaque); for (const s of [-1, 1]) box(s * 2.0 - 0.18, s * 2.0 + 0.18, 1.2, 1.56, P, P + 0.03, ['c0']);
    paint(K.metal); box(-2.13, -1.87, 1.66, 1.87, P, P + 0.03, ['c0']); box(1.86, 2.14, 0.94, 1.1, P, P + 0.03, ['c0']);
    paint(rgb('#a53427')); box(1.92, 2.08, 1.66, 1.88, P, P + 0.03, ['c0']);
    yield;
    // the name of the house: raised letters of pale metal
    paint(K.letter);
    const name = "HOTEL CHATEAU D'OUCHY", h = Math.min(0.27, 4.4 / textWidth(name, 1));
    for (const l of strokes(name, h)) B.poly(strokeQuad(l, h * 0.17).map(([a, y]) => F(a, 3.95 + y, P + 0.035)), N);
    // clipped box trees in dark tubs on both sides
    for (const s of [-1, 1]) {
      const p = F(s * 2.82, 0, P - 0.02); paint(K.pot); B.cyl(p[0], p[2], G + 0.02, G + 0.48, 0.16, 0.24, 10, { cap: true });
      B.set('stone', K.box, STONE.ivy);
      for (const [y, rad] of [[0.68, 0.2], [1.12, 0.17], [1.58, 0.15]]) for (let i = 0; i < 4; i++) { const t0 = -Math.PI / 2 + (i / 4) * Math.PI, t1 = t0 + Math.PI / 4; B.cyl(p[0], p[2], G + y + rad * Math.sin(t0), G + y + rad * Math.sin(t1), Math.max(0.001, rad * Math.cos(t0)), Math.max(0.001, rad * Math.cos(t1)), 8); }
      paint(K.door); B.cyl(p[0], p[2], G + 0.48, G + 1.5, 0.018, 0.015, 5);
    }
  }
  B.uvf = null;
  if (near) for (let i = 0; i < 90; i++) { // grass of the planted roof, looking over the balustrade
    const a = (i % 2 ? 1 : -1) * (H + 0.1 + 3.9 * hash(i, 1)), c = W - 0.45 - 0.5 * hash(i, 2), s = 0.16 + 0.2 * hash(i, 3), y = top - 0.05 + s * 0.8, p0 = F(a - s, 0, c);
    B.set('stone', K.grass.map((v) => v * (0.75 + 0.5 * hash(i, 4))), STONE.ivy, 1);
    B.uvf = (p) => [((p[0] - p0[0]) * T[0] + (p[2] - p0[2]) * T[2]) / (2 * s), (p[1] - (G + y - s)) / (2 * s)];
    B.quad(F(a - s, y - s, c), F(a + s, y - s, c), F(a + s, y + s, c + 0.04), F(a - s, y + s, c + 0.04), N);
  }
  B.uvf = null;
  yield;
}

function* gable(B, b, near, { STONE, ROOF, PAT, C, wall, trim, planeY }) {
  const g = GABLE, { F: F0, N, T } = frontFrame(g), F = (a, y, c) => F0(g.u + a, y, c), hw = g.hw, sh = g.shoulder, tip = g.tip, uvw = (p) => [p[0] * T[0] + p[2] * T[2], p[1]];
  const wy = [381.98, 383.02], ws = [[-0.42, 0.16], [0.42, 0.16]]; // coupled lights
  // front, flush with the wall under it: up to the shoulders, then the two rakes
  B.set('stone', wall, STONE.ashlar); B.uvf = uvw;
  const o = 0.02, holes = near ? ws.map(([a]) => [a - 0.19, a + 0.19, ...wy]) : [];
  const slope = (tip - sh) / hw, parts = [[[-hw, g.eave - 0.6], [hw, g.eave - 0.6], [hw, sh], [-hw, sh]], [[-hw, sh], [hw, sh], [0, tip]]];
  for (const pc of parts) for (const q of subtractRects(pc, holes)) B.poly(q.map(([a, y]) => F(a, y, o)), N);
  // depth of the roof behind it: where the main slope reaches a height
  const p0 = F(0, 0, 0), p1 = F(0, 0, -1), pi = b.planes.map((p, i) => [p, i]).filter(([p]) => p.kind === 'tile' && p.slope > 40 && p.slope < 50 && p.yE < 382 && p.fall[0] * N[0] + p.fall[1] * N[2] > 0.95)[0]?.[1];
  const y0 = pi === undefined ? 381.6 : planeY(pi, p0[0], p0[2]), rise = pi === undefined ? 1.03 : planeY(pi, p1[0], p1[2]) - y0, back = (y) => -Math.max(0.3, (y - y0) / rise);
  for (const s of [-1, 1]) B.poly([F(s * hw, y0 - 0.2, o), F(s * hw, sh, o), F(s * hw, sh, back(sh)), F(s * hw, y0 - 0.2, -0.05)], [s * T[0], 0, s * T[2]]);
  B.uvf = null;
  // its own small roof, behind the rakes
  B.set('roof', C.tile, ROOF.tile, PAT.plain);
  const sl = Math.hypot(hw, tip - sh);
  for (const s of [-1, 1]) {
    B.uvf = (p) => { const a = Math.abs((p[0] - p0[0]) * T[0] + (p[2] - p0[2]) * T[2]); return [p[0] * N[0] + p[2] * N[2], sl * (1 - a / hw)]; };
    B.poly([F(s * hw, sh - 0.06, -0.15), F(0, tip - 0.06, -0.15), F(0, tip - 0.06, back(tip) - 0.1), F(s * hw, sh - 0.06, back(sh) - 0.1)], [s * T[0], 0.6, s * T[2]]);
  }
  B.uvf = null;
  // copings, kneelers at the shoulders, knob on the tip
  B.set('stone', trim, STONE.trim);
  for (const s of [-1, 1]) {
    const q = [[s * (hw + 0.1), sh - 0.05], [0, tip + 0.02], [0, tip + 0.2], [s * (hw + 0.1), sh + 0.14]];
    B.poly(q.map(([a, y]) => F(a, y, o + 0.1)), N);
    B.quad(F(q[2][0], q[2][1], o + 0.1), F(q[3][0], q[3][1], o + 0.1), F(q[3][0], q[3][1], -0.3), F(q[2][0], q[2][1], -0.3), [s * slope * T[0], 1, s * slope * T[2]]);
    B.quad(F(q[0][0], q[0][1], o + 0.1), F(q[1][0], q[1][1], o + 0.1), F(q[1][0], q[1][1], o), F(q[0][0], q[0][1], o), [-s * T[0], -1, -s * T[2]]);
    for (const [y, w] of [[sh - 0.16, 0.34], [sh - 0.36, 0.22], [sh - 0.54, 0.12]]) B.box(F, Math.min(s * (hw - 0.02), s * (hw + w)), Math.max(s * (hw - 0.02), s * (hw + w)), y, y + 0.2, -0.28, o + 0.1);
  }
  B.box(F, -0.1, 0.1, tip + 0.1, tip + 0.42, -0.16, o + 0.08);
  yield;
  // window: two lights with a stone post, label over them
  for (const [a] of ws) {
    const c = near ? o - 0.22 : o + 0.02;
    B.set('glass', K.pane, 0); B.quad(F(a - 0.19, wy[0], c), F(a + 0.19, wy[0], c), F(a + 0.19, wy[1], c), F(a - 0.19, wy[1], c), N);
    if (!near) continue;
    B.set('stone', trim, STONE.trim);
    B.quad(F(a - 0.19, wy[0], o), F(a - 0.19, wy[0], c), F(a - 0.19, wy[1], c), F(a - 0.19, wy[1], o), T); B.quad(F(a + 0.19, wy[0], o), F(a + 0.19, wy[0], c), F(a + 0.19, wy[1], c), F(a + 0.19, wy[1], o), [-T[0], 0, -T[2]]);
    B.quad(F(a - 0.19, wy[1], o), F(a + 0.19, wy[1], o), F(a + 0.19, wy[1], c), F(a - 0.19, wy[1], c), [0, -1, 0]); B.quad(F(a - 0.19, wy[0], o), F(a + 0.19, wy[0], o), F(a + 0.19, wy[0], c), F(a - 0.19, wy[0], c), [0, 1, 0]);
  }
  if (near) {
    B.set('stone', trim, STONE.trim);
    for (const [a0, a1] of [[-0.77, -0.61], [-0.23, 0.23], [0.61, 0.77]]) B.box(F, a0, a1, wy[0], wy[1], o, o + 0.04, ['c0']);
    B.box(F, -0.77, 0.77, wy[1], wy[1] + 0.17, o, o + 0.04, ['c0']); B.box(F, -0.85, 0.85, wy[0] - 0.13, wy[0], o, o + 0.11, ['c0']);
    // flat relieving arches over the windows of the first floor and of the gable
    for (const [m, w, y] of [[2.585 - g.u, 0.95, 380.72], [0, 0.65, 380.72], [7.5 - g.u, 1.0, 380.72], [0, 0.6, 383.3]]) for (let i = 0; i < 9; i++) {
      const t = (v) => (v / 9 - 0.5) * 2, u0 = t(i + 0.06), u1 = t(i + 0.94), yy = (u) => y + 0.16 * (1 - u * u), out = o + 0.015;
      B.set('stone', trim.map((v) => v * (0.8 + 0.14 * hash(i, Math.round(m * 7)))), STONE.trim);
      B.quad(F(m + u0 * w, yy(u0), out), F(m + u1 * w, yy(u1), out), F(m + u1 * w * 1.08, yy(u1) + 0.24, out), F(m + u0 * w * 1.08, yy(u0) + 0.24, out), N);
    }
  }
  yield;
}

/** Rain pipes of the two houses. */
function pipes(B) {
  B.uvf = null; B.set('paint', K.pipe, 0);
  for (const [f, u, y1] of [[GABLE, 0.85, 381.6], [GABLE, 9.3, 381.6], [{ a: [-489.3, 801.9], b: [-501.8, 800.7] }, 0.7, 385.8], [{ a: [-489.3, 801.9], b: [-501.8, 800.7] }, 11.5, 385.8]]) {
    const { F } = frontFrame(f), p = F(u, 0, 0.16);
    B.cyl(p[0], p[2], 374.3, y1, 0.055, 0.055, 6); B.box(F, u - 0.1, u + 0.1, y1 - 0.18, y1, 0.02, 0.26); for (const y of [376.4, 378.2, 380.2]) B.cyl(p[0], p[2], y, y + 0.06, 0.075, 0.075, 6);
  }
}

/** What stands before the surveyed outline at the height of a rider: the portal, the wall beside it, the tubs. */
export function chateauColliders() {
  const { F, L } = frontFrame(LINK), H = LINK.half, W = LINK.wall + 0.16, P = LINK.front + 0.05, m = LINK.mid, r2 = (v) => Math.round(v * 100) / 100;
  const ring = [[-m, -0.3], [-m, W], [-3.12, W], [-3.12, P + 0.22], [-H + 0.1, P + 0.22], [-H + 0.1, P], [H - 0.1, P], [H - 0.1, P + 0.22], [3.12, P + 0.22], [3.12, W], [L - m, W], [L - m, -0.3]].flatMap(([a, c]) => { const p = F(a, 0, c); return [r2(p[0]), r2(p[2])]; });
  return [{ ring, yMax: LINK.terrace + 0.8 }];
}

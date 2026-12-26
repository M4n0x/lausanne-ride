// The south entrance of the station and the building site beside it, drawn (w19). Shapes: plan.js. Pure geometry; surfaces and shaders are those of the
// arch of the Avenue d'Ouchy (underpass/mesh.js). Owner: simplon.
import { Kit, CONCRETE, RUBBLE, ASHLAR, PLAIN, LAMP, GLASS, MESH } from '../underpass/mesh.js';
import { FACE, TOP, ENTRY, RAIL, ARCHES, FENCES, QUAY, BOXES, KIOSK, GANGWAY, line, corners } from './plan.js';

const PALE = [0.47, 0.46, 0.43], GREY = [0.36, 0.36, 0.34], STEEL = [0.2, 0.215, 0.22], PANEL = [0.66, 0.68, 0.68], STONE = [0.31, 0.29, 0.245], WHITE = [0.68, 0.68, 0.66], DARK = [0.05, 0.05, 0.05], RED = [0.45, 0.03, 0.03], WOOD = [0.2, 0.13, 0.075], WINDOW = [0.055, 0.07, 0.08];
const mul = (c, k) => c.map((v) => v * k), rnd = (k) => { const v = Math.sin(k * 91.7 + 1.3) * 43758.5453; return v - Math.floor(v); };

/** → { solid, clear: Kit, signs: [{ P: 4 corners from the lower left as read, n, r: row of the sign board (index.js) }] } */
export function buildSimplon(ground = () => ENTRY.floor) {
  const s = new Kit(), clear = new Kit(), signs = [];
  // a box from a to b on plan [x, z], w wide across them, its lower and upper side at y0, y1 (at b: y2, y3)
  const bar = (a, b, w, y0, y1, c, m = PLAIN, y2 = y0, y3 = y1, kit = s) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l, p = (e, o, y) => [(e ? b : a)[0] - tz * o * w / 2, y, (e ? b : a)[1] + tx * o * w / 2];
    const U = [[0, 0], [l, 0], [l, y1 - y0], [0, y1 - y0]], W = [[0, 0], [l, 0], [l, w], [0, w]], E = [[0, 0], [w, 0], [w, y1 - y0], [0, y1 - y0]];
    for (const o of [-1, 1]) kit.quad([p(0, o, y0), p(1, o, y2), p(1, o, y3), p(0, o, y1)], [-tz * o, 0, tx * o], c, m, U);
    kit.quad([p(0, -1, y1), p(1, -1, y3), p(1, 1, y3), p(0, 1, y1)], [0, 1, 0], c, m, W); kit.quad([p(0, -1, y0), p(1, -1, y2), p(1, 1, y2), p(0, 1, y0)], [0, -1, 0], c, m, W);
    kit.quad([p(0, -1, y0), p(0, 1, y0), p(0, 1, y1), p(0, -1, y1)], [-tx, 0, -tz], c, m, E); kit.quad([p(1, -1, y2), p(1, 1, y2), p(1, 1, y3), p(1, -1, y3)], [tx, 0, tz], c, m, E);
  };
  const post = ([x, z], r, y0, y1, c) => bar([x - r, z], [x + r, z], 2 * r, y0, y1, c);
  // a plate o m in front of the face, from s0 to s1 along it, following its bends
  const plate = (s0, s1, y0, y1, o, c, m = PLAIN) => {
    const K = [s0, ...FACE.S.filter((v) => v > s0 + 0.05 && v < s1 - 0.05), s1];
    for (let k = 0; k + 1 < K.length; k++) { const [a, b] = [K[k] + 1e-4, K[k + 1] - 1e-4], A = FACE.at(a, o), B = FACE.at(b, o), [tx, tz] = FACE.dir((a + b) / 2);
      s.quad([[A[0], y0, A[1]], [B[0], y0, B[1]], [B[0], y1, B[1]], [A[0], y1, A[1]]], [-tz, 0, tx], c, m, [[a, y0], [b, y0], [b, y1], [a, y1]]); }
  };
  // ---- the entrance: slab, its fascia, glass on ribs, light walls round the openings
  const e = ENTRY, A = e.from, B = e.to, n = 6;
  for (let k = 0; k < n; k++) { const a = A + ((B - A) * k) / n, b = A + ((B - A) * (k + 1)) / n; bar(FACE.at(a, e.deep / 2 - 0.1), FACE.at(b, e.deep / 2 - 0.1), e.deep + 0.2, e.slab[0], TOP - 0.02, PALE, CONCRETE); bar(FACE.at(a, e.deep - 0.1), FACE.at(b, e.deep - 0.1), 0.2, e.slab[0] - 0.25, e.slab[1], PALE, CONCRETE); }
  const g = e.glass;
  for (let k = 0; k <= g.bays; k++) {
    const v = A + 0.15 + ((B - A - 0.3) * k) / g.bays, p = FACE.at(v, g.in), q = FACE.at(v, g.out);
    bar(p, q, 0.08, g.y0 - 0.2, g.y0 - 0.03, STEEL, PLAIN, g.y1 - 0.12, g.y1 - 0.03); bar(FACE.at(v, g.in + 0.04), FACE.at(v, g.in - 0.04), 0.08, g.y0 - 0.2, e.slab[0], STEEL);
    if (k === g.bays) continue;
    const w = v + (B - A - 0.3) / g.bays, [a, b, c, d] = [p, FACE.at(w, g.in), FACE.at(w, g.out), q];
    clear.quad([[a[0], g.y0, a[1]], [b[0], g.y0, b[1]], [c[0], g.y1, c[1]], [d[0], g.y1, d[1]]], [0, 1, 0], [0.42, 0.52, 0.55], GLASS, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    bar(d, c, 0.06, g.y1 - 0.12, g.y1 + 0.02, STEEL); bar(a, b, 0.06, g.y0 - 0.12, g.y0 + 0.02, STEEL);
    const L0 = FACE.at(v + 0.35, 1.0), L1 = FACE.at(w - 0.35, 1.0); bar(L0, L1, 0.14, e.slab[0] - 0.09, e.slab[0] - 0.02, WHITE); s.quad([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const q0 = i < 0 ? L0 : L1, [tx, tz] = FACE.dir(v); return [q0[0] - tz * j * 0.05, e.slab[0] - 0.095, q0[1] + tx * j * 0.05]; }), [0, -1, 0], [1, 1, 1], LAMP, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
  const M = e.mouths.map((m) => [m.s - m.w / 2 - 0.18, m.s + m.w / 2 + 0.18]), lo = A + 0.7, hi = B - 0.2, cut = [[lo, M[0][0]], [M[0][1], M[1][0]], [M[1][1], hi]];
  for (const [a, b] of cut) if (b - a > 0.05) for (let v = a; v < b - 0.02; v += 1.2) plate(v, Math.min(b, v + 1.185), e.floor - 0.1, e.head, 0.035, PANEL);
  for (let v = lo; v < hi - 0.02; v += 1.2) plate(v, Math.min(hi, v + 1.185), e.head, e.slab[0], 0.035, PANEL);
  // signs: over the stairs, over the way to the lift, one across under the slab, to be read from both sides
  const board = (s0, s1, y0, y1, o, r) => { const P = FACE.at(s0, o), Q = FACE.at(s1, o), [tx, tz] = FACE.dir((s0 + s1) / 2); bar(FACE.at(s0, o - 0.06), FACE.at(s1, o - 0.06), 0.11, y0, y1, STEEL); signs.push({ P: [[P[0], y0, P[1]], [Q[0], y0, Q[1]], [Q[0], y1, Q[1]], [P[0], y1, P[1]]], n: [-tz, 0, tx], r }); };
  board(e.mouths[0].s - 2.3, e.mouths[0].s + 2.3, 442.35, 443.0, 0.16, 1); board(e.mouths[1].s - 1.3, e.mouths[1].s + 1.3, 442.35, 442.72, 0.16, 2);
  { const v = A + 2.6, P = FACE.at(v, 0.35), Q = FACE.at(v, 3.15), [tx, tz] = FACE.dir(v), y0 = 444.35, y1 = 444.75; bar(P, Q, 0.12, y0, y1, STEEL);
    for (const f of [0.7, 1.7]) post(FACE.at(v, f), 0.02, y1, e.slab[0], STEEL);
    for (const o of [-1, 1]) { const [a, b] = o > 0 ? [Q, P] : [P, Q]; signs.push({ P: [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]].map(([x, y, z]) => [x + tx * o * 0.066, y, z + tz * o * 0.066]), n: [tx * o, 0, tz * o], r: 0 }); } }
  // ---- railing on the edge of the viaduct
  const railing = (L, o, h, gap, at, bars) => {
    const N = Math.round(L.L / gap); for (let k = 0; k <= N; k++) { const p = L.at((L.L * k) / N, o), y = at(p); post(p, 0.028, y - 0.05, y + h, STEEL);
      if (k < N) { const q = L.at((L.L * (k + 1)) / N, o), y2 = at(q); for (const f of bars) bar(p, q, 0.035, y + h * f - 0.035, y + h * f, STEEL, PLAIN, y2 + h * f - 0.035, y2 + h * f); } }
  };
  const west = line([...FACE.P.slice(0, FACE.S.findIndex((v) => v > A)), FACE.at(A)]), slab = line([FACE.at(A + 0.1, e.deep - 0.1), FACE.at((A + B) / 2, e.deep - 0.1), FACE.at(B - 0.1, e.deep - 0.1)]), east = line([FACE.at(B), ...FACE.P.slice(FACE.S.findIndex((v) => v > B))]);
  const bars = [1, 0.7, 0.4, 0.12];
  railing(west, -0.2, RAIL.h, 2.4, () => TOP + 0.1, bars); railing(slab, 0, RAIL.h - 0.25, 2.1, () => e.slab[1], bars); railing(east, -0.2, RAIL.h, 2.4, () => TOP + 0.1, bars);
  railing(line(QUAY), 0, 1.1, 2.5, ([x, z]) => 447.62, [1, 0.5]);
  // ---- arches: a ring of blocks round boards or a dark gate, each with a lamp between
  for (let k = 0; k < ARCHES.n; k++) {
    const c = ARCHES.from + (k + 0.5) * ARCHES.step, w = ARCHES.w / 2, y = Math.min(ground(...FACE.at(c, 0.8)), 440.6), o = 0.05, R = 7, tint = [WOOD, [0.06, 0.055, 0.05], mul(WOOD, 0.7)][Math.floor(rnd(k) * 3)];
    const pt = (v, h, d) => { const q = FACE.at(v, d); return [q[0], y + h, q[1]]; }, [tx, tz] = FACE.dir(c), N = [-tz, 0, tx], top = (v) => ARCHES.spring + (ARCHES.top - ARCHES.spring) * Math.sqrt(Math.max(0, 1 - (Math.abs(v) / w) ** 1.7));
    for (let i = 0; i < 2 * R; i++) { const a = -w + (w * i) / R, b = a + w / R, f = 0.85 + 0.3 * rnd(k * 20 + i); s.quad([pt(c + a, -0.3, o), pt(c + b - 0.012, -0.3, o), pt(c + b - 0.012, top(b), o), pt(c + a, top(a), o)], N, mul(tint, f), PLAIN, [[a, 0], [b, 0], [b, 3], [a, 3]]);
      const f2 = 0.85 + 0.4 * rnd(k * 31 + i), u = 0.32; s.quad([pt(c + a, top(a), 0.09), pt(c + b, top(b), 0.09), pt(c + b * 1.25, top(b) + u, 0.09), pt(c + a * 1.25, top(a) + u, 0.09)], N, mul(STONE, f2), ASHLAR, [[i * 3.1, 0.03], [i * 3.1 + 0.4, 0.03], [i * 3.1 + 0.4, 0.33], [i * 3.1, 0.33]]); }
    for (const d of [-1, 1]) for (let i = 0; i < 4; i++) { const h = -0.3 + (ARCHES.spring + 0.3) * i / 4, a = d * w, b = d * w * 1.25; s.quad([pt(c + Math.min(a, b), h, 0.09), pt(c + Math.max(a, b), h, 0.09), pt(c + Math.max(a, b), h + 0.49, 0.09), pt(c + Math.min(a, b), h + 0.49, 0.09)], N, mul(STONE, 0.85 + 0.4 * rnd(k * 17 + i + d)), RUBBLE, [[i * 2, h], [i * 2 + 0.3, h], [i * 2 + 0.3, h + 0.49], [i * 2, h + 0.49]]); }
  }
  // ---- fences: panels of 3.5 m, white sheets on wire mesh, a red and white board at their foot
  for (const f of FENCES) {
    const L = line(f.P), N = Math.round(L.L / 3.5);
    for (let k = 0; k < N; k++) {
      const a = L.at((L.L * k) / N), b = L.at((L.L * (k + 1)) / N), v = (L.L * (k + 0.5)) / N, ya = ground(...a), yb = ground(...b), open = f.gate && v > f.gate[0] && v < f.gate[1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
      post(a, 0.025, ya - 0.1, ya + 2.05, STEEL); bar(a, b, 0.03, ya + 2.0, ya + 2.03, STEEL, PLAIN, yb + 2.0, yb + 2.03);
      clear.quad([[a[0], ya + 0.1, a[1]], [b[0], yb + 0.1, b[1]], [b[0], yb + 2, b[1]], [a[0], ya + 2, a[1]]], [nx, 0, nz], STEEL, MESH, [[0, 0], [l, 0], [l, 1.9], [0, 1.9]]);
      if (!open) for (const o of [-1, 1]) { const t = mul(WHITE, 0.8 + 0.2 * rnd(k + 5)), d = o * 0.02; s.quad([[a[0] + nx * d, ya + 0.22, a[1] + nz * d], [b[0] + nx * d, yb + 0.22, b[1] + nz * d], [b[0] + nx * d, yb + 1.93, b[1] + nz * d], [a[0] + nx * d, ya + 1.93, a[1] + nz * d]], [nx * o, 0, nz * o], t, PLAIN, [[0, 0], [l, 0], [l, 1.7], [0, 1.7]]); }
      for (let i = 0; i < 4 && !open; i++) { const p = (q) => [a[0] + ((b[0] - a[0]) * q) / 4, a[1] + ((b[1] - a[1]) * q) / 4], y = (q) => ya + ((yb - ya) * q) / 4; bar(p(i), p(i + 1), 0.06, y(i) + 0.02, y(i) + 0.19, i % 2 ? RED : WHITE, PLAIN, y(i + 1) + 0.02, y(i + 1) + 0.19); }
    }
    const z = L.at(L.L), y = ground(...z); post(z, 0.025, y - 0.1, y + 2.05, STEEL);
  }
  // ---- containers, offices, piles, the kiosk
  const side = (b, k, a0, a1, y0, y1, o, c) => { // a plate on side k (0: right of u, 1: left) from a0 to a1 along it
    const sg = k ? -1 : 1, p = (a) => [b.c[0] + b.u[0] * a - b.u[1] * sg * (b.w / 2 + o), b.c[1] + b.u[1] * a + b.u[0] * sg * (b.w / 2 + o)], P = p(a0), Q = p(a1);
    s.quad([[P[0], b.y + y0, P[1]], [Q[0], b.y + y0, Q[1]], [Q[0], b.y + y1, Q[1]], [P[0], b.y + y1, P[1]]], [-b.u[1] * sg, 0, b.u[0] * sg], c, PLAIN, [[a0, y0], [a1, y0], [a1, y1], [a0, y1]]);
  };
  const whole = (b, y0, y1, c, grow = 0) => bar([b.c[0] - b.u[0] * (b.l / 2 + grow), b.c[1] - b.u[1] * (b.l / 2 + grow)], [b.c[0] + b.u[0] * (b.l / 2 + grow), b.c[1] + b.u[1] * (b.l / 2 + grow)], b.w + 2 * grow, b.y + y0, b.y + y1, c);
  for (const b of [...BOXES, { ...KIOSK, k: 'kiosk' }]) {
    if (b.k === 'stack') { // layers of beams on battens
      const N = Math.round(b.h / 0.32), R = Math.max(2, Math.round(b.w / 0.55));
      for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const o = (j - (R - 1) / 2) * (b.w / R), q = rnd(i * 9 + j + b.l), c = q < 0.3 ? mul(WOOD, 1.7) : q < 0.7 ? [0.3, 0.13, 0.06] : GREY, h = b.l / 2 - 0.5 * rnd(i + j * 7), at = (d) => [b.c[0] + b.u[0] * d - b.u[1] * o, b.c[1] + b.u[1] * d + b.u[0] * o]; if (i === N - 1 && q > 0.6) continue; bar(at(-h), at(h), (b.w / R) * 0.86, b.y + i * 0.32 + 0.06, b.y + i * 0.32 + 0.32, c); }
      continue;
    }
    whole(b, -0.15, b.h, b.tint); whole(b, b.h - 0.12, b.h + 0.03, mul(b.tint, 0.75), 0.03);
    if (b.k === 'office') { const N = Math.max(2, Math.round(b.l / 2.6)); for (const k of [0, 1]) for (let i = 0; i < N; i++) { const m = -b.l / 2 + ((i + 0.5) * b.l) / N; if (k === 0 && i === 1) { side(b, k, m - 0.48, m + 0.48, 0.05, 2.12, 0.012, GREY); continue; } side(b, k, m - 0.72, m + 0.72, 0.95, 2.15, 0.01, WHITE); side(b, k, m - 0.64, m + 0.64, 1.03, 2.07, 0.02, WINDOW); } }
    else { const N = Math.round(b.l / 0.3); for (const k of [0, 1]) for (let i = 1; i < N; i++) { const m = -b.l / 2 + (i * b.l) / N; side(b, k, m - 0.06, m + 0.06, 0.12, b.h - 0.16, 0.012, mul(b.tint, 0.72)); } }  // the folds of the sheet
    if (b.k === 'kiosk') { side(b, 0, -2.3, 1.2, 0.95, 2.1, 0.03, WINDOW); side(b, 0, -2.4, 1.3, 0.85, 0.95, 0.25, WOOD); side(b, 0, 1.8, 2.7, 0.05, 2.1, 0.03, mul(b.tint, 1.8));
      const P = [-2.5, 1.4].map((a) => [b.c[0] + b.u[0] * a - b.u[1] * (b.w / 2 + 0.6), b.c[1] + b.u[1] * a + b.u[0] * (b.w / 2 + 0.6)]); bar(P[0], P[1], 1.2, b.y + 2.15, b.y + 2.2, WHITE);
      const o = b.w / 2 + 0.05, q = (a) => [b.c[0] + b.u[0] * a - b.u[1] * o, b.c[1] + b.u[1] * a + b.u[0] * o], [a, c] = [q(-2.4), q(1.3)]; signs.push({ P: [[a[0], b.y + 2.21, a[1]], [c[0], b.y + 2.21, c[1]], [c[0], b.y + 2.49, c[1]], [a[0], b.y + 2.49, a[1]]], n: [-b.u[1], 0, b.u[0]], r: 3 }); }
  }
  // ---- the gangway of the cables over the ledge
  const G = line(GANGWAY.P), N = Math.round(G.L / 3);
  for (let k = 0; k < N; k++) {
    const a = G.at((G.L * k) / N), b = G.at((G.L * (k + 1)) / N); bar(a, b, GANGWAY.w, GANGWAY.y - 0.08, GANGWAY.y, PALE); bar(a, b, 0.35, GANGWAY.y, GANGWAY.y + 0.16, WHITE);
    for (const o of [-0.85, 0.85]) post(G.at((G.L * (k + 0.5)) / N, o), 0.05, GANGWAY.foot - 0.1, GANGWAY.y - 0.08, STEEL);
  }
  return { solid: s, clear, signs };
}

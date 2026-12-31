// Subways, drawn (w19). Two meshes per subway: the inside, whose light is baked into its colours (lamps in a row on the ceiling, daylight at the
// mouths; no sun, no shadow pass), and what stands outside (floor in front of a mouth, the wall over an opening). Under the station a third one: lit pictures, numbers, boards
// (station.js). Pure geometry. Owner: subways.
import { wallsOf, lampsOf, apronOf, mouthAt } from './layout.js';
import { POSTERS, sheets } from './posters.js';
import { fittingsOf, mouthOf, pictureAt } from './station.js';

// what a surface is made of: attribute `m` = [kind, m along it, m up or across]
export const TILE = 0, CONCRETE = 1, FLOOR = 2, LAMP = 3, STEEL = 4, DRAIN = 5, UPRIGHT = 6, GRANITE = 7, SLATS = 8, SHEETS = 9;
const LOOK = {
  tiles: { wall: TILE, tint: [0.62, 0.63, 0.6], ceil: [0.5, 0.5, 0.48], floor: [0.27, 0.27, 0.27] },
  concrete: { wall: CONCRETE, tint: [0.44, 0.43, 0.41], ceil: [0.4, 0.4, 0.38], floor: [0.23, 0.23, 0.23] },
  // under the station (photo of 2020): white tiles that stand upright over a foot of rough granite, white slats across the ceiling, slabs of grey granite; the arms clad with dark sheets
  station: { wall: UPRIGHT, tint: [0.68, 0.68, 0.65], ceil: [0.58, 0.58, 0.56], floor: [0.33, 0.33, 0.32], under: SLATS, tread: GRANITE, foot: 0.36, stone: [0.4, 0.39, 0.36], arm: [0.15, 0.15, 0.155] },
};
const BASE = 0.13, DAY = 0.95, FALL = 3.4, GLOW = 0.42;       // light: everywhere, at a mouth, m over which that fades, right under a lamp
// … next to the daylight of the street: a passage is far darker (seen from outside its mouth was a pure white panel). Inside, the exposure
// meter gets used to it (src/render/settings.js)
const SHARE = 0.12;
const SEAM = 0.015, SILL = 0.35;                                // m: a mouth's sleeve: how far below the floor and out of the wall, how far its floor reaches out
const LAMP_W = 0.14, LAMP_L = 1.15, SLAB = 0.22, RAIL = 0.9, STRIP = 1.4;  // m; STRIP: no strip of a floor or ceiling is wider (its light lies in the corners)
const RED = [0.5, 0.045, 0.022], BLACK = [0.02, 0.02, 0.022], TRAY = [0.075, 0.075, 0.075], SHINE = 0.42;      // SHINE: how bright a lit picture is

class Kit {
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.mat = []; this.idx = []; }
  v(x, y, z, n, c, m, a, b) { this.pos.push(x, y, z); this.nrm.push(...n); this.col.push(...c); this.mat.push(m, a, b); return this.pos.length / 3 - 1; }
  /** corners round the face; `n` decides which side is the front */
  quad(P, n, C, m, U) {
    const [a, b, c] = P, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const front = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] >= 0;
    const i = P.map((p, k) => this.v(p[0], p[1], p[2], n, C[k], m, U[k][0], U[k][1]));
    if (front) this.idx.push(i[0], i[1], i[2], i[0], i[2], i[3]); else this.idx.push(i[0], i[2], i[1], i[0], i[3], i[2]);
  }
}

/** Light at a point of the subway: 0..about 1.5 times SHARE. feet: strips of light at the foot of a wall [x, z, y], weaker than a lamp. */
function lightOf(s, lamps, feet = []) {
  return (x, y, z) => {
    let day = 0, glow = 0;
    for (const m of s.mouths) if (m.k !== 'side' || m.top) day += Math.exp(-Math.hypot(x - m.x, z - m.z, 0.5 * (y - m.y)) / FALL);
    for (const l of lamps) { const d2 = (x - l.x) ** 2 + (z - l.z) ** 2 + (y - l.y + 0.1) ** 2; if (d2 < 400) glow += 1 / (1 + 0.55 * d2); }
    for (const f of feet) glow += 0.16 / (0.25 + (x - f[0]) ** 2 + (z - f[1]) ** 2 + (y - f[2]) ** 2);
    return SHARE * (BASE + DAY * Math.min(1, day) + GLOW * Math.min(1.1, glow));
  };
}

/** Level strips and pieces of a line's floor: [{ s0, s1, y0, y1 }], steps as treads */
function floorOf(l) {
  const out = [];
  for (let k = 0; k + 3 < l.y.length; k += 2) {
    const s0 = l.y[k], y0 = l.y[k + 1], s1 = Math.min(l.L, l.y[k + 2]), y1 = l.y[k + 3], n = l.n[k / 2] ?? 0;
    if (n) for (let i = 0; i < n; i++) { const y = y0 + ((y1 - y0) * (y1 > y0 ? i + 1 : i)) / n; out.push({ s0: s0 + ((s1 - s0) * i) / n, s1: s0 + ((s1 - s0) * (i + 1)) / n, y0: y, y1: y, step: true }); }
    else { const m = Math.max(1, Math.ceil((s1 - s0) / 1)); for (let i = 0; i < m; i++) { const f = i / m, g = (i + 1) / m; out.push({ s0: s0 + (s1 - s0) * f, s1: s0 + (s1 - s0) * g, y0: y0 + (y1 - y0) * f, y1: y0 + (y1 - y0) * g }); } }
  }
  return out;
}

/** What hangs on the walls and under the ceiling of the passages under the station (station.js). */
function fitOut(s, fit, { kit, pictures, face, L }) {
  const l = s.lines[0], U = [[0, 0], [1, 0], [1, 1], [0, 1]], UP = [0, 1, 0], DOWN = [0, -1, 0];
  /** A picture between two points [x, z] of its foot, the right way round for whoever looks against n. */
  const hang = (a, b, y0, y1, n, key, bright = SHINE) => { const [p, q] = (b[0] - a[0]) * n[2] - (b[1] - a[1]) * n[0] > 0 ? [a, b] : [b, a], c = [bright, bright, bright]; pictures.quad([[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]], n, [c, c, c, c], 0, [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => pictureAt(key, x, y))); };
  /** On a wall of a line: at(m along, m off the wall) → [x, z], n into the room, y of the floor. */
  const wall = (o, side) => ({ at: (m, d) => { const p = o.at(m, side * (o.half - d), {}); return [p.x, p.z]; }, n: (m) => { const p = o.at(m, 0, {}); return [p.tz * side, 0, -p.tx * side]; }, y: (m) => o.height(m) });
  /** A box on a wall, from its face to d m off it; the pieces of its long sides are as long as the light needs. */
  const block = (w, a, b, y0, y1, d, c, kind = STEEL) => {
    const n = Math.max(1, Math.round((b - a) / 1.2)), P = (m, o, y) => { const [x, z] = w.at(m, o); return [x, w.y(m) + y, z]; }, N = w.n((a + b) / 2), T = [N[2], 0, -N[0]], sign = (() => { const p = w.at(a, 0), q = w.at(b, 0); return (q[0] - p[0]) * T[0] + (q[1] - p[1]) * T[2] > 0 ? 1 : -1; })();
    for (let k = 0; k < n; k++) { const p = a + ((b - a) * k) / n, q = a + ((b - a) * (k + 1)) / n, V = [[p, y0], [q, y0], [q, y1], [p, y1]]; face(kit, V.map(([m, y]) => P(m, d, y)), N, c, kind, V); for (const [y, dir] of [[y0, DOWN], [y1, UP]]) face(kit, [P(p, 0, y), P(q, 0, y), P(q, d, y), P(p, d, y)], dir, c, kind, [[p, 0], [q, 0], [q, d], [p, d]]); }
    for (const [m, e] of [[a, -1], [b, 1]]) face(kit, [P(m, 0, y0), P(m, d, y0), P(m, d, y1), P(m, 0, y1)], T.map((v) => v * e * sign), c, kind, [[0, y0], [d, y0], [d, y1], [0, y1]]);
  };
  const plate = (w, a, b, y0, y1, d, c, kind = STEEL) => { const P = (m, y) => { const [x, z] = w.at(m, d); return [x, w.y(m) + y, z]; }; face(kit, [P(a, y0), P(b, y0), P(b, y1), P(a, y1)], w.n((a + b) / 2), c, kind, [[a, y0], [b, y0], [b, y1], [a, y1]]); };
  for (const p of fit.panels) {
    const w = wall(l, p.side), n = 6; block(w, p.s0, p.s1, 0.32, 2.12, 0.12, RED); block(w, p.s0, p.s1, -0.02, 0.13, 0.16, L.stone, GRANITE); block(w, p.s0 - 0.4, p.s1 + 0.4, 2.2, 2.31, 0.32, TRAY);
    for (let k = 0; k < n; k++) { const [a, b] = [0, 1].map((e) => p.s0 + ((p.s1 - p.s0) * (k + e)) / n), P = (m, y) => { const [x, z] = w.at(m, 0.02); return [x, w.y(m) + y, z]; }, c = [1, 1, 1]; kit.quad([P(a, 0.13), P(b, 0.13), P(b, 0.32), P(a, 0.32)], w.n(a), [c, c, c, c], LAMP, U); }
  }
  for (const b of fit.boxes) { const w = wall(s.lines[b.line], b.side), y = w.y(b.s0); block(w, b.s0 - 0.09, b.s1 + 0.09, b.y0 - 0.09, b.y1 + 0.09, b.out, BLACK); hang(w.at(b.s0, b.out + 0.012), w.at(b.s1, b.out + 0.012), y + b.y0, y + b.y1, w.n(b.s0), b.key); }
  for (const b of fit.bills) { const w = wall(l, b.side), y = w.y(b.s0); plate(w, b.s0 - 0.03, b.s1 + 0.03, b.y0 - 0.03, b.y1 + 0.03, 0.02, [0.3, 0.31, 0.32]); hang(w.at(b.s0, 0.03), w.at(b.s1, 0.03), y + b.y0, y + b.y1, w.n(b.s0), b.key, 0.1); }
  for (const g of fit.signs) { const o = s.lines[g.line], w = wall(o, g.side), y = w.y(g.s0); hang(w.at(g.s0, 0.02), w.at(g.s1, 0.02), y + g.y0, y + g.y1, w.n(g.s0), g.to, 0.2); }
  // the corners of the arms are granite; a pale rail along their walls
  for (const o of s.lines) if (o.to) for (const { side, m, line, on, s: c, away } of mouthOf(s, o)) { const d = c + away * 0.34; plate(wall(s.lines[line], on), Math.min(c, d), Math.max(c, d), 0, s.h, 0.012, L.stone ?? LOOK.station.stone, GRANITE); block(wall(o, side), 0.06, m - 0.1, 0.93, 0.98, 0.07, [0.62, 0.62, 0.6]); }
  for (const b of fit.boards) {
    const y = l.height(b.s), P = (t, m) => { const q = l.at(m, t, {}); return [q.x, q.z]; }, q = l.at(b.s, 0, {}), n = [q.tx, 0, q.tz];
    for (const e of [-1, 1]) { const m = b.s + e * 0.09, [c, d] = [P(-b.w / 2 - 0.05, m), P(b.w / 2 + 0.05, m)], N = n.map((v) => v * e); face(kit, [[c[0], y + b.y0 - 0.04, c[1]], [d[0], y + b.y0 - 0.04, d[1]], [d[0], y + b.y1, d[1]], [c[0], y + b.y1, c[1]]], N, BLACK, STEEL, U); hang(P(-b.w / 2, m + e * 0.01), P(b.w / 2, m + e * 0.01), y + b.y0, y + b.y1 - 0.025, N, 'next'); const r = P(e * (b.w / 2 + 0.05), b.s - 0.09), t = P(e * (b.w / 2 + 0.05), b.s + 0.09); face(kit, [[r[0], y + b.y0 - 0.04, r[1]], [t[0], y + b.y0 - 0.04, t[1]], [t[0], y + b.y1, t[1]], [r[0], y + b.y1, r[1]]], [-q.tz * e, 0, q.tx * e], BLACK, STEEL, U); }
    const V = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const [x, z] = P(i * (b.w / 2 + 0.05), b.s + j * 0.09); return [x, y + b.y0 - 0.04, z]; }); face(kit, V, DOWN, BLACK, STEEL, U);
  }
  for (const d of fit.doors) {
    const n = [d.nx, 0, d.nz], off = (p, o) => [p[0] + d.nx * o, p[1] + d.nz * o], g = [d.b[0] - d.a[0], d.b[1] - d.a[1]], len = Math.hypot(...g), on = (t) => [d.a[0] + (g[0] * t) / len, d.a[1] + (g[1] * t) / len], bar = (a, b, y0, y1) => { const p = off(on(a), 0.012), q = off(on(b), 0.012); face(kit, [[p[0], d.y + y0, p[1]], [q[0], d.y + y0, q[1]], [q[0], d.y + y1, q[1]], [p[0], d.y + y1, p[1]]], n, [0.6, 0.61, 0.62], STEEL, U); };
    hang(off(d.a, 0.006), off(d.b, 0.006), d.y + 0.02, d.y + 2.08, n, 'doors', 0.13); bar(-0.06, 0, 0, 2.14); bar(len, len + 0.06, 0, 2.14); bar(0, len, 2.08, 2.14);
  }
}

/** → { inside: Kit, outside: Kit, pictures: Kit (its `mat`: 0, u, v) } */
export function buildSubway(s, hf) {
  const kit = new Kit(), out = new Kit(), pictures = new Kit(), L = LOOK[s.look] ?? LOOK.concrete, lamps = lampsOf(s), fit = fittingsOf(s), first = s.lines[0];
  const feet = fit.panels.flatMap((p) => Array.from({ length: 6 }, (_, k) => { const m = p.s0 + ((p.s1 - p.s0) * (k + 0.5)) / 6, q = first.at(m, p.side * (first.half - 0.15), {}); return [q.x, q.z, first.height(m) + 0.2]; })), light = lightOf(s, lamps, feet);
  const lit = (c, p, f = 1) => { const v = light(...p) * f; return [c[0] * v, c[1] * v, c[2] * v]; };
  const face = (k, P, n, c, m, U, f = 1) => k.quad(P, n, P.map((p) => (k === kit ? lit(c, p, f) : c)), m, U);
  s.lines.forEach((l, li) => {
    const lift = li * -0.004;            // (two floors where lines meet: the first one shows)
    const at = (v, t, y) => { const p = l.at(v, t, {}); return [p.x, y, p.z]; }, h = l.half;
    let last = null; const strips = Math.ceil(l.w / STRIP), cut = L.tread || strips > 4 ? Array.from({ length: strips + 1 }, (_, k) => h * ((2 * k) / strips - 1)) : [-h, -h + 0.28, 0, h - 0.28, h];       // (gutters along the walls)
    for (const p of floorOf(l)) {
      for (let i = 0; i + 1 < cut.length; i++) {
        const a = cut[i], b = cut[i + 1], edge = !L.tread && (i === 0 || i === cut.length - 2);
        face(kit, [at(p.s0, a, p.y0 + lift), at(p.s1, a, p.y1 + lift), at(p.s1, b, p.y1 + lift), at(p.s0, b, p.y0 + lift)], [0, 1, 0], L.floor, L.tread ?? (p.step ? CONCRETE : edge ? DRAIN : FLOOR), [[p.s0, a], [p.s1, a], [p.s1, b], [p.s0, b]], edge && !p.step ? 0.85 : 1);
      }
      if (last !== null && Math.abs(last - p.y0) > 0.02 && p.s0 > 0) {
        const q = l.at(p.s0, 0, {}), d = p.y0 > last ? -1 : 1, lo = Math.min(last, p.y0), hi = Math.max(last, p.y0);
        face(kit, [at(p.s0, -h, lo), at(p.s0, h, lo), at(p.s0, h, hi), at(p.s0, -h, hi)], [q.tx * d, 0, q.tz * d], L.floor, CONCRETE, [[-h, lo], [h, lo], [h, hi], [-h, hi]], 0.8);
      }
      last = p.y1;
    }
    const P = li ? null : POSTERS[s.id];
    for (const q of P ? sheets(P) : []) {
      const t = P.side * (h - q.out), y = l.height((q.s0 + q.s1) / 2), d = l.at(q.s0, 0, {});
      face(kit, [at(q.s0, t, y + q.y0), at(q.s1, t, y + q.y0), at(q.s1, t, y + q.y1), at(q.s0, t, y + q.y1)], [d.tz * P.side, 0, -d.tx * P.side], q.c, STEEL, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
    // the ceiling follows the floor's line, over steps as a slope
    const K = []; for (let k = 0; k < l.y.length; k += 2) K.push(Math.min(l.L, l.y[k])); for (const p of l.P) K.push(p.s);
    const S = [...new Set(K)].sort((a, b) => a - b).flatMap((v, i, A) => { if (!i) return [v]; const n = Math.max(1, Math.ceil((v - A[i - 1]) / 1.2)); return Array.from({ length: n }, (_, k) => A[i - 1] + ((v - A[i - 1]) * (k + 1)) / n); }).filter((v, i, A) => !i || v - A[i - 1] > 1e-3);
    for (let i = 0; i + 1 < S.length; i++) for (const [a, b] of strips > 2 ? cut.slice(1).map((v, k) => [cut[k], v]) : [[-h, 0], [0, h]]) {
      const y0 = l.height(S[i]) + s.h - lift, y1 = l.height(S[i + 1]) + s.h - lift;
      face(kit, [at(S[i], a, y0), at(S[i + 1], a, y1), at(S[i + 1], b, y1), at(S[i], b, y0)], [0, -1, 0], L.ceil, L.under ?? CONCRETE, [[S[i], a], [S[i + 1], a], [S[i + 1], b], [S[i], b]], 0.8);
    }
    // handrails along the steps
    for (let k = 0; k + 3 < l.y.length; k += 2) if (l.n[k / 2]) for (const sd of [-1, 1]) {
      const t = sd * (h - 0.09), r = 0.022, a = at(l.y[k], t, l.y[k + 1] + RAIL), b = at(l.y[k + 2], t, l.y[k + 3] + RAIL), q = l.at((l.y[k] + l.y[k + 2]) / 2, 0, {});
      const nx = -q.tz * -sd, nz = q.tx * -sd, c = [0.6, 0.6, 0.6], O = [[r, r], [-r, r], [-r, -r], [r, -r]];
      for (let i = 0; i < 4; i++) {
        const [o0, v0] = O[i], [o1, v1] = O[(i + 1) % 4], n = [nx * (o0 + o1), v0 + v1, nz * (o0 + o1)], g = Math.hypot(...n), w = (p, o, v) => [p[0] + nx * o, p[1] + v, p[2] + nz * o];
        face(kit, [w(a, o0, v0), w(b, o0, v0), w(b, o1, v1), w(a, o1, v1)], n.map((e) => e / g), c, STEEL, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
    }
    if (l.escalator) {                          // its two sides, from landing to landing: a steel skirt, glass, the black belt on top
      const k = l.n.findIndex(Boolean) * 2, [mid, wide] = l.escalator;
      for (const e of [-1, 1]) for (const [y0, y1, w, c] of [[-0.1, 0.32, 0.16, [0.55, 0.56, 0.57]], [0.32, 0.9, 0.03, [0.34, 0.4, 0.4]], [0.9, 0.98, 0.1, [0.05, 0.05, 0.05]]]) {
        const t = mid + e * (wide / 2 + 0.08), V = [[l.y[k] - 0.7, l.y[k + 1]], [l.y[k], l.y[k + 1]], [l.y[k + 2], l.y[k + 3]], [l.y[k + 2] + 0.7, l.y[k + 3]]];
        for (let i = 0; i < 3; i++) {
          const [a, ya] = V[i], [b, yb] = V[i + 1], q = l.at((a + b) / 2, 0, {}), U = [[a, y0], [b, y0], [b, y1], [a, y1]];
          for (const o of [-1, 1]) face(kit, [at(a, t + o * w / 2, ya + y0), at(b, t + o * w / 2, yb + y0), at(b, t + o * w / 2, yb + y1), at(a, t + o * w / 2, ya + y1)], [-q.tz * o, 0, q.tx * o], c, STEEL, U);
          face(kit, [at(a, t - w / 2, ya + y1), at(b, t - w / 2, yb + y1), at(b, t + w / 2, yb + y1), at(a, t + w / 2, ya + y1)], [0, 1, 0], c, STEEL, U);
        }
      }
    }
    if (l.lift) {                               // doors in the end wall
      const v = l.L - 0.03, q = l.at(v, 0, {}), y = l.height(v), n = [-q.tx, 0, -q.tz], U = [[0, 0], [1, 0], [1, 1], [0, 1]], plate = (a, b, y0, y1, d, c) => face(kit, [at(v - d, a, y + y0), at(v - d, b, y + y0), at(v - d, b, y + y1), at(v - d, a, y + y1)], n, c, STEEL, U);
      plate(-h, h, 0, s.h, -0.01, L.tint); plate(-0.75, 0.75, 0, 2.25, 0, [0.2, 0.21, 0.22]); plate(-0.6, -0.01, 0.02, 2.1, 0.01, [0.62, 0.63, 0.64]); plate(0.01, 0.6, 0.02, 2.1, 0.01, [0.62, 0.63, 0.64]);
    }
  });
  let run = 0;
  for (const { a, b, nx, nz, line, lift } of wallsOf(s)) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / 1)), arm = L.arm && s.lines[line]?.to, H = [-0.06, (!arm && !lift && L.foot) || 0.12, 1.25, s.h + 0.01];
    const [col, kind, low] = lift ? [[0.4, 0.41, 0.42], SHEETS, [0.2, 0.2, 0.2]] : arm ? [L.arm, SHEETS, L.arm] : [L.tint, L.wall, L.stone ?? L.tint];
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
      const p = (f, y) => [a[0] + (b[0] - a[0]) * f, a[2] + (b[2] - a[2]) * f + y, a[1] + (b[1] - a[1]) * f], f = i / n, g = (i + 1) / n, dark = k === 0 && !L.stone ? 0.55 : 1;
      face(kit, [p(f, H[k]), p(g, H[k]), p(g, H[k + 1]), p(f, H[k + 1])], [nx, 0, nz], k ? col : low, k ? kind : L.stone ? GRANITE : CONCRETE, [[run + len * f, H[k]], [run + len * g, H[k]], [run + len * g, H[k + 1]], [run + len * f, H[k + 1]]], dark);
    }
    run += len;
  }
  for (const l of lamps) {
    const w = LAMP_W / 2, h = LAMP_L / 2, y = l.y - 0.07, p = (t, o, v) => [l.x + l.tx * t - l.tz * o, v, l.z + l.tz * t + l.tx * o], c = [1, 1, 1], U = [[0, 0], [1, 0], [1, 1], [0, 1]];
    kit.quad([p(-h, -w, y), p(h, -w, y), p(h, w, y), p(-h, w, y)], [0, -1, 0], [c, c, c, c], LAMP, U);
    for (const e of [-1, 1]) {
      kit.quad([p(-h, e * w, y), p(h, e * w, y), p(h, e * w, l.y), p(-h, e * w, l.y)], [-l.tz * e, 0, l.tx * e], [c, c, c, c], LAMP, U);
      kit.quad([p(e * h, -w, y), p(e * h, w, y), p(e * h, w, l.y), p(e * h, -w, l.y)], [l.tx * e, 0, l.tz * e], [c, c, c, c], LAMP, U);
    }
  }
  fitOut(s, fit, { kit, pictures, face, L });
  const stone = [0.46, 0.45, 0.42];
  for (const m of s.mouths) {
    const at = mouthAt(m), h = m.w / 2, inw = [-m.ux, 0, -m.uz], outw = [m.ux, 0, m.uz], P = (t, o, y) => { const q = at(t, o); return [q[0], y, q[1]]; };
    const plate = (k, t0, t1, y0, y1, o, n, c = stone) => { if (t1 - t0 > 0.01 && y1 - y0 > 0.01) face(k, [P(t0, o, y0), P(t1, o, y0), P(t1, o, y1), P(t0, o, y1)], n, c, CONCRETE, [[t0, y0], [t1, y0], [t1, y1], [t0, y1]]); };
    const top = m.y + s.h;
    if (m.fit) {                               // narrower and lower than what it opens into: a frame, seen from outside
      const [H, V] = m.fit, up = m.y + V;
      plate(out, -Math.max(H, h), Math.max(H, h), top, up, 0.01, outw); plate(out, -H, -h, m.y - 0.05, top, 0.01, outw); plate(out, h, H, m.y - 0.05, top, 0.01, outw);
      if (up < top) plate(kit, -h, h, up, top, -0.02, inw);
    }
    if (m.top) {                               // the wall over an opening in the side of a pit
      plate(out, -h - 0.25, h + 0.25, top, m.top, 0.02, outw); plate(out, -h - 0.25, h + 0.25, top, m.top, SLAB + 0.02, inw);
      face(out, [P(-h, 0.02, top), P(h, 0.02, top), P(h, SLAB + 0.02, top), P(-h, SLAB + 0.02, top)], [0, -1, 0], stone, CONCRETE, [[-h, 0], [h, 0], [h, 1], [-h, 1]]);
    }
    if (m.k === 'wall' || m.k === 'side') {     // a frame of concrete on the wall it opens in (`frame`: wider where the wall ends beside it)
      const F = 0.18, [fl, fr] = m.frame ?? [F, F], o = m.top ? 0.05 : 0.06;
      plate(out, -h - fl, h + fr, top, top + F, o, outw); plate(out, -h - fl, -h, m.y - 0.3, top, o, outw); plate(out, h, h + fr, m.y - 0.3, top, o, outw);
    }
    // a sleeve just behind the edges where the inside ends and what stands outside begins: the sky shone through the joint as a white line
    {
      const g = h + 0.005, U = (p, q) => [[p, 0], [q, 0], [q, 1], [p, 1]], side = [-m.uz, 0, m.ux], yb = m.y - SEAM, yt = top + 0.005;
      face(kit, [P(-g, -SILL, yb), P(g, -SILL, yb), P(g, SILL, yb), P(-g, SILL, yb)], [0, 1, 0], L.floor, CONCRETE, U(-g, g));
      face(kit, [P(-g, -SILL, yt), P(g, -SILL, yt), P(g, SEAM, yt), P(-g, SEAM, yt)], [0, -1, 0], L.ceil, CONCRETE, U(-g, g), 0.8);
      const o = (m.k === 'well' || m.k === 'flight') && !(m.fit?.[0] > h + 0.05) ? 0.12 : SEAM;      // (in a stair as wide as the mouth its wall hides it)
      for (const e of [-1, 1]) face(kit, [P(e * g, -SILL, yb), P(e * g, o, yb), P(e * g, o, yt), P(e * g, -SILL, yt)], side.map((v) => -e * v), L.tint, CONCRETE, U(0, SILL));
    }
    if (m.k === 'wall') {                      // through a wall 0.4 m thick: its edges
      const T = 0.4, U = [[0, 0], [T, 0], [T, s.h], [0, s.h]], r = [-m.uz, 0, m.ux];
      for (const e of [-1, 1]) face(out, [P(e * h, -T, m.y), P(e * h, 0.05, m.y), P(e * h, 0.05, top), P(e * h, -T, top)], r.map((v) => -e * v), stone, CONCRETE, U);
      face(out, [P(-h, -T, top - 0.003), P(h, -T, top - 0.003), P(h, 0.05, top - 0.003), P(-h, 0.05, top - 0.003)], [0, -1, 0], stone, CONCRETE, [[-h, 0], [h, 0], [h, T], [-h, T]]);
    }
    const A = apronOf(m, hf);
    if (A) {
      const [p, q] = A, d = Math.hypot(q.x - p.x, q.z - p.z), n = Math.ceil(d), l = h + (m.wide?.[0] ?? 0), r = h + (m.wide?.[1] ?? 0);
      for (let i = 0; i < n; i++) { const f = (d * i) / n, g = (d * (i + 1)) / n, y = (v) => p.y + ((q.y - p.y) * v) / d + 0.012; face(out, [P(-l, f, y(f)), P(r, f, y(f)), P(r, g, y(g)), P(-l, g, y(g))], [0, 1, 0], L.floor, FLOOR, [[f, -l], [f, r], [g, r], [g, -l]]); }
      if (m.k === 'wall') for (const e of [-1, 1]) for (let f = 0; f < d - 0.01; f += 0.5) { // the ground beside it is higher: its cut edge
        const g = Math.min(d, f + 0.5), t = e * (h + 0.02), y = (v) => p.y + ((q.y - p.y) * v) / d, up = (v) => { const [x, z] = at(t + e * 0.05, v); return Math.min(top, hf.getHeight(x, z)); };
        if (Math.max(up(f) - y(f), up(g) - y(g)) > 0.05) face(out, [P(t, f, y(f) - 0.2), P(t, g, y(g) - 0.2), P(t, g, Math.max(y(g), up(g))), P(t, f, Math.max(y(f), up(f)))], [m.uz * e, 0, -m.ux * e], stone, CONCRETE, [[f, 0], [g, 0], [g, 1], [f, 1]]);
      }
    }
  }
  return { inside: kit, outside: out, pictures, lamps: lamps.length };
}

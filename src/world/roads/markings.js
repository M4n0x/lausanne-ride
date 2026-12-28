// Swiss road markings (SSV ch. 6) laid out by pipeline/roads/markings.py (markings.json.gz), draped here
// into the shared `markings` geometry group (vertex colour = paint; the road shader wears it).
//   lines   [colour, width, dash, gap, wayId, x0, z0, ...]    glyphs [type, x, z, dx, dz, length, width, colour, wayId]
//   type: bike, barrow, arrow…, tooth, tri, a word in capitals or digits, cheq<columns>a|b (the edge of a raised crossing)
//   strips  [wayId, colour, x, z of the left edge, x, z of the right edge, ...]
// Glyphs are drawn in their own frame: u across (−0.5..0.5 of the width, + = right of the reading
// direction), v along (0 = the end nearest the driver .. 1 of the length). Lettering is elongated the way
// road text is, so strokes are defined in glyph units and stretched with it.
import { OFF, LV, PAINT_UP, COLORS, waySeed } from './build.js';

/** level of the paint that lies on the ground itself, with no street drawn under it: index.js pulls it forward less near the camera, else it looks like a board */
export const ON_GROUND = -1;

// paint colours: white, yellow, blue (zone bleue), red (cycle lanes across junctions), beige (strips in the middle of a street), concrete (slabs at bus stops); filled on first use (build.js imports this module
// before its own COLORS exist)
const PAINT = [];
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

// ---------------------------------------------------------------------------------------- stroke font
// letters in a unit box (x 0..1 across, y 0..1 along = bottom .. top of the letter)
const R = (pts) => pts;
const FONT = {
  B: [R([[0, 0], [0, 1], [0.66, 1], [0.86, 0.9], [0.86, 0.62], [0.66, 0.52], [0, 0.52]]), R([[0.62, 0.52], [0.92, 0.42], [0.92, 0.1], [0.72, 0], [0, 0]])],
  U: [R([[0, 1], [0, 0.18], [0.16, 0], [0.84, 0], [1, 0.18], [1, 1]])],
  S: [R([[1, 0.84], [0.84, 1], [0.16, 1], [0, 0.84], [0, 0.64], [0.16, 0.53], [0.84, 0.47], [1, 0.36], [1, 0.16], [0.84, 0], [0.16, 0], [0, 0.16]])],
  Z: [R([[0, 1], [1, 1], [0, 0], [1, 0]])],
  O: [R([[0.16, 0], [0.84, 0], [1, 0.16], [1, 0.84], [0.84, 1], [0.16, 1], [0, 0.84], [0, 0.16], [0.16, 0]])],
  N: [R([[0, 0], [0, 1], [1, 0], [1, 1]])],
  E: [R([[1, 1], [0, 1], [0, 0], [1, 0]]), R([[0, 0.52], [0.78, 0.52]])],
  T: [R([[0, 1], [1, 1]]), R([[0.5, 1], [0.5, 0]])],
  A: [R([[0, 0], [0.42, 1], [0.58, 1], [1, 0]]), R([[0.16, 0.34], [0.84, 0.34]])],
  X: [R([[0, 0], [1, 1]]), R([[0, 1], [1, 0]])],
  I: [R([[0.5, 0], [0.5, 1]])],
  P: [R([[0, 0], [0, 1], [0.8, 1], [1, 0.86], [1, 0.62], [0.8, 0.48], [0, 0.48]])],
  C: [R([[1, 0.84], [0.84, 1], [0.16, 1], [0, 0.84], [0, 0.16], [0.16, 0], [0.84, 0], [1, 0.16]])],
  G: [R([[1, 0.84], [0.84, 1], [0.16, 1], [0, 0.84], [0, 0.16], [0.16, 0], [0.84, 0], [1, 0.16], [1, 0.45], [0.55, 0.45]])],
  L: [R([[0, 1], [0, 0], [1, 0]])],
  V: [R([[0, 1], [0.5, 0], [1, 1]])],
  K: [R([[0, 0], [0, 1]]), R([[1, 1], [0, 0.42]]), R([[0.3, 0.6], [1, 0]])],
  H: [R([[0, 0], [0, 1]]), R([[1, 0], [1, 1]]), R([[0, 0.52], [1, 0.52]])],
  R: [R([[0, 0], [0, 1], [0.8, 1], [1, 0.86], [1, 0.62], [0.8, 0.48], [0, 0.48]]), R([[0.5, 0.48], [1, 0]])],
  Y: [R([[0, 1], [0.5, 0.45], [1, 1]]), R([[0.5, 0.45], [0.5, 0]])],
  2: [R([[0, 0.84], [0.16, 1], [0.84, 1], [1, 0.84], [1, 0.62], [0, 0], [1, 0]])],
  3: [R([[0, 0.84], [0.16, 1], [0.84, 1], [1, 0.84], [1, 0.64], [0.84, 0.53], [0.36, 0.53]]), R([[0.84, 0.53], [1, 0.42], [1, 0.16], [0.84, 0], [0.16, 0], [0, 0.16]])],
  0: [R([[0.18, 0], [0.82, 0], [1, 0.16], [1, 0.84], [0.82, 1], [0.18, 1], [0, 0.84], [0, 0.16], [0.18, 0]])],
  // P under a roof: the way into a car park
  '^': [R([[0.24, 0], [0.24, 0.68], [0.64, 0.68], [0.76, 0.6], [0.76, 0.44], [0.64, 0.35], [0.24, 0.35]]), R([[0, 0.76], [0.5, 1], [1, 0.76]])],
};

/** Is there a shape for every letter of a painted word? */
export const canPaint = (word) => [...word].every((c) => FONT[c]);

/** Text -> strokes in the glyph's unit frame (u −0.5..0.5, v 0..1). */
function textStrokes(s) {
  const n = s.length, gap = 0.28, cw = 1 / (n + gap * (n - 1));
  const out = [];
  for (let i = 0; i < n; i++) {
    const x0 = -0.5 + i * cw * (1 + gap);
    for (const st of FONT[s[i]]) out.push(st.map(([x, y]) => [x0 + x * cw, y]));
  }
  return { strokes: out, th: [0.17 * cw, 0.1] };   // stroke thickness (u, v units)
}

// bicycle, 1.05 m wide and 1 m long: upright for the rider, wheels side by side at the near end, facing right (SWISSIMAGE 10 cm)
const circle = (cu, cv, r, n = 10) => Array.from({ length: n + 1 }, (_, k) => [cu + r * Math.cos((k / n) * 2 * Math.PI), cv + r * Math.sin((k / n) * 2 * Math.PI)]);
const BIKE = (() => {
  const s = (pts) => pts.map(([u, v]) => [u / 1.05 - 0.5, v]);
  return {
    strokes: [
      s(circle(0.25, 0.26, 0.2)), s(circle(0.8, 0.26, 0.2)),
      s([[0.25, 0.26], [0.5, 0.27], [0.4, 0.66], [0.25, 0.26]]),        // chain stay, seat tube, seat stay
      s([[0.5, 0.27], [0.72, 0.66], [0.4, 0.66]]),                       // down tube, top tube
      s([[0.8, 0.26], [0.68, 0.84], [0.84, 0.9]]),                       // fork, handlebar
      s([[0.4, 0.66], [0.375, 0.8]]), s([[0.27, 0.81], [0.48, 0.81]]),   // seat post, saddle
    ],
    th: [0.085 / 1.05, 0.085],
  };
})();

// lane arrows (6.06) as painted in Lausanne: 6.4 m long, a thin shaft and a long open head, 2.1 m and 0.84 m wide; u in m from the lane's
// centre, v in m along. A turn leans out of the lane by 0.6 m; beside a straight one it is a small arrow low on the shaft
const ARROW_L = 6.4;
function arrowShapes(code) {
  const polys = [];   // filled polygons (convex pieces)
  const shaft = (u0, v0, u1, v1, w = 0.085) => {
    const dx = u1 - u0, dv = v1 - v0, l = Math.hypot(dx, dv), nu = -dv / l * w, nv = dx / l * w;
    polys.push([[u0 + nu, v0 + nv], [u1 + nu, v1 + nv], [u1 - nu, v1 - nv], [u0 - nu, v0 - nv]]);
  };
  const head = (u, v, du, dv, L = 2.1, hw = 0.42) => {
    // tip at (u, v), pointing (du, dv): two barbs and a deep notch
    const bu = u - du * L, bv = v - dv * L, nu = -dv, nv = du;
    const nU = u - du * L * 0.62, nV = v - dv * L * 0.62;
    polys.push([[u, v], [bu + nu * hw, bv + nv * hw], [nU, nV]]);
    polys.push([[u, v], [nU, nV], [bu - nu * hw, bv - nv * hw]]);
  };
  const S = code.includes('S'), main = code[0];
  if (S) { shaft(0, 0, 0, 5.2); head(0, ARROW_L, 0, 1); }
  for (const [ch, sg] of [['L', -1], ['R', 1]]) {
    if (!code.includes(ch)) continue;
    if (ch !== main) {
      const l = Math.hypot(0.4, 1.2);
      shaft(0, 0.4, sg * 0.5, 1.95);
      head(sg * 0.82, 2.9, (sg * 0.4) / l, 1.2 / l, 1.35, 0.34);
    } else {
      const l = Math.hypot(0.35, 1);
      shaft(0, 0, 0, 4.5); shaft(0, 4.45, sg * 0.28, 5.3);
      head(sg * 0.6, 6.3, (sg * 0.35) / l, 1 / l, 1.95);
    }
  }
  return polys.map((p) => p.map(([u, v]) => [u, v / ARROW_L]));
}
const ARROWS = {};

/** 6.31, the edge of a raised crossing: `n` columns in two rows of squares, every other one white; the far row starts with one if `first` is 0. */
export function chequers(n, first) {
  const out = [];
  for (let k = 0; k < n; k++) for (const row of [0, 1]) {
    if ((k + row + first) % 2) continue;
    const u0 = k / n - 0.5, u1 = (k + 1) / n - 0.5, v0 = row ? 0 : 0.5;
    out.push([[u0, v0], [u1, v0], [u1, v0 + 0.5], [u0, v0 + 0.5]]);
  }
  return out;
}

// ---------------------------------------------------------------------------------------- draping
const nrm = { x: 0, y: 1, z: 0 };
function put(geo, hf, x, z, level, color) {
  hf.getNormal(x, z, nrm);
  const y = hf.getHeight(x, z) + OFF + level * LV + PAINT_UP;
  return geo.v(x, y, z, nrm.x, nrm.y, nrm.z, 0, 0, hf.bare ? ON_GROUND : level, color);
}

/** Quad strip between two rows of (x, z), subdivided so it follows the terrain. */
function strip(geo, hf, a0, a1, b0, b1, level, color, maxSeg = 0.9) {
  const L = Math.max(Math.hypot(b0[0] - a0[0], b0[1] - a0[1]), Math.hypot(b1[0] - a1[0], b1[1] - a1[1]));
  const n = Math.max(1, Math.ceil(L / maxSeg));
  let pa = put(geo, hf, a0[0], a0[1], level, color), pb = put(geo, hf, a1[0], a1[1], level, color);
  for (let k = 1; k <= n; k++) {
    const f = k / n;
    const qa = put(geo, hf, a0[0] + (b0[0] - a0[0]) * f, a0[1] + (b0[1] - a0[1]) * f, level, color);
    const qb = put(geo, hf, a1[0] + (b1[0] - a1[0]) * f, a1[1] + (b1[1] - a1[1]) * f, level, color);
    geo.up(pa, qa, pb); geo.up(pb, qa, qb);
    pa = qa; pb = qb;
  }
}

/** Lateral offsets for a zebra bar from u0 to u1: ends, middle, and every 0.45 m sample where the drawn surface under any
 *  row departs > 4 mm from the straight line between the kept neighbours (3 passes). */
function barColumns(hf, rows, u0, u1) {
  const n = Math.max(2, Math.ceil((u1 - u0) / 0.45));
  const U = [], keep = new Uint8Array(n + 1), Y = rows.map(() => new Float64Array(n + 1));
  for (let i = 0; i <= n; i++) U.push(u0 + ((u1 - u0) * i) / n);
  rows.forEach(([px, pz, tx, tz], r) => { for (let i = 0; i <= n; i++) Y[r][i] = hf.getHeight(px - tz * U[i], pz + tx * U[i]); });
  keep[0] = keep[n] = keep[n >> 1] = 1;
  for (let pass = 0; pass < 3; pass++) {
    let a = 0;
    for (let b = 1; b <= n; b++) {
      if (!keep[b]) continue;
      let worst = -1, wd = 0.004;
      for (let i = a + 1; i < b; i++) {
        const t = (i - a) / (b - a);
        for (const y of Y) { const d = Math.abs(y[i] - (y[a] + (y[b] - y[a]) * t)); if (d > wd) { wd = d; worst = i; } }
      }
      if (worst >= 0) keep[worst] = 1;
      a = b;
    }
  }
  return U.filter((_, i) => keep[i]);
}

/** Painted line along a polyline: continuous (dash 0) or dashed, centred pattern, follows the bends. */
/**
 * Where no other paint goes (QA w12 stfrancois-13, slopes-11, slopes-18, gare-17, flon-16): the zebra
 * crossings, and the stencils (ZONE 30, BUS, bike, arrows).
 * Oriented boxes on a 16 m grid; lane / bus / cycle lines and the bus-stop zigzags break where they enter
 * one, glyphs that overlap a zebra are dropped.
 */
export class PaintMask {
  constructor() { this.cells = new Map(); this.n = 0; }
  /** Box centred (cx, cz), unit axis (ux, uz), half extents a (along u) and b (across). */
  add(cx, cz, ux, uz, a, b, kind = 0) {
    const box = [cx, cz, ux, uz, a, b, kind];
    const r = Math.hypot(a, b) + 1;
    for (let i = Math.floor((cx - r) / 16); i <= Math.floor((cx + r) / 16); i++)
      for (let j = Math.floor((cz - r) / 16); j <= Math.floor((cz + r) / 16); j++) {
        const k = i * 100003 + j;
        let l = this.cells.get(k);
        if (!l) this.cells.set(k, (l = []));
        l.push(box);
      }
    this.n++;
  }
  /** Zebra bars along a polyline: bars `width` long (across the polyline), the polyline spans the road. */
  addZebra(pts, width) {
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const dx = pts[i + 2] - pts[i], dz = pts[i + 3] - pts[i + 1], l = Math.hypot(dx, dz);
      if (l < 1e-3) continue;
      this.add((pts[i] + pts[i + 2]) / 2, (pts[i + 1] + pts[i + 3]) / 2, dx / l, dz / l, l / 2, width / 2, 1);
    }
  }
  /** Inside a box (grown by m); zebraOnly ignores the stencils. */
  hit(x, z, m = 0, zebraOnly = false) {
    const l = this.cells.get(Math.floor(x / 16) * 100003 + Math.floor(z / 16));
    if (!l) return false;
    for (let i = 0; i < l.length; i++) {
      const [cx, cz, ux, uz, a, b, kind] = l[i];
      if (zebraOnly && !kind) continue;
      const dx = x - cx, dz = z - cz;
      if (Math.abs(dx * ux + dz * uz) <= a + m && Math.abs(-dx * uz + dz * ux) <= b + m) return true;
    }
    return false;
  }
}

/** [a, b] (arc length) minus where `inside(s)` holds, sampled every 0.25 m; pieces under 0.3 m dropped. */
function cutRun(a, b, inside) {
  const out = [], least = Math.min(0.3, 0.8 * (b - a));       // (a dash that is short itself stays: rows of white stones, w20)
  const n = Math.max(1, Math.ceil((b - a) / 0.25));
  let start = inside(a) ? null : a;
  for (let k = 1; k <= n; k++) {
    const s = a + ((b - a) * k) / n, inn = inside(s);
    if (inn && start !== null) { if (s - start > least) out.push([start, s - (b - a) / n / 2]); start = null; }
    else if (!inn && start === null) start = s - (b - a) / n / 2;
  }
  if (start !== null && b - start > least) out.push([start, b]);
  return out;
}

/** Is the way from (x0, z0, height y0) to (x1, z1, y1) a wall, not a slope? No paint goes up one (w19: a parking line shot up a wall into the sky). */
export const isWall = (x0, y0, z0, x1, y1, z1) => { const d = Math.abs(y1 - y0); return d > 0.25 && d > 0.6 * Math.hypot(x1 - x0, z1 - z0); };

/** The rows of a line ([x, z, tx, tz]) without those beyond a wall: the longest part that lies on one ground. */
function onOneLevel(hf, rows, hw, at) {
  const Y = (r) => [-hw, 0, hw].map((u) => hf.getHeight(r[0] - r[3] * u, r[1] + r[2] * u));
  const wall = (a, b, A = Y(a), B = Y(b)) => A.some((y, i) => isWall(a[0], y, a[1], b[0], B[i], b[1])) || (hw < 0.3 && isWall(0, Math.min(...B), 0, 2 * hw, Math.max(...B), 0));
  const Ys = rows.map(Y);
  if (!rows.some((r, k) => k && wall(rows[k - 1], r, Ys[k - 1], Ys[k]))) return rows;
  const fine = [rows[0]];
  for (let k = 1; k < rows.length; k++) {
    const n = Math.ceil(Math.hypot(rows[k][0] - rows[k - 1][0], rows[k][1] - rows[k - 1][1]) / 0.4);
    for (let j = 1; j < n; j++) fine.push(at(k - 1 + j / n));
    fine.push(rows[k]);
  }
  let best = [], part = [fine[0]];
  for (let k = 1; k <= fine.length; k++) {
    if (k < fine.length && !wall(fine[k - 1], fine[k])) { part.push(fine[k]); continue; }
    if (part.length > best.length) best = part;
    part = [fine[k]];
  }
  if (best.length < 2) return [];
  // (every 2 m)
  return best.filter((_, k) => k === best.length - 1 || k % 5 === 0);
}

/** The rows a line needs: one goes where every edge of the paint runs straight past it, to 2 mm, over at most 18 m (w19). */
function needed(hf, lay, us) {
  if (lay.length < 3) return lay;
  let bare = false;      // (paint on the ground itself stays in short pieces)
  const E = lay.map(([px, pz, tx, tz]) => us.map((u) => { const x = px - tz * u, z = pz + tx * u, y = hf.getHeight(x, z); bare ||= !!hf.bare; return [x, y, z]; })), out = [lay[0]];
  if (bare) return lay;
  const bends = (p, a, b) => {
    const dx = b[0] - a[0], dz = b[2] - a[2], q = dx * dx + dz * dz || 1e-9, f = ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / q;
    return Math.abs(a[1] + (b[1] - a[1]) * f - p[1]) > 0.002 || Math.abs((p[0] - a[0]) * dz - (p[2] - a[2]) * dx) > 0.004 * Math.sqrt(q);
  };
  for (let a = 0, b = 2; b < lay.length; b++) {
    let keep = Math.hypot(lay[b][0] - lay[a][0], lay[b][1] - lay[a][1]) > 18;
    for (let k = a + 1; k < b && !keep; k++) for (let c = 0; c < us.length; c++) if (bends(E[k][c], E[a][c], E[b][c])) { keep = true; break; }
    if (keep) { a = b - 1; out.push(lay[a]); }
  }
  out.push(lay[lay.length - 1]);
  return out;
}

export function paintLine(geo, hf, pts, width, dash, gap, color, level = 6, clip = null, mask = null) {
  const n = pts.length / 2;
  if (n < 2) return 0;
  const cum = [0];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]));
  const L = cum[n - 1];
  if (L < 0.05) return 0;
  const at = (s) => {
    let i = 0;
    while (i < n - 2 && cum[i + 1] < s) i++;
    const l = cum[i + 1] - cum[i] || 1e-6, f = Math.min(1, Math.max(0, (s - cum[i]) / l));
    const tx = (pts[2 * i + 2] - pts[2 * i]) / l, tz = (pts[2 * i + 3] - pts[2 * i + 1]) / l;
    return [pts[2 * i] + (pts[2 * i + 2] - pts[2 * i]) * f, pts[2 * i + 1] + (pts[2 * i + 3] - pts[2 * i + 1]) * f, tx, tz];
  };
  const runs = [];
  if (!dash) runs.push([0, L]);
  else {
    const period = dash + gap, count = Math.floor((L + gap) / period);
    if (count < 1) return 0;
    const s0 = (L - (count * period - gap)) / 2;
    for (let d = 0; d < count; d++) runs.push([s0 + d * period, s0 + d * period + dash]);
  }
  // (w20) long wide strips (the red of a cycle lane) and paint on the ground itself in short pieces: with 3 m they dipped under a bend
  const wide = !clip && width > 0.75 && L > 6, hw = width / 2, across = Math.max(1, Math.ceil(width / (wide ? 0.6 : 1.5)));
  const step = (s) => { if (wide) return 1; const p = at(s); hf.getHeight(p[0], p[1]); return hf.bare ? 1.5 : 3.1; };
  let quads = 0;
  if (mask) {   // break where the line enters a zebra or a stencil (its half width + 0.25 m clear)
    const m = hw + 0.25;
    const cut = [];
    for (const [a, b] of runs) for (const r of cutRun(a, b, (s) => { const p = at(s); return mask.hit(p[0], p[1], m); })) cut.push(r);
    runs.length = 0;
    runs.push(...cut);
  }
  for (const [a, b] of runs) {
    let parts = [[-hw, hw]];
    if (clip) {   // zebra bars: only on the carriageway, clear of kerbs and islands
      const m = at((a + b) / 2);
      parts = clip(m[0], m[1], m[2], m[3], hw);
      if (!parts.length) continue;
    }
    const ss = [a];
    for (let i = 1; i < n - 1; i++) if (cum[i] > a && cum[i] < b) ss.push(cum[i]);
    ss.push(b);
    const dense = [];
    for (let k = 0; k < ss.length - 1; k++) {
      const m = Math.max(1, Math.ceil((ss[k + 1] - ss[k]) / step((ss[k] + ss[k + 1]) / 2)));
      for (let j = 0; j < m; j++) dense.push(ss[k] + ((ss[k + 1] - ss[k]) * j) / m);
    }
    dense.push(b);
    // rows: position + direction; columns across: every 1.5 m, or for a zebra bar (short dash, wide) only
    // where the surface under it bends (QA w11 flon-16: 4 m bars on 1.33 m columns sank up to 4 cm under a
    // junction crown and tore). Same columns on every row of the dash.
    const rowsP = dense.map((s) => {
      const p = at(s), q = at(Math.min(L, s + 0.3)), r = at(Math.max(0, s - 0.3));
      let tx = q[2] + r[2], tz = q[3] + r[3];
      const tl = Math.hypot(tx, tz) || 1;
      return [p[0], p[1], tx / tl, tz / tl];
    });
    const lay = clip ? rowsP : onOneLevel(hf, rowsP, hw, (k) => { const i = Math.floor(k), p = rowsP[i], q = rowsP[i + 1], f = k - i; return p.map((v, j) => v + (q[j] - v) * f); });
    for (const [u0, u1] of parts) {
      let us = null;
      if (clip) us = barColumns(hf, rowsP, u0, u1);
      else { us = []; for (let c = 0; c <= across; c++) us.push(u0 + ((u1 - u0) * c) / across); }
      let prev = null;
      for (const [px, pz, tx, tz] of clip ? lay : needed(hf, lay, us)) {
        const row = [];
        for (const u of us) row.push(put(geo, hf, px - tz * u, pz + tx * u, level, color));
        if (prev) for (let c = 0; c < us.length - 1; c++) { geo.up(prev[c], row[c], prev[c + 1]); geo.up(prev[c + 1], row[c], row[c + 1]); quads++; }
        prev = row;
      }
    }
  }
  return quads;
}

/** An area between two edges: [x, z of the left edge, x, z of the right edge, ...]: the coated strip in the middle of a street, a bar of a hatched triangle. */
function paintStrip(geo, hf, p, color) {
  const F = [0, 1 / 3, 2 / 3, 1], mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
  const high = (r) => F.map((f) => hf.getHeight(r[0] + (r[2] - r[0]) * f, r[1] + (r[3] - r[1]) * f));
  const rows = [p.slice(0, 4)];
  // (w20) one more row wherever the street rises over the straight line from one to the next: at the joint of two streets the asphalt came through as a dark wedge
  const lay = (a, ha, b, hb, depth) => {
    if (depth < 3 && [0.25, 0.5, 0.75].some((t) => high(mix(a, b, t)).some((h, k) => h > ha[k] + (hb[k] - ha[k]) * t + 0.004))) {
      const m = mix(a, b, 0.5), hm = high(m);
      lay(a, ha, m, hm, depth + 1); lay(m, hm, b, hb, depth + 1);
    } else rows.push(b);
  };
  for (let i = 4; i < p.length; i += 4) { const a = p.slice(i - 4, i), b = p.slice(i, i + 4); lay(a, high(a), b, high(b), 0); }
  let prev = null, bent = false;
  for (const r of rows) {
    const h = high(r), was = bent, row = F.map((f) => put(geo, hf, r[0] + (r[2] - r[0]) * f, r[1] + (r[3] - r[1]) * f, 5.5, color));
    bent = Math.max(h[1] - (2 * h[0] + h[3]) / 3, h[2] - (h[0] + 2 * h[3]) / 3) > 0.003;       // (across it one piece does where the street is straight)
    if (prev) for (let c = 0, w = was || bent ? 1 : 3; c < 3; c += w) { geo.up(prev[c], row[c], prev[c + w]); geo.up(prev[c + w], row[c], row[c + w]); }
    prev = row;
  }
}

/** One glyph: unit-frame strokes / polygons -> draped triangles. */
function drawGlyph(geo, hf, type, x, z, dx, dz, len, wid, color, level = 6) {
  const rx = -dz, rz = dx;                                     // right of the reading direction
  const W = (u, v) => [x + rx * u * wid + dx * v * len, z + rz * u * wid + dz * v * len];
  // filled shapes (arrows, teeth) are split until their edges are ≤ 0.8 m, so they follow the surface
  const tri = (a, b, c) => sub(W(...a), W(...b), W(...c), 0);
  const sub = (A, B, C, depth) => {
    const ab = Math.hypot(B[0] - A[0], B[1] - A[1]), bc = Math.hypot(C[0] - B[0], C[1] - B[1]), ca = Math.hypot(A[0] - C[0], A[1] - C[1]);
    const m = Math.max(ab, bc, ca);
    if (m > 0.8 && depth < 5) {
      // split the longest edge
      if (m === ab) { const M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]; sub(A, M, C, depth + 1); sub(M, B, C, depth + 1); }
      else if (m === bc) { const M = [(B[0] + C[0]) / 2, (B[1] + C[1]) / 2]; sub(A, B, M, depth + 1); sub(A, M, C, depth + 1); }
      else { const M = [(C[0] + A[0]) / 2, (C[1] + A[1]) / 2]; sub(A, B, M, depth + 1); sub(M, B, C, depth + 1); }
      return;
    }
    const y = [A, B, C].map((p) => hf.getHeight(p[0], p[1]));
    if (isWall(A[0], y[0], A[1], B[0], y[1], B[1]) || isWall(B[0], y[1], B[1], C[0], y[2], C[1]) || isWall(C[0], y[2], C[1], A[0], y[0], A[1])) return;
    geo.up(put(geo, hf, A[0], A[1], level, color), put(geo, hf, B[0], B[1], level, color), put(geo, hf, C[0], C[1], level, color));
  };
  const polys = (list) => {
    for (const p of list) for (let k = 1; k < p.length - 1; k++) tri(p[0], p[k], p[k + 1]);
  };
  const strokes = ({ strokes: S, th }) => {
    for (const st of S) {
      for (let k = 0; k < st.length - 1; k++) {
        const [u0, v0] = st[k], [u1, v1] = st[k + 1];
        // perpendicular in the glyph's unit frame, thickness anisotropic (th[0] across, th[1] along)
        const du = u1 - u0, dv = v1 - v0, l = Math.hypot(du * wid, dv * len) || 1;
        const pu = (-dv * len / l) * th[0] * 0.5, pv = (du * wid / l) * th[1] * 0.5;
        // extend each segment by half a thickness: closed joints
        const eu = (du * wid / l) * th[0] * 0.5, ev = (dv * len / l) * th[1] * 0.5;
        const a0 = W(u0 - eu + pu, v0 - ev + pv), a1 = W(u0 - eu - pu, v0 - ev - pv);
        const b0 = W(u1 + eu + pu, v1 + ev + pv), b1 = W(u1 + eu - pu, v1 + ev - pv);
        strip(geo, hf, a0, a1, b0, b1, level, color, 1.6);
      }
    }
  };
  if (type === 'barrow') polys([[[-0.13, 0], [0.13, 0], [0.13, 0.62], [-0.13, 0.62]], [[-0.5, 0.56], [0.5, 0.56], [0, 1]]]);
  else if (/^[A-Z0-9]+$/.test(type)) strokes(textStrokes(type));       // BUS, TAXI, ZONE, 30, STOP
  else if (type === 'bike') strokes(BIKE);
  else if (type.startsWith('arrow')) {
    const code = type.slice(5);
    const shapes = ARROWS[code] || (ARROWS[code] = arrowShapes(code));
    // arrow u is in metres: scale by 1/width so W() maps it back
    polys(shapes.map((p) => p.map(([u, v]) => [u / wid * Math.min(1, wid / 0.9), v])));
  } else if (type.startsWith('cheq')) polys(chequers(parseInt(type.slice(4), 10), type.endsWith('b') ? 1 : 0));
  else if (type === 'tooth') polys([[[-0.5, 0], [0.5, 0], [0, 1]]]);
  else if (type === 'tri') {
    const t = 0.22;
    // the base reads at a glance from the driver's seat: thicker along the road
    strokes({ strokes: [[[0, 0], [0.5, 1]], [[-0.5, 1], [0, 0]]], th: [t / wid, t / len] });
    strokes({ strokes: [[[0.5, 1], [-0.5, 1]]], th: [t / wid, 2.2 * t / len] });
  }
}

/** Everything in markings.json into `geo` (the markings group). Returns counts. */
/** Glyphs into the mask (lines and zigzags then break around them). Returns per-glyph ok flags: a glyph
 *  on a zebra is not painted. */
export function maskGlyphs(mask, data) {
  const ok = [];
  for (const g of data?.glyphs || []) {
    const [type, x, z, dx, dz, len, wid] = g;
    let good = true;
    if (type !== 'tooth' && !type.startsWith('cheq')) {      // (these lie beside a crossing)
      const cx = x + dx * len / 2, cz = z + dz * len / 2;
      for (const [u, v] of [[0, 0], [-0.5, 0], [0.5, 0], [0, -0.5], [0, 0.5], [-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
        if (mask.hit(cx + dx * v * len - dz * u * wid, cz + dz * v * len + dx * u * wid, 0.2, true)) { good = false; break; }
      }
      if (good) mask.add(cx, cz, dx, dz, len / 2 + 0.1, Math.max(0.05, wid / 2 - 0.25), 0);     // a line beside it goes on
    }
    ok.push(good);
  }
  return ok;
}

/** on(wayId): the surface that way's paint lies on (a bridge deck, else the ground). */
/**
 * A pedestrian crossing [ax, az, bx, bz, width, slant, way, bars]: yellow bars 0.5 m wide, `width` long across; the traffic they lie along
 * may cross at an angle, then each bar leans `slant` m along the crossing per m across it. bars: cm from a to the middle of each, as
 * surveyed; without them about one a metre from a to b. clip: surface.js `bar`.
 */
export function paintZebra(geo, hf, [ax, az, bx, bz, width, slant, , bars], color, clip = null) {
  const L = Math.hypot(bx - ax, bz - az);
  if (L < 0.5) return 0;
  const ex = (bx - ax) / L, ez = (bz - az) / L, l = Math.hypot(1, slant);
  const nx = (ex + ez * slant) / l, nz = (ez - ex * slant) / l;             // across a bar
  const step = 1.04 * l, count = bars ? bars.length : Math.max(1, Math.round(L / step - 0.2)), first = (L - (count - 1) * step) / 2;
  let quads = 0;
  for (let k = 0; k < count; k++) {
    const s = bars ? bars[k] / 100 : first + k * step;
    const x = ax + ex * s, z = az + ez * s, h = 0.25 / l;
    quads += paintLine(geo, hf, [x - nx * h, z - nz * h, x + nx * h, z + nz * h], width * l, 0, 0, color, 6, clip);
  }
  return quads;
}

/**
 * A stroke of a parking bay ends at the kerb: up to OVER m of either end that lie on the pavement go (w19: 149 strokes, the kerb measured a hand's breadth or two
 * nearer than the paint). One that lies further on it is meant: cars half on the pavement. pts: [x0, z0, x1, z1], changed in place.
 */
const OVER = 0.8;
export function offKerb(pts, walk) {
  if (pts.length !== 4) return pts;
  const [ax, az, bx, bz] = pts, L = Math.hypot(bx - ax, bz - az), at = (s) => [ax + ((bx - ax) * s) / L, az + ((bz - az) * s) / L];
  const cut = [0, 1].map((end) => { let s = 0; while (s <= OVER && s < L - 0.3 && walk(...at(end ? L - s : s))) s += 0.1; return s > OVER || s >= L - 0.3 ? 0 : s; });
  if (cut[0]) [pts[0], pts[1]] = at(cut[0]);
  if (cut[1]) [pts[2], pts[3]] = at(L - cut[1]);
  return pts;
}

export async function buildMarkings(geo, hf, data, inside, tick = null, mask = null, glyphOk = null, on = () => hf) {
  const stats = { lines: 0, strips: 0, zebras: 0, glyphs: 0, masked: glyphOk ? glyphOk.filter((v) => !v).length : 0 };
  if (!data) return stats;
  if (!PAINT.length) PAINT.push(COLORS.white, COLORS.yellow, [0x1e, 0x5a, 0xc8].map((v) => lin(v / 255)), [0x96, 0x40, 0x38].map((v) => lin(v / 255)), [0xc4, 0xb9, 0xab].map((v) => lin(v / 255)), [0x9c, 0x99, 0x91].map((v) => lin(v / 255)));
  for (const l of data.lines) {
    const [col, width, dash, gap, wid] = l;
    const pts = l.slice(5);
    let ok = false;
    for (let i = 0; i < pts.length; i += 2) if (inside(pts[i], pts[i + 1])) { ok = true; break; }
    if (!ok) continue;
    geo.seed = waySeed(wid + Math.round(pts[0] * 7));
    // parking outlines and stop lines stay whole; longitudinal lines break at zebras and stencils
    const cuttable = width < 0.4 && wid !== 0;
    // (red: the coloured surface of a cycle lane, under the other paint)
    if (!dash && width === 0.12 && hf.walk) offKerb(pts, hf.walk);
    paintLine(geo, on(wid), pts, width, dash, gap, PAINT[col], col === 3 ? 5.5 : 6, null, cuttable ? mask : null);
    stats.lines++;
    if (tick && (stats.lines & 63) === 0) await tick();
  }
  for (const [wid, col, ...p] of data.strips || []) {
    if (!inside(p[0], p[1]) && !inside(p[p.length - 2], p[p.length - 1])) continue;
    geo.seed = waySeed(wid + Math.round(p[0] * 7));
    paintStrip(geo, on(wid), p, PAINT[col]);
    stats.strips++;
  }
  for (const c of data.zebras || []) {
    if (!inside(c[0], c[1]) && !inside(c[2], c[3])) continue;
    geo.seed = waySeed(c[6] + Math.round(c[0] * 7));
    const field = on(c[6]);
    // on the carriageway only; way 0: a walkway through a car park, whose ground is not a drawn street; a bridge deck is all street
    paintZebra(geo, field, c, PAINT[1], field !== hf ? null : c[6] ? hf.bar : hf.lotBar);
    stats.zebras++;
    if (tick && (stats.zebras & 31) === 0) await tick();
  }
  for (let gi = 0; gi < data.glyphs.length; gi++) {
    const [type, x, z, dx, dz, len, wid, col, way] = data.glyphs[gi];
    if ((glyphOk && !glyphOk[gi]) || !inside(x, z)) continue;
    geo.seed = waySeed(way + Math.round(x * 13 + z * 7));
    drawGlyph(geo, on(way), type, x, z, dx, dz, len, wid, PAINT[col]);
    stats.glyphs++;
    if (tick && (stats.glyphs & 63) === 0) await tick();
  }
  geo.seed = 0;
  return stats;
}

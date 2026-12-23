// Swiss road markings (SSV ch. 6) laid out by pipeline/roads/markings.py (markings.json.gz), draped here
// into the shared `markings` geometry group (vertex colour = paint; the road shader wears it).
//   lines   [colour, width, dash, gap, wayId, x0, z0, ...]    glyphs [type, x, z, dx, dz, length, width, colour, wayId]
// Glyphs are drawn in their own frame: u across (−0.5..0.5 of the width, + = right of the reading
// direction), v along (0 = the end nearest the driver .. 1 of the length). Lettering is elongated the way
// road text is, so strokes are defined in glyph units and stretched with it.
import { OFF, LV, PAINT_UP, COLORS, waySeed } from './build.js';

// paint colours: white, yellow, blue (zone bleue); filled on first use (build.js imports this module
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
  3: [R([[0, 0.84], [0.16, 1], [0.84, 1], [1, 0.84], [1, 0.64], [0.84, 0.53], [0.36, 0.53]]), R([[0.84, 0.53], [1, 0.42], [1, 0.16], [0.84, 0], [0.16, 0], [0, 0.16]])],
  0: [R([[0.18, 0], [0.82, 0], [1, 0.16], [1, 0.84], [0.82, 1], [0.18, 1], [0, 0.84], [0, 0.16], [0.18, 0]])],
};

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

// bicycle (side view lying along the road), metres in a 1.0 × 1.7 box, u from −0.5
const circle = (cu, cv, ru, rv, n = 9) => Array.from({ length: n + 1 }, (_, k) => [cu + ru * Math.cos((k / n) * 2 * Math.PI), cv + rv * Math.sin((k / n) * 2 * Math.PI)]);
const BIKE = (() => {
  const s = (pts) => pts.map(([u, v]) => [u / 1.0 - 0.5, v / 1.7]);
  const r = 0.31;
  return {
    strokes: [
      s(circle(0.3, 0.36, r, r)), s(circle(0.3, 1.34, r, r)),
      s([[0.3, 0.36], [0.3, 0.8], [0.8, 0.66], [0.3, 0.36]]),          // chain stay, seat tube, seat stay
      s([[0.3, 0.8], [0.78, 1.18], [0.8, 0.66]]),                       // down tube, top tube
      s([[0.3, 1.34], [0.86, 1.2], [0.98, 1.14]]),                      // fork, stem
      s([[0.86, 0.56], [0.86, 0.78]]),                                  // saddle
      s([[0.98, 1.02], [0.98, 1.24]]),                                  // handlebar
    ],
    th: [0.1, 0.1 / 1.7],
  };
})();

// lane arrows (6.06), metres in a box 5 m long, u in m (scaled by width / 1.0)
function arrowShapes(code) {
  const polys = [];   // filled polygons (convex pieces), [u, v] in metres, u = 0 the lane centre
  const shaft = (u0, v0, u1, v1, w = 0.075) => {
    const dx = u1 - u0, dv = v1 - v0, l = Math.hypot(dx, dv), nu = -dv / l * w, nv = dx / l * w;
    polys.push([[u0 + nu, v0 + nv], [u1 + nu, v1 + nv], [u1 - nu, v1 - nv], [u0 - nu, v0 - nv]]);
  };
  const head = (u, v, du, dv, L = 1.3, hw = 0.34) => {
    // tip at (u, v), pointing (du, dv): two barbs and a notch
    const bu = u - du * L, bv = v - dv * L, nu = -dv, nv = du;
    const nU = u - du * L * 0.8, nV = v - dv * L * 0.8;
    polys.push([[u, v], [bu + nu * hw, bv + nv * hw], [nU, nV]]);
    polys.push([[u, v], [nU, nV], [bu - nu * hw, bv - nv * hw]]);
  };
  const S = code.includes('S');
  if (S) { shaft(0, 0, 0, 3.8); head(0, 5, 0, 1); }
  for (const [ch, sg] of [['L', -1], ['R', 1]]) {
    if (!code.includes(ch)) continue;
    const v0 = S ? 1.5 : 2.5;                                  // where the branch leaves the shaft
    if (!S) shaft(0, 0, 0, v0 + 0.05);
    const bl = Math.hypot(0.55, 0.95), bu = (sg * 0.55) / bl, bv = 0.95 / bl;
    shaft(0, v0, sg * 0.55, v0 + 0.95);
    head(sg * 0.55 + bu * 1.15, v0 + 0.95 + bv * 1.15, bu, bv, 1.15, 0.3);
  }
  return polys.map((p) => p.map(([u, v]) => [u, v / 5]));
}
const ARROWS = {};

// ---------------------------------------------------------------------------------------- draping
const nrm = { x: 0, y: 1, z: 0 };
function put(geo, hf, x, z, level, color) {
  hf.getNormal(x, z, nrm);
  return geo.v(x, hf.getHeight(x, z) + OFF + level * LV + PAINT_UP, z, nrm.x, nrm.y, nrm.z, 0, 0, level, color);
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

/** Lateral offsets for a zebra bar: ends, middle, and every 0.25 m sample where the drawn surface under any
 *  row departs > 4 mm from the straight line between the kept neighbours (3 passes). */
function barColumns(hf, rows, hw) {
  const n = Math.max(2, Math.ceil((2 * hw) / 0.25));
  const U = [], keep = new Uint8Array(n + 1), Y = rows.map(() => new Float64Array(n + 1));
  for (let i = 0; i <= n; i++) U.push(-hw + (2 * hw * i) / n);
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
export function paintLine(geo, hf, pts, width, dash, gap, color, level = 6, clip = null) {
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
  const hw = width / 2, across = Math.max(1, Math.ceil(width / 1.5));
  let quads = 0;
  for (const [a, b] of runs) {
    if (clip) {   // zebra bars: only on the carriageway
      const m = at((a + b) / 2);
      if (!clip(m[0], m[1])) continue;
    }
    const ss = [a];
    for (let i = 1; i < n - 1; i++) if (cum[i] > a && cum[i] < b) ss.push(cum[i]);
    ss.push(b);
    const dense = [];
    for (let k = 0; k < ss.length - 1; k++) {
      const m = Math.max(1, Math.ceil((ss[k + 1] - ss[k]) / 3.1));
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
    let us = null;
    if (clip && dash && dash <= 1) us = barColumns(hf, rowsP, hw);
    else { us = []; for (let c = 0; c <= across; c++) us.push(-hw + (2 * hw * c) / across); }
    let prev = null;
    for (const [px, pz, tx, tz] of rowsP) {
      const row = [];
      for (const u of us) row.push(put(geo, hf, px - tz * u, pz + tx * u, level, color));
      if (prev) for (let c = 0; c < us.length - 1; c++) { geo.up(prev[c], row[c], prev[c + 1]); geo.up(prev[c + 1], row[c], row[c + 1]); quads++; }
      prev = row;
    }
  }
  return quads;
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
  if (type === 'BUS' || type === 'ZONE' || type === '30') strokes(textStrokes(type));
  else if (type === 'bike') strokes(BIKE);
  else if (type.startsWith('arrow')) {
    const code = type.slice(5);
    const shapes = ARROWS[code] || (ARROWS[code] = arrowShapes(code));
    // arrow u is in metres: scale by 1/width so W() maps it back
    polys(shapes.map((p) => p.map(([u, v]) => [u / wid * Math.min(1, wid / 0.9), v])));
  } else if (type === 'tooth') polys([[[-0.5, 0], [0.5, 0], [0, 1]]]);
  else if (type === 'tri') {
    const t = 0.22;
    // the base reads at a glance from the driver's seat: thicker along the road
    strokes({ strokes: [[[0, 0], [0.5, 1]], [[-0.5, 1], [0, 0]]], th: [t / wid, t / len] });
    strokes({ strokes: [[[0.5, 1], [-0.5, 1]]], th: [t / wid, 2.2 * t / len] });
  }
}

/** Everything in markings.json into `geo` (the markings group). Returns counts. */
export async function buildMarkings(geo, hf, data, inside, tick = null) {
  const stats = { lines: 0, glyphs: 0 };
  if (!data) return stats;
  if (!PAINT.length) PAINT.push(COLORS.white, COLORS.yellow, [0x1e, 0x5a, 0xc8].map((v) => lin(v / 255)));
  for (const l of data.lines) {
    const [col, width, dash, gap, wid] = l;
    const pts = l.slice(5);
    let ok = false;
    for (let i = 0; i < pts.length; i += 2) if (inside(pts[i], pts[i + 1])) { ok = true; break; }
    if (!ok) continue;
    geo.seed = waySeed(wid + Math.round(pts[0] * 7));
    // crossings (yellow 0.5 / 0.5 bars, ≥ 3 m long) stop at the kerbs
    const zebra = col === 1 && width >= 2.5 && dash > 0 && dash <= 1;
    paintLine(geo, hf, pts, width, dash, gap, PAINT[col], 6, zebra && hf.onCarriageway ? hf.onCarriageway : null);
    stats.lines++;
    if (tick && (stats.lines & 63) === 0) await tick();
  }
  for (const g of data.glyphs) {
    const [type, x, z, dx, dz, len, wid, col, way] = g;
    if (!inside(x, z)) continue;
    geo.seed = waySeed(way + Math.round(x * 13 + z * 7));
    drawGlyph(geo, hf, type, x, z, dx, dz, len, wid, PAINT[col]);
    stats.glyphs++;
    if (tick && (stats.glyphs & 63) === 0) await tick();
  }
  geo.seed = 0;
  return stats;
}

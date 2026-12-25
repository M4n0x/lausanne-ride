// Facet walls with real openings (Node-safe). A facet is a planar LOD2 wall: its triangles in wall coordinates
// (s → right facing the wall, y up). Openings (windows, doors, arcades) are cut out of those triangles (clipped
// against the rows/columns of the openings), arched heads get spandrel fills, and each opening gets a reveal of
// real depth with glass (or a dark void) at the back. The far LOD keeps the wall whole and lays flat dark panes
// just in front of it.
import { openingOutline, fan, band, hash } from './geom.js';

// stained-glass quarries: muted green-grey, amber, blue and rose tints on the leaded church glass
const TINTS = [[1.0, 1.12, 1.0], [1.5, 1.15, 0.6], [0.8, 1.0, 1.45], [1.3, 0.9, 0.85], [1.1, 1.1, 1.1]];

/** Clip a convex polygon [[s, y], ...] to the rectangle [s0, s1] × [y0, y1]. */
export function clipRect(poly, s0, s1, y0, y1) {
  let out = poly;
  const planes = [[1, 0, -s0], [-1, 0, s1], [0, 1, -y0], [0, -1, y1]]; // a·s + b·y + c ≥ 0 inside
  for (const [a, b, c] of planes) {
    if (!out.length) break;
    const inp = out;
    out = [];
    for (let i = 0; i < inp.length; i++) {
      const p = inp[i], q = inp[(i + 1) % inp.length];
      const dp = a * p[0] + b * p[1] + c, dq = a * q[0] + b * q[1] + c;
      if (dp >= 0) out.push(p);
      if ((dp >= 0) !== (dq >= 0)) { const t = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
  }
  return out;
}

/** Signed area of a 2D polygon (CCW > 0). */
const area2 = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };

/**
 * Wall triangles of a facet minus rectangular holes (each opening's bounding box).
 * tris: flat [s, y, s, y, s, y, ...]; holes: [{ s0, s1, y0, y1 }]. Emits CCW polygons via emit(poly).
 */
export function cutWall(tris, holes, emit) {
  const ys = new Set();
  for (const h of holes) { ys.add(h.y0); ys.add(h.y1); }
  const rows = [...ys].sort((a, b) => a - b);
  const bands = [];
  let prev = -1e9;
  for (const y of rows) { bands.push([prev, y]); prev = y; }
  bands.push([prev, 1e9]);
  for (const [ya, yb] of bands) {
    if (yb - ya < 1e-4) continue;
    const ym = (ya + yb) / 2;
    const cuts = holes.filter((h) => h.y0 < ym && h.y1 > ym).map((h) => [h.s0, h.s1]).sort((a, b) => a[0] - b[0]);
    const keep = [];
    let s = -1e9;
    for (const [a, b] of cuts) { if (a > s) keep.push([s, a]); s = Math.max(s, b); }
    keep.push([s, 1e9]);
    for (let t = 0; t < tris.length; t += 6) {
      let poly = [[tris[t], tris[t + 1]], [tris[t + 2], tris[t + 3]], [tris[t + 4], tris[t + 5]]];
      if (area2(poly) < 0) poly = [poly[0], poly[2], poly[1]];
      let ty0 = Math.min(poly[0][1], poly[1][1], poly[2][1]), ty1 = Math.max(poly[0][1], poly[1][1], poly[2][1]);
      if (ty1 <= ya || ty0 >= yb) continue;
      const ts0 = Math.min(poly[0][0], poly[1][0], poly[2][0]), ts1 = Math.max(poly[0][0], poly[1][0], poly[2][0]);
      for (const [a, b] of keep) {
        if (b <= ts0 || a >= ts1) continue;
        const c = clipRect(poly, a, b, ya, yb);
        if (c.length >= 3 && Math.abs(area2(c)) > 1e-5) emit(c);
      }
    }
  }
}

/** Coverage test of a facet's triangles: is (s, y) on the wall? */
export function makeCoverage(tris) {
  let s0 = Infinity, s1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < tris.length; i += 2) { s0 = Math.min(s0, tris[i]); s1 = Math.max(s1, tris[i]); y0 = Math.min(y0, tris[i + 1]); y1 = Math.max(y1, tris[i + 1]); }
  const inside = (s, y) => {
    for (let t = 0; t < tris.length; t += 6) {
      const ax = tris[t], ay = tris[t + 1], bx = tris[t + 2], by = tris[t + 3], cx = tris[t + 4], cy = tris[t + 5];
      const d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      if (Math.abs(d) < 1e-9) continue;
      const l1 = ((s - ax) * (cy - ay) - (cx - ax) * (y - ay)) / d, l2 = ((bx - ax) * (y - ay) - (s - ax) * (by - ay)) / d;
      if (l1 >= -1e-4 && l2 >= -1e-4 && l1 + l2 <= 1 + 1e-4) return true;
    }
    return false;
  };
  const rect = (a, b, c, d, step = 0.4) => {
    for (let y = c; y <= d + 1e-6; y += Math.min(step, Math.max(0.05, d - c))) {
      for (let s = a; s <= b + 1e-6; s += Math.min(step, Math.max(0.05, b - a))) if (!inside(s, y)) return false;
      if (d - c < 1e-6) break;
    }
    return inside(b, d) && inside(a, d) && inside(b, c) && inside(a, c);
  };
  // top of the wall at s (highest covered y, coarse)
  const topAt = (s) => { for (let y = y1; y >= y0; y -= 0.1) if (inside(s, y)) return y; return null; };
  return { inside, rect, topAt, s0, s1, y0, y1 };
}

/**
 * Emit a facet: the wall (holed in near LOD) + every opening (reveal, frame, glass, spandrels).
 * W: wall frame (s, y, c) → xyz. op: { s, w, y0, y1, shape, depth, frame, glazing: 'grid'|'tracery'|'door'|'void',
 *   bars: [cols, rows], wallMat, revealMat }.
 * mats: { wall, reveal, frame, glass, door } names of Builder parts; cols: colours.
 */
export function buildFacetWall(B, W, tris, openings, { lod = 'near', wallMat, wallCol, uv = null } = {}) {
  B.use(wallMat);
  const holes = lod === 'near' ? openings.map((o) => ({ s0: o.s - o.w / 2, s1: o.s + o.w / 2, y0: o.y0, y1: o.y1 })) : [];
  const prevUv = B.uvp;
  if (uv) B.uvp = uv;
  const put = (poly) => {
    // fan (clipped convex polygons are convex)
    for (let i = 1; i + 1 < poly.length; i++) B.tri(W(poly[0][0], poly[0][1], 0), W(poly[i][0], poly[i][1], 0), W(poly[i + 1][0], poly[i + 1][1], 0), wallCol(poly[0][1]));
  };
  if (holes.length) cutWall(tris, holes, put);
  else for (let t = 0; t < tris.length; t += 6) {
    let poly = [[tris[t], tris[t + 1]], [tris[t + 2], tris[t + 3]], [tris[t + 4], tris[t + 5]]];
    if (area2(poly) < 0) poly = [poly[0], poly[2], poly[1]];
    put(poly);
  }
  // spandrels of arched heads (near only: the hole is the bounding box)
  if (lod === 'near') for (const o of openings) {
    if (o.shape === 'rect') continue;
    const pts = openingOutline(o.s, o.w, o.y0, o.y1, o.shape, { seg: o.seg ?? 10 });
    const arc = pts.slice(2); // right springing … left springing
    const mid = arc.reduce((bi, p, i) => (p[1] > arc[bi][1] ? i : bi), 0);
    const R = [o.s + o.w / 2, o.y1], L = [o.s - o.w / 2, o.y1];
    const col = wallCol(o.y1);
    for (let i = 0; i < mid; i++) B.tri(W(R[0], R[1], 0), W(arc[i][0], arc[i][1], 0), W(arc[i + 1][0], arc[i + 1][1], 0), col);
    for (let i = mid; i + 1 < arc.length; i++) B.tri(W(L[0], L[1], 0), W(arc[i][0], arc[i][1], 0), W(arc[i + 1][0], arc[i + 1][1], 0), col);
  }
  B.uvp = prevUv;
}

/** Opening contents: reveal, glazing (frame + bars + glass) or door leaves, for the near LOD; a flat pane for far. */
export function buildOpening(B, W, o, { lod = 'near', revealMat, revealCol, frameCol, glassCol, doorCol, darkCol }) {
  if (o.glazing === 'leaded' && lod !== 'near') glassCol = [glassCol[0] * 0.8, glassCol[1] * 0.8, glassCol[2] * 0.85];
  const seg = o.seg ?? 10;
  const out = openingOutline(o.s, o.w, o.y0, o.y1, o.shape, { seg });
  if (lod !== 'near') {
    if (o.glazing === 'none') return;
    B.use('glass');
    const shrink = openingOutline(o.s, o.w - 0.06, o.y0 + 0.03, o.y1 - 0.03, o.shape, { seg: Math.min(seg, 6) });
    fan(B, W, shrink, 0.03, o.glazing === 'door' ? doorCol : o.glazing === 'void' || o.glazing === 'louvre' || o.glazing?.startsWith('recess') ? darkCol : glassCol);
    return;
  }
  const D = o.depth ?? 0.3;
  B.use(revealMat);
  { // reveals darken towards the glass
    const o0 = W(0, 0, 0), o1 = W(0, 0, -D), nx = (o1[0] - o0[0]) / D, nz = (o1[2] - o0[2]) / D;
    B.vm = (p) => 1 - 0.45 * Math.min(1, Math.max(0, ((p[0] - o0[0]) * nx + (p[2] - o0[2]) * nz) / D));
    band(B, W, out, -D, 0, revealCol, { outward: false });
    B.vm = null;
  }
  if (o.glazing === 'none') return;           // open: what stands behind it is drawn by its builder
  const back = -D + 0.04;
  if (o.glazing === 'void') { B.use('glass'); fan(B, W, out, -D, darkCol); return; }
  if (o.glazing === 'louvre') {
    B.use('glass'); fan(B, W, out, -D, darkCol);
    B.use('paint');
    const lc = [0.06, 0.045, 0.032];
    const top = o.y1 - o.w * 0.75;
    for (let y = o.y0 + 0.15; y < top; y += 0.32) B.quad(W(o.s - o.w / 2, y, -D * 0.5 - 0.12), W(o.s + o.w / 2, y, -D * 0.5 - 0.12), W(o.s + o.w / 2, y + 0.26, -D * 0.5 + 0.08), W(o.s - o.w / 2, y + 0.26, -D * 0.5 + 0.08), lc);
    return;
  }
  if (o.glazing === 'recess' || o.glazing === 'recessDoor') {
    // a loggia / arcade: shaded back wall at −D with shopfronts (or the entrance) — full-width glazing on a dark
    // stall riser, mullions, a transom and a dark fascia; the loggia ceiling is in shadow. o.fronts (arcade behind
    // free-standing columns): one shopfront per bay [[s, w, door?], ...] on a single continuous back wall
    B.use(revealMat);
    fan(B, W, out, -D, revealCol.map((q) => q * 0.55));
    const fronts = o.fronts ?? [[o.s, o.w - 0.3, o.glazing === 'recessDoor']];
    const c = -D + 0.02, cf = -D + 0.05, fc = [0.03, 0.03, 0.03], dark = [0.025, 0.024, 0.022];
    for (const [fs, fw, door] of fronts) {
      const x0 = fs - fw / 2, x1 = fs + fw / 2;
      const yb = o.y0 + (door ? 0.02 : 0.45), yt = Math.min(o.y1 - 1.3, o.y0 + 5.6);
      B.use('paint');
      if (!door) B.quad(W(x0, o.y0, c), W(x1, o.y0, c), W(x1, yb, c), W(x0, yb, c), dark); // stall riser
      B.quad(W(x0, yt, c), W(x1, yt, c), W(x1, yt + 0.9, c), W(x0, yt + 0.9, c), [0.05, 0.048, 0.045]); // fascia
      B.use('glass');
      B.quad(W(x0, yb, c), W(x1, yb, c), W(x1, yt, c), W(x0, yt, c), glassCol);
      B.use('paint');
      const ytr = door ? o.y0 + 3.4 : yb + (yt - yb) * 0.72;
      B.quad(W(x0, ytr, cf), W(x1, ytr, cf), W(x1, ytr + 0.08, cf), W(x0, ytr + 0.08, cf), fc);
      const nm = Math.max(2, Math.round(fw / 1.2));
      for (let k = 0; k <= nm; k++) { const x = x0 + (fw * k) / nm; B.quad(W(x - 0.04, yb, cf), W(x + 0.04, yb, cf), W(x + 0.04, yt, cf), W(x - 0.04, yt, cf), fc); }
    }
    // loggia ceiling (soffit) at the top of the opening, dark
    B.use(revealMat);
    B.quad(W(o.s - o.w / 2, o.y1, -D), W(o.s + o.w / 2, o.y1, -D), W(o.s + o.w / 2, o.y1, 0), W(o.s - o.w / 2, o.y1, 0), revealCol.map((q) => q * 0.4));
    return;
  }
  if (o.glazing === 'door') {
    B.use('paint');
    fan(B, W, out, back, doorCol);
    // panels: two leaves, raised panels as thin boxes
    const w = o.w, h = o.y1 - o.y0;
    for (const sg of [-1, 1]) {
      const a0 = o.s + sg * 0.04, a1 = o.s + sg * (w / 2 - 0.08);
      const lo = Math.min(a0, a1), hi = Math.max(a0, a1);
      for (const [b0, b1] of [[o.y0 + 0.15, o.y0 + h * 0.38], [o.y0 + h * 0.44, o.y0 + Math.min(h * 0.86, (o.shape === 'rect' ? h : h - w / 2) - 0.1)]]) {
        if (b1 - b0 < 0.2) continue;
        const F = (a, b, c) => W(a, b, c);
        B.quad(F(lo + 0.08, b0, back + 0.03), F(hi - 0.08, b0, back + 0.03), F(hi - 0.08, b1, back + 0.03), F(lo + 0.08, b1, back + 0.03), doorCol);
      }
    }
    return;
  }
  // glass + frame (frame = ring 6 cm wide inside the outline) + glazing bars
  const [nc, nr] = o.bars ?? [2, 3];
  const topRect = o.shape === 'rect' ? o.y1 : o.shape === 'seg' ? o.y1 - Math.min(o.w * 0.18, o.y1 - o.y0) : o.shape === 'round' ? o.y1 - o.w / 2 : o.y1 - o.w * 0.75;
  B.use('glass');
  if (o.glazing === 'leaded') {
    // leaded lights: one quarry panel per lead cell, each a slightly different tint (reads as stained glass
    // between the dark leads, with the sky reflected by the glass material on top)
    frameCol = [0.03, 0.03, 0.028];
    const cg = back - 0.02, seed = o.s * 13.1 + o.y0 * 7.7;
    const tint = (k) => { const t = TINTS[Math.floor(hash(seed + k) * TINTS.length)], v = 0.8 + 0.4 * hash(seed + k * 3.3); return glassCol.map((q, i) => q * t[i] * v); };
    for (let i = 0; i < nc; i++) for (let j = 0; j < nr; j++) {
      const a0 = o.s - o.w / 2 + (o.w * i) / nc, a1 = o.s - o.w / 2 + (o.w * (i + 1)) / nc;
      const y0 = o.y0 + ((topRect - o.y0) * j) / nr, y1 = o.y0 + ((topRect - o.y0) * (j + 1)) / nr;
      B.quad(W(a0, y0, cg), W(a1, y0, cg), W(a1, y1, cg), W(a0, y1, cg), tint(i * 31 + j));
    }
    if (o.shape !== 'rect') {
      const head = [[o.s + o.w / 2, topRect], ...out.filter((q) => q[1] > topRect + 1e-4), [o.s - o.w / 2, topRect]];
      if (head.length >= 3) fan(B, W, head, cg, tint(999));
    }
  } else fan(B, W, out, back - 0.02, glassCol);
  B.use('paint');
  const inner = openingOutline(o.s, o.w - 0.18, o.y0 + 0.09, o.y1 - 0.09, o.shape, { seg });
  const n = out.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    B.quad(W(out[i][0], out[i][1], back), W(inner[i][0], inner[i][1], back), W(inner[j][0], inner[j][1], back), W(out[j][0], out[j][1], back), frameCol);
  }
  const bw = o.glazing === 'leaded' ? 0.02 : 0.045;
  const c = back + 0.012;
  for (let k = 1; k < nc; k++) {
    const a = o.s - o.w / 2 + (o.w * k) / nc;
    const top = o.shape === 'rect' ? o.y1 : topRect + (o.y1 - topRect) * Math.sqrt(Math.max(0, 1 - ((a - o.s) / (o.w / 2)) ** 2)) - 0.02;
    B.quad(W(a - bw, o.y0, c), W(a + bw, o.y0, c), W(a + bw, top, c), W(a - bw, top, c), frameCol);
  }
  for (let k = 1; k < nr; k++) {
    const y = o.y0 + ((topRect - o.y0) * k) / nr;
    const bwy = k === nr - 1 && o.transom ? 0.06 : bw;
    B.quad(W(o.s - o.w / 2, y - bwy, c), W(o.s + o.w / 2, y - bwy, c), W(o.s + o.w / 2, y + bwy, c), W(o.s - o.w / 2, y + bwy, c), frameCol);
  }
  if (o.shape !== 'rect' && nr > 0) {
    // transom at the springing line
    B.quad(W(o.s - o.w / 2, topRect - 0.04, c), W(o.s + o.w / 2, topRect - 0.04, c), W(o.s + o.w / 2, topRect + 0.04, c), W(o.s - o.w / 2, topRect + 0.04, c), frameCol);
  }
}

// Vehicle bodies, built in code (Node-safe: plain typed arrays). Owner: metro agent.
//
// Car frame: x lateral, y up (0 = top of rail / running surface), z along the car, cab at −z
// (models face −z, §3). One body per vehicle type; the livery (windows, doors, bands, lights) is drawn
// per pixel in the shader (material.js) from the object-space position, so it stays sharp at 2 m.
//
// Types (reference photos in reports/metro/ref/, see reports/metro/README.md):
//   m2   Be 8/8 (Alstom, rubber-tyred, 2 cars × 15.34 m, 2.45 m wide): m2/body.js, m2/livery.js
//   m1   Bem 4/6 (TSOL, 2 sections × 15.45 m, 2.65 m wide, pantograph), flat front
//   tram Stadler Tramlink (45 m, 7 modules, 2.65 m wide, low floor), raked bulbous nose
// The tram uses one geometry for every module: `aZFlat` / `aNormalFlat` give the flat-ended variant
// (middle modules) selected per instance in the vertex shader.

import { LEN, HW, BOTTOM, TOP } from './m2/shape.js';
import { buildBody } from './m2/body.js';

export const PART = { BODY: 0, UNDER: 1, METAL: 2, BELLOWS: 3, FACE: 4, WHEEL: 5 };

export const TYPES = {
  m2: { len: LEN, w: 2 * HW, b: BOTTOM, h: TOP, // its shape: m2/
    cars: [{ len: LEN, cab: 'front' }, { len: LEN, cab: 'rear' }], gap: 0.6, bogie: 2.6 },
  m1: { len: 15.45, w: 2.65, b: 0.62, h: 3.52, r: 0.3, rake: 0.16, rakeY: 1.3, rc: 0.32, nose: 0.7,
    // a double unit (2 × Bem 4/6) in service at peak, as photographed at Lausanne-Flon (211 + 214)
    cars: [{ len: 15.45, cab: 'front' }, { len: 15.45, cab: 'rear' }, { len: 15.45, cab: 'front' }, { len: 15.45, cab: 'rear' }],
    gap: 0.45, bogie: 2.4, pantograph: true },
  tram: { len: 7.6, w: 2.65, b: 0.24, h: 3.36, r: 0.34, rake: 0.95, rakeY: 0.85, rc: 0.85, nose: 1.4,
    cars: [{ len: 7.6, cab: 'front' }, { len: 5.2, mid: true }, { len: 7.0, mid: true }, { len: 5.2, mid: true },
      { len: 7.0, mid: true }, { len: 5.2, mid: true }, { len: 7.6, cab: 'rear' }], gap: 0.14, bogie: 1.9, pantograph: true },
};

/** total length of a unit (sum of cars + gaps) */
export function unitLength(type) {
  const T = TYPES[type];
  return T.cars.reduce((a, c) => a + c.len, 0) + T.gap * (T.cars.length - 1);
}

/** half cross-section, bottom centre → roof centre: [[x, y], ...] */
export function profile(T) {
  const hw = T.w / 2, b = T.b, h = T.h, r = T.r;
  const P = [[0, b], [hw - 0.07, b], [hw - 0.015, b + 0.03], [hw, b + 0.09], [hw, b + 0.45], [hw, 1.15], [hw, 1.7],
    [hw - 0.012, 2.25], [hw - 0.03, 2.65]];
  const ys = h - r - 0.07, cx = hw - 0.045 - r;
  for (let k = 0; k <= 7; k++) {
    const a = (k / 7) * (Math.PI / 2);
    P.push([cx + Math.cos(a) * (r + 0.015), ys + Math.sin(a) * r]);
  }
  P.push([cx * 0.5, h - 0.015], [0, h]);
  return P;
}

/** nose: how far (m) the front surface sits behind the z = −L/2 plane at (x, y) */
export function noseOffset(T, x, y) {
  const hw = T.w / 2;
  let d = 0;
  // windscreen rake: lower front vertical, glass leaning back
  if (y > T.rakeY) d += T.rake * Math.pow((y - T.rakeY) / (T.h - T.rakeY), 1.6);
  // bumper / apron slightly recessed at the very bottom
  if (y < T.b + 0.25) d += 0.05 * (1 - (y - T.b) / 0.25);
  // plan-view corner rounding
  const ax = Math.abs(x);
  if (ax > hw - T.rc) { const u = ax - (hw - T.rc); d += T.rc - Math.sqrt(Math.max(T.rc * T.rc - u * u, 0)); }
  // roof edge rounding in elevation
  if (y > T.h - 0.3) { const u = (y - (T.h - 0.3)) / 0.3; d += 0.3 * (1 - Math.sqrt(Math.max(1 - u * u, 0))); }
  return d;
}

class Builder {
  constructor() { this.pos = []; this.zf = []; this.part = []; this.index = []; this.n = 0; }
  v(x, y, z, part, zflat = z) { this.pos.push(x, y, z); this.zf.push(zflat); this.part.push(part); return this.n++; }
  tri(a, b, c) { this.index.push(a, b, c); }
  quad(a, b, c, d) { this.index.push(a, b, c, a, c, d); }
  /** axis-aligned box (own vertices, flat shading) */
  box(x0, y0, z0, x1, y1, z1, part) {
    const F = [
      [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], // +x
      [[x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0]], // −x
      [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], // +y
      [[x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1]], // −y
      [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], // +z
      [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], // −z
    ];
    for (const f of F) {
      const i = f.map((p) => this.v(p[0], p[1], p[2], part));
      this.quad(i[0], i[1], i[2], i[3]);
    }
  }
  /** cylinder along x (wheels), smooth sides */
  cylX(x0, x1, y, z, r, part, seg = 14) {
    const a0 = [], a1 = [];
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      a0.push(this.v(x0, y + Math.cos(a) * r, z + Math.sin(a) * r, part));
      a1.push(this.v(x1, y + Math.cos(a) * r, z + Math.sin(a) * r, part));
    }
    for (let k = 0; k < seg; k++) { const k1 = (k + 1) % seg; this.quad(a0[k], a0[k1], a1[k1], a1[k]); }
    const c0 = this.v(x0, y, z, part), c1 = this.v(x1, y, z, part);
    for (let k = 0; k < seg; k++) { const k1 = (k + 1) % seg; this.tri(c0, a0[k1], a0[k]); this.tri(c1, a1[k], a1[k1]); }
  }
}

/** smooth normals per index set (degenerate triangles contribute nothing) */
function normals(pos, index, zOverride) {
  const n = new Float32Array(pos.length);
  const P = (i, k) => (k === 2 && zOverride ? zOverride[i] : pos[3 * i + k]);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t + 1], c = index[t + 2];
    const ux = P(b, 0) - P(a, 0), uy = P(b, 1) - P(a, 1), uz = P(b, 2) - P(a, 2);
    const vx = P(c, 0) - P(a, 0), vy = P(c, 1) - P(a, 1), vz = P(c, 2) - P(a, 2);
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const i of [a, b, c]) { n[3 * i] += nx; n[3 * i + 1] += ny; n[3 * i + 2] += nz; }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
  }
  return n;
}

/**
 * Body geometry of one car of `type` with length L (cab at −z, flat coupled end at +z).
 * Returns { position, normal, zFlat, normalFlat, part, index, triangles }.
 */
export function buildCar(type, L = TYPES[type].len) {
  const T = TYPES[type];
  const B = new Builder();
  if (type === 'm2') return finish(B, buildBody(B));
  const half = profile(T);
  // full outline loop: right half bottom→top, then left half top→bottom (no duplicate centre points)
  const loop = half.map(([x, y]) => [x, y]);
  for (let k = half.length - 2; k >= 1; k--) loop.push([-half[k][0], half[k][1]]);
  const N = loop.length;
  const zF = -L / 2, zR = L / 2;
  // --- side surface: rings along z, clamped behind the nose surface
  const rings = [0, 0.04, 0.1, 0.18, 0.3, 0.45, 0.65, 0.9, 1.25, 1.7];
  const zs = rings.map((d) => zF + d * T.nose);
  zs.push(zR - 0.25, zR - 0.08, zR);
  const grid = [];
  for (const rz of zs) {
    const row = [];
    for (const [x, y] of loop) {
      const z = Math.max(rz, zF + noseOffset(T, x, y));
      row.push(B.v(x, y, z, PART.BODY, rz <= zF ? zF : rz));
    }
    grid.push(row);
  }
  // the rear 8 cm curl in slightly (rounded end edge)
  for (let k = 0; k < N; k++) {
    const i = grid[grid.length - 1][k];
    B.pos[3 * i] *= 0.985; B.pos[3 * i + 1] = T.b + (B.pos[3 * i + 1] - T.b) * 0.99;
  }
  for (let r = 0; r < grid.length - 1; r++) {
    for (let k = 0; k < N; k++) {
      const k1 = (k + 1) % N;
      B.quad(grid[r][k], grid[r][k1], grid[r + 1][k1], grid[r + 1][k]); // outward (CCW seen from outside)
    }
  }
  const sideEnd = B.index.length;
  // --- nose face: polar grid from the face centre to the outline (own vertices → crisp edge)
  const cy = (T.b + T.h) * 0.48;
  const radii = [0, 0.3, 0.55, 0.75, 0.88, 0.96, 1];
  const face = [];
  for (const r of radii) {
    const row = [];
    for (const [ox, oy] of loop) {
      const x = ox * r, y = cy + (oy - cy) * r;
      row.push(B.v(x, y, zF + noseOffset(T, x, y), PART.FACE, zF));
    }
    face.push(row);
  }
  for (let r = 0; r < face.length - 1; r++) {
    for (let k = 0; k < N; k++) {
      const k1 = (k + 1) % N;
      B.quad(face[r][k], face[r][k1], face[r + 1][k1], face[r + 1][k]);
    }
  }
  // --- rear cap (flat, slightly inset) + bellows
  const capC = B.v(0, cy, zR, PART.BODY);
  const cap = loop.map(([x, y]) => B.v(x * 0.985, T.b + (y - T.b) * 0.99, zR, PART.BODY));
  for (let k = 0; k < N; k++) B.tri(capC, cap[k], cap[(k + 1) % N]);
  const faceEnd = B.index.length;
  const bw = type === 'tram' ? T.w / 2 - 0.13 : Math.min(T.w / 2 - 0.25, 0.95), gb = type === 'tram' ? T.b + 0.08 : T.b + 0.25, gt = type === 'tram' ? T.h - 0.12 : T.h - 0.45;
  B.box(-bw, gb, zR - 0.02, bw, gt, zR + (type === 'tram' ? T.gap : T.gap * 0.5) + 0.02, PART.BELLOWS);
  // --- undercarriage: skirt box, bogies, wheels
  const hw = T.w / 2;
  B.box(-hw + 0.18, Math.max(0.12, T.b - 0.32), zF + T.nose * 0.8, hw - 0.18, T.b + 0.02, zR - 0.4, PART.UNDER);
  for (const bz of [zF + T.bogie + 0.3, zR - T.bogie]) {
    if (type === 'tram' && L < 6) break; // tram short modules hang between their neighbours (no bogie)
    B.box(-hw + 0.3, 0.2, bz - 1.1, hw - 0.3, Math.max(T.b, 0.5), bz + 1.1, PART.UNDER);
    const wr = type === 'm1' ? 0.36 : 0.24;
    const wx = 0.72;
    for (const dz of [-0.85, 0.85]) {
      B.cylX(wx - 0.16, wx, wr, bz + dz, wr, PART.WHEEL);
      B.cylX(-wx, -wx + 0.16, wr, bz + dz, wr, PART.WHEEL);
    }
  }
  // --- roof equipment
  if (T.pantograph && (type === 'm1' ? true : L > 7.2)) {
    const pz = type === 'm1' ? zR - 4.2 : zF + 3.4;
    const top = T.h;
    B.box(-0.55, top, pz - 0.7, 0.55, top + 0.18, pz + 0.7, PART.METAL); // base frame
    // diamond arms (folded slightly), collector head
    const armH = type === 'm1' ? 1.7 : 1.55;
    for (const s of [-1, 1]) {
      B.box(-0.05, top + 0.18, pz + s * 0.55 - 0.03, 0.05, top + 0.18 + armH * 0.5, pz + s * 0.55 + 0.03, PART.METAL);
    }
    B.box(-0.04, top + 0.18 + armH * 0.5 - 0.04, pz - 0.6, 0.04, top + 0.18 + armH * 0.5 + 0.04, pz + 0.6, PART.METAL);
    B.box(-0.04, top + 0.18 + armH * 0.5, pz - 0.03, 0.04, top + 0.18 + armH, pz + 0.03, PART.METAL);
    B.box(-0.85, top + 0.18 + armH, pz - 0.12, 0.85, top + 0.24 + armH, pz + 0.12, PART.METAL); // pan head
    // roof boxes (traction / AC)
    B.box(-0.8, top - 0.05, pz + 1.0, 0.8, top + 0.32, pz + 3.0, PART.METAL);
  }
  if (type === 'tram' && L > 6.5) {
    B.box(-0.95, T.h - 0.05, -L / 2 + 1.8, 0.95, T.h + 0.28, L / 2 - 0.4, PART.BODY); // roof fairing
  }
  return finish(B, { sideEnd, faceEnd });
}

/** `seams`: pairs of vertices of two surfaces that meet without an edge */
function finish(B, { sideEnd, faceEnd, seams = [] }) {
  const position = Float32Array.from(B.pos);
  const zFlat = Float32Array.from(B.zf);
  const index = (B.n > 65535 ? Uint32Array : Uint16Array).from(B.index);
  const normal = normals(position, index);
  for (const [a, b] of seams) { const n = [0, 1, 2].map((c) => normal[a * 3 + c] + normal[b * 3 + c]), l = Math.hypot(...n) || 1; for (const v of [a, b]) for (let c = 0; c < 3; c++) normal[v * 3 + c] = n[c] / l; }
  const normalFlat = normals(position, index, zFlat);
  return { position, normal, zFlat, normalFlat, part: Float32Array.from(B.part), index, triangles: index.length / 3,
    sideEnd, faceEnd };
}

/**
 * Lay out the cars of a unit at front arc length sFront (moving towards +s): returns per car
 * {sMid, sA, sB, flip, len, mid} with pivots sA (front) and sB (back) where the body is supported.
 */
export function carLayout(type) {
  const T = TYPES[type];
  const out = [];
  let off = 0;
  for (const c of T.cars) {
    const piv = Math.min(T.bogie + 0.3, c.len * 0.35);
    out.push({ off: off + c.len / 2, len: c.len, flip: c.cab === 'rear', mid: !!c.mid, piv: c.len / 2 - piv, cab: c.cab || null });
    off += c.len + T.gap;
  }
  return out;
}

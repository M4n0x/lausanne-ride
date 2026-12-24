// Roofs: one colour and material per building, chimneys, dormers, skylights, roof boxes (pipeline/buildings/roofs.py).
// Data: public/data/buildings/roofs.bin.gz (format in write() there), loaded together with the building meshes.
//   dressRoofs()  runs on every decoded chunk before the groups are merged: gives the roof vertices their building's
//                 colour and material code and appends the parts as ordinary triangles of that building. So the parts
//                 share the buildings' draw calls, shader, shadows and hiding (ARCHITECTURE 5.6), and cost no program.
//   createRoofEdges()  gutters with their fascia, ridge and hip tiles, chimney caps and pots: instances near the camera, made
//                 after `ready` from the roof triangles themselves (nothing to download).
// The material code sits in ext.z of a roof vertex (0 = none, older data); facade.js draws it.
import { SHADOW_NEAR_LAYER } from '../sky/math.js';
import { isHiddenAt, partsById, hideStamp } from './hide.js';

export const ROOF_FILE = 'buildings/roofs.bin.gz';
export const ROOF = { TILE: 1, SLATE: 2, METAL: 3, GRAVEL: 4, GREEN: 5, RENDER: 6, BRICK: 7, CAP: 8, WINDOW: 9, CHEEK: 10, GLASS: 11 };
export const PART = { CHIMNEY: 0, DORMER: 1, SKYLIGHT: 2, BOX: 3 };
const X0 = -1280, Z0 = -1530;
const FLAT_NY = 0.97;       // = roofs.py
const F_SHED = 2048;

export function parseRoofs(buf) {
  const dv = new DataView(buf), b = new Uint8Array(buf);
  if (String.fromCharCode(...b.subarray(0, 4)) !== 'CMR1') throw new Error('roofs: bad magic');
  const n = dv.getUint32(4, true), m = dv.getUint32(8, true);
  let o = 12;
  const u16 = (k) => { const a = new Uint16Array(k); for (let i = 0; i < k; i++, o += 2) a[i] = dv.getUint16(o, true); return a; };
  const u8 = (k) => { const a = b.slice(o, o + k); o += k; return a; };
  const ids = u16(n), codes = u8(n), rgb = Array.from({ length: 6 }, () => u8(n));
  const looks = new Map();
  for (let i = 0; i < n; i++) {
    looks.set(ids[i], { id: ids[i], pitched: [codes[i] & 15, rgb[0][i], rgb[1][i], rgb[2][i]], flat: [codes[i] >> 4, rgb[3][i], rgb[4][i], rgb[5][i]], parts: [] });
  }
  if (o & 1) o++;
  const x = u16(m), z = u16(m), y = u16(m), bld = u16(m), h = u8(m), kind = u8(m), w = u8(m), d = u8(m), t = u8(m), s = u8(m);
  for (let i = 0; i < m; i++) {
    looks.get(bld[i])?.parts.push({ kind: kind[i], x: X0 + x[i] / 20, y: 360 + y[i] / 50, z: Z0 + z[i] / 20, heading: h[i] / 256 * 2 * Math.PI,
      w: w[i] / 20, d: d[i] / 20, h: t[i] / 20, slope: s[i] / 50 });
  }
  return { looks, count: m };
}

const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const RENDER_TONES = [[196, 188, 174], [176, 168, 155], [206, 200, 190], [160, 153, 143], [188, 172, 152]];
const WOOD = [[122, 116, 106], [150, 140, 126], [96, 84, 74], [168, 160, 148]];

// (w17) The shader lays tiles, seams and streaks along the slope of a roof, which it only knows to 3 parts in 10,000. Measured from
// the middle of the map that is up to 40 cm: neighbouring pixels fell on different tiles, and every roof out at Ouchy was grain. So
// each roof vertex carries a corner of its own building as origin, whole metres + ORIGIN, in two values a roof has no use for. The
// blocks of the old town are one building of up to 300 m: from LONG metres on every slope brings a corner of its own.
export const ORIGIN = 2000, LONG = 40;

/** Triangle buffer that quads and triangles are pushed into: world positions, one look per face. */
class Soup {
  constructor() { this.pos = []; this.col = []; this.ext = []; this.idx = []; this.size = []; this.at = [0, 0]; }
  /** P: corners counter-clockwise from outside; look [code, r, g, b]; uv per corner (m); W, H of a window face. */
  face(P, look, size, uv = null, W = 0, H = 0) {
    const v0 = this.pos.length / 4;
    P.forEach((p, i) => {
      this.pos.push(p[0], p[1], p[2], uv ? uv[i][0] : this.at[0] / 100);
      this.col.push(look[1], look[2], look[3], this.seed);
      this.ext.push(uv ? Math.round((uv[i][1] + 100) * 100) : this.at[1], Math.min(1023, Math.round(W * 100)), look[0], Math.round(H * 100));
    });
    for (let i = 2; i < P.length; i++) { this.idx.push(v0, v0 + i - 1, v0 + i); this.size.push(size); }
  }
}

// size of a part that stays out of the aerial shadow proxies (< SHADOW_AREA): its shadow is a texel or two there
const NO_PROXY = 1.9;

/** Triangles of one building's parts. `size` of a face (m²) decides from how far it is still drawn (FAR_AREA, SHADOW_AREA). */
function buildParts(S, look, era) {
  for (const [i, p] of look.parts.entries()) {
    const o = [Math.sin(p.heading), -Math.cos(p.heading)], t = [-o[1], o[0]];   // outward (downslope), along
    const at = (a, out, y) => [p.x + t[0] * a + o[0] * out, y, p.z + t[1] * a + o[1] * out];
    S.at = [Math.round(p.x) + ORIGIN, Math.round(p.z) + ORIGIN];
    const box = (w, d, y0, y1, side, top, size, uv = null) => {
      const a = w / 2, b = d / 2;
      for (const [q, r] of [[[-a, b], [a, b]], [[a, b], [a, -b]], [[a, -b], [-a, -b]], [[-a, -b], [-a, b]]]) {
        S.face([at(q[0], q[1], y0), at(q[0], q[1], y1), at(r[0], r[1], y1), at(r[0], r[1], y0)], side, size, uv);
      }
      if (top) S.face([at(-a, b, y1), at(-a, -b, y1), at(a, -b, y1), at(a, b, y1)], top, size);
    };
    const r = hash(look.id, i), r2 = hash(look.id, 7.7);
    if (p.kind === PART.CHIMNEY) {
      const brick = era <= 3 && r < 0.16;
      const tone = RENDER_TONES[Math.floor((r2 * 0.7 + r * 0.3) * RENDER_TONES.length)];
      const top = p.y + p.h;
      // the cap is a painted band here (v = metres below the top); near the camera createRoofEdges adds the real slab
      const y0 = p.y - (p.slope * p.d) / 2 - 0.35, H = top - y0;
      box(p.w, p.d, y0, top, brick ? [ROOF.BRICK, 126, 82, 68] : [ROOF.RENDER, ...tone], [ROOF.CAP, 104, 98, 92], Math.min(NO_PROXY, p.w * p.h),
        [[0, -H], [0, 0], [0, 0], [0, -H]]);
    } else if (p.kind === PART.BOX) {
      box(p.w, p.d, p.y - 0.3, p.y + p.h, r < 0.5 ? [ROOF.RENDER, 172, 170, 166] : [ROOF.RENDER, 146, 148, 150], look.flat, p.w * p.h);
    } else if (p.kind === PART.SKYLIGHT) {
      const k = Math.hypot(1, p.slope), a = p.w / 2, b = p.d / 2, up = 0.07;
      const q = (u, out) => at(u, out - (up * p.slope) / k * -1, p.y - out * p.slope + up / k);
      S.face([q(-a, b), q(-a, -b), q(a, -b), q(a, b)], [ROOF.GLASS, 70, 78, 88], p.w * p.d * 0.5, [[-a, -b], [-a, b], [a, b], [a, -b]], p.w, p.d);
    } else if (p.slope > 0.2) {
      const s = p.slope, w = p.w, a = w / 2, size = Math.min(NO_PROXY, w * p.h);
      const gable = w <= 2.6 && r2 < (era <= 2 ? 0.75 : 0.45);
      const gh = gable ? Math.min(0.36 * w, 0.85) : 0;
      const hw = Math.max(0.85, p.h - gh * 0.6);
      const y0 = p.y - 0.12, y1 = p.y + hw;
      const wood = [ROOF.WINDOW, ...WOOD[Math.floor(r2 * WOOD.length)]], cheek = [ROOF.CHEEK, wood[1] * 0.9, wood[2] * 0.9, wood[3] * 0.92];
      const H = y1 - y0;
      S.face([at(-a, 0, y0), at(-a, 0, y1), at(a, 0, y1), at(a, 0, y0)], wood, size, [[0, 0], [0, H], [w, H], [w, 0]], w, H);
      const back = hw / s;
      S.face([at(-a, 0, y0), at(-a, -back, y1), at(-a, 0, y1)], cheek, size * 0.6);
      S.face([at(a, 0, y0), at(a, 0, y1), at(a, -back, y1)], cheek, size * 0.6);
      const ov = 0.16, fr = 0.2;
      if (gable) {
        S.face([at(-a, 0, y1), at(0, 0, y1 + gh), at(a, 0, y1)], cheek, size * 0.6);
        const drop = (ov * gh) / a, rb = (hw + gh) / s + 0.1, eb = (hw - drop) / s + 0.1;
        S.face([at(-a - ov, fr, y1 - drop), at(-a - ov, -eb, y1 - drop), at(0, -rb, y1 + gh), at(0, fr, y1 + gh)], look.pitched, size);
        S.face([at(a + ov, fr, y1 - drop), at(0, fr, y1 + gh), at(0, -rb, y1 + gh), at(a + ov, -eb, y1 - drop)], look.pitched, size);
      } else {
        const rise = Math.min(0.3 * s, 0.35), len = hw / (s - rise) + 0.1;
        S.face([at(-a - ov, fr, y1 - fr * rise + 0.03), at(-a - ov, -len, y1 + len * rise + 0.03), at(a + ov, -len, y1 + len * rise + 0.03), at(a + ov, fr, y1 - fr * rise + 0.03)], look.pitched, size);
      }
    }
  }
}

/**
 * Colour the roof vertices of a decoded chunk {c, pos, col, ext, idx} and append its buildings' parts.
 * Returns a chunk of the same kind; `sizes` = [[triStart, areas...]] overrides the triangle areas of the parts.
 */
export function dressRoofs(part, looks) {
  const { c } = part, { pos, col, ext, idx } = part;
  const scale = c.scale, org = c.origin;
  const owner = new Int32Array(c.verts).fill(-1);       // look of a roof vertex: a number per building, slope or flat, and origin
  const dup = [], outIdx = idx.slice(), again = new Map();
  const S = new Soup(), runs = [];
  const corner = (v) => [0, 2].map((a) => Math.round(org[a] + pos[4 * v + a] * scale) + ORIGIN);
  let keys = 0;
  for (const [id, t0, n] of c.bld || []) {
    const look = looks.get(id);
    if (!look) continue;
    let era = 0;
    const at0 = corner(idx[t0 * 3]), key0 = keys, slopes = [];
    keys += 2;
    let x0 = 65535, x1 = 0, z0 = 65535, z1 = 0;
    for (let k = t0 * 3; k < (t0 + n) * 3; k++) {
      const x = pos[4 * idx[k]], z = pos[4 * idx[k] + 2];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    const long = Math.max(x1 - x0, z1 - z0) * scale > LONG;
    for (let k = t0 * 3; k < (t0 + n) * 3; k += 3) {
      const a = idx[k], b = idx[k + 1], d = idx[k + 2];
      if (col[4 * a + 3] >> 6 !== 0 || ext[4 * a + 1] & F_SHED) continue;
      era = ext[4 * a + 3] >> 13;
      const ux = pos[4 * b] - pos[4 * a], uy = pos[4 * b + 1] - pos[4 * a + 1], uz = pos[4 * b + 2] - pos[4 * a + 2];
      const vx = pos[4 * d] - pos[4 * a], vy = pos[4 * d + 1] - pos[4 * a + 1], vz = pos[4 * d + 2] - pos[4 * a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz), flat = Math.abs(ny) > FLAT_NY * len ? 1 : 0;
      let key = key0 | flat, at = at0;
      if (long && len > 0 && Math.abs(ny) <= 0.9976 * len) {      // facade.js: a slope. The one it belongs to: same direction, same plane, near
        const X = pos[4 * a] * scale, Y = pos[4 * a + 1] * scale, Z = pos[4 * a + 2] * scale, x = nx / len, y = ny / len, z = nz / len;
        let q = slopes.findLast((s) => s.flat === flat && x * s.x + y * s.y + z * s.z > 0.9998 && Math.hypot(X - s.X, Z - s.Z) < LONG
          && Math.abs((X - s.X) * s.x + (Y - s.Y) * s.y + (Z - s.Z) * s.z) < 0.06);
        if (!q) slopes.push(q = { flat, X, Y, Z, x, y, z, at: corner(a), key: keys++ });
        ({ at, key } = q);
      }
      const l = flat ? look.flat : look.pitched;
      for (let e = k; e < k + 3; e++) {
        let v = idx[e];
        if (owner[v] >= 0 && owner[v] !== key) {        // shared by a slope and a flat part, or by two slopes: its own vertex for each
          const dk = v * 65536 + key;
          let w = again.get(dk);
          if (w === undefined) { w = c.verts + dup.length; dup.push([v, l, at]); again.set(dk, w); }
          outIdx[e] = w;
          continue;
        }
        if (owner[v] === key) continue;
        owner[v] = key;
        v *= 4;
        col[v] = l[1]; col[v + 1] = l[2]; col[v + 2] = l[3]; ext[v + 2] = l[0];
        pos[v + 3] = at[0]; ext[v] = at[1];
      }
    }
    if (look.parts.length) {
      const s0 = S.size.length;
      S.seed = Math.floor(hash(id, 3.3) * 64);
      buildParts(S, look, era);
      if (S.size.length > s0) runs.push([id, c.tris + s0, S.size.length - s0]);
    }
  }
  const nD = dup.length, nS = S.pos.length / 4, V = c.verts + nD + nS, nT = c.tris + S.size.length;
  if (!nD && !nS) return part;
  const P = new Uint16Array(V * 4), C = new Uint8Array(V * 4), E = new Uint16Array(V * 4);
  P.set(pos); C.set(col); E.set(ext);
  dup.forEach(([v, l, at], i) => {
    const w = (c.verts + i) * 4;
    for (let k = 0; k < 4; k++) { P[w + k] = pos[4 * v + k]; C[w + k] = col[4 * v + k]; E[w + k] = ext[4 * v + k]; }
    C[w] = l[1]; C[w + 1] = l[2]; C[w + 2] = l[3]; E[w + 2] = l[0];
    P[w + 3] = at[0]; E[w] = at[1];
  });
  const s0 = (c.verts + nD) * 4;
  for (let i = 0; i < nS * 4; i++) {
    const k = i & 3;
    P[s0 + i] = Math.max(0, Math.min(65535, Math.round(k < 3 ? (S.pos[i] - org[k]) / scale : S.pos[i] * 100)));
    C[s0 + i] = S.col[i];
    E[s0 + i] = S.ext[i];
  }
  const I = V > 65535 ? new Uint32Array(nT * 3) : new Uint16Array(nT * 3);
  I.set(outIdx);
  for (let i = 0; i < S.idx.length; i++) I[idx.length + i] = S.idx[i] + c.verts + nD;
  return { c: { ...c, verts: V, tris: nT, bld: [...c.bld, ...runs] }, pos: P, col: C, ext: E, idx: I, sizes: [c.tris, S.size] };
}

// --------------------------------------------------------------------------------------------- edges near the camera
const RADIUS = 95, FADE = 20, MAX = 5000, SLICE = 2.5;   // m, m, instances, ms per frame

/** Eaves and ridges of one building from its roof triangles [ax, ay, az, bx, ...] (m): [[type, ax, ay, az, bx, by, bz, ox, oz]]. */
export function roofEdges(tris, pitchedOnly = 0.18) {
  const E = new Map(), out = [], q = (v) => Math.round(v * 20);
  const N = [];
  for (let t = 0; t < tris.length / 9; t++) {
    const k = 9 * t, [ax, ay, az, bx, by, bz, cx, cy, cz] = tris.slice(k, k + 9);
    let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const l = Math.hypot(nx, ny, nz) * (ny < 0 ? -1 : 1) || 1;
    nx /= l; ny /= l; nz /= l;
    N.push([nx, ny, nz]);
    if (ny < 0.12) continue;
    for (let e = 0; e < 3; e++) {
      const i = k + 3 * e, j = k + 3 * ((e + 1) % 3), o = k + 3 * ((e + 2) % 3);
      const a = `${q(tris[i])},${q(tris[i + 1])},${q(tris[i + 2])}`, b = `${q(tris[j])},${q(tris[j + 1])},${q(tris[j + 2])}`;
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      const g = E.get(key);
      if (g) g.push(t, i, j, o); else E.set(key, [t, i, j, o]);
    }
  }
  for (const g of E.values()) {
    const [t, i, j, o] = g, A = tris.slice(i, i + 3), B = tris.slice(j, j + 3), n = N[t];
    const L = Math.hypot(B[0] - A[0], B[2] - A[2]), sl = Math.hypot(n[0], n[2]);
    if (L < 0.8) continue;
    if (g.length === 4) {
      if (sl < pitchedOnly || Math.abs(B[1] - A[1]) > 0.06 * L || tris[o + 1] < Math.max(A[1], B[1]) + 0.15) continue;
      out.push([0, ...A, ...B, n[0] / sl, n[2] / sl]);
    } else if (g.length === 8) {
      const m = N[g[4]], s2 = Math.hypot(m[0], m[2]);
      if (sl < pitchedOnly || s2 < pitchedOnly || (n[0] * m[0] + n[2] * m[2]) / (sl * s2) > 0.5) continue;   // a mansard's knick
      const c = g[7];                                                            // convex: the other face falls away
      if ((tris[c] - A[0]) * n[0] + (tris[c + 1] - A[1]) * n[1] + (tris[c + 2] - A[2]) * n[2] > -0.05) continue;
      out.push([1, ...A, ...B, n[0] / sl, n[2] / sl]);
    }
  }
  return out;
}

function strip(THREE, profile, closed, ends) {
  // a profile [[out, y], ...] swept along x from -0.5 to 0.5; outward = -z; both sides drawn where `closed` is false
  const pos = [], nrm = [], col = [];
  const quad = (a, b, flip, c) => {
    const P = [[-0.5, a[1], -a[0]], [0.5, a[1], -a[0]], [0.5, b[1], -b[0]], [-0.5, b[1], -b[0]]];
    let ny = b[0] - a[0], no = -(b[1] - a[1]);
    const l = Math.hypot(ny, no) * (flip ? -1 : 1); ny /= l; no /= l;
    const T = [[0, 1, 2], [0, 2, 3]];
    for (const tr of T) {
      const [A, B, C] = tr.map((k) => P[k]);
      const cy = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), cz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
      const order = cy * ny + cz * -no >= 0 ? [A, B, C] : [A, C, B];
      for (const p of order) { pos.push(...p); nrm.push(0, ny, -no); col.push(c, c, c); }
    }
  };
  for (let i = 0; i + 1 < profile.length; i++) {
    if (profile[i + 1] === null || profile[i] === null) continue;
    quad(profile[i], profile[i + 1], false, 1);
    if (!closed) quad(profile[i], profile[i + 1], true, 0.55);
  }
  void ends;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

function potGeometry(THREE) {
  const g0 = new THREE.CylinderGeometry(0.1, 0.13, 0.42, 6, 1, true).toNonIndexed();
  const top = new THREE.CircleGeometry(0.1, 6).rotateX(-Math.PI / 2).translate(0, 0.17, 0).toNonIndexed();
  const pos = [...g0.attributes.position.array, ...top.attributes.position.array], nrm = [...g0.attributes.normal.array, ...top.attributes.normal.array];
  const n0 = g0.attributes.position.count, n = pos.length / 3, col = [];
  for (let i = 0; i < n; i++) { const c = i < n0 ? 1 : 0.12; col.push(c, c, c); }
  for (let i = 1; i < pos.length; i += 3) pos[i] += 0.21;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

const CAP_COL = [0.216, 0.195, 0.168];
const METALS = [[0.30, 0.31, 0.32], [0.42, 0.43, 0.43], [0.24, 0.18, 0.14], [0.36, 0.30, 0.25]];

/** Gutters, ridge tiles, chimney caps and pots within RADIUS. `groups` from index.js; `material` a details.js material (same program). */
export function createRoofEdges(ctx, groups, looks, material) {
  const { THREE } = ctx;
  const root = new THREE.Group();
  root.name = 'buildings-roof-edges';
  const mk = (geo, name) => {
    const m = new THREE.InstancedMesh(geo, material, MAX);
    m.name = name; m.count = 0; m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false;
    m.layers.set(SHADOW_NEAR_LAYER);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, new THREE.Color(1, 1, 1));
    root.add(m);
    return m;
  };
  // fascia board under the tiles, then the half-round gutter in front of it
  const gutter = mk(strip(THREE, [[-0.02, -0.02], [-0.02, -0.2], null, [0.0, -0.02], [0.03, -0.125], [0.11, -0.125], [0.14, -0.02]], false), 'buildings-gutters');
  const ridge = mk(strip(THREE, [[-0.13, -0.05], [-0.09, 0.03], [0, 0.07], [0.09, 0.03], [0.13, -0.05]], true), 'buildings-ridges');
  const pots = mk(potGeometry(THREE), 'buildings-chimney-pots');
  const cap = new THREE.BoxGeometry(1, 0.11, 1);
  cap.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(cap.attributes.position.count * 3).fill(1), 3));
  const caps = mk(cap, 'buildings-chimney-caps');
  ctx.scene.add(root);

  // per building: lists of instances, made once when the camera comes near
  const todo = groups.map((g) => ({ g, state: 0, items: [] }));
  function* prepare(e) {
    const { g } = e, P = g.full.attributes.position, C = g.full.attributes.aCol, X = g.full.attributes.aExt;
    const sc = g.mesh.scale.x, o = g.mesh.position, idx = g.src.idx;
    const tris = new Map();
    for (let r = 0; r < g.bld.length; r += 3) {
      const id = g.bld[r], look = looks.get(id);
      if (!look) continue;
      let list = tris.get(id);
      if (!list) tris.set(id, (list = []));
      for (let k = g.bld[r + 1] * 3; k < (g.bld[r + 1] + g.bld[r + 2]) * 3; k += 3) {
        const v = idx[k];
        if (C.array[4 * v + 3] >> 6 !== 0 || X.array[4 * v + 2] > ROOF.GREEN || X.array[4 * v + 2] === 0 || X.array[4 * v + 3] === 0) continue;
        for (let j = 0; j < 3; j++) { const w = idx[k + j]; list.push(o.x + P.getX(w) * sc, o.y + P.getY(w) * sc, o.z + P.getZ(w) * sc); }
      }
      yield;
    }
    for (const [id, list] of tris) {
      const look = looks.get(id), metal = METALS[Math.floor(hash(id, 5.1) * METALS.length)];
      const tile = look.pitched.slice(1).map((v) => (v / 255) ** 2.2);
      for (const [type, ax, ay, az, bx, by, bz, ox, oz] of roofEdges(list)) {
        if (type === 1 && look.pitched[0] !== ROOF.TILE) continue;
        e.items.push({ type, id, a: [ax, ay, az], b: [bx, by, bz], o: [ox, oz], col: type ? tile : metal, x: (ax + bx) / 2, y: (ay + by) / 2, z: (az + bz) / 2 });
      }
      for (const [i, p] of look.parts.entries()) {
        if (p.kind !== PART.CHIMNEY) continue;
        e.items.push({ type: 3, id, x: p.x, y: p.y + p.h + 0.035, z: p.z, t: [Math.cos(p.heading), Math.sin(p.heading)], w: p.w, d: p.d, col: CAP_COL });
        if (hash(id, i + 40) < 0.25) continue;
        const n = Math.max(1, Math.min(5, Math.round(p.w / 0.42) - 1)), t = [Math.cos(p.heading), Math.sin(p.heading)];
        for (let k = 0; k < n; k++) {
          const a = ((k + 0.5) / n - 0.5) * (p.w - 0.1);
          e.items.push({ type: 2, id, x: p.x + t[0] * a, y: p.y + p.h + 0.08, z: p.z + t[1] * a, s: 0.8 + 0.5 * hash(id + k, i), col: hash(id, i + 9) < 0.7 ? [0.32, 0.17, 0.12] : [0.36, 0.34, 0.32] });
        }
      }
      yield;
    }
    e.state = 2;
  }

  const last = new THREE.Vector3(1e9, 0, 0), cam = new THREE.Vector3(), m4 = new THREE.Matrix4(), col = new THREE.Color();
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  let stamp = '', job = null, fresh = false;
  function fill(c) {
    const hidden = c.hiddenBuildings, parts = partsById(c.hiddenBuildingParts), hs = (hidden && hidden.size) || parts;
    const n = [0, 0, 0, 0], mesh = [gutter, ridge, pots, caps];
    for (const e of todo) {
      if (e.state !== 2 || e.g.box.distanceToPoint(cam) > RADIUS) continue;
      for (const it of e.items) {
        const d = Math.hypot(it.x - cam.x, it.y - cam.y, it.z - cam.z) - (it.a ? Math.hypot(it.b[0] - it.a[0], it.b[2] - it.a[2]) / 2 : 0);
        if (d > RADIUS || n[it.type] >= MAX) continue;
        if (hs && isHiddenAt(it.id, it.x - (it.o ? it.o[0] * 0.5 : 0), it.z - (it.o ? it.o[1] * 0.5 : 0), hidden, parts)) continue;
        const f = Math.max(0.02, Math.min(1, (RADIUS - d) / FADE));
        if (it.type === 2) m4.makeScale(f, it.s * f, f).setPosition(it.x, it.y, it.z);
        else if (it.type === 3) {
          const w = it.w + 0.16 * f, d = it.d + 0.16 * f;
          m4.set(it.t[0] * w, 0, -it.t[1] * d, it.x, 0, 1, 0, it.y, it.t[1] * w, 0, it.t[0] * d, it.z, 0, 0, 0, 1);
        } else {
          X.set(it.b[0] - it.a[0], it.b[1] - it.a[1], it.b[2] - it.a[2]);
          const L = X.length();
          X.divideScalar(L);
          Z.set(-it.o[0], 0, -it.o[1]).addScaledVector(X, X.x * it.o[0] + X.z * it.o[1]).normalize();   // inward
          Y.crossVectors(Z, X);
          if (Y.y < 0) { X.negate(); Y.negate(); }
          m4.makeBasis(X.multiplyScalar(L), Y.multiplyScalar(f), Z.multiplyScalar(f)).setPosition(it.x, it.y, it.z);
        }
        mesh[it.type].setMatrixAt(n[it.type], m4);
        mesh[it.type].setColorAt(n[it.type]++, col.setRGB(it.col[0], it.col[1], it.col[2]));
      }
    }
    mesh.forEach((m, k) => { m.count = n[k]; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; });
  }
  return {
    root, gutter, ridge, pots, caps,
    update(c) {
      c.camera.getWorldPosition(cam);
      if (!job) {
        const e = todo.find((q) => q.state === 0 && q.g.box.distanceToPoint(cam) < RADIUS + 60);
        if (e) { e.state = 1; job = prepare(e); }
      }
      if (job) {
        const t = performance.now();
        while (performance.now() - t < SLICE) if (job.next().done) { job = null; fresh = true; break; }
      }
      const st = hideStamp(c);
      if (!fresh && st === stamp && cam.distanceToSquared(last) < 12 * 12) return;
      fresh = false; stamp = st; last.copy(cam);
      fill(c);
    },
    invalidate() { last.set(1e9, 0, 0); },
    stats() { return { gutters: gutter.count, ridges: ridge.count, pots: pots.count, caps: caps.count }; },
    dispose() { ctx.scene.remove(root); for (const m of [gutter, ridge, pots, caps]) { m.geometry.dispose(); m.dispose(); } },
  };
}

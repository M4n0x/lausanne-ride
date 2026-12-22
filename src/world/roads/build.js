// Roads geometry builders — pure JS (no three.js, no DOM) so tests can count triangles in Node.
// Input: roads.json (ARCHITECTURE §6), render.json (hints), bridges.json, areas.bin(.gz), Heightfield.
// Output: one Geo (typed arrays) per material group; index.js turns them into a handful of meshes.
//
// Z-fighting strategy: everything draped sits OFF m above the heightfield AND carries a per-vertex
// `lvl` that the material turns into a view-space pull toward the camera (proportional to distance),
// so draw order between classes is stable at every range: gravel < sidewalk < pavers < service <
// roads < markings. Same-material overlaps (junctions) are identical colour + identical terrain normal,
// so they cannot flicker visibly.

export const OFF = 0.06;          // m above terrain for draped ribbons
export const STEP = 2.0;          // max sample spacing along lines (m) = terrain grid
const SIMPLIFY_TOL = 0.04;        // drop samples whose height is linear within this (m)

export const GROUPS = ['asphalt', 'sidewalk', 'gravel', 'pavers', 'steps', 'markings', 'structure'];

const MOTOR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential',
  'living_street', 'service', 'busway', 'primary_link', 'secondary_link', 'tertiary_link', 'road', 'track',
  'construction', 'trunk_link', 'motorway_link']);
const STONE = new Set(['sett', 'paving_stones', 'cobblestone', 'unhewn_cobblestone', 'stone', 'grass_paver',
  'paving_stones:30', 'concrete:plates']);
const UNPAVED = new Set(['gravel', 'fine_gravel', 'dirt', 'ground', 'compacted', 'grass', 'earth', 'unpaved',
  'sand', 'woodchips', 'pebblestone', 'rock', 'mud']);
const SKIP_KINDS = new Set(['elevator', 'corridor', 'platform', 'bus_stop', 'proposed', 'escalator', 'emergency_bay']);
const CENTRE_LINE = new Set(['primary', 'secondary', 'tertiary']);

// Vertex colours: sRGB hex -> linear (three.js treats vertex colours as linear).
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((v) => lin(v / 255));
export const COLORS = {
  white: hex(0xf0f0ea), yellow: hex(0xf2c12e),
  stone: hex(0xb8aa8c), stoneDark: hex(0x9a8d72), concrete: hex(0xb3afa7),
  concreteDark: hex(0x8f8b84), metal: hex(0x3a3d41), deck: hex(0x8f8b85),
};

/** Growable geometry buffer: position, normal, uv, lvl (+ colour). */
export class Geo {
  constructor(color = false) {
    this.color = color;
    this.cap = 4096;
    this.n = 0;
    this.pos = new Float32Array(this.cap * 3);
    this.nrm = new Float32Array(this.cap * 3);
    this.uv = new Float32Array(this.cap * 2);
    this.lvl = new Float32Array(this.cap);
    this.col = color ? new Float32Array(this.cap * 3) : null;
    this.icap = 8192;
    this.ni = 0;
    this.idx = new Uint32Array(this.icap);
  }
  _grow() {
    this.cap *= 2;
    const g = (a, k) => { const b = new Float32Array(this.cap * k); b.set(a); return b; };
    this.pos = g(this.pos, 3); this.nrm = g(this.nrm, 3); this.uv = g(this.uv, 2); this.lvl = g(this.lvl, 1);
    if (this.col) this.col = g(this.col, 3);
  }
  v(x, y, z, nx, ny, nz, u, w, lvl = 0, c = null) {
    if (this.n >= this.cap) this._grow();
    const i = this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.nrm[i * 3] = nx; this.nrm[i * 3 + 1] = ny; this.nrm[i * 3 + 2] = nz;
    this.uv[i * 2] = u; this.uv[i * 2 + 1] = w;
    this.lvl[i] = lvl;
    if (this.col) { const k = c || COLORS.concrete; this.col[i * 3] = k[0]; this.col[i * 3 + 1] = k[1]; this.col[i * 3 + 2] = k[2]; }
    return i;
  }
  t(a, b, c) {
    if (this.ni + 3 > this.icap) { this.icap *= 2; const b2 = new Uint32Array(this.icap); b2.set(this.idx); this.idx = b2; }
    this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c;
  }
  /** Triangle wound so its normal points up (+y) — for draped / horizontal surfaces. */
  up(a, b, c) {
    const p = this.pos;
    const ax = p[a * 3], az = p[a * 3 + 2];
    const cr = (p[b * 3 + 2] - az) * (p[c * 3] - ax) - (p[b * 3] - ax) * (p[c * 3 + 2] - az);
    if (cr >= 0) this.t(a, b, c); else this.t(a, c, b);
  }
  /** Planar quad p0..p3 (each [x,y,z]) with a flat normal (structure mesh is double-sided). */
  quad(p0, p1, p2, p3, c) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const vx = p3[0] - p0[0], vy = p3[1] - p0[1], vz = p3[2] - p0[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    const a = this.v(p0[0], p0[1], p0[2], nx, ny, nz, 0, 0, 0, c);
    const b = this.v(p1[0], p1[1], p1[2], nx, ny, nz, 1, 0, 0, c);
    const d = this.v(p2[0], p2[1], p2[2], nx, ny, nz, 1, 1, 0, c);
    const e = this.v(p3[0], p3[1], p3[2], nx, ny, nz, 0, 1, 0, c);
    this.t(a, b, d); this.t(a, d, e);
  }
  get triangles() { return this.ni / 3; }
  arrays() {
    return {
      position: this.pos.subarray(0, this.n * 3), normal: this.nrm.subarray(0, this.n * 3),
      uv: this.uv.subarray(0, this.n * 2), lvl: this.lvl.subarray(0, this.n),
      color: this.col ? this.col.subarray(0, this.n * 3) : null, index: this.idx.subarray(0, this.ni),
    };
  }
}

/** Render style for one way, or null (not drawn). */
export function wayStyle(w, hints) {
  if (w.tunnel || w.indoor || w.area) return null;
  const k = w.kind;
  if (SKIP_KINDS.has(k)) return null;
  if (hints.lift.has(w.id)) return null;
  if (w.footway === 'crossing') return w.marked ? { type: 'zebra' } : null;
  if (k === 'steps') return { type: 'steps', mat: 'steps', level: 2 };
  const s = w.surface;
  if (MOTOR.has(k)) {
    if (STONE.has(s)) return { type: 'ribbon', mat: 'pavers', level: 3 };
    if (UNPAVED.has(s) || (k === 'track' && !s)) return { type: 'ribbon', mat: 'gravel', level: 0.5 };
    const centre = CENTRE_LINE.has(k) && !w.oneway && w.laneMarkings !== false && w.width >= 6;
    return { type: 'ribbon', mat: 'asphalt', level: k === 'service' || k === 'track' ? 3 : 4, centre };
  }
  if (k === 'pedestrian') return { type: 'ribbon', mat: 'pavers', level: 2 };
  if (hints.inSquare.has(w.id) || STONE.has(s)) return { type: 'ribbon', mat: 'pavers', level: 2 };
  if (UNPAVED.has(s) || ((k === 'path' || k === 'bridleway') && !s)) return { type: 'ribbon', mat: 'gravel', level: 0 };
  return { type: 'ribbon', mat: 'sidewalk', level: 1 };
}

// ---------------------------------------------------------------------------------------------
/** Polyline helper over flat pts [x0,z0,...] (+ optional ys): arc length, point/tangent at s. */
export function polyline(pts, ys = null) {
  const xs = [], zs = [], yv = [], s = [0];
  for (let i = 0; i < pts.length / 2; i++) {
    const x = pts[2 * i], z = pts[2 * i + 1];
    if (xs.length && Math.hypot(x - xs[xs.length - 1], z - zs[zs.length - 1]) < 1e-3) continue;
    if (xs.length) s.push(s[s.length - 1] + Math.hypot(x - xs[xs.length - 1], z - zs[zs.length - 1]));
    xs.push(x); zs.push(z); yv.push(ys ? ys[i] : 0);
  }
  const L = s[s.length - 1];
  let hint = 0;
  function at(t, out = {}) {
    if (t <= 0) hint = 0;
    while (hint > 0 && s[hint] > t) hint--;
    while (hint < s.length - 2 && s[hint + 1] < t) hint++;
    const i = Math.min(hint, s.length - 2);
    const seg = s[i + 1] - s[i] || 1;
    const f = Math.max(0, Math.min(1, (t - s[i]) / seg));
    const dx = (xs[i + 1] - xs[i]) / seg, dz = (zs[i + 1] - zs[i]) / seg;
    out.x = xs[i] + (xs[i + 1] - xs[i]) * f; out.z = zs[i] + (zs[i + 1] - zs[i]) * f;
    out.y = yv[i] + (yv[i + 1] - yv[i]) * f; out.tx = dx; out.tz = dz;
    return out;
  }
  return { xs, zs, ys: yv, s, L, at, n: xs.length };
}

/**
 * Ribbon along pts. Draped (hf + OFF) unless `ys` (bridge deck heights) is given.
 * Adds a centre vertex row for wide ribbons so convex cross-profiles don't sink.
 */
export function ribbon(geo, hf, pts, width, level, ys = null, uvScale = 0.25) {
  const pl = polyline(pts, ys);
  if (pl.n < 2) return;
  const hw = width / 2;
  const n = pl.n;
  // segment left-normals
  const snx = [], snz = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = pl.xs[i + 1] - pl.xs[i], dz = pl.zs[i + 1] - pl.zs[i], l = Math.hypot(dx, dz) || 1;
    snx.push(-dz / l); snz.push(dx / l);
  }
  // samples
  const S = []; // {x,z,mx,mz,vert,s,y}
  for (let i = 0; i < n - 1; i++) {
    let mx, mz;
    if (i === 0) { mx = snx[0]; mz = snz[0]; } else {
      let ax = snx[i - 1] + snx[i], az = snz[i - 1] + snz[i];
      const l = Math.hypot(ax, az);
      if (l < 1e-6) { ax = snx[i]; az = snz[i]; } else { ax /= l; az /= l; }
      const sc = 1 / Math.max(0.45, ax * snx[i] + az * snz[i]);
      mx = ax * sc; mz = az * sc;
    }
    const segL = pl.s[i + 1] - pl.s[i];
    const k = Math.max(1, Math.ceil(segL / (ys ? 8 : STEP)));
    for (let j = 0; j < k; j++) {
      const f = j / k;
      S.push({
        x: pl.xs[i] + (pl.xs[i + 1] - pl.xs[i]) * f, z: pl.zs[i] + (pl.zs[i + 1] - pl.zs[i]) * f,
        y: pl.ys[i] + (pl.ys[i + 1] - pl.ys[i]) * f,
        mx: j === 0 ? mx : snx[i], mz: j === 0 ? mz : snz[i], vert: j === 0,
      });
    }
  }
  S.push({ x: pl.xs[n - 1], z: pl.zs[n - 1], y: pl.ys[n - 1], mx: snx[n - 2], mz: snz[n - 2], vert: true });

  const wide = width > 4.5;
  const cols = wide ? 3 : 2;
  const off = OFF + level * 0.004;
  const H = new Float64Array(S.length * cols);
  for (let k = 0; k < S.length; k++) {
    const p = S[k];
    if (ys) {
      for (let c = 0; c < cols; c++) H[k * cols + c] = p.y + 0.04 + level * 0.004;
    } else {
      H[k * cols] = hf.getHeight(p.x + p.mx * hw, p.z + p.mz * hw) + off;
      H[k * cols + 1] = hf.getHeight(p.x - p.mx * hw, p.z - p.mz * hw) + off;
      if (wide) H[k * cols + 2] = hf.getHeight(p.x, p.z) + off;
    }
  }
  // simplify: drop non-vertex samples whose heights are linear between neighbours
  const keep = new Uint8Array(S.length);
  keep[0] = 1; keep[S.length - 1] = 1;
  let last = 0;
  for (let k = 1; k < S.length - 1; k++) {
    if (S[k].vert || ys) { keep[k] = 1; last = k; continue; }
    // can we span last -> k+1 ?
    const a = last, b = k + 1;
    let ok = true;
    const da = Math.hypot(S[b].x - S[a].x, S[b].z - S[a].z) || 1;
    for (let m = a + 1; m < b && ok; m++) {
      const f = Math.hypot(S[m].x - S[a].x, S[m].z - S[a].z) / da;
      for (let c = 0; c < cols; c++) {
        const lin = H[a * cols + c] + (H[b * cols + c] - H[a * cols + c]) * f;
        if (Math.abs(lin - H[m * cols + c]) > SIMPLIFY_TOL) { ok = false; break; }
      }
    }
    if (!ok) { keep[k] = 1; last = k; }
  }
  const nrm = { x: 0, y: 1, z: 0 };
  let prev = null;
  for (let k = 0; k < S.length; k++) {
    if (!keep[k]) continue;
    const p = S[k];
    const xl = p.x + p.mx * hw, zl = p.z + p.mz * hw, xr = p.x - p.mx * hw, zr = p.z - p.mz * hw;
    const row = [];
    const put = (x, z, y) => {
      if (ys) { nrm.x = 0; nrm.y = 1; nrm.z = 0; } else hf.getNormal(x, z, nrm);
      row.push(geo.v(x, y, z, nrm.x, nrm.y, nrm.z, x * uvScale, z * uvScale, level));
    };
    put(xl, zl, H[k * cols]);
    if (wide) put(p.x, p.z, H[k * cols + 2]);
    put(xr, zr, H[k * cols + 1]);
    if (prev) {
      for (let c = 0; c < row.length - 1; c++) {
        geo.up(prev[c], row[c], prev[c + 1]);
        geo.up(prev[c + 1], row[c], row[c + 1]);
      }
    }
    prev = row;
  }
}

/** Filled disc at a junction node (draped or flat at y). */
export function disc(geo, hf, x, z, r, level, y = null, uvScale = 0.25) {
  const seg = r > 4 ? 14 : r > 2 ? 10 : 6;
  const nrm = { x: 0, y: 1, z: 0 };
  const off = OFF + level * 0.004;
  const vy = (px, pz) => (y !== null ? y + 0.04 + level * 0.004 : hf.getHeight(px, pz) + off);
  const put = (px, pz) => {
    if (y !== null) { nrm.x = 0; nrm.y = 1; nrm.z = 0; } else hf.getNormal(px, pz, nrm);
    return geo.v(px, vy(px, pz), pz, nrm.x, nrm.y, nrm.z, px * uvScale, pz * uvScale, level);
  };
  const c = put(x, z);
  const ring = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    ring.push(put(x + Math.cos(a) * r, z + Math.sin(a) * r));
  }
  for (let i = 0; i < seg; i++) geo.up(c, ring[i], ring[(i + 1) % seg]);
}

/** Dashed marking along a polyline (centre dashes, zebra bars). */
export function dashes(geo, hf, pts, ys, { dash, gap, width, start = 0, end = 0, level = 6, color }) {
  const pl = polyline(pts, ys);
  if (pl.L < dash) return;
  const hw = width / 2;
  const nrm = { x: 0, y: 1, z: 0 };
  const off = OFF + level * 0.004 + 0.01;
  const p = {};
  const period = dash + gap;
  // centre the pattern on the line
  const usable = pl.L - start - end;
  if (usable < dash) return;
  const count = Math.floor((usable + gap) / period);
  const s0 = start + (usable - (count * period - gap)) / 2;
  for (let d = 0; d < count; d++) {
    const a = s0 + d * period;
    const sub = dash > 1.6 ? 2 : 1;
    let prev = null;
    for (let q = 0; q <= sub; q++) {
      pl.at(a + (dash * q) / sub, p);
      const nx = -p.tz, nz = p.tx;
      const row = [];
      for (const u of (width > 3 ? [hw, 0, -hw] : [hw, -hw])) {
        const x = p.x + nx * u, z = p.z + nz * u;
        const y = ys ? p.y + 0.05 + level * 0.004 : hf.getHeight(x, z) + off;
        if (ys) { nrm.x = 0; nrm.y = 1; nrm.z = 0; } else hf.getNormal(x, z, nrm);
        row.push(geo.v(x, y, z, nrm.x, nrm.y, nrm.z, 0, 0, level, color));
      }
      if (prev) for (let c = 0; c < row.length - 1; c++) { geo.up(prev[c], row[c], prev[c + 1]); geo.up(prev[c + 1], row[c], row[c + 1]); }
      prev = row;
    }
  }
}

/** Stairs: real treads + risers following the terrain (or bridge deck) profile. */
export function stairs(geo, hf, pts, ys, width, stepCount) {
  const pl = polyline(pts, ys);
  if (pl.L < 0.6) return;
  let n = Math.max(1, Math.round(pl.L / 0.32));
  if (stepCount && pl.L / stepCount > 0.22 && pl.L / stepCount < 0.9) n = stepCount;
  const hw = width / 2;
  const p = {};
  const B = []; // boundaries: {x,z,nx,nz,hl,hr}
  for (let k = 0; k <= n; k++) {
    pl.at((pl.L * k) / n, p);
    const nx = -p.tz, nz = p.tx;
    const xl = p.x + nx * hw, zl = p.z + nz * hw, xr = p.x - nx * hw, zr = p.z - nz * hw;
    const hl = ys ? p.y : hf.getHeight(xl, zl), hr = ys ? p.y : hf.getHeight(xr, zr);
    B.push({ x: p.x, z: p.z, tx: p.tx, tz: p.tz, xl, zl, xr, zr, hl, hr });
  }
  const o = OFF + 0.01;
  const lv = 2;
  for (let k = 0; k < n; k++) {
    const a = B[k], b = B[k + 1];
    const yl = Math.max(a.hl, b.hl) + o, yr = Math.max(a.hr, b.hr) + o;
    // tread (uv.y along: 0 at the front edge -> 1 at the back, for the nosing stripe)
    const up = b.hl + b.hr > a.hl + a.hr; // stairs climb toward b
    const v0 = up ? 1 : 0, v1 = up ? 0 : 1;
    const i0 = geo.v(a.xl, yl, a.zl, 0, 1, 0, 0, v0, lv), i1 = geo.v(a.xr, yr, a.zr, 0, 1, 0, 1, v0, lv);
    const i2 = geo.v(b.xl, yl, b.zl, 0, 1, 0, 0, v1, lv), i3 = geo.v(b.xr, yr, b.zr, 0, 1, 0, 1, v1, lv);
    geo.up(i0, i2, i1); geo.up(i1, i2, i3);
    // riser at boundary b between this tread and the next (or at a for the first tread)
    const riser = (c, ylA, yrA, ylB, yrB) => {
      if (Math.abs(ylA - ylB) < 0.01 && Math.abs(yrA - yrB) < 0.01) return;
      const dir = (ylB + yrB > ylA + yrA) ? 1 : -1; // riser faces the lower tread
      const nx = -c.tx * dir, nz = -c.tz * dir;
      const j0 = geo.v(c.xl, ylA, c.zl, nx, 0, nz, 0, 0.98, lv), j1 = geo.v(c.xr, yrA, c.zr, nx, 0, nz, 1, 0.98, lv);
      const j2 = geo.v(c.xl, ylB, c.zl, nx, 0, nz, 0, 0.98, lv), j3 = geo.v(c.xr, yrB, c.zr, nx, 0, nz, 1, 0.98, lv);
      // winding must agree with the normal (double-sided materials flip normals of back faces)
      const wx = -(c.zr - c.zl) * (ylB - ylA), wz = (c.xr - c.xl) * (ylB - ylA);
      if (wx * nx + wz * nz >= 0) { geo.t(j0, j1, j2); geo.t(j1, j3, j2); } else { geo.t(j0, j2, j1); geo.t(j1, j2, j3); }
    };
    if (k + 1 < n) {
      const c = B[k + 2];
      const ylN = Math.max(b.hl, c.hl) + o, yrN = Math.max(b.hr, c.hr) + o;
      riser(b, yl, yr, ylN, yrN);
    }
    if (k === 0) riser(a, Math.min(a.hl, b.hl) + o - 0.02, Math.min(a.hr, b.hr) + o - 0.02, yl, yr);
    if (k === n - 1) riser(b, yl, yr, Math.min(a.hl, b.hl) + o - 0.02, Math.min(a.hr, b.hr) + o - 0.02);
  }
}

/** Pre-triangulated paved areas (areas.bin: int32 header, per group int16 xz*20 + uint32 indices). */
export function decodeAreas(buf) {
  const dv = new DataView(buf);
  const groups = dv.getInt32(0, true);
  const heads = [];
  for (let g = 0; g < groups; g++) heads.push([dv.getInt32(4 + g * 12, true), dv.getInt32(8 + g * 12, true), dv.getInt32(12 + g * 12, true)]);
  let off = 4 + groups * 12;
  const out = {};
  const names = ['pavers', 'asphalt'];
  for (const [mat, nv, nt] of heads) {
    const xz = new Int16Array(buf.slice(off, off + nv * 4));
    off += nv * 4; if (off % 4) off += 4 - (off % 4);
    const idx = new Uint32Array(buf.slice(off, off + nt * 12));
    off += nt * 12;
    out[names[mat]] = { xz, idx };
  }
  return out;
}

export function areas(geo, hf, a, level, uvScale = 0.25) {
  const base = geo.n;
  const nrm = { x: 0, y: 1, z: 0 };
  const off = OFF + level * 0.004;
  for (let i = 0; i < a.xz.length / 2; i++) {
    const x = a.xz[2 * i] / 20, z = a.xz[2 * i + 1] / 20;
    hf.getNormal(x, z, nrm);
    geo.v(x, hf.getHeight(x, z) + off, z, nrm.x, nrm.y, nrm.z, x * uvScale, z * uvScale, level);
  }
  for (let i = 0; i < a.idx.length; i += 3) geo.t(base + a.idx[i], base + a.idx[i + 1], base + a.idx[i + 2]);
}

// ---------------------------------------------------------------------------------------------
/** Station chain of a bridge structure: interpolation by arc length. */
export function stationChain(stations) {
  const n = stations.length / 5;
  const S = [];
  let s = 0;
  for (let i = 0; i < n; i++) {
    const x = stations[5 * i], z = stations[5 * i + 1];
    if (i) s += Math.hypot(x - S[i - 1].x, z - S[i - 1].z);
    S.push({ x, z, y: stations[5 * i + 2], uL: stations[5 * i + 3], uR: stations[5 * i + 4], s });
  }
  for (let i = 0; i < n; i++) {
    const a = S[Math.max(0, i - 1)], b = S[Math.min(n - 1, i + 1)];
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    S[i].tx = dx / l; S[i].tz = dz / l; S[i].nx = -dz / l; S[i].nz = dx / l;
  }
  const L = S[n - 1].s;
  function at(t) {
    let i = 0;
    while (i < n - 2 && S[i + 1].s < t) i++;
    const a = S[i], b = S[Math.min(n - 1, i + 1)];
    const f = b.s > a.s ? Math.max(0, Math.min(1, (t - a.s) / (b.s - a.s))) : 0;
    const L2 = (k) => a[k] + (b[k] - a[k]) * f;
    const tx = L2('tx'), tz = L2('tz'), tl = Math.hypot(tx, tz) || 1;
    return { x: L2('x'), z: L2('z'), y: L2('y'), uL: L2('uL'), uR: L2('uR'), tx: tx / tl, tz: tz / tl, nx: -tz / tl, nz: tx / tl, s: t };
  }
  return { S, L, at };
}

const P = (st, u, y) => [st.x + st.nx * u, y, st.z + st.nz * u];

/** Abutment wall extents: stations where the deck is low over the ground (gap closed by stone). */
export function abutmentRanges(struct, chain, hf) {
  const out = [];
  const thick = struct.thick;
  const lim = struct.style === 'arch' ? Infinity : 3.0;
  const archRanges = struct.arches || [];
  const firstArch = archRanges.length ? archRanges[0][0] : Infinity;
  const lastArch = archRanges.length ? archRanges[archRanges.length - 1][1] : -Infinity;
  for (const st of chain.S) {
    const yb = st.y - thick;
    const inArch = struct.style === 'arch' && st.s >= firstArch - 0.5 && st.s <= lastArch + 0.5;
    const pierCovered = struct.style === 'arch' && archRanges.length && inArch;
    const gl = hf.getHeight(st.x + st.nx * st.uL, st.z + st.nz * st.uL);
    const gr = hf.getHeight(st.x + st.nx * st.uR, st.z + st.nz * st.uR);
    const clear = yb - Math.min(gl, gr);
    out.push({ wall: !pierCovered && clear > 0.05 && clear < lim, gl, gr, yb });
  }
  return out;
}

/**
 * Railing runs of a structure: [s0, s1] arc-length ranges per side (−1 = uL edge, +1 = uR edge), i.e.
 * [0, L] minus `struct.gaps` (openings where ways join the deck or another deck lies alongside;
 * pipeline/roads/bridge_fix.py). Shared by the renderer and the colliders so both agree.
 */
export function railRuns(struct, L) {
  const out = { [-1]: [], [1]: [] };
  for (const side of [-1, 1]) {
    const g = (struct.gaps || []).filter((q) => q[0] === side).map((q) => [q[1], q[2]]).sort((a, b) => a[0] - b[0]);
    let s = 0;
    for (const [a, b] of g) {
      if (a > s + 0.05) out[side].push([s, Math.min(a, L)]);
      s = Math.max(s, b);
    }
    if (s < L - 0.05) out[side].push([s, L]);
  }
  return out;
}

/** Points along a railing run: the run ends plus every station strictly inside it. */
export function railPoints(chain, run) {
  const pts = [chain.at(run[0])];
  for (const st of chain.S) if (st.s > run[0] + 1e-6 && st.s < run[1] - 1e-6) pts.push(st);
  pts.push(chain.at(run[1]));
  return pts;
}

/** Does [s0, s1] on `side` overlap a railing gap? (abutment walls are left open there too) */
export function inGap(struct, side, s0, s1) {
  for (const q of struct.gaps || []) if (q[0] === side && q[1] < s1 && q[2] > s0) return true;
  return false;
}

/** Deck slab, parapets/railings, piers, arches, abutments for one bridge structure. */
export function bridgeStructure(geo, hf, struct) {
  const chain = stationChain(struct.stations);
  const S = chain.S;
  const n = S.length;
  if (n < 2) return;
  const stoneLike = struct.style === 'arch';
  const body = stoneLike ? COLORS.stone : COLORS.concrete;
  const bodyDark = stoneLike ? COLORS.stoneDark : COLORS.concreteDark;
  const thick = struct.thick;
  const ab = abutmentRanges(struct, chain, hf);
  for (let i = 0; i < n - 1; i++) {
    const a = S[i], b = S[i + 1];
    const ya = a.y - 0.03, yb = b.y - 0.03;
    // slab top (between the way ribbons and the parapets)
    geo.quad(P(a, a.uL, ya), P(b, b.uL, yb), P(b, b.uR, yb), P(a, a.uR, ya), COLORS.deck);
    // slab sides + underside
    geo.quad(P(a, a.uL, ya), P(b, b.uL, yb), P(b, b.uL, yb - thick), P(a, a.uL, ya - thick), body);
    geo.quad(P(a, a.uR, ya), P(b, b.uR, yb), P(b, b.uR, yb - thick), P(a, a.uR, ya - thick), body);
    geo.quad(P(a, a.uL, ya - thick), P(b, b.uL, yb - thick), P(b, b.uR, yb - thick), P(a, a.uR, ya - thick), bodyDark);
    // abutment walls down to the ground where the deck is low
    if (ab[i].wall && ab[i + 1].wall) {
      if (!inGap(struct, -1, a.s, b.s)) geo.quad(P(a, a.uL, ya - thick), P(b, b.uL, yb - thick), P(b, b.uL, ab[i + 1].gl - 0.5), P(a, a.uL, ab[i].gl - 0.5), bodyDark);
      if (!inGap(struct, 1, a.s, b.s)) geo.quad(P(a, a.uR, ya - thick), P(b, b.uR, yb - thick), P(b, b.uR, ab[i + 1].gr - 0.5), P(a, a.uR, ab[i].gr - 0.5), bodyDark);
    }
  }
  // parapets / railings: along the open runs only (gaps where ways join the deck, see railRuns)
  const runs = railRuns(struct, chain.L);
  for (const side of [-1, 1]) {
    const key = side < 0 ? 'uL' : 'uR';
    for (const run of runs[side]) {
      const pts = railPoints(chain, run);
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const ya = a.y - 0.03, yb = b.y - 0.03;
        const ua = a[key], ub = b[key];
        if (struct.parapet === 'stone') {
          const w = 0.4 * -side, h = 1.0;
          geo.quad(P(a, ua, ya - 0.01), P(b, ub, yb - 0.01), P(b, ub, yb + h), P(a, ua, ya + h), body);
          geo.quad(P(a, ua + w, ya), P(b, ub + w, yb), P(b, ub + w, yb + h), P(a, ua + w, ya + h), body);
          geo.quad(P(a, ua, ya + h), P(b, ub, yb + h), P(b, ub + w, yb + h), P(a, ua + w, ya + h), COLORS.stoneDark);
        } else {
          const w = 0.06 * -side;
          for (const [y0, y1] of [[0.98, 1.06], [0.48, 0.53]]) {
            geo.quad(P(a, ua, ya + y0), P(b, ub, yb + y0), P(b, ub, yb + y1), P(a, ua, ya + y1), COLORS.metal);
            geo.quad(P(a, ua + w, ya + y1), P(b, ub + w, yb + y1), P(b, ub, yb + y1), P(a, ua, ya + y1), COLORS.metal);
            geo.quad(P(a, ua + w, ya + y0), P(b, ub + w, yb + y0), P(b, ub + w, yb + y1), P(a, ua + w, ya + y1), COLORS.metal);
          }
        }
      }
      // railing posts
      if (struct.parapet !== 'stone') {
        for (let t = run[0] + 0.3; t < run[1]; t += 1.6) {
          const st = chain.at(t);
          const u = (side < 0 ? st.uL + 0.03 : st.uR - 0.03);
          pierBox(geo, { x: st.x + st.nx * u, z: st.z + st.nz * u, tx: st.tx, tz: st.tz }, -0.03, 0.03, 0.06, st.y - 0.05, st.y + 1.0, COLORS.metal);
        }
      }
    }
  }
  // piers
  for (const p of struct.piers || []) {
    pierBox(geo, p, p.u0, p.u1, p.t, p.y0, p.y1, struct.style === 'arch' ? COLORS.stone : COLORS.concrete);
  }
  // arches (stone barrel vaults between piers)
  for (const [a0, a1] of struct.arches || []) {
    const r = (a1 - a0) / 2, mid = (a0 + a1) / 2;
    const stm = chain.at(mid);
    const crown = stm.y - thick - 0.55;
    let gmin = Infinity;
    for (let t = a0; t <= a1; t += 1) {
      const st = chain.at(t);
      gmin = Math.min(gmin, hf.getHeight(st.x, st.z));
    }
    const rise = Math.min(r, crown - (gmin + 2.2));
    if (rise < 0.8) continue;
    const N = 14;
    let prev = null;
    for (let k = 0; k <= N; k++) {
      const t = a0 + ((a1 - a0) * k) / N;
      const st = chain.at(t);
      const q = (t - mid) / r;
      const ya = crown - rise + rise * Math.sqrt(Math.max(0, 1 - q * q));
      const yb = st.y - thick;
      const cur = { st, ya, yb };
      if (prev) {
        const A = prev.st, B = st;
        for (const side of ['uL', 'uR']) {
          geo.quad(P(A, A[side], prev.yb), P(B, B[side], yb), P(B, B[side], ya), P(A, A[side], prev.ya), body);
          // voussoir ring: slightly darker band along the arch
          geo.quad(P(A, A[side], prev.ya + 0.45), P(B, B[side], ya + 0.45), P(B, B[side], ya), P(A, A[side], prev.ya), COLORS.stoneDark);
        }
        geo.quad(P(A, A.uL, prev.ya), P(B, B.uL, ya), P(B, B.uR, ya), P(A, A.uR, prev.ya), bodyDark);
      }
      prev = cur;
    }
  }
}

/** Box from y0 to y1, centred on (x,z), long axis across the bridge (u0..u1 along the normal),
 *  thickness t along the bridge tangent. 4 sides + top. */
export function pierBox(geo, p, u0, u1, t, y0, y1, color) {
  const nx = -p.tz, nz = p.tx;
  const h = t / 2;
  const c = (u, v, y) => [p.x + nx * u + p.tx * v, y, p.z + nz * u + p.tz * v];
  const A = [u0, -h], B = [u1, -h], C = [u1, h], D = [u0, h];
  const ring = [A, B, C, D];
  for (let i = 0; i < 4; i++) {
    const a = ring[i], b = ring[(i + 1) % 4];
    geo.quad(c(a[0], a[1], y0), c(b[0], b[1], y0), c(b[0], b[1], y1), c(a[0], a[1], y1), color);
  }
  geo.quad(c(A[0], A[1], y1), c(B[0], B[1], y1), c(C[0], C[1], y1), c(D[0], D[1], y1), color);
}

// ---------------------------------------------------------------------------------------------
/**
 * Build everything. `yieldFn` (optional, async) is awaited periodically to keep frames < 50 ms.
 * `skipSteps` (optional Set of way ids): steps drawn by another layer (heroes.json escaliers.roadWays).
 * Returns { geos: {group: Geo}, stats }.
 */
export async function buildRoads({ roads, render, bridges, areaData, hf, yieldFn = null, budgetMs = 12, skipSteps = null }) {
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  let t0 = now();
  const tick = async () => { if (yieldFn && now() - t0 > budgetMs) { await yieldFn(); t0 = now(); } };
  const geos = {};
  for (const g of GROUPS) geos[g] = new Geo(g === 'markings' || g === 'structure');
  const hints = { inSquare: new Set(render?.inSquare || []), lift: new Set(render?.lift || []) };
  const stats = { ways: 0, ribbons: 0, steps: 0, zebras: 0, centre: 0, discs: 0, structures: 0 };

  // junction bookkeeping
  const nodeInfo = new Map(); // node -> {count, end, mats: {mat: {r, level}}, x, z, y}
  const touch = (node, x, z, mat, r, level, isEnd, y) => {
    let e = nodeInfo.get(node);
    if (!e) { e = { count: 0, end: false, mats: {}, x, z, y: null }; nodeInfo.set(node, e); }
    e.count += isEnd ? 1 : 2;
    e.end = e.end || isEnd;
    if (y !== null && y !== undefined) e.y = e.y === null ? y : Math.max(e.y, y);
    const m = e.mats[mat] || (e.mats[mat] = { r: 0, level: 0 });
    m.r = Math.max(m.r, r); m.level = Math.max(m.level, level);
  };

  const bounds = { x0: hf.x0, z0: hf.z0, x1: hf.x0 + (hf.cols - 1) * hf.res, z1: hf.z0 + (hf.rows - 1) * hf.res };
  for (const w of roads.ways) {
    const st = wayStyle(w, hints);
    if (!st) continue;
    // stay on the heightfield
    let inside = false;
    for (let i = 0; i < w.pts.length; i += 2) {
      if (w.pts[i] > bounds.x0 && w.pts[i] < bounds.x1 && w.pts[i + 1] > bounds.z0 && w.pts[i + 1] < bounds.z1) { inside = true; break; }
    }
    if (!inside) continue;
    stats.ways++;
    let ys = w.bridge && w.ys ? w.ys : null;
    let pts = w.pts;
    const clipped = clipToBounds(pts, ys, bounds);
    if (!clipped) continue;
    if (clipped !== true) { pts = clipped.pts; ys = clipped.ys; }
    if (st.type === 'zebra') {
      dashes(geos.markings, hf, pts, ys, { dash: 0.5, gap: 0.5, width: 4.0, start: 0.4, end: 0.4, level: 6, color: COLORS.yellow });
      stats.zebras++;
    } else if (st.type === 'steps') {
      // stair ways the heroes layer models itself (covered Escaliers du Marché): no second stair mesh
      if (skipSteps?.has(w.id)) { stats.heroSteps = (stats.heroSteps || 0) + 1; continue; }
      stairs(geos.steps, hf, pts, ys, w.width, w.stepCount);
      stats.steps++;
    } else {
      ribbon(geos[st.mat], hf, pts, w.width, st.level, ys);
      stats.ribbons++;
      if (st.centre) {
        dashes(geos.markings, hf, pts, ys, { dash: 3, gap: 5, width: 0.15, start: 4, end: 4, level: 6, color: COLORS.white });
        stats.centre++;
      }
      const nn = w.nodes.length;
      for (let k = 0; k < nn; k++) {
        const x = w.pts[2 * k], z = w.pts[2 * k + 1];
        if (x < bounds.x0 || x > bounds.x1 || z < bounds.z0 || z > bounds.z1) continue;
        touch(w.nodes[k], w.pts[2 * k], w.pts[2 * k + 1], st.mat, w.width / 2, st.level, k === 0 || k === nn - 1, ys ? ys[k] : null);
      }
    }
    await tick();
  }
  // junction discs
  for (const e of nodeInfo.values()) {
    if (!(e.count >= 3 || (e.end && e.count >= 2))) continue;
    for (const [mat, m] of Object.entries(e.mats)) {
      if (m.r < 0.6) continue;
      const ground = hf.getHeight(e.x, e.z);
      const y = e.y !== null && e.y > ground + 0.3 ? e.y : null;
      disc(geos[mat], hf, e.x, e.z, m.r, m.level, y);
      stats.discs++;
    }
  }
  await tick();
  // paved areas (squares)
  if (areaData) {
    if (areaData.pavers) areas(geos.pavers, hf, areaData.pavers, 1);
    if (areaData.asphalt) areas(geos.asphalt, hf, areaData.asphalt, 2.5);
  }
  await tick();
  // bridges
  for (const s of bridges?.structures || []) {
    bridgeStructure(geos.structure, hf, s);
    stats.structures++;
    await tick();
  }
  stats.triangles = {};
  let tot = 0;
  for (const g of GROUPS) { stats.triangles[g] = geos[g].triangles; tot += geos[g].triangles; }
  stats.triangles.total = tot;
  return { geos, stats };
}

/** Clip a polyline to the heightfield rectangle. true = fully inside, null = outside,
 *  else { pts, ys } of the inside part (first inside run, which is all the pipeline keeps). */
export function clipToBounds(pts, ys, b) {
  const n = pts.length / 2;
  const ins = (x, z) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;
  let all = true;
  for (let i = 0; i < n; i++) if (!ins(pts[2 * i], pts[2 * i + 1])) { all = false; break; }
  if (all) return true;
  const outP = [], outY = [];
  const push = (x, z, y) => { outP.push(x, z); outY.push(y); };
  for (let i = 0; i < n - 1; i++) {
    const x0 = pts[2 * i], z0 = pts[2 * i + 1], x1 = pts[2 * i + 2], z1 = pts[2 * i + 3];
    const y0 = ys ? ys[i] : 0, y1 = ys ? ys[i + 1] : 0;
    // Liang–Barsky
    let t0 = 0, t1 = 1;
    const dx = x1 - x0, dz = z1 - z0;
    let ok = true;
    for (const [p, q] of [[-dx, x0 - b.x0], [dx, b.x1 - x0], [-dz, z0 - b.z0], [dz, b.z1 - z0]]) {
      if (p === 0) { if (q < 0) { ok = false; break; } continue; }
      const r = q / p;
      if (p < 0) { if (r > t1) { ok = false; break; } if (r > t0) t0 = r; } else { if (r < t0) { ok = false; break; } if (r < t1) t1 = r; }
    }
    if (!ok) { if (outP.length) break; continue; }
    const ax = x0 + dx * t0, az = z0 + dz * t0, bx = x0 + dx * t1, bz = z0 + dz * t1;
    if (!outP.length) push(ax, az, y0 + (y1 - y0) * t0);
    push(bx, bz, y0 + (y1 - y0) * t1);
    if (t1 < 1) break;
  }
  return outP.length >= 4 ? { pts: outP, ys: ys ? outY : null } : null;
}

/** Spatial tiles (2 × 3 over the core) so frustum culling skips far road meshes. */
export function tileOf(x, z) {
  const ix = x < 0 ? 0 : 1;
  const iz = z < -500 ? 0 : z < 500 ? 1 : 2;
  return iz * 2 + ix;
}
export const TILE_COUNT = 6;

/** Split a Geo into per-tile typed arrays (triangles by centroid). */
export function splitTiles(geo) {
  const a = geo.arrays();
  const nt = a.index.length / 3;
  const tileTris = Array.from({ length: TILE_COUNT }, () => []);
  const p = a.position;
  for (let t = 0; t < nt; t++) {
    const i0 = a.index[3 * t], i1 = a.index[3 * t + 1], i2 = a.index[3 * t + 2];
    const cx = (p[3 * i0] + p[3 * i1] + p[3 * i2]) / 3, cz = (p[3 * i0 + 2] + p[3 * i1 + 2] + p[3 * i2 + 2]) / 3;
    tileTris[tileOf(cx, cz)].push(t);
  }
  const out = [];
  const remap = new Int32Array(geo.n);
  for (let tile = 0; tile < TILE_COUNT; tile++) {
    const tris = tileTris[tile];
    if (!tris.length) { out.push(null); continue; }
    remap.fill(-1);
    let nv = 0;
    const index = new Uint32Array(tris.length * 3);
    for (let k = 0; k < tris.length; k++) {
      for (let c = 0; c < 3; c++) {
        const v = a.index[3 * tris[k] + c];
        if (remap[v] < 0) remap[v] = nv++;
        index[3 * k + c] = remap[v];
      }
    }
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), lvl = new Float32Array(nv);
    const col = a.color ? new Float32Array(nv * 3) : null;
    for (let v = 0; v < geo.n; v++) {
      const r = remap[v];
      if (r < 0) continue;
      pos[3 * r] = p[3 * v]; pos[3 * r + 1] = p[3 * v + 1]; pos[3 * r + 2] = p[3 * v + 2];
      nrm[3 * r] = a.normal[3 * v]; nrm[3 * r + 1] = a.normal[3 * v + 1]; nrm[3 * r + 2] = a.normal[3 * v + 2];
      uv[2 * r] = a.uv[2 * v]; uv[2 * r + 1] = a.uv[2 * v + 1];
      lvl[r] = a.lvl[v];
      if (col) { col[3 * r] = a.color[3 * v]; col[3 * r + 1] = a.color[3 * v + 1]; col[3 * r + 2] = a.color[3 * v + 2]; }
    }
    out.push({ position: pos, normal: nrm, uv, lvl, color: col, index });
  }
  return out;
}

// Rolling stock geometry (Node-safe arrays): lofted car bodies with real dimensions, noses, bogies, wheels,
// gangways, roof equipment, pantographs (raised to the contact wire), buffers. UVs point into the livery
// atlas drawn by livery.js (ATLAS layout below). Car frame: x across (+x = right side), y up from the rail
// top, z along the car, +z = front (cab end). Owner: rail agent.
//
// Dimensions from the makers' / SBB data sheets (rounded): Re 460 18.5 × 2.97 × 4.0 m (body), IC2000 Dosto
// 26.8 × 2.8 × 4.6, FV-Dosto RABe 502 26.9/24.4 × 2.8 × 4.6, KISS RABe 511 26.0/24.5 × 2.8 × 4.6, FLIRT RABe 523
// 19.4/17.6 × 2.88 × 3.95, TGV 2N2 power car 20.4 × 2.81 × 4.0, duplex trailer 19.2 × 2.9 × 4.3.

export const CW_HEIGHT = 5.3;     // contact wire above rail top (rail data cwH)

// Atlas: 4096 × 2048. Side panels 2048 × 256 (2 columns × 6 rows), then fronts 256 × 256 and decals below.
export const ATLAS = { W: 4096, H: 2048, PW: 2048, PH: 256 };
export const SIDE_SLOT = (i) => ({ x: (i % 2) * 2048, y: Math.floor(i / 2) * 256, w: 2048, h: 256 });
export const FRONT_SLOT = (i) => ({ x: i * 256, y: 1536, w: 256, h: 256 });            // 0..15
export const DECAL_SLOT = (i) => ({ x: (i % 8) * 512, y: 1792 + Math.floor(i / 8) * 64, w: 512, h: 64 }); // 0..31
export const SWATCH = { x: 0, y: 1920 };                                                  // 32 × 32 px cells
export const SWATCHES = ['bogie', 'black', 'roofgrey', 'steel', 'bellows', 'underfloor', 'wheel', 'insul', 'red', 'white', 'lightgrey', 'skirt', 'pantograph', 'glassdark', 'yellow', 'darkred'];

/** Body types. nose: { len, top (tip height), w (tip width factor), knee (height below which the profile is not compressed), pow } */
export const TYPES = {
  re460: { L: 18.5, W: 2.97, H: 3.98, bLow: 1.02, bHigh: 1.02, nose: { len: 1.9, top: 2.85, w: 0.86, knee: 2.15, pow: 1.4 }, noseBack: true, fam: 'loco', panto: [6.2], roof: 'loco' },
  ic2a: { L: 26.8, W: 2.8, H: 4.6, bLow: 0.42, bHigh: 1.05, fam: 'dosto', roof: 'coach' },
  ic2b: { L: 26.8, W: 2.8, H: 4.6, bLow: 0.42, bHigh: 1.05, fam: 'dosto', roof: 'coach' },
  ic2bt: { L: 26.8, W: 2.8, H: 4.6, bLow: 0.42, bHigh: 1.05, nose: { len: 2.1, top: 3.75, w: 0.8, knee: 1.15, pow: 1.6 }, fam: 'dosto', roof: 'coach' },
  d502e: { L: 26.9, W: 2.8, H: 4.6, bLow: 0.42, bHigh: 1.05, nose: { len: 4.6, top: 1.75, w: 0.42, knee: 1.05, pow: 1.25 }, fam: 'dosto', roof: 'emu' },
  d502m: { L: 24.4, W: 2.8, H: 4.6, bLow: 0.42, bHigh: 1.05, fam: 'dosto', panto: [-5.0], roof: 'emu' },
  k511e: { L: 26.0, W: 2.8, H: 4.6, bLow: 0.42, bHigh: 1.05, nose: { len: 3.3, top: 2.3, w: 0.5, knee: 1.0, pow: 1.35 }, fam: 'dosto', roof: 'emu' },
  k511m: { L: 24.5, W: 2.8, H: 4.6, bLow: 0.42, bHigh: 1.05, fam: 'dosto', panto: [-4.5], roof: 'emu' },
  f523e: { L: 19.4, W: 2.88, H: 3.95, bLow: 0.6, bHigh: 0.6, nose: { len: 2.5, top: 2.15, w: 0.56, knee: 0.95, pow: 1.3 }, fam: 'single', roof: 'emu' },
  f523m: { L: 17.6, W: 2.88, H: 3.95, bLow: 0.6, bHigh: 0.6, fam: 'single', panto: [2.5], roof: 'emu' },
  tgvp: { L: 20.4, W: 2.81, H: 4.0, bLow: 0.98, bHigh: 0.98, nose: { len: 6.2, top: 1.45, w: 0.4, knee: 0.98, pow: 1.15 }, fam: 'loco', panto: [-6.5], roof: 'loco' },
  tgvt: { L: 19.2, W: 2.9, H: 4.32, bLow: 0.45, bHigh: 1.05, fam: 'dosto', roof: 'coach' },
};
export const TYPE_KEYS = Object.keys(TYPES);
export const FRONT_KEYS = TYPE_KEYS.filter((k) => TYPES[k].nose);

/** Half profile (right side, bottom centre → roof centre) for a body family: [[x, y], ...] */
export function halfProfile(t) {
  const hw = t.W / 2, H = t.H, b = Math.min(t.bLow, t.bHigh);
  if (t.fam === 'single') {
    return [[0, b], [hw - 0.18, b], [hw - 0.05, b + 0.08], [hw - 0.01, b + 0.3], [hw, 1.1], [hw, 2.5], [hw - 0.03, 2.95], [hw - 0.12, 3.35],
      [hw - 0.3, 3.65], [hw - 0.6, 3.84], [hw - 0.95, 3.92], [0, H]];
  }
  if (t.fam === 'loco') {
    return [[0, b], [hw - 0.12, b], [hw - 0.03, b + 0.06], [hw, b + 0.25], [hw, 2.9], [hw - 0.03, 3.3], [hw - 0.14, 3.62], [hw - 0.34, 3.84],
      [hw - 0.7, 3.94], [0, H]];
  }
  // double deck
  return [[0, b], [hw - 0.16, b], [hw - 0.04, b + 0.07], [hw - 0.01, b + 0.3], [hw, 1.0], [hw, 3.1], [hw - 0.04, 3.6], [hw - 0.14, 3.98],
    [hw - 0.32, 4.28], [hw - 0.6, 4.48], [hw - 0.95, H - 0.04], [0, H]];
}

/** Arc length param of the profile (for v), and the height → v map used by the livery painter. */
export function profileParams(t) {
  const P = halfProfile(t);
  const s = [0];
  for (let i = 1; i < P.length; i++) s.push(s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const total = s[s.length - 1];
  const v = s.map((x) => x / total);
  /** height on the side (y) → v (only meaningful on the side part) */
  const vOfY = (y) => {
    for (let i = 1; i < P.length; i++) {
      if (P[i][1] >= y) { const f = (y - P[i - 1][1]) / ((P[i][1] - P[i - 1][1]) || 1); return v[i - 1] + (v[i] - v[i - 1]) * Math.max(0, Math.min(1, f)); }
    }
    return 1;
  };
  return { P, v, total, vOfY };
}

class Geo {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.idx = []; }
  get n() { return this.pos.length / 3; }
  v(p, nm, uv) { this.pos.push(p[0], p[1], p[2]); this.nor.push(nm[0], nm[1], nm[2]); this.uv.push(uv[0], uv[1]); return this.n - 1; }
  tri(a, b, c) { this.idx.push(a, b, c); }
}

const A = ATLAS;
const uvSide = (slot, u, v) => { const s = SIDE_SLOT(slot); return [(s.x + u * s.w) / A.W, 1 - (s.y + (1 - v) * s.h) / A.H]; };
const uvFront = (slot, u, v) => { const s = FRONT_SLOT(slot); return [(s.x + u * s.w) / A.W, 1 - (s.y + (1 - v) * s.h) / A.H]; };
const uvDecal = (slot, u, v) => { const s = DECAL_SLOT(slot); return [(s.x + u * s.w) / A.W, 1 - (s.y + (1 - v) * s.h) / A.H]; };
export const uvSwatch = (name) => { const i = SWATCHES.indexOf(name); return [(SWATCH.x + i * 32 + 16) / A.W, 1 - (SWATCH.y + 16) / A.H]; };

/** Body bottom height at z (Dosto "well" between the bogies). */
function bottomAt(t, z) {
  const e = t.L / 2 - Math.abs(z);
  if (t.bLow === t.bHigh) return t.bLow;
  const f = Math.min(1, Math.max(0, (e - 3.9) / 0.6));
  return t.bHigh + (t.bLow - t.bHigh) * f;
}

/**
 * Build one car type → { position, normal, uv, index } (Float32Array/Uint32Array).
 * decals: [{ slot, z, y, w, h }] text quads on both sides (see livery.js).
 */
export function buildCar(key, decals = []) {
  const t = TYPES[key];
  const slot = TYPE_KEYS.indexOf(key);
  const frontSlot = FRONT_KEYS.indexOf(key);
  const g = new Geo();
  const { P, v: pv } = profileParams(t);
  const hw = t.W / 2, L = t.L, H = t.H;
  const nose = t.nose;
  // ring stations along z: rear end … front end
  const zs = new Set();
  const step = 1.5;
  for (let z = -L / 2; z <= L / 2 + 1e-6; z += step) zs.add(+z.toFixed(3));
  for (const e of [3.9, 4.2, 4.5]) { zs.add(+(L / 2 - e).toFixed(3)); zs.add(+(-L / 2 + e).toFixed(3)); }
  zs.add(L / 2); zs.add(-L / 2); zs.add(+(L / 2 - 0.25).toFixed(3)); zs.add(+(-L / 2 + 0.25).toFixed(3));
  if (nose) for (let k = 0; k <= 14; k++) zs.add(+(L / 2 - nose.len + (nose.len * k) / 14).toFixed(3));
  if (nose && t.noseBack) for (let k = 0; k <= 14; k++) zs.add(+(-L / 2 + nose.len - (nose.len * k) / 14).toFixed(3));
  const Z = [...zs].filter((z) => z >= -L / 2 - 1e-6 && z <= L / 2 + 1e-6).sort((a, b) => a - b);

  const ringAt = (z) => {
    // nose shaping parameter
    let u = 0, nz = nose;
    if (nose && z > L / 2 - nose.len) u = (z - (L / 2 - nose.len)) / nose.len;
    else if (nose && t.noseBack && z < -L / 2 + nose.len) u = (-L / 2 + nose.len - z) / nose.len;
    const f = u > 0 ? Math.pow(u, nz.pow) : 0;
    const top = u > 0 ? H - (H - nz.top) * f : H;
    const wf = u > 0 ? 1 - (1 - nz.w) * Math.pow(u, 2.2) : 1;
    // end taper for coach ends (non-cab)
    const e = L / 2 - Math.abs(z);
    const endIn = u > 0 ? 0 : (e < 0.25 ? (0.25 - e) * 0.25 : 0);
    const b = bottomAt(t, z);
    const knee = nz ? nz.knee : 1;
    return P.map(([x, y], i) => {
      let yy = y;
      if (u > 0 && y > knee) yy = knee + (y - knee) * (top - knee) / (H - knee);
      let xx = x * wf;
      if (i === 0 || i === 1) yy = Math.max(yy, b);
      else if (yy < b) { yy = b; xx = Math.min(xx, hw * wf - 0.02); }
      if (endIn > 0) { xx = Math.max(0, xx - endIn); yy = Math.min(yy, top - endIn * 1.5); }
      return [xx, yy];
    });
  };

  // side surfaces (right: +x, panel R; left: -x mirrored, panel coordinates mirrored in u)
  const rings = Z.map((z) => ({ z, pts: ringAt(z) }));
  for (const side of [1, -1]) {
    const base = g.n;
    for (const { z, pts } of rings) {
      const u = side > 0 ? (L / 2 - z) / L : (z + L / 2) / L;
      for (let i = 0; i < pts.length; i++) {
        g.v([pts[i][0] * side, pts[i][1], z], [0, 0, 0], uvSide(slot, u, pv[i]));
      }
    }
    const K = P.length;
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < K - 1; i++) {
      const a = base + r * K + i, b = a + K;
      if (side > 0) { g.tri(a, a + 1, b); g.tri(b, a + 1, b + 1); } else { g.tri(a, b, a + 1); g.tri(b, b + 1, a + 1); }
    }
  }
  // end caps (front = nose tip → front panel; rear / non-cab = body colour)
  for (const [ring, front] of [[rings[rings.length - 1], true], [rings[0], false]]) {
    const z = ring.z, pts = ring.pts;
    const cab = nose && (front || t.noseBack);
    const loop = [...pts.map(([x, y]) => [x, y]), ...pts.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
    let cy = 0; for (const p of loop) cy += p[1]; cy /= loop.length;
    const n = [0, 0, front ? 1 : -1];
    const uvOf = (x, y) => (cab ? uvFront(frontSlot, 0.5 + (front ? 1 : -1) * x / t.W, y / H) : uvSwatch(t.fam === 'loco' ? 'red' : 'lightgrey'));
    const c = g.v([0, cy, z], n, uvOf(0, cy));
    const s0 = g.n;
    for (const [x, y] of loop) g.v([x, y, z], n, uvOf(x, y));
    for (let i = 0; i < loop.length; i++) {
      const a = s0 + i, b = s0 + ((i + 1) % loop.length);
      if (front) g.tri(c, a, b); else g.tri(c, b, a); // loop runs CCW seen from +z
    }
  }
  computeNormals(g);

  // ---- parts (flat-shaded, swatch UVs)
  const sw = (name) => uvSwatch(name);
  const box = (cx, cy, cz, sx, sy, sz, name) => addBox(g, [cx, cy, cz], [sx, sy, sz], sw(name));
  const cyl = (p0, p1, r, name, seg = 12) => addCyl(g, p0, p1, r, sw(name), seg);
  // bogies
  const bogieZ = t.fam === 'loco' ? L / 2 - 4.1 : (t.fam === 'single' ? L / 2 - 2.4 : L / 2 - 2.7);
  const wb = t.fam === 'loco' ? 1.4 : 1.25, wr = t.fam === 'loco' ? 0.62 : 0.43;
  for (const bz of [bogieZ, -bogieZ]) {
    box(0, 0.62, bz, 2.05, 0.34, 3.4, 'bogie');
    box(0, 0.46, bz, 1.2, 0.16, 1.2, 'bogie');
    for (const s of [-1, 1]) {
      box(s * 1.08, 0.55, bz, 0.22, 0.42, 3.1, 'bogie');                 // side frames
      for (const a of [-wb, wb]) {
        cyl([s * 0.68, wr, bz + a], [s * 0.81, wr, bz + a], wr, 'wheel', 16);   // wheel
        cyl([s * 0.81, wr, bz + a], [s * 1.0, wr, bz + a], 0.13, 'bogie', 8);   // axle box
        box(s * 1.0, wr + 0.25, bz + a, 0.18, 0.22, 0.3, 'underfloor');         // spring
      }
    }
    cyl([-0.7, wr, bz - wb], [0.7, wr, bz - wb], 0.09, 'bogie', 6);
    cyl([-0.7, wr, bz + wb], [0.7, wr, bz + wb], 0.09, 'bogie', 6);
  }
  // underfloor equipment
  if (t.fam === 'single' || t.fam === 'loco') {
    const span = bogieZ - 2.0;
    box(0, t.bLow - 0.3, 0, 2.3, 0.55, span * 2 * 0.9, 'underfloor');
    for (let k = -2; k <= 2; k++) box(1.05, t.bLow - 0.35, k * span * 0.35, 0.3, 0.45, span * 0.28, 'bogie');
  } else {
    box(0, 0.36, 0, 2.2, 0.1, 2 * (L / 2 - 5.0), 'underfloor');
  }
  // skirts at cab ends, buffers / couplers
  if (nose) {
    const ends = t.noseBack ? [1, -1] : [1];
    for (const e of ends) {
      const zf = e * (L / 2 - 0.15);
      box(0, (t.fam === 'loco' ? 0.5 : 0.42), zf - e * 0.3, t.W * nose.w * 0.92, 0.42, 0.36, 'skirt');   // snowplough / skirt (centre-based box)
      if (key === 're460' || key === 'ic2bt') {
        for (const s of [-0.875, 0.875]) {
          cyl([s, 1.06, zf], [s, 1.06, zf + e * 0.5], 0.09, 'steel', 10);
          cyl([s, 1.06, zf + e * 0.5], [s, 1.06, zf + e * 0.58], 0.2, 'steel', 14);
        }
        box(0, 1.0, zf + e * 0.35, 0.25, 0.18, 0.4, 'black');
      }
    }
  }
  // gangways between cars (dark bellows) on non-cab ends
  const gEnds = nose ? (t.noseBack ? [] : [-1]) : [1, -1];
  for (const e of gEnds) box(0, t.fam === 'dosto' ? 2.3 : 1.75, e * (L / 2 + 0.14), 1.55, 2.1, 0.3, 'bellows'); // end-level floor ≈ 1.2 m (Dosto) / 0.6–0.8 m
  // roof equipment
  if (t.roof === 'emu' || t.roof === 'loco') {
    const n = t.roof === 'loco' ? 3 : 2;
    for (let k = 0; k < n; k++) {
      const z = (k - (n - 1) / 2) * (L * 0.22);
      box(0, H - 0.1, z, 1.5, 0.32, L * 0.12, 'roofgrey');
    }
  } else {
    box(0, H - 0.04, L / 2 - 2.4, 1.0, 0.12, 0.8, 'roofgrey');
    box(0, H - 0.04, -L / 2 + 2.4, 1.0, 0.12, 0.8, 'roofgrey');
  }
  // pantographs (raised: head touches the contact wire)
  for (const pz of t.panto || []) addPantograph(g, pz, roofHeightAt(t, pz), sw);
  // text decals (both sides; text reads left→right on each side)
  for (const d of decals) {
    const y0 = d.y - d.h / 2, y1 = d.y + d.h / 2;
    for (const side of [1, -1]) {
      const x = side * (hw + 0.004);
      // viewer on the right side sees +z on the left
      const zl = side > 0 ? d.z + d.w / 2 : d.z - d.w / 2, zr = side > 0 ? d.z - d.w / 2 : d.z + d.w / 2;
      const n = [side, 0, 0];
      const a = g.v([x, y0, zl], n, uvDecal(d.slot, 0, 0)), b = g.v([x, y0, zr], n, uvDecal(d.slot, 1, 0));
      const c = g.v([x, y1, zr], n, uvDecal(d.slot, 1, 1)), e = g.v([x, y1, zl], n, uvDecal(d.slot, 0, 1));
      if (side > 0) { g.tri(a, c, b); g.tri(a, e, c); } else { g.tri(a, b, c); g.tri(a, c, e); }
    }
  }
  return {
    position: new Float32Array(g.pos), normal: new Float32Array(g.nor), uv: new Float32Array(g.uv),
    index: new Uint32Array(g.idx), tris: g.idx.length / 3,
  };
}

function roofHeightAt(t) { return t.H; }

function addPantograph(g, z, roof, sw) {
  const top = CW_HEIGHT - 0.01;
  const base = roof + 0.38;
  // insulators + frame
  for (const s of [-0.45, 0.45]) for (const dz of [-0.55, 0.55]) addCyl(g, [s, roof - 0.02, z + dz], [s, base - 0.05, z + dz], 0.06, sw('insul'), 8);
  addBox(g, [0, base, z], [1.1, 0.08, 1.4], sw('pantograph'));
  // single-arm pantograph: lower arm from the hinge back, upper arm forward to the head
  const hinge = [0, base + 0.08, z + 0.6];
  const knee = [0, base + (top - base) * 0.55, z - 1.55];
  const head = [0, top - 0.12, z + 0.25];
  for (const s of [-0.28, 0.28]) addCyl(g, [hinge[0] + s, hinge[1], hinge[2]], [knee[0] + s * 0.4, knee[1], knee[2]], 0.035, sw('pantograph'), 6);
  addCyl(g, knee, head, 0.028, sw('pantograph'), 6);
  addCyl(g, [hinge[0], hinge[1] + 0.05, hinge[2] - 0.2], [knee[0], knee[1] - 0.15, knee[2] + 0.3], 0.015, sw('pantograph'), 5);
  // pan head: two contact strips across + horns
  for (const dz of [-0.18, 0.18]) {
    addBox(g, [0, top - 0.035, head[2] + dz], [1.45, 0.04, 0.05], sw('steel'));
    for (const s of [-1, 1]) addCyl(g, [s * 0.72, top - 0.02, head[2] + dz], [s * 0.98, top - 0.22, head[2] + dz], 0.018, sw('pantograph'), 5);
  }
  addBox(g, [0, top - 0.09, head[2]], [0.9, 0.04, 0.42], sw('pantograph'));
}

function addBox(g, c, s, uv) {
  const [cx, cy, cz] = c, [sx, sy, sz] = s;
  const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
  const F = [
    [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0]],
    [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]],
    [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0]],
    [[x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0], [-1, 0, 0]],
    [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]],
    [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]],
  ];
  for (const [a, b, cc, d, n] of F) {
    const i = g.n;
    g.v(a, n, uv); g.v(b, n, uv); g.v(cc, n, uv); g.v(d, n, uv);
    g.tri(i, i + 1, i + 2); g.tri(i, i + 2, i + 3);
  }
}

function addCyl(g, p0, p1, r, uv, seg = 10) {
  const t = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const L = Math.hypot(...t); if (L < 1e-6) return;
  const tz = t.map((c) => c / L);
  let u = Math.abs(tz[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const d = u[0] * tz[0] + u[1] * tz[1] + u[2] * tz[2];
  u = [u[0] - tz[0] * d, u[1] - tz[1] * d, u[2] - tz[2] * d];
  const ul = Math.hypot(...u); u = u.map((c) => c / ul);
  const w = [tz[1] * u[2] - tz[2] * u[1], tz[2] * u[0] - tz[0] * u[2], tz[0] * u[1] - tz[1] * u[0]];
  const v0 = g.n;
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    const n = [u[0] * ca + w[0] * sa, u[1] * ca + w[1] * sa, u[2] * ca + w[2] * sa];
    g.v([p0[0] + n[0] * r, p0[1] + n[1] * r, p0[2] + n[2] * r], n, uv);
    g.v([p1[0] + n[0] * r, p1[1] + n[1] * r, p1[2] + n[2] * r], n, uv);
  }
  for (let i = 0; i < seg; i++) { const a = v0 + 2 * i; g.tri(a, a + 2, a + 1); g.tri(a + 1, a + 2, a + 3); }
  // caps
  for (const [p, sgn] of [[p0, -1], [p1, 1]]) {
    const n = tz.map((c) => c * sgn);
    const c = g.v(p, n, uv); const s0 = g.n;
    for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; g.v([p[0] + (u[0] * Math.cos(a) + w[0] * Math.sin(a)) * r, p[1] + (u[1] * Math.cos(a) + w[1] * Math.sin(a)) * r, p[2] + (u[2] * Math.cos(a) + w[2] * Math.sin(a)) * r], n, uv); }
    for (let i = 0; i < seg; i++) { if (sgn > 0) g.tri(c, s0 + i, s0 + i + 1); else g.tri(c, s0 + i + 1, s0 + i); }
  }
}

/** Smooth normals for the lofted body (positions shared per ring). */
function computeNormals(g) {
  const P = g.pos, N = new Float64Array(P.length);
  const I = g.idx;
  for (let k = 0; k < I.length; k += 3) {
    const a = 3 * I[k], b = 3 * I[k + 1], c = 3 * I[k + 2];
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const i of [a, b, c]) { N[i] += nx; N[i + 1] += ny; N[i + 2] += nz; }
  }
  for (let i = 0; i < P.length; i += 3) {
    const has = g.nor[i] !== 0 || g.nor[i + 1] !== 0 || g.nor[i + 2] !== 0;
    if (has) continue; // caps keep their flat normal
    const L = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1;
    g.nor[i] = N[i] / L; g.nor[i + 1] = N[i + 1] / L; g.nor[i + 2] = N[i + 2] / L;
  }
}

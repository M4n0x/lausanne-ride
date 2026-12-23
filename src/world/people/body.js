// Parametric human body for the people layer: one mesh holding every variant, skinned to rig.js.
// Owner: people agent. Node-safe (no three, no DOM).
//
// Built from swept elliptical rings (torso, limbs, head, shoes, hair shells, skirt, bags) with smooth
// normals. Per vertex:
//   position   bind pose (1.75 m adult, feet at y = 0, facing −z)
//   normal     smooth (averaged over each part)
//   aBones     (bone a, bone b), aWeight = weight of bone a
//   aRegion    REGION id → colour slot / material in the shader
//   aT         region parameter (sleeve / trouser / hem cut, torso height)
//   aMask      variant group (0 = always; otherwise shown only when the instance has that bit)
//   aMorphF/W/C morph deltas: feminine shape, heavy build, child proportions (linear blend)
// buildBody({ lod }) → { position, normal, bones, weight, region, t, mask, morphF, morphW, morphC, index, stats }.

import { BONES, B } from './rig.js';

export const REGION = { SKIN: 0, TORSO: 1, ARM: 2, LEG: 3, SHOE: 4, HAIR: 5, BAG: 6, SKIRT: 7, HEAD: 8, CAP: 9, STRAP: 10, SHOPBAG: 11, HAND: 12, FUZZ: 13, PHONE: 14 };
// variant groups (bit = group − 1 in the instance style bits)
export const GROUP = {
  HAIR_SHORT: 1, HAIR_BOB: 2, HAIR_LONG: 3, HAIR_BUN: 4, HAIR_CURLY: 5, CAP: 6, SKIRT: 7, BACKPACK: 8, CROSSBODY: 9, SHOPBAG: 10, HAIR_PONY: 11,
  HAIR_CROP: 12, HAIR_QUIFF: 13, HAIR_AFRO: 14, HAIR_WAVY: 15,
  PHONE: 16, // shown by the crowd while the 'phone' clip plays (bit 15)
};
// 0 = bald / shaved head
export const HAIR_GROUPS = [0, GROUP.HAIR_SHORT, GROUP.HAIR_BOB, GROUP.HAIR_LONG, GROUP.HAIR_BUN, GROUP.HAIR_CURLY, GROUP.HAIR_PONY, GROUP.HAIR_CROP, GROUP.HAIR_QUIFF, GROUP.HAIR_AFRO, GROUP.HAIR_WAVY];
export const HAIR_MASK = HAIR_GROUPS.reduce((m, g) => (g ? m | (1 << (g - 1)) : m), 0);

const TAU = Math.PI * 2;
const bind = (b) => BONES[b][2];

class Mesh {
  constructor(p) {
    this.p = p; // morph weights { f, w, c }
    this.pos = []; this.bones = []; this.weight = []; this.region = []; this.t = []; this.mask = []; this.index = [];
    this.parts = []; // [v0, v1) ranges with their own normal smoothing
  }
  v(x, y, z, b0, b1, w, region, t, mask) {
    this.pos.push(x, y, z); this.bones.push(b0, b1); this.weight.push(w); this.region.push(region); this.t.push(t); this.mask.push(mask);
    return this.pos.length / 3 - 1;
  }
  begin() { this._v0 = this.pos.length / 3; this._i0 = this.index.length; }
  end() { this.parts.push([this._v0, this.pos.length / 3, this._i0, this.index.length]); }
  // morph-dependent scalar
  m(base, f = 0, w = 0, c = 0) { return base + this.p.f * f + this.p.w * w + this.p.c * c; }
}

/**
 * Tube of rings. rings[i] = { c: [x,y,z], u: [ux,uy,uz], v: [vx,vy,vz], ru, rvn, rvp, b0, b1, w, t, region? }
 * Ring point at angle θ: c + u·ru·cosθ + v·(sinθ<0 ? rvn : rvp)·sinθ. Optional pole caps at either end.
 * Ring vertex order goes counter-clockwise seen from the tube's end so faces point outward.
 */
function tube(M, rings, segs, { region, mask = 0, capStart = null, capEnd = null, flip = false, bump = null, skin = null }) {
  M.begin();
  const base = M.pos.length / 3;
  const ids = [];
  for (const r of rings) {
    const row = [];
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * TAU, ca = Math.cos(a), sa = Math.sin(a);
      const rv = sa < 0 ? r.rvn : r.rvp;
      let x = r.c[0] + r.u[0] * r.ru * ca + r.v[0] * rv * sa;
      let y = r.c[1] + r.u[1] * r.ru * ca + r.v[1] * rv * sa;
      let z = r.c[2] + r.u[2] * r.ru * ca + r.v[2] * rv * sa;
      if (bump) [x, y, z] = bump(x, y, z, ca, sa, r);
      const sk = skin && skin(x, y, z);
      if (sk) row.push(M.v(x, y, z, sk[0], sk[1], sk[2], r.region ?? region, r.t ?? 0, mask));
      else row.push(M.v(x, y, z, r.b0, r.b1 ?? r.b0, r.w ?? 1, r.region ?? region, r.t ?? 0, mask));
    }
    ids.push(row);
  }
  const quad = (a, b, c, d) => { if (flip) M.index.push(a, c, b, b, c, d); else M.index.push(a, b, c, b, d, c); };
  for (let i = 0; i + 1 < ids.length; i++) {
    for (let k = 0; k < segs; k++) {
      const k1 = (k + 1) % segs;
      quad(ids[i][k], ids[i][k1], ids[i + 1][k], ids[i + 1][k1]);
    }
  }
  const pole = (cap, row, start) => {
    const r = start ? rings[0] : rings[rings.length - 1];
    const p = M.v(cap[0], cap[1], cap[2], r.b0, r.b1 ?? r.b0, r.w ?? 1, r.region ?? region, r.t ?? 0, mask);
    for (let k = 0; k < segs; k++) {
      const k1 = (k + 1) % segs;
      if (start !== flip) M.index.push(p, row[k1], row[k]); else M.index.push(p, row[k], row[k1]);
    }
  };
  if (capStart) pole(capStart, ids[0], true);
  if (capEnd) pole(capEnd, ids[ids.length - 1], false);
  M.end();
  return base;
}

// vertical ring helper: centre (x, y, z), half-widths rx, front (−z) rzf, back (+z) rzb.
// Rings with u = +x and v = +z wind outward when the tube is listed top → bottom.
const H = (x, y, z, rx, rzf, rzb, b0, b1, w, t, region) => ({ c: [x, y, z], u: [1, 0, 0], v: [0, 0, 1], ru: rx, rvn: rzf, rvp: rzb, b0, b1, w, t, region });

// ------------------------------------------------------------------ body parts
function torso(M, S) {
  const m = M.m.bind(M);
  const P = B.pelvis, SP = B.spine, C = B.chest, N = B.neck;
  // y, rx, front, back, bones
  const rows = [
    [1.50, m(0.066, -0.008, 0.012, -0.012), m(0.056, -0.006, 0.006), m(0.06, -0.006, 0.008), C, N, 0.6],
    // trapezius slope from the neck to the acromion, then the deltoids: the shoulder cap belongs to the torso
    // (squarer cross-section at the sides) and the arm tube emerges from inside it below the joint
    [1.478, m(0.11, -0.016, 0.02, -0.018), m(0.064, -0.004, 0.012), m(0.07, -0.004, 0.012), C, C, 1],
    [1.458, m(0.152, -0.02, 0.026, -0.03), m(0.07, -0.002, 0.014), m(0.077, -0.004, 0.014), C, C, 1, 'x'],
    [1.438, m(0.188, -0.024, 0.032, -0.038), m(0.08, 0, 0.018), m(0.086, -0.004, 0.017), C, C, 1],
    [1.415, m(0.205, -0.026, 0.034, -0.042), m(0.092, 0.006, 0.022), m(0.093, -0.004, 0.019), C, C, 1],
    [1.39, m(0.204, -0.026, 0.035, -0.042), m(0.1, 0.014, 0.028), m(0.097, -0.004, 0.02), C, C, 1],
    [1.362, m(0.192, -0.023, 0.037, -0.041), m(0.106, 0.022, 0.032), m(0.099, -0.005, 0.022), C, C, 1, 'x'],
    [1.335, m(0.18, -0.02, 0.04, -0.04), m(0.112, 0.03, 0.036), m(0.1, -0.006, 0.024), C, C, 1],
    [1.27, m(0.168, -0.016, 0.046, -0.04), m(0.115, 0.04, 0.046), m(0.099, -0.004, 0.028), C, C, 1],
    [1.20, m(0.157, -0.014, 0.052, -0.036), m(0.106, 0.018, 0.056), m(0.094, -0.002, 0.03), C, SP, 0.5],
    [1.12, m(0.149, -0.016, 0.058, -0.034), m(0.1, -0.004, 0.066), m(0.088, -0.002, 0.03), SP, SP, 1],
    [1.05, m(0.152, -0.01, 0.056, -0.032), m(0.096, -0.008, 0.064), m(0.09, 0.002, 0.03), SP, P, 0.5],
    [0.99, m(0.163, 0.012, 0.05, -0.03), m(0.094, -0.004, 0.05), m(0.104, 0.012, 0.032), P, P, 1],
    [0.93, m(0.168, 0.018, 0.044, -0.03), m(0.092, -0.002, 0.036), m(0.116, 0.018, 0.036), P, P, 1],
    [0.88, m(0.156, 0.014, 0.038, -0.03), m(0.086, 0, 0.028), m(0.108, 0.016, 0.034), P, P, 1],
    [0.84, m(0.122, 0.008, 0.03, -0.024), m(0.074, 0, 0.02), m(0.088, 0.01, 0.028), P, P, 1],
  ];
  const rings = rows.filter((r) => !(r[7] === 'x' && S.torso < 8)) // far LOD: the coarse shoulder is enough
    .map(([y, rx, f, b, b0, b1, w]) => H(0, y, 0, rx, f, b, b0, b1, w, y, REGION.TORSO));
  // squarer (superellipse) section over the shoulders and chest so the sides have depth where the arms join
  const bump = (x, y, z, ca, sa, r) => {
    const k = smooth(1.26, 1.38, y) * (1 - smooth(1.45, 1.485, y));
    if (k <= 0) return [x, y, z];
    const e = 1 - 0.32 * k, rv = sa < 0 ? r.rvn : r.rvp;
    return [r.ru * Math.sign(ca) * Math.abs(ca) ** e, y, rv * Math.sign(sa) * Math.abs(sa) ** e];
  };
  // the deltoid cap on the torso follows the upper arm (up to 55 %), so the shoulder rolls with the arm swing
  // instead of the arm pivoting like a ball joint inside a rigid torso
  const skin = (x, y) => {
    const k = smooth(0.11, 0.19, Math.abs(x)) * smooth(1.31, 1.37, y) * (1 - smooth(1.44, 1.48, y));
    return k > 0.01 ? [C, x < 0 ? B.armL : B.armR, 1 - 0.55 * k] : null;
  };
  tube(M, rings, S.torso, { region: REGION.TORSO, capEnd: [0, 0.81, 0.005], flip: false, bump, skin });
}

// ------------------------------------------------------------------ head, face, ears
// head profile (unscaled, 1.75 m adult): y, half-width, front (−z) radius, back (+z) radius, centre z
const HEAD_ROWS = [
  [1.548, 0.03, 0.04, 0.03, 0.0],
  [1.556, 0.05, 0.072, 0.045, 0.004],
  [1.575, 0.061, 0.086, 0.064, 0.008],
  [1.60, 0.07, 0.092, 0.083, 0.012],
  [1.628, 0.075, 0.094, 0.095, 0.014],
  [1.66, 0.078, 0.09, 0.1, 0.016],
  [1.69, 0.076, 0.082, 0.098, 0.018],
  [1.715, 0.066, 0.068, 0.086, 0.02],
  [1.735, 0.048, 0.048, 0.064, 0.022],
  [1.748, 0.026, 0.026, 0.034, 0.024],
  [1.753, 0.004, 0.004, 0.004, 0.024],
];
// smooth (Catmull-Rom) head half-widths at unscaled height y → [rx, front, back, cz]
function headProf(y) {
  const R = HEAD_ROWS, n = R.length;
  if (y <= R[0][0]) return R[0].slice(1);
  if (y >= R[n - 1][0]) return R[n - 1].slice(1);
  let i = 0;
  while (R[i + 1][0] < y) i++;
  const t = (y - R[i][0]) / (R[i + 1][0] - R[i][0]);
  const p0 = R[Math.max(0, i - 1)], p1 = R[i], p2 = R[i + 1], p3 = R[Math.min(n - 1, i + 2)];
  const out = [];
  for (let k = 1; k <= 4; k++) {
    const a = p0[k], b = p1[k], c = p2[k], d = p3[k];
    out.push(Math.max(0, 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t)));
  }
  return out;
}
const gs = (x, s) => Math.exp(-((x / s) ** 2));
const lerpTab = (tab, y) => {
  if (y <= tab[0][0]) return tab[0][1];
  for (let i = 0; i + 1 < tab.length; i++) if (y <= tab[i + 1][0]) { const [y0, v0] = tab[i], [y1, v1] = tab[i + 1]; return v0 + (v1 - v0) * (y - y0) / (y1 - y0); }
  return tab[tab.length - 1][1];
};
const NOSE = [[1.584, 0], [1.590, 0.004], [1.5955, 0.015], [1.6025, 0.021], [1.61, 0.0175], [1.622, 0.012], [1.638, 0.0072], [1.648, 0.0042], [1.656, 0.0015], [1.662, 0]];
const NOSE_W = [[1.59, 0.012], [1.603, 0.0115], [1.62, 0.0082], [1.645, 0.0072], [1.66, 0.009]];
/** forward (−z) displacement of the face surface at unscaled (x, y); fem = feminine weight; full = all features */
export function faceDepth(x, y, fem, full = true) {
  const ax = Math.abs(x);
  let d = lerpTab(NOSE, y) * gs(x, lerpTab(NOSE_W, y));
  d += (0.004 + 0.003 * (1 - fem)) * gs(x, 0.02) * gs(y - 1.559, 0.008); // chin
  if (!full) return d;
  d += 0.0055 * gs(ax - 0.0135, 0.0055) * gs(y - 1.5985, 0.0055); // nostril wings
  d -= 0.0085 * gs(ax - 0.032, 0.016) * gs(y - 1.6355, 0.0105); // eye sockets
  d += 0.0042 * gs(ax - 0.032, 0.0095) * gs(y - 1.634, 0.0058); // eyeballs under the lids
  d += (0.0035 + 0.002 * (1 - fem)) * gs(y - 1.6525, 0.0065) * gs(ax - 0.028, 0.03); // brow ridge
  d += 0.0042 * gs(ax - 0.047, 0.014) * gs(y - 1.613, 0.012); // cheekbones
  d += (0.0042 + 0.0008 * fem) * gs(x, 0.017) * gs(y - 1.5872, 0.0038); // upper lip
  d += (0.0048 + 0.001 * fem) * gs(x, 0.0145) * gs(y - 1.5788, 0.0042); // lower lip
  d -= 0.0022 * gs(ax - 0.0225, 0.0045) * gs(y - 1.583, 0.005); // mouth corners
  d -= 0.0028 * gs(x, 0.03) * gs(y - 1.5705, 0.0035); // fold under the lower lip
  return d;
}
// LOD0 rows: dense through the face
const HEAD_Y_DETAIL = [1.548, 1.552, 1.556, 1.5615, 1.567, 1.5715, 1.5755, 1.579, 1.5825, 1.586, 1.5895, 1.593, 1.5965, 1.6005, 1.605, 1.6095, 1.614,
  1.619, 1.6235, 1.628, 1.632, 1.636, 1.64, 1.6445, 1.649, 1.6535, 1.658, 1.664, 1.672, 1.682, 1.693, 1.704, 1.715, 1.726, 1.736, 1.744, 1.749];
// LOD0 angles: 14 behind, 28 in front, packed toward the face centre
function headAngles(S) {
  if (!S.headDetail) return Array.from({ length: S.head }, (_, k) => (k / S.head) * TAU);
  const nb = 14, nf = 28, out = [];
  for (let k = 0; k < nb; k++) out.push((k / nb) * Math.PI);
  for (let j = 0; j < nf; j++) { const s = -1 + (2 * j) / nf; out.push(1.5 * Math.PI + (Math.PI / 2) * (0.55 * s + 0.45 * s * s * s)); }
  return out;
}

function neckHead(M, S) {
  const m = M.m.bind(M);
  const N = B.neck, HD = B.head, C = B.chest;
  const hb = bind(B.neck);
  // child: bigger head about the neck base
  const hs = m(1, -0.02, 0, 0.2), cy = hb[1];
  const Y = (y) => cy + (y - cy) * hs, R = (r) => r * hs;
  tube(M, [
    H(0, 1.585, 0.014, m(0.056, -0.008, 0.006), 0.052, m(0.056, -0.006, 0.008), HD, N, 0.5, 0, REGION.SKIN),
    H(0, 1.53, 0.012, m(0.059, -0.009, 0.012), m(0.054, -0.008, 0.008), m(0.058, -0.008, 0.01), N, N, 1, 0, REGION.SKIN),
    H(0, 1.47, 0.008, m(0.068, -0.01, 0.016), m(0.06, -0.008, 0.01), m(0.064, -0.008, 0.012), N, C, 0.5, 0, REGION.SKIN),
  ], S.neck, { region: REGION.SKIN });

  // head: rings chin → crown on the smooth profile; face features displaced forward
  const fem = M.p.f;
  const ys = S.headDetail ? HEAD_Y_DETAIL : HEAD_ROWS.slice(0, -1).map((r) => r[0]);
  const angs = headAngles(S);
  M.begin();
  const ids = [];
  for (const y of ys) {
    let [rx, f, b, cz] = headProf(y);
    rx *= 1 - 0.03 * fem; f *= 1 - 0.02 * fem;
    // jaw: squarer and wider for men
    if (y < 1.6) rx += 0.005 * (1 - fem) * Math.min(1, (1.6 - y) / 0.02) * Math.min(1, (y - 1.548) / 0.012);
    const row = [];
    for (const a of angs) {
      const ca = Math.cos(a), sa = Math.sin(a);
      let x = rx * ca, z = cz + (sa < 0 ? f : b) * sa;
      if (sa < 0) z -= faceDepth(x, y, fem, !!S.headDetail) * Math.min(1, Math.max(0, (-sa - 0.25) / 0.35));
      row.push(M.v(x * hs, Y(y), z * hs, HD, HD, 1, REGION.HEAD, 0, 0));
    }
    ids.push(row);
  }
  const nseg = angs.length;
  for (let i = 0; i + 1 < ids.length; i++) {
    for (let k = 0; k < nseg; k++) {
      const k1 = (k + 1) % nseg;
      M.index.push(ids[i][k], ids[i + 1][k], ids[i][k1], ids[i][k1], ids[i + 1][k], ids[i + 1][k1]);
    }
  }
  const c0 = M.v(0, Y(1.545), 0.0, HD, HD, 1, REGION.HEAD, 0, 0), c1 = M.v(0, Y(1.7525), 0.024 * hs, HD, HD, 1, REGION.HEAD, 0, 0);
  for (let k = 0; k < nseg; k++) {
    const k1 = (k + 1) % nseg;
    M.index.push(c0, ids[0][k], ids[0][k1]);
    M.index.push(c1, ids[ids.length - 1][k1], ids[ids.length - 1][k]);
  }
  M.end();
  const HDp = { Y, R, hs };
  ears(M, S, HDp);
  return HDp;
}

// ears: flat discs on the sides of the head, top tilted back, narrow lobe (region HEAD, t = 1)
function ears(M, S, HDp) {
  if (!S.ear) return;
  const { Y, hs } = HDp;
  const fem = M.p.f;
  for (const sx of [-1, 1]) {
    const rings = [];
    for (let i = 0; i <= S.ear; i++) {
      const u = i / S.ear; // 0 top → 1 lobe
      const y = 1.665 - 0.067 * u;
      const prof = Math.sin(Math.PI * (0.05 + u * 0.9)) ** 0.6;
      const depth = 0.0175 * prof * (1 - 0.4 * u * u);
      const rx = headProf(y)[0] * (1 - 0.03 * fem);
      const cx = sx * (rx + 0.0025 + 0.004 * (1 - u));
      const cz = 0.018 + 0.008 * (1 - u);
      rings.push({ c: [cx * hs, Y(y), cz * hs], u: [1, 0, 0], v: [0, 0, 1], ru: 0.005 * hs * (0.5 + 0.5 * prof), rvn: depth * hs, rvp: depth * hs * 1.05, b0: B.head, b1: B.head, w: 1, t: 1, region: REGION.HEAD });
    }
    const top = rings[0].c, bot = rings[rings.length - 1].c;
    tube(M, rings, S.earSegs, { region: REGION.HEAD, capStart: [top[0], top[1] + 0.002 * hs, top[2]], capEnd: [bot[0], bot[1] - 0.002 * hs, bot[2]] });
  }
}

// ------------------------------------------------------------------ hair
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const jagAt = (k) => { const s = Math.sin(k * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s); };

/**
 * Hair shell: rings from the lowest hair point (hairline / drop) up to the crown, following the smoothed head
 * profile, inflated by thick(ca, sa, u). Options: part {x, w, d} groove along the parting (front-top), clump
 * {n, amp, ph} lumps around the head, jag = ragged tips on the lower edge (strands of different lengths), wave,
 * fuzz = outer strand shell (REGION.FUZZ, alpha-tested in the shader, LOD0 only). Vertex t = u (0 edge → 1 crown).
 */
function hairShell(M, S, HDp, group, o) {
  const { line, thick, drop = null, region = REGION.HAIR, rows = 8, part = null, clump = null, jag = 0, fuzz = 0 } = o;
  const { Y, hs } = HDp;
  const segs = S.hair;
  const nr = Math.max(2, Math.round(rows * (S.hairRows ?? 1)));
  const layers = fuzz && S.fuzz ? [0, fuzz] : [0];
  for (const extra of layers) {
    M.begin();
    const ids = [];
    for (let i = 0; i <= nr; i++) {
      const u = i / nr;
      const row = [];
      for (let k = 0; k < segs; k++) {
        const a = (k / segs) * TAU, ca = Math.cos(a), sa = Math.sin(a);
        const yl = line(ca, sa); // hairline height at this angle
        const yd0 = drop ? Math.min(yl, drop(ca, sa)) : yl;
        const hanging = yd0 < yl - 0.01;
        const yd = yd0 - jag * jagAt(k + (extra ? 7 : 0)) * (hanging ? 1 : 0.3);
        // base point on the (smoothed) head, hairline → top of the head; long hair hangs straight below 1.64
        const yb = yd + (1.753 - yd) * Math.pow(u, 0.85);
        let [rx, f, b, cz] = headProf(Math.min(Math.max(yb, 1.565), 1.753));
        if (yb < 1.64) { const r2 = headProf(1.64); rx = Math.max(rx, r2[0] * (yb < 1.6 ? 0.98 : 1)); b = Math.max(b, r2[2] * 0.97); f = Math.max(f, r2[1] * 0.8); }
        let th = thick(ca, sa, u);
        if (clump) th += clump.amp * (0.5 + 0.5 * Math.cos(clump.n * a + (clump.ph ?? 0))) ** 2;
        if (part) {
          const x0 = rx * ca;
          th *= 1 - (part.d ?? 0.6) * gs(x0 - part.x, part.w) * smooth(0.3, 0.7, u) * (sa < 0 ? 1 : Math.max(0, 1 - sa * 3));
        }
        if (!hanging) th *= 0.3 + 0.7 * smooth(0, 0.16, u); // edge tucked onto the scalp at the hairline
        th += extra * (0.6 + 0.4 * u);
        let px = rx * ca, pz = cz + (sa < 0 ? f : b) * sa;
        // offset outward from the head centre (spherical above the ears, horizontal below)
        let nx = px, ny = yb - Math.min(yb, 1.655), nz = pz - 0.018;
        if (u >= 1) { px = 0; pz = 0.024; nx = 0; ny = 1; nz = 0; }
        const nl = Math.hypot(nx, ny, nz) || 1;
        const x = px + (nx / nl) * th, y = yb + (ny / nl) * th, z = pz + (nz / nl) * th;
        // bone: head; long hair below the jaw follows the chest a little
        const w = y < 1.5 ? 0.4 : (y < 1.56 ? 0.75 : 1);
        row.push(M.v(x * hs, Y(y), z * hs, B.head, B.chest, w, extra ? REGION.FUZZ : region, u, group));
        if (u >= 1) { row.length = 1; break; }
      }
      ids.push(row);
    }
    for (let i = 0; i + 1 < ids.length; i++) {
      const A = ids[i], Bn = ids[i + 1];
      for (let k = 0; k < segs; k++) {
        const k1 = (k + 1) % segs;
        if (Bn.length === 1) M.index.push(A[k], Bn[0], A[k1]);
        else M.index.push(A[k], Bn[k], A[k1], A[k1], Bn[k], Bn[k1]);
      }
    }
    M.end();
  }
}

function hair(M, S, HDp) {
  const front = (ca, sa) => sa < 0 ? -sa : 0; // 0 at sides/back, 1 at the face centre
  const back = (ca, sa) => sa > 0 ? sa : 0;
  const sinU = (u) => Math.sin(Math.PI * u);
  // men: hairline 1.685 at the forehead (temples a little higher), 1.635 over the ears, 1.6 at the nape
  const menLine = (ca, sa) => 1.636 + 0.062 * front(ca, sa) ** 1.5 - 0.035 * back(ca, sa) ** 2 + 0.014 * gs(Math.abs(ca) - 0.52, 0.14) * (sa < 0 ? 1 : 0);
  const tiedLine = (ca, sa) => 1.64 + 0.058 * front(ca, sa) ** 1.5 - 0.03 * back(ca, sa) ** 2;

  // short: tapered sides, volume on top, side parting
  hairShell(M, S, HDp, GROUP.HAIR_SHORT, {
    line: menLine,
    thick: (ca, sa, u) => 0.003 + 0.0035 * smooth(0.1, 0.4, u) + 0.0095 * smooth(0.42, 0.85, u) * (0.75 + 0.25 * front(ca, sa)),
    part: { x: 0.032, w: 0.009, d: 0.55 }, clump: { n: 15, amp: 0.0035 }, jag: 0.003, fuzz: 0.0035,
  });
  // crop / buzz cut: a few millimetres all over
  hairShell(M, S, HDp, GROUP.HAIR_CROP, {
    line: (ca, sa) => menLine(ca, sa) - 0.003,
    thick: (ca, sa, u) => 0.0022 + 0.0016 * u,
    rows: 6,
  });
  // quiff / swept: short sides, long top lifted at the front, deep side parting
  hairShell(M, S, HDp, GROUP.HAIR_QUIFF, {
    line: menLine,
    thick: (ca, sa, u) => 0.0032 + 0.024 * smooth(0.18, 0.75, u) * (0.6 + 0.4 * front(ca, sa)) + 0.006 * front(ca, sa) ** 2 * smooth(0.05, 0.4, u) * (1 - u),
    part: { x: 0.036, w: 0.008, d: 0.75 }, clump: { n: 11, amp: 0.006 }, jag: 0.004, fuzz: 0.0045, rows: 9,
  });
  // bob: to the jaw, light fringe, side parting
  hairShell(M, S, HDp, GROUP.HAIR_BOB, {
    line: (ca, sa) => 1.664 + (0.03 + 0.012 * ca) * front(ca, sa) ** 2,
    drop: (ca, sa) => sa < -0.55 ? 1.664 + (0.03 + 0.012 * ca) * front(ca, sa) ** 2 : 1.56 + 0.035 * front(ca, sa),
    thick: (ca, sa, u) => 0.011 + 0.006 * (1 - u) + 0.007 * sinU(u),
    part: { x: -0.028, w: 0.01, d: 0.6 }, clump: { n: 13, amp: 0.006 }, jag: 0.007, fuzz: 0.005, rows: 9,
  });
  // long: past the shoulders at the back, straight
  hairShell(M, S, HDp, GROUP.HAIR_LONG, {
    line: (ca, sa) => 1.676 + 0.022 * front(ca, sa) ** 2,
    drop: (ca, sa) => sa < -0.6 ? 1.676 + 0.022 * front(ca, sa) ** 2 : 1.40 + 0.1 * Math.max(0, -sa) + 0.05 * (1 - back(ca, sa)),
    thick: (ca, sa, u) => 0.0095 + 0.012 * (1 - u) * (0.5 + 0.5 * back(ca, sa)) + 0.006 * sinU(u),
    part: { x: 0.022, w: 0.01, d: 0.6 }, clump: { n: 12, amp: 0.008, ph: 0.7 }, jag: 0.018, fuzz: 0.005, rows: 11,
  });
  // wavy: shoulder length, big and loose
  hairShell(M, S, HDp, GROUP.HAIR_WAVY, {
    line: (ca, sa) => 1.672 + 0.022 * front(ca, sa) ** 2,
    drop: (ca, sa) => sa < -0.6 ? 1.672 + 0.022 * front(ca, sa) ** 2 : 1.465 + 0.06 * Math.max(0, -sa) + 0.02 * (1 - back(ca, sa)),
    thick: (ca, sa, u) => 0.016 + 0.018 * (1 - u) + 0.007 * sinU(u) + 0.005 * Math.sin(u * 26 + Math.atan2(sa, ca) * 3),
    part: { x: -0.02, w: 0.01, d: 0.55 }, clump: { n: 9, amp: 0.012, ph: 1.3 }, jag: 0.016, fuzz: 0.007, rows: 12,
  });
  // bun / tied back: thin cap, centre parting + a bun at the back of the crown
  hairShell(M, S, HDp, GROUP.HAIR_BUN, {
    line: tiedLine,
    thick: (ca, sa, u) => 0.0045 + 0.003 * sinU(u),
    part: { x: 0, w: 0.006, d: 0.5 }, clump: { n: 22, amp: 0.0015 }, fuzz: 0.003, rows: 7,
  });
  const { Y, hs } = HDp;
  const bun = [];
  const nb = 7;
  for (let i = 0; i <= nb; i++) {
    const a = (i / nb) * Math.PI, r = 0.046 * Math.sin(a);
    bun.push(H(0, Y(1.715 + 0.043 * Math.cos(a)), 0.106 * hs, r * hs, r * hs, r * hs * 0.9, B.head, B.head, 1, 0.5, REGION.HAIR));
  }
  const lump = (x, y, z, ca, sa, r) => { const k = 1 + 0.09 * Math.cos(5 * Math.atan2(sa, ca) + r.c[1] * 140); return [r.c[0] + (x - r.c[0]) * k, y, r.c[2] + (z - r.c[2]) * k]; };
  tube(M, bun.slice(1, -1), Math.max(6, S.hair >> 1), { region: REGION.HAIR, mask: GROUP.HAIR_BUN, capStart: [0, Y(1.758), 0.106 * hs], capEnd: [0, Y(1.672), 0.106 * hs], bump: S.fuzz ? lump : null });
  // ponytail: tied-back cap + tapered tail hanging from the back of the head, swinging out a little
  hairShell(M, S, HDp, GROUP.HAIR_PONY, {
    line: tiedLine,
    thick: (ca, sa, u) => 0.0045 + 0.003 * sinU(u),
    part: { x: 0, w: 0.006, d: 0.5 }, clump: { n: 22, amp: 0.0015 }, fuzz: 0.003, rows: 7,
  });
  const pony = [];
  const pts = [[1.69, 0.1, 0.022, 0.5], [1.665, 0.116, 0.028, 0.5], [1.62, 0.126, 0.031, 0.5], [1.57, 0.126, 0.029, 0.45], [1.52, 0.12, 0.024, 0.35], [1.48, 0.114, 0.017, 0.2], [1.45, 0.11, 0.008, 0.04]];
  pts.forEach(([y, z, r, t], i) => pony.push(H(0, Y(y), z * hs, r * hs, r * hs * 0.8, r * hs * 0.8, B.head, B.chest, i < 3 ? 1 : 0.6, t, REGION.HAIR)));
  tube(M, pony, Math.max(6, S.hair >> 1), { region: REGION.HAIR, mask: GROUP.HAIR_PONY, capStart: [0, Y(1.70), 0.095 * hs], capEnd: [0, Y(1.435), 0.108 * hs] });
  // curly: tight curls, even volume
  hairShell(M, S, HDp, GROUP.HAIR_CURLY, {
    line: (ca, sa) => 1.645 + 0.048 * front(ca, sa) ** 1.5 - 0.02 * back(ca, sa) ** 2,
    thick: (ca, sa, u) => 0.016 + 0.012 * smooth(0, 0.6, u) + 0.006 * Math.cos(9 * Math.atan2(sa, ca)) * Math.cos(u * 16 + Math.atan2(sa, ca) * 2) * (S.fuzz ? 1 : 0.4),
    jag: 0.006, fuzz: 0.006, rows: 10,
  });
  // afro: big rounded volume
  hairShell(M, S, HDp, GROUP.HAIR_AFRO, {
    line: (ca, sa) => 1.628 + 0.062 * front(ca, sa) ** 1.5 - 0.02 * back(ca, sa) ** 2,
    thick: (ca, sa, u) => 0.032 + 0.022 * smooth(0, 0.35, u) + 0.005 * Math.cos(11 * Math.atan2(sa, ca)) * Math.cos(u * 20) * (S.fuzz ? 1 : 0.4),
    fuzz: 0.008, rows: 11,
  });
  // cap (with short hair beneath): crown + brim
  hairShell(M, S, HDp, GROUP.CAP, {
    line: (ca, sa) => 1.675 + 0.012 * front(ca, sa),
    thick: (ca, sa, u) => 0.012 + 0.005 * sinU(u),
    region: REGION.CAP,
  });
  const brim = [];
  const nbr = S.hair;
  M.begin();
  const c0 = M.v(0, Y(1.677), -0.075 * hs, B.head, B.head, 1, REGION.CAP, 0, GROUP.CAP);
  for (let k = 0; k <= nbr; k++) {
    const a = Math.PI + (k / nbr) * Math.PI; // front half (sin < 0)
    const x = Math.cos(a) * 0.082, z = Math.sin(a) * 0.17 - 0.0;
    brim.push(M.v(x * hs, Y(1.68 - 0.012 * Math.max(0, -Math.sin(a)) ** 2), (z - 0.0) * hs, B.head, B.head, 1, REGION.CAP, 1, GROUP.CAP));
  }
  for (let k = 0; k < nbr; k++) M.index.push(c0, brim[k], brim[k + 1]);
  M.end();
}
function arm(M, S, side) {
  const m = M.m.bind(M);
  const sx = side === 'L' ? -1 : 1;
  const A = B['arm' + side], F = B['fore' + side], HN = B['hand' + side], C = B.chest;
  const x0 = bind(A)[0] + sx * m(0, -0.006, 0.03, -0.01);
  const xs = (y) => x0 + sx * (0.19 - Math.abs(bind(A)[0])) * Math.min(1, Math.max(0, (1.43 - y) / 0.3)) - sx * 0.014 * smooth(1.3, 1.42, y);
  // y, rx (side-to-side), front, back, bones, region t (0 shoulder → 1 fingertips)
  const T = (y) => (1.49 - y) / 0.79;
  const rows = [
    [1.425, m(0.022, -0.004, 0.006), 0.026, 0.026, A, C, 0.35],
    [1.408, m(0.036, -0.006, 0.011, -0.006), m(0.038, -0.006, 0.011), m(0.036, -0.006, 0.01), A, C, 0.55],
    [1.385, m(0.044, -0.007, 0.015, -0.008), m(0.045, -0.007, 0.015), m(0.043, -0.006, 0.013), A, C, 0.8],
    [1.34, m(0.047, -0.008, 0.017, -0.009), m(0.047, -0.007, 0.017), m(0.045, -0.007, 0.015), A, A, 1],
    [1.25, m(0.042, -0.007, 0.016, -0.009), m(0.044, -0.006, 0.016), m(0.042, -0.006, 0.014), A, A, 1],
    [1.17, m(0.037, -0.005, 0.012, -0.008), m(0.038, -0.004, 0.012), m(0.038, -0.004, 0.012), A, F, 0.6],
    [1.12, m(0.035, -0.005, 0.01, -0.008), m(0.037, -0.004, 0.01), m(0.036, -0.004, 0.01), F, A, 0.7],
    [1.06, m(0.039, -0.006, 0.01, -0.008), m(0.041, -0.005, 0.01), m(0.037, -0.004, 0.008), F, F, 1],
    [0.97, m(0.032, -0.004, 0.008, -0.006), m(0.033, -0.004, 0.008), m(0.03, -0.004, 0.006), F, F, 1],
    [0.9, m(0.024, -0.003, 0.005, -0.004), m(0.029, -0.004, 0.006), m(0.026, -0.004, 0.005), F, HN, 0.5],
  ];
  const rings = rows.map(([y, rx, f, b, b0, b1, w]) => H(xs(y), y, 0.012, rx, f, b, b0, b1, w, T(y), REGION.ARM));
  tube(M, rings, S.arm, { region: REGION.ARM, capStart: [xs(1.43), 1.43, 0.012] });
  // hand: rounded mitten with relaxed curled fingers, thumb side forward. The top ring starts inside the sleeve /
  // forearm and is skinned half to the forearm, so the wrist never opens a gap when the hand bends.
  const hrows = [
    [0.915, 0.022, 0.026, 0.024, F, HN, 0.5],
    [0.885, 0.023, 0.031, 0.028, HN, F, 0.8],
    [0.85, 0.024, 0.041, 0.031, HN, HN, 1],
    [0.81, 0.022, 0.042, 0.03, HN, HN, 1],
    [0.775, 0.019, 0.036, 0.026, HN, HN, 1],
    [0.745, 0.014, 0.025, 0.019, HN, HN, 1],
  ];
  if (S.hand < 6) hrows.splice(4, 1); // far LODs: one ring less
  const hr = hrows.map(([y, rx, f, b, b0, b1, w]) => H(xs(0.9) + sx * 0.002, y, 0.006, m(rx, -0.002, 0.003, -0.003), m(f, -0.006, 0.004, -0.006), m(b, -0.004, 0.003, -0.005), b0, b1, w, T(y), REGION.HAND));
  tube(M, hr, S.hand, { region: REGION.HAND, capEnd: [xs(0.9) + sx * 0.002, 0.725, 0.004] });
}

function leg(M, S, side) {
  const m = M.m.bind(M);
  const sx = side === 'L' ? -1 : 1;
  const T = B['thigh' + side], SH = B['shin' + side], F = B['foot' + side], P = B.pelvis;
  const xs = (y) => sx * (0.092 + 0.008 * Math.min(1, (0.925 - y) / 0.4)) + sx * m(0, 0.004, 0.012, -0.012);
  const LT = (y) => (0.94 - y) / 0.85;
  const rows = [
    [0.955, m(0.084, 0.006, 0.028, -0.01), m(0.08, 0.002, 0.026), m(0.088, 0.008, 0.03), T, P, 0.5],
    [0.9, m(0.083, 0.008, 0.03, -0.012), m(0.08, 0.004, 0.028), m(0.086, 0.01, 0.03), T, P, 0.85],
    [0.8, m(0.074, 0.006, 0.028, -0.012), m(0.074, 0.004, 0.026), m(0.074, 0.006, 0.026), T, T, 1],
    [0.7, m(0.064, 0.004, 0.022, -0.01), m(0.066, 0.002, 0.02), m(0.062, 0.004, 0.02), T, T, 1],
    [0.6, m(0.054, 0.002, 0.016, -0.008), m(0.056, 0, 0.016), m(0.052, 0.002, 0.014), T, T, 1],
    [0.54, m(0.05, 0, 0.012, -0.008), m(0.052, 0, 0.012), m(0.048, 0, 0.01), T, SH, 0.8],
    [0.5, m(0.048, 0, 0.01, -0.008), m(0.05, 0, 0.01), m(0.046, 0, 0.01), SH, T, 0.55],
    [0.46, m(0.047, 0, 0.01, -0.008), m(0.046, 0, 0.01), m(0.05, 0, 0.012), SH, T, 0.85],
    [0.39, m(0.05, -0.002, 0.012, -0.008), m(0.044, -0.002, 0.01), m(0.06, -0.002, 0.014), SH, SH, 1],
    [0.31, m(0.046, -0.002, 0.01, -0.008), m(0.04, -0.002, 0.008), m(0.052, -0.002, 0.012), SH, SH, 1],
    [0.22, m(0.037, -0.002, 0.006, -0.006), m(0.034, -0.002, 0.006), m(0.038, -0.002, 0.006), SH, SH, 1],
    [0.14, m(0.03, -0.002, 0.004, -0.004), m(0.03, -0.002, 0.004), m(0.03, -0.002, 0.004), SH, SH, 1],
    [0.1, 0.032, 0.034, 0.034, SH, F, 0.6],
    [0.07, 0.034, 0.038, 0.04, F, SH, 0.7],
  ];
  const rings = rows.map(([y, rx, f, b, b0, b1, w]) => H(xs(y), y, 0, rx, f, b, b0, b1, w, LT(y), REGION.LEG));
  tube(M, rings, S.leg, { region: REGION.LEG });
  // shoe: rings along −z, cross-section in x (width) and y (height); sole flat on y = 0
  const fx = xs(0.08) + sx * 0.004;
  const shoe = [
    // z, half-width, top (above centre), bottom (to sole), centre y
    [0.068, 0.026, 0.03, 0.03, 0.04],
    [0.05, 0.038, 0.052, 0.042, 0.044],
    [0.015, 0.043, 0.058, 0.047, 0.048],
    [-0.035, 0.045, 0.05, 0.043, 0.044],
    [-0.09, 0.047, 0.038, 0.036, 0.037],
    [-0.14, 0.045, 0.03, 0.031, 0.032],
    [-0.175, 0.036, 0.024, 0.028, 0.029],
    [-0.195, 0.022, 0.016, 0.024, 0.026],
  ];
  const sr = shoe.map(([z, hw, top, bot, cy]) => ({ c: [fx + sx * 0.004 * Math.min(1, -z / 0.1), cy, z], u: [1, 0, 0], v: [0, 1, 0], ru: m(hw, -0.004, 0.003, -0.006), rvn: bot, rvp: top, b0: F, b1: z > 0.03 ? SH : F, w: z > 0.03 ? 0.85 : 1, t: (cy - bot < 0.004 ? 0 : 0), region: REGION.SHOE }));
  tube(M, sr, S.shoe, { region: REGION.SHOE, capStart: [fx, 0.04, 0.074], capEnd: [fx + sx * 0.004, 0.025, -0.203], flip: true });
}

function skirt(M, S) {
  const P = B.pelvis;
  const m = M.m.bind(M);
  const rows = [
    [1.03, m(0.158, 0.0, 0.05, -0.02), m(0.104, 0, 0.06), m(0.098, 0.008, 0.032)],
    [0.95, m(0.182, 0.008, 0.046), m(0.112, 0, 0.044), m(0.13, 0.012, 0.036)],
    [0.84, m(0.2, 0.008, 0.042), m(0.142, 0, 0.036), m(0.152, 0.01, 0.034)],
    [0.7, m(0.222, 0.008, 0.04), m(0.18, 0, 0.034), m(0.18, 0.008, 0.032)],
    [0.56, m(0.24, 0.008, 0.04), m(0.212, 0, 0.034), m(0.205, 0.008, 0.03)],
    [0.5, m(0.245, 0.008, 0.04), m(0.222, 0, 0.034), m(0.212, 0.008, 0.03)],
  ];
  M.begin();
  const segs = S.skirt;
  const ids = [];
  rows.forEach(([y, rx, f, b], i) => {
    const row = [];
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * TAU, ca = Math.cos(a), sa = Math.sin(a);
      const x = rx * ca, z = (sa < 0 ? f : b) * sa;
      const fold = 1 + 0.035 * Math.sin(a * 9) * Math.min(1, (1.0 - y) / 0.3);
      // lower skirt follows the nearer thigh
      // (most of the front and back panels too, so a striding knee pushes the hem instead of poking through)
      const follow = Math.max(0, Math.min(1, (0.98 - y) / 0.46)) * 0.8 * Math.min(1, Math.abs(ca) * 2.4);
      const thigh = ca < 0 ? B.thighL : B.thighR;
      row.push(M.v(x * fold, y, z * fold, P, thigh, 1 - follow, REGION.SKIRT, (1.03 - y) / 0.53, GROUP.SKIRT));
    }
    ids.push(row);
  });
  for (let i = 0; i + 1 < ids.length; i++) {
    for (let k = 0; k < segs; k++) {
      const k1 = (k + 1) % segs, a = ids[i][k], b = ids[i][k1], c = ids[i + 1][k], d = ids[i + 1][k1];
      M.index.push(a, b, c, b, d, c);
    }
  }
  M.end();
}

// rounded box helper (tube with superellipse-ish section along y), for bags
function box(M, S, cx, cy, cz, w, h, d, bone, region, mask, { bone1 = bone, w0 = 1, ry = 0 } = {}) {
  const n = 5;
  const rings = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const y = cy + h / 2 - h * t;
    const round = Math.pow(Math.sin(Math.PI * (0.06 + 0.88 * t)), 0.18);
    rings.push({ c: [cx, y, cz], u: [Math.cos(ry), 0, -Math.sin(ry)], v: [Math.sin(ry), 0, Math.cos(ry)], ru: (w / 2) * round, rvn: (d / 2) * round, rvp: (d / 2) * round, b0: bone, b1: bone1, w: w0, t: t, region });
  }
  // squarish section: bump points toward the corners
  const bump = (x, y, z, ca, sa, r) => {
    const k = 1 + 0.32 * Math.abs(Math.sin(2 * Math.atan2(sa, ca))) ** 1.2;
    return [r.c[0] + (x - r.c[0]) * k, y, r.c[2] + (z - r.c[2]) * k];
  };
  tube(M, rings, S.bag, { region, mask, capStart: [cx, cy + h / 2 + 0.004, cz], capEnd: [cx, cy - h / 2 - 0.004, cz], bump });
}

function strap(M, S, pts, bone, mask, r = 0.012, bones = null) {
  if (S.noStraps) return;
  // flat band through pts (each [x,y,z]); cross-section: wide along the body surface
  const rings = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    // u: horizontal, perpendicular to the tangent, in the xz plane (outward-ish)
    let ux = tz, uz = -tx, ul = Math.hypot(ux, uz);
    if (ul < 1e-3) { ux = 1; uz = 0; ul = 1; }
    ux /= ul; uz /= ul;
    const vx = ty * uz - tz * 0, vy = tz * ux - tx * uz, vz = tx * 0 - ty * ux;
    const bb = bones ? bones[i] : [bone, bone, 1];
    rings.push({ c: pts[i], u: [ux, 0, uz], v: [vx, vy, vz], ru: r * 1.9, rvn: r * 0.35, rvp: r * 0.35, b0: bb[0], b1: bb[1], w: bb[2], t: i / (pts.length - 1), region: REGION.STRAP });
  }
  tube(M, rings, 4, { region: REGION.STRAP, mask });
}

function bags(M, S) {
  const C = B.chest, P = B.pelvis;
  // backpack
  box(M, S, 0, 1.21, 0.158, 0.29, 0.4, 0.125, C, REGION.BAG, GROUP.BACKPACK, { bone1: B.spine, w0: 0.8 });
  for (const sx of [-1, 1]) {
    strap(M, S, [[sx * 0.09, 1.36, 0.105], [sx * 0.105, 1.465, 0.06], [sx * 0.11, 1.475, -0.02], [sx * 0.115, 1.42, -0.1], [sx * 0.13, 1.3, -0.118], [sx * 0.15, 1.2, -0.105], [sx * 0.162, 1.13, -0.06], [sx * 0.155, 1.08, 0.04], [sx * 0.12, 1.06, 0.11]], C, GROUP.BACKPACK, 0.012);
  }
  // crossbody bag at the front-right hip, strap over the left shoulder
  box(M, S, 0.135, 0.99, -0.115, 0.2, 0.15, 0.055, P, REGION.BAG, GROUP.CROSSBODY, { bone1: B.spine, w0: 0.7, ry: -0.35 });
  strap(M, S, [[0.17, 1.06, -0.1], [0.12, 1.2, -0.12], [0.0, 1.33, -0.118], [-0.09, 1.44, -0.085], [-0.12, 1.48, 0.0], [-0.1, 1.42, 0.09], [-0.02, 1.28, 0.105], [0.1, 1.12, 0.105], [0.17, 1.03, 0.06], [0.18, 1.02, -0.06]], C, GROUP.CROSSBODY, 0.01,
    [[P, C, 0.6], [C, P, 0.8], [C, C, 1], [C, C, 1], [C, C, 1], [C, C, 1], [C, C, 1], [C, P, 0.8], [P, C, 0.7], [P, C, 0.7]]);
  // phone in the right palm (screen toward the face in the phone pose); near LODs only
  if (!S.noStraps) box(M, S, 0.166, 0.80, -0.006, 0.009, 0.14, 0.068, B.handR, REGION.PHONE, GROUP.PHONE);
  // shopping bag carried in the right hand
  const hx = 0.195;
  box(M, S, hx + 0.02, 0.62, 0.0, 0.11, 0.3, 0.27, B.handR, REGION.SHOPBAG, GROUP.SHOPBAG);
  strap(M, S, [[hx + 0.02, 0.77, -0.06], [hx + 0.01, 0.84, -0.02], [hx + 0.01, 0.84, 0.02], [hx + 0.02, 0.77, 0.06]], B.handR, GROUP.SHOPBAG, 0.006);
}

// ------------------------------------------------------------------ assembly
export const LODS = [
  { torso: 18, neck: 10, head: 40, headDetail: true, ear: 6, earSegs: 8, hair: 22, hairRows: 1.0, fuzz: true, arm: 10, hand: 8, leg: 12, shoe: 10, skirt: 20, bag: 8 },
  { torso: 12, neck: 6, head: 12, hair: 12, arm: 6, hand: 4, leg: 7, shoe: 6, skirt: 10, bag: 4, hairRows: 0.6 },
  { torso: 6, neck: 4, head: 6, hair: 6, arm: 4, hand: 3, leg: 5, shoe: 4, skirt: 6, bag: 4, hairRows: 0.35, noStraps: true },
];

function build(S, p) {
  const M = new Mesh(p);
  torso(M, S);
  const HDp = neckHead(M, S);
  hair(M, S, HDp);
  arm(M, S, 'L'); arm(M, S, 'R');
  leg(M, S, 'L'); leg(M, S, 'R');
  skirt(M, S);
  bags(M, S);
  return M;
}

// make every part wind outward (face normals away from the part's centroid), then smooth normals
function orient(M) {
  const P = M.pos, I = M.index;
  for (const [v0, v1, i0, i1] of M.parts) {
    let cx = 0, cy = 0, cz = 0;
    for (let v = v0; v < v1; v++) { cx += P[v * 3]; cy += P[v * 3 + 1]; cz += P[v * 3 + 2]; }
    const nv = Math.max(1, v1 - v0); cx /= nv; cy /= nv; cz /= nv;
    let s = 0;
    for (let i = i0; i < i1; i += 3) {
      const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const mx = (P[a] + P[b] + P[c]) / 3 - cx, my = (P[a + 1] + P[b + 1] + P[c + 1]) / 3 - cy, mz = (P[a + 2] + P[b + 2] + P[c + 2]) / 3 - cz;
      s += nx * mx + ny * my + nz * mz;
    }
    if (s < 0) for (let i = i0; i < i1; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
  }
}

function normals(M) {
  const P = M.pos, I = M.index, N = new Float32Array(P.length);
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const o of [a, b, c]) { N[o] += nx; N[o + 1] += ny; N[o + 2] += nz; }
  }
  for (let i = 0; i < N.length; i += 3) {
    const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1;
    N[i] /= l; N[i + 1] /= l; N[i + 2] /= l;
  }
  return N;
}

// Where the arm tube leaves the torso the two surfaces meet at a crease that reads as a ball joint. Bend both
// surfaces' normals toward one rounded shoulder (a sphere inside the deltoid) so the light flows across the seam.
function shoulderNormals(M, N) {
  const P = M.pos;
  for (let i = 0, v = 0; i < P.length; i += 3, v++) {
    const reg = M.region[v], x = P[i], y = P[i + 1], z = P[i + 2], ax = Math.abs(x);
    let k = 0;
    if (reg === REGION.ARM) k = 0.75 * smooth(1.31, 1.4, y);
    else if (reg === REGION.TORSO) k = 0.6 * smooth(0.14, 0.2, ax) * smooth(1.31, 1.37, y) * (1 - smooth(1.44, 1.48, y));
    if (k <= 0) continue;
    const cx = Math.sign(x) * 0.15, cy = 1.36, cz = 0.01;
    let nx = x - cx, ny = (y - cy) * 0.8, nz = z - cz;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx = N[i] + (nx / l - N[i]) * k; ny = N[i + 1] + (ny / l - N[i + 1]) * k; nz = N[i + 2] + (nz / l - N[i + 2]) * k;
    const m = Math.hypot(nx, ny, nz) || 1;
    N[i] = nx / m; N[i + 1] = ny / m; N[i + 2] = nz / m;
  }
  return N;
}

export function buildBody({ lod = 0 } = {}) {
  const S = LODS[lod];
  const base = build(S, { f: 0, w: 0, c: 0 });
  orient(base);
  const vf = build(S, { f: 1, w: 0, c: 0 }), vw = build(S, { f: 0, w: 1, c: 0 }), vc = build(S, { f: 0, w: 0, c: 1 });
  const n = base.pos.length;
  const delta = (v) => { const d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = v.pos[i] - base.pos[i]; return d; };
  const nv = n / 3;
  const index = nv < 65536 ? new Uint16Array(base.index) : new Uint32Array(base.index);
  return {
    position: new Float32Array(base.pos),
    normal: shoulderNormals(base, normals(base)),
    bones: new Float32Array(base.bones),
    weight: new Float32Array(base.weight),
    region: new Float32Array(base.region),
    t: new Float32Array(base.t),
    mask: new Float32Array(base.mask),
    morphF: delta(vf), morphW: delta(vw), morphC: delta(vc),
    index,
    stats: { vertices: nv, triangles: base.index.length / 3 },
  };
}

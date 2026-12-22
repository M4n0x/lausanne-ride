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

export const REGION = { SKIN: 0, TORSO: 1, ARM: 2, LEG: 3, SHOE: 4, HAIR: 5, BAG: 6, SKIRT: 7, HEAD: 8, CAP: 9, STRAP: 10, SHOPBAG: 11, HAND: 12 };
// variant groups (bit = group − 1 in the instance style bits)
export const GROUP = { HAIR_SHORT: 1, HAIR_BOB: 2, HAIR_LONG: 3, HAIR_BUN: 4, HAIR_CURLY: 5, CAP: 6, SKIRT: 7, BACKPACK: 8, CROSSBODY: 9, SHOPBAG: 10, HAIR_PONY: 11 };
export const HAIR_GROUPS = [0, GROUP.HAIR_SHORT, GROUP.HAIR_BOB, GROUP.HAIR_LONG, GROUP.HAIR_BUN, GROUP.HAIR_CURLY, GROUP.HAIR_PONY];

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
function tube(M, rings, segs, { region, mask = 0, capStart = null, capEnd = null, flip = false, bump = null }) {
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
      row.push(M.v(x, y, z, r.b0, r.b1 ?? r.b0, r.w ?? 1, r.region ?? region, r.t ?? 0, mask));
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
    [1.476, m(0.108, -0.016, 0.02, -0.018), m(0.064, -0.004, 0.012), m(0.07, -0.004, 0.012), C, C, 1],
    [1.447, m(0.162, -0.02, 0.03, -0.035), m(0.074, 0, 0.016), m(0.08, -0.004, 0.016), C, C, 1],
    [1.42, m(0.182, -0.024, 0.032, -0.04), m(0.09, 0.004, 0.02), m(0.091, -0.004, 0.018), C, C, 1],
    [1.39, m(0.184, -0.024, 0.034, -0.04), m(0.1, 0.014, 0.028), m(0.096, -0.004, 0.02), C, C, 1],
    [1.335, m(0.178, -0.02, 0.04, -0.04), m(0.112, 0.03, 0.036), m(0.1, -0.006, 0.024), C, C, 1],
    [1.27, m(0.168, -0.016, 0.046, -0.04), m(0.115, 0.04, 0.046), m(0.099, -0.004, 0.028), C, C, 1],
    [1.20, m(0.157, -0.014, 0.052, -0.036), m(0.106, 0.018, 0.056), m(0.094, -0.002, 0.03), C, SP, 0.5],
    [1.12, m(0.149, -0.016, 0.058, -0.034), m(0.1, -0.004, 0.066), m(0.088, -0.002, 0.03), SP, SP, 1],
    [1.05, m(0.152, -0.01, 0.056, -0.032), m(0.096, -0.008, 0.064), m(0.09, 0.002, 0.03), SP, P, 0.5],
    [0.99, m(0.163, 0.012, 0.05, -0.03), m(0.094, -0.004, 0.05), m(0.104, 0.012, 0.032), P, P, 1],
    [0.93, m(0.168, 0.018, 0.044, -0.03), m(0.092, -0.002, 0.036), m(0.116, 0.018, 0.036), P, P, 1],
    [0.88, m(0.156, 0.014, 0.038, -0.03), m(0.086, 0, 0.028), m(0.108, 0.016, 0.034), P, P, 1],
    [0.84, m(0.122, 0.008, 0.03, -0.024), m(0.074, 0, 0.02), m(0.088, 0.01, 0.028), P, P, 1],
  ];
  const sc = M.p.c ? 1 : 1;
  const rings = rows.map(([y, rx, f, b, b0, b1, w]) => H(0, y, 0, rx * sc, f, b, b0, b1, w, y, REGION.TORSO));
  tube(M, rings, S.torso, { region: REGION.TORSO, capEnd: [0, 0.81, 0.005], flip: false });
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

  // head: rings bottom (chin) → top; centre z of the skull slightly behind the neck axis
  const rows = [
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
  ];
  const fem = M.p.f;
  const rings = rows.map(([y, rx, f, b, cz]) => H(0, Y(y), cz * hs, R(rx * (1 - 0.03 * fem)), R(f * (1 - 0.02 * fem)), R(b), HD, HD, 1, 0, REGION.HEAD));
  const bump = (x, y, z, ca, sa, r) => {
    const yy = cy + (y - cy) / hs; // unscaled head height
    const ax = Math.abs(x) / hs;
    // nose: front centre, 1.585 – 1.64
    if (sa < -0.85 && ax < 0.02) {
      const k = Math.max(0, 1 - Math.abs(yy - 1.605) / 0.035) * (1 - ax / 0.02);
      z -= 0.02 * k * hs;
    }
    // brow ridge / cheekbones
    if (sa < -0.5 && yy > 1.64 && yy < 1.67) z -= 0.004 * hs;
    // eye sockets
    if (sa < -0.6 && Math.abs(ax - 0.032) < 0.014 && Math.abs(yy - 1.632) < 0.01) z += 0.006 * hs;
    // chin / jaw slightly squarer for men
    if (yy < 1.58 && sa < -0.3) z -= 0.004 * (1 - fem) * hs;
    // ears
    if (Math.abs(ca) > 0.93 && yy > 1.6 && yy < 1.66) x += Math.sign(x) * 0.012 * hs;
    return [x, y, z];
  };
  tube(M, rings, S.head, { region: REGION.HEAD, capStart: [0, Y(1.546), 0.0], capEnd: [0, Y(1.752), 0.024 * hs], flip: true, bump });
  return { Y, R, hs };
}

// hair & cap shells: follow the head rows, inflated, from a hairline (per angle) up to the crown
function headRadius(y) { // unscaled head half-widths at height y (matches neckHead rows)
  const rows = [[1.556, 0.05, 0.072, 0.045, 0.004], [1.575, 0.061, 0.086, 0.064, 0.008], [1.60, 0.07, 0.092, 0.083, 0.012], [1.628, 0.075, 0.094, 0.095, 0.014], [1.66, 0.078, 0.09, 0.1, 0.016], [1.69, 0.076, 0.082, 0.098, 0.018], [1.715, 0.066, 0.068, 0.086, 0.02], [1.735, 0.048, 0.048, 0.064, 0.022], [1.748, 0.026, 0.026, 0.034, 0.024], [1.753, 0.004, 0.004, 0.004, 0.024]];
  if (y <= rows[0][0]) return rows[0].slice(1);
  for (let i = 0; i + 1 < rows.length; i++) {
    const a = rows[i], b = rows[i + 1];
    if (y <= b[0]) { const t = (y - a[0]) / (b[0] - a[0]); return [1, 2, 3, 4].map((k) => a[k] + (b[k] - a[k]) * t); }
  }
  return rows[rows.length - 1].slice(1);
}

function hairShell(M, S, HDp, group, { line, thick, drop = null, crown = 1.758, region = REGION.HAIR, rows = 7 }) {
  const { Y, hs } = HDp;
  const segs = S.hair;
  const ringsPts = [];
  // rows from the lowest hair point (drop) or the hairline up to the crown
  const nr = Math.max(2, Math.round(rows * (S.hairRows ?? 1)));
  M.begin();
  const ids = [];
  for (let i = 0; i <= nr; i++) {
    const u = i / nr;
    const row = [];
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * TAU, ca = Math.cos(a), sa = Math.sin(a);
      const yl = line(ca, sa); // hairline height at this angle
      const yd = drop ? Math.min(yl, drop(ca, sa)) : yl;
      const y = yd + (crown - yd) * Math.pow(u, 0.85);
      const yh = Math.max(y, 1.565);
      let [rx, f, b, cz] = headRadius(Math.min(yh, 1.753));
      if (y < 1.64) { const r2 = headRadius(1.64); rx = Math.max(rx, r2[0] * (y < 1.6 ? 0.98 : 1)); b = Math.max(b, r2[2] * 0.97); f = Math.max(f, r2[1] * 0.8); }
      const th = thick(ca, sa, u);
      const rv = sa < 0 ? f : b;
      let x = (rx + th) * ca, z = cz + (rv + th) * sa;
      if (u >= 1) { x = 0; z = 0.024; }
      // bone: head; long hair below the jaw follows the chest a little
      const w = y < 1.5 ? 0.4 : (y < 1.56 ? 0.75 : 1);
      row.push(M.v(x * hs, Y(y), z * hs, B.head, B.chest, w, region, u, group));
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
  // inner lip so the shell edge has thickness from below
  M.end();
  ringsPts.push(ids);
}

function hair(M, S, HDp) {
  const front = (ca, sa) => sa < 0 ? -sa : 0; // 0 at sides/back, 1 at the face centre
  const back = (ca, sa) => sa > 0 ? sa : 0;
  // short (men): hairline 1.685 at the forehead, 1.635 over the ears, 1.6 at the nape
  hairShell(M, S, HDp, GROUP.HAIR_SHORT, {
    line: (ca, sa) => 1.635 + 0.05 * front(ca, sa) ** 1.5 - 0.035 * back(ca, sa) ** 2,
    thick: (ca, sa, u) => 0.007 + 0.009 * Math.sin(Math.PI * Math.min(1, u * 1.4)) + 0.006 * u,
  });
  // bob: to the jaw, fringe
  hairShell(M, S, HDp, GROUP.HAIR_BOB, {
    line: (ca, sa) => 1.668 + (0.03 + 0.012 * ca) * front(ca, sa) ** 2,
    drop: (ca, sa) => sa < -0.55 ? 1.668 + (0.03 + 0.012 * ca) * front(ca, sa) ** 2 : 1.56 + 0.035 * front(ca, sa),
    thick: (ca, sa, u) => 0.011 + 0.006 * (1 - u) + 0.008 * Math.sin(Math.PI * u),
  });
  // long: past the shoulders at the back
  hairShell(M, S, HDp, GROUP.HAIR_LONG, {
    line: (ca, sa) => 1.67 + 0.02 * front(ca, sa) ** 2,
    drop: (ca, sa) => sa < -0.6 ? 1.67 + 0.02 * front(ca, sa) ** 2 : 1.40 + 0.1 * Math.max(0, -sa) + 0.05 * (1 - back(ca, sa)),
    thick: (ca, sa, u) => 0.012 + 0.016 * (1 - u) * (0.5 + 0.5 * back(ca, sa)) + 0.006 * Math.sin(Math.PI * u),
    rows: 9,
  });
  // bun / tied back: thin cap + a bun at the back of the crown
  hairShell(M, S, HDp, GROUP.HAIR_BUN, {
    line: (ca, sa) => 1.64 + 0.045 * front(ca, sa) ** 1.5 - 0.03 * back(ca, sa) ** 2,
    thick: (ca, sa, u) => 0.006 + 0.004 * Math.sin(Math.PI * u),
  });
  const { Y, hs } = HDp;
  const bun = [];
  const nb = 6;
  for (let i = 0; i <= nb; i++) {
    const a = (i / nb) * Math.PI, r = 0.045 * Math.sin(a);
    bun.push(H(0, Y(1.715 + 0.042 * Math.cos(a)), 0.105 * hs, r * hs, r * hs, r * hs * 0.9, B.head, B.head, 1, 1, REGION.HAIR));
  }
  tube(M, bun.slice(1, -1), Math.max(6, S.hair >> 1), { region: REGION.HAIR, mask: GROUP.HAIR_BUN, capStart: [0, Y(1.757), 0.105 * hs], capEnd: [0, Y(1.673), 0.105 * hs] });
  // ponytail: tied-back cap + tail hanging from the back of the head
  hairShell(M, S, HDp, GROUP.HAIR_PONY, {
    line: (ca, sa) => 1.64 + 0.045 * front(ca, sa) ** 1.5 - 0.03 * back(ca, sa) ** 2,
    thick: (ca, sa, u) => 0.006 + 0.004 * Math.sin(Math.PI * u),
  });
  const pony = [];
  const pts = [[1.69, 0.1, 0.026], [1.64, 0.118, 0.03], [1.57, 0.118, 0.026], [1.5, 0.11, 0.02], [1.45, 0.105, 0.01]];
  pts.forEach(([y, z, r], i) => pony.push(H(0, Y(y), z * hs, r * hs, r * hs * 0.8, r * hs * 0.8, B.head, B.chest, i < 2 ? 1 : 0.6, i / 4, REGION.HAIR)));
  tube(M, pony, Math.max(6, S.hair >> 1), { region: REGION.HAIR, mask: GROUP.HAIR_PONY, capStart: [0, Y(1.70), 0.095 * hs], capEnd: [0, Y(1.43), 0.1 * hs] });
  // curly / afro: thick even volume
  hairShell(M, S, HDp, GROUP.HAIR_CURLY, {
    line: (ca, sa) => 1.64 + 0.045 * front(ca, sa) ** 1.5 - 0.02 * back(ca, sa) ** 2,
    thick: (ca, sa, u) => 0.022 + 0.02 * Math.sin(Math.PI * Math.min(1, u * 1.2)),
  });
  // cap (with short hair beneath): crown + brim
  hairShell(M, S, HDp, GROUP.CAP, {
    line: (ca, sa) => 1.675 + 0.012 * front(ca, sa),
    thick: (ca, sa, u) => 0.014 + 0.006 * Math.sin(Math.PI * u),
    region: REGION.CAP, crown: 1.77,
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
  const xs = (y) => x0 + sx * (0.19 - Math.abs(bind(A)[0])) * Math.min(1, (1.43 - y) / 0.3);
  // y, rx (side-to-side), front, back, bones, region t (0 shoulder → 1 fingertips)
  const T = (y) => (1.49 - y) / 0.79;
  const rows = [
    [1.432, m(0.03, -0.004, 0.008), 0.034, 0.034, A, C, 0.45],
    [1.418, m(0.045, -0.006, 0.014, -0.006), m(0.047, -0.006, 0.014), m(0.045, -0.006, 0.012), A, C, 0.65],
    [1.395, m(0.05, -0.008, 0.017, -0.008), m(0.05, -0.008, 0.016), m(0.048, -0.007, 0.014), A, A, 1],
    [1.34, m(0.047, -0.008, 0.017, -0.009), m(0.047, -0.007, 0.017), m(0.045, -0.007, 0.015), A, A, 1],
    [1.25, m(0.042, -0.007, 0.016, -0.009), m(0.044, -0.006, 0.016), m(0.042, -0.006, 0.014), A, A, 1],
    [1.17, m(0.037, -0.005, 0.012, -0.008), m(0.038, -0.004, 0.012), m(0.038, -0.004, 0.012), A, F, 0.6],
    [1.12, m(0.035, -0.005, 0.01, -0.008), m(0.037, -0.004, 0.01), m(0.036, -0.004, 0.01), F, A, 0.7],
    [1.06, m(0.039, -0.006, 0.01, -0.008), m(0.041, -0.005, 0.01), m(0.037, -0.004, 0.008), F, F, 1],
    [0.97, m(0.032, -0.004, 0.008, -0.006), m(0.033, -0.004, 0.008), m(0.03, -0.004, 0.006), F, F, 1],
    [0.9, m(0.024, -0.003, 0.005, -0.004), m(0.029, -0.004, 0.006), m(0.026, -0.004, 0.005), F, HN, 0.5],
  ];
  const rings = rows.map(([y, rx, f, b, b0, b1, w]) => H(xs(y), y, 0.012, rx, f, b, b0, b1, w, T(y), REGION.ARM));
  tube(M, rings, S.arm, { region: REGION.ARM, capStart: [xs(1.44), 1.44, 0.012] });
  // hand: flat mitten (thin across x), thumb side forward
  const hrows = [
    [0.885, 0.019, 0.03, 0.028],
    [0.85, 0.018, 0.042, 0.032],
    [0.81, 0.016, 0.044, 0.03],
    [0.77, 0.013, 0.038, 0.026],
    [0.74, 0.01, 0.026, 0.018],
  ];
  const hr = hrows.map(([y, rx, f, b]) => H(xs(0.9) + sx * 0.002, y, 0.006, m(rx, -0.002, 0.003, -0.003), m(f, -0.006, 0.004, -0.006), m(b, -0.004, 0.003, -0.005), HN, HN, 1, T(y), REGION.HAND));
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
    [0.84, m(0.2, 0.008, 0.042), m(0.135, 0, 0.036), m(0.148, 0.01, 0.034)],
    [0.7, m(0.222, 0.008, 0.04), m(0.162, 0, 0.034), m(0.168, 0.008, 0.032)],
    [0.56, m(0.24, 0.008, 0.04), m(0.185, 0, 0.034), m(0.188, 0.008, 0.03)],
    [0.5, m(0.245, 0.008, 0.04), m(0.192, 0, 0.034), m(0.194, 0.008, 0.03)],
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
      const follow = Math.max(0, Math.min(1, (0.98 - y) / 0.46)) * 0.6 * Math.min(1, Math.abs(ca) * 1.3);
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
  box(M, S, 0, 1.2, 0.175, 0.29, 0.4, 0.13, C, REGION.BAG, GROUP.BACKPACK, { bone1: B.spine, w0: 0.8 });
  for (const sx of [-1, 1]) {
    strap(M, S, [[sx * 0.09, 1.36, 0.115], [sx * 0.105, 1.465, 0.06], [sx * 0.11, 1.475, -0.02], [sx * 0.115, 1.42, -0.1], [sx * 0.13, 1.3, -0.118], [sx * 0.15, 1.2, -0.105], [sx * 0.162, 1.13, -0.06], [sx * 0.155, 1.08, 0.04], [sx * 0.12, 1.06, 0.11]], C, GROUP.BACKPACK, 0.012);
  }
  // crossbody bag at the front-right hip, strap over the left shoulder
  box(M, S, 0.135, 0.99, -0.115, 0.2, 0.15, 0.055, P, REGION.BAG, GROUP.CROSSBODY, { bone1: B.spine, w0: 0.7, ry: -0.35 });
  strap(M, S, [[0.17, 1.06, -0.1], [0.12, 1.2, -0.12], [0.0, 1.33, -0.118], [-0.09, 1.44, -0.085], [-0.12, 1.48, 0.0], [-0.1, 1.42, 0.09], [-0.02, 1.28, 0.105], [0.1, 1.12, 0.105], [0.17, 1.03, 0.06], [0.18, 1.02, -0.06]], C, GROUP.CROSSBODY, 0.01,
    [[P, C, 0.6], [C, P, 0.8], [C, C, 1], [C, C, 1], [C, C, 1], [C, C, 1], [C, C, 1], [C, P, 0.8], [P, C, 0.7], [P, C, 0.7]]);
  // shopping bag carried in the right hand
  const hx = 0.195;
  box(M, S, hx + 0.02, 0.62, 0.0, 0.11, 0.3, 0.27, B.handR, REGION.SHOPBAG, GROUP.SHOPBAG);
  strap(M, S, [[hx + 0.02, 0.77, -0.06], [hx + 0.01, 0.84, -0.02], [hx + 0.01, 0.84, 0.02], [hx + 0.02, 0.77, 0.06]], B.handR, GROUP.SHOPBAG, 0.006);
}

// ------------------------------------------------------------------ assembly
export const LODS = [
  { torso: 18, neck: 10, head: 18, hair: 18, arm: 10, hand: 8, leg: 12, shoe: 10, skirt: 20, bag: 8 },
  { torso: 10, neck: 6, head: 10, hair: 10, arm: 6, hand: 4, leg: 7, shoe: 6, skirt: 10, bag: 4, hairRows: 0.6 },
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
    normal: normals(base),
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

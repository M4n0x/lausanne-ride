// Hôtel de Ville de Lausanne, Place de la Palud (façade 1672–1675, Renaissance; belfry with clock, lantern and onion
// dome). Built in the LOD2 façade frame from palud.json: u along the Palud façade (0 = SE end, left when facing it),
// y absolute, c outward (c = 0: the LOD2 wall). Proportions from Commons photos (reports/hero-palud/README.md).
//
// The Hôtel de Ville shares swissBUILDINGS3D block 814 with ~6 row houses, so the generic block is NOT hidden
// (ARCHITECTURE §5.6 hides whole ids): this model is an overlay. The façade stands FACE m in front of the LOD2 wall,
// the roof floats ROOF_LIFT m above the LOD2 roof and the tower encloses the LOD2 tower; the arcades are only as deep
// as FACE allows. With `deep` (the block split, see report) the arcades get their real 3 m depth and vaults.
import { archedWall, MOUTH } from './hdv-passage.js';
import { box, archOutline, rectOutline, wallWithHoles, moulding, bandAlong, revolve, frustum, planeFan, subFrame, rgb, mix, scale, hash } from './geom.js';

export const FACE = 0.3; // façade plane in front of the LOD2 wall (m)
export const ROOF_LIFT = 0.18;
const BAYS = 7;

// levels (absolute m, ground of the Palud ≈ 491.0)
const L = {
  plinth: 491.45, spring: 493.3, crown: 494.5, string0: 494.95, string1: 495.3,
  w1a: 495.95, w1b: 498.65, w1c: 499.2, band0: 499.85, band1: 500.15,
  w2a: 500.6, w2b: 502.9, w2c: 503.35, frieze: 503.55,
};

const C = {
  molasse: rgb('#a19a89'), molasseDark: rgb('#878173'), molasseLight: rgb('#aca595'), dressed: rgb('#a8a191'),
  reveal: rgb('#837d70'), interior: rgb('#1d1b19'), interiorWarm: rgb('#2b2622'), door: rgb('#3c2a1d'),
  white: rgb('#e4e1d8'), frame: rgb('#d9d6cc'), glass: rgb('#101418'), glassCurtain: rgb('#3a3430'),
  soffit: rgb('#4d3f33'), soffitPaint: rgb('#403329'), gutter: rgb('#3e4344'), frieze: rgb('#a0988a'), friezePaint: rgb('#8f8576'),
  tileMain: rgb('#94705c'), tileTower: rgb('#8f5442'), copper: rgb('#8bb5a4'), copperDark: rgb('#4c5f57'),
  shingle: rgb('#3e3732'), shingleDark: rgb('#2c2724'), gold: rgb('#c9a24a'), iron: rgb('#2f3a36'),
  dragon: rgb('#8fb9ae'), red: rgb('#b0282c'), plaster: rgb('#b7aea0'), fresco: rgb('#a59d95'), dial: rgb('#e8e2d2'),
  dialRing: rgb('#22201e'), chimney: rgb('#a39c90'), chimneyCap: rgb('#5b5650'),
};

/** Ground height along the façade (data.ground, 1 m steps). */
const groundAt = (G, u) => { const i = Math.max(0, Math.min(G.length - 2, Math.floor(u))); const t = Math.max(0, Math.min(1, u - i)); return G[i] * (1 - t) + G[i + 1] * t; };

export function buildHdv(B, F, given, { lod = 'near', deep = false } = {}) {
  const data = given.vault ? { ...given, passages: [[MOUTH.u - MOUTH.half, MOUTH.u + MOUTH.half]] } : given;      // the passage of the town hall: where its vault really ends (hdv-passage.js)
  const near = lod === 'near';
  const len = data.frame.len, eave = data.eave;
  const bay = len / BAYS;
  const cf = FACE;
  const gmin = Math.min(...data.ground) - 0.8;
  const tw = { u0: data.tower.u0 - 0.12, u1: data.tower.u1 + 0.12, c0: data.tower.c0 - 0.13, c1: cf, top: data.tower.top };
  const stats = {};
  B.F = F;

  // ------------------------------------------------------------ façade wall with openings
  B.use('stone');
  const holes = [];
  const arch = [];
  for (let i = 0; i < BAYS; i++) {
    const uc = (i + 0.5) * bay;
    if (i === 3) { arch.push({ i, uc, w: 1.9, spring: 493.6, portal: true }); }
    else arch.push({ i, uc, w: 2.4, spring: L.spring });
  }
  const segA = near ? 12 : 6;
  for (const a of arch) holes.push(archOutline(a.uc - a.w / 2, a.uc + a.w / 2, gmin + 0.2, a.spring, segA));
  const win = [];
  for (let i = 0; i < BAYS; i++) {
    const uc = (i + 0.5) * bay;
    for (const s of [-1, 1]) {
      const wu = uc + s * 0.68;
      win.push({ u0: wu - 0.52, u1: wu + 0.52, y0: L.w1a, y1: L.w1b, rows: 6 });
      win.push({ u0: wu - 0.52, u1: wu + 0.52, y0: L.w2a, y1: L.w2b, rows: 5 });
    }
  }
  if (near) for (const w of win) holes.push(rectOutline(w.u0, w.u1, w.y0, w.y1));

  const glassBack = (B2, h, c) => {
    // windows: recessed glass + white frame + muntins (paint); arcades: dark back wall
    const us = h.map((p) => p[0]), ys = h.map((p) => p[1]);
    const u0 = Math.min(...us), u1 = Math.max(...us), y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (h.length === 4) windowLeaf(B2, F, u0, u1, y0, y1, c, Math.round((y1 - y0) / 0.45));
  };
  B.pat = 1;
  const arcadeDepth = deep ? 3.2 : cf - 0.03;
  const WALL = 0.7; // deep: thickness of the arcade wall (the arches are cut through it), the gallery behind
  // the arcade holes and windows share the façade plane; arcades get their own (deeper) reveals below
  const winHoles = holes.slice(arch.length);
  const archHoles = holes.slice(0, arch.length);
  // façade face (one earcut over everything), reveals per kind
  wallWithHoles(B, F, -0.3, len + 0.3, gmin, eave, cf, holes, C.molasse, { depth: 0 });
  // end returns of the façade slab back to the LOD2 wall / gallery depth (the neighbours' recessed ground floors
  // otherwise look into an open seam — visual QA oldtown-03)
  for (const [ua, faces] of [[-0.3, 'l'], [len + 0.3, 'r']]) box(B, F, ua - (faces === 'l' ? 0 : 0.01), ua + (faces === 'l' ? 0.01 : 0), gmin, eave, cf - arcadeDepth - 0.05, cf, C.molasseDark, faces);
  B.pat = 0;
  for (const h of winHoles) { revealRing(B, F, h, cf, 0.26, C.reveal); glassBack(B, h, cf - 0.26); }
  // deep: the arches pierce the 0.7 m arcade wall, the vaulted gallery behind is built by gallery()
  for (const h of archHoles) revealRing(B, F, h, cf, deep ? WALL : arcadeDepth, deep ? mix(C.reveal, C.interior, 0.25) : C.reveal);
  // arcade backs
  for (const a of arch) {
    const cb = cf - arcadeDepth;
    const out = archOutline(a.uc - a.w / 2, a.uc + a.w / 2, gmin + 0.2, a.spring, segA);
    B.use('paint');
    if (a.portal) {
      // double door with a fanlight grille under the arch
      if (!deep) planeFan(B, F, out, cb + 0.005, C.interior);
      box(B, F, a.uc - a.w / 2, a.uc + a.w / 2, gmin + 0.2, a.spring, cb, cb + 0.06, C.door, 'f');
      if (near) {
        for (const s of [-1, 1]) for (const yy of [492.0, 493.0]) box(B, F, a.uc + s * 0.45 - 0.33, a.uc + s * 0.45 + 0.33, yy, yy + 0.8, cb + 0.06, cb + 0.1, mix(C.door, C.interior, 0.25), 'fblrt');
        for (let k = -3; k <= 3; k++) { const t = (k / 7) * Math.PI / 2; const r = a.w / 2 - 0.08; box(B, F, a.uc + Math.sin(t) * r * 0.5 - 0.02, a.uc + Math.sin(t) * r * 0.5 + 0.02, a.spring, a.spring + Math.cos(t) * r * 0.95, cb + 0.04, cb + 0.07, C.iron, 'f'); }
      }
    } else {
      // dark arcade interior: back wall with a glazed shop door, darker towards the vault
      if (!deep) planeFan(B, F, out, cb + 0.004, C.interior);
      const street = deep && (data.passages ?? []).some(([p, q]) => a.uc > p && a.uc < q); // no door: a street comes out here
      if (near && !street) {
        box(B, F, a.uc - 0.7, a.uc + 0.7, gmin + 0.2, 493.6, cb + 0.004, cb + 0.03, C.interiorWarm, 'f');
        box(B, F, a.uc - 0.62, a.uc + 0.62, 491.2, 493.5, cb + 0.03, cb + 0.045, mix(C.glass, C.interiorWarm, 0.3), 'f');
      }
    }
    B.use('stone');
  }
  if (deep) gallery(B, F, data, { near, u0: arch[0].uc - arch[0].w / 2 - 0.45, u1: arch[arch.length - 1].uc + arch[arch.length - 1].w / 2 + 0.45, cw: cf - WALL, cb: cf - arcadeDepth, bays: arch.map((x) => x.uc), bay, gmin });
  B.pat = 1;
  // pier imposts, keystones and arch archivolts (dressed stone)
  B.pat = 0;
  for (const a of arch) {
    const r = a.w / 2;
    if (near) {
      const arc = [];
      for (let k = 0; k <= segA; k++) { const t = Math.PI - (Math.PI * k) / segA; arc.push([a.uc + (r + 0.02) * Math.cos(t), a.spring + (r + 0.02) * Math.sin(t)]); }
      bandAlong(B, F, arc, 0.24, 0.05, C.dressed, { c: cf });
      for (const s of [-1, 1]) moulding(B, F, a.uc + s * r - (s > 0 ? 0 : 0.28), a.uc + s * r + (s > 0 ? 0.28 : 0), [[0, a.spring - 0.22], [0.07, a.spring - 0.15], [0.07, a.spring]], C.dressed, { c: cf });
    }
    // keystone
    box(B, F, a.uc - 0.2, a.uc + 0.2, a.spring + r - 0.05, a.spring + r + 0.45, cf, cf + 0.09, C.dressed, 'fblrt');
  }
  // plinth: under the piers only, the arcade is open to the square down to its floor (it stood before the bays like a low wall, report 99)
  const feet = [-0.3, ...(deep ? arch.flatMap((q) => [q.uc - q.w / 2, q.uc + q.w / 2]) : []), len + 0.3];
  for (let i = 0; i < feet.length; i += 2) moulding(B, F, feet[i], feet[i + 1], [[0.08, gmin], [0.08, L.plinth], [0, L.plinth + 0.08]], C.molasseDark, { c: cf, caps: deep });
  // string course above the arcades, sill course, band, cornices
  moulding(B, F, -0.3, len + 0.3, [[0, L.string0], [0.1, L.string0 + 0.06], [0.1, L.string0 + 0.18], [0.18, L.string1 - 0.06], [0.18, L.string1], [0, L.string1 + 0.02]], C.dressed, { c: cf });
  moulding(B, F, -0.3, len + 0.3, [[0, L.band0], [0.07, L.band0 + 0.05], [0.07, L.band1], [0, L.band1 + 0.04]], C.dressed, { c: cf });

  // window surrounds (paired): moulded frame, mullion, sill and a small cornice per pair
  for (let i = 0; i < BAYS; i++) {
    const uc = (i + 0.5) * bay;
    for (const [ya, yb, yc] of [[L.w1a, L.w1b, L.w1c], [L.w2a, L.w2b, L.w2c]]) {
      const u0 = uc - 1.2 - 0.14, u1 = uc + 1.2 + 0.14;
      if (near) {
        bandAlong(B, F, [[u0 + 0.14, ya], [u1 - 0.14, ya], [u1 - 0.14, yb], [u0 + 0.14, yb]], 0.14, 0.06, C.dressed, { closed: true, c: cf });
        // central mullion (between the two leaves)
        box(B, F, uc - 0.16, uc + 0.16, ya, yb, cf - 0.26, cf + 0.03, C.dressed, 'flr');
        // sill
        box(B, F, u0 - 0.06, u1 + 0.06, ya - 0.16, ya - 0.02, cf, cf + 0.12, C.dressed, 'fblrt');
        // cornice over the pair
        moulding(B, F, u0 - 0.05, u1 + 0.05, [[0, yb + 0.14], [0.05, yb + 0.2], [0.05, yc - 0.18], [0.16, yc - 0.06], [0.16, yc], [0, yc + 0.02]], C.dressed, { c: cf });
      } else {
        box(B, F, u0, u1, yb, yc, cf, cf + 0.1, C.dressed, 'ft');
      }
    }
  }
  if (!near) {
    // far: flat dark panes in front of the wall
    B.use('glass');
    for (const w of win) box(B, F, w.u0, w.u1, w.y0, w.y1, cf, cf + 0.03, C.glass, 'f');
    B.use('stone');
  }

  // portal: columns, entablature, segmental pediment with the arms of Lausanne
  {
    const uc = 3.5 * bay;
    B.pat = 0;
    for (const s of [-1, 1]) {
      const cu = uc + s * 1.33;
      box(B, F, cu - 0.3, cu + 0.3, gmin, 491.95, cf, cf + 0.42, C.dressed, 'fblrt');
      if (near) {
        const P = F(cu, 0, cf + 0.2);
        revolve(B, P[0], P[2], [[0.2, 491.95], [0.19, 494.4], [0.24, 494.55], [0.26, 494.7]], 12, C.molasseLight, { cap: true });
      } else box(B, F, cu - 0.2, cu + 0.2, 491.95, 494.7, cf, cf + 0.4, C.molasseLight, 'flr');
    }
    moulding(B, F, uc - 1.75, uc + 1.75, [[0, 494.7], [0.5, 494.75], [0.5, 495.15], [0.62, 495.25], [0.62, 495.4], [0, 495.45]], C.dressed, { c: cf });
    // segmental pediment (raking cornice approximated by segments)
    const seg = near ? 10 : 4, pr = 1.95, rise = 0.75;
    const ped = [];
    for (let k = 0; k <= seg; k++) { const t = -1 + (2 * k) / seg; ped.push([uc + t * pr, 495.45 + rise * Math.cos((t * Math.PI) / 2)]); }
    bandAlong(B, F, ped, 0.2, 0.55, C.dressed, { c: cf });
    // tympanum
    const tym = [[uc - pr, 495.45], ...ped.slice(1, -1), [uc + pr, 495.45]];
    planeFan(B, F, tym, cf + 0.2, C.molasseLight);
    // painted arms (per fess gules and argent) in a gilt cartouche
    B.use('paint');
    const sh = (y0, y1, w, c, col) => planeFan(B, F, [[uc - w, y1], [uc - w, y0 + 0.25], [uc, y0], [uc + w, y0 + 0.25], [uc + w, y1]], c, col);
    sh(495.5, 496.45, 0.42, cf + 0.3, C.gold);
    planeFan(B, F, [[uc - 0.34, 496.38], [uc - 0.34, 495.97], [uc + 0.34, 495.97], [uc + 0.34, 496.38]], cf + 0.31, C.red);
    planeFan(B, F, [[uc - 0.34, 495.97], [uc - 0.34, 495.8], [uc, 495.58], [uc + 0.34, 495.8], [uc + 0.34, 495.97]], cf + 0.31, C.white);
    B.use('stone');
  }

  // painted frieze under the eave
  B.pat = 0;
  if (near) {
    B.use('paint');
    for (let k = 0; k < Math.ceil(len / 1.6); k++) {
      const u0 = k * 1.6 - 0.2, u1 = Math.min(len + 0.3, u0 + 1.6);
      if (u1 > tw.u0 - 0.1 && u0 < tw.u1 + 0.1) continue;
      box(B, F, u0, u1, L.frieze, eave, cf, cf + 0.015, mix(C.frieze, C.friezePaint, hash(k, 7) * 0.5), 'f');
      box(B, F, u0 + 0.35, u1 - 0.35, L.frieze + 0.35, eave - 0.45, cf + 0.015, cf + 0.02, mix(C.friezePaint, C.frieze, hash(k, 9)), 'f');
    }
    B.use('stone');
  }
  moulding(B, F, -0.3, len + 0.3, [[0, L.w2c + 0.08], [0.06, L.w2c + 0.12], [0.06, L.frieze], [0, L.frieze + 0.02]], C.dressed, { c: cf });

  // ------------------------------------------------------------ eave overhang (painted soffit, gutter, tiles)
  const ov = 2.0, soff = eave + 0.03, roofAt0 = eave + 1.0 + ROOF_LIFT; // LOD2 roof starts ~1 m above the wall top
  for (const [ua, ub] of [[-0.3, tw.u0], [tw.u1, len + 0.3]]) {
    B.use('paint');
    B.uvp = null;
    box(B, F, ua, ub, soff, soff + 0.01, cf, cf + ov, C.soffit, 'd');
    if (near) for (let k = 0; k < Math.floor((ub - ua) / 0.7); k++) box(B, F, ua + k * 0.7 + 0.05, ua + k * 0.7 + 0.11, soff - 0.06, soff, cf, cf + ov - 0.05, C.soffitPaint, 'dlr');
    // fascia + gutter
    box(B, F, ua, ub, soff, soff + 0.28, cf + ov - 0.04, cf + ov, C.gutter, 'fd');
    if (near) {
      const n = 8;
      for (let k = 0; k < n; k++) {
        const t0 = (Math.PI * k) / n, t1 = (Math.PI * (k + 1)) / n, r = 0.09;
        const p = (u, t) => F(u, soff + 0.25 - r * Math.sin(t), cf + ov + r - r * Math.cos(t));
        B.quad(p(ua, t0), p(ub, t0), p(ub, t1), p(ua, t1), C.gutter);
      }
    }
    // tiles of the overhang, from the gutter up to the LOD2 roof plane at the wall
    B.use('roof');
    B.uvp = (p) => { const q = F.inv(p); return [q[0], (cf + ov - q[2]) * 1.06]; };
    B.quad(F(ua, soff + 0.3, cf + ov), F(ub, soff + 0.3, cf + ov), F(ub, roofAt0, -0.1), F(ua, roofAt0, -0.1), C.tileMain);
    B.uvp = null;
  }

  // ------------------------------------------------------------ main roof (LOD2 shape, lifted) + dormers + chimneys
  B.use('roof');
  const R = data.roof;
  B.uvp = (p, nx, ny, nz) => {
    // u along the contour, v up the slope
    const h = Math.hypot(nx, nz) || 1, dx = nx / h, dz = nz / h;
    return [p[0] * -dz + p[2] * dx, -(p[0] * dx + p[2] * dz) / Math.max(0.3, ny)];
  };
  for (let i = 0; i < R.length; i += 9) {
    const P = (k) => F(R[i + 3 * k], R[i + 3 * k + 1] + ROOF_LIFT, R[i + 3 * k + 2]);
    const a = P(0), b = P(1), c = P(2);
    const shade = 0.9 + 0.2 * hash(i, 3);
    const n = triN(a, b, c);
    if (n[1] < 0) B.tri(a, c, b, scale(C.tileMain, shade)); else B.tri(a, b, c, scale(C.tileMain, shade));
  }
  B.uvp = null;
  // shell (deep / part-hide mode only): the rest of the Hôtel de Ville that the buildings layer no longer draws —
  // side and rear walls and the low courtyard roofs, straight from LOD2 (walls two-sided: LOD2 winding is unreliable)
  if (deep && data.shell) {
    const S = data.shell;
    for (let i = 0; i < S.length; i += 9) {
      const P = (k) => F(S[i + 3 * k], S[i + 3 * k + 1], S[i + 3 * k + 2]);
      const a = P(0), b = P(1), c = P(2);
      const n = triN(a, b, c);
      if (Math.abs(n[1]) > 0.25 && Math.max(a[1], b[1], c[1]) > data.eave - 3) {
        B.use('roof');
        B.uvp = (p, nx, ny, nz) => { const h = Math.hypot(nx, nz) || 1, dx = nx / h, dz = nz / h; return [p[0] * -dz + p[2] * dx, -(p[0] * dx + p[2] * dz) / Math.max(0.3, ny)]; };
        const col = scale(C.tileMain, 0.9 + 0.2 * hash(i, 5));
        if (n[1] < 0) B.tri(a, c, b, col); else B.tri(a, b, c, col);
        B.uvp = null;
      } else {
        // walls, and the ground-floor passage behind the gallery (ceiling / side wall, clipped by the pipeline)
        const low = Math.abs(n[1]) > 0.25, col = low ? mix(C.molasseDark, C.interior, 0.5) : C.molasseDark;
        B.use('stone'); B.pat = low ? 0 : 1;
        B.tri(a, b, c, col); B.tri(a, c, b, col);
      }
    }
    B.pat = 0;
  }
  // roof plane of the front slope (for placing dormers / chimneys): y = y0 + (−c) * k
  const slopeY = (c) => roofAt0 + Math.max(0, -c) * 1.035;
  // the actual (lifted) LOD2 roof height at (u, c): chimneys and dormers sit on it (the hips at the ends are lower
  // than the front-slope plane; a chimney placed on slopeY floated 5 m above the west hip — visual QA oldtown-03)
  const roofAt = (u, c) => {
    let best = null;
    for (let i = 0; i < R.length; i += 9) {
      const ax = R[i], az = R[i + 2], bx = R[i + 3], bz = R[i + 5], cx = R[i + 6], cz = R[i + 8];
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(d) < 1e-9) continue;
      const l1 = ((bz - cz) * (u - cx) + (cx - bx) * (c - cz)) / d, l2 = ((cz - az) * (u - cx) + (ax - cx) * (c - cz)) / d, l3 = 1 - l1 - l2;
      if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) continue;
      const y = l1 * R[i + 1] + l2 * R[i + 4] + l3 * R[i + 7] + ROOF_LIFT;
      if (best === null || y > best) best = y;
    }
    return best;
  };
  const roofMin = (u0, u1, c0, c1, fallback) => {
    let m = Infinity;
    for (const [u, c] of [[u0, c0], [u1, c0], [u0, c1], [u1, c1], [(u0 + u1) / 2, (c0 + c1) / 2]]) { const y = roofAt(u, c); if (y !== null) m = Math.min(m, y); }
    return Number.isFinite(m) ? m : fallback;
  };
  if (near) {
    for (const du of [5.2, 19.2]) {
      const c1 = -2.6, w = 0.7, yb = roofMin(du - w, du + w, c1 - 1.8, c1, slopeY(c1)) + 0.25;
      B.use('stone'); B.pat = 0;
      box(B, F, du - w, du + w, yb - 0.4, yb + 1.35, c1 - 1.8, c1, C.plaster, 'flr');
      B.use('glass');
      box(B, F, du - 0.4, du + 0.4, yb + 0.05, yb + 1.1, c1 - 0.12, c1 - 0.1, C.glass, 'f');
      B.use('paint');
      for (const [a0, a1, b0, b1] of [[du - 0.45, du + 0.45, yb, yb + 0.05], [du - 0.45, du + 0.45, yb + 1.1, yb + 1.15], [du - 0.45, du - 0.4, yb, yb + 1.15], [du + 0.4, du + 0.45, yb, yb + 1.15], [du - 0.02, du + 0.02, yb, yb + 1.15], [du - 0.45, du + 0.45, yb + 0.6, yb + 0.63]]) box(B, F, a0, a1, b0, b1, c1 - 0.1, c1 - 0.06, C.white, 'f');
      B.use('roof');
      B.uvp = (p) => { const q = F.inv(p); return [q[0], q[1] * 1.4]; };
      // hipped dormer roof
      const yt = yb + 1.35, ov2 = 0.18;
      const a = F(du - w - ov2, yt, c1 + ov2), b = F(du + w + ov2, yt, c1 + ov2), cc = F(du + w + ov2, yt, c1 - 2.2), d = F(du - w - ov2, yt, c1 - 2.2), top = F(du, yt + 0.75, c1 - 0.6), top2 = F(du, yt + 0.75, c1 - 2.2);
      const up = [0, 1, 0];
      B.otri(a, b, top, C.tileMain, up); B.oquad(b, cc, top2, top, C.tileMain, up); B.oquad(d, a, top, top2, C.tileMain, up);
      B.uvp = null;
    }
  }
  B.use('stone'); B.pat = 0;
  for (const [cu, cc, w] of [[4.4, -8.6, 1.0], [20.1, -8.2, 1.1]]) {
    // rooted 0.5 m into the roof at its lowest corner, 1.6 m proud of the roof at its highest
    const r = [[cu - w / 2, cc - w / 2], [cu + w / 2, cc - w / 2], [cu - w / 2, cc + w / 2], [cu + w / 2, cc + w / 2]].map(([u, c]) => roofAt(u, c) ?? slopeY(c));
    const base = Math.min(...r) - 0.5, h2 = Math.max(Math.max(...r) + 1.6, data.ridge + 0.9);
    box(B, F, cu - w / 2, cu + w / 2, base, h2, cc - w / 2, cc + w / 2, C.chimney, 'fblr');
    box(B, F, cu - w / 2 - 0.1, cu + w / 2 + 0.1, h2, h2 + 0.18, cc - w / 2 - 0.1, cc + w / 2 + 0.1, C.chimneyCap, 'fblrt');
    if (near) box(B, F, cu - w / 2 + 0.15, cu + w / 2 - 0.15, h2 + 0.18, h2 + 0.55, cc - w / 2 + 0.15, cc + w / 2 - 0.15, C.chimneyCap, 'fblrt');
  }

  // ------------------------------------------------------------ belfry tower
  tower(B, F, tw, eave, near);
  // dragons at both ends of the eave
  if (near) for (const [du, s] of [[0.15, -1], [len - 0.15, 1]]) dragon(B, F, du, cf + ov, soff + 0.2, s);

  stats.triangles = B.triangles;
  return stats;
}

const triN = (a, b, c) => {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
};

/** Reveal ring of an opening outline from the wall plane c back by depth. */
/**
 * The vaulted gallery behind the arcades (deep build): one groin vault per bay (piers at the bay boundaries),
 * a continuous back wall with lunettes, end walls and a floor; shading darkens towards the back.
 */
function gallery(B, F, data, { near, u0, u1, cw, cb, bays, bay, gmin }) {
  const ys = 493.55, rise = 1.05;
  const front = mix(C.reveal, C.interior, 0.42), back = mix(C.reveal, C.interior, 0.82);
  const shade = (c) => mix(front, back, Math.min(1, Math.max(0, (cw - c) / (cw - cb))));
  const cm = (cw + cb) / 2, hd = (cw - cb) / 2;
  const ell = (x, m, h) => rise * Math.sqrt(Math.max(0, 1 - ((x - m) / h) ** 2));
  const nu = near ? 10 : 4, nc = near ? 8 : 3;
  B.use('stone'); B.pat = 0;
  // the part of ua..ub where a street comes out through the gallery (data.passages), or null
  const through = (ua, ub) => {
    const p = (data.passages ?? []).find(([a, b]) => Math.min(b, ub) - Math.max(a, ua) > 1);
    return p ? [Math.max(p[0], ua), Math.min(p[1], ub)] : null;
  };
  const edges = [u0, ...bays.slice(1).map((uc) => uc - bay / 2), u1];
  for (let k = 0; k < edges.length - 1; k++) {
    const ua = edges[k], ub = edges[k + 1], um = (ua + ub) / 2, hw = (ub - ua) / 2;
    const Y = (u, c) => ys + Math.max(ell(c, cm, hd), ell(u, um, hw));
    // groin vault (intrados = the higher of the two crossing barrels), facing down
    for (let i = 0; i < nu; i++) for (let j = 0; j < nc; j++) {
      const ua0 = ua + ((ub - ua) * i) / nu, ua1 = ua + ((ub - ua) * (i + 1)) / nu;
      const c0 = cw - ((cw - cb) * j) / nc, c1 = cw - ((cw - cb) * (j + 1)) / nc;
      const P = (u, c) => F(u, Y(u, c), c);
      B.oquad(P(ua0, c0), P(ua1, c0), P(ua1, c1), P(ua0, c1), shade((c0 + c1) / 2), F.dir(0, -1, 0));
    }
    // back wall with its lunette, facing the street; a street coming through leaves only the lunette over it
    const gap = through(ua, ub);
    const pts = gap ? [] : [[ua, gmin], [ub, gmin]];
    for (let i = nu; i >= 0; i--) { const u = ua + ((ub - ua) * i) / nu; pts.push([u, Y(u, cb)]); }
    if (gap && data.vault) {
      const stone = mix(back, C.reveal, 0.45); archedWall(B, F, ua, ub, gmin, (u) => Y(u, cb), MOUTH, cb, 1, stone, nu + 2);
      if (near) bandAlong(B, F, Array.from({ length: 13 }, (_, i) => { const w = Math.PI * (1 - i / 12); return [MOUTH.u + MOUTH.half * Math.cos(w), MOUTH.spring + MOUTH.half * Math.sin(w)]; }), 0.22, 0.04, C.reveal, { c: cb });
      continue;
    }
    planeFan(B, F, pts, cb, back);
    if (gap) for (const [a, b] of [[ua, gap[0]], [gap[1], ub]]) if (b - a > 0.05) planeFan(B, F, [[a, gmin], [b, gmin], [b, ys], [a, ys]], cb, back);
    // transverse rib over the pier (dressed stone, slightly proud of the vault)
    if (near && k > 0) {
      for (let j = 0; j < nc; j++) {
        const c0 = cw - ((cw - cb) * j) / nc, c1 = cw - ((cw - cb) * (j + 1)) / nc;
        const R = (u, c) => F(u, ys + ell(c, cm, hd) - 0.07, c);
        B.oquad(R(ua - 0.16, c0), R(ua + 0.16, c0), R(ua + 0.16, c1), R(ua - 0.16, c1), mix(shade((c0 + c1) / 2), C.reveal, 0.25), F.dir(0, -1, 0));
      }
    }
  }
  // end walls (local frames: u' along the gallery depth)
  for (const [Fe, len, ue] of [[subFrame(F, u0, cw, 0, -1), cw - cb, u0], [subFrame(F, u1, cb, 0, 1), cw - cb, u1]]) {
    // (an end wall inside the street's width: its lower part would stand in the middle of it)
    const pts = (data.passages ?? []).some(([a, b]) => ue > a + 0.3 && ue < b - 0.3) ? [] : [[0, gmin], [len, gmin]];
    for (let j = nc; j >= 0; j--) { const t = (len * j) / nc; pts.push([t, ys + ell(t, len / 2, len / 2)]); }
    planeFan(B, Fe, pts, 0, mix(front, back, 0.5));
  }
  // floor: dark paving a little above the ground line (data.ground: 1 m steps along the façade)
  const G = data.ground;
  const gy = (u) => { const i = Math.max(0, Math.min(G.length - 2, Math.floor(u))), t = Math.max(0, Math.min(1, u - i)); return G[i] * (1 - t) + G[i + 1] * t + 0.04; };
  for (let u = u0; u < u1 - 1e-6; u += 1) {
    const v = Math.min(u1, u + 1);
    B.oquad(F(u, gy(u), cw + 0.05), F(v, gy(v), cw + 0.05), F(v, gy(v), cb), F(u, gy(u), cb), mix(C.molasseDark, C.interior, 0.55), F.dir(0, 1, 0));
  }
}

function revealRing(B, F, h, c, depth, col) {
  let s = 0;
  const n = h.length;
  for (let i = 0; i < n; i++) { const p = h[i], q = h[(i + 1) % n]; s += p[0] * q[1] - q[0] * p[1]; }
  for (let i = 0; i < n; i++) {
    const p = h[i], q = h[(i + 1) % n];
    if (Math.abs(p[1] - q[1]) < 1e-6 && p[1] < 492) continue; // no reveal along the ground line of arcades
    const a = F(p[0], p[1], c), b = F(q[0], q[1], c), a2 = F(p[0], p[1], c - depth), b2 = F(q[0], q[1], c - depth);
    if (s > 0) B.quad(a, b, b2, a2, col); else B.quad(a, a2, b2, b, col);
  }
}

/** Casement window: dark glass, white frame and muntins (3 columns). */
function windowLeaf(B, F, u0, u1, y0, y1, c, rows) {
  const prev = B.use('glass');
  box(B, F, u0, u1, y0, y1, c - 0.02, c, mix(C.glass, C.glassCurtain, hash(Math.round(u0 * 10), Math.round(y0)) * 0.6), 'f');
  B.use('paint');
  const fw = 0.07, mw = 0.03, cc = c + 0.025;
  box(B, F, u0, u1, y0, y0 + fw, c, cc, C.white, 'ft');
  box(B, F, u0, u1, y1 - fw, y1, c, cc, C.white, 'fd');
  box(B, F, u0, u0 + fw, y0, y1, c, cc, C.white, 'fr');
  box(B, F, u1 - fw, u1, y0, y1, c, cc, C.white, 'fl');
  const um = (u0 + u1) / 2;
  box(B, F, um - 0.035, um + 0.035, y0, y1, c, cc + 0.005, C.white, 'flr');
  for (const t of [1 / 3, 2 / 3]) { const uu = u0 + (u1 - u0) * t; box(B, F, uu - mw / 2, uu + mw / 2, y0, y1, c, cc - 0.005, C.white, 'f'); }
  for (let k = 1; k < rows; k++) { const yy = y0 + ((y1 - y0) * k) / rows; box(B, F, u0, u1, yy - mw / 2, yy + mw / 2, c, cc - 0.005, C.white, 'ft'); }
  B.use(prev);
}

function tower(B, F, tw, eave, near) {
  const { u0, u1, c0, c1 } = tw;
  const top = tw.top + 0.1;
  const uc = (u0 + u1) / 2, cc = (c0 + c1) / 2, hw = (u1 - u0) / 2, hd = (c1 - c0) / 2;
  B.use('stone'); B.pat = 1;
  // shaft from below the eave (inside the roof) up to the cornice; its front face starts at the eave (the façade
  // wall below is the same plane)
  box(B, F, u0, u1, eave - 2.0, top, c0, c1, C.molasse, 'blr');
  box(B, F, u0, u1, eave, top, c0, c1, C.molasse, 'f');
  B.pat = 0;
  // pale render between the quoins (front and both sides)
  box(B, F, u0 + 0.3, u1 - 0.3, eave, top - 0.4, c1, c1 + 0.008, C.plaster, 'f');
  for (const s of [0, 1]) box(B, F, s ? u1 : u0 - 0.008, s ? u1 + 0.008 : u0, eave, top - 0.4, c0 + 0.3, c1 - 0.3, C.plaster, s ? 'r' : 'l');
  // quoins (dressed, slightly proud) on the front corners
  if (near) for (let y = eave - 0.1, k = 0; y < top - 0.5; y += 0.42, k++) {
    const w = k % 2 ? 0.45 : 0.7;
    box(B, F, u0 - 0.02, u0 + w, y, y + 0.4, c1 - 0.02, c1 + 0.03, C.dressed, 'fl');
    box(B, F, u1 - w, u1 + 0.02, y, y + 0.4, c1 - 0.02, c1 + 0.03, C.dressed, 'fr');
    for (const s of [0, 1]) box(B, F, s ? u1 : u0 - 0.03, s ? u1 + 0.03 : u0, y, y + 0.4, c1 - (k % 2 ? 0.7 : 0.45), c1 + 0.03, C.dressed, s ? 'fr' : 'fl');
  }
  // twin windows above the eave (front), small square windows on the sides
  const wy0 = eave + 0.35, wy1 = eave + 1.95;
  B.use('glass');
  for (const s of [-1, 1]) box(B, F, uc + s * 0.42 - 0.27, uc + s * 0.42 + 0.27, wy0, wy1, c1, c1 + 0.01, C.glass, 'f');
  for (const side of [0, 1]) { const uu = side ? u1 + 0.01 : u0 - 0.01; box(B, F, Math.min(uu, uu + (side ? 0.01 : -0.01)), Math.max(uu, uu + (side ? 0.01 : -0.01)), 509.0, 509.55, cc + 0.5, cc + 0.95, C.glass, side ? 'r' : 'l'); }
  B.use('paint');
  if (near) for (const s of [-1, 1]) {
    const a = uc + s * 0.42 - 0.27, b = uc + s * 0.42 + 0.27;
    box(B, F, a, b, wy0, wy0 + 0.05, c1, c1 + 0.03, C.white, 'f'); box(B, F, a, b, wy1 - 0.05, wy1, c1, c1 + 0.03, C.white, 'f');
    box(B, F, a, a + 0.05, wy0, wy1, c1, c1 + 0.03, C.white, 'f'); box(B, F, b - 0.05, b, wy0, wy1, c1, c1 + 0.03, C.white, 'f');
    for (let k = 1; k < 4; k++) box(B, F, a, b, wy0 + (k * (wy1 - wy0)) / 4 - 0.015, wy0 + (k * (wy1 - wy0)) / 4 + 0.015, c1, c1 + 0.03, C.white, 'f');
    box(B, F, (a + b) / 2 - 0.015, (a + b) / 2 + 0.015, wy0, wy1, c1, c1 + 0.03, C.white, 'f');
  }
  B.use('stone');
  box(B, F, uc - 0.85, uc + 0.85, wy0 - 0.15, wy0 - 0.02, c1, c1 + 0.1, C.dressed, 'ft');
  moulding(B, F, uc - 0.85, uc + 0.85, [[0, wy1 + 0.05], [0.08, wy1 + 0.1], [0.08, wy1 + 0.25], [0, wy1 + 0.28]], C.dressed, { c: c1 });
  // painted (fresco) clock field and the dial
  B.use('paint');
  const fy0 = wy1 + 0.45, fy1 = top - 0.55, dialY = (fy0 + fy1) / 2 + 0.1;
  box(B, F, u0 + 0.35, u1 - 0.35, fy0, fy1, c1, c1 + 0.012, C.fresco, 'f');
  if (near) for (let k = 0; k < 14; k++) {
    const a = u0 + 0.45 + hash(k, 11) * (u1 - u0 - 1.4), y = fy0 + 0.1 + hash(k, 13) * (fy1 - fy0 - 0.8);
    box(B, F, a, a + 0.3 + hash(k, 5) * 0.5, y, y + 0.25 + hash(k, 6) * 0.5, c1 + 0.012, c1 + 0.014, mix(C.fresco, k % 3 ? rgb('#8b6f63') : rgb('#7d8c8a'), 0.3), 'f');
  }
  const disc = (r, c, col, seg) => { const pts = []; for (let k = 0; k < seg; k++) { const t = (2 * Math.PI * k) / seg; pts.push([uc + r * Math.cos(t), dialY + r * Math.sin(t)]); } planeFan(B, F, pts, c, col); };
  const seg = near ? 32 : 12;
  disc(1.02, c1 + 0.02, C.dialRing, seg);
  disc(0.97, c1 + 0.03, C.gold, seg);
  disc(0.92, c1 + 0.035, C.dial, seg);
  disc(0.55, c1 + 0.04, C.dialRing, seg);
  if (near) {
    for (let k = 0; k < 12; k++) {
      const t = (2 * Math.PI * k) / 12, r0 = 0.62, r1 = 0.86;
      const p = (r, w) => [uc + r * Math.cos(t) - w * Math.sin(t), dialY + r * Math.sin(t) + w * Math.cos(t)];
      planeFan(B, F, [p(r0, -0.035), p(r1, -0.035), p(r1, 0.035), p(r0, 0.035)], c1 + 0.042, C.dialRing);
    }
    // hands (gilt): ten past ten
    const hand = (ang, len2, w) => { const t = Math.PI / 2 - ang; const p = (r, s) => [uc + r * Math.cos(t) - s * Math.sin(t), dialY + r * Math.sin(t) + s * Math.cos(t)]; planeFan(B, F, [p(-0.1, -w), p(len2, -w * 0.3), p(len2, w * 0.3), p(-0.1, w)], c1 + 0.06, C.gold); };
    hand((10.17 / 12) * 2 * Math.PI, 0.52, 0.06);
    hand((2 / 12) * 2 * Math.PI, 0.8, 0.045);
  }
  // cornice
  B.use('stone');
  const corn = (Fx, a, b) => moulding(B, Fx, a, b, [[0, top - 0.45], [0.06, top - 0.4], [0.06, top - 0.25], [0.22, top - 0.12], [0.3, top]], C.dressed, { caps: false });
  // four sides of the cornice via side frames
  corn((u, y, c) => F(u, y, c1 + c), u0 - 0.3, u1 + 0.3);
  corn((u, y, c) => F(u0 - c, y, c0 + (u - u0) * (c1 - c0) / (u1 - u0)), u0, u1);
  corn((u, y, c) => F(u1 + c, y, c1 - (u - u0) * (c1 - c0) / (u1 - u0)), u0, u1);
  corn((u, y, c) => F(u1 - (u - u0), y, c0 - c), u0 - 0.3, u1 + 0.3);

  // flared tower roof (red tiles) with copper hips
  const y0 = top + 0.0, hw0 = hw + 0.75, hd0 = hd + 0.75;
  const k1 = { y: top + 0.85, hu: hw + 0.05, hc: hd + 0.05 }, k2 = { y: top + 4.6, hu: 1.12, hc: 1.12 };
  B.use('paint');
  box(B, F, uc - hw0, uc + hw0, y0 - 0.02, y0, cc - hd0, cc + hd0, mix(C.soffitPaint, C.frieze, 0.5), 'd');
  B.use('roof');
  B.uvp = (p, nx, ny, nz) => { const q = F.inv(p); const h = Math.hypot(nx, nz) || 1; return [q[0] * Math.abs(nz / h) + q[2] * Math.abs(nx / h), q[1] * 1.3]; };
  const ringAt = (y, a, b) => [F(uc - a, y, cc + b), F(uc + a, y, cc + b), F(uc + a, y, cc - b), F(uc - a, y, cc - b)];
  const rings = [ringAt(y0, hw0, hd0), ringAt(k1.y, k1.hu, k1.hc), ringAt(k2.y, k2.hu, k2.hc)];
  for (let r = 0; r < 2; r++) for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; B.quad(rings[r][k], rings[r][j], rings[r + 1][j], rings[r + 1][k], C.tileTower); }
  B.uvp = null;
  // copper hip rolls
  B.use('paint');
  for (let k = 0; k < 4; k++) for (let r = 0; r < 2; r++) {
    const a = rings[r][k], b = rings[r + 1][k];
    tube(B, a, b, 0.07, 0.07, near ? 6 : 3, C.copperDark);
  }
  // corner turrets (shingled octagons, copper spires)
  for (const [su, sc] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const P = F(uc + su * (hw - 0.05), 0, cc + sc * (hd - 0.05));
    revolve(B, P[0], P[2], [[0.42, top - 0.1], [0.42, top + 1.25], [0.5, top + 1.3], [0.46, top + 1.38]], 8, C.shingle, { rot: Math.PI / 8 });
    revolve(B, P[0], P[2], [[0.44, top + 1.38], [0.18, top + 2.3], [0.06, top + 3.0], [0.0, top + 3.15]], 8, C.copperDark, { rot: Math.PI / 8, cap: false });
    if (near) revolve(B, P[0], P[2], [[0.0, top + 3.05], [0.07, top + 3.12], [0.0, top + 3.25]], 6, C.copper, { cap: false });
  }
  // lantern (belfry) with open arches, cornice, onion dome, spire and weathercock
  const ly0 = k2.y - 0.1, ly1 = ly0 + 2.7, lh = 1.05;
  B.use('paint');
  const LF = F;
  const lu0 = uc - lh, lu1 = uc + lh, lc0 = cc - lh, lc1 = cc + lh;
  // four corner posts + parapet + lintel (open bell chamber)
  for (const [a, b] of [[lu0, lc0], [lu1 - 0.35, lc0], [lu1 - 0.35, lc1 - 0.35], [lu0, lc1 - 0.35]]) box(B, LF, a, a + 0.35, ly0, ly1, b, b + 0.35, C.shingle, 'fblr');
  box(B, LF, lu0, lu1, ly0, ly0 + 0.75, lc0, lc1, C.shingle, 'fblrt');
  box(B, LF, lu0, lu1, ly1 - 0.75, ly1, lc0, lc1, C.shingle, 'fblrd');
  // dark inner box + bell
  box(B, LF, lu0 + 0.2, lu1 - 0.2, ly0 + 0.75, ly1 - 0.75, lc0 + 0.2, lc1 - 0.2, C.shingleDark, 'fblr');
  const Pb = F(uc, 0, cc);
  revolve(B, Pb[0], Pb[2], [[0.0, ly0 + 0.85], [0.42, ly0 + 0.85], [0.36, ly0 + 1.05], [0.28, ly0 + 1.55], [0.12, ly0 + 1.7], [0, ly0 + 1.72]], near ? 12 : 6, rgb('#5d4a2e'), { cap: false });
  // cornice + cap
  frustum(B, LF, lu0 - 0.18, lu1 + 0.18, lc0 - 0.18, lc1 + 0.18, ly1, ly1 + 0.22, -0.0, C.shingleDark, { top: false });
  frustum(B, LF, lu0 - 0.18, lu1 + 0.18, lc0 - 0.18, lc1 + 0.18, ly1 + 0.22, ly1 + 0.55, 0.3, C.copperDark, { top: true });
  const Pc = F(uc, 0, cc);
  const oy = ly1 + 0.5;
  const segO = near ? 20 : 8;
  revolve(B, Pc[0], Pc[2], [[0.62, oy], [0.82, oy + 0.25], [0.98, oy + 0.6], [1.0, oy + 0.95], [0.9, oy + 1.3], [0.66, oy + 1.62], [0.36, oy + 1.85], [0.16, oy + 2.0], [0.1, oy + 2.15], [0.12, oy + 2.3], [0.07, oy + 2.4]], segO, C.copper, { cap: false });
  revolve(B, Pc[0], Pc[2], [[0.06, oy + 2.4], [0.035, oy + 5.2], [0.0, oy + 5.25]], near ? 8 : 4, C.copperDark, { cap: false });
  if (near) {
    revolve(B, Pc[0], Pc[2], [[0, oy + 3.0], [0.1, oy + 3.05], [0.13, oy + 3.15], [0.1, oy + 3.25], [0, oy + 3.3]], 8, C.gold, { cap: false });
    // weathercock (flat gilt silhouette)
    const wc = (u, y) => F(uc + u, y, cc);
    const yb = oy + 5.15;
    B.use('paint');
    for (const s of [0.005, -0.005]) {
      const W = (u, y) => { const p = wc(u, y); const n = F.dir(0, 0, s); return [p[0] + n[0], p[1], p[2] + n[2]]; };
      B.oquad(W(-0.3, yb), W(0.25, yb), W(0.3, yb + 0.35), W(-0.15, yb + 0.5), C.gold, F.dir(0, 0, s));
      B.oquad(W(0.15, yb + 0.3), W(0.35, yb + 0.35), W(0.32, yb + 0.6), W(0.18, yb + 0.55), C.red, F.dir(0, 0, s));
    }
  }
}

/** Frustum tube between two world points (any direction). */
export function tube(B, a, b, r0, r1, seg, col) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const L = Math.hypot(...d) || 1;
  const w = d.map((v) => v / L);
  const ref = Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let e1 = [w[1] * ref[2] - w[2] * ref[1], w[2] * ref[0] - w[0] * ref[2], w[0] * ref[1] - w[1] * ref[0]];
  const l1 = Math.hypot(...e1); e1 = e1.map((v) => v / l1);
  const e2 = [w[1] * e1[2] - w[2] * e1[1], w[2] * e1[0] - w[0] * e1[2], w[0] * e1[1] - w[1] * e1[0]];
  const P = (p, r, t) => [p[0] + r * (Math.cos(t) * e1[0] + Math.sin(t) * e2[0]), p[1] + r * (Math.cos(t) * e1[1] + Math.sin(t) * e2[1]), p[2] + r * (Math.cos(t) * e1[2] + Math.sin(t) * e2[2])];
  const np = B.np;
  for (let k = 0; k < seg; k++) {
    const t0 = (2 * Math.PI * k) / seg, t1 = (2 * Math.PI * (k + 1)) / seg;
    const nrm = (t) => [Math.cos(t) * e1[0] + Math.sin(t) * e2[0], Math.cos(t) * e1[1] + Math.sin(t) * e2[1], Math.cos(t) * e1[2] + Math.sin(t) * e2[2]];
    const A = P(a, r0, t0), Bq = P(a, r0, t1), Cq = P(b, r1, t1), D = P(b, r1, t0);
    B.np = (p) => { const q = [p[0] - a[0], p[1] - a[1], p[2] - a[2]]; const t = q[0] * w[0] + q[1] * w[1] + q[2] * w[2]; const r = [q[0] - t * w[0], q[1] - t * w[1], q[2] - t * w[2]]; const l = Math.hypot(...r) || 1; return [r[0] / l, r[1] / l, r[2] / l]; };
    B.oquad(A, Bq, Cq, D, col, nrm((t0 + t1) / 2));
  }
  B.np = np;
}

/** Gilt-and-turquoise dragon gargoyle on a wrought-iron bracket at the eave end. s: −1 left end, +1 right end. */
function dragon(B, F, u, c, y, s) {
  B.use('paint');
  const P = (du, dy, dc) => F(u + du * s, y + dy, c + dc);
  // body: neck to head, pointing out and down a little
  tube(B, P(0, 0, -1.2), P(0, -0.05, 0.1), 0.16, 0.2, 8, C.dragon);
  tube(B, P(0, -0.05, 0.1), P(0, -0.12, 0.55), 0.2, 0.12, 8, C.dragon);
  // head with gilt crown and open jaw
  box(B, F, u - 0.13, u + 0.13, y - 0.25, y - 0.02, c + 0.5, c + 0.85, C.dragon, 'fblrtd');
  box(B, F, u - 0.1, u + 0.1, y - 0.34, y - 0.26, c + 0.55, c + 0.82, C.red, 'fblrtd');
  const hc = F(u, 0, c + 0.62);
  revolve(B, hc[0], hc[2], [[0.11, y - 0.02], [0.13, y + 0.12], [0.0, y + 0.14]], 8, C.gold, { cap: false });
  // gilt wing (fan) and tail curl
  const wq = (a, b, d, e) => B.oquad(P(...a), P(...b), P(...d), P(...e), C.gold, F.dir(s, 0, 0));
  wq([0.18, 0.0, -0.5], [0.18, 0.0, 0.0], [0.22, 0.45, -0.1], [0.22, 0.5, -0.55]);
  wq([-0.18, 0.0, -0.5], [-0.18, 0.0, 0.0], [-0.22, 0.45, -0.1], [-0.22, 0.5, -0.55]);
  tube(B, P(0, 0.05, -1.15), P(0, 0.55, -1.0), 0.09, 0.05, 6, C.dragon);
  // iron scroll bracket from the wall to the body
  tube(B, F(u, y - 1.9, c - 2.2), P(0, -0.15, -0.3), 0.025, 0.025, 4, C.iron);
  tube(B, F(u, y - 0.4, c - 2.2), P(0, -0.15, -0.3), 0.02, 0.02, 4, C.iron);
  for (let k = 0; k < 4; k++) {
    const t = (k + 0.5) / 4;
    const p0 = F(u, y - 1.9 + 1.75 * t, c - 2.2 + 1.9 * t);
    tube(B, p0, [p0[0], p0[1] + 0.35, p0[2]], 0.012, 0.012, 3, C.iron);
  }
}

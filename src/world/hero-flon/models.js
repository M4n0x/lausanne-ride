// hero-flon models (Node-safe): the Flon's landmark buildings from their swissBUILDINGS3D footprints and the
// reference photos (reports/hero-flon/README.md). Owner: hero-flon agent.
//   mad        MAD club, former entrepôt: pink-white render with murals, low hipped roof on deep eaves
//   entrepot   Les Jumeaux (Port-Franc warehouses): cream render, stone pilasters and cornices, hipped roof,
//              pedimented dormer; MAD steel canopy + loading dock on the west twin, glass roof between the twins
//   pathe      Pathé Flon: teal channel-glass box on a recessed glazed ground floor with round columns
//   lace       Flon Pépinières: aluminium lace screen with hexagonal windows over a dark glazed building
//   cushion    Esplanade east: white membrane cushions and glass triangles in a black steel X lattice
//   greenglass Rue du Port-Franc 17: pale green enamelled glass grid ("Quartier du Flon")
// Every builder writes a near kit (full detail) and a far kit (walls + flush windows + roofs).
import { Kit, hex, mix, mul, rnd, outwardNormals } from './kit.js';
import { MATS, REGION, SHOP, regionUV, roofUV } from './layout.js';

const C = {
  madWhite: [0.82, 0.82, 0.82], // × the mural atlas (real colours)
  WK: [0.82, 0.82, 0.82], madPink: hex('#ecd3db'), soffit: hex('#efece6'), black: hex('#1c1c1e'),
  frameWhite: hex('#ecebe6'), glass: hex('#3b4248'), glassDark: hex('#2a2f34'), shopGlass: hex('#30363b'),
  cream: hex('#d9d0b8'), trim: hex('#b3ab98'), plinth: hex('#8d887d'), woodDoor: hex('#5a3a26'), woodFrame: hex('#6b4a33'),
  roofDark: hex('#4b4643'), roofTerra: hex('#a7735d'), panel: hex('#20283a'), panelFrame: hex('#9a9ea3'),
  steel: hex('#2b2c2e'), alu: hex('#b8bbbd'), concrete: hex('#a19d95'), teal: hex('#7aa49d'), tealTop: hex('#93b8b1'),
  laceWall: hex('#5e5f60'), lace: hex('#dcdcd8'), membrane: hex('#ecebe6'), celadon: hex('#b4c0a3'), celadonDark: hex('#7f8a78'),
  greenRoof: hex('#7d7a58'), gravel: hex('#9c968a'), zinc: hex('#8e9296'),
};

// ------------------------------------------------------------------ helpers
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** Façades of a ring, oriented so that u runs to the right of a viewer facing the wall. */
export function facades(ring) {
  let r = ring.map((p) => [p[0], p[1]]);
  let ns = outwardNormals(r);
  const a = r[0], b = r[1], t = [b[0] - a[0], b[1] - a[1]];
  if (ns[0][1] * t[0] - ns[0][0] * t[1] < 0) { r = r.reverse(); ns = outwardNormals(r); }
  return r.map((p, i) => {
    const q = r[(i + 1) % r.length], n = ns[i];
    let heading = (Math.atan2(n[0], -n[1]) * 180) / Math.PI;
    if (heading < 0) heading += 360;
    return { a: p, b: q, n, len: Math.hypot(q[0] - p[0], q[1] - p[1]), heading, i };
  });
}
/** 'S' | 'E' | 'N' | 'W' for the Flon grid (rotated ~20°: façades face 20°, 110°, 200°, 290°) */
export function side(f) {
  const h = (f.heading + 360 - 20 + 45) % 360;
  return ['N', 'E', 'S', 'W'][Math.floor(h / 90)];
}

function frames(near, far, f, y0) { return [near.frame(f.a, f.b, f.n, y0), far.frame(f.a, f.b, f.n, y0)]; }

/** Set the paint atlas mapping of façade frame F (wall height H) to an atlas region on both kits. */
function atlasOn(kits, F, H, region, flip = false) {
  const R = regionUV(region);
  const fn = (p) => {
    const u = (p[0] - F.a[0]) * F.t[0] + (p[2] - F.a[1]) * F.t[2];
    const s = clamp01(u / F.len), t = clamp01((p[1] - F.y0) / H);
    return R(flip ? 1 - s : s, t);
  };
  for (const k of kits) k.atlas = fn;
}
function atlasOff(kits) { for (const k of kits) k.atlas = null; }

// Ground-floor shops (flon-w11-10): the glass emitted between shopOn/shopOff is interior-mapped by the glass shader
// (index.js: room, lamps, counters / tables / racks by kind); shopDoors adds a transom and glazed double doors.
const shopOn = (kits, kind, floor) => { for (const k of kits) k.shop = { kind, floor }; };
const shopOff = (kits) => { for (const k of kits) k.shop = null; };
function shopDoors(F, u0, u1, ya, w, pitch, first) { // doors centred in every third bay from u = first
  F.box('metal', u0, u1, ya + 2.6, ya + 2.68, w, w + 0.08, C.black);
  for (let u = first; u + 0.7 < u1; u += pitch * 3) {
    F.box('metal', u - 0.66, u - 0.58, ya, ya + 2.4, w, w + 0.1, C.black);
    F.box('metal', u + 0.58, u + 0.66, ya, ya + 2.4, w, w + 0.1, C.black);
    F.box('metal', u - 0.66, u + 0.66, ya + 2.32, ya + 2.4, w, w + 0.1, C.black);
    F.box('metal', u - 0.025, u + 0.025, ya, ya + 2.32, w, w + 0.07, C.black);
    F.box('metal', u - 0.5, u - 0.08, ya + 1.0, ya + 1.04, w + 0.06, w + 0.11, C.alu);
    F.box('metal', u + 0.08, u + 0.5, ya + 1.0, ya + 1.04, w + 0.06, w + 0.11, C.alu);
    F.box('metal', u - 0.58, u + 0.58, ya, ya + 0.12, w, w + 0.08, C.black);
  }
}

/**
 * Punched wall with windows. wins: [{u0,u1,y0,y1, panes:[cols,rows], frame, sill, surround, door}]
 * Near: wall with holes, reveals, frame, mullions, glass, sill, stone surround. Far: flat wall + flush glass.
 */
function punched(near, far, Fn, Ff, u0, u1, ya, yb, wins, o) {
  const wallMat = o.mat || 'paint', col = o.col, depth = o.depth ?? 0.22;
  Fn.wall(wallMat, u0, u1, ya, yb, wins, col);
  Ff.rect(wallMat, u0, u1, ya, yb, 0, col);
  for (const h of wins) {
    const frameMat = h.frameMat || o.frameMat || 'paint', fc = h.frame || o.frame || C.frameWhite;
    Fn.reveal(o.revealMat || wallMat, h, depth, o.revealCol || col);
    const d = -depth;
    const gc = h.glass || o.glass || C.glass;
    Fn.rect(h.door ? frameMat : 'glass', h.u0, h.u1, h.y0, h.y1, d + 0.04, h.door ? h.doorCol || C.woodDoor : gc);
    Ff.rect(h.door ? frameMat : 'glass', h.u0, h.u1, h.y0, h.y1, 0.02, h.door ? h.doorCol || C.woodDoor : mul(gc, 0.8));
    const fw = h.fw ?? 0.07;
    if (!h.door) {
      // casing
      Fn.box(frameMat, h.u0, h.u1, h.y0, h.y0 + fw, d + 0.02, d + 0.12, fc);
      Fn.box(frameMat, h.u0, h.u1, h.y1 - fw, h.y1, d + 0.02, d + 0.12, fc);
      Fn.box(frameMat, h.u0, h.u0 + fw, h.y0, h.y1, d + 0.02, d + 0.12, fc);
      Fn.box(frameMat, h.u1 - fw, h.u1, h.y0, h.y1, d + 0.02, d + 0.12, fc);
      const [cols, rows] = h.panes || o.panes || [2, 3];
      for (let i = 1; i < cols; i++) { const u = h.u0 + ((h.u1 - h.u0) * i) / cols; Fn.box(frameMat, u - fw / 2, u + fw / 2, h.y0, h.y1, d + 0.04, d + 0.1, fc); }
      for (let j = 1; j < rows; j++) { const y = h.y0 + ((h.y1 - h.y0) * j) / rows; Fn.box(frameMat, h.u0, h.u1, y - 0.025, y + 0.025, d + 0.04, d + 0.09, fc); }
    } else if (h.panels) {
      // door: two leaves with raised panels
      const um = (h.u0 + h.u1) / 2;
      Fn.box(frameMat, um - 0.03, um + 0.03, h.y0, h.y1, d + 0.04, d + 0.09, mul(h.doorCol || C.woodDoor, 0.7));
      for (const [a, b] of [[h.u0 + 0.15, um - 0.15], [um + 0.15, h.u1 - 0.15]]) {
        Fn.box(frameMat, a, b, h.y0 + 0.3, h.y0 + (h.y1 - h.y0) * 0.45, d + 0.04, d + 0.08, mul(h.doorCol || C.woodDoor, 1.15));
        Fn.box(frameMat, a, b, h.y0 + (h.y1 - h.y0) * 0.52, h.y1 - 0.3, d + 0.04, d + 0.08, mul(h.doorCol || C.woodDoor, 1.15));
      }
    }
    if (h.sill ?? o.sill) Fn.box('stone', h.u0 - 0.08, h.u1 + 0.08, h.y0 - 0.09, h.y0 + 0.01, -0.02, 0.07, o.sillCol || C.trim);
    if (h.surround ?? o.surround) {
      const s = h.sw ?? 0.2, sc = o.surroundCol || C.trim;
      Fn.box('stone', h.u0 - s, h.u0, h.y0, h.y1, 0, 0.05, sc);
      Fn.box('stone', h.u1, h.u1 + s, h.y0, h.y1, 0, 0.05, sc);
      Fn.box('stone', h.u0 - s, h.u1 + s, h.y1, h.y1 + s, 0, 0.05, sc);
      if (h.keystone) Fn.box('stone', (h.u0 + h.u1) / 2 - 0.16, (h.u0 + h.u1) / 2 + 0.16, h.y1 - 0.05, h.y1 + s + 0.12, 0, 0.09, sc);
    }
  }
}

/** Hipped roof over a convex quad ring (plan points), eave height ye (absolute), overhang ov, rise; flat top when inset > 0. */
function hipRoof(kit, ring, ye, ov, rise, inset, col, mat = 'roof', soffitCol = null, flatTopCol = null) {
  const fs = facades(ring);
  // eave outline (offset outwards by ov), top outline (offset inwards by inset)
  const off = (d) => fs.map((f, i) => {
    const g = fs[(i + fs.length - 1) % fs.length];
    // corner = intersection of the two offset lines meeting at f.a
    const p = f.a, n1 = g.n, n2 = f.n;
    const den = n1[0] * n2[1] - n1[1] * n2[0];
    const c1 = d, c2 = d;
    const x = (c1 * n2[1] - c2 * n1[1]) / den, z = (n1[0] * c2 - n2[0] * c1) / den;
    return [p[0] + x, p[1] + z];
  });
  const E = off(ov);
  // top inset: from the shorter side so that the hips meet; inset ≥ half the short side → ridge
  const T = off(-inset);
  const yt = ye + rise;
  for (let i = 0; i < fs.length; i++) {
    const j = (i + 1) % fs.length;
    kit.quad(mat, [E[i][0], ye, E[i][1]], [E[j][0], ye, E[j][1]], [T[j][0], yt, T[j][1]], [T[i][0], yt, T[i][1]], col, [fs[i].n[0], 1, fs[i].n[1]]);
    if (soffitCol) kit.quad('paint', [E[i][0], ye - 0.02, E[i][1]], [E[j][0], ye - 0.02, E[j][1]], [fs[j].a[0], ye - 0.02, fs[j].a[1]], [fs[i].a[0], ye - 0.02, fs[i].a[1]], soffitCol, [0, -1, 0]);
  }
  kit.flat(mat === 'roof' && flatTopCol ? 'roof' : mat, T, yt, flatTopCol || col, 1);
  return { E, T, yt };
}

/** Flat roof with a parapet coping (metal) and gravel/green surface. */
function flatRoof(near, far, ring, y, col, coping = C.alu, parapet = 0.35, cw = 0.3, roof = null) {
  // with an orthophoto crop (pipeline): paint × the photo, mapped by plan position (§9: the truth from above)
  const uv = roof ? roofUV(roof) : null;
  for (const k of [near, far]) {
    if (uv) { k.atlas = (p) => uv(p[0], p[2]); k.flat('paint', ring, y + 0.05, C.WK, 1); k.atlas = null; } else k.flat('gravel', ring, y + 0.05, col, 1);
  }
  for (const f of facades(ring)) {
    const F = near.frame(f.a, f.b, f.n, y);
    F.box('metal', -0.02, f.len + 0.02, 0, parapet, -cw, 0.04, coping, true);
    far.frame(f.a, f.b, f.n, y).box('metal', 0, f.len, 0, parapet, -cw, 0.02, coping);
  }
}

// ------------------------------------------------------------------ MAD
export const STAIR = { u0: 13.0, w: 1.15, back: 1.4, fwd: 7.4 }; // MAD fire escape on the west wall
/** loading dock along the west twin's west wall (u from the north end; L = wall length) */
export function dockRange(L) { return { depth: 1.8, top: 1.0, u0: L - 29.0, u1: L - 3.2, steps: 1.6 }; }

function buildMad(near, far, b, y0, info) {
  const ring = b.rings[0];
  const H = 14.5; // eave above the street (flon-1)
  const fs = facades(ring);
  const kits = [near, far];
  const reg = { S: REGION.madS, N: REGION.madN, E: REGION.madE, W: REGION.madW };
  const floors = [[4.05, 6.05], [7.55, 9.55], [11.0, 12.85]];
  let stair = null;
  for (const f of fs) {
    const s = side(f), [Fn, Ff] = frames(near, far, f, y0);
    const L = f.len;
    // window axes: south/north 3 axes per photo (3.0, 6.5, 10.3 m from the west corner), long sides every ~3.55 m
    let axes;
    if (s === 'S') axes = [3.0, 6.5, 10.3];
    else if (s === 'N') axes = [L - 3.0, L - 6.5, L - 10.3, L - 13.4];
    else { const n = Math.round((L - 3) / 3.55); axes = Array.from({ length: n }, (_, i) => 1.5 + (L - 3) * (i + 0.5) / n); }
    const wins = [];
    for (const [ya, yb] of floors) for (const u of axes) {
      if (s === 'S' && ya > 10 && u < 4) continue; // top floor, west axis: painted over (flon-1)
      wins.push({ u0: u - 0.6, u1: u + 0.6, y0: ya, y1: yb, panes: [2, 3], sill: true });
    }
    atlasOn(kits, Fn, H, reg[s]);
    // ground floor
    if (s === 'S') {
      // café front: four black-framed glazed bays between render piers (flon-1)
      const bays = [[0.9, 4.2], [4.8, 8.1], [8.7, 12.0], [12.6, 14.8]];
      const gwins = bays.map(([a, c]) => ({ u0: a, u1: c, y0: 0.35, y1: 3.1, panes: [3, 1], frame: C.black, glass: C.shopGlass, fw: 0.09 }));
      shopOn([near, far], SHOP.cafe, Fn.y0);
      punched(near, far, Fn, Ff, 0, L, -0.6, 3.6, gwins, { col: C.madWhite, depth: 0.3 });
      shopOff([near, far]);
      punched(near, far, Fn, Ff, 0, L, 3.6, H, wins, { col: C.madWhite, depth: 0.24 });
    } else if (s === 'E') {
      // east: loading doors under the canopy, small windows
      const gw = axes.filter((u) => u > 15.5).map((u, i) => (i % 3 === 1 ? { u0: u - 1.2, u1: u + 1.2, y0: 0.0, y1: 3.0, door: true, doorCol: C.steel, frameMat: 'metal' } : { u0: u - 0.55, u1: u + 0.55, y0: 1.2, y1: 2.6, panes: [2, 2], frame: C.black }));
      punched(near, far, Fn, Ff, 0, L, -0.6, 3.6, gw, { col: C.madWhite, depth: 0.24 });
      punched(near, far, Fn, Ff, 0, L, 3.6, H, wins, { col: C.madWhite, depth: 0.24 });
    } else {
      const gw = axes.filter((_, i) => i % 2 === 0).map((u) => ({ u0: u - 0.55, u1: u + 0.55, y0: 1.2, y1: 2.7, panes: [2, 2], frame: C.black }));
      punched(near, far, Fn, Ff, 0, L, -0.6, 3.6, gw, { col: C.madWhite, depth: 0.24 });
      punched(near, far, Fn, Ff, 0, L, 3.6, H, wins, { col: C.madWhite, depth: 0.24 });
    }
    atlasOff(kits);
    // plinth band
    Fn.box('stone', -0.02, L + 0.02, -0.6, 0.35, 0, 0.04, hex('#6f6c69'));
    // eave: rafter ends under the soffit every 1.1 m
    for (let u = 0.5; u < L - 0.3; u += 1.1) Fn.box('paint', u - 0.06, u + 0.06, H - 0.32, H - 0.02, 0, 0.95, C.black);
    // downpipes at the ends of the long sides
    if (s === 'E' || s === 'W') for (const u of [0.35, L - 0.35]) Fn.box('metal', u - 0.06, u + 0.06, 0.2, H - 0.2, 0.05, 0.17, hex('#c9c6c0'));
    if (s === 'W') stair = { f, Fn };
    if (s === 'S') info.madSouth = { a: f.a, b: f.b, n: f.n };
    if (s === 'E') info.eastWall = { a: f.a, b: f.b, n: f.n, L };
  }
  // roof: hipped, deep eaves (1.0 m), black gutter, solar panels on the long slopes (orthophoto)
  const r = hipRoof(near, ring, y0 + H, 1.0, 2.1, 6.2, C.roofDark, 'roof', C.soffit);
  hipRoof(far, ring, y0 + H, 1.0, 2.1, 6.2, C.roofDark, 'roof', C.soffit);
  for (const f of facades(r.E)) {
    const F = near.frame(f.a, f.b, f.n, y0 + H);
    F.box('metal', 0, f.len, -0.18, 0.02, 0, 0.16, C.black);
  }
  // solar panels: rows on the two long slopes
  for (const f of fs) {
    const s = side(f);
    if (s !== 'E' && s !== 'W') continue;
    const slope = 2.1 / 6.2;
    for (let row = 0; row < 3; row++) {
      const din = 0.6 + row * 1.75; // metres inwards from the eave line (wall line)
      const y = y0 + H + slope * din + 0.15;
      const nx = f.n[0], nz = f.n[1];
      for (let u = 3.5; u < f.len - 4.5; u += 1.75) {
        const a = [f.a[0] + (f.b[0] - f.a[0]) * u / f.len - nx * din, f.a[1] + (f.b[1] - f.a[1]) * u / f.len - nz * din];
        const t = [(f.b[0] - f.a[0]) / f.len, (f.b[1] - f.a[1]) / f.len];
        const P = (du, dd) => [a[0] + t[0] * du - nx * dd, y + slope * dd, a[1] + t[1] * du - nz * dd];
        for (const k of [near, far]) k.quad('metal', P(0, 0), P(1.68, 0), P(1.68, 1.65), P(0, 1.65), C.panel, [nx * 0.3, 1, nz * 0.3]);
      }
    }
  }
  // fire escape on the west wall (Pathé passage, photo Esplanade du Flon-04): steel landings + flights
  if (stair) {
    const { Fn, f } = stair;
    const u0 = STAIR.u0, w = STAIR.w; // west wall: u runs southwards
    const levels = [0, 3.6, 7.05, 10.5];
    for (let i = 0; i + 1 < levels.length; i++) {
      const ya = levels[i], yb = levels[i + 1];
      const ua = i % 2 === 0 ? u0 : u0 + 6.0, ub = i % 2 === 0 ? u0 + 6.0 : u0;
      // landing at the top of the flight
      const ul = Math.min(ub, ub + (i % 2 === 0 ? 0 : -1.4)), ur = ul + 1.4;
      Fn.box('metal', ul, ur, yb - 0.12, yb, 0.05, w, C.steel, true);
      // stringers + treads
      const n = Math.round((yb - ya) / 0.19);
      for (let k = 0; k < n; k++) {
        const t0 = k / n, u = ua + (ub - ua) * t0, y = ya + (yb - ya) * (k + 1) / n;
        const du = (ub - ua) / n;
        Fn.box('metal', Math.min(u, u + du), Math.max(u, u + du), y - 0.04, y, 0.12, w - 0.05, C.steel);
      }
      const A = (uu, yy, ww) => Fn.P(uu, yy, ww);
      near.strut('metal', A(ua, ya, w), A(ub, yb, w), 0.08, C.steel);
      near.strut('metal', A(ua, ya + 1.0, w), A(ub, yb + 1.0, w), 0.05, C.steel); // handrail
      for (let k = 0; k <= 4; k++) { const tt = k / 4; near.strut('metal', A(ua + (ub - ua) * tt, ya + (yb - ya) * tt, w), A(ua + (ub - ua) * tt, ya + (yb - ya) * tt + 1.0, w), 0.04, C.steel); }
    }
    info.madStair = { a: f.a, b: f.b, n: f.n, u0: u0 - 1.4, u1: u0 + 7.4, w };
  }
}

// ------------------------------------------------------------------ Les Jumeaux (entrepôts Port-Franc)
function buildEntrepot(near, far, b, y0, info, opts) {
  const ring = b.rings[0];
  const fs = facades(ring);
  const kits = [near, far];
  const GF = 4.6, F1 = 8.7, EAVE = 11.6;
  const pil = 0.85; // pilaster width
  for (const f of fs) {
    const s = side(f), [Fn, Ff] = frames(near, far, f, y0), L = f.len;
    const short = L < 25;
    // bays: short façade = corner pilasters + 2 inner pilasters around the centre axis; long = ~3.5 m bays
    let pils;
    if (short) pils = [0, L / 2 - 2.4, L / 2 + 2.4 - pil, L - pil];
    else { const n = Math.round(L / 3.5); pils = Array.from({ length: n + 1 }, (_, i) => Math.min(L - pil, Math.max(0, (L - pil) * i / n))); }
    const bays = [];
    for (let i = 0; i + 1 < pils.length; i++) bays.push([pils[i] + pil, pils[i + 1]]);
    // windows
    const wGF = [], wUp = [];
    bays.forEach(([a, c], i) => {
      const m = (a + c) / 2, centre = short && i === 1;
      if (short) {
        if (centre) wGF.push({ u0: m - 0.95, u1: m + 0.95, y0: 0.15, y1: 3.4, door: true, panels: true, doorCol: C.woodDoor, frameMat: 'paint', surround: true, keystone: true });
        else wGF.push({ u0: m - 0.6, u1: m + 0.6, y0: 1.5, y1: 2.75, panes: [2, 2], frame: C.woodFrame, surround: true, sill: true });
        wUp.push({ u0: m - 0.62, u1: m + 0.62, y0: GF + 1.05, y1: GF + 3.0, panes: [2, 3], frame: C.woodFrame, surround: true, sill: true, keystone: centre });
        wUp.push({ u0: m - 0.5, u1: m + 0.5, y0: F1 + 0.6, y1: F1 + 2.05, panes: [2, 2], frame: C.woodFrame, surround: true, sill: true });
      } else {
        if (opts.dockSide === s && i % 3 === 1) wGF.push({ u0: m - 1.15, u1: m + 1.15, y0: 1.0, y1: 3.8, door: true, panels: true, doorCol: hex('#4c4a45'), frameMat: 'metal' });
        else wGF.push({ u0: m - 0.55, u1: m + 0.55, y0: 1.7, y1: 3.0, panes: [2, 2], frame: C.woodFrame, surround: true, sill: true });
        wUp.push({ u0: m - 0.55, u1: m + 0.55, y0: GF + 1.1, y1: GF + 2.9, panes: [2, 3], frame: C.woodFrame, surround: true, sill: true });
        wUp.push({ u0: m - 0.42, u1: m + 0.42, y0: F1 + 0.75, y1: F1 + 2.0, panes: [2, 2], frame: C.woodFrame, surround: true, sill: true, keystone: true });
      }
    });
    // walls (render) between pilasters
    const lettered = opts.lettering && s === opts.lettering.side;
    if (lettered) atlasOn(kits, Fn, GF, REGION.portFranc);
    punched(near, far, Fn, Ff, 0, L, -0.6, GF, wGF, { col: lettered ? C.WK : C.cream, depth: 0.32 });
    atlasOff(kits);
    punched(near, far, Fn, Ff, 0, L, GF, EAVE, wUp, { col: C.cream, depth: 0.32 });
    // plinth (grey stone) and string courses
    Fn.box('stone', -0.06, L + 0.06, -0.6, 0.55, 0, 0.08, C.plinth);
    Ff.box('stone', 0, L, -0.6, 0.55, 0, 0.05, C.plinth);
    for (const [ya, yb, d] of [[GF - 0.05, GF + 0.32, 0.16], [F1 - 0.04, F1 + 0.18, 0.1]]) {
      Fn.box('stone', -0.1, L + 0.1, ya, yb, 0, d, C.trim);
      Ff.box('stone', 0, L, ya, yb, 0, d * 0.6, C.trim);
    }
    // pilasters: rusticated quoins on the ground floor, smooth strips above, console blocks under the cornice
    for (const p of pils) {
      for (let y = 0.55, k = 0; y < GF - 0.1; y += 0.45, k++) {
        const ext = k % 2 ? 0.0 : 0.12;
        Fn.box('stone', p - (p === 0 ? 0.02 : ext * 0.5), p + pil + (p >= L - pil - 0.01 ? 0.02 : ext * 0.5), y + 0.02, Math.min(GF - 0.05, y + 0.43), 0, 0.12, mix(C.trim, C.plinth, 0.25 * rnd(p * 10, k)));
      }
      Fn.box('stone', p, p + pil, GF + 0.32, EAVE - 0.55, 0, 0.09, C.trim);
      Ff.box('stone', p, p + pil, 0.55, EAVE - 0.55, 0, 0.05, C.trim);
      // console (scroll bracket) at the pilaster top
      Fn.box('stone', p + 0.12, p + pil - 0.12, EAVE - 0.95, EAVE - 0.1, 0.09, 0.32, C.trim);
      Fn.box('stone', p + 0.2, p + pil - 0.2, EAVE - 1.25, EAVE - 0.95, 0.09, 0.2, C.trim);
    }
    // cornice: frieze + corona + cymatium
    Fn.box('stone', -0.12, L + 0.12, EAVE - 0.55, EAVE - 0.1, 0, 0.1, C.trim);
    Fn.box('stone', -0.4, L + 0.4, EAVE - 0.1, EAVE + 0.12, 0, 0.45, C.trim);
    Fn.box('stone', -0.48, L + 0.48, EAVE + 0.12, EAVE + 0.3, 0, 0.53, mix(C.trim, C.cream, 0.4));
    Ff.box('stone', -0.4, L + 0.4, EAVE - 0.1, EAVE + 0.3, 0, 0.5, C.trim);
    // pedimented dormer on the short façades (centre axis)
    if (short) {
      const m = L / 2, wd = 2.4, yb = EAVE + 0.3, top = yb + 1.9, apex = top + 1.05;
      const dw = { u0: m - 0.5, u1: m + 0.5, y0: yb + 0.25, y1: top - 0.25, panes: [2, 3], frame: C.woodFrame, surround: true, sw: 0.16 };
      for (const [Fx, k] of [[Fn, near], [Ff, far]]) {
        const isN = k === near;
        if (isN) punched(near, far, Fn, Ff, m - wd, m + wd, yb, top, [dw], { col: C.cream, depth: 0.25 });
        // side cheeks back to the roof
        Fx.box('paint', m - wd, m - wd + 0.25, yb, top, -3.0, 0, C.cream);
        Fx.box('paint', m + wd - 0.25, m + wd, yb, top, -3.0, 0, C.cream);
        // pediment
        Fx.box('stone', m - wd - 0.25, m + wd + 0.25, top, top + 0.22, -3.0, 0.3, C.trim);
        Fx.tri('stone', [m - wd - 0.3, top + 0.22, 0.3], [m + wd + 0.3, top + 0.22, 0.3], [m, apex, 0.3], C.trim);
        Fx.tri('stone', [m - wd - 0.3, top + 0.22, -3.0], [m + wd + 0.3, top + 0.22, -3.0], [m, apex, -3.0], C.trim, -1);
        // pediment roof (zinc)
        const ra = [m - wd - 0.35, top + 0.2], rb = [m, apex + 0.05], rc = [m + wd + 0.35, top + 0.2];
        k.quad('metal', Fx.P(ra[0], ra[1], 0.35), Fx.P(rb[0], rb[1], 0.35), Fx.P(rb[0], rb[1], -3.0), Fx.P(ra[0], ra[1], -3.0), C.zinc, [0, 1, 0]);
        k.quad('metal', Fx.P(rb[0], rb[1], 0.35), Fx.P(rc[0], rc[1], 0.35), Fx.P(rc[0], rc[1], -3.0), Fx.P(rb[0], rb[1], -3.0), C.zinc, [0, 1, 0]);
      }
    }
    if (opts.dockSide === s) info.dock = { a: f.a, b: f.b, n: f.n, L, y0, id: b.id };
    if (s === 'E') info.eastWall = { a: f.a, b: f.b, n: f.n, L };
    if (s === 'W') info.westWall = { a: f.a, b: f.b, n: f.n, L };
  }
  // roof: hipped, terracotta (orthophoto), flat top with a skylight strip
  for (const k of kits) {
    const r = hipRoof(k, ring, y0 + EAVE + 0.3, 0.45, 2.3, 6.0, C.roofTerra, 'roof');
    if (k === near) {
      // skylight lantern on the flat top
      const c = r.T.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]);
      const lf = facades(r.T).sort((p, q) => q.len - p.len)[0];
      const t = [(lf.b[0] - lf.a[0]) / lf.len, (lf.b[1] - lf.a[1]) / lf.len], n = [-t[1], t[0]];
      const hl = lf.len / 2 - 3, hw = 1.4;
      const pts = [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].map(([p, q]) => [c[0] + t[0] * p + n[0] * q, c[1] + t[1] * p + n[1] * q]);
      const y = r.yt;
      for (const f of facades(pts)) { const F = near.frame(f.a, f.b, f.n, y); F.box('metal', 0, f.len, 0, 0.6, -0.1, 0, C.zinc); }
      near.quad('glass', [pts[0][0], y + 0.9, pts[0][1]], [pts[1][0], y + 0.9, pts[1][1]], [pts[2][0], y + 0.9, pts[2][1]], [pts[3][0], y + 0.9, pts[3][1]], C.glassDark, [0, 1, 0]);
      for (const f of facades(pts)) near.quad('glass', [f.a[0], y + 0.6, f.a[1]], [f.b[0], y + 0.6, f.b[1]], [f.b[0], y + 0.9, f.b[1]], [f.a[0], y + 0.9, f.a[1]], C.glassDark, [f.n[0], 0, f.n[1]]);
    }
  }
  info.eave = y0 + EAVE + 0.3;
}

/** MAD canopy (cantilevered steel, black fascia with white MAD scripts) + loading dock along the twin's west wall. */
function buildCanopyDock(near, far, d, info, madEast = null) {
  const kits = [near, far];
  // the dock side runs from the esplanade (south end) northwards: u from the south corner
  const f = { a: d.a, b: d.b, n: d.n, len: d.L };
  const [Fn, Ff] = frames(near, far, f, d.y0);
  // u runs to the right of a viewer facing the wall (west side: right = south). Canopy covers the south 30 m.
  const L = f.len, uS = L - 1.0, uN = L - 31.0;
  const DEPTH = 3.6, YU = 4.35, YT = 5.05, DOCK = dockRange(L);
  // canopy deck (corrugated sheet underside light, top dark), slight fall towards the wall
  for (const [F, k] of [[Fn, near], [Ff, far]]) {
    k.quad('metal', F.P(uN, YU + 0.25, 0), F.P(uS, YU + 0.25, 0), F.P(uS, YU + 0.4, DEPTH), F.P(uN, YU + 0.4, DEPTH), C.steel, [0, 1, 0]);
    k.quad('metal', F.P(uN, YU + 0.2, 0), F.P(uS, YU + 0.2, 0), F.P(uS, YU + 0.35, DEPTH), F.P(uN, YU + 0.35, DEPTH), hex('#8c8f92'), [0, -1, 0]);
    // fascia with the MAD scripts (atlas), 10 m segments
    for (let u = uN; u < uS - 0.01; u += 10) {
      const ue = Math.min(uS, u + 10);
      const R = regionUV(REGION.fasciaMad), s1 = (ue - u) / 10;
      k.atlas = (p) => { const uu = (p[0] - F.a[0]) * F.t[0] + (p[2] - F.a[1]) * F.t[2]; return R(clamp01((uu - u) / 10), clamp01((p[1] - F.y0 - YU) / (YT - YU))); };
      F.rect('paint', u, ue, YU, YT, DEPTH, C.frameWhite);
      k.atlas = null;
      void s1;
    }
    F.box('metal', uN, uS, YU, YT, DEPTH - 0.12, DEPTH - 0.01, C.black);
  }
  // cast-iron consoles every 3.3 m (Port-Franc photo): diagonal strut + top bar
  for (let u = uN + 0.6; u <= uS; u += 3.3) {
    near.strut('metal', Fn.P(u, YU - 1.6, 0.02), Fn.P(u, YU + 0.2, DEPTH - 0.3), 0.09, C.steel);
    Fn.box('metal', u - 0.05, u + 0.05, YU + 0.1, YU + 0.3, 0.0, DEPTH, C.steel);
    Fn.box('metal', u - 0.06, u + 0.06, YU - 1.75, YU - 1.45, 0, 0.12, C.steel);
  }
  // loading dock: concrete platform with a steel edge, railing, steps down at the south end
  for (const [F, k] of [[Fn, near], [Ff, far]]) {
    F.box('stone', DOCK.u0, DOCK.u1, -0.4, DOCK.top, 0, DOCK.depth, C.concrete);
    if (k === near) F.box('metal', DOCK.u0, DOCK.u1, DOCK.top - 0.12, DOCK.top + 0.01, DOCK.depth - 0.02, DOCK.depth + 0.02, C.steel);
  }
  for (let i = 0; i < 5; i++) { // steps (0.2 m) going down southwards
    const top = DOCK.top - 0.2 * (i + 1);
    Fn.box('stone', DOCK.u1 + 0.32 * i, DOCK.u1 + 0.32 * (i + 1), -0.4, top, 0, 1.4, mix(C.concrete, C.plinth, 0.2));
  }
  // railing on the dock edge
  const rw = DOCK.depth - 0.06;
  near.strut('metal', Fn.P(DOCK.u0, DOCK.top + 1.0, rw), Fn.P(DOCK.u1, DOCK.top + 1.0, rw), 0.05, C.steel);
  near.strut('metal', Fn.P(DOCK.u0, DOCK.top + 0.5, rw), Fn.P(DOCK.u1, DOCK.top + 0.5, rw), 0.025, C.steel);
  for (let u = DOCK.u0; u <= DOCK.u1 + 0.01; u += 1.6) near.strut('metal', Fn.P(u, DOCK.top, rw), Fn.P(u, DOCK.top + 1.0, rw), 0.045, C.steel);
  info.canopy = { a: f.a, b: f.b, n: f.n, uN, uS, depth: DEPTH, yUnder: d.y0 + YU + 0.2 };
  // flon-1: at the esplanade end a black steel canopy spans the passage wall to wall, "MAD" scripts on its
  // south fascia (y 4.6–5.4 m), 7 m deep
  if (madEast) {
    const PW = (madEast.a[0] - f.a[0]) * f.n[0] + (madEast.a[1] - f.a[1]) * f.n[1] - 0.15;
    const ua = L - 7.5, ub = L - 0.3, ya = 4.6, yb = 5.4;
    for (const [F, k] of [[Fn, near], [Ff, far]]) {
      k.quad('metal', F.P(ua, yb, 0), F.P(ub, yb, 0), F.P(ub, yb, PW), F.P(ua, yb, PW), C.steel, [0, 1, 0]);
      k.quad('metal', F.P(ua, ya + 0.1, 0), F.P(ub, ya + 0.1, 0), F.P(ub, ya + 0.1, PW), F.P(ua, ya + 0.1, PW), hex('#3a3b3d'), [0, -1, 0]);
      const R = regionUV(REGION.fasciaMad);
      k.atlas = (p) => { const w = (p[0] - F.a[0]) * F.n[0] + (p[2] - F.a[1]) * F.n[2]; return R(clamp01(w / PW), clamp01((p[1] - F.y0 - ya) / (yb - ya))); };
      k.quad('paint', F.P(ub, ya, 0), F.P(ub, ya, PW), F.P(ub, yb, PW), F.P(ub, yb, 0), C.frameWhite, F.t);
      k.atlas = null;
      // side fascias (plain black) and beams across
      F.box('metal', ua, ub, ya, yb, PW - 0.15, PW, C.black);
      if (k === near) for (let u = ua; u < ub; u += 1.8) F.box('metal', u, u + 0.12, ya + 0.1, ya + 0.45, 0, PW, C.steel);
    }
    info.canopy2 = { a: f.a, b: f.b, n: f.n, uN: ua, uS: ub, depth: PW, yUnder: d.y0 + ya + 0.1 };
  }
  info.dockBox = { a: f.a, b: f.b, n: f.n, u0: DOCK.u0, u1: DOCK.u1 + 1.6, depth: DOCK.depth, top: d.y0 + DOCK.top };
  void kits;
}

/** Gabled glass roof on steel trusses over the passage between the twins (dark strip in the orthophoto). */
function buildTwinRoof(near, far, w792, w797, yEave, info) {
  // w792 = east wall of the west twin, w797 = west wall of the east twin; span between their planes
  const A = w792, B = w797;
  // corners: along A's wall line, then across to B
  const proj = (p, f) => { const t = [(f.b[0] - f.a[0]) / f.L, (f.b[1] - f.a[1]) / f.L]; return (p[0] - f.a[0]) * t[0] + (p[1] - f.a[1]) * t[1]; };
  const tA = [(A.b[0] - A.a[0]) / A.L, (A.b[1] - A.a[1]) / A.L];
  // overlap range along A's tangent
  const bu = [proj(B.a, A), proj(B.b, A)].sort((p, q) => p - q);
  const u0 = Math.max(0, bu[0]) + 0.3, u1 = Math.min(A.L, bu[1]) - 0.3;
  const span = Math.abs((B.a[0] - A.a[0]) * A.n[0] + (B.a[1] - A.a[1]) * A.n[1]);
  const P = (u, w, y) => [A.a[0] + tA[0] * u + A.n[0] * w, y, A.a[1] + tA[1] * u + A.n[1] * w];
  const ye = yEave - 0.4, yr = ye + 1.5;
  for (const k of [near, far]) {
    k.quad('glass', P(u0, 0, ye), P(u1, 0, ye), P(u1, span / 2, yr), P(u0, span / 2, yr), C.glassDark, [A.n[0] * -0.3, 1, A.n[1] * -0.3]);
    k.quad('glass', P(u0, span, ye), P(u1, span, ye), P(u1, span / 2, yr), P(u0, span / 2, yr), C.glassDark, [A.n[0] * 0.3, 1, A.n[1] * 0.3]);
  }
  for (let u = u0; u <= u1 + 0.01; u += (u1 - u0) / Math.round((u1 - u0) / 3.0)) {
    near.strut('metal', P(u, 0, ye - 0.05), P(u, span / 2, yr - 0.05), 0.12, C.steel);
    near.strut('metal', P(u, span, ye - 0.05), P(u, span / 2, yr - 0.05), 0.12, C.steel);
    near.strut('metal', P(u, 0, ye - 0.3), P(u, span, ye - 0.3), 0.08, C.steel);
  }
  near.strut('metal', P(u0, span / 2, yr), P(u1, span / 2, yr), 0.14, C.steel);
  info.twinRoof = { a: P(u0, 0, 0), t: tA, n: A.n, len: u1 - u0, span, yUnder: ye - 0.35 };
}

// ------------------------------------------------------------------ Pathé Flon
function buildPathe(near, far, b, y0) {
  const ring = b.rings[0];
  const H = Math.max(17.5, b.height), GF = 4.6, REC = 1.8;
  const fs = facades(ring);
  for (const f of fs) {
    const [Fn, Ff] = frames(near, far, f, y0), L = f.len;
    // glass box: channel glass in 1.25 m panels, transoms every 4.5 m (flon-1)
    const n = Math.round(L / 1.25);
    for (const [F, k] of [[Fn, near], [Ff, far]]) {
      for (let j = 0; j < 3; j++) {
        const ya = GF + j * ((H - GF) / 3), yb = GF + (j + 1) * ((H - GF) / 3);
        const c0 = mix(C.teal, C.tealTop, j / 2);
        if (k === far) { F.rect('glass', 0, L, ya, yb, 0, c0); continue; }
        for (let i = 0; i < n; i++) {
          const ua = (L * i) / n, ub = (L * (i + 1)) / n;
          const v = 0.93 + 0.12 * rnd(b.id, i, j);
          F.rect('glass', ua, ub, ya, yb, 0, mul(c0, v));
        }
      }
      // soffit of the overhang and the recessed ground floor
      k.quad('paint', F.P(0, GF, 0), F.P(L, GF, 0), F.P(L, GF, -REC), F.P(0, GF, -REC), hex('#d9d8d3'), [0, -1, 0]);
      shopOn([k], SHOP.cinema, F.y0); F.rect('glass', REC, L - REC, 0, GF - 0.6, -REC, C.shopGlass); shopOff([k]);
      F.rect('paint', REC, L - REC, GF - 0.6, GF, -REC, hex('#3a3b3d'));
    }
    // mullions / transoms (aluminium)
    for (let i = 0; i <= n; i++) { const u = (L * i) / n; Fn.box('metal', u - 0.035, u + 0.035, GF, H, 0, 0.09, C.alu); }
    for (let j = 0; j <= 3; j++) { const y = GF + j * ((H - GF) / 3); Fn.box('metal', -0.02, L + 0.02, y - 0.07, y + 0.07, 0, 0.14, C.alu); }
    // ground floor: black mullions of the recessed glazing, round columns on the façade line
    for (let u = 1.5; u < L; u += 2.4) Fn.box('metal', u - 0.04, u + 0.04, 0, GF - 0.6, -REC, -REC + 0.1, C.black);
    if (L > 6) shopDoors(Fn, REC, L - REC, 0, -REC, 2.4, 5.1);
    const nc = Math.max(2, Math.round(L / 7.5));
    for (let i = 0; i <= nc; i++) {
      const u = Math.min(L - 0.45, Math.max(0.45, (L * i) / nc));
      column(near, Fn.P(u, 0, -0.45), 0.36, y0 - 0.3, y0 + GF, hex('#a9a7a2'), 16);
      column(far, Ff.P(u, 0, -0.45), 0.36, y0 - 0.3, y0 + GF, hex('#a9a7a2'), 6);
    }
  }
  // the recess side walls at the corners are hidden by the columns; flat green roof with an aluminium coping
  flatRoof(near, far, ring, y0 + H, C.greenRoof, C.alu, 0.45, 0.35, b.roof);
}

/** Round column (smooth normals). */
function column(kit, c, r, ya, yb, col, seg) {
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
    const p = (a, y) => [c[0] + Math.cos(a) * r, y, c[2] + Math.sin(a) * r];
    const n0 = [Math.cos(a0), 0, Math.sin(a0)], n1 = [Math.cos(a1), 0, Math.sin(a1)];
    kit.tri('stone', p(a0, ya), p(a1, ya), p(a1, yb), col, null, [n0, n1, n1]);
    kit.tri('stone', p(a0, ya), p(a1, yb), p(a0, yb), col, null, [n0, n1, n0]);
  }
}

// ------------------------------------------------------------------ Flon Pépinières (lace screen)
function buildLace(near, far, b, y0, info) {
  const H = Math.max(13.8, b.height), GF = 3.9;
  for (const ring of b.rings) {
    const fs = facades(ring);
    for (const f of fs) {
      const [Fn, Ff] = frames(near, far, f, y0), L = f.len, s = side(f);
      // inner building: dark glazed ground floor, dark render with ribbon windows behind the screen
      const gw = []; for (let u = 0.4; u + 2.6 < L; u += 3.0) gw.push({ u0: u, u1: u + 2.6, y0: 0.1, y1: GF - 0.5, panes: [2, 1], frame: C.black, glass: C.shopGlass, fw: 0.08 });
      shopOn([near, far], SHOP.mixed, Fn.y0);
      punched(near, far, Fn, Ff, 0, L, -0.6, GF, gw, { col: hex('#3c3d3f'), depth: 0.35, frameMat: 'metal' });
      shopOff([near, far]);
      for (const [F, k] of [[Fn, near], [Ff, far]]) {
        F.rect('paint', 0, L, GF, H, -0.7, C.laceWall);
        for (let fl = 0; fl < 3; fl++) { const ya = GF + fl * 3.45; F.rect('glass', 0.3, L - 0.3, ya + 0.9, ya + 2.95, -0.66, C.glassDark); }
        // slab edges between screen and wall (closing the gap at the top and over the ground floor)
        k.quad('paint', F.P(0, GF, 0), F.P(L, GF, 0), F.P(L, GF, -0.7), F.P(0, GF, -0.7), hex('#5a5a5a'), [0, -1, 0]);
        // the screen: lace (alpha-tested), 3 m tiles in world uv
        // far: the web is sub-pixel → an opaque light grey of the same average
        if (k === near) F.rect('lace', 0, L, GF, H + 0.4, 0, C.lace);
        else F.rect('paint', 0, L, GF, H + 0.4, 0, mix(C.lace, C.laceWall, 0.4));
      }
      // hexagonal windows set into the screen (Esplanade du Flon-02/05)
      const nh = Math.floor(L / 7);
      for (let i = 0; i < nh; i++) {
        const u = 3 + (L - 6) * (nh === 1 ? 0.5 : i / (nh - 1)) + (rnd(b.id, f.i, i) - 0.5) * 2;
        const y = GF + 1.4 + 3.45 * Math.floor(rnd(f.i, i, b.id) * 3);
        hexWindow(near, Fn, u, y + 0.6, 1.6, 0.72);
        hexWindow(far, Ff, u, y + 0.6, 1.6, 0.72, true);
      }
      void s;
    }
    flatRoof(near, far, ring, y0 + H + 0.05, C.greenRoof, C.alu, 0.4, 0.3, b.roof);
  }
  void info;
}
function hexWindow(kit, F, u, y, rx, ry, far = false) {
  const pts = [[-rx, 0], [-rx / 2, ry], [rx / 2, ry], [rx, 0], [rx / 2, -ry], [-rx / 2, -ry]];
  for (let i = 0; i < 6; i++) {
    const p = pts[i], q = pts[(i + 1) % 6];
    F.tri('glass', [u, y, 0.08], [u + p[0], y + p[1], 0.08], [u + q[0], y + q[1], 0.08], C.glassDark);
    if (far) continue;
    // frame: band between the hexagon and a 0.12 m larger one
    const k = 1 + 0.14 / rx;
    kit.quad('paint', F.P(u + p[0], y + p[1], 0.12), F.P(u + q[0], y + q[1], 0.12), F.P(u + q[0] * k, y + q[1] * k, 0.12), F.P(u + p[0] * k, y + p[1] * k, 0.12), C.lace, F.n);
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    kit.quad('paint', F.P(u + p[0], y + p[1], 0.12), F.P(u + q[0], y + q[1], 0.12), F.P(u + q[0], y + q[1], 0.0), F.P(u + p[0], y + p[1], 0.0), C.lace, [F.t[0] * mx, my, F.t[2] * mx]);
  }
}

// ------------------------------------------------------------------ membrane cushions in a steel X lattice
function buildCushion(near, far, b, y0) {
  const ring = b.rings[0];
  const H = Math.max(16.5, b.height - 0.3), GF = 4.2;
  const fs = facades(ring);
  for (const f of fs) {
    const [Fn, Ff] = frames(near, far, f, y0), L = f.len;
    // recessed shop glazing on the ground floor
    for (const [F, k] of [[Fn, near], [Ff, far]]) {
      shopOn([k], SHOP.mixed, F.y0); F.rect('glass', 0, L, -0.3, GF - 0.3, -1.2, C.shopGlass); shopOff([k]);
      F.rect('paint', 0, L, GF - 0.3, GF, -1.2, C.steel);
      k.quad('paint', F.P(0, GF, 0), F.P(L, GF, 0), F.P(L, GF, -1.2), F.P(0, GF, -1.2), hex('#cfcfcc'), [0, -1, 0]);
    }
    for (let u = 1.2; u < L; u += 2.5) Fn.box('metal', u - 0.04, u + 0.04, -0.3, GF - 0.3, -1.2, -1.1, C.black);
    if (L > 6) shopDoors(Fn, 0, L, 0, -1.2, 2.5, 4.95);
    const m = Math.max(2, Math.round(L / 7.5)), sw = L / m;
    const bands = 3, bh = (H - GF) / bands;
    for (let j = 0; j < bands; j++) {
      const ya = GF + j * bh, yb = ya + bh;
      for (let i = 0; i < m; i++) {
        const ua = i * sw, ub = ua + sw, uc = ua + sw / 2, yc = (ya + yb) / 2;
        const tris = [
          [[ua, ya], [ub, ya], [uc, yc]], // bottom
          [[ub, ya], [ub, yb], [uc, yc]], // right
          [[ub, yb], [ua, yb], [uc, yc]], // top
          [[ua, yb], [ua, ya], [uc, yc]], // left
        ];
        tris.forEach((t, k) => {
          const glass = rnd(b.id * 7 + f.i, i * 5 + j, k) < 0.3;
          if (glass) {
            for (const F of [Fn, Ff]) F.tri('glass', [t[0][0], t[0][1], -0.15], [t[1][0], t[1][1], -0.15], [t[2][0], t[2][1], -0.15], C.glass);
            return;
          }
          // cushion: centroid pushed out, smooth-ish normals; far = flat
          const cx = (t[0][0] + t[1][0] + t[2][0]) / 3, cy = (t[0][1] + t[1][1] + t[2][1]) / 3;
          Ff.tri('paint', [t[0][0], t[0][1], -0.05], [t[1][0], t[1][1], -0.05], [t[2][0], t[2][1], -0.05], C.membrane);
          const N = Fn.n;
          const Rc = regionUV(REGION.cushion);
          near.atlas = (pp) => { const uu = (pp[0] - f.a[0]) * Fn.t[0] + (pp[2] - f.a[1]) * Fn.t[2]; return Rc(clamp01((uu - ua) / sw), clamp01((pp[1] - y0 - ya) / bh)); };
          for (let e = 0; e < 3; e++) {
            const p = t[e], q = t[(e + 1) % 3];
            const em = [(p[0] + q[0]) / 2 - cx, (p[1] + q[1]) / 2 - cy];
            const el = Math.hypot(em[0], em[1]) || 1;
            // vertex normals: centre = façade normal; edge vertices tilted towards the edge
            const tilt = (dx, dy) => { const l = Math.hypot(dx, dy) || 1; const tx = Fn.t[0] * dx / l * 0.55, tz = Fn.t[2] * dx / l * 0.55, ty = dy / l * 0.55; const v = [N[0] + tx, ty, N[2] + tz]; const vl = Math.hypot(...v); return v.map((c) => c / vl); };
            const vp = tilt(p[0] - cx, p[1] - cy), vq = tilt(q[0] - cx, q[1] - cy);
            const centreCol = C.membrane, edgeCol = mul(C.membrane, 0.82);
            near.tri('paint', Fn.P(p[0], p[1], -0.13), Fn.P(q[0], q[1], -0.13), Fn.P(cx, cy, 0.27), [edgeCol, edgeCol, centreCol], N, [vp, vq, N]);
            void em; void el;
          }
          near.atlas = null;
        });
        // steel X and band members
        const S = (A, B) => near.strut('metal', Fn.P(A[0], A[1], -0.03), Fn.P(B[0], B[1], -0.03), 0.22, C.black);
        S([ua, ya], [ub, yb]); S([ua, yb], [ub, ya]);
        for (const F of [Ff]) { F.box('metal', ua, ub, ya - 0.06, ya + 0.06, 0, 0.05, C.black); }
      }
      Fn.box('metal', -0.1, L + 0.1, ya - 0.13, ya + 0.13, -0.15, 0.15, C.black);
    }
    Fn.box('metal', -0.1, L + 0.1, H - 0.13, H + 0.35, -0.15, 0.15, C.black);
    for (let i = 0; i <= m; i++) { const u = i * sw; Fn.box('metal', u - 0.14, u + 0.14, GF - 0.1, H, -0.15, 0.15, C.black); }
    Ff.box('metal', -0.05, L + 0.05, H - 0.1, H + 0.35, 0, 0.1, C.black);
  }
  flatRoof(near, far, ring, y0 + H, hex('#7a6a55'), C.steel, 0.35, 0.3, b.roof);
}

// ------------------------------------------------------------------ pale green glass office
function buildGreenGlass(near, far, b, y0) {
  const ring = b.rings[0];
  const H = Math.max(16.8, b.height - 0.4), GF = 4.4, FL = (H - GF) / 4;
  const fs = facades(ring);
  for (const f of fs) {
    const [Fn, Ff] = frames(near, far, f, y0), L = f.len, s = side(f);
    const n = Math.round(L / 1.6);
    for (const [F, k] of [[Fn, near], [Ff, far]]) {
      // ground floor shop glazing (slightly recessed) and a dark fascia
      shopOn([k], SHOP.mixed, F.y0); F.rect('glass', 0, L, -0.3, GF - 0.5, -0.4, C.shopGlass); shopOff([k]);
      F.rect('paint', 0, L, GF - 0.5, GF, 0, hex('#2f3134'));
      k.quad('paint', F.P(0, GF - 0.5, 0), F.P(L, GF - 0.5, 0), F.P(L, GF - 0.5, -0.4), F.P(0, GF - 0.5, -0.4), hex('#2f3134'), [0, -1, 0]);
      for (let fl = 0; fl < 4; fl++) {
        const ya = GF + fl * FL;
        if (k === far) { F.rect('glass', 0, L, ya, ya + FL, 0, C.celadon); continue; }
        for (let i = 0; i < n; i++) {
          const ua = (L * i) / n, ub = (L * (i + 1)) / n;
          const v = 0.95 + 0.08 * rnd(b.id, i, fl);
          F.rect('glass', ua, ub, ya + 0.55, ya + FL, 0, mul(C.celadon, v));
          F.rect('glass', ua, ub, ya, ya + 0.55, 0, C.celadonDark);
        }
      }
    }
    for (let i = 0; i <= n; i++) { const u = (L * i) / n; Fn.box('metal', u - 0.03, u + 0.03, GF, H, 0, 0.08, C.alu); }
    for (let fl = 0; fl <= 4; fl++) { const y = GF + fl * FL; Fn.box('metal', -0.02, L + 0.02, y - 0.04, y + 0.04, 0, 0.08, C.alu); }
    for (let u = 1.6; u < L; u += 3.2) Fn.box('metal', u - 0.04, u + 0.04, -0.3, GF - 0.5, -0.4, -0.3, C.black);
    if (L > 6) shopDoors(Fn, 0, L, 0, -0.4, 3.2, 6.4);
    // vertical "QUARTIER DU FLON" lettering near the east end of the esplanade façade (Esplanade du Flon-03)
    if (s === 'S') {
      const u = L - 1.6;
      const R = regionUV(REGION.quartier);
      for (const k of [near, far]) {
        // rotated mapping: the atlas strip's s runs up the façade
        k.atlas = (p) => { const y = p[1] - y0; const uu = (p[0] - f.a[0]) * Fn.t[0] + (p[2] - f.a[1]) * Fn.t[2]; return R(clamp01((y - (GF + 1.0)) / 9.0), clamp01((u + 0.45 - uu) / 0.9)); };
        k.frame(f.a, f.b, f.n, y0).rect('paint', u - 0.45, u + 0.45, GF + 1.0, GF + 10.0, 0.1, C.frameWhite);
        k.atlas = null;
      }
    }
  }
  flatRoof(near, far, ring, y0 + H, C.gravel, C.alu, 0.5, 0.3, b.roof);
}

// ------------------------------------------------------------------ entry
/**
 * data: parsed flon.json; groundAt(x, z) → terrain height.
 * → { near: Kit, far: Kit, ids: [...], info, ceilings: [{poly:[[x,z]...], y}], bbox }
 */
// ------------------------------------------------------------------ Tour Bel-Air / Bel-Air Métropole (block 742, partial)
// Warm limestone ashlar (the 'ashlar' material: a drawn course pattern on world metres), punched windows with stone
// architraves, sill shelves, small iron railings and roller blinds; shop fronts in a travertine band on every street;
// stepped attic floors behind railings; the tower's cornice, five-bay belvedere and penthouse; the "BEL+AIR" portico.
const BA = {
  stone: hex('#cbc0a2'), band: hex('#b9ac8c'), shop: hex('#a38a64'), shopGlass: hex('#55606a'), frame: hex('#ecebe6'), blind: hex('#cfccc3'),
  rail: hex('#2c2d2f'), terrace: hex('#a49b8a'), roof: hex('#8f897c'), dark: hex('#24272a'),
};

/** (s, t) of the Bel-Air frame → plan [x, z] and back. */
export function belairFrame(d) {
  const [ox, oz] = d.frame.o, [ex, ez] = d.frame.e;
  return {
    xz: (s, t) => [ox + s * ex + t * ez, oz + s * ez - t * ex],
    st: (x, z) => [(x - ox) * ex + (z - oz) * ez, (x - ox) * ez - (z - oz) * ex],
  };
}
const inPoly = (poly, x, z) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};

function belairWindow(near, far, Fn, Ff, h, tower) {
  const d = -0.28;
  Fn.reveal('ashlar', h, 0.28, BA.stone);
  Fn.rect('glass', h.u0, h.u1, h.y0, h.y1, d + 0.04, C.glass);
  Ff.rect('glass', h.u0, h.u1, h.y0, h.y1, 0.02, mul(C.glass, 0.85));
  // roller blind (pale), drawn down a random part of the window
  const k = h.blind;
  if (k > 0.08) Fn.rect('paint', h.u0, h.u1, h.y1 - (h.y1 - h.y0) * k, h.y1, d + 0.07, BA.blind);
  if (k > 0.08) Ff.rect('paint', h.u0, h.u1, h.y1 - (h.y1 - h.y0) * k, h.y1, 0.025, BA.blind);
  const fw = 0.06;
  Fn.box('paint', h.u0, h.u1, h.y0, h.y0 + fw, d + 0.02, d + 0.1, BA.frame);
  Fn.box('paint', h.u0, h.u0 + fw, h.y0, h.y1, d + 0.02, d + 0.1, BA.frame);
  Fn.box('paint', h.u1 - fw, h.u1, h.y0, h.y1, d + 0.02, d + 0.1, BA.frame);
  const um = (h.u0 + h.u1) / 2;
  Fn.box('paint', um - 0.03, um + 0.03, h.y0, h.y1, d + 0.04, d + 0.09, BA.frame);
  // stone architrave + sill shelf + iron railing
  const s = tower ? 0.15 : 0.13;
  Fn.box('ashlar', h.u0 - s, h.u0, h.y0, h.y1 + s, 0, 0.05, BA.band);
  Fn.box('ashlar', h.u1, h.u1 + s, h.y0, h.y1 + s, 0, 0.05, BA.band);
  Fn.box('ashlar', h.u0, h.u1, h.y1, h.y1 + s, 0, 0.05, BA.band);
  Fn.box('ashlar', h.u0 - s - 0.12, h.u1 + s + 0.12, h.y0 - 0.12, h.y0, -0.02, 0.12, BA.band);
  Fn.box('metal', h.u0 + 0.02, h.u1 - 0.02, h.y0 + 0.34, h.y0 + 0.38, d + 0.12, d + 0.16, BA.rail);
  Fn.box('metal', h.u0 + 0.02, h.u1 - 0.02, h.y0 + 0.04, h.y0 + 0.08, d + 0.12, d + 0.16, BA.rail);
  for (let u = h.u0 + 0.12; u < h.u1 - 0.05; u += 0.24) Fn.box('metal', u - 0.01, u + 0.01, h.y0 + 0.08, h.y0 + 0.34, d + 0.13, d + 0.15, BA.rail);
}

/** railing along a frame from u0 to u1 at local height y (terrace edges) */
function belairRail(F, u0, u1, y, w) {
  if (u1 - u0 < 0.3) return;
  F.box('metal', u0, u1, y + 1.0, y + 1.05, w - 0.05, w, BA.rail);
  F.box('metal', u0, u1, y + 0.5, y + 0.53, w - 0.04, w - 0.01, BA.rail);
  for (let u = u0; u <= u1 + 1e-6; u += 1.5) F.box('metal', u - 0.025, u + 0.025, y, y + 1.0, w - 0.05, w, BA.rail);
}

function buildBelair(near, far, d, groundAt, info, only = null) {
  const { xz, st } = belairFrame(d);
  const { l0, fh } = d.floors;
  const prisms = d.prisms.map((p) => ({ ...p, base: p.base ?? null, xz: p.st.map((q) => xz(q[0], q[1])) }));
  const covered = (s, t, y, self) => prisms.some((p) => p !== self && y < p.top && (p.base === null || y > p.base) && inPoly(p.st, s, t));
  const floorAbove = (y) => l0 + fh * Math.ceil((y - l0) / fh - 1e-6);
  const counts = (info.counts ??= { windows: 0, shops: 0 });
  for (const p of prisms) {
    if (only && !only.includes(p.k)) continue;
    const fs = facades(p.xz);
    for (const f of fs) {
      const [Fn0] = [near.frame(f.a, f.b, f.n, 0)];
      const at = (u, w = 0.3) => { const q = Fn0.P(u, 0, w); return [q[0], q[2]]; };
      let gmin = Infinity;
      for (let k = 0; k <= 8; k++) { const q = at((f.len * k) / 8, 0); gmin = Math.min(gmin, groundAt(q[0], q[1])); }
      const y0 = p.base ?? gmin - 0.6;
      const Fn = near.frame(f.a, f.b, f.n, y0), Ff = far.frame(f.a, f.b, f.n, y0);
      const L = f.len, topL = p.top - y0;
      const mid = st(...at(L / 2));
      const exposed = (u, y) => { const q = at(u); const [s, t] = st(q[0], q[1]); return !covered(s, t, y, p) && y > groundAt(q[0], q[1]) + 0.2; };
      // fully hidden face (inside another prism up to its top)? skip
      let any = false;
      for (let k = 0; k <= 6 && !any; k++) for (let j = 1; j <= 6 && !any; j++) any = exposed((L * k) / 6, y0 + (topL * j) / 7);
      if (!any) continue;
      const blank = p.win === 'none' || mid[0] < d.blank.sMax || (p.blindWest && mid[0] < -81);
      const isTower = !!p.tower;
      const holes = [], wins = [], shops = [];
      if (!blank) {
        const nb = isTower ? 3 : Math.max(1, Math.round(L / 3.3));
        for (let i = 0; i < nb; i++) {
          const u = (L * (i + 0.5)) / nb;
          const qg = at(u, 0.3), g = groundAt(qg[0], qg[1]);
          const shopTop = p.base === null ? floorAbove(g + 3.9) : -Infinity;
          // shop front where the bay meets the street
          if (p.base === null && exposed(u, g + 2) && p.win !== 'hall') {
            const hw = Math.min(1.35, L / nb / 2 - 0.35);
            const h = { u0: u - hw, u1: u + hw, y0: g + 0.3 - y0, y1: shopTop - 0.6 - y0, shop: true };
            if (h.y1 - h.y0 > 2) { holes.push(h); shops.push(h); }
          }
          const ww = isTower ? 0.74 : 0.68, wh = p.win === 'hall' ? 3.6 : 1.7;
          for (let y = floorAbove(Math.max(shopTop, y0 + 0.5)); y + 0.85 + wh < p.top - 0.55; y += p.win === 'hall' ? 2 * fh : fh) {
            if (!exposed(u, y + 0.9) || !exposed(u, y + 0.85 + wh)) continue;
            const h = { u0: u - ww, u1: u + ww, y0: y + 0.85 - y0, y1: y + 0.85 + wh - y0, blind: rnd(p.k.length, i, Math.round(y)) * 0.9 };
            holes.push(h); wins.push(h);
          }
        }
        // passage through the north wing
        if (d.passage && p.k === 'north') {
          // the slit runs slanted through the wing: north mouth s0..s1, courtyard mouth d.passage.south
          const [ps0, ps1] = mid[1] < 36 ? d.passage.south : [d.passage.s0, d.passage.s1];
          const a = st(...at(0, 0)), b = st(...at(L, 0));
          const ua = ((ps0 - a[0]) / (b[0] - a[0])) * L, ub = ((ps1 - a[0]) / (b[0] - a[0])) * L;
          if (Number.isFinite(ua) && Math.min(ua, ub) > 0 && Math.max(ua, ub) < L) {
            const q = at((ua + ub) / 2, 0.3), g = groundAt(q[0], q[1]);
            const h = { u0: Math.min(ua, ub), u1: Math.max(ua, ub), y0: g - 0.3 - y0, y1: g + d.passage.h - y0 };
            for (let i = holes.length - 1; i >= 0; i--) if (holes[i].u1 > h.u0 - 0.2 && holes[i].u0 < h.u1 + 0.2 && holes[i].y0 < h.y1 + 0.3) holes.splice(i, 1);
            for (let i = wins.length - 1; i >= 0; i--) if (!holes.includes(wins[i])) wins.splice(i, 1);
            for (let i = shops.length - 1; i >= 0; i--) if (!holes.includes(shops[i])) shops.splice(i, 1);
            holes.push(h);
            Fn.reveal('ashlar', h, 6, BA.stone);
            Fn.rect('paint', h.u0, h.u1, h.y0, h.y1, -6, BA.dark);
            Ff.rect('paint', h.u0, h.u1, h.y0, h.y1, 0.02, BA.dark);
          }
        }
      }
      const wallTop = p.blindWest && mid[0] < -81 ? p.blindWest - y0 : topL;
      Fn.wall('ashlar', 0, L, 0, wallTop, holes, BA.stone);
      Ff.rect('ashlar', 0, L, 0, wallTop, 0, BA.stone);
      for (const h of wins) { belairWindow(near, far, Fn, Ff, h, isTower); counts.windows++; }
      for (const h of shops) {
        counts.shops++;
        Fn.reveal('stone', h, 0.35, BA.shop);
        Fn.rect('glass', h.u0, h.u1, h.y0, h.y1, -0.3, BA.shopGlass);
        Ff.rect('glass', h.u0, h.u1, h.y0, h.y1, 0.02, BA.shopGlass);
        Fn.box('metal', h.u0, h.u1, h.y1 - 0.08, h.y1, -0.3, -0.22, C.steel);
        Fn.box('metal', (h.u0 + h.u1) / 2 - 0.04, (h.u0 + h.u1) / 2 + 0.04, h.y0, h.y1, -0.3, -0.22, C.steel);
        // travertine surround and the thin canopy slab above
        Fn.box('stone', h.u0 - 0.35, h.u0, h.y0 - 0.3, h.y1 + 0.6, 0, 0.08, BA.shop);
        Fn.box('stone', h.u1, h.u1 + 0.35, h.y0 - 0.3, h.y1 + 0.6, 0, 0.08, BA.shop);
        Fn.box('stone', h.u0 - 0.35, h.u1 + 0.35, h.y1, h.y1 + 0.6, 0, 0.08, BA.shop);
        Fn.box('ashlar', h.u0 - 0.45, h.u1 + 0.45, h.y1 + 0.6, h.y1 + 0.75, 0, 0.7, BA.band);
        Ff.box('ashlar', h.u0 - 0.45, h.u1 + 0.45, h.y1 + 0.6, h.y1 + 0.75, 0, 0.6, BA.band);
      }
      // cornice (projecting band at the top) and terrace railings where the roof is open
      if (p.cornice || isTower) {
        const dep = isTower ? 0.55 : 0.38;
        Fn.box('ashlar', -dep, L + dep, topL - 0.5, topL, 0, dep, BA.band);
        Fn.box('ashlar', -dep * 0.4, L + dep * 0.4, topL - 0.72, topL - 0.5, 0, dep * 0.45, BA.band);
        Ff.box('ashlar', 0, L, topL - 0.5, topL, 0, dep, BA.band);
      }
      if (p.rail) {
        let u0 = null;
        for (let u = 0; u <= L + 1e-6; u += 0.5) {
          const q = Fn0.P(Math.min(u, L), 0, -0.4), [s, t] = st(q[0], q[2]);
          const open = !covered(s, t, p.top + 0.5, p);
          if (open && u0 === null) u0 = u;
          if ((!open || u + 0.5 > L + 1e-6) && u0 !== null) { belairRail(Fn, u0, Math.min(u, L), topL, -0.15); u0 = null; }
        }
      }
      // the portico on the tower front: square stone pillars and the lettered lintel
      if (isTower && d.portico && Math.abs(mid[0] - 0.85) < 0.5) {
        const P = d.portico, t0 = st(...at(0, 0))[1], dir = st(...at(L, 0))[1] > t0 ? 1 : -1;
        const uOf = (t) => (t - t0) * dir;
        const ua = Math.min(uOf(P.t0), uOf(P.t1)), ub = Math.max(uOf(P.t0), uOf(P.t1));
        const [la, lb] = [P.lintel[0] - y0, P.lintel[1] - y0];
        for (let i = 0; i < P.n; i++) {
          const u = ua + 0.4 + ((ub - ua - 0.8) * i) / (P.n - 1);
          Fn.box('ashlar', u - 0.38, u + 0.38, 0, la, 0, P.depth, BA.stone);
          Ff.box('ashlar', u - 0.38, u + 0.38, 0, la, 0, P.depth, BA.stone);
        }
        Fn.box('ashlar', ua, ub, la, lb, 0, P.depth - 0.02, BA.stone);
        Ff.box('ashlar', ua, ub, la, lb, 0, P.depth - 0.02, BA.stone);
        const R = regionUV(REGION.belair);
        for (const k of [near, far]) {
          const F = k === near ? Fn : Ff;
          k.atlas = (q) => { const u = (q[0] - F.a[0]) * F.t[0] + (q[2] - F.a[1]) * F.t[2]; return R(clamp01((u - ua) / (ub - ua)), clamp01((q[1] - y0 - la) / (lb - la))); };
          F.rect('paint', ua, ub, la, lb, P.depth, C.WK);
          k.atlas = null;
        }
        info.portico = { ua, ub, depth: P.depth };
      }
    }
    // roofs
    const roofCol = p.rail ? BA.terrace : BA.roof;
    for (const k of [near, far]) k.flat('gravel', p.xz, p.top + 0.02, roofCol, 1);
    if (p.tower) buildBelairTop(near, far, p);
  }
}

/** Tower top: belvedere (five openings per face between stone piers), cornice, set-back penthouse and roof slab. */
function buildBelairTop(near, far, p) {
  const inset = (ring, dd) => {
    const cx = ring.reduce((s, q) => s + q[0], 0) / ring.length, cz = ring.reduce((s, q) => s + q[1], 0) / ring.length;
    // rectangles only: move each corner towards the centre along both edges
    return ring.map((q, i) => {
      const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length];
      const ua = [a[0] - q[0], a[1] - q[1]], ub = [b[0] - q[0], b[1] - q[1]];
      const la = Math.hypot(...ua), lb = Math.hypot(...ub);
      void cx; void cz;
      return [q[0] + (ua[0] / la + ub[0] / lb) * dd, q[1] + (ua[1] / la + ub[1] / lb) * dd];
    });
  };
  const y1 = p.top, y2 = y1 + 3.7, y3 = y2 + 1.5;
  const belv = inset(p.xz, 0.3), pent = inset(p.xz, 1.3);
  for (const f of facades(belv)) {
    const Fn = near.frame(f.a, f.b, f.n, y1), Ff = far.frame(f.a, f.b, f.n, y1), L = f.len;
    const n = 5, pier = 0.55, holes = [];
    for (let i = 0; i < n; i++) {
      const u0 = pier + ((L - pier) * i) / n, u1 = pier + ((L - pier) * (i + 1)) / n - pier;
      holes.push({ u0, u1, y0: 0.35, y1: 2.9 });
    }
    Fn.wall('ashlar', 0, L, 0, y2 - y1, holes, BA.stone);
    Ff.rect('ashlar', 0, L, 0, y2 - y1, 0, BA.stone);
    for (const h of holes) {
      Fn.reveal('ashlar', h, 0.35, BA.stone);
      Fn.rect('paint', h.u0, h.u1, h.y0, h.y1, -0.3, BA.blind); // the belvedere's blinds are down in every photo
      Fn.rect('glass', h.u0, h.u1, h.y0, h.y0 + 0.5, -0.28, C.glass);
      Ff.rect('paint', h.u0, h.u1, h.y0, h.y1, 0.02, mul(BA.blind, 0.9));
      for (let y = h.y0 + 0.2; y < h.y1; y += 0.25) Fn.box('paint', h.u0, h.u1, y - 0.01, y + 0.01, -0.3, -0.27, mul(BA.blind, 0.8));
    }
    Fn.box('ashlar', -0.35, L + 0.35, y2 - y1 - 0.45, y2 - y1, 0, 0.35, BA.band);
    Ff.box('ashlar', 0, L, y2 - y1 - 0.45, y2 - y1, 0, 0.35, BA.band);
  }
  for (const k of [near, far]) k.flat('gravel', belv, y2 + 0.02, BA.terrace, 1);
  for (const f of facades(pent)) {
    const Fn = near.frame(f.a, f.b, f.n, y2), Ff = far.frame(f.a, f.b, f.n, y2), L = f.len;
    const holes = [{ u0: 1.0, u1: L - 1.0, y0: 0.2, y1: 1.1 }];
    Fn.wall('ashlar', 0, L, 0, y3 - y2, holes, BA.stone);
    Fn.rect('glass', 1.0, L - 1.0, 0.2, 1.1, -0.15, C.glassDark);
    Ff.rect('ashlar', 0, L, 0, y3 - y2, 0, BA.stone);
    Fn.box('ashlar', -0.3, L + 0.3, y3 - y2 - 0.22, y3 - y2, 0, 0.3, BA.band);
    Ff.box('ashlar', 0, L, y3 - y2 - 0.22, y3 - y2, 0, 0.3, BA.band);
    belairRail(near.frame(f.a, f.b, f.n, y2), -0.6, L + 0.6, 0, 1.1);
  }
  for (const k of [near, far]) k.flat('gravel', pent, y3 + 0.02, BA.roof, 1);
}

// ------------------------------------------------------------------ Terrasse Jean-Monnet (roof of building 800, visual only)
const TJ = {
  paving: hex('#a98774'), upstand: hex('#b5b0a6'), rail: hex('#3a3c3e'), soil: hex('#4b3c2c'), parasol: hex('#c4c7c9'),
  green: [hex('#4f6b34'), hex('#62803d'), hex('#7a8c4a'), hex('#3f5a2c')], wood: hex('#8a6440'),
};
/** Plane height of the roof triangle containing (x, z), else null. */
function terraceY(tris, x, z) {
  for (const t of tris) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = t;
    const d = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(d) < 1e-9) continue;
    const s = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / d, r = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / d;
    if (s >= 0 && r >= 0 && s + r <= 1) return ay + s * (by - ay) + r * (cy - ay);
  }
  return null;
}
function polyAt(pts, f) { // point at arc fraction f along a polyline
  const L = []; let tot = 0;
  for (let i = 0; i + 1 < pts.length; i++) { const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); L.push(l); tot += l; }
  let d = f * tot;
  for (let i = 0; i < L.length; i++) { if (d <= L[i] || i === L.length - 1) { const k = Math.min(1, d / L[i]); return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k]; } d -= L[i]; }
  return pts[pts.length - 1];
}

/**
 * Shared geometry of the drawn deck, the collider and the railing (one source, so they match): the OSM area outline
 * (the terrace ways run on it) widened by OUT metres, sampled as K chords across the deck. Flat at the roof's top
 * + 0.1. Gaps in the railing where other ways join the outline (stairs, lift, crossing footway).
 */
const TERR = { OUT: 1.0, K: 90, GAP: 2.6 };
export function terraceGeom(d) {
  const deck = Math.max(...d.tris.flatMap((t) => [t[1], t[4], t[7]])) + 0.1;
  const S = [], N = [];
  for (let i = 0; i <= TERR.K; i++) {
    const f = i / TERR.K, s = polyAt(d.south, f), n = polyAt(d.north, f);
    // offset along each edge's own normal (away from the other edge), so spikes in the outline keep their margin
    const off = (P, p, q) => {
      const a = polyAt(P, Math.max(0, f - 0.006)), b = polyAt(P, Math.min(1, f + 0.006)), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      let nn = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L];
      if ((q[0] - p[0]) * nn[0] + (q[1] - p[1]) * nn[1] > 0) nn = [-nn[0], -nn[1]];
      return [p[0] + nn[0] * TERR.OUT, p[1] + nn[1] * TERR.OUT];
    };
    S.push(off(d.south, s, n)); N.push(off(d.north, n, s));
  }
  // push the two end chords outwards along the deck
  for (const [i, j] of [[0, 1], [TERR.K, TERR.K - 1]]) {
    const ci = [(S[i][0] + N[i][0]) / 2, (S[i][1] + N[i][1]) / 2], cj = [(S[j][0] + N[j][0]) / 2, (S[j][1] + N[j][1]) / 2];
    const L = Math.hypot(ci[0] - cj[0], ci[1] - cj[1]), t = [(ci[0] - cj[0]) / L, (ci[1] - cj[1]) / L];
    for (const P of [S, N]) P[i] = [P[i][0] + t[0] * TERR.OUT, P[i][1] + t[1] * TERR.OUT];
  }
  // outline edges, counter-clockwise-agnostic: south side, east end, north side (reversed), west end
  const ring = [...S, ...N.slice().reverse()];
  const joins = d.joins || [];
  const edges = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 0.05) continue;
    let n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L];
    // outward: away from the chord's other end (local, robust on the banana's concave side)
    const K = TERR.K, ci = i < K ? i : i === K ? K - 1 : i === 2 * K + 1 ? 1 : Math.max(0, Math.min(K - 1, 2 * K - i));
    const ref = [(S[ci][0] + N[ci][0] + S[ci + 1][0] + N[ci + 1][0]) / 4, (S[ci][1] + N[ci][1] + S[ci + 1][1] + N[ci + 1][1]) / 4];
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if ((ref[0] - m[0]) * n[0] + (ref[1] - m[1]) * n[1] > 0) n = [-n[0], -n[1]];
    // railing pieces between the gaps (the joins projected on this edge)
    const t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    const cuts = [];
    for (const j of joins) {
      const u = (j[0] - a[0]) * t[0] + (j[1] - a[1]) * t[1], w = Math.abs((j[0] - a[0]) * n[0] + (j[1] - a[1]) * n[1]);
      if (w < TERR.OUT + 1.5 && u > -TERR.GAP && u < L + TERR.GAP) cuts.push([u - TERR.GAP, u + TERR.GAP]);
    }
    let runs = [[0, L]];
    for (const [c0, c1] of cuts) runs = runs.flatMap(([r0, r1]) => [[r0, Math.min(r1, c0)], [Math.max(r0, c1), r1]]).filter(([r0, r1]) => r1 - r0 > 0.2);
    edges.push({ a, b, n, L, runs });
  }
  return { deck, S, N, edges };
}

/** Is plan point q within r m of one of the passage polylines ([[x0, z0, x1, z1, ...], ...])? */
function nearPassage(q, P, r) {
  for (const w of P || []) for (let k = 0; k + 3 < w.length; k += 2) {
    const dx = w[k + 2] - w[k], dz = w[k + 3] - w[k + 1], L2 = dx * dx + dz * dz || 1e-9;
    const t = Math.max(0, Math.min(1, ((q[0] - w[k]) * dx + (q[1] - w[k + 1]) * dz) / L2));
    if (Math.hypot(q[0] - w[k] - t * dx, q[1] - w[k + 1] - t * dz) < r) return true;
  }
  return false;
}

/** Walkable deck pieces (chords across the deck, each as wide as the gap to its neighbours), railing walls and the
 * building volume under the deck (riders at street level stay out of the "Banane"). Node-safe, for colliders.js. */
export function terraceColliders(d, groundAt) {
  const g = terraceGeom(d), { S, N, deck } = g, decks = [], walls = [];
  for (let i = 0; i <= TERR.K; i++) {
    const sp = (P) => Math.max(i > 0 ? Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) : 0, i < TERR.K ? Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]) : 0);
    decks.push({ a: { x: S[i][0], y: deck, z: S[i][1] }, b: { x: N[i][0], y: deck, z: N[i][1] }, width: Math.max(sp(S), sp(N)) * 1.1 + 0.1 });
  }
  for (const e of g.edges) {
    const t = [(e.b[0] - e.a[0]) / e.L, (e.b[1] - e.a[1]) / e.L];
    for (const [u0, u1] of e.runs) {
      const p = (u) => [e.a[0] + t[0] * u - e.n[0] * 0.15, e.a[1] + t[1] * u - e.n[1] * 0.15];
      // open (collision only) where the covered ramp passes under the deck edge with < 2 m headroom, so riders
      // on the ramp don't hit the railing above their heads
      const n = Math.max(1, Math.ceil((u1 - u0) / 0.25)), at = (k) => u0 + ((u1 - u0) * k) / n;
      let start = null;
      for (let k = 0; k <= n; k++) {
        const solid = !nearPassage(p(at(k)), d.passages, 1.4);
        if (solid && start === null) start = k;
        if ((!solid || k === n) && start !== null) { const end = solid ? k : k - 1; if (end > start) walls.push({ a: p(at(start)), b: p(at(end)), yMin: deck - 0.3, yMax: deck + 1.1 }); start = null; }
      }
    }
  }
  // the building under the deck: the OSM outline pulled IN m in (clear of the ramp 363725083 and its connector
  // 992455337, which hug the outline under the deck overhang), from below the street to 0.6 m under the paving
  const IN = 1.5, ring = [];
  for (let i = 0; i <= TERR.K; i += 3) { const s = polyAt(d.south, i / TERR.K), n = polyAt(d.north, i / TERR.K), L = Math.hypot(n[0] - s[0], n[1] - s[1]); ring.push([s[0] + ((n[0] - s[0]) / L) * IN, s[1] + ((n[1] - s[1]) / L) * IN]); }
  for (let i = TERR.K; i >= 0; i -= 3) { const s = polyAt(d.south, i / TERR.K), n = polyAt(d.north, i / TERR.K), L = Math.hypot(n[0] - s[0], n[1] - s[1]); ring.push([n[0] - ((n[0] - s[0]) / L) * IN, n[1] - ((n[1] - s[1]) / L) * IN]); }
  const yMin = Math.min(...ring.map((p) => groundAt(p[0], p[1]))) - 1;
  // as walls, open within CLR m of the passage ways (the covered ramp through the building and its connector)
  const blockWalls = [], P = d.passages || [], CLR = 1.4, STEP = 0.25;
  const near = (x, z) => P.some((w) => {
    for (let k = 0; k + 3 < w.length; k += 2) {
      const dx = w[k + 2] - w[k], dz = w[k + 3] - w[k + 1], L2 = dx * dx + dz * dz || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - w[k]) * dx + (z - w[k + 1]) * dz) / L2));
      if (Math.hypot(x - w[k] - t * dx, z - w[k + 1] - t * dz) < CLR) return true;
    }
    return false;
  });
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-6) continue;
    const n = Math.max(1, Math.ceil(L / STEP)), at = (k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
    let start = null;
    for (let k = 0; k <= n; k++) {
      const solid = !near(...at(k));
      if (solid && start === null) start = k;
      if ((!solid || k === n) && start !== null) { const end = solid ? k : k - 1; if (end > start) blockWalls.push({ a: at(start), b: at(end), yMin, yMax: deck - 0.6 }); start = null; }
    }
  }
  return { deck, decks, walls, block: { ring, yMin, yMax: deck - 0.6, walls: blockWalls } };
}

function buildTerrace(near, far, d, groundAt) {
  const g = terraceGeom(d), { S, N, deck } = g, K = TERR.K;
  // paving (warm reddish slabs, Terrasse Jean-Monnet photos) as a strip of quads between the two long edges
  for (let i = 0; i < K; i++) {
    const q = [S[i], S[i + 1], N[i + 1], N[i]].map((p) => [p[0], deck, p[1]]);
    for (const k of [near, far]) k.quad('ashlar', q[0], q[1], q[2], q[3], TJ.paving, [0, 1, 0]);
  }
  // edges: stone fascia under the overhang (down to the street where the old roof is lower), upstand + railing
  let len = 0;
  for (const e of g.edges) {
    const Fn = near.frame(e.a, e.b, e.n, deck), Ff = far.frame(e.a, e.b, e.n, deck), L = e.L;
    const m = [(e.a[0] + e.b[0]) / 2 - e.n[0] * 2.5, (e.a[1] + e.b[1]) / 2 - e.n[1] * 2.5];
    const under = terraceY(d.tris, m[0], m[1]);
    const yb = under !== null && under < deck - 2 ? groundAt(m[0], m[1]) - 0.5 - deck : -0.75;
    Fn.box('ashlar', 0, L, yb, -0.02, -TERR.OUT - 0.2, 0, TJ.upstand);
    Ff.rect('ashlar', 0, L, yb, 0, 0, TJ.upstand);
    for (const [u0, u1] of e.runs) {
      len += u1 - u0;
      Fn.box('ashlar', u0, u1, -0.02, 0.45, -0.3, 0, TJ.upstand, true);
      Ff.box('ashlar', u0, u1, -0.02, 0.45, -0.3, 0, TJ.upstand);
      Fn.box('metal', u0, u1, 1.02, 1.07, -0.2, -0.12, TJ.rail);
      Fn.box('metal', u0, u1, 0.75, 0.78, -0.18, -0.15, TJ.rail);
      const np = Math.max(1, Math.round((u1 - u0) / 1.6));
      for (let i = 0; i <= np; i++) { const u = Math.min(u1 - 0.03, Math.max(u0 + 0.03, u0 + ((u1 - u0) * i) / np)); Fn.box('metal', u - 0.025, u + 0.025, 0.45, 1.02, -0.18, -0.14, TJ.rail); }
    }
  }
  // timber-decked planter islands with grasses and a bench each side, a metal parasol on every other one
  let planters = 0;
  const NP = 14;
  for (let i = 1; i < NP; i++) {
    const f = i / NP, s = polyAt(d.south, f), nn = polyAt(d.north, f);
    const p = [(s[0] + nn[0]) / 2, (s[1] + nn[1]) / 2];
    const q0 = polyAt(d.south, f - 0.01), q1 = polyAt(d.south, f + 0.01);
    const tl = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]) || 1, t = [(q1[0] - q0[0]) / tl, (q1[1] - q0[1]) / tl], n = [-t[1], t[0]];
    if (Math.hypot(nn[0] - s[0], nn[1] - s[1]) < 9) continue; // narrow ends: keep the way clear
    planters++;
    const y0 = deck;
    const ends = [[p[0] - t[0] * 1.9 - n[0] * 0.8, p[1] - t[1] * 1.9 - n[1] * 0.8], [p[0] + t[0] * 1.9 - n[0] * 0.8, p[1] + t[1] * 1.9 - n[1] * 0.8]];
    const F = near.frame(ends[0], ends[1], [-n[0], -n[1]], y0), Ff = far.frame(ends[0], ends[1], [-n[0], -n[1]], y0);
    F.box('paint', 0, 3.8, 0, 0.5, 0, 1.6, TJ.wood, true);
    for (let k = 1; k < 8; k++) F.box('paint', (3.8 * k) / 8 - 0.008, (3.8 * k) / 8 + 0.008, 0.02, 0.5, 1.6, 1.605, mul(TJ.wood, 0.7));
    near.flat('gravel', [F.P(0.1, 0, 0.1), F.P(3.7, 0, 0.1), F.P(3.7, 0, 1.5), F.P(0.1, 0, 1.5)].map((q) => [q[0], q[2]]), y0 + 0.47, TJ.soil, 1);
    Ff.box('paint', 0, 3.8, 0, 0.5, 0, 1.6, TJ.wood);
    for (let j = 0; j < 5; j++) {
      const u = 0.4 + j * 0.75 + rnd(i, j) * 0.15, h = 0.3 + rnd(i, j, 1) * 0.5, w = 0.25 + rnd(i, j, 2) * 0.9;
      F.box('paint', u - 0.3, u + 0.3, 0.47, 0.47 + h, w - 0.2, w + 0.3, TJ.green[(i + j) % 4]);
    }
    for (const side of [-1, 1]) {
      const wa = side < 0 ? -0.9 : 2.5, wb = wa + 0.45;
      F.box('paint', 0.6, 3.2, 0.42, 0.47, wa, wb, TJ.wood);
      F.box('paint', 0.6, 3.2, 0.47, 0.85, side < 0 ? wa : wb - 0.06, side < 0 ? wa + 0.06 : wb, TJ.wood);
      for (const u of [0.8, 3.0]) F.box('metal', u - 0.04, u + 0.04, 0, 0.42, wa + 0.05, wb - 0.05, TJ.rail);
    }
    if (i % 2) { // parasol: steel mast and a flat octagonal canopy
      const c = F.P(1.9, 0, 0.8);
      near.beam('metal', [c[0] - 0.04, c[2]], [c[0] + 0.04, c[2]], 0.08, y0 + 0.47, y0 + 2.7, TJ.rail);
      const oct = Array.from({ length: 8 }, (_, k) => [c[0] + Math.cos((k * Math.PI) / 4) * 1.7, c[2] + Math.sin((k * Math.PI) / 4) * 1.7]);
      near.flat('metal', oct, y0 + 2.7, TJ.parasol, 1); near.flat('metal', oct, y0 + 2.68, TJ.parasol, -1);
      far.flat('metal', oct, y0 + 2.7, TJ.parasol, 1);
    }
  }
  return { parapetM: Math.round(len), planters };
}

// ------------------------------------------------------------------ Interface Flon (Tschumi, 2001): footprint 901
const IF = { mesh: hex('#8d9296'), joint: hex('#5b6064'), steel: hex('#2f3336'), glass: hex('#3d474f'), red: hex('#a3333a'), white: hex('#e9e9e6') };

function buildInterface(near, far, d, groundAt, info) {
  const base = (ring) => Math.min(...ring.map((p) => groundAt(p[0], p[1])));
  // the low station block (two footprint parts): glazed hall under a grey expanded-metal band and a black fascia
  let sign = null;
  for (const blk of d.blocks) {
    const ring = blk.ring, y0 = base(ring) - 0.6, H = blk.top - y0;
    const bands = [[0, H - 1.9, 'glass'], [H - 1.9, H - 0.45, 'mesh'], [H - 0.45, H, 'fascia']];
    for (const f of facades(ring)) {
      const Fn = near.frame(f.a, f.b, f.n, y0), Ff = far.frame(f.a, f.b, f.n, y0), L = f.len;
      if (!sign || L > sign.f.len) sign = { f, top: blk.top };
      for (const [ya, yb, kind] of bands) {
        if (kind === 'glass') {
          Fn.rect('glass', 0, L, ya, yb, 0, IF.glass); Ff.rect('glass', 0, L, ya, yb, 0, IF.glass);
          if (L > 1.0) {
            const nm = Math.max(1, Math.round(L / 1.5));
            for (let i = 0; i <= nm; i++) { const u = Math.min(L - 0.04, Math.max(0.04, (L * i) / nm)); Fn.box('metal', u - 0.04, u + 0.04, ya, yb, 0, 0.12, IF.steel); }
            Fn.box('metal', 0, L, 0.6 + 2.6, 0.6 + 2.7, 0, 0.12, IF.steel);
          }
        } else if (kind === 'mesh') {
          Fn.rect('metal', 0, L, ya, yb, 0.02, IF.mesh); Ff.rect('metal', 0, L, ya, yb, 0.02, IF.mesh);
          if (L > 1.0) {
            const nm = Math.max(1, Math.round(L / 1.25));
            for (let i = 0; i <= nm; i++) { const u = Math.min(L - 0.03, Math.max(0.03, (L * i) / nm)); Fn.box('metal', u - 0.03, u + 0.03, ya, yb, 0.02, 0.08, IF.joint); }
          }
        } else {
          Fn.box('metal', -0.05, L + 0.05, ya, yb, 0, 0.18, IF.steel); Ff.box('metal', 0, L, ya, yb, 0, 0.12, IF.steel);
        }
      }
    }
    for (const k of [near, far]) k.flat('gravel', ring, blk.top + 0.02, C.gravel, 1);
  }
  // "métro" sign on two posts at the roof edge of the longest façade
  {
    const f = sign.f, L = f.len, top = sign.top, Fn = near.frame(f.a, f.b, f.n, top), Ff = far.frame(f.a, f.b, f.n, top);
    const u0 = L * 0.5 - 2.2, u1 = L * 0.5 + 2.2;
    for (const u of [u0 + 0.5, u1 - 0.5]) Fn.box('metal', u - 0.06, u + 0.06, 0, 1.0, -0.6, -0.48, IF.steel);
    Fn.box('paint', u0, u1, 1.0, 2.2, -0.62, -0.42, IF.white, true);
    const R = regionUV(REGION.metro);
    for (const [k, F] of [[near, Fn], [far, Ff]]) {
      k.atlas = (q) => { const u = (q[0] - F.a[0]) * F.t[0] + (q[2] - F.a[1]) * F.t[2]; return R(clamp01((u - u0) / (u1 - u0)), clamp01((q[1] - top - 1.0) / 1.2)); };
      F.rect('paint', u0, u1, 1.0, 2.2, -0.41, C.WK);
      // the back of the sign reads too (seen from the passerelle and the square behind, QA flon-w12-04)
      k.atlas = (q) => { const u = (q[0] - F.a[0]) * F.t[0] + (q[2] - F.a[1]) * F.t[2]; return R(clamp01((u1 - u) / (u1 - u0)), clamp01((q[1] - top - 1.0) / 1.2)); };
      F.rect('paint', u0, u1, 1.0, 2.2, -0.63, C.WK, -1);
      k.atlas = null;
    }
  }
  // lift tower up to the passerelle: steel frame, clear and red glass panels (Passerelle Lucy-Dutoit-09). Its collider
  // comes with the landing 44385864 at the top, which ends at its closed doors (pipeline/roads/deck_survey.py `tower`).
  {
    const ring = d.tower.ring, top = d.tower.top, y0 = base(ring) - 0.6, H = top - y0;
    shopOn([near, far], SHOP.shaft, y0); // see-through: the lift shaft, landings and the cabin behind the glass (flon-w12-04)
    for (const f of facades(ring)) {
      const Fn = near.frame(f.a, f.b, f.n, y0), Ff = far.frame(f.a, f.b, f.n, y0), L = f.len;
      const np = Math.max(1, Math.round(L / 1.2));
      for (let i = 0; i < np; i++) {
        const ua = (L * i) / np, ub = (L * (i + 1)) / np, red = i % 2 === 0 && np > 1;
        Fn.rect('glass', ua, ub, 0, H, 0, red ? IF.red : IF.glass); Ff.rect('glass', ua, ub, 0, H, 0, red ? IF.red : IF.glass);
        Fn.box('metal', ua - 0.04, ua + 0.04, 0, H, 0, 0.14, IF.steel);
      }
      Fn.box('metal', L - 0.12, L + 0.02, 0, H, 0, 0.16, IF.steel);
      for (let y = 0.6; y < H; y += 3.3) Fn.box('metal', 0, L, y, y + 0.12, 0, 0.14, IF.steel);
      Fn.box('metal', -0.1, L + 0.1, H - 0.5, H, 0, 0.2, IF.steel); Ff.box('metal', 0, L, H - 0.5, H, 0, 0.15, IF.steel);
    }
    shopOff([near, far]);
    for (const k of [near, far]) k.flat('metal', ring, top + 0.02, IF.steel, 1);
  }
  if (d.pavilion) buildPavilion(near, far, d.pavilion, groundAt);
  info.interface = { top: d.tower.top };
}

// The TL agency pavilion on Place de l'Europe (919): a glazed hall with black mullions under a thin black fascia, the
// roof planted in strips of greens and white flowers (Commons Agence_TL_Flon.jpg).
const PV = { fascia: hex('#1d1e20'), soil: hex('#4a3f33'), strips: [hex('#5d7432'), hex('#7d8c4a'), hex('#c9cbc0'), hex('#4a6129'), hex('#97a066'), hex('#687f38')] };
function buildPavilion(near, far, P, groundAt) {
  const ring = P.ring, y0 = Math.min(...ring.map((p) => groundAt(p[0], p[1]))) - 0.3, H = P.top - y0, GF = H - 0.75;
  shopOn([near, far], SHOP.shop, y0 + 0.3);
  for (const f of facades(ring)) {
    const Fn = near.frame(f.a, f.b, f.n, y0), Ff = far.frame(f.a, f.b, f.n, y0), L = f.len;
    Fn.rect('glass', 0, L, 0, GF, 0, C.shopGlass); Ff.rect('glass', 0, L, 0, GF, 0, C.shopGlass);
  }
  shopOff([near, far]);
  for (const f of facades(ring)) {
    const Fn = near.frame(f.a, f.b, f.n, y0), Ff = far.frame(f.a, f.b, f.n, y0), L = f.len;
    const n = Math.max(1, Math.round(L / 1.35));
    for (let i = 0; i <= n; i++) { const u = Math.min(L - 0.04, Math.max(0.04, (L * i) / n)); Fn.box('metal', u - 0.04, u + 0.04, 0, GF, 0, 0.1, PV.fascia); }
    Fn.box('metal', 0, L, 0, 0.35, 0, 0.08, PV.fascia); Fn.box('metal', 0, L, 2.7, 2.76, 0, 0.08, PV.fascia);
    Fn.box('metal', -0.25, L + 0.25, GF, H, 0, 0.3, PV.fascia, true); Ff.box('metal', 0, L, GF, H, 0, 0.2, PV.fascia);
  }
  for (const k of [near, far]) k.flat('paint', ring, P.top - 0.05, PV.soil, 1);
  // planted strips across the long axis: each strip clipped to the (convex) outline at its centre line
  let e = [1, 0], best = 0;
  for (const f of facades(ring)) if (f.len > best) { best = f.len; e = [(f.b[0] - f.a[0]) / f.len, (f.b[1] - f.a[1]) / f.len]; }
  const w = [-e[1], e[0]], ws = ring.map((p) => p[0] * w[0] + p[1] * w[1]), w0 = Math.min(...ws), w1 = Math.max(...ws);
  const SW = 1.6;
  for (let k = 0, c = w0 + 0.7 + SW / 2; c < w1 - 0.7; k++, c += SW) {
    const ss = [];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], da = a[0] * w[0] + a[1] * w[1] - c, db = b[0] * w[0] + b[1] * w[1] - c;
      if ((da > 0) === (db > 0)) continue;
      const t = da / (da - db), x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      ss.push(x * e[0] + z * e[1]);
    }
    if (ss.length < 2) continue;
    const s0 = Math.min(...ss) + 0.6, s1 = Math.max(...ss) - 0.6;
    if (s1 - s0 < 1) continue;
    const Pq = (s, ww) => [e[0] * s + w[0] * ww, e[1] * s + w[1] * ww];
    const a = Pq(s0, c - SW * 0.45), b = Pq(s1, c - SW * 0.45);
    for (const kk of [near, far]) kk.frame(a, b, w, P.top - 0.05).box('paint', 0, s1 - s0, 0, 0.14, 0, SW * 0.9, PV.strips[(k * 5 + 1) % PV.strips.length]);
  }
}

// ---------------------------------------------------------------- Pont Chauderon: lifts and end pylons
// The "Ascenseurs du Pont Chauderon" (footprints 784/786, generic cream boxes before): two open steel lattice shafts
// with glazed cabins and pulley head frames on a top platform (Commons AscenseursPontChauderon-1/2.jpg). The
// bridge's two pairs of monumental pylons (1905) at its ends: rusticated plinth, tapering stone shaft with
// recessed panels, capital, cornice, stepped cap, wrought-iron lantern arms (Commons Pylone_Pont_Chauderon.JPG).
// 450 m from the Flon cluster, so the same geometry goes into both LODs (it stays out of the near bbox). The
// generic footprint colliders of 784/786 stay; the pylons get their own (colliderShapes).
const CH = { steel: hex('#858c92'), dark: hex('#3a3e41'), cabin: hex('#56636b'), stone: hex('#8e897f'), plinth: hex('#7e786e'), lamp: hex('#e8dfc4'), concrete: hex('#9c9a94') };
export const PYLON = { hw: 1.05, top: 8.4 };

function liftTower(k, L, groundAt, cabinY) {
  const r = L.ring, n = r.length;
  const cx = r.reduce((s, p) => s + p[0], 0) / n, cz = r.reduce((s, p) => s + p[1], 0) / n;
  const y0 = Math.min(...r.map((p) => groundAt(p[0], p[1]))) - 0.3, yS = L.y1 - 2.4;
  const ins = (p, d) => { const dx = cx - p[0], dz = cz - p[1], l = Math.hypot(dx, dz); return [p[0] + (dx / l) * d, p[1] + (dz / l) * d]; };
  const c = r.map((p) => ins(p, 0.15));
  // concrete foot
  for (const f of facades(r)) k.frame(f.a, f.b, f.n, y0).box('stone', 0, f.len, 0, 0.6, -0.05, 0.12, CH.concrete);
  // corner posts, girts, X bracing
  const P3 = (p, y) => [p[0], y, p[1]];
  for (const p of c) k.strut('metal', P3(p, y0 + 0.5), P3(p, yS), 0.2, CH.steel);
  const panels = Math.max(1, Math.round((yS - y0 - 0.5) / 2.6)), ph = (yS - y0 - 0.5) / panels;
  for (let j = 0; j <= panels; j++) {
    const y = y0 + 0.5 + j * ph;
    for (let i = 0; i < c.length; i++) k.strut('metal', P3(c[i], y), P3(c[(i + 1) % c.length], y), 0.11, CH.steel);
  }
  for (let j = 0; j < panels; j++) {
    const ya = y0 + 0.5 + j * ph, yb = ya + ph;
    for (let i = 0; i < c.length; i++) {
      const a = c[i], b = c[(i + 1) % c.length];
      k.strut('metal', P3(a, ya), P3(b, yb), 0.06, CH.steel); k.strut('metal', P3(b, ya), P3(a, yb), 0.06, CH.steel);
    }
  }
  // glazed cabin on its guide rails
  const cb = r.map((p) => ins(p, 0.45));
  for (const f of facades(cb)) {
    const F = k.frame(f.a, f.b, f.n, cabinY);
    F.rect('glass', 0, f.len, 0.25, 2.35, 0, CH.cabin);
    F.box('metal', 0, f.len, 0, 0.25, 0, 0.04, CH.dark); F.box('metal', 0, f.len, 2.35, 2.6, 0, 0.04, CH.dark);
    F.box('metal', 0, 0.06, 0.25, 2.35, 0, 0.05, CH.dark);
  }
  k.flat('metal', cb, cabinY + 2.6, CH.dark, 1); k.flat('metal', cb, cabinY, CH.dark, -1);
  // top platform with railing
  const pl = r.map((p) => ins(p, -0.25));
  for (const f of facades(pl)) {
    const F = k.frame(f.a, f.b, f.n, yS);
    F.box('metal', 0, f.len, -0.25, 0, -0.02, 0.05, CH.dark);
    F.box('metal', 0, f.len, 1.0, 1.06, -0.06, 0, CH.dark);
    for (let u = 0; u <= f.len + 0.01; u += f.len / 2) F.box('metal', Math.max(0, u - 0.03), Math.min(f.len, u + 0.03), 0, 1.0, -0.06, 0, CH.dark);
  }
  k.flat('metal', pl, yS, CH.dark, 1); k.flat('metal', pl, yS - 0.25, CH.dark, -1);
  // head frame: two A-trestles carrying the pulley wheel (axis along the short side of the ring)
  const e0 = [r[1][0] - r[0][0], r[1][1] - r[0][1]], e1 = [r[2][0] - r[1][0], r[2][1] - r[1][1]];
  const ax = Math.hypot(...e0) < Math.hypot(...e1) ? e0 : e1, al = Math.hypot(...ax), a = [ax[0] / al, ax[1] / al];
  const w = [-a[1], a[0]], R = 0.8, yc = yS + 1.75;
  for (const sgn of [-1, 1]) {
    const o = [cx + a[0] * 0.45 * sgn, cz + a[1] * 0.45 * sgn];
    const top = [o[0], yc, o[1]];
    for (const q of [-1, 1]) k.strut('metal', [o[0] + w[0] * 0.9 * q, yS, o[1] + w[1] * 0.9 * q], top, 0.09, CH.steel);
  }
  k.strut('metal', [cx - a[0] * 0.5, yc, cz - a[1] * 0.5], [cx + a[0] * 0.5, yc, cz + a[1] * 0.5], 0.1, CH.dark);
  const seg = 14, W = (t) => [cx + w[0] * Math.cos(t) * R, yc + Math.sin(t) * R, cz + w[1] * Math.cos(t) * R];
  for (let i = 0; i < seg; i++) k.strut('metal', W((2 * Math.PI * i) / seg), W((2 * Math.PI * (i + 1)) / seg), 0.09, CH.dark);
  for (let i = 0; i < 4; i++) k.strut('metal', [cx, yc, cz], W((Math.PI * i) / 2 + 0.4), 0.05, CH.dark);
  // hoist ropes down to the cabin
  for (const q of [-1, 1]) k.strut('metal', [cx + w[0] * R * q, yc, cz + w[1] * R * q], [cx + w[0] * 0.3 * q, cabinY + 2.6, cz + w[1] * 0.3 * q], 0.03, CH.dark);
  return { y0, yS };
}

function pylon(k, P, toward, groundAt) {
  const t = [P.tx, P.tz], n = [-t[1], t[0]];
  const yb = Math.min(P.y, groundAt(P.x, P.z)) - 0.4, y = P.y;
  const sq = (mat, hw, ya, yc, col) => k.beam(mat, [P.x - t[0] * hw, P.z - t[1] * hw], [P.x + t[0] * hw, P.z + t[1] * hw], 2 * hw, ya, yc, col);
  sq('ashlar', 1.25, yb, y + 1.0, CH.plinth);
  sq('ashlar', 1.15, y + 1.0, y + 1.3, CH.stone);
  const seg = [[1.3, 2.6, 0.95, 0.92], [2.6, 3.9, 0.92, 0.88], [3.9, 5.2, 0.88, 0.84], [5.2, 6.3, 0.84, 0.8]];
  for (const [a, b, h0] of seg) sq('ashlar', h0, y + a, y + b, CH.stone);
  // recessed panels with a carved band: slim proud frames on the four faces
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nn = [t[0] * dx + n[0] * dz, t[1] * dx + n[1] * dz], tt = [-nn[1], nn[0]];
    const c = [P.x + nn[0] * 0.8, P.z + nn[1] * 0.8];
    const F = k.frame([c[0] - tt[0] * 0.8, c[1] - tt[1] * 0.8], [c[0] + tt[0] * 0.8, c[1] + tt[1] * 0.8], nn, y);
    F.box('ashlar', 0.12, 0.26, 1.6, 6.0, 0.1, 0.2, CH.stone); F.box('ashlar', 1.34, 1.48, 1.6, 6.0, 0.1, 0.2, CH.stone);
    F.box('ashlar', 0.26, 1.34, 5.6, 6.0, 0.1, 0.2, CH.stone); F.box('ashlar', 0.26, 1.34, 1.6, 1.8, 0.1, 0.2, CH.stone);
  }
  sq('ashlar', 0.98, y + 6.3, y + 6.6, CH.stone); sq('ashlar', 1.12, y + 6.6, y + 6.9, CH.plinth);
  sq('ashlar', 0.85, y + 6.9, y + 7.5, CH.stone); sq('ashlar', 0.95, y + 7.5, y + 7.7, CH.stone);
  // pyramidal cap
  const ap = [P.x, y + PYLON.top, P.z];
  const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => [P.x + (t[0] * p + n[0] * q) * 0.9, y + 7.7, P.z + (t[1] * p + n[1] * q) * 0.9]);
  for (let i = 0; i < 4; i++) {
    const A = cs[i], B = cs[(i + 1) % 4];
    const m = [(A[0] + B[0]) / 2 - P.x, 0.9, (A[2] + B[2]) / 2 - P.z];
    k.tri('ashlar', A, ap, B, CH.plinth, m); k.tri('ashlar', A, B, ap, CH.plinth, m);
  }
  // lantern arms over the footway (toward the road) and on the outer face, wrought iron
  for (const [dir, h] of [[toward, 5.4], [[-toward[0], -toward[1]], 3.2]]) {
    const s = [P.x + dir[0] * 0.85, P.z + dir[1] * 0.85], e = [P.x + dir[0] * 1.9, P.z + dir[1] * 1.9];
    k.strut('metal', [s[0], y + h, s[1]], [e[0], y + h + 0.15, e[1]], 0.06, CH.dark);
    k.strut('metal', [s[0], y + h - 0.6, s[1]], [(s[0] + e[0]) / 2, y + h + 0.05, (s[1] + e[1]) / 2], 0.04, CH.dark);
    k.strut('metal', [e[0], y + h + 0.15, e[1]], [e[0], y + h - 0.2, e[1]], 0.03, CH.dark);
    k.beam('glass', [e[0] - dir[0] * 0.15, e[1] - dir[1] * 0.15], [e[0] + dir[0] * 0.15, e[1] + dir[1] * 0.15], 0.3, y + h - 0.65, y + h - 0.2, CH.lamp);
    k.beam('metal', [e[0] - dir[0] * 0.2, e[1] - dir[1] * 0.2], [e[0] + dir[0] * 0.2, e[1] + dir[1] * 0.2], 0.4, y + h - 0.2, y + h - 0.1, CH.dark);
  }
}

/** Direction from each pylon to the road (its pair partner across the deck). */
export function pylonToward(pylons, i) {
  const P = pylons[i], Q = pylons[i ^ 1], l = Math.hypot(Q.x - P.x, Q.z - P.z);
  return [(Q.x - P.x) / l, (Q.z - P.z) / l];
}

function buildChauderon(near, far, d, groundAt) {
  const info = { lifts: [], pylons: d.pylons.length };
  for (const k of [near, far]) {
    d.lifts.forEach((L, i) => {
      const yS = L.y1 - 2.4;
      // one cabin up at the footbridge landing (≈ 484 m, way 83629360), the other down at Voie du Chariot
      const g = Math.min(...L.ring.map((p) => groundAt(p[0], p[1])));
      const r = liftTower(k, L, groundAt, i === 0 ? yS - 6.85 : g + 0.4);
      if (k === near) info.lifts.push(r);
    });
    d.pylons.forEach((P, i) => pylon(k, P, pylonToward(d.pylons, i), groundAt));
  }
  return info;
}

/** Same as buildFlonSteps, all at once (tests, Node). */
export function buildFlon(data, groundAt) {
  const job = buildFlonSteps(data, groundAt);
  for (const step of job.steps) step();
  return job.result();
}

/**
 * The model build as steps of < 50 ms each (index.js runs one per frame): the Flon cluster, then the Bel-Air
 * prisms in three groups. result() → { near, far, ids, parts, info, ceilings, bbox }.
 */
export function buildFlonSteps(data, groundAt) {
  const near = new Kit(MATS), far = new Kit(MATS);
  const info = { buildings: {} };
  const ids = [], parts = [], ceilings = [];
  const bbox = { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
  const steps = [() => buildCluster(near, far, data, groundAt, info, ids, ceilings, bbox)];
  if (data.belair) {
    const d = data.belair, bi = (info.belair = { trianglesNear: 0, trianglesFar: 0 });
    for (const only of [['tower', 'link', 'metropole', 'fly'], ['south', 'southAttic'], ['north', 'northAttic']]) {
      steps.push(() => {
        const tn = near.triangles, tf = far.triangles;
        buildBelair(near, far, d, groundAt, bi, only);
        bi.trianglesNear += near.triangles - tn; bi.trianglesFar += far.triangles - tf;
      });
    }
    steps.push(() => {
      if (data.terrace) {
        const tn = near.triangles; info.terrace = buildTerrace(near, far, data.terrace, groundAt); info.terrace.trianglesNear = near.triangles - tn;
        // the LOD2 shell of 800 that rose through the paving (QA flon-w12-03): hidden, rebuilt up to the deck only
        const sh = data.terrace.shell;
        if (sh) {
          parts.push({ id: data.terrace.id, ring: sh.ring.flat() });
          const top = terraceGeom(data.terrace).deck - 0.03;
          for (const f of facades(sh.ring)) for (const k of [near, far]) k.frame(f.a, f.b, f.n, sh.y0).rect('paint', 0, f.len, 0, top - sh.y0, 0, TJ.upstand);
        }
      }
      if (data.interface) {
        const tn = near.triangles;
        buildInterface(near, far, data.interface, groundAt, info);
        info.interface.trianglesNear = near.triangles - tn;
        ids.push(data.interface.id);
        if (data.interface.pavilion) ids.push(data.interface.pavilion.id);
        for (const r of [...data.interface.blocks.map((b) => b.ring), data.interface.tower.ring]) for (const p of r) { bbox.x0 = Math.min(bbox.x0, p[0]); bbox.x1 = Math.max(bbox.x1, p[0]); bbox.z0 = Math.min(bbox.z0, p[1]); bbox.z1 = Math.max(bbox.z1, p[1]); }
      }
      if (data.chauderon) {
        const tn = near.triangles;
        info.chauderon = buildChauderon(near, far, data.chauderon, groundAt);
        info.chauderon.trianglesNear = near.triangles - tn;
        for (const L of data.chauderon.lifts) ids.push(L.id);
      }
      const { xz } = belairFrame(d);
      const ring = d.hide.map((q) => xz(q[0], q[1]));
      parts.push({ id: d.id, ring: ring.flat().map((v) => +v.toFixed(2)) });
      for (const p of ring) { bbox.x0 = Math.min(bbox.x0, p[0]); bbox.x1 = Math.max(bbox.x1, p[0]); bbox.z0 = Math.min(bbox.z0, p[1]); bbox.z1 = Math.max(bbox.z1, p[1]); }
    });
  }
  return { steps, result: () => ({ near, far, ids, parts, info, ceilings, bbox }) };
}

function buildCluster(near, far, data, groundAt, info, ids, ceilings, bbox) {
  const base = (b) => {
    let y = Infinity;
    for (const r of b.rings) for (let i = 0; i < r.length; i++) {
      const p = r[i], q = r[(i + 1) % r.length];
      for (const t of [0, 0.5]) y = Math.min(y, groundAt(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t));
    }
    return y;
  };
  for (const b of data.buildings) {
    const y0 = base(b);
    const tn = near.triangles, tf = far.triangles;
    const bi = { y0 };
    if (b.style === 'mad') buildMad(near, far, b, y0, bi);
    else if (b.style === 'entrepot') buildEntrepot(near, far, b, y0, bi, b.id === 792 ? { dockSide: 'W', lettering: { side: 'S' } } : {});
    else if (b.style === 'pathe') buildPathe(near, far, b, y0);
    else if (b.style === 'lace') buildLace(near, far, b, y0, bi);
    else if (b.style === 'cushion') buildCushion(near, far, b, y0);
    else if (b.style === 'greenglass') buildGreenGlass(near, far, b, y0);
    else continue;
    ids.push(b.id);
    bi.trianglesNear = near.triangles - tn; bi.trianglesFar = far.triangles - tf;
    info.buildings[b.id] = bi;
    for (const r of b.rings) for (const p of r) { bbox.x0 = Math.min(bbox.x0, p[0]); bbox.x1 = Math.max(bbox.x1, p[0]); bbox.z0 = Math.min(bbox.z0, p[1]); bbox.z1 = Math.max(bbox.z1, p[1]); }
  }
  // the west twin's canopy + dock, the glass roof between the twins
  const w = info.buildings[792], e = info.buildings[797];
  if (w?.dock) {
    buildCanopyDock(near, far, w.dock, info, info.buildings[780]?.eastWall);
    const c = info.canopy;
    const t = [(c.b[0] - c.a[0]), (c.b[1] - c.a[1])], L = Math.hypot(t[0], t[1]); t[0] /= L; t[1] /= L;
    const P = (u, d) => [c.a[0] + t[0] * u + c.n[0] * d, c.a[1] + t[1] * u + c.n[1] * d];
    ceilings.push({ poly: [P(c.uN, 0), P(c.uS, 0), P(c.uS, c.depth), P(c.uN, c.depth)], y: c.yUnder });
    const c2 = info.canopy2;
    if (c2) ceilings.unshift({ poly: [P(c2.uN, 0), P(c2.uS, 0), P(c2.uS, c2.depth), P(c2.uN, c2.depth)], y: c2.yUnder });
  }
  if (w?.eastWall && e?.westWall) {
    buildTwinRoof(near, far, w.eastWall, e.westWall, Math.min(w.eave, e.eave), info);
    const r = info.twinRoof;
    const P = (u, d) => [r.a[0] + r.t[0] * u + r.n[0] * d, r.a[2] + r.t[1] * u + r.n[1] * d];
    ceilings.push({ poly: [P(0, 0), P(r.len, 0), P(r.len, r.span), P(0, r.span)], y: r.yUnder });
  }
}

export function colliderShapes(data, groundAt) {
  const out = [];
  const quad = (f, ua, ub, wa, wb) => {
    const t = [(f.b[0] - f.a[0]) / f.len, (f.b[1] - f.a[1]) / f.len];
    const P = (u, w) => [f.a[0] + t[0] * u + f.n[0] * w, f.a[1] + t[1] * u + f.n[1] * w];
    return [P(ua, wa), P(ub, wa), P(ub, wb), P(ua, wb)];
  };
  const base = (ring) => Math.min(...ring.map((p) => groundAt(p[0], p[1])));
  // Tour Bel-Air portico pillars (in front of the footprint by 0.9 m)
  if (data.belair?.portico) {
    const d = data.belair, P = d.portico, { xz } = belairFrame(d), s0 = d.prisms.find((p) => p.tower).st[1][0];
    for (let i = 0; i < P.n; i++) {
      const c = P.t0 + 0.4 + ((P.t1 - P.t0 - 0.8) * i) / (P.n - 1);
      const ring = [[s0 - 0.1, c - 0.4], [s0 + P.depth + 0.02, c - 0.4], [s0 + P.depth + 0.02, c + 0.4], [s0 - 0.1, c + 0.4]].map((q) => xz(q[0], q[1]));
      out.push({ ring, yMin: Math.min(...ring.map((q) => groundAt(q[0], q[1]))) - 0.5, yMax: P.lintel[1], id: `hero-flon:belair-pillar-${i}` });
    }
  }
  // Pont Chauderon end pylons (stone, on the parapet line)
  for (const [i, P] of (data.chauderon?.pylons || []).entries()) {
    const t = [P.tx, P.tz], n = [-t[1], t[0]], h = PYLON.hw;
    const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => [P.x + (t[0] * p + n[0] * q) * h, P.z + (t[1] * p + n[1] * q) * h]);
    out.push({ ring, yMin: Math.min(P.y, groundAt(P.x, P.z)) - 1, yMax: P.y + PYLON.top, id: `hero-flon:chauderon-pylon-${i}` });
  }
  for (const b of data.buildings) {
    if (b.id === 792) {
      const f = facades(b.rings[0]).find((q) => side(q) === 'W');
      const D = dockRange(f.len), y0 = base(b.rings[0]);
      out.push({ ring: quad(f, D.u0, D.u1 + D.steps, -0.2, D.depth), yMin: y0 - 0.5, yMax: y0 + D.top, id: 'hero-flon:dock' });
    }
    if (b.id === 780) {
      const f = facades(b.rings[0]).find((q) => side(q) === 'W'), y0 = base(b.rings[0]);
      out.push({ ring: quad(f, STAIR.u0 - STAIR.back, STAIR.u0 + STAIR.fwd, -0.2, STAIR.w + 0.05), yMin: y0 - 0.5, yMax: y0 + 14, id: 'hero-flon:mad-stair' });
    }
  }
  return out;
}

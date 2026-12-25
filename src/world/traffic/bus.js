// tl buses (Hess Swisstrolley / lighTram): body sections, bellows, trolley poles. Plain arrays, no three.js (see models.js).
//
// Shape and livery after photos of the 2021–2026 fleet: a bowed front whose black glass mask dips in the middle, a white
// fairing over the window band up to 3.1 m, white panels down to the skirt; blue: the left half of the bumper round to the
// first wheel, the right half of the roof cap, the upper fairing on both sides of the joint; light grey bellows.
// The front and rear faces are drawn by the material in model space (code 8, material.js busFace: mask, lamps, wipers,
// display); windows (code 5) look through to a drawn interior with parallax; panels (code 6) carry seams and grime.
// The bellows (code 9) are skinned between their own section and the one ahead (uv = blend, hinge z), so they stay
// joined to both when the bus bends. The wheels (code 10) roll and steer in the vertex shader too.
import { TYPES, BUS, BUS_SOLO, BUS_SECTIONS, BELLOWS, POLE_BASE, BUS_TEX, PLATE_UV } from './format.js';
import { MAT, Mesh, gridSurface, wheelMesh, cutArch, archStations } from './models.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** heights (m): skirt, window sill, window top, start of the blue strip on the fairing, roof edge, roof */
export const BUS_Y = { skirt: 0.3, sill: 1.33, win: 2.44, strip: 2.72, edge: 3.04, roof: 3.2 };
const FACE = 0.34;                                // the bowed front: this much of the length is drawn as a face
const LEAN = 0.17, DROP = 0.17;                   // windscreen raked back at the top, roof cap rounded down to it

/** half cross-section at a point where the body is `w` wide each side */
const profile = (w) => [[0, 0.3], [w - 0.1, 0.3], [w - 0.012, 0.37], [w, 0.6], [w, 0.92], [w, 1.24], [w, 1.33], [w - 0.012, 1.345], [w - 0.016, 1.9],
  [w - 0.02, 2.43], [w - 0.008, 2.445], [w - 0.012, 2.72], [w - 0.055, 3.02], [w - 0.17, 3.14], [w * 0.5, 3.19], [0, 3.2]];
const NP = 16;

/**
 * One section of a tl bus (BUS_SECTIONS[type][idx]). Local frame: x right, y up, front = −z; origin = middle
 * of the axles (cab section) or the axle (trailing sections), on the ground. opts.open: doors open (LOD 0/1).
 */
export function busMesh(type = BUS, idx = 0, lod = 0, { wheels = true, open = false, trolley = true } = {}) {
  if (typeof type === 'string') { idx = type === 'front' ? 0 : 1; type = BUS; } // legacy: busMesh('front'|'rear', lod)
  const T = TYPES[type], secs = BUS_SECTIONS[type], sec = secs[idx], Ls = sec.L, W = T.W / 2, R = T.R;
  const cab = idx === 0, tail = idx === secs.length - 1, detail = lod <= 1;
  const U = (d) => Ls - d;                        // distance from the front end → u from the rear end
  const axles = sec.axles.map(U), doors = sec.doors.map(([a, b]) => [U(b), U(a)]);
  const uMid = cab ? (axles[0] + axles[1]) / 2 : axles[0];
  const tl = cab ? [U(1.62), U(1.02)] : null;     // "tl" on the blue corner, left side
  const M = detail ? { paint: MAT.bpaint, blue: MAT.bblue, glass: MAT.bwin } : { paint: MAT.paint, blue: MAT.tlblue, glass: MAT.busglass };
  const pillars = [];
  if (lod === 0) for (let d = cab ? 1.68 : 0.42; d < Ls - 0.3; d += 1.55) pillars.push(d);
  // ---- stations along the section
  const set = new Set(), add = (u) => set.add(+u.toFixed(3)), step = [0.4, 1.4, 3.2][lod];
  for (let u = 0; u <= Ls + 1e-6; u += step) add(u);
  for (const e of cab ? [[0, 0.008, 0.03, 0.07, 0.13, 0.22, FACE, 0.5, 0.75], [0, 0.04, 0.14, FACE], [0, 0.1, FACE]][lod] : [0, 0.05]) add(Ls - e);
  for (const e of tail ? [[0, 0.006, 0.03, 0.07, 0.13], [0, 0.03, 0.13], [0, 0.13]][lod] : [0, 0.05]) add(e);
  const blueFront = cab ? 2.4 : -1, blueRear = cab ? (tail ? 3 : 2) : Ls, blueEnd = tail ? 0.36 : 0; // the strip on the fairing
  if (detail) {
    for (const d of doors) for (const e of d) add(e);
    if (tl) for (const e of tl) add(e);
    if (cab) for (const d of [1.7, 2.4]) add(U(d));
    if (blueRear < Ls) add(blueRear);
    if (blueEnd) add(blueEnd);
    for (const ua of axles) for (const e of archStations(R + 0.07, lod === 0 ? 12 : 5)) add(ua + e);
  }
  for (const d of pillars) for (const e of [-0.035, 0.035]) add(U(d + e));
  const us = [...set].filter((u) => u >= 0 && u <= Ls).sort((a, b) => a - b);
  const rnd = (d, r, p) => (d >= r ? 1 : Math.pow(1 - Math.pow((r - d) / r, p), 1 / p));
  const keep = [[...Array(NP).keys()], [0, 2, 3, 4, 7, 9, 11, 13, 15], [0, 2, 7, 9, 11, 13, 15]][lod], nk = keep.length;
  const ring = [...keep, ...keep.slice(1, -1).reverse()], n = ring.length;
  const flags = [];
  const P = us.map((u) => {
    const d = Ls - u, w = W * Math.min(rnd(u, tail ? 0.13 : 0.02, 3), rnd(d, cab ? 0.46 : 0.02, cab ? 2.5 : 3));
    const pts = profile(w), fl = pts.map(() => 0);
    for (const ua of detail ? axles : []) if (cutArch(pts, w, u - ua, R, R + 0.07, 0.34, 6)) fl[2] = 1;
    flags.push(fl);
    const near = cab ? clamp(1 - d / 1.1, 0, 1) : 0, cap = cab ? (1 - clamp(d / 0.6, 0, 1)) ** 2 : 0;
    return ring.map((k, j) => {
      const [x, y] = pts[k], y2 = y - DROP * cap * smooth(2.6, 3.1, y);
      return [x * (j < nk ? 1 : -1), y2, uMid - u + near * (LEAN * smooth(1.0, 3.1, y) + 0.05 * (1 - smooth(0.3, 0.62, y)))];
    });
  });
  const out = new Mesh();
  out.uMid = uMid;
  const doorAt = (u) => doors.find(([a, b]) => u > a && u < b);
  const isBlue = (d, u, sx) => (d < blueFront && sx > 0) || (u < blueRear && u > blueEnd);
  gridSurface(out, P, {
    wrap: true, crease: 0.8,
    matOf: (i, j) => {
      const j2 = (j + 1) % n, ka = ring[j], kb = ring[j2], lo = Math.min(ka, kb), hi = Math.max(ka, kb);
      const u = (us[i] + us[i + 1]) / 2, d = Ls - u, sx = P[i][j][0] + P[i][j2][0] + P[i + 1][j][0] + P[i + 1][j2][0];
      const cy = (P[i][j][1] + P[i][j2][1]) / 2;
      if (lo <= 2 && hi <= 3 && (flags[i][2] || flags[i + 1][2])) return MAT.well;
      if (lo === 0 && hi <= 2) return MAT.under;
      if (cab && d < FACE) return detail ? MAT.bface : cy > 1.25 && cy < 2.8 ? MAT.screen : cy > 2.8 ? (sx > -W ? M.blue : M.paint) : sx < -W ? M.blue : M.paint;
      if (tail && u < 0.13) return detail ? MAT.bface : cy > 1.5 && cy < 2.7 ? MAT.busglass : M.paint;
      if (!tail && u < 0.02) return MAT.rubber;    // the end face inside the bellows
      if (!cab && d < 0.02) return MAT.rubber;
      const door = sx > 0 && lo >= 2 && hi <= 9 ? doorAt(u) : null;
      if (door && detail) return open ? MAT.bopen : MAT.bdoor;
      if (door) return MAT.busglass;
      if (lo >= 7 && hi <= 9) return pillars.some((p) => Math.abs(d - p) < 0.035) ? MAT.trim : M.glass;
      if (lo >= 6 && hi <= 7) return MAT.rubber;
      if (lo >= 9 && hi <= 10) return MAT.rubber;
      if (lo >= 11 && hi <= 13) return isBlue(d, u, sx) ? M.blue : M.paint;
      if (lo >= 13) return cab && d < 2.4 && sx > -W ? M.blue : M.paint;
      if (tl && sx < 0 && u > tl[0] && u < tl[1] && lo >= 3 && hi <= (lod ? 7 : 5)) return MAT.tlmark;
      if (cab && sx < 0 && d < 1.7 && hi <= 7) return M.blue;
      return M.paint;
    },
    colourOf: (i, j, m) => (m === MAT.paint || m === MAT.bpaint ? [0.95 + 0.05 * smooth(0.3, 1.2, P[i][j][1]), 0.05 * (1 - smooth(0.3, 0.9, P[i][j][1])), 0] : null),
    uvOf: (i, j, m) => {
      const y = P[i][j][1], d = Ls - us[i];
      if (m === MAT.bpaint || m === MAT.bblue) { const B = BUS_TEX.body; return [d / BUS_TEX.LEN, B.v0 + (B.v1 - B.v0) * clamp((y - B.y0) / (B.y1 - B.y0), 0.01, 0.99)]; }
      if (m === MAT.bwin || m === MAT.bopen) { const I = BUS_TEX.interior; return [d / BUS_TEX.LEN, I.v0 + (I.v1 - I.v0) * (y - I.y0) / (I.y1 - I.y0)]; } // clamped per pixel (material.js)
      if (m === MAT.bdoor) {
        const D = BUS_TEX.door, dd = doorAt((us[i] + (us[i + 1] ?? us[i])) / 2) ?? doorAt((us[i] + (us[i - 1] ?? us[i])) / 2);
        return [D.u0 + (D.u1 - D.u0) * clamp((y - D.y0) / (D.y1 - D.y0), 0.004, 0.996), D.v0 + (D.v1 - D.v0) * clamp((us[i] - dd[0]) / (dd[1] - dd[0]), 0.01, 0.99)];
      }
      if (m !== MAT.tlmark) return null;
      const D = PLATE_UV.decal, t = 1 - (us[i] - tl[0]) / (tl[1] - tl[0]);
      return [D[0] + (D[2] - D[0]) * t, D[1] + (D[3] - D[1]) * clamp((y - 0.6) / 0.64, 0, 1)];
    },
  });
  const quad = (a, b, c, d, nrm, mat, uvs) => {
    const ids = [a, b, c, d].map((pt, k) => out.vert(pt, nrm, mat, uvs?.[k]));
    out.tri(ids[0], ids[1], ids[2]); out.tri(ids[0], ids[2], ids[3]);
  };
  const box = (cx, y, cz, sx, sy, sz, mat, r = 0.03) => { // open below, edges bevelled by r
    const P2 = [[0, 0], [sy - r, 0], [sy, r]].map(([h, i2]) => [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => [cx + a * (sx / 2 - i2), y + h, cz + b * (sz / 2 - i2)]));
    P2.push(P2[2].map(() => [cx, y + sy, cz]));
    gridSurface(out, P2, { wrap: true, crease: 0.8, matOf: () => mat, colourOf: (i, j, m) => (m === MAT.paint ? [0.9, 0.1, 0] : null), flip: true });
  };
  const Z = (d) => uMid - U(d);
  if (cab && detail) {                             // line and terminus behind the first window on the kerb side
    const x = W - 0.01;
    quad([x, 2.16, Z(2.95)], [x, 2.16, Z(1.78)], [x, 2.4, Z(1.78)], [x, 2.4, Z(2.95)], [1, 0, 0], MAT.display, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
  if (tail && detail) {                            // rear number plate
    const [u0, v0, u1, v1] = PLATE_UV.rear, z = uMid + 0.012;
    quad([-0.25, 0.5, z], [0.25, 0.5, z], [0.25, 0.61, z], [-0.25, 0.61, z], [0, 0, 1], MAT.plate, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  }
  if (detail) {
    // on the roof between the fairings: air conditioning / converter, pole bases
    if (cab) {
      box(0, 3.15, Z(4.9), 1.7, 0.24, 3.2, MAT.paint, 0.06);
      if (type !== BUS_SOLO && trolley) for (const s of [-1, 1]) box(s * POLE_BASE.x, 3.15, Z(POLE_BASE.fromFront), 0.26, POLE_BASE.y - 3.15 + 0.04, 0.5, MAT.trim);
    } else box(0, 3.15, Z(Ls / 2), 1.5, 0.16, Math.min(2.4, Ls - 2), MAT.paint, 0.05);
    // deep shade on the ground under the floor
    quad([-W + 0.2, 0.012, Z(cab ? 0.45 : 0)], [-W + 0.2, 0.012, Z(Ls - 0.2)], [W - 0.2, 0.012, Z(Ls - 0.2)], [W - 0.2, 0.012, Z(cab ? 0.45 : 0)], [0, 1, 0], MAT.shade);
  }
  if (cab && detail) mirrors(out, W, Z, lod);
  if (idx > 0) bellows(out, W, Z(0), lod);
  if (wheels) {
    const wm = wheelMesh(lod, { bus: true }), from = out.count;
    for (const ua of axles) for (const side of [-1, 1]) {
      const sc = R / 0.32, c = side > 0 ? 1 : -1;
      out.append(wm, [c * sc, 0, 0, side * (lod === 2 ? W - 0.12 : T.T / 2 + 0.02), 0, sc, 0, R, 0, 0, c * sc, uMid - ua]);
    }
    // turned and steered by the material (code 10): uv = axle z, middle of a steered wheel (0: not steered)
    if (detail) for (let i = from; i < out.count; i++) {
      const z = axles.map((ua) => uMid - ua).reduce((a, b) => (Math.abs(b - out.pos[3 * i + 2]) < Math.abs(a - out.pos[3 * i + 2]) ? b : a));
      out.pbr[4 * i + 3] = 10; out.uv[2 * i] = z; out.uv[2 * i + 1] = cab && z < 0 ? Math.sign(out.pos[3 * i]) * (T.T / 2 + 0.02) : 0;
    }
  }
  return out;
}

/** big black mirrors hanging from arms at the top corners of the windscreen */
function mirrors(out, W, Z, lod) {
  const seg = lod === 0 ? 10 : 6;
  for (const s of [-1, 1]) {
    const rows = [[0, 0.02], [0.04, 0.9], [0.5, 1], [0.96, 0.9], [1, 0.02]].map(([t, k]) => Array.from({ length: seg }, (_, b) => {
      const a = (b / seg) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a);
      return [s * (W + 0.17) + c * 0.12 * k, 1.98 + 0.46 * t, Z(0.2) + (q > 0 ? 0.045 : 0.075) * q * k];
    }));
    gridSurface(out, rows, { wrap: true, crease: 0.75, flip: true, matOf: () => MAT.plastic });
    if (lod > 0) continue;
    const z = Z(0.2) + 0.047, g = [[-0.09, 2.03], [0.09, 2.03], [0.09, 2.38], [-0.09, 2.38]].map(([x, y]) => out.vert([s * (W + 0.17) + x, y, z], [0, 0, 1], MAT.mirror));
    out.tri(g[0], g[1], g[2]); out.tri(g[0], g[2], g[3]);
    const arm = [[W - 0.12, 2.62, Z(0.3)], [W + 0.1, 2.58, Z(0.2)], [W + 0.17, 2.4, Z(0.2)]].map(([x, y, zc]) => [0, 1, 2, 3].map((b) => [s * x + 0.022 * Math.cos(b * 1.571) * s, y + 0.022 * Math.sin(b * 1.571), zc + 0.022 * Math.cos(b * 1.571)]));
    for (const flip of [false, true]) gridSurface(out, arm, { wrap: true, crease: 0.7, flip, matOf: () => MAT.trim });
  }
}

/** Bellows from 5 cm inside this section to 15 cm inside the one ahead; uv = (blend towards the section ahead, hinge z). */
export function bellows(out, W, zFront, lod) {
  const z0 = zFront + 0.05, len = BELLOWS + 0.2, folds = [20, 4, 2][lod], hinge = zFront - BELLOWS / 2;
  const ring = (i) => { const w = W - 0.02 - i; return [[w, 0.36], [w, 2.6], [w - 0.05, 2.98 - i], [w - 0.16, 3.1 - i], [0, 3.16 - i], [-(w - 0.16), 3.1 - i], [-(w - 0.05), 2.98 - i], [-w, 2.6], [-w, 0.36]]; };
  const P = Array.from({ length: folds * 2 + 1 }, (_, k) => ring(k % 2 ? 0 : 0.05).map(([x, y]) => [x, y, z0 - (k / (folds * 2)) * len]));
  const blend = (k) => smooth(0.06, 0.88, k / (folds * 2));
  for (const flip of lod > 0 ? [true] : [true, false]) {
    gridSurface(out, P, { crease: 0.95, flip, matOf: () => MAT.bellows, colourOf: (i) => (i % 2 ? [0.46, 0.47, 0.475] : [0.2, 0.205, 0.21]), uvOf: (i) => [blend(i), hinge] });
  }
}

/** Trolley pole: unit length along +z (scaled per frame to reach the wire), 3.2 cm tube + current collector head. */
export function poleMesh() {
  const out = new Mesh(), seg = 6, r = 0.032;
  const P = [0, 0.93, 0.97, 1].map((z) => Array.from({ length: seg }, (_, k) => { const a = (k / seg) * Math.PI * 2, q = z > 0.95 ? r * 1.8 : r; return [Math.cos(a) * q, Math.sin(a) * q, z]; }));
  gridSurface(out, P, { wrap: true, matOf: (i) => (i >= 1 ? MAT.plastic : MAT.trim) });
  return out;
}

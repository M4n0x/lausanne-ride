// Car bodies: a loft along the car from each body's own side profile (key points measured d metres behind the front bumper).
// Plain arrays, no three.js (see models.js). The front and the rear end are bowed in plan and leaned back by height, so a nose
// has a bumper, a lamp line and a bonnet edge; the lamps, grilles, panel gaps and trims on it are drawn by the material from
// panelData(). No maker's badge anywhere.
import { TYPES, CARS, PLATE_UV } from './format.js';
import { MAT, Mesh, gridSurface, wheelMesh, wheelMatrices, cutArch, archStations } from './models.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** polyline through [d, y] keys */
const line = (K) => (d) => {
  if (d <= K[0][0]) return K[0][1];
  for (let k = 1; k < K.length; k++) if (d <= K[k][0]) return K[k - 1][1] + ((K[k][1] - K[k - 1][1]) * (d - K[k - 1][0])) / Math.max(1e-6, K[k][0] - K[k - 1][0]);
  return K[K.length - 1][1];
};
const rounded = (f, r, L) => (d) => { let s = 0; for (const t of [-1, -0.5, 0, 0.5, 1]) s += f(clamp(d + t * r, 0, L)); return s / 5; };

/**
 * top: bonnet, windscreen, roof, rear glass, tail (without the 4 cm crown); ws / rw: windscreen and rear window [from, to];
 * side: side glass [from, to]; b: B pillar; c: C pillar (paint); belt: height of the belt line front → rear; clear: sills;
 * head: [y0, y1, inner x, rise outwards], tail: [y0, y1, inner x, wrap round the corner], sig: tail light 0 strip, 1 ring,
 * 2 bar across; grille: [half width, y0, y1] (0 = none), intake: [y0, y1]; plate: rear plate [y, kind]; wheel: rim kind
 */
const BODIES = {
  hatch: { top: [[0, 0.75], [0.35, 0.86], [1.02, 0.97], [1.82, 1.36], [2.3, 1.42], [3.2, 1.41], [3.85, 1.35], [3.92, 1.32], [4.16, 1.0], [4.28, 0.96]],
    ws: [1.02, 1.82], rw: [3.9, 4.16], side: [1.14, 3.36], b: 2.3, belt: [0.92, 1.0], clear: 0.17,
    head: [0.61, 0.735, 0.4, 0.03], tail: [0.82, 0.96, 0.46, 0.3], sig: 0, grille: [0.42, 0.655, 0.7], intake: [0.28, 0.44], plate: [0.72, 'wide'], wheel: 0 },
  sedan: { top: [[0, 0.72], [0.4, 0.84], [1.24, 0.96], [2.08, 1.33], [2.6, 1.39], [3.1, 1.37], [3.35, 1.31], [3.98, 1.05], [4.55, 1.03], [4.71, 0.98]],
    ws: [1.24, 2.08], rw: [3.33, 3.97], side: [1.36, 3.74], b: 2.55, c: [3.3, 3.37], belt: [0.92, 0.98], clear: 0.15,
    head: [0.6, 0.715, 0.44, 0.02], tail: [0.8, 0.93, 0.4, 0.34], sig: 1, grille: [0.36, 0.45, 0.68], intake: [0.24, 0.36], plate: [0.68, 'wide'], wheel: 1 },
  estate: { top: [[0, 0.74], [0.4, 0.85], [1.14, 0.97], [1.95, 1.37], [2.5, 1.43], [3.9, 1.42], [4.25, 1.37], [4.31, 1.34], [4.54, 1.0], [4.69, 0.96]],
    ws: [1.14, 1.95], rw: [4.29, 4.54], side: [1.26, 4.14], b: 2.42, c: [3.32, 3.42], belt: [0.93, 1.0], clear: 0.16,
    head: [0.61, 0.735, 0.44, 0.02], tail: [0.84, 0.97, 0.42, 0.3], sig: 1, grille: [0.4, 0.52, 0.71], intake: [0.26, 0.38], plate: [0.74, 'wide'], wheel: 0, rails: true },
  suv: { top: [[0, 0.9], [0.3, 1.01], [1.06, 1.1], [1.75, 1.53], [2.2, 1.62], [3.7, 1.6], [4.0, 1.54], [4.07, 1.51], [4.33, 1.13], [4.51, 1.08]],
    ws: [1.06, 1.75], rw: [4.05, 4.33], side: [1.17, 3.93], b: 2.28, c: [3.18, 3.28], belt: [1.06, 1.13], clear: 0.22,
    head: [0.76, 0.875, 0.42, 0.02], tail: [0.93, 1.07, 0.44, 0.3], sig: 1, grille: [0.42, 0.64, 0.84], intake: [0.34, 0.5], plate: [0.8, 'wide'], wheel: 1, clad: true, rails: true },
  van: { top: [[0, 0.94], [0.22, 1.04], [0.74, 1.15], [1.36, 1.82], [1.7, 1.93], [4.8, 1.95], [5.0, 1.91], [5.05, 1.88]],
    ws: [0.74, 1.36], side: [0.94, 1.9], b: 1.98, belt: [1.08, 1.1], clear: 0.22,
    head: [0.72, 0.9, 0.54, 0.05], tail: [0.72, 1.22, 0.8, 0.07], grille: [0.5, 0.78, 0.86], intake: [0.36, 0.56], plate: [0.56, 'wide'], wheel: 3, box: true },
  city: { top: [[0, 0.78], [0.25, 0.89], [0.7, 0.98], [1.26, 1.34], [1.65, 1.44], [2.5, 1.42], [2.98, 1.32], [3.05, 1.29], [3.34, 0.97], [3.57, 0.9]],
    ws: [0.7, 1.26], rw: [3.03, 3.33], side: [0.84, 2.78], b: 1.98, belt: [0.95, 0.99], clear: 0.17, two: true,
    head: [0.6, 0.77, 0.5, 0.0], tail: [0.72, 0.9, 0.62, 0.1], sig: 1, grille: [0, 0, 0], intake: [0.3, 0.42], plate: [0.55, 'wide'], wheel: 2 },
  supermini: { top: [[0, 0.75], [0.3, 0.86], [0.96, 0.95], [1.72, 1.33], [2.2, 1.4], [3.0, 1.38], [3.6, 1.31], [3.67, 1.28], [3.91, 0.98], [4.05, 0.93]],
    ws: [0.96, 1.72], rw: [3.65, 3.91], side: [1.08, 3.2], b: 2.18, belt: [0.92, 1.0], clear: 0.16,
    head: [0.61, 0.735, 0.4, 0.035], tail: [0.78, 0.93, 0.4, 0.26], sig: 1, grille: [0.4, 0.56, 0.7], intake: [0.26, 0.4], plate: [0.5, 'tall'], wheel: 2 },
  'suv-small': { top: [[0, 0.87], [0.28, 0.98], [0.97, 1.06], [1.66, 1.44], [2.1, 1.53], [3.2, 1.51], [3.7, 1.43], [3.77, 1.4], [4.02, 1.06], [4.18, 1.01]],
    ws: [0.97, 1.66], rw: [3.75, 4.02], side: [1.09, 3.42], b: 2.2, belt: [1.02, 1.12], clear: 0.21,
    head: [0.73, 0.85, 0.42, 0.03], tail: [0.86, 1.01, 0.36, 0.28], sig: 2, grille: [0.4, 0.68, 0.8], intake: [0.32, 0.5], plate: [0.72, 'wide'], wheel: 0, clad: true },
  'suv-large': { top: [[0, 0.96], [0.32, 1.08], [1.28, 1.17], [2.0, 1.62], [2.5, 1.72], [4.1, 1.7], [4.4, 1.64], [4.47, 1.61], [4.72, 1.18], [4.9, 1.12]],
    ws: [1.28, 2.0], rw: [4.45, 4.72], side: [1.4, 4.33], b: 2.55, c: [3.56, 3.67], belt: [1.12, 1.18], clear: 0.23,
    head: [0.8, 0.92, 0.5, 0.0], tail: [0.92, 1.08, 0.42, 0.3], sig: 1, grille: [0.42, 0.6, 0.92], intake: [0.34, 0.5], plate: [0.8, 'wide'], wheel: 1, clad: true, rails: true },
  delivery: { top: [[0, 1.02], [0.22, 1.12], [0.64, 1.26], [1.26, 2.02], [1.6, 2.36], [2.1, 2.53], [5.4, 2.56], [5.57, 2.53], [5.6, 2.5]],
    ws: [0.64, 1.26], side: [0.86, 1.74], b: 1.84, belt: [1.16, 1.2], clear: 0.24,
    head: [0.78, 1.0, 0.6, 0.06], tail: [0.7, 1.05, 0.86, 0.06], grille: [0.5, 0.7, 0.92], intake: [0.4, 0.56], plate: [0.56, 'wide'], wheel: 3, box: true },
  ev: { top: [[0, 0.67], [0.35, 0.79], [1.08, 0.92], [2.0, 1.33], [2.5, 1.4], [3.0, 1.38], [3.25, 1.32], [4.14, 1.03], [4.58, 1.01], [4.69, 0.97]],
    ws: [1.08, 2.0], rw: [3.22, 4.12], side: [1.24, 3.78], b: 2.5, belt: [0.9, 0.97], clear: 0.15,
    head: [0.6, 0.69, 0.42, 0.045], tail: [0.82, 0.94, 0.42, 0.3], sig: 0, grille: [0, 0, 0], intake: [0.24, 0.36], plate: [0.68, 'wide'], wheel: 1 },
};

function spec(type) {
  const T = TYPES[type], B = BODIES[T.name], L = T.L;
  if (!B) throw new Error(`no body for ${T.name}`);
  const top = rounded(line(B.top), 0.05, L), h0 = B.top[0][1], t0 = B.top[B.top.length - 1][1];
  return {
    ...B, T, L, top, top0: B.top, mid: T.FO + T.WB / 2, axles: [T.FO, T.FO + T.WB],
    beltAt: (d) => B.belt[0] + (B.belt[1] - B.belt[0]) * smooth(B.ws[0], B.box ? L : (B.rw?.[1] ?? L), d),
    bot: line([[0, B.clear + 0.05], [0.5, B.clear], [L - 0.55, B.clear], [L, B.clear + 0.13]]),
    // how far the nose and the tail stand back at a height
    nose: line([[B.clear, 0.14], [0.36, 0.015], [0.5, 0], [h0 - 0.15, 0.02], [h0 - 0.05, 0.065], [h0, 0.12], [h0 + 0.15, 0.2]]),
    rear: B.box ? line([[0.3, 0.06], [0.45, 0], [0.62, 0], [0.7, 0.03], [2.6, 0.07]]) : line([[B.clear, 0.16], [0.4, 0.015], [0.55, 0], [t0 - 0.24, 0.025], [t0 - 0.03, 0.05], [t0 + 0.1, 0.1]]),
    tumble: B.box ? 0.12 : 0.23, rf: B.box ? 0.4 : 0.5, rr: B.box ? 0.1 : 0.32,
  };
}

/** Half cross-section (right side) d metres behind the front bumper: [x, y] × 14, from the middle of the floor to the middle of the roof. */
function section(s, d) {
  const { T, L } = s;
  const arc = (q, r, p) => (q >= r ? 1 : Math.pow(Math.max(0, 1 - Math.pow((r - q) / r, p)), 1 / p));
  const plan = Math.min(arc(d, s.rf, 2.5), arc(L - d, s.rr, s.box ? 3 : 2.6)) * (1 - 0.03 * clamp(1 - d / 1.1, 0, 1) ** 2 - (s.box ? 0 : 0.05 * clamp(1 - (L - d) / 1.1, 0, 1) ** 2));
  const w = (T.W / 2) * plan, zb = s.bot(d), zt = s.top(d), zl = Math.min(s.beltAt(d), zt - 0.006), g = zt - zl, k = smooth(0.02, 0.25, g);
  const rw = Math.max(0, w - s.tumble * plan), rwE = w - 0.13 * plan + (rw - (w - 0.13 * plan)) * k, h = zl - zb, crown = 0.03 + 0.01 * k;
  const gb = Math.max(0, w - (0.05 + 0.03 * k) * plan), gt = rwE + 0.03 * k;
  return [
    [0, zb], [Math.max(0, w - 0.24), zb], [Math.max(0, w - 0.07 * plan), zb + 0.02], [Math.max(0, w - 0.022 * plan), zb + 0.17 * h],
    [w - 0.012 * plan, zb + 0.44 * h], [w, zl - 0.2 * h], [w - 0.012 * plan, zl - 0.09 * h], [w - 0.045 * plan, zl - 0.004],
    [gb, zl + 0.012 * k], [(gb + gt) / 2 + 0.024 * k, (zl + zt) / 2], [gt, zt - 0.045 * k],
    [rwE, zt], [rwE * 0.55, zt + crown * 0.8], [0, zt + crown],
  ];
}

function stations(s, lod) {
  const { L, T } = s, set = new Set(), add = (...a) => { for (const d of a) if (d >= 0 && d <= L) set.add(+d.toFixed(3)); };
  const glass = [...s.ws, ...(s.rw ?? []), ...s.side];
  if (lod === 2) { add(0, 0.1, ...s.ws, s.b, ...(s.rw ?? [L - 0.3]), L - 0.09, L, ...(s.box ? [1.7] : [])); return [...set].sort((a, b) => a - b); }
  for (const e of lod === 0 ? [0, 0.005, 0.018, 0.045, 0.09, 0.15, 0.24, 0.36] : [0, 0.03, 0.12, 0.3]) add(e);
  for (const e of lod === 0 ? [0, 0.005, 0.018, 0.045, 0.09, 0.15, 0.24] : [0, 0.03, 0.12]) add(L - e);
  for (let d = 0.5; d < L - 0.3; d += lod === 0 ? 0.2 : 0.62) add(d);
  add(...glass, s.b - 0.045, s.b + 0.045, ...(s.c ?? []));
  if (lod === 0) for (const e of glass) add(e - 0.03, e + 0.03);
  for (const [d] of s.top0 ?? []) add(d);
  for (const a of s.axles) for (const e of archStations(T.R + 0.045, lod === 0 ? 12 : 5)) add(a + e);
  return [...set].sort((a, b) => a - b).filter((d, i, A) => i === 0 || i === A.length - 1 || d - A[i - 1] > 0.0035);
}

/**
 * What the material needs to draw on each body, PANEL_VEC4 vec4 per body index, in model space (z = d − mid):
 *   0 [door front edge, B pillar, rear edge of the last door above the arch, … below it]   1 [arch dog-leg y, belt y, sill y, half width]
 *   2 [cowl z, bonnet edge y, rear end z, tailgate bottom y]   3 [front end z, box body, fuel flap z, tailgate front z]
 *   4 [head y0, y1, tail y0, y1]   5 [head inner x, tail inner x, tail wrap, tail light kind]
 *   6 [grille half width, y0, y1, top of the black lower bumper]   7 [intake y0, y1, headlamp rise, wheel arch radius]
 *   8 [half wheelbase, clad, wheel radius, front end z of the driver's head]
 */
export const PANEL_VEC4 = 9;
export function panelData() {
  const out = new Float32Array(PANEL_VEC4 * 4 * CARS.length);
  CARS.forEach((type, k) => {
    const s = spec(type), T = s.T, Z = (d) => d - s.mid;
    const last = s.box ? Math.min(s.b + 1.3, s.axles[1] - T.R - 0.12) : s.two ? s.b : s.c ? (s.c[0] + s.c[1]) / 2 : s.side[1];
    out.set([
      Z(s.axles[0] + T.R + 0.12), Z(s.b), Z(last), Z(s.two ? s.b : Math.min(last, s.axles[1] - T.R - 0.09)),
      s.box ? 0 : 2 * T.R + 0.1, s.beltAt(s.b) - 0.012, s.clear + 0.1, T.W / 2,
      Z(s.ws[0] - 0.03), s.head[1] + 0.02, Z(s.L), s.box ? 0.6 : Math.min(s.tail[0] - 0.06, s.plate[0] - 0.12),
      Z(0), s.box ? 1 : 0, Z(s.axles[1] + 0.05), Z(Math.min(s.L - 0.3, s.rw?.[1] ?? s.L)),
      ...s.head.slice(0, 2), ...s.tail.slice(0, 2), s.head[2], s.tail[2], s.tail[3], s.sig ?? 0,
      ...s.grille, s.clear + (s.clad ? 0.22 : 0.1), ...s.intake, s.head[3], T.R + 0.045,
      T.WB / 2, s.clad ? 1 : 0, T.R, Z(s.b - 0.38),
    ], k * PANEL_VEC4 * 4);
  });
  return out;
}

/** Geometry of a car type at an LOD. lod 0 without wheels = for moving cars near the camera (their wheels are instances). */
export function vehicleMesh(type, lod, { wheels = true } = {}) {
  const s = spec(type), { T, L } = s, W = T.W / 2, body = CARS.indexOf(type);
  const ds = stations(s, lod);
  const keep = [[...Array(14).keys()], [0, 2, 3, 5, 6, 7, 8, 10, 11, 12, 13], [0, 3, 5, 7, 10, 11, 13]][lod], nk = keep.length;
  const ring = [...keep, ...keep.slice(1, -1).reverse()], n = ring.length;
  const arch = [];
  const P = ds.map((d) => {
    const pts = section(s, d), w = Math.max(...pts.map((p) => p[0]));
    arch.push(lod < 2 && s.axles.some((a) => cutArch(pts, w, d - a, T.R, T.R + 0.045, 0.27, 6)));
    const kf = clamp(1 - d / 0.6, 0, 1) ** 2, kr = clamp(1 - (L - d) / 0.45, 0, 1) ** 2;
    return ring.map((k, j) => { const [x, y] = pts[k]; return [x * (j < nk ? 1 : -1), y, d - s.mid + kf * s.nose(y) - kr * s.rear(y)]; });
  });
  const inR = (d, r, m = 0) => !!r && d > r[0] + m && d < r[1] - m;
  const matOf = (i, j) => {
    const j2 = (j + 1) % n, ka = ring[j], kb = ring[j2], lo = Math.min(ka, kb), hi = Math.max(ka, kb), d = (ds[i] + ds[i + 1]) / 2;
    if (lo <= 2 && hi <= 3 && (arch[i] || arch[i + 1])) return MAT.well;
    if (lo === 0 && hi <= 3) return MAT.under;
    if (lo >= 7 && hi <= 11 && inR(d, s.side)) {                     // side glass between a seal at the belt and one under the roof
      if (Math.abs(d - s.b) < 0.045) return MAT.trim;
      if (s.c && d > s.c[0] && d < s.c[1]) return lod < 2 ? MAT.trim : MAT.glass;
      if (lo === 7 && hi === 8) return MAT.trim;
      if (hi === 11 && lo === 10) return s.box ? MAT.paint : MAT.trim;
      return lod === 0 && (d - s.side[0] < 0.03 || s.side[1] - d < 0.03) ? MAT.trim : MAT.glass;
    }
    if (lo >= 11 && (inR(d, s.ws) || inR(d, s.rw))) {
      const r = inR(d, s.ws) ? s.ws : s.rw;
      return lod === 0 && (d - r[0] < 0.03 || r[1] - d < 0.03) ? MAT.trim : MAT.glass;
    }
    return MAT.paint;
  };
  const M = ds.slice(0, -1).map((_, i) => ring.map((_k, j) => matOf(i, j)));
  const out = new Mesh();
  gridSurface(out, P, {
    wrap: true, crease: 0.62, flip: true, matOf: (i, j) => M[i][j],
    colourOf: (i, j, mat) => (mat !== MAT.paint ? null : [0.72 + 0.28 * smooth(0.12, 0.55, P[i][j][1]), 0.02 + 0.34 * (1 - smooth(0.15, 0.7, P[i][j][1])), 0.1 * (body + 1)]),
    // glass on the edge of a pane gets uv.x = 1, inner vertices 0: the material draws the black band round the pane from it
    uvOf: (i, j, mat) => {
      if (mat !== MAT.glass) return null;
      for (const ii of [i - 1, i]) for (const jj of [j - 1, j]) if (M[ii]?.[(jj + n) % n] !== MAT.glass) return [1, 0];
      return [0, 0];
    },
  });
  if (lod <= 1) { mirrors(out, s, lod); plates(out, s, lod); }
  if (lod === 0 && s.rails) rails(out, s);
  if (lod <= 1) {                                                     // deep shade on the ground under the floor
    const x = W - 0.2, z0 = 0.42 - s.mid, z1 = L - 0.36 - s.mid, q = [[-x, z0], [-x, z1], [x, z1], [x, z0]].map(([a, z]) => out.vert([a, 0.012, z], [0, 1, 0], MAT.shade));
    out.tri(q[0], q[1], q[2]); out.tri(q[0], q[2], q[3]);
  }
  if (wheels) {
    const wm = wheelMesh(lod, { kind: s.wheel });
    for (const m of wheelMatrices(type)) { if (lod === 2) m[3] = Math.sign(m[3]) * (W - 0.09); out.append(wm, m); }
  }
  for (let i = 3; i < out.pbr.length; i += 4) if (out.pbr[i] === MAT.glass.p[3]) out.pbr[i] = 20 + body;
  return out;
}
/** rim kind of a type (models.js wheelMesh) */
export const wheelKind = (type) => BODIES[TYPES[type].name].wheel;

/** roof rails of estates and SUVs */
function rails(out, s) {
  const d0 = s.ws[1] + 0.2, d1 = s.side[1] - 0.1, N = 8;
  for (const side of [-1, 1]) {
    const P = Array.from({ length: N + 1 }, (_, k) => {
      const d = d0 + ((d1 - d0) * k) / N, sec = section(s, d), x = side * (sec[11][0] - 0.02), up = k === 0 || k === N ? -0.01 : 0.035;
      return [[-0.014, 0], [0.014, 0], [0.012, 0.022], [-0.012, 0.022]].map(([a, h]) => [x + a, sec[11][1] + up + h, d - s.mid]);
    });
    gridSurface(out, P, { wrap: true, crease: 0.7, flip: true, matOf: () => MAT.trim });
  }
}

/**
 * Door mirrors: a black sail plate on the door at the front corner of the side window, a short arm out of it
 * and a body-coloured housing (rounded, deeper at the front, flat at the back) with the mirror glass in its
 * rear face. The sail and arm start inside the door skin, so the mirror is visibly mounted.
 */
function mirrors(out, s, lod) {
  const { T } = s;
  const W = T.W / 2;
  const d = Math.max(s.ws[0] + 0.16, s.side[0] + 0.08), yB = s.beltAt(d);
  const zc = d - s.mid + 0.03;                       // housing centre (slightly behind the window corner)
  const xIn = W - 0.03, xOut = W + 0.165;            // housing span (outer edge ≤ W/2 + 0.17: placement MIRROR)
  const yc = yB + (s.box ? 0.16 : 0.1), ay = s.box ? 0.13 : 0.075, az = 0.06;
  const segs = lod === 0 ? 12 : 6, rows = lod === 0 ? 7 : 4;
  const se = (c, e) => Math.sign(c) * Math.pow(Math.abs(c), e);
  const mirror = MAT.mirror;
  for (const side of [1, -1]) {
    // housing: superellipse rings swept outwards, both ends rounded
    const P = [];
    for (let a = 0; a <= rows; a++) {
      const t = a / rows;                                     // 0 inner end → 1 outer end
      const k = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * t - 1), 5)), 1 / 5);
      const x = xIn + (xOut - xIn) * t;
      const sy = ay * (0.86 + 0.14 * t) * k, sz = az * (1 - 0.25 * t) * k; // a little taller and slimmer outboard
      const row = [];
      for (let b = 0; b < segs; b++) {
        const ph = (b / segs) * Math.PI * 2;
        const cy = Math.cos(ph), cz = Math.sin(ph);
        // back face (+z) flat, front face round
        const zz = cz > 0 ? se(cz, 0.35) * sz * 0.55 : cz * sz * 1.25;
        row.push([side * x, yc + se(cy, 0.55) * sy, zc + zz]);
      }
      P.push(row);
    }
    gridSurface(out, P, { wrap: true, flip: side > 0, matOf: () => MAT.paint, colourOf: () => [0.95, 0.05, 0] });
    // mirror glass: a flat pane in the back face
    const zg = zc + az * 0.55 * 0.97 + 0.003, gx0 = xIn + 0.035, gx1 = xOut - 0.03, gy0 = yc - ay * 0.68, gy1 = yc + ay * 0.72;
    const n = [0, 0, 1];
    const q = [[gx0, gy0], [gx1, gy0], [gx1, gy1], [gx0, gy1]].map(([x, y]) => out.vert([side * x, y, zg], n, mirror));
    if (side > 0) { out.tri(q[0], q[1], q[2]); out.tri(q[0], q[2], q[3]); } else { out.tri(q[0], q[2], q[1]); out.tri(q[0], q[3], q[2]); }
    // sail plate + arm (black): from inside the door skin at the belt line to under the housing
    const x0 = W - 0.12, x1 = xIn + 0.05, y0 = yB - 0.02, y1 = yc - 0.01, z0 = zc - 0.09, z1 = zc + 0.035;
    const B = (x, y, z) => [side * x, y, z];
    const c = [B(x0, y0, z0), B(x1, y1 - 0.035, z0 + 0.035), B(x1, y1 - 0.035, z1), B(x0, y0, z1),
      B(x0, y1 + 0.02, z0 + 0.02), B(x1, y1, z0 + 0.04), B(x1, y1, z1), B(x0, y1 + 0.02, z1)];
    const face = (a, b, cc, d, nn) => {
      const nv = [side * nn[0], nn[1], nn[2]];
      const i = [a, b, cc, d].map((k) => out.vert(c[k], nv, MAT.trim));
      if (side > 0) { out.tri(i[0], i[1], i[2]); out.tri(i[0], i[2], i[3]); } else { out.tri(i[0], i[2], i[1]); out.tri(i[0], i[3], i[2]); }
    };
    face(0, 1, 2, 3, [0, -1, 0]);   // bottom
    face(4, 7, 6, 5, [0, 1, 0]);    // top
    face(0, 4, 5, 1, [0, 0, -1]);   // front
    face(3, 2, 6, 7, [0, 0, 1]);    // back
    face(1, 5, 6, 2, [1, 0, 0]);    // outer end (under the housing)
  }
}

/**
 * Swiss plates: front 300 × 80 mm, rear 500 × 110 (wide) or 300 × 160 (tall), UVs into the plate atlas row 0 (format.js
 * PLATE_UV; the material shifts the row per car). Each sits on a black holder that reaches back into the bumper.
 */
function plates(out, s, lod) {
  const plate = (cy, w, h, front, rect) => {
    const nz = front ? -1 : 1, sx = front ? -1 : 1, bow = 0.012, set = front ? s.nose(cy) : s.rear(cy);
    const zf = front ? -s.mid + set - 0.012 : s.L - s.mid - set + 0.012, zb = zf - nz * (0.05 + bow);
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]], uv = [[0, 1], [2, 1], [2, 3], [0, 3]];
    const V = c.map(([a, b], k) => out.vert([(sx * a * w) / 2, cy + (b * h) / 2, zf], [0, 0, nz], MAT.plate, [rect[uv[k][0]], rect[uv[k][1]]]));
    out.tri(V[0], V[1], V[2]); out.tri(V[0], V[2], V[3]);
    if (lod > 0) return;
    const ring = (z, r) => c.map(([a, b]) => [sx * a * (w / 2 + r), cy + b * (h / 2 + r), z]);
    gridSurface(out, [ring(zb, 0.008), ring(zf - nz * 0.002, 0.008), ring(zf - nz * 0.002, -0.01)], { wrap: true, crease: 0.8, flip: true, matOf: () => MAT.plastic });
  };
  const [y, kind] = s.plate;
  if (kind === 'wide') plate(y, 0.5, 0.11, false, PLATE_UV.rear); else plate(y, 0.3, 0.16, false, PLATE_UV.tall);
  plate(s.grille[0] && s.grille[2] - s.grille[1] > 0.18 ? s.grille[1] - 0.05 : (s.intake[1] + s.head[0]) / 2, 0.3, 0.08, true, PLATE_UV.front);
}

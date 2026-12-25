// Procedural vehicle models (no three.js here: plain typed arrays, so the tests can check them in Node). This file: the
// materials, the mesh builder and the wheels; car bodies in cars.js, buses in bus.js.
//
// A body is a loft: cross-sections along the vehicle, each a closed ring built from a few profile curves. Normals are
// smooth within a crease angle; each quad gets a material class (paint, glass, rubber trim, ...) and the grid is split
// per class so material edges stay crisp. Wheels are lathes and can be baked into the body (parked / far LODs) or
// drawn as separate instances (moving cars near the camera).
//
// Model space: metres, x right, y up (0 = road), −z forward; origin = middle of the wheelbase.
// Output geometry: { position, normal, color, pbr, uv (Float32Array), index (Uint32Array) } where
//   color = base colour (non-paint) or (ao, dirt, panelType) for paint; pbr = (roughness, metalness, paintMask, code)
//   panelType = 0.1 × (body index + 1) on car paint: the material draws that body's panel gaps, lamps, grille and
//   trims from panelData() (cars.js) in model space, so they stay crisp at every LOD.
//   code: 0 none, 2 brake light, 4 LED display, 5–6 bus windows and panels, 8 bus face, 9 bellows, 20 + body index car glass
import { TYPES, PLATE_UV } from './format.js';

export const MAT = {
  paint: { c: [1, 0, 0], p: [0.35, 0, 1, 0] },
  seam: { c: [0.25, 0.2, 0], p: [0.6, 0, 1, 0] },
  glass: { c: [0.026, 0.03, 0.033], p: [0.03, 0, 0.5, 20] },   // tinted, clear-coated: street reflections (material.js) over a dim interior
  trim: { c: [0.018, 0.018, 0.019], p: [0.42, 0, 0, 0] },
  plastic: { c: [0.03, 0.03, 0.031], p: [0.72, 0, 0, 0] },
  under: { c: [0.02, 0.02, 0.02], p: [0.95, 0, 0, 0] },
  well: { c: [0.012, 0.012, 0.012], p: [0.97, 0, 0, 0] },
  chrome: { c: [0.75, 0.76, 0.78], p: [0.18, 1, 0, 0] },
  mirror: { c: [0.62, 0.64, 0.67], p: [0.04, 1, 0, 0] },          // door mirror glass
  head: { c: [0.24, 0.245, 0.255], p: [0.12, 1, 0.5, 0] },    // chrome reflector under a clear cover (reflects the street)
  drl: { c: [0.85, 0.85, 0.85], p: [0.1, 0, 0, 1] },
  tail: { c: [0.13, 0.006, 0.006], p: [0.08, 0, 0.5, 2] },    // deep red lens under a clear cover
  amber: { c: [0.16, 0.07, 0.012], p: [0.1, 0, 0.5, 3] },
  tyre: { c: [0.028, 0.028, 0.03], p: [0.86, 0, 0, 0] },
  rim: { c: [0.58, 0.59, 0.61], p: [0.28, 1, 0, 0] },
  rimgrey: { c: [0.2, 0.205, 0.215], p: [0.34, 1, 0, 0] },
  steel: { c: [0.24, 0.245, 0.25], p: [0.5, 0.6, 0, 0] },
  rimdark: { c: [0.03, 0.03, 0.03], p: [0.6, 0.2, 0, 0] },
  plate: { c: [0.82, 0.82, 0.8], p: [0.45, 0, 0, 0] },
  busgrey: { c: [0.16, 0.17, 0.18], p: [0.5, 0.3, 0, 0] },
  bellows: { c: [0.4, 0.405, 0.41], p: [0.85, 0, 0, 9] },   // code 9: skinned between two bus sections (material.js)
  shade: { c: [0.006, 0.006, 0.007], p: [1, 0, 0, 0] },      // the ground under a vehicle
  // tl livery (drawn by us): royal blue panels with a clear coat (pbr.z 0.5 = fixed colour + clear coat)
  tlblue: { c: [0.0137, 0.0497, 0.392], p: [0.34, 0, 0.5, 0] },
  tlmark: { c: [1, 1, 1], p: [0.34, 0, 0.5, 0] },        // decal from the plate/decal atlas (map)
  display: { c: [0.004, 0.004, 0.004], p: [0.2, 0, 0, 4] }, // LED destination display (emissive, display atlas)
  // bus close-up (LOD 0/1, BUS_TEX detail texture): code 6 = panel detail × paint / livery, 5 = glass + interior
  bpaint: { c: [1, 0, 0], p: [0.35, 0, 1, 6] },
  bblue: { c: [0.0137, 0.0497, 0.392], p: [0.34, 0, 0.5, 6] },
  bwin: { c: [0.018, 0.021, 0.024], p: [0.05, 0, 0.5, 5] },
  bdoor: { c: [0.012, 0.013, 0.014], p: [0.05, 0, 0.5, 5.25] }, // glazed door leaves (drawn, no parallax)
  bface: { c: [1, 1, 1], p: [0.3, 0, 0.5, 8] },                 // front / rear face (material.js busFace)
  rubber: { c: [0.012, 0.012, 0.013], p: [0.75, 0, 0, 0] },
  bopen: { c: [0.01, 0.01, 0.01], p: [0.9, 0, 0, 5.4] },   // open doorway: the interior, no glass
  // bus glazing: tinted, with a clear coat so the sky reads in it (pure black glass looked like holes)
  busglass: { c: [0.035, 0.042, 0.046], p: [0.05, 0, 0.5, 0] },
  screen: { c: [0.06, 0.066, 0.07], p: [0.05, 0, 0.5, 0] },      // windscreen (cab interior shows through)
};
const WHITE_UV = PLATE_UV.white; // plate texture: the top-right corner is plain white

// ------------------------------------------------------------------ geometry accumulator
export class Mesh {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.pbr = []; this.uv = []; this.idx = []; }
  get count() { return this.pos.length / 3; }
  vert(p, n, mat, uv = WHITE_UV, colour = null) {
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n[0], n[1], n[2]);
    const c = colour || mat.c;
    this.col.push(c[0], c[1], c[2]);
    this.pbr.push(mat.p[0], mat.p[1], mat.p[2], mat.p[3]);
    this.uv.push(uv[0], uv[1]);
    return this.pos.length / 3 - 1;
  }
  tri(a, b, c) { this.idx.push(a, b, c); }
  /** Append another mesh transformed by a 3×4 affine (rotation part orthonormal × uniform scale). */
  append(m, M = null) {
    const base = this.count;
    for (let i = 0; i < m.count; i++) {
      let x = m.pos[3 * i], y = m.pos[3 * i + 1], z = m.pos[3 * i + 2];
      let nx = m.nor[3 * i], ny = m.nor[3 * i + 1], nz = m.nor[3 * i + 2];
      if (M) {
        const X = M[0] * x + M[1] * y + M[2] * z + M[3], Y = M[4] * x + M[5] * y + M[6] * z + M[7], Z = M[8] * x + M[9] * y + M[10] * z + M[11];
        const NX = M[0] * nx + M[1] * ny + M[2] * nz, NY = M[4] * nx + M[5] * ny + M[6] * nz, NZ = M[8] * nx + M[9] * ny + M[10] * nz;
        const l = Math.hypot(NX, NY, NZ) || 1;
        x = X; y = Y; z = Z; nx = NX / l; ny = NY / l; nz = NZ / l;
      }
      this.pos.push(x, y, z); this.nor.push(nx, ny, nz);
    }
    this.col.push(...m.col); this.pbr.push(...m.pbr); this.uv.push(...m.uv);
    for (const i of m.idx) this.idx.push(i + base);
    return this;
  }
  build() {
    return {
      position: new Float32Array(this.pos), normal: new Float32Array(this.nor), color: new Float32Array(this.col),
      pbr: new Float32Array(this.pbr), uv: new Float32Array(this.uv), index: new Uint32Array(this.idx),
    };
  }
}

/**
 * Opens a wheel arch in a half cross-section (points from the middle of the floor up the side; 0 floor, 1 floor edge, 2 skirt,
 * 3 … last on the side) at `du` along the body from the axle: point 3 becomes the edge of the arch, 1 and 2 go `deep` inside.
 */
export function cutArch(pts, w, du, R, ra, deep, last) {
  if (Math.abs(du) >= ra) return false;
  const za = R + Math.sqrt(ra * ra - du * du);
  for (let k = 3; k <= last; k++) if (k === 3 || pts[k][1] < za) pts[k] = [Math.max(pts[k][0], w * 0.9) + 0.004, za];
  pts[1] = [Math.max(0, w - deep), pts[1][1]]; pts[2] = [Math.max(0, w - deep), za - 0.02];
  return true;
}
/** where an arch needs stations (metres from the axle): even steps round the arc, and its two ends cut square */
export function archStations(ra, n) {
  const out = [-ra - 0.004, ra + 0.004, 0.002 - ra, ra - 0.002];
  for (let k = 1; k < n; k++) out.push(-ra * Math.cos((k / n) * Math.PI));
  return out;
}

/**
 * Grid surface split by material: P[i][j] = [x, y, z] (rows i, columns j; columns wrap if `wrap`),
 * matOf(i, j) → material for the quad (i, j)-(i+1, j+1), or null to skip. Smooth normals from the whole grid;
 * with `crease` (a cosine) a corner only averages the quads around it that face its own quad's way, so edges stay edges.
 * colourOf(i, j, mat) optional per-vertex colour override (paint AO / dirt). uvOf(i, j, mat) optional.
 */
export function gridSurface(out, P, { wrap = false, matOf, colourOf = null, uvOf = null, flip = false, crease = null }) {
  const R = P.length, C = P[0].length, Cq = wrap ? C : C - 1;
  const J = (j) => (j + C) % C, F = [];               // F: area-weighted quad normals
  for (let i = 0; i < R - 1; i++) {
    const row = [];
    for (let j = 0; j < Cq; j++) {
      const a = P[i][j], b = P[i + 1][j], c = P[i + 1][J(j + 1)], d = P[i][J(j + 1)], s = flip ? -0.5 : 0.5;
      const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
      const x = (uy * vz - uz * vy) * s, y = (uz * vx - ux * vz) * s, z = (ux * vy - uy * vx) * s;
      row.push([x, y, z, Math.hypot(x, y, z)]);
    }
    F.push(row);
  }
  const normal = (i, j, own) => {
    let x = 0, y = 0, z = 0;
    for (const ii of [i - 1, i]) for (const jj of [j - 1, j]) {
      if (ii < 0 || ii > R - 2 || (!wrap && (jj < 0 || jj >= Cq))) continue;
      const f = F[ii][J(jj)];
      if (own && own[3] > 1e-12 && f[0] * own[0] + f[1] * own[1] + f[2] * own[2] < crease * f[3] * own[3]) continue;
      x += f[0]; y += f[1]; z += f[2];
    }
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  };
  const cache = new Map();
  const v = (i, j, mat, own) => {
    const n = normal(i, j, crease === null ? null : own);
    const k = `${i},${j},${mat.key},${crease === null ? '' : `${Math.round(n[0] * 200)},${Math.round(n[1] * 200)},${Math.round(n[2] * 200)}`}`;
    let id = cache.get(k);
    if (id === undefined) {
      id = out.vert(P[i][j], n, mat, uvOf ? uvOf(i, j, mat) || WHITE_UV : WHITE_UV, colourOf ? colourOf(i, j, mat) : null);
      cache.set(k, id);
    }
    return id;
  };
  for (let i = 0; i < R - 1; i++) {
    for (let j = 0; j < Cq; j++) {
      const mat = matOf(i, j);
      if (!mat) continue;
      const own = F[i][j], a = v(i, j, mat, own), b = v(i + 1, j, mat, own), c = v(i + 1, J(j + 1), mat, own), d = v(i, J(j + 1), mat, own);
      if (flip) { out.tri(a, c, b); out.tri(a, d, c); } else { out.tri(a, b, c); out.tri(a, c, d); }
    }
  }
}
for (const [k, m] of Object.entries(MAT)) m.key = k;

/** 3×4 matrices for the 4 wheels (FL, FR, RL, RR) of a type: left wheels turned 180° so the rim faces out. */
export function wheelMatrices(type) {
  const T = TYPES[type];
  const out = [];
  for (const [zc, name] of [[-T.WB / 2, 'F'], [T.WB / 2, 'R']]) {
    for (const side of [-1, 1]) {
      const x = side * (T.T / 2), sc = T.R / 0.32;
      // rotation about y by 0 (right) or π (left)
      const c = side > 0 ? 1 : -1;
      out.push([c * sc, 0, 0, x, 0, sc, 0, T.R, 0, 0, c * sc, zc]);
      void name;
    }
  }
  return out;
}

/**
 * Wheel of radius 0.32 m (scaled per type) around the x axis, rim facing +x, centre at the origin. lod 0: a tyre with
 * shoulders round a dished rim; kind 0 five double spokes, 1 ten slim dark spokes, 2 silver cover with slots, 3 steel wheel
 * with hand holes; lod 1: 14 segments, lod 2: 7 segments, flat.
 */
const RIMS = [
  { n: 5, spoke: (f) => (f > 0.06 && f < 0.26) || (f > 0.4 && f < 0.6), face: 'rim' },
  { n: 10, spoke: (f) => f < 0.4, face: 'rimgrey' },
  { n: 7, spoke: (f) => f < 0.66, face: 'rim' },
  { n: 12, spoke: (f) => f < 0.5, face: 'steel' },
];
export function wheelMesh(lod = 0, { bus = false, kind = 0 } = {}) {
  if (bus && lod === 0) return busWheelMesh();
  const R = 0.32, Wt = 0.2, K = RIMS[kind], out = new Mesh();
  const seg = lod === 0 ? 30 : lod === 1 ? 12 : 7, rr = R * 0.69;
  const lathe = (prof, matOf, flip = true) => gridSurface(out, prof.map(([r, x]) => Array.from({ length: seg }, (_, k) => { const a = (k / seg) * Math.PI * 2; return [x, r * Math.cos(a), r * Math.sin(a)]; })), { wrap: true, crease: lod === 0 ? 0.75 : null, flip, matOf });
  if (lod >= 1) {
    lathe([[rr, -Wt / 2], [R, -Wt / 2], [R, Wt / 2], [rr, Wt / 2], [rr * 0.97, Wt / 2 - 0.02], [0, Wt / 2 - 0.03]].slice(lod === 1 ? 0 : 1), (i) => (i < (lod === 1 ? 3 : 2) ? MAT.tyre : i === (lod === 1 ? 3 : 2) ? MAT.rim : lod === 1 ? MAT.rimgrey : MAT.rim));
    return out;
  }
  const o = Wt / 2, deep = kind === 3 ? 0.05 : 0.022;
  lathe([[rr, -o + 0.01], [R - 0.02, -o + 0.004], [R, -o + 0.03], [R, o - 0.03], [R - 0.02, o - 0.004], [rr + 0.02, o], [rr, o - 0.006],
    [rr - 0.012, o - 0.008], [rr - 0.02, o - deep], [rr * 0.42, o - deep - 0.004], [rr * 0.3, o - deep + 0.004], [rr * 0.16, o - deep + 0.006], [0, o - deep + 0.004]], (i, j) => {
    if (i < 6) return MAT.tyre;
    if (i <= 7) return kind === 3 ? MAT.steel : MAT.rim;               // flange
    if (i > 8) return i === 9 ? MAT[K.face] : i === 10 ? MAT[K.face] : MAT.rimdark;
    const f = ((j + 0.5) / seg) * K.n;
    return K.spoke(f - Math.floor(f)) ? MAT[K.face] : MAT.rimdark;
  });
  lathe([[rr, -o + 0.01], [0, -o + 0.03]], () => MAT.well, false);
  return out;
}

/**
 * Bus wheel (LOD 0), same unit frame as wheelMesh (R 0.32, scaled to the bus's 0.5 m): high-sidewall
 * 275/70 R22.5 tyre with a tread shoulder, deep-dish rim with 10 hand holes, 10 wheel nuts and a hub cap.
 */
function busWheelMesh() {
  const R = 0.32, Wt = 0.18, seg = 30;
  const tyre = [[R - 0.135, -Wt / 2 + 0.01], [R - 0.07, -Wt / 2], [R - 0.012, -Wt / 2 + 0.006], [R, -Wt / 2 + 0.022], [R, Wt / 2 - 0.022],
    [R - 0.012, Wt / 2 - 0.006], [R - 0.07, Wt / 2], [R - 0.128, Wt / 2 - 0.006]];
  const rr = R - 0.128;                                  // rim flange radius
  const rim = [[rr, Wt / 2 - 0.006], [rr - 0.006, Wt / 2 - 0.012], [rr - 0.012, Wt / 2 - 0.045], [0.15, Wt / 2 - 0.06], [0.112, Wt / 2 - 0.062],
    [0.082, Wt / 2 - 0.062], [0.07, Wt / 2 - 0.058], [0.05, Wt / 2 - 0.058], [0.044, Wt / 2 - 0.045], [0.0, Wt / 2 - 0.042]];
  const prof = [...tyre, ...rim.slice(1)];
  const nT = tyre.length;
  const P = prof.map(([r, x]) => {
    const row = [];
    for (let k = 0; k < seg; k++) { const a = (k / seg) * Math.PI * 2; row.push([x, r * Math.cos(a), r * Math.sin(a)]); }
    return row;
  });
  const out = new Mesh();
  gridSurface(out, P, {
    wrap: true,
    flip: true,
    matOf: (i, j) => {
      if (i < nT - 1) return MAT.tyre;
      const ia = i - (nT - 1);
      const a = ((j + 0.5) / seg) * 10, f = a - Math.floor(a);
      if (ia <= 1) return MAT.rim;                       // flange
      if (ia === 2) return MAT.rimdark;                  // well (shadowed)
      if (ia === 3) return f > 0.3 && f < 0.7 ? MAT.under : MAT.rim;   // 10 hand holes
      if (ia === 4) return MAT.rim;
      if (ia === 5) return f > 0.62 && f < 0.88 ? MAT.chrome : MAT.rim; // wheel nuts
      if (ia === 6) return MAT.rim;
      return ia >= 8 ? MAT.busgrey : MAT.rimdark;        // hub cap
    },
  });
  const inner = [[R - 0.135, -Wt / 2 + 0.01], [0.0, -Wt / 2 + 0.03]].map(([r, x]) => {
    const row = [];
    for (let k = 0; k < seg; k++) { const a = (k / seg) * Math.PI * 2; row.push([x, r * Math.cos(a), r * Math.sin(a)]); }
    return row;
  });
  gridSurface(out, inner, { wrap: true, matOf: () => MAT.well });
  return out;
}

export { busMesh, poleMesh } from './bus.js';

export { vehicleMesh, panelData, PANEL_VEC4, wheelKind } from './cars.js';

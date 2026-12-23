// Procedural vehicle models (no three.js here: plain typed arrays, so the tests can check them in Node).
//
// A body is a loft: ~60 cross-sections along the car, each a closed ring of 26 points (13 per side) built
// from a few profile curves (bottom, beltline, roof line, plan width, roof width). Smooth normals come
// from the continuous grid; each quad then gets a material class (paint, glass, rubber trim, lamps, ...)
// and the grid is split per class so material edges stay crisp while the shading stays smooth.
// Wheel arches are cut by recessing the lower body inside each arch circle. Wheels are lathes
// (tyre + 5-spoke rim) and can be baked into the body (parked / far LODs) or drawn as separate instances.
//
// Model space: metres, x right, y up (0 = road), −z forward; origin = middle of the wheelbase.
// Output geometry: { position, normal, color, pbr, uv (Float32Array), index (Uint32Array) } where
//   color = base colour (non-paint) or (ao, dirt, panelType) for paint; pbr = (roughness, metalness, paintMask, lampCode)
//   panelType = 0.1 × (car type + 1) on body paint: the material draws that type's panel gaps (doors, hood,
//   tailgate, handles, fuel flap) from panelData() in model space, so they stay crisp at every LOD.
//   lampCode: 0 none, 1 daytime running light, 2 tail / brake light, 3 turn indicator (amber, unlit), 7 car glass
//   (cars: head / tail lamps are drawn by the material on the body paint, see material.js vehicleLamps)
import { TYPES, BUS, BUS_SOLO, BUS_SECTIONS, BELLOWS, POLE_BASE, BUS_TEX, PLATE_UV } from './format.js';

export const MAT = {
  paint: { c: [1, 0, 0], p: [0.35, 0, 1, 0] },
  seam: { c: [0.25, 0.2, 0], p: [0.6, 0, 1, 0] },
  glass: { c: [0.026, 0.03, 0.033], p: [0.03, 0, 0.5, 7] },   // tinted, clear-coated: street reflections (material.js) over a dim interior
  trim: { c: [0.018, 0.018, 0.019], p: [0.42, 0, 0, 0] },
  plastic: { c: [0.03, 0.03, 0.031], p: [0.72, 0, 0, 0] },
  under: { c: [0.02, 0.02, 0.02], p: [0.95, 0, 0, 0] },
  well: { c: [0.012, 0.012, 0.012], p: [0.97, 0, 0, 0] },
  cabin: { c: [0.055, 0.056, 0.058], p: [0.85, 0, 0, 0] },        // bus interior seen through an open door
  chrome: { c: [0.75, 0.76, 0.78], p: [0.18, 1, 0, 0] },
  mirror: { c: [0.62, 0.64, 0.67], p: [0.04, 1, 0, 0] },          // door mirror glass
  head: { c: [0.24, 0.245, 0.255], p: [0.12, 1, 0.5, 0] },    // chrome reflector under a clear cover (reflects the street)
  drl: { c: [0.85, 0.85, 0.85], p: [0.1, 0, 0, 1] },
  tail: { c: [0.13, 0.006, 0.006], p: [0.08, 0, 0.5, 2] },    // deep red lens under a clear cover
  amber: { c: [0.16, 0.07, 0.012], p: [0.1, 0, 0.5, 3] },
  tyre: { c: [0.028, 0.028, 0.03], p: [0.86, 0, 0, 0] },
  rim: { c: [0.58, 0.59, 0.61], p: [0.28, 1, 0, 0] },
  rimdark: { c: [0.03, 0.03, 0.03], p: [0.6, 0.2, 0, 0] },
  plate: { c: [0.82, 0.82, 0.8], p: [0.45, 0, 0, 0] },
  livery: { c: [0.42, 0.025, 0.03], p: [0.32, 0, 0, 0] },
  busgrey: { c: [0.16, 0.17, 0.18], p: [0.5, 0.3, 0, 0] },
  bellows: { c: [0.2, 0.205, 0.21], p: [0.8, 0, 0, 0] },
  // tl livery (drawn by us): royal blue panels with a clear coat (pbr.z 0.5 = fixed colour + clear coat)
  tlblue: { c: [0.016, 0.043, 0.36], p: [0.34, 0, 0.5, 0] },
  tlmark: { c: [1, 1, 1], p: [0.34, 0, 0.5, 0] },        // decal from the plate/decal atlas (map)
  display: { c: [0.004, 0.004, 0.004], p: [0.2, 0, 0, 4] }, // LED destination display (emissive, display atlas)
  // bus close-up (LOD 0/1, BUS_TEX detail texture): code 6 = panel detail × paint / livery, 5 = glass + interior
  bpaint: { c: [1, 0, 0], p: [0.35, 0, 1, 6] },
  bblue: { c: [0.016, 0.043, 0.36], p: [0.34, 0, 0.5, 6] },
  bwin: { c: [0.018, 0.021, 0.024], p: [0.05, 0, 0.5, 5] },
  bscreen: { c: [0.018, 0.021, 0.024], p: [0.04, 0, 0.5, 5] },
  rubber: { c: [0.012, 0.012, 0.013], p: [0.75, 0, 0, 0] },
  bopen: { c: [0.01, 0.01, 0.01], p: [0.9, 0, 0, 5] },   // open doorway: the interior, no glass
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
 * Grid surface split by material: P[i][j] = [x, y, z] (rows i, columns j; columns wrap if `wrap`),
 * matOf(i, j) → material for the quad (i, j)-(i+1, j+1), or null to skip. Smooth normals from the whole grid.
 * colourOf(i, j, mat) optional per-vertex colour override (paint AO / dirt). uvOf(i, j) optional.
 */
export function gridSurface(out, P, { wrap = false, matOf, colourOf = null, uvOf = null, flip = false }) {
  const R = P.length, C = P[0].length, Cq = wrap ? C : C - 1;
  const N = P.map((row) => row.map(() => [0, 0, 0]));
  const J = (j) => (j + C) % C;
  for (let i = 0; i < R - 1; i++) {
    for (let j = 0; j < Cq; j++) {
      const q = [[i, j], [i + 1, j], [i + 1, J(j + 1)], [i, J(j + 1)]];
      for (const [a, b, c] of [[0, 1, 2], [0, 2, 3]]) {
        const A = P[q[a][0]][q[a][1]], B = P[q[b][0]][q[b][1]], Cc = P[q[c][0]][q[c][1]];
        const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = Cc[0] - A[0], vy = Cc[1] - A[1], vz = Cc[2] - A[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        if (flip) { nx = -nx; ny = -ny; nz = -nz; }
        for (const k of [a, b, c]) { const n = N[q[k][0]][q[k][1]]; n[0] += nx; n[1] += ny; n[2] += nz; }
      }
    }
  }
  for (const row of N) for (const n of row) { const l = Math.hypot(n[0], n[1], n[2]) || 1; n[0] /= l; n[1] /= l; n[2] /= l; }
  const cache = new Map();
  const v = (i, j, mat) => {
    const k = `${i},${j},${mat === null ? '' : mat.key}`;
    let id = cache.get(k);
    if (id === undefined) {
      id = out.vert(P[i][j], N[i][j], mat, uvOf ? uvOf(i, j, mat) || WHITE_UV : WHITE_UV, colourOf ? colourOf(i, j, mat) : null);
      cache.set(k, id);
    }
    return id;
  };
  for (let i = 0; i < R - 1; i++) {
    for (let j = 0; j < Cq; j++) {
      const mat = matOf(i, j);
      if (!mat) continue;
      const a = v(i, j, mat), b = v(i + 1, j, mat), c = v(i + 1, J(j + 1), mat), d = v(i, J(j + 1), mat);
      if (flip) { out.tri(a, c, b); out.tri(a, d, c); } else { out.tri(a, b, c); out.tri(a, c, d); }
    }
  }
  return N;
}
for (const [k, m] of Object.entries(MAT)) m.key = k;

// ------------------------------------------------------------------ profile helpers
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** piecewise curve through [u, v] keys with smoothstep easing between keys */
function curve(keys) {
  return (u) => {
    if (u <= keys[0][0]) return keys[0][1];
    for (let k = 1; k < keys.length; k++) {
      if (u <= keys[k][0]) {
        const [u0, v0] = keys[k - 1], [u1, v1] = keys[k];
        const t = (u - u0) / Math.max(1e-6, u1 - u0);
        const e = keys[k][2] === 'lin' ? t : t * t * (3 - 2 * t);
        return v0 + (v1 - v0) * e;
      }
    }
    return keys[keys.length - 1][1];
  };
}

/**
 * Body specs (u = metres from the rear bumper forward). Each spec: roof line (zTop), beltline (zBelt),
 * bottom (zBot), glass ranges, light heights. Proportions follow the reference models in format.js.
 */
function spec(type) {
  const T = TYPES[type];
  const L = T.L, RO = L - T.WB - T.FO;
  const s = { T, L, RO, uR: RO, uF: L - T.FO, rr: 0.42, rf: 0.55, tumble: 0.25, crown: 0.05, hoodCrown: 0.04, clear: 0.15, noseF: [0.34, 0.52, 0.4], noseR: [0.2, 0.14, 0.45] };
  switch (T.name) {
    case 'hatch':
      Object.assign(s, {
        zTop: curve([[0, 0.98], [0.06, 1.0, 'lin'], [0.1, 1.06], [0.32, 1.39], [0.7, 1.45], [1.9, 1.46], [2.2, 1.435], [3.1, 0.99], [3.6, 0.9], [4.1, 0.8], [4.28, 0.7]]),
        zBelt: curve([[0, 0.96], [0.15, 1.01], [0.8, 1.01], [3.05, 0.95], [3.6, 0.88], [4.1, 0.79], [4.28, 0.69]]),
        zBot: curve([[0, 0.38], [0.12, 0.24], [0.5, 0.16], [3.75, 0.15], [4.15, 0.22], [4.28, 0.3]]),
        ws: [2.2, 3.1], rw: [0.06, 0.36], side: [0.92, 3.04], pillars: [[1.9, 2.0, 'trim']], cPillar: [0.06, 0.92],
        head: [0.6, 0.76], tail: [0.82, 1.02], tailWrap: true, plateR: [0.5, 'tall'], rr: 0.32, tumble: 0.2, noseR: [0.15, 0.08, 0.42],
      });
      break;
    case 'sedan':
      Object.assign(s, {
        zTop: curve([[0, 0.86], [0.04, 0.95], [0.12, 1.02], [0.6, 1.06], [0.78, 1.09], [1.45, 1.38], [1.8, 1.43], [2.4, 1.43], [2.58, 1.405], [3.46, 0.98], [4.0, 0.88], [4.6, 0.76], [4.71, 0.66]]),
        zBelt: curve([[0, 0.86], [0.1, 1.0], [1.0, 1.02], [3.4, 0.96], [4.0, 0.87], [4.6, 0.75], [4.71, 0.65]]),
        zBot: curve([[0, 0.36], [0.15, 0.22], [0.6, 0.15], [4.2, 0.14], [4.6, 0.2], [4.71, 0.28]]),
        ws: [2.58, 3.46], rw: [0.8, 1.48], side: [1.3, 3.4], pillars: [[2.25, 2.35, 'trim']], cPillar: [0.8, 1.3],
        head: [0.6, 0.74], tail: [0.8, 0.98], tailWrap: false, plateR: [0.62, 'wide'],
      });
      break;
    case 'estate':
      Object.assign(s, {
        zTop: curve([[0, 0.97], [0.06, 1.0, 'lin'], [0.1, 1.06], [0.3, 1.42], [0.6, 1.46], [2.2, 1.47], [2.44, 1.44], [3.34, 0.98], [3.9, 0.88], [4.55, 0.77], [4.69, 0.67]]),
        zBelt: curve([[0, 0.96], [0.15, 1.0], [1.0, 1.0], [3.3, 0.96], [3.9, 0.87], [4.55, 0.76], [4.69, 0.66]]),
        zBot: curve([[0, 0.36], [0.12, 0.23], [0.55, 0.15], [4.15, 0.14], [4.58, 0.2], [4.69, 0.28]]),
        ws: [2.44, 3.34], rw: [0.06, 0.34], side: [0.42, 3.28], pillars: [[2.2, 2.3, 'trim'], [0.8, 0.92, 'paint']], cPillar: [0.06, 0.42],
        head: [0.6, 0.74], tail: [0.84, 1.04], tailWrap: true, plateR: [0.52, 'wide'], rr: 0.3, tumble: 0.19, noseR: [0.14, 0.07, 0.42],
      });
      break;
    case 'suv':
      Object.assign(s, {
        zTop: curve([[0, 1.08], [0.06, 1.12, 'lin'], [0.1, 1.18], [0.34, 1.6], [0.7, 1.655], [2.2, 1.66], [2.4, 1.63], [3.15, 1.14], [3.7, 1.05], [4.4, 0.96], [4.51, 0.86]]),
        zBelt: curve([[0, 1.08], [0.15, 1.13], [1.0, 1.14], [3.1, 1.11], [3.7, 1.04], [4.4, 0.95], [4.51, 0.85]]),
        zBot: curve([[0, 0.48], [0.14, 0.32], [0.5, 0.21], [3.9, 0.2], [4.38, 0.28], [4.51, 0.36]]),
        ws: [2.4, 3.15], rw: [0.07, 0.36], side: [0.44, 3.09], pillars: [[2.05, 2.17, 'trim'], [0.78, 0.9, 'paint']], cPillar: [0.07, 0.44],
        head: [0.78, 0.92], tail: [0.95, 1.14], tailWrap: true, plateR: [0.62, 'wide'], clad: true, clear: 0.2, tumble: 0.2, noseF: [0.34, 0.68, 0.48],
      });
      break;
    case 'van':
      Object.assign(s, {
        zTop: curve([[0, 1.9], [0.05, 1.97], [0.2, 1.99], [3.75, 1.99], [4.0, 1.9], [4.55, 1.14], [4.85, 1.04], [5.0, 0.98], [5.05, 0.86]]),
        zBelt: curve([[0, 1.9], [0.05, 1.97], [2.72, 1.98], [2.88, 1.12], [4.5, 1.1], [4.85, 1.02], [5.05, 0.86]]),
        zBot: curve([[0, 0.45], [0.1, 0.3], [0.4, 0.2], [4.6, 0.2], [4.95, 0.28], [5.05, 0.36]]),
        ws: [3.98, 4.6], rw: [0, 0], side: [2.9, 4.54], pillars: [], cPillar: null,
        head: [0.82, 0.98], tail: [0.62, 1.22], tailVertical: true, plateR: [0.5, 'wide'], tumble: 0.1, clear: 0.2, rr: 0.18, rf: 0.4, noseF: [0.3, 0.72, 0.45], noseR: [0.08, 0.06, 0.4],
      });
      break;
    default: throw new Error(`no spec for ${T.name}`);
  }
  return s;
}

/** sorted unique stations with extra density at the ends, wheel arches, pillars and seams */
function stations(s, lod) {
  const L = s.L;
  const set = new Set();
  const step = lod === 0 ? 0.13 : lod === 1 ? 0.34 : 0.9;
  for (let u = 0; u <= L + 1e-6; u += step) set.add(+u.toFixed(4));
  const ends = lod === 0 ? [0, 0.004, 0.015, 0.035, 0.065, 0.11, 0.17, 0.25] : lod === 1 ? [0, 0.01, 0.05, 0.14] : [0, 0.02];
  for (const e of ends) { set.add(e); set.add(+(L - e).toFixed(4)); }
  if (lod <= 1) {
    const ra = s.T.R + 0.06;
    const n = lod === 0 ? 14 : 6;
    for (const uw of [s.uR, s.uF]) for (let k = 0; k <= n; k++) set.add(+(uw - ra + (2 * ra * k) / n).toFixed(4));
    for (const k of ['ws', 'rw', 'side', 'cPillar', 'rearGlass']) if (s[k]) for (const u of s[k]) { set.add(u); if (lod === 0) { set.add(+(u + 0.03).toFixed(4)); set.add(+(u - 0.03).toFixed(4)); } }
    for (const p of s.pillars) { set.add(p[0]); set.add(p[1]); }
  }
  return [...set].filter((u) => u >= 0 && u <= L).sort((a, b) => a - b);
}

/**
 * Panel gaps per car type for the material (uniform vec4 uPanels[4 × CAR_TYPES]), model space (z = −(u − uMid)):
 *   [zA door front, zB B pillar, zCh rear door rear edge above the arch, zCl … below it],
 *   [yArch (dog-leg height), yBelt, ySill, half width], [zCowl, yHood front edge, zRear end, yTailgate bottom],
 *   [zFront end, van flag (rear door split, no fuel flap), zFuel flap, zDeck (rear lid starts)],
 *   lamps: [head y0, y1, tail y0, y1], [head inner x, tail inner x, tail wrap onto the flank (m), vertical tail (van)]
 */
export const PANEL_VEC4 = 7;
export function panelData() {
  const out = new Float32Array(PANEL_VEC4 * 4 * 5);
  for (let t = 0; t < 5; t++) {
    const s = spec(t), T = s.T, uMid = s.RO + T.WB / 2, Z = (u) => -(u - uMid);
    const van = T.name === 'van';
    const trim = s.pillars.find((p) => p[2] === 'trim'), paint = s.pillars.find((p) => p[2] === 'paint');
    const uA = s.uF - T.R - 0.14;
    const uB = van ? s.side[0] - 0.04 : (trim[0] + trim[1]) / 2;
    const uCh = van ? 1.7 : paint ? (paint[0] + paint[1]) / 2 : s.side[0];
    const uCl = van ? 1.7 : Math.max(uCh, s.uR + T.R + 0.1);
    const ySill = s.zBot(uMid) + s.clear - 0.15 + 0.1;
    out.set([
      Z(uA), Z(uB), Z(uCh), Z(uCl),
      van ? 0 : 2 * T.R + 0.1, s.zBelt(uMid) - 0.015, ySill, T.W / 2,
      Z(s.ws[1] + 0.04), s.head[1] + 0.025, Z(0), van ? 0.55 : s.tail[0] - 0.05,
      Z(s.L), van ? 1 : 0, Z(s.uR - 0.05), Z(Math.max(0.3, s.rw[0])),
      s.head[0], s.head[1], s.tail[0], s.tail[1],
      0.5 * T.W / 2, T.W / 2 - (van ? 0.15 : s.tailWrap ? 0.44 : 0.56), van ? 0.08 : s.tailWrap ? 0.3 : 0.16, van ? 1 : 0,
      van ? 0.5 : 0.4, s.noseF[2], s.clad ? 0.42 : 0.3, 0,
    ], t * PANEL_VEC4 * 4);
  }
  return out;
}


/** Build the half-section points (right side) at station u. Returns [[x, z, flag], …], flag 1 = recessed in a wheel well. */
function section(s, u) {
  const { T, L } = s;
  const W = T.W / 2;
  const pe = 2.6;
  const endR = (d, r) => (d >= r ? 1 : Math.pow(Math.max(0, 1 - Math.pow((r - d) / r, pe)), 1 / pe));
  const plan = Math.min(endR(u, s.rr), endR(L - u, s.rf));
  const w = W * plan;
  // nose / tail: round the end faces in side view (elliptic drop of the top, rise of the bottom)
  let zb = s.zBot(u) + (u > 0.6 && u < L - 0.6 ? s.clear - 0.15 : 0);
  let zl = s.zBelt(u), zt = Math.max(s.zTop(u), zl + 0.005);
  for (const [d, [n, top, botZ], front] of [[L - u, s.noseF, true], [u, s.noseR, false]]) {
    if (d >= n) continue;
    const k = 1 - Math.sqrt(Math.max(0, 1 - ((n - d) / n) ** 2)); // 0 where the nose starts → 1 at the tip
    const tTop = front ? Math.min(zt, top) : zt - top;
    zt -= (zt - tTop) * k;
    if (zl > zt - 0.005) zl = zt - 0.005;
    zb += Math.max(0, botZ - zb) * k;
  }
  const g = zt - zl, gs = smooth(0.02, 0.25, g);
  const rw = Math.max(0, w - s.tumble * plan);
  const rwE = (w - 0.1) + (rw - (w - 0.1)) * gs;
  const crown = s.hoodCrown + (s.crown - s.hoodCrown) * gs;
  const g8 = [Math.max(0, w - 0.07 * plan), zl + 0.012 * gs];
  const g10 = [rwE + 0.035 * gs, zt - 0.05 * gs];
  const h = Math.max(0.05, zl - zb);
  const P = [
    [0, zb], [Math.max(0, w - 0.26), zb], [Math.max(0, w - 0.08 * plan), zb + 0.04 * plan], [w - 0.025 * plan, zb + Math.min(0.13, 0.3 * h)],
    [w - 0.004 * plan, zb + 0.36 * h], [w + 0.008 * plan, zb + 0.66 * h], [w - 0.008 * plan, zl - Math.min(0.07, 0.2 * h)], [w - 0.045 * plan, zl - 0.005],
    g8, [(g8[0] + g10[0]) / 2 + 0.02 * gs, (g8[1] + g10[1]) / 2], g10,
    [rwE, zt], [rwE * 0.55, zt + crown * 0.8], [0, zt + crown],
  ];
  const out = P.map(([x, z]) => [x, z, 0]);
  // wheel arches
  for (const uw of [s.uR, s.uF]) {
    const ra = T.R + 0.06, du = u - uw;
    if (Math.abs(du) >= ra) continue;
    const za = T.R + Math.sqrt(ra * ra - du * du);
    let top = -1;
    for (let k = 2; k <= 6; k++) if (out[k][1] < za) top = k;
    if (top < 0) continue;
    for (let k = 1; k < top; k++) { out[k][0] = Math.max(0, w - 0.3); out[k][2] = 1; if (k > 1) out[k][1] = Math.min(out[k][1], za - 0.02); }
    out[1][1] = Math.min(out[1][1], zb);
    out[top][1] = za;
    out[top][0] = w + 0.004;
    out[top][2] = 2; // arch lip
  }
  return out;
}
const HALF = 14;

function bodyMesh(type, lod, { wheels = true } = {}) {
  const s = spec(type);
  const { T, L } = s;
  const us = stations(s, lod);
  // section index subsets per LOD
  const keepIdx = lod === 0 ? [...Array(HALF).keys()] : lod === 1 ? [0, 2, 3, 5, 6, 7, 8, 10, 11, 12, 13] : [0, 3, 7, 8, 10, 11, 13];
  const ringIdx = [...keepIdx, ...keepIdx.slice(1, -1).reverse()]; // right side up, left side down (mirrored)
  const n = ringIdx.length;
  const uMid = s.RO + T.WB / 2;
  const secs = us.map((u) => section(s, u));
  const P = us.map((u, i) => ringIdx.map((k, j) => {
    const [x, z] = secs[i][k];
    const side = j < keepIdx.length ? 1 : -1;
    return [x * side, z, -(u - uMid)];
  }));
  const flagOf = (i, j) => secs[i][ringIdx[j]][2];
  const out = new Mesh();
  const winIn = (u, [a, b], m = 0.035) => u > a + m && u < b - m;
  const N = []; // filled by gridSurface (normals) – classification uses positions only
  void N;
  const matOf = (i, j) => {
    const j2 = (j + 1) % n;
    const ka = ringIdx[j], kb = ringIdx[j2];
    const lo = Math.min(ka, kb), hi = Math.max(ka, kb);
    const u = (us[i] + us[i + 1]) / 2;
    const p = [P[i][j], P[i + 1][j], P[i + 1][j2], P[i][j2]];
    const cz = (p[0][1] + p[1][1] + p[2][1] + p[3][1]) / 4;
    const cx = Math.abs((p[0][0] + p[1][0] + p[2][0] + p[3][0]) / 4);
    const W = T.W / 2;
    const fl = flagOf(i, j) | flagOf(i + 1, j) | flagOf(i, j2) | flagOf(i + 1, j2);
    const recessed = (flagOf(i, j) === 1) + (flagOf(i + 1, j) === 1) + (flagOf(i, j2) === 1) + (flagOf(i + 1, j2) === 1);
    if (recessed >= 1 && hi <= 7) return MAT.well;
    void fl;
    if (hi <= 1) return MAT.under;
    const rear = u < 0.3;
    // head and tail lamps are drawn by the material on the paint (smooth lens shapes in model space, any LOD)
    // grille, lower intake and black lower bumpers are drawn by the material too (vehicleTrim), so their edges are smooth
    if (s.clad && lo >= 2 && hi <= 4) return MAT.plastic; // SUV cladding along the sills
    // greenhouse
    if (lo >= 7 && hi <= 10 && s.side && winIn(u, s.side)) {
      for (const [a, b, m] of s.pillars) if (u > a && u < b) return m === 'trim' ? MAT.trim : MAT.paint;
      if (lo === 7) return MAT.trim; // belt seal
      if (hi === 10 && lo === 9) return MAT.glass;
      return MAT.glass;
    }
    if (lo >= 7 && hi <= 10 && s.cPillar && u > s.cPillar[0] && u < s.cPillar[1] && s.T.name !== 'sedan' && s.T.name !== 'hatch') {
      // quarter glass in the D pillar of estates / SUVs
      if (lo >= 8 && u > s.cPillar[0] + 0.1 && u < s.cPillar[1] - 0.06) return MAT.glass;
    }
    // tailgate glass (hatch / estate / SUV): the whole rear-facing part of the greenhouse, not just the roof rows
    // (the D-pillar paint used to wrap round the rear and pinch the window to a slot)
    if (lo >= 8 && s.cPillar && s.T.name !== 'sedan' && winIn(u, s.rw, 0.04) && cx < W - 0.24 && cz > s.tail[1] + 0.03) return MAT.glass;
    if (s.rearGlass && rear && u < 0.06 && cz > s.rearGlass[0] && cz < s.rearGlass[1] && cx < W - 0.12) return MAT.glass;
    if (lo === 10 && hi === 11 && s.side && winIn(u, s.side, 0)) return MAT.trim; // roof seal
    if (lo >= 11) {
      if (winIn(u, s.ws, 0.05) && cx < W - 0.12) return MAT.glass;
      if (winIn(u, s.rw, 0.04) && cx < W - 0.14) return MAT.glass;
      if (winIn(u, s.ws, 0.0) && cx < W - 0.08) return MAT.trim;
      if (winIn(u, s.rw, 0.0) && cx < W - 0.1) return MAT.trim;
    }
    if (lo === 0 || hi <= 1) return MAT.under;
    return MAT.paint;
  };
  const colourOf = (i, j, mat) => {
    if (mat !== MAT.paint) return null;
    const y = P[i][j][1];
    const ao = 0.72 + 0.28 * smooth(0.12, 0.55, y);
    const dirt = 0.3 * (1 - smooth(0.2, 0.6, y));
    return [ao, dirt, 0.1 * (type + 1)];
  };
  // glass vertices on the edge of a pane (touching a non-glass quad) get uv.x = 1, inner ones 0: the material
  // draws the black ceramic frit band around each pane from it (glass is not textured)
  const M = us.slice(0, -1).map((_, i) => Array.from({ length: n }, (_, j) => matOf(i, j)));
  const uvOf = (i, j, mat) => {
    if (mat !== MAT.glass) return null;
    let edge = 0;
    for (const ii of [i - 1, i]) for (const jj of [j - 1, j]) {
      const m = ii >= 0 && ii < M.length ? M[ii][(jj + n) % n] : null;
      if (m !== MAT.glass) edge = 1;
    }
    return [edge, 0];
  };
  gridSurface(out, P, { wrap: true, matOf: (i, j) => M[i][j], colourOf, uvOf });
  if (lod <= 1) addMirrors(out, s, uMid, lod);
  if (lod <= 1) addPlates(out, s, uMid, secs, us, lod);
  if (wheels) {
    const wm = wheelMesh(lod === 0 ? 0 : lod === 1 ? 1 : 2);
    for (const M of wheelMatrices(type)) out.append(wm, M);
  }
  return out;
}

/**
 * Door mirrors: a black sail plate on the door at the front corner of the side window, a short arm out of it
 * and a body-coloured housing (rounded, deeper at the front, flat at the back) with the mirror glass in its
 * rear face. The sail and arm start inside the door skin, so the mirror is visibly mounted.
 */
function addMirrors(out, s, uMid, lod) {
  const { T } = s;
  const W = T.W / 2;
  const u = Math.min(s.ws[1] - 0.16, (s.side ? s.side[1] : s.ws[1]) - 0.08);
  const yB = s.zBelt(u);
  const zc = -(u - uMid) + 0.03;                     // housing centre (slightly behind the window corner)
  const xIn = W - 0.03, xOut = W + 0.165;            // housing span (outer edge ≤ W/2 + 0.17: placement MIRROR)
  const yc = yB + 0.1, ay = 0.068, az = 0.052;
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
 * Swiss plates: front 300 × 80 mm, rear 500 × 110 (wide) or 300 × 160 (tall), UVs into the plate atlas row 0
 * (format.js PLATE_UV; the material shifts the row per car for different numbers). Each plate sits on a black
 * holder that reaches back to the bumper, at the body's tip at that height (plates used to sink into round noses).
 */
function addPlates(out, s, uMid, secs, us, lod = 0) {
  // body extent at height y: the furthest station (from the front or the rear end) whose section spans y,
  // and the furthest one that is at least `hw` wide there
  const sideX = (sec, y) => {
    let x = -1;
    for (let k = 0; k + 1 < sec.length; k++) {
      const [x0, y0] = sec[k], [x1, y1] = sec[k + 1];
      if ((y0 - y) * (y1 - y) <= 0 && y0 !== y1) x = Math.max(x, x0 + ((x1 - x0) * (y - y0)) / (y1 - y0));
    }
    return x;
  };
  const extent = (y, hw, front) => {
    const order = front ? [...us.keys()].reverse() : [...us.keys()];
    let tip = null, edge = null;
    for (const i of order) {
      const x = sideX(secs[i], y);
      if (tip === null && x >= 0) tip = us[i];
      if (edge === null && x >= hw) { edge = us[i]; break; }
    }
    return [tip ?? (front ? s.L : 0), edge ?? (front ? s.L - 0.3 : 0.3)];
  };
  const Z = (u) => -(u - uMid);
  const V = (x, y, z, n, mat, uv) => out.vert([x, y, z], n, mat, uv);
  const plate = (cy, w, h, front, rect) => {
    const [tip, edge] = extent(cy, w / 2 + 0.01, front);
    const nz = front ? -1 : 1;
    const zf = Z(tip) + nz * 0.008, zb = Z(edge) - nz * 0.02;      // plate face, holder back (inside the bumper)
    const sx = front ? -1 : 1;                                    // plate x axis as seen from outside
    const x0 = -sx * w / 2, x1 = sx * w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
    const a = V(x0, y0, zf, [0, 0, nz], MAT.plate, [rect[0], rect[1]]), b = V(x1, y0, zf, [0, 0, nz], MAT.plate, [rect[2], rect[1]]);
    const c = V(x1, y1, zf, [0, 0, nz], MAT.plate, [rect[2], rect[3]]), d = V(x0, y1, zf, [0, 0, nz], MAT.plate, [rect[0], rect[3]]);
    out.tri(a, b, c); out.tri(a, c, d);
    if (lod > 0) return; // mid LOD: the plate only (front plates used to vanish past ~25 m)
    // holder: a 6 mm black rim around the plate and its sides back to the bumper
    const r = 0.006, X0 = x0 - sx * r, X1 = x1 + sx * r, Y0 = y0 - r, Y1 = y1 + r, zr = zf - nz * 0.002;
    const quad = (p0, p1, p2, p3, n) => {
      const i0 = V(...p0, n, MAT.plastic), i1 = V(...p1, n, MAT.plastic), i2 = V(...p2, n, MAT.plastic), i3 = V(...p3, n, MAT.plastic);
      out.tri(i0, i1, i2); out.tri(i0, i2, i3);
    };
    const nf = [0, 0, nz];
    quad([X0, Y0, zr], [X1, Y0, zr], [x1, y0, zr], [x0, y0, zr], nf);
    quad([x0, y1, zr], [x1, y1, zr], [X1, Y1, zr], [X0, Y1, zr], nf);
    quad([X0, Y0, zr], [x0, y0, zr], [x0, y1, zr], [X0, Y1, zr], nf);
    quad([x1, y0, zr], [X1, Y0, zr], [X1, Y1, zr], [x1, y1, zr], nf);
    // sides (winding: outward normals)
    quad([X0, Y1, zr], [X1, Y1, zr], [X1, Y1, zb], [X0, Y1, zb], [0, 1, 0]);
    quad([X0, Y0, zb], [X1, Y0, zb], [X1, Y0, zr], [X0, Y0, zr], [0, -1, 0]);
    quad([X1, Y0, zr], [X1, Y0, zb], [X1, Y1, zb], [X1, Y1, zr], [sx, 0, 0]);
    quad([X0, Y0, zb], [X0, Y0, zr], [X0, Y1, zr], [X0, Y1, zb], [-sx, 0, 0]);
  };
  const [ry, kind] = s.plateR;
  if (kind === 'wide') plate(ry, 0.5, 0.11, false, PLATE_UV.rear);
  else plate(ry, 0.3, 0.16, false, PLATE_UV.tall);
  plate(Math.min(0.42, s.head[0] - 0.12), 0.3, 0.08, true, PLATE_UV.front);
}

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
 * Wheel of radius 0.32 m (scaled per type) around the x axis, rim facing +x, centre at the origin.
 * lod 0: 30 segments, tyre profile + 5-spoke rim; lod 1: 14 segments; lod 2: 7 segments, flat.
 */
export function wheelMesh(lod = 0, { bus = false } = {}) {
  if (bus && lod === 0) return busWheelMesh();
  const R = 0.32, Wt = 0.2;
  const seg = lod === 0 ? 26 : lod === 1 ? 12 : 7;
  // profile (r, x) from the inner side of the tyre, over the tread, down the outer sidewall, over the rim to the hub
  const tyre = lod >= 1
    ? [[R - 0.12, -Wt / 2], [R, -Wt / 2], [R, Wt / 2], [R - 0.12, Wt / 2]]
    : [[R - 0.12, -Wt / 2 + 0.01], [R - 0.06, -Wt / 2], [R - 0.015, -Wt / 2 + 0.008], [R, -Wt / 2 + 0.035], [R, Wt / 2 - 0.035], [R - 0.015, Wt / 2 - 0.008], [R - 0.06, Wt / 2], [R - 0.115, Wt / 2 - 0.004]];
  const rim = lod >= 1
    ? [[R - 0.12, Wt / 2 - 0.01], [0.0, Wt / 2 - 0.03]]
    : [[R - 0.115, Wt / 2 - 0.004], [R - 0.125, Wt / 2 - 0.012], [R - 0.135, Wt / 2 - 0.03], [0.13, Wt / 2 - 0.045], [0.07, Wt / 2 - 0.04], [0.035, Wt / 2 - 0.03], [0.0, Wt / 2 - 0.03]];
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
      if (lod >= 1) return MAT.rim;
      const ia = i - (nT - 1); // 0.. along the rim profile
      if (ia <= 1) return MAT.rim; // lip
      if (ia >= 4) return ia === 4 ? MAT.rim : MAT.rimdark; // hub + centre cap
      // spoke zone: 5 spokes
      const a = ((j + 0.5) / seg) * 5;
      return a - Math.floor(a) < 0.45 ? MAT.rim : MAT.rimdark;
    },
  });
  if (lod < 1) {
    // inner disc (brake side) so the wheel isn't see-through from the inside
    const inner = [[R - 0.12, -Wt / 2 + 0.01], [0.0, -Wt / 2 + 0.03]].map(([r, x]) => {
      const row = [];
      for (let k = 0; k < seg; k++) { const a = (k / seg) * Math.PI * 2; row.push([x, r * Math.cos(a), r * Math.sin(a)]); }
      return row;
    });
    gridSurface(out, inner, { wrap: true, matOf: () => MAT.well });
  }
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

// ------------------------------------------------------------------ bus (articulated, 18.7 m)
/** Bus section: 'front' (11.1 m, driver end at −z) or 'rear' (7.0 m + bellows). Origin: front = middle of its 2 axles. */
/** atlas rect of the "tl" decal in the plate/decal texture (material.js createPlateTexture) */
export const TL_DECAL_UV = PLATE_UV.decal;

/**
 * One section of a tl bus (BUS_SECTIONS[type][idx]). Local frame: x right, y up, front = −z; origin = middle
 * of the axles (cab section) or the axle (trailing sections), on the ground. opts.open: doors open (LOD 0/1).
 * Livery after the 2020s Hess fleet (photos in reports/traffic/ref): white body, black window band, tl-blue
 * roof cap and front corner, blue "tl" patch on the side; LED destination displays front and side.
 */
export function busMesh(type = BUS, idx = 0, lod = 0, { wheels = true, open = false, trolley = true } = {}) {
  if (typeof type === 'string') { idx = type === 'front' ? 0 : 1; type = BUS; } // legacy: busMesh('front'|'rear', lod)
  const T = TYPES[type];
  const secs = BUS_SECTIONS[type];
  const sec = secs[idx];
  const cab = idx === 0, tail = idx === secs.length - 1, bellowsAhead = idx > 0;
  const W = T.W / 2, H = type === BUS_SOLO ? 2.98 : 3.02;
  const Ls = sec.L;
  const U = (d) => Ls - d; // distance from the front end -> u from the rear end
  const axles = sec.axles.map(U);
  const doors = sec.doors.map(([a, b]) => [U(b), U(a)]);
  const decal = cab ? [U(sec.doors[1][1] + 1.35), U(sec.doors[1][1] + 0.1)] : null; // "tl" patch behind the 2nd door (kerb side)
  const decalL = cab ? [U(1.62), U(1.02)] : null;  // "tl" on the blue front corner (left side), as on the Hess fleet
  // close-up detail: textured panels / interior (LOD 0–1); window pillars and door seals as geometry (LOD 0)
  const detail = lod <= 1;
  const M = detail ? { paint: MAT.bpaint, blue: MAT.bblue, glass: MAT.bwin, screen: MAT.bscreen } : { paint: MAT.paint, blue: MAT.tlblue, glass: MAT.busglass, screen: MAT.screen };
  const PILLAR = 0.035, SEAL = 0.035;
  const pillars = [];
  if (lod === 0) for (let d = cab ? 1.75 : 0.45; d < Ls - 0.3; d += 1.55) pillars.push(d);
  const step = lod === 0 ? 0.25 : lod === 1 ? 0.8 : 2.5;
  const set = new Set();
  for (let u = 0; u <= Ls + 1e-6; u += step) set.add(+u.toFixed(3));
  const ends = lod === 0 ? [0, 0.01, 0.04, 0.1, 0.2] : [0, 0.05];
  for (const e of ends) { set.add(e); set.add(+(Ls - e).toFixed(3)); }
  if (lod <= 1) {
    for (const [a, b] of doors) { set.add(+a.toFixed(3)); set.add(+b.toFixed(3)); }
    if (decal) { set.add(+decal[0].toFixed(3)); set.add(+decal[1].toFixed(3)); }
    if (decalL) { set.add(+decalL[0].toFixed(3)); set.add(+decalL[1].toFixed(3)); }
    if (cab) { for (const d of [1.7, 2.8]) set.add(+U(d).toFixed(3)); set.add(3.4); }
  }
  if (lod === 0) {
    for (const d of pillars) for (const e of [-PILLAR, PILLAR]) set.add(+U(d + e).toFixed(3));
    for (const [a, b] of doors) for (const e of [a + SEAL, b - SEAL]) set.add(+e.toFixed(3));
  }
  const R = T.R;
  if (lod <= 1) for (const ua of axles) for (let k = 0; k <= (lod === 0 ? 10 : 4); k++) set.add(+(ua - 0.6 + (1.2 * k) / (lod === 0 ? 10 : 4)).toFixed(3));
  const us = [...set].filter((u) => u >= 0 && u <= Ls).sort((a, b) => a - b);
  const rnd = (d, r) => (d >= r ? 1 : Math.pow(1 - Math.pow((r - d) / r, 3), 1 / 3));
  const P = [];
  const flags = [];
  const secsPts = us.map((u) => {
    const plan = Math.min(rnd(u, tail ? 0.12 : 0.04), rnd(Ls - u, cab ? 0.22 : 0.04));
    const w = W * plan;
    const zt = H - (cab ? 0.12 * smooth(Ls - 0.5, Ls, u) : 0);
    const zb = 0.32;
    const pts = [[0, zb], [w - 0.1, zb], [w, zb + 0.08], [w, 0.55], [w + 0.005, 0.85], [w + 0.005, 1.08], [w, 1.2], [w - 0.01, 1.26], [w - 0.02, 1.95], [w - 0.025, 2.55], [w - 0.03, 2.64], [w - 0.12, zt - 0.02], [w * 0.5, zt + 0.02], [0, zt + 0.025]];
    const fl = pts.map(() => 0);
    for (const ua of axles) {
      const ra = R + 0.07, du = u - ua;
      if (Math.abs(du) >= ra) continue;
      const za = R + Math.sqrt(ra * ra - du * du);
      let top = -1;
      for (let k = 2; k <= 5; k++) if (pts[k][1] < za) top = k;
      if (top < 0) continue;
      for (let k = 1; k < top; k++) { pts[k] = [w - 0.32, Math.min(pts[k][1], za - 0.02)]; fl[k] = 1; }
      pts[top] = [w + 0.004, za];
    }
    flags.push(fl);
    return pts;
  });
  const keep = lod === 0 ? [...Array(14).keys()] : lod === 1 ? [0, 2, 3, 5, 6, 7, 9, 10, 11, 12, 13] : [0, 3, 7, 10, 11, 13];
  const ring = [...keep, ...keep.slice(1, -1).reverse()];
  const n = ring.length;
  const uMid = cab ? (axles[0] + axles[1]) / 2 : axles[0];
  for (let i = 0; i < us.length; i++) P.push(ring.map((k, j) => { const [x, z] = secsPts[i][k]; return [x * (j < keep.length ? 1 : -1), z, -(us[i] - uMid)]; }));
  const out = new Mesh();
  out.uMid = uMid;
  const inDoor = (u) => doors.some(([a, b]) => u > a && u < b);
  const onPillar = (dF, right) => pillars.some((d) => Math.abs(dF - d) < PILLAR && !(right && inDoor(U(d))));
  gridSurface(out, P, {
    wrap: true,
    matOf: (i, j) => {
      const j2 = (j + 1) % n;
      const ka = ring[j], kb = ring[j2], lo = Math.min(ka, kb), hi = Math.max(ka, kb);
      const u = (us[i] + us[i + 1]) / 2;
      const p = [P[i][j], P[i + 1][j], P[i + 1][j2], P[i][j2]];
      const cz = (p[0][1] + p[1][1] + p[2][1] + p[3][1]) / 4;
      const sx = (p[0][0] + p[1][0] + p[2][0] + p[3][0]) / 4, cx = Math.abs(sx);
      const dF = Ls - u; // distance from the front end
      if ((flags[i][ka] || flags[i + 1][ka] || flags[i][kb] || flags[i + 1][kb]) && hi <= 6) return MAT.well;
      if (hi <= 1) return MAT.under;
      const endFront = cab && u > Ls - 0.08, endRear = u < 0.05;
      if (endFront) {
        if (cz > 2.78) return M.blue;                                       // blue cap over the windscreen
        if (cz > 0.95 && cz < 2.8 && cx < W - 0.1) return M.screen;
        if (cz > 0.5 && cz < 0.68 && cx > W - 0.5 && cx < W - 0.08) return cz > 0.63 ? MAT.drl : MAT.head;
        if (sx < -W * 0.3 && cz < 0.95) return M.blue;                      // blue lower corner (left)
        if (cz < 0.42) return MAT.busgrey;
        return M.paint;
      }
      if (endRear) {
        if (tail) {
          if (cz > 0.55 && cz < 1.1 && cx > W - 0.32 && cx < W - 0.05) return MAT.tail;
          return cz > 1.4 && cz < 2.6 && cx < W - 0.2 ? MAT.busglass : cz > 2.7 ? M.blue : cz < 0.45 ? MAT.busgrey : M.paint;
        }
        return MAT.rubber; // joint face (behind the bellows)
      }
      if (cab && hi >= 11 && dF < 2.8) return M.blue;                       // roof cap
      if (cab && lo >= 10 && dF < 2.8) return M.blue;
      if (lo >= 10 && hi <= 11 && (!cab || u < 3.4)) return M.blue;         // blue roof-edge band behind the poles
      // sides
      if (sx > 0 && inDoor(u) && lo >= 3 && hi <= 10) {             // doors on the kerb side only
        const dd = doors.find(([a, b]) => u > a && u < b);
        if (open) return detail ? MAT.bopen : MAT.cabin;
        if (Math.abs(u - (dd[0] + dd[1]) / 2) < 0.02) return MAT.trim;
        if (lod === 0 && (u - dd[0] < SEAL || dd[1] - u < SEAL)) return MAT.rubber;   // door seals
        return cz > 1.0 ? M.glass : MAT.busgrey;
      }
      if (lo >= 7 && hi <= 10) return onPillar(dF, sx > 0) ? MAT.trim : M.glass;   // window band (pillars)
      if (decalL && sx < 0 && u > decalL[0] && u < decalL[1] && lo >= 3 && hi <= 6) return MAT.tlmark;
      if (cab && sx < 0 && dF < 1.7 && hi <= 6) return M.blue;              // corner wraps onto the left side
      if (decal && sx > 0 && u > decal[0] && u < decal[1] && lo >= 3 && hi <= 6) return MAT.tlmark;
      if (hi <= 2) return MAT.busgrey; // skirt
      return M.paint;
    },
    colourOf: (i, j, m) => (m === MAT.paint || m === MAT.bpaint ? [0.95 + 0.05 * smooth(0.3, 1.2, P[i][j][1]), (m === MAT.bpaint ? 0.04 : 0.1) * (1 - smooth(0.3, 0.9, P[i][j][1])), 0] : null),
    uvOf: (i, j, m) => {
      const [x, y] = P[i][j], dF = Ls - us[i];
      if (m === MAT.bpaint || m === MAT.bblue) {
        const B = BUS_TEX.body;
        return [dF / BUS_TEX.LEN, B.v0 + (B.v1 - B.v0) * clamp((y - B.y0) / (B.y1 - B.y0), 0.01, 0.99)];
      }
      if (m === MAT.bwin || m === MAT.bopen) {
        const I = BUS_TEX.interior, lo = m === MAT.bopen ? 0.08 : 0.012;
        return [dF / BUS_TEX.LEN, I.v0 + (I.v1 - I.v0) * clamp((y - I.y0) / (I.y1 - I.y0), lo, m === MAT.bopen ? 0.94 : 0.988)]; // off the region edges (mip bleed)
      }
      if (m === MAT.bscreen) {
        const C = BUS_TEX.cab;
        return [C.u0 + (C.u1 - C.u0) * clamp((x + W) / (2 * W), 0.01, 0.99), C.v0 + (C.v1 - C.v0) * clamp((y - C.y0) / (C.y1 - C.y0), 0.03, 0.97)];
      }
      if (m !== MAT.tlmark) return null;
      const right = P[i][j][0] > 0;
      const d = right ? decal : decalL;
      const t = (us[i] - d[0]) / (d[1] - d[0]);                   // 0 rear .. 1 front
      const tu = right ? t : 1 - t;
      const tv = clamp((P[i][j][1] - 0.55) / (1.2 - 0.55), 0, 1);
      return [TL_DECAL_UV[0] + (TL_DECAL_UV[2] - TL_DECAL_UV[0]) * tu, TL_DECAL_UV[1] + (TL_DECAL_UV[3] - TL_DECAL_UV[1]) * tv];
    },
  });
  const quad = (a, b, c, d, nrm, mat, uvs) => {
    const ids = [a, b, c, d].map((pt, k) => out.vert(pt, nrm, mat, uvs[k]));
    out.tri(ids[0], ids[1], ids[2]); out.tri(ids[0], ids[2], ids[3]);
  };
  if (cab && lod <= 1) {
    // LED destination displays: front (over the windscreen) and right side (first window); uv 0..1 = one row
    const zf = -(Ls - uMid) - 0.02;
    quad([0.85, 2.44, zf], [-0.85, 2.44, zf], [-0.85, 2.74, zf], [0.85, 2.74, zf], [0, 0, -1], MAT.display, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    const xs = W - 0.012, z0 = -(U(1.75) - uMid), z1 = -(U(2.95) - uMid);
    quad([xs, 2.2, z1], [xs, 2.2, z0], [xs, 2.46, z0], [xs, 2.46, z1], [1, 0, 0], MAT.display, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
  if (lod <= 1) {
    // roof equipment (batteries / traction converter)
    const box = (cx, cy, cz, sx, sy, sz, mat) => {
      const pts = [];
      for (const [a, b] of [[0, 1], [1, 1], [1, 0], [0, 0]]) pts.push([cx + (a - 0.5) * sx, cy, cz + (b - 0.5) * sz]);
      const top = pts.map((p) => [p[0], cy + sy, p[2]]);
      const Pg = [pts, top.map((p) => [cx + (p[0] - cx) * 0.94, p[1], cz + (p[2] - cz) * 0.97]), top.map(() => [cx, cy + sy + 0.02, cz])];
      gridSurface(out, Pg, { wrap: true, matOf: () => mat, colourOf: (ii, jj, mm) => (mm === MAT.paint ? [0.9, 0, 0] : null), flip: true });
    };
    if (cab) {
      box(0, H, -(U(4.2) - uMid), 1.9, 0.32, 3.4, MAT.paint);
      if (type !== BUS_SOLO && trolley) for (const sx of [-1, 1]) box(sx * POLE_BASE.x, H, -(U(POLE_BASE.fromFront) - uMid), 0.3, 0.55, 0.5, MAT.trim); // pole bases
    } else box(0, H, -(Ls / 2 - uMid), 1.6, 0.24, Math.min(2.4, Ls - 2), MAT.paint);
  }
  if (bellowsAhead) {
    // bellows: black rubber accordion from this section's front to 0.15 m inside the section ahead (no gap on
    // curves: the hinge is in its middle); each fold is its own strip so the ribs keep crisp light/dark faces
    const z0 = -(Ls - uMid) + 0.05, len = BELLOWS + 0.2, folds = lod === 0 ? 18 : lod === 1 ? 8 : 3;
    const ring = (ww, hh) => [[ww, 0.42], [ww, hh - 0.16], [ww - 0.16, hh], [-(ww - 0.16), hh], [-ww, hh - 0.16], [-ww, 0.42]];
    for (let k = 0; k < folds; k++) {
      const za = z0 - (k / folds) * len, zb = z0 - ((k + 1) / folds) * len;
      const ia = k % 2 ? 0.09 : 0.02, ib = k % 2 ? 0.02 : 0.09;
      const Pb = [ring(W - ia, H - 0.04 - ia).map(([x, y]) => [x, y, za]), ring(W - ib, H - 0.04 - ib).map(([x, y]) => [x, y, zb])];
      // both faces: half of the zigzag faces away from the viewer and would be culled (see-through ribs)
      for (const flip of [true, false]) gridSurface(out, Pb, { wrap: false, flip, matOf: () => MAT.rubber });
    }
  }
  if (wheels) {
    const wm = wheelMesh(lod === 0 ? 0 : lod === 1 ? 1 : 2, { bus: true });
    for (const ua of axles) for (const side of [-1, 1]) {
      const sc = R / 0.32, c = side > 0 ? 1 : -1;
      out.append(wm, [c * sc, 0, 0, side * (T.T / 2 + 0.02), 0, sc, 0, R, 0, 0, c * sc, -(ua - uMid)]);
    }
  }
  return out;
}

/** Trolley pole: unit length along +z (scaled per frame to reach the wire), 3.2 cm tube + current collector head. */
export function poleMesh() {
  const out = new Mesh();
  const seg = 6, r = 0.032;
  const P = [];
  for (const z of [0, 0.93, 0.97, 1]) {
    const rr = z > 0.95 ? r * 1.8 : r;
    P.push([...Array(seg).keys()].map((k) => { const a = (k / seg) * Math.PI * 2; return [Math.cos(a) * rr, Math.sin(a) * rr, z]; }));
  }
  gridSurface(out, P, { wrap: true, matOf: (i) => (i >= 1 ? MAT.plastic : MAT.trim) });
  return out;
}

/** Geometry for a car type at an LOD. lod 0 without wheels = for moving cars near the camera (wheels are instances). */
export function vehicleMesh(type, lod, opts) {
  const m = bodyMesh(type, lod, opts);
  // glass carries the car type (code 7 + 0.1 × type): the material draws the seats behind it from panelData
  for (let i = 3; i < m.pbr.length; i += 4) if (m.pbr[i] === 7) m.pbr[i] = 7 + 0.1 * type;
  return m;
}

export const CAR_TYPES = 5;

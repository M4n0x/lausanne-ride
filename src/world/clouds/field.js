// Clouds — pure logic (no three, Node-safe, unit-tested in test/clouds.test.js). Owner: clouds agent.
//
// The cloud world is a 2.5D model:
//   * a tileable 2D "cumulus field" T(u,v) ∈ [0,1] (dome-shaped towers, union of blobs) that drifts
//     with the wind,
//   * a fixed (world-anchored) regional weight w(x,z): more convection over the Alps across the lake
//     and over the Jura, few clouds overhead and over the lake,
//   * thickness = max(0, T − (1 − w)) · maxH above a flat base altitude base(x,z) (the cap of each dome above
//     the regional threshold: small flat clouds where convection is weak, towers where it is strong),
//   * 3D billowy noise (tileable Worley fBm) erodes the domes into cauliflower tops (GPU only).
// The same region/base numbers are injected into the GLSL (shader.js), so CPU (cloud shadows, tests)
// and GPU agree.

export const CLOUDS = {
  seed: 20260621,
  tile: 40000, // m, period of the drifting cumulus field
  covSize: 512, // texels of the field texture (78 m/texel)
  noiseSize: 64, // 3D noise texture (tileable)
  maxH: 2400, // m, thickness per unit of field above the regional threshold (caps of the domes)
  cloudsPerKm2: 0.16,
  wind: [4.2, -4.2], // m/s, cumulus drift (from the south-west toward north-east)
  cirrusWind: [11, -7], // m/s
  cirrusY: 9200, // m
  rMax: 58000, // m, slab reach (inside the 60 km far plane)
  earthR: 6371000,
  sigma: 0.018, // 1/m extinction inside a dense cloud
  // haze along the view ray (height-exponential): β at lake level and scale height
  hazeBeta: 3.4e-5,
  hazeH: 1500,
  lakeY: 372.13,
  // lighting (linear HDR, multiplied by tone mapping exposure later)
  ambTop: [0.25, 0.31, 0.44],
  ambBot: [0.115, 0.13, 0.165],
  sunGain: 1.9,
  ambTopK: 1.0, // × sky radiance (ctx.atmosphere)
  ambBotK: 1.0,
  // cloud shadows (CPU texture following ctx.focus)
  shadowSize: 128,
  shadowSpan: 12800, // m
  shadowEvery: 0.5, // s
};

// Region geography (x = E − 2538250, z = 1151750 − N).
export const REGION = {
  floor: 0.4, // overhead / plateau
  lakeDip: 0.08, // lake breeze: fewer over the water
  lakeZ: [2500, 12500],
  alpsZ: [12000, 21000], // south shore → Chablais
  alpsX: 9000, alpsHalf: 34000, alpsFade: 16000,
  alpsGain: 0.38,
  juraA: [-48000, 8000], juraB: [-4000, -38000], juraWidth: 9000, juraGain: 0.38,
  max: 0.93,
  base: 1950, // m, cloud base over the plateau (LCL of an early-summer afternoon)
  baseAlps: 750, // + over the Alps
  baseJura: 200,
};

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const clamp01 = (x) => Math.min(1, Math.max(0, x));

export function alpsWeight(x, z) {
  const R = REGION;
  return smoothstep(R.alpsZ[0], R.alpsZ[1], z) * (1 - smoothstep(R.alpsHalf, R.alpsHalf + R.alpsFade, Math.abs(x - R.alpsX)));
}
export function juraWeight(x, z) {
  const R = REGION;
  const [ax, az] = R.juraA, [bx, bz] = R.juraB;
  const abx = bx - ax, abz = bz - az;
  const h = Math.min(1.3, Math.max(-0.3, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz)));
  const dx = x - ax - abx * h, dz = z - az - abz * h;
  return Math.exp(-(dx * dx + dz * dz) / (R.juraWidth * R.juraWidth));
}
export function lakeWeight(x, z) {
  const R = REGION;
  return smoothstep(R.lakeZ[0] - 1500, R.lakeZ[0], z) * (1 - smoothstep(R.lakeZ[1], R.lakeZ[1] + 2000, z));
}
/** Regional convection weight w ∈ (0, max]. */
export function regionWeight(x, z) {
  const R = REGION;
  const w = R.floor - R.lakeDip * lakeWeight(x, z) + R.alpsGain * alpsWeight(x, z) + R.juraGain * juraWeight(x, z);
  return Math.min(R.max, Math.max(0.05, w));
}
/** Flat cloud-base altitude (m a.s.l.). */
export function baseAltitude(x, z) {
  return REGION.base + REGION.baseAlps * alpsWeight(x, z) + REGION.baseJura * juraWeight(x, z);
}
export const MIN_BASE = REGION.base;
export const MAX_TOP = REGION.base + REGION.baseAlps + REGION.baseJura + REGION.max * CLOUDS.maxH + 100;

/** GLSL versions of the functions above (same numbers). */
export function regionGLSL() {
  const R = REGION, f = (v) => Number(v).toFixed(4);
  return /* glsl */`
float cl_alps(vec2 p) {
  return smoothstep(${f(R.alpsZ[0])}, ${f(R.alpsZ[1])}, p.y) * (1.0 - smoothstep(${f(R.alpsHalf)}, ${f(R.alpsHalf + R.alpsFade)}, abs(p.x - ${f(R.alpsX)})));
}
float cl_jura(vec2 p) {
  vec2 a = vec2(${f(R.juraA[0])}, ${f(R.juraA[1])});
  vec2 ab = vec2(${f(R.juraB[0] - R.juraA[0])}, ${f(R.juraB[1] - R.juraA[1])});
  float h = clamp(dot(p - a, ab) / dot(ab, ab), -0.3, 1.3);
  vec2 d = p - a - ab * h;
  return exp(-dot(d, d) / ${f(R.juraWidth * R.juraWidth)});
}
float cl_lake(vec2 p) {
  return smoothstep(${f(R.lakeZ[0] - 1500)}, ${f(R.lakeZ[0])}, p.y) * (1.0 - smoothstep(${f(R.lakeZ[1])}, ${f(R.lakeZ[1] + 2000)}, p.y));
}
float cl_region(vec2 p, float al, float ju) {
  return clamp(${f(R.floor)} - ${f(R.lakeDip)} * cl_lake(p) + ${f(R.alpsGain)} * al + ${f(R.juraGain)} * ju, 0.05, ${f(R.max)});
}
float cl_base(float al, float ju) { return ${f(R.base)} + ${f(R.baseAlps)} * al + ${f(R.baseJura)} * ju; }
`;
}

// ------------------------------------------------------------------ RNG
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ cumulus field
/**
 * Tileable cumulus thickness field (Float32Array size², values 0..1, union of dome towers).
 * Each cloud = 3–7 towers around a centre; the main tower is the tallest.
 */
export function buildCumulusField(size = CLOUDS.covSize, tile = CLOUDS.tile, seed = CLOUDS.seed, perKm2 = CLOUDS.cloudsPerKm2) {
  const rng = makeRng(seed);
  const out = new Float32Array(size * size);
  const px = tile / size; // metres per texel
  const n = Math.round(perKm2 * (tile / 1000) ** 2);
  const towers = [];
  for (let c = 0; c < n; c++) {
    const cx = rng() * tile, cz = rng() * tile;
    // log-normal-ish size: many small, a few big
    const R = 200 + 700 * rng() ** 2.2 + 220 * rng();
    // tower height ~ its radius (fair-weather cumulus are about as tall as wide), in units of maxH
    const H = Math.min(1, (R * (0.7 + 0.6 * rng())) / CLOUDS.maxH + 0.12);
    const k = 3 + Math.floor(rng() * 5);
    for (let i = 0; i < k; i++) {
      const main = i === 0;
      const a = rng() * Math.PI * 2, d = main ? 0 : R * (0.25 + 0.55 * rng());
      // elongate slightly along the wind
      const tx = cx + Math.cos(a) * d * 1.25, tz = cz + Math.sin(a) * d * 0.85;
      const tr = main ? R : R * (0.35 + 0.4 * rng());
      const th = main ? H : H * (0.45 + 0.45 * rng()) * (1 - 0.4 * d / R);
      towers.push(tx, tz, tr, th);
    }
  }
  for (let t = 0; t < towers.length; t += 4) {
    const tx = towers[t], tz = towers[t + 1], tr = towers[t + 2], th = towers[t + 3];
    const ri = Math.ceil(tr / px) + 1;
    const ci = Math.floor(tx / px), cj = Math.floor(tz / px);
    for (let dj = -ri; dj <= ri; dj++) {
      const j = cj + dj;
      const wz = (j + 0.5) * px - tz;
      const jj = ((j % size) + size) % size;
      for (let di = -ri; di <= ri; di++) {
        const i = ci + di;
        const wx = (i + 0.5) * px - tx;
        const q = 1 - (wx * wx + wz * wz) / (tr * tr);
        if (q <= 0) continue;
        const v = th * q ** 0.4; // dome with steep sides and a rounded top
        const idx = jj * size + (((i % size) + size) % size);
        if (v > out[idx]) out[idx] = v;
      }
    }
  }
  return out;
}

// Tileable value noise on a periodic lattice (gx × gy cells over the unit square).
function latticeNoise(rng, gx, gy) {
  const g = new Float32Array(gx * gy);
  for (let i = 0; i < g.length; i++) g[i] = rng();
  return (u, v) => {
    const x = u * gx, y = v * gy;
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const i0 = ((x0 % gx) + gx) % gx, i1 = (i0 + 1) % gx;
    const j0 = ((y0 % gy) + gy) % gy, j1 = (j0 + 1) % gy;
    const a = g[j0 * gx + i0], b = g[j0 * gx + i1], c = g[j1 * gx + i0], d = g[j1 * gx + i1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}

/**
 * Tileable cirrus field (Float32Array size², 0..1): fine streaks stretched along u, curved by a
 * domain warp and gathered into patches. Rows are produced in chunks (yield between them).
 */
export function cirrusFieldBuilder(size = CLOUDS.covSize, seed = CLOUDS.seed + 7) {
  const rng = makeRng(seed);
  const oct = [];
  for (let o = 0; o < 5; o++) oct.push({ n: latticeNoise(rng, 3 << o, 56 << o), a: 0.75 ** o });
  const warp = latticeNoise(rng, 4, 4), warp2 = latticeNoise(rng, 12, 12);
  const patch = latticeNoise(rng, 5, 5), patch2 = latticeNoise(rng, 11, 11);
  const out = new Float32Array(size * size);
  let norm = 0;
  for (const o of oct) norm += o.a;
  const row = (j) => {
    const v = (j + 0.5) / size;
    for (let i = 0; i < size; i++) {
      const u = (i + 0.5) / size;
      const vw = v + 0.1 * (warp(u, v) - 0.5) + 0.03 * (warp2(u, v) - 0.5);
      let s = 0;
      for (const o of oct) s += o.a * o.n(u, vw);
      s /= norm;
      const streak = Math.max(0, Math.min(1, (s - 0.42) * 3.2));
      const p = smoothstep(0.56, 0.8, 0.6 * patch(u, v) + 0.4 * patch2(u, v));
      out[j * size + i] = streak * p;
    }
  };
  return { out, size, row };
}

/** Tileable billowy 3D noise (inverted Worley fBm mixed with value noise), Uint8 n³. Slice by slice. */
export function noise3DBuilder(n = CLOUDS.noiseSize, seed = CLOUDS.seed + 13) {
  const rng = makeRng(seed);
  const octaves = [4, 8, 16].map((cells) => {
    const pts = new Float32Array(cells * cells * cells * 3);
    for (let i = 0; i < pts.length; i++) pts[i] = rng();
    return { cells, pts };
  });
  const out = new Uint8Array(n * n * n);
  const worley = ({ cells, pts }, x, y, z) => {
    const X = x * cells, Y = y * cells, Z = z * cells;
    const ix = Math.floor(X), iy = Math.floor(Y), iz = Math.floor(Z);
    let best = 9;
    for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx, cy = iy + dy, cz = iz + dz;
      const wx = ((cx % cells) + cells) % cells, wy = ((cy % cells) + cells) % cells, wz = ((cz % cells) + cells) % cells;
      const k = ((wz * cells + wy) * cells + wx) * 3;
      const ddx = cx + pts[k] - X, ddy = cy + pts[k + 1] - Y, ddz = cz + pts[k + 2] - Z;
      const d = ddx * ddx + ddy * ddy + ddz * ddz;
      if (d < best) best = d;
    }
    return 1 - Math.min(1, Math.sqrt(best)); // billows: 1 at feature points
  };
  const slice = (k) => {
    const z = (k + 0.5) / n;
    for (let j = 0; j < n; j++) {
      const y = (j + 0.5) / n;
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5) / n;
        const v = 0.55 * worley(octaves[0], x, y, z) + 0.3 * worley(octaves[1], x, y, z) + 0.15 * worley(octaves[2], x, y, z);
        out[(k * n + j) * n + i] = Math.round(255 * Math.min(1, Math.max(0, (v - 0.2) / 0.75)));
      }
    }
  };
  return { out, n, slice };
}

export const GRAD_SCALE = 100; // B channel = |∇T| (1/m) × GRAD_SCALE

/**
 * Pack the fields into an RGBA8 array: R = cumulus T, G = cirrus, B = |∇T| · GRAD_SCALE (per metre;
 * lets the shader turn "T above threshold" into a horizontal distance to the cloud's side).
 */
export function packField(cumulus, cirrus, tile = CLOUDS.tile) {
  const n = cumulus.length;
  const size = Math.round(Math.sqrt(n));
  const px = tile / size;
  const out = new Uint8Array(n * 4);
  for (let j = 0; j < size; j++) {
    const jm = ((j - 1 + size) % size) * size, jp = ((j + 1) % size) * size, jr = j * size;
    for (let i = 0; i < size; i++) {
      const k = jr + i;
      const im = (i - 1 + size) % size, ip = (i + 1) % size;
      const gx = (cumulus[jr + ip] - cumulus[jr + im]) / (2 * px);
      const gz = (cumulus[jp + i] - cumulus[jm + i]) / (2 * px);
      out[k * 4] = Math.round(255 * clamp01(cumulus[k]));
      out[k * 4 + 1] = Math.round(255 * clamp01(cirrus ? cirrus[k] : 0));
      out[k * 4 + 2] = Math.round(255 * clamp01(Math.hypot(gx, gz) * GRAD_SCALE));
      out[k * 4 + 3] = 255;
    }
  }
  return out;
}

/** Bilinear, repeat-wrapped sample of channel `ch` of an RGBA8 field (matches GPU LinearFilter). */
export function sampleField(data, size, u, v, ch = 0) {
  const x = u * size - 0.5, y = v * size - 0.5;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const i0 = ((x0 % size) + size) % size, i1 = (i0 + 1) % size;
  const j0 = ((y0 % size) + size) % size, j1 = (j0 + 1) % size;
  const g = (i, j) => data[(j * size + i) * 4 + ch] / 255;
  const a = g(i0, j0), b = g(i1, j0), c = g(i0, j1), d = g(i1, j1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** Cloud thickness (m) above the base at world (x,z) for a field drifted by `drift` metres. */
export function cumulusThickness(data, size, x, z, drift = [0, 0], tile = CLOUDS.tile) {
  const T = sampleField(data, size, (x - drift[0]) / tile, (z - drift[1]) / tile, 0);
  const w = regionWeight(x, z);
  return w * Math.pow(clamp01((T - (1 - w)) / w), 0.55) * CLOUDS.maxH;
}

// ------------------------------------------------------------------ haze
/** Optical depth of the height-exponential haze from point o (altitude oy) along dir (dy) over t metres. */
export function hazeOpticalDepth(oy, dy, t, beta = CLOUDS.hazeBeta, H = CLOUDS.hazeH, lakeY = CLOUDS.lakeY) {
  const h0 = Math.max(0, oy - lakeY);
  const dh = dy * t;
  const f = Math.abs(dh) < 1 ? 1 : (1 - Math.exp(-dh / H)) * H / dh;
  return beta * t * Math.exp(-h0 / H) * f;
}

// ------------------------------------------------------------------ slab geometry
/**
 * Direction mesh of the slab (unit directions on the upper hemisphere, slightly below the horizon).
 * The vertex shader pushes each vertex out to the cloud base (or rMax), so every view ray crosses
 * the surface exactly once and the depth test hides clouds behind mountains.
 */
export function slabDirections(segs = 96, rings = 40, minElevDeg = -1.5) {
  const pos = [];
  const idx = [];
  const e0 = (minElevDeg * Math.PI) / 180;
  // elevation rings: dense near the horizon
  const elev = [];
  for (let r = 0; r <= rings; r++) {
    const s = r / rings;
    elev.push(e0 + (Math.PI / 2 - e0) * s * s);
  }
  for (let r = 0; r <= rings; r++) {
    const e = elev[r], ce = Math.cos(e), se = Math.sin(e);
    for (let s = 0; s <= segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      pos.push(ce * Math.sin(a), se, -ce * Math.cos(a));
    }
  }
  const W = segs + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * W + s, b = a + 1, c = a + W, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  return { positions: new Float32Array(pos), index: idx.length > 65535 ? new Uint32Array(idx) : new Uint16Array(idx) };
}

/** Distance along a unit direction from a camera at (cx,cy,cz) to the slab surface (cloud base or rMax). */
export function slabDistance(cx, cy, cz, dx, dy, dz, rMax = CLOUDS.rMax, earthR = CLOUDS.earthR) {
  const hd = Math.hypot(dx, dz);
  const tWall = hd > 1e-6 ? rMax / hd : Infinity;
  if (cy >= MIN_BASE - 60 || dy <= 0) return Math.min(tWall, rMax);
  // two fixed-point iterations on the spatially varying base, with Earth curvature
  let t = (MIN_BASE - 60 - cy) / dy;
  for (let k = 0; k < 2; k++) {
    const x = cx + dx * Math.min(t, tWall), z = cz + dz * Math.min(t, tWall);
    const h = hd * Math.min(t, tWall);
    const b = baseAltitude(x, z) - 60 - (h * h) / (2 * earthR);
    t = Math.max(1, (b - cy) / dy);
  }
  return Math.min(t, tWall);
}

// ------------------------------------------------------------------ cloud shadows
/** Window placement for the cloud-shadow texture: snapped to texels around the focus. */
export function shadowWindow(fx, fz, span = CLOUDS.shadowSpan, size = CLOUDS.shadowSize) {
  const texel = span / size;
  const x0 = Math.round(fx / texel) * texel - span / 2;
  const z0 = Math.round(fz / texel) * texel - span / 2;
  return { x0, z0, span, size, texel };
}
export function worldToUv(win, x, z) {
  return { u: (x - win.x0) / win.span, v: (z - win.z0) / win.span };
}
/**
 * Fill `out` (Uint8 size²) with sun transmittance through the clouds for ground points of the window
 * (255 = full sun). sunDir = unit vector toward the sun; groundY = typical ground altitude.
 */
export function fillShadow(out, win, field, fieldSize, drift, sunDir, groundY = 500) {
  const { size, texel, x0, z0 } = win;
  const sy = Math.max(0.1, sunDir[1]);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let v = 255;
      if (i > 0 && j > 0 && i < size - 1 && j < size - 1) {
        const gx = x0 + (i + 0.5) * texel, gz = z0 + (j + 0.5) * texel;
        // project to the base + 250 m along the sun
        const base = baseAltitude(gx, gz);
        const k = (base + 250 - groundY) / sy;
        const T = cumulusThickness(field, fieldSize, gx + sunDir[0] * k, gz + sunDir[2] * k, drift);
        const tr = Math.max(0.3, Math.exp(-T * 0.006));
        v = Math.round(255 * tr);
      }
      out[j * size + i] = v;
    }
  }
  return out;
}

// ------------------------------------------------------------------ region texture (GPU)
/** World-anchored texture of the regional weight (R) and cloud-base altitude (G); ALU → one fetch. */
export const REGION_TEX = { size: 256, x0: -64000, z0: -64000, span: 128000, baseMin: 1900, baseRange: 1200 };
export function buildRegionTexture(t = REGION_TEX) {
  const out = new Uint8Array(t.size * t.size * 4);
  for (let j = 0; j < t.size; j++) {
    const z = t.z0 + ((j + 0.5) / t.size) * t.span;
    for (let i = 0; i < t.size; i++) {
      const x = t.x0 + ((i + 0.5) / t.size) * t.span;
      const k = (j * t.size + i) * 4;
      out[k] = Math.round(255 * regionWeight(x, z));
      out[k + 1] = Math.round(255 * clamp01((baseAltitude(x, z) - t.baseMin) / t.baseRange));
      out[k + 3] = 255;
    }
  }
  return out;
}

// ------------------------------------------------------------------ display ↔ HDR (haze colour)
// three's ACESFilmicToneMapping (r15x+) and sRGB transfer, to turn the fog colour (which three mixes in
// display space) into the linear HDR radiance that displays as that colour.
const ACES_IN = [[0.59719, 0.35458, 0.04823], [0.07600, 0.90834, 0.01566], [0.02840, 0.13383, 0.83777]];
const ACES_OUT = [[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]];
const mul = (m, v) => [0, 1, 2].map((r) => m[r][0] * v[0] + m[r][1] * v[1] + m[r][2] * v[2]);
export function acesFilmic(rgb, exposure = 1) {
  const c = mul(ACES_IN, rgb.map((v) => (v * exposure) / 0.6));
  const f = c.map((v) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081));
  return mul(ACES_OUT, f).map(clamp01);
}
export const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const linearToSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
/**
 * HDR linear colour x with display(x) ≈ `display` (sRGB-encoded values, as three's fog uses them).
 * aces = false → no tone mapping (x = linear(display) / exposure).
 */
export function displayToHDR(display, exposure = 1, aces = true) {
  const target = display.map((v) => srgbToLinear(clamp01(v)));
  if (!aces) return target.map((v) => v / exposure);
  // Newton with a numerical 3×3 Jacobian (ACES mixes channels), damped, x ≥ 0
  let x = target.map((v) => v / exposure);
  for (let it = 0; it < 30; it++) {
    const y = acesFilmic(x, exposure);
    const e = [0, 1, 2].map((c) => target[c] - y[c]);
    if (Math.max(...e.map(Math.abs)) < 1e-6) break;
    const J = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let k = 0; k < 3; k++) {
      const d = 1e-4 * Math.max(x[k], 1e-2);
      const xp = x.slice(); xp[k] += d;
      const yp = acesFilmic(xp, exposure);
      for (let r = 0; r < 3; r++) J[r][k] = (yp[r] - y[r]) / d;
    }
    const det = J[0][0] * (J[1][1] * J[2][2] - J[1][2] * J[2][1]) - J[0][1] * (J[1][0] * J[2][2] - J[1][2] * J[2][0]) + J[0][2] * (J[1][0] * J[2][1] - J[1][1] * J[2][0]);
    if (Math.abs(det) < 1e-12) break;
    const inv = [
      [J[1][1] * J[2][2] - J[1][2] * J[2][1], J[0][2] * J[2][1] - J[0][1] * J[2][2], J[0][1] * J[1][2] - J[0][2] * J[1][1]],
      [J[1][2] * J[2][0] - J[1][0] * J[2][2], J[0][0] * J[2][2] - J[0][2] * J[2][0], J[0][2] * J[1][0] - J[0][0] * J[1][2]],
      [J[1][0] * J[2][1] - J[1][1] * J[2][0], J[0][1] * J[2][0] - J[0][0] * J[2][1], J[0][0] * J[1][1] - J[0][1] * J[1][0]],
    ].map((row) => row.map((v) => v / det));
    const dx = mul(inv, e);
    x = x.map((v, c) => Math.max(0, v + 0.8 * dx[c]));
  }
  return x;
}

// Wind ripples of the lake as one small tileable texture (Node-safe, no three). Owner: water agent.
//
// Sum of plane waves with whole numbers of cycles per tile, travelling around +u with a wide spread of directions →
// short crests. The shader (shader.js) lays the tile over the lake at five sizes, each turned and moving at its own speed.
// Texel: (slope u, slope v, slope u² + slope v²), slopes scaled to rms 1 per axis. The GPU averages all three over the
// pixel's footprint (mipmaps + anisotropic filtering), which at grazing angles is long and thin: the crests stay visible
// sideways as short dashes, and (mean of squares − square of the mean) is exactly the roughness hidden inside the pixel.

export const RIPPLE_SIZE = 256;

/** Layers of the tile over the lake: size (m), rms slope per axis on the open lake, turn from the wind (rad), speed (m/s). */
export const RIPPLE_LAYERS = [
  { tile: 83.0, slope: 0.009, turn: 0.21, speed: 4.4 },
  { tile: 31.0, slope: 0.022, turn: -0.36, speed: 2.9 },
  { tile: 11.3, slope: 0.033, turn: 0.52, speed: 1.8 },
  { tile: 4.1, slope: 0.036, turn: -0.71, speed: 1.05 },
  { tile: 1.47, slope: 0.028, turn: 0.13, speed: 0.6 },
];

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** → Float32Array size² × 4: slope u, slope v, their squared sum, 0. */
export function buildRipples(size = RIPPLE_SIZE, count = 56, seed = 71) {
  const rand = rng(seed), S = new Float32Array(size * size * 4), seen = new Set();
  for (let i = 0; i < count;) {
    const k = 2.2 * (24 / 2.2) ** ((i + rand()) / count); // 2 … 24 cycles per tile, evenly over the octaves
    const a = (rand() + rand() + rand() - 1.5) * 1.5; // ± 2.2 rad, mostly within ± 1
    const ku = Math.round(k * Math.cos(a)), kv = Math.round(k * Math.sin(a));
    if ((!ku && !kv) || seen.has(`${ku},${kv}`)) { if (rand() < 0.2) i++; continue; }
    seen.add(`${ku},${kv}`); i++;
    const K = Math.hypot(ku, kv), amp = (0.7 + 0.6 * rand()) / K, phase = rand() * 2 * Math.PI;
    // cos(phase + 2π (ku x + kv y)) by rotation: no trigonometry per texel
    const step = (2 * Math.PI * ku) / size, cs = Math.cos(step), sn = Math.sin(step);
    for (let j = 0; j < size; j++) {
      const p = phase + (2 * Math.PI * kv * j) / size;
      let c = Math.cos(p), s = Math.sin(p);
      for (let x = 0, o = j * size * 4; x < size; x++, o += 4) {
        S[o] += amp * ku * c; S[o + 1] += amp * kv * c;
        const n = c * cs - s * sn; s = s * cs + c * sn; c = n;
      }
    }
  }
  let sum = 0;
  for (let o = 0; o < S.length; o += 4) sum += S[o] ** 2 + S[o + 1] ** 2;
  const g = 1 / Math.sqrt(sum / (2 * size * size));
  for (let o = 0; o < S.length; o += 4) { S[o] *= g; S[o + 1] *= g; S[o + 2] = S[o] ** 2 + S[o + 1] ** 2; }
  return S;
}

/** Sea state 0.. 1 from the wind fetch (m): harbour basins nearly smooth, open lake 1. Same numbers in the shader. */
export const SEA = { calm: 0.16, from: 180, to: 1300 };
export function seaState(fetch) {
  const u = Math.min(1, Math.max(0, (fetch - SEA.from) / (SEA.to - SEA.from)));
  return SEA.calm + (1 - SEA.calm) * u * u * (3 - 2 * u);
}

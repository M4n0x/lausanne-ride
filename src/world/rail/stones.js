// Broken stone for the ballast of the tracks: a heap of blocks seen from above, drawn once into a tile that fits itself on all sides (w30; the shader of materials.js looks down into it).
// Node-safe: no DOM, no three.js. In small pieces (core/slice.js), about 0.1 s of work in all.
import { drain } from '../../core/slice.js';

/** Texels along the tile's edge, its width in m, the depth of the heap in m (height 1 of the tile). */
export const STONES = { size: 1024, tile: 3.2, deep: 0.07 };

// where the faces of a regular body of twelve faces look; every stone bends and shifts them in its own way
const F = (1 + Math.sqrt(5)) / 2, SIDES = [1, -1].flatMap((a) => [F, -F].flatMap((b) => [[0, a, b], [a, b, 0], [b, 0, a]])).map((v) => v.map((c) => c / Math.hypot(1, F)));
// layers from the top down: stones along the tile, share of them there, height of their middle from … to, radius from … to (m)
const LAYERS = [[72, 0.78, 0.026, 0.038, 0.018, 0.03], [76, 1, 0.013, 0.022, 0.021, 0.029], [128, 1, 0.004, 0.012, 0.011, 0.018]];
const ROUND = 0.0025; // m: this near to an edge the two faces run into each other

/** → Uint8Array, 4 per texel: height, how far the face leans to +x and to +z (0 … 255 for −1 … 1), a number of the stone's own. */
export function* stoneSteps() {
  const { size: n, tile, deep } = STONES, px = tile / n, H = new Float32Array(n * n), out = new Uint8Array(4 * n * n), N = new Float64Array(12 * 4); let seed = 20261230;
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, span = (a, b) => a + (b - a) * rnd();
  for (let i = 0; i < n * n; i++) out[4 * i + 1] = out[4 * i + 2] = 128;
  for (const [cells, share, z0, z1, r0, r1] of LAYERS) for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      if (rnd() > share) continue;
      const cx = (i + rnd()) * (tile / cells), cy = (j + rnd()) * (tile / cells), cz = span(z0, z1), r = span(r0, r1), own = 1 + Math.floor(rnd() * 255), A = [span(1.05, 1.3), span(0.8, 1.05), span(0.55, 0.85)];
      // it lies on its flat side, turned and tipped a little
      const yaw = 6.2832 * rnd(), cw = Math.cos(yaw), sw = Math.sin(yaw), to = 6.2832 * rnd(), tip = 0.55 * (rnd() + rnd() - 0.4), ct = Math.cos(tip), st = Math.sin(tip), kx = Math.cos(to), ky = Math.sin(to);
      for (let k = 0; k < 12; k++) {
        const q = SIDES[k], a = (q[0] + 0.6 * (rnd() - 0.5)) / A[0], b = (q[1] + 0.6 * (rnd() - 0.5)) / A[1], c = (q[2] + 0.6 * (rnd() - 0.5)) / A[2], L = Math.hypot(a, b, c), d = r * span(0.72, 1.05) / L;
        const x = (a * cw - b * sw) / L, y = (a * sw + b * cw) / L, z = c / L, m = (kx * x + ky * y) * (1 - ct); // (turned round the level axis k by the angle tip)
        N[4 * k] = x * ct + ky * z * st + kx * m; N[4 * k + 1] = y * ct - kx * z * st + ky * m; N[4 * k + 2] = z * ct + (kx * y - ky * x) * st; N[4 * k + 3] = d;
      }
      const R = Math.ceil((1.45 * r) / px), mx = Math.round(cx / px), my = Math.round(cy / px);
      for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) {
        const at = ((my + v + 4 * n) % n) * n + ((mx + u + 4 * n) % n); if (cz + 1.2 * r <= H[at]) continue;           // under a stone that lies higher
        const x = (mx + u + 0.5) * px - cx, y = (my + v + 0.5) * px - cy; let top = 1, next = 1, low = -1, f = 0, g = 0, off = false;
        for (let k = 0; k < 48; k += 4) {
          const c = N[k + 2], e = N[k + 3] - N[k] * x - N[k + 1] * y;
          if (c > 0.02) { const z = e / c; if (z < top) { next = top; g = f; top = z; f = k; } else if (z < next) { next = z; g = k; } } else if (c < -0.02) { const z = e / c; if (z > low) low = z; } else if (e < 0) { off = true; break; }
        }
        if (off || top <= low) continue;
        const z = Math.min(deep, cz + top); if (z <= H[at]) continue;
        const w = Math.max(0, 0.5 - (next - top) / (2 * ROUND)), a = N[f] * (1 - w) + N[g] * w, b = N[f + 1] * (1 - w) + N[g + 1] * w, c = N[f + 2] * (1 - w) + N[g + 2] * w, L = 127.5 / Math.hypot(a, b, c);
        H[at] = z; out[4 * at] = Math.round((255 * z) / deep); out[4 * at + 1] = Math.round(127.5 + a * L); out[4 * at + 2] = Math.round(127.5 + b * L); out[4 * at + 3] = own;
      }
    }
    yield;
  }
  return out;
}

/** The tile in one go (Node, tests). */
export const stoneTile = () => drain(stoneSteps());

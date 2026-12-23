// getHeight with and without the wall cuts: 2 M points, uniform over the map and along a ride; best of 9, interleaved.
import { Heightfield } from '../../../src/core/heightfield.js';
const raw = await Heightfield.load('terrain/', { cuts: false }), cut = await Heightfield.load();
const N = 2e6, sets = { uniform: new Float64Array(2 * N), ride: new Float64Array(2 * N) };
let s = 7; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
for (let k = 0; k < N; k++) { sets.uniform[2 * k] = -1240 + 2480 * rnd(); sets.uniform[2 * k + 1] = -1490 + 2980 * rnd(); }
let x = 0, z = 0, h = 1;
for (let k = 0; k < N; k++) { h += (rnd() - 0.5) * 0.05; x += Math.cos(h) * 0.1; z += Math.sin(h) * 0.1; if (Math.abs(x) > 1200 || Math.abs(z) > 1400) { x = rnd() * 800 - 400; z = rnd() * 800 - 400; } sets.ride[2 * k] = x; sets.ride[2 * k + 1] = z; }
const run = (hf, P) => { let a = 0; const t = performance.now(); for (let k = 0; k < N; k++) a += hf.getHeight(P[2 * k], P[2 * k + 1]); return [performance.now() - t, a]; };
for (const [name, P] of Object.entries(sets)) {
  const best = [1e9, 1e9];
  for (let r = 0; r < 9; r++) for (const [n, hf] of (r % 2 ? [[1, cut], [0, raw]] : [[0, raw], [1, cut]])) best[n] = Math.min(best[n], run(hf, P)[0]);
  console.log(`${name}: raw ${(best[0] / N * 1e6).toFixed(1)} ns, with cuts ${(best[1] / N * 1e6).toFixed(1)} ns per call (${((best[1] / best[0] - 1) * 100).toFixed(1)} %)`);
}

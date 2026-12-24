// How fast is this machine right now? A time limit in milliseconds says little: a CI runner needs up to five times as long as the
// laptop the game is written on, and a laptop busy with something else too. So tests with a time budget measure in the laptop's milliseconds.
import assert from 'node:assert/strict';

const FAR = new Float32Array(1 << 22).fill(1);   // 16 MB, more than a small processor keeps at hand

/** Milliseconds for a fixed piece of work of the kind the game does while it loads: small arrays, square roots, a map, far reads. */
function yardstick() {
  const t = performance.now(), map = new Map();
  let sum = 0;
  for (let i = 0; i < 1_000_000; i++) {
    const p = [(i * 0.37) % 97, (i * 0.71) % 89, i % 13], k = (i * 7919) % 50_021, d = Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2]), l = map.get(k);
    sum += d * FAR[Math.imul(i, 0x9e3779b1) >>> 10];
    if (l) l.push(d); else map.set(k, [d]);
  }
  assert.ok(sum > 0 && map.size === 50_021);
  return performance.now() - t;
}

/** This machine's time for what takes the laptop (Apple M5 Pro, idle: 72 ms) one unit of time: 1 there, 2 on a machine half as fast. */
export const slowness = () => yardstick() / 72;
